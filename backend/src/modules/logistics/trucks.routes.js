import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { authenticate, authorize } from '../../middleware/auth.js';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, created, escapeRegex, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { BOOKING_STATUSES, LOGISTICS_SERVICES, RATE_TYPES, TRUCK_VEHICLE_TYPES, Truck, TruckBooking } from '../../models/Truck.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { User } from '../../models/User.js';
import { MANUAL_PAYMENT_DETAILS, amountMatches, normalizeTransferReference, paymentUpiUri } from '../../services/manualPayments.js';
import { alertAdmins, notifyUsers } from '../../services/notify.js';
import { distanceKm, inIndia, locateTruck, reversePlace, searchPlaces } from '../../services/geocode.js';
import rateLimit from 'express-rate-limit';

/**
 * EV logistics: transporters list trucks (route, date, capacity, rate); OEMs / dealers search and
 * book a truck with a small token paid to ZorinMart; the transporter confirms once the token is
 * verified and updates the trip: Requested → Confirmed → In transit → Delivered.
 */
export const TOKEN_SLABS = [[1000000, 25000], [2500000, 50000], [5000000, 100000], [Infinity, 200000]]; // [up to ₹ (minor), token (minor)]
export const tokenFor = (estimateMinor) => TOKEN_SLABS.find(([max]) => estimateMinor <= max)[1];
export const estimateFor = (truck, distanceKm) => (truck.rateType === 'fixed' ? truck.rateMinor : Math.round(truck.rateMinor * Math.max(0, distanceKm || 0)));
const STATUS_LABEL = { awaiting_token: 'Token payment pending', requested: 'Booking requested', confirmed: 'Booking confirmed', in_transit: 'In transit', delivered: 'Delivered', rejected: 'Rejected', cancelled: 'Cancelled' };
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

const latLng = z.object({ lat: z.coerce.number(), lng: z.coerce.number() }).refine((p) => inIndia(p.lat, p.lng), 'Choose a place in India on the map');
const placeInput = z.object({ state: z.string().trim().min(2).max(60), city: z.string().trim().max(80).default('') });
const truckInput = z.object({
  service: z.enum(LOGISTICS_SERVICES),
  vehicleTypes: z.array(z.enum(TRUCK_VEHICLE_TYPES)).min(1, 'Choose what you carry').max(TRUCK_VEHICLE_TYPES.length),
  truckNumber: z.string().trim().toUpperCase().regex(/^[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{0,3}[ -]?\d{1,4}$/, 'Enter a truck number like HR26AB1234'),
  capacity: z.coerce.number().int().min(1).max(100000),
  capacityUnit: z.enum(['vehicles', 'kg', 'tonnes', 'boxes']).default('vehicles'),
  from: placeInput, to: placeInput,
  availableDate: z.coerce.date(),
  rateType: z.enum(Object.keys(RATE_TYPES)),
  rate: z.coerce.number().min(1).max(10000000), // rupees
  gps: z.boolean().default(false),
  notes: z.string().trim().max(1000).default(''),
  photo: z.string().trim().regex(/^\/uploads\/[\w\-/.]+\.(webp|png|jpe?g)$/i).or(z.literal('')).default(''),
  status: z.enum(['active', 'paused']).default('active'),
  vehicleModel: z.string().trim().max(80).default(''),
  bodyType: z.string().trim().max(40).default(''),
  lengthFt: z.union([z.literal(''), z.coerce.number().min(0).max(100)]).default(''),
  driverName: z.string().trim().max(80).default(''),
  driverPhone: z.string().trim().regex(/^([6-9]\d{9})?$/, 'Enter a 10-digit mobile number').default(''),
  address: z.object({ line: z.string().trim().max(200).default(''), city: z.string().trim().max(80).default(''), state: z.string().trim().max(60).default(''), pincode: z.string().trim().regex(/^(\d{6})?$/, 'Enter a 6-digit pincode').default('') }).strict().default({}),
  // Map pin (OpenStreetMap). Without a pin the truck is placed from its address.
  location: latLng.nullable().default(null),
}).strict();
const truckFields = (b) => ({ ...b, truckNumber: b.truckNumber.replace(/[\s-]/g, ''), rateMinor: Math.round(b.rate * 100), rate: undefined, photo: b.photo || undefined, lengthFt: b.lengthFt === '' ? undefined : b.lengthFt, location: undefined });
/** Map point for a saved truck: the pin, else geocoded from the address / route start (best-effort). */
async function truckPoint(b) {
  const at = b.location || (await locateTruck(b));
  if (!at) return null;
  return { location: { type: 'Point', coordinates: [Number(at.lng.toFixed(6)), Number(at.lat.toFixed(6))] }, locationSource: b.location ? 'pin' : 'address' };
}
async function truckUpdate(b) {
  const point = await truckPoint(b);
  const set = { ...truckFields(b), ...(point || {}) };
  if (!point) delete set.location;
  return point ? { $set: set } : { $set: set, $unset: { location: 1, locationSource: 1 } };
}
const pointOf = (t) => (t.location?.coordinates?.length === 2 ? { lat: t.location.coordinates[1], lng: t.location.coordinates[0], source: t.locationSource || 'address' } : null);

function publicTruck(t, owner = false, from = null) {
  const location = pointOf(t);
  const s = t.sellerId && typeof t.sellerId === 'object' ? t.sellerId : null;
  return {
    id: t._id, service: t.service, vehicleTypes: t.vehicleTypes, truckNumber: t.truckNumber, capacity: t.capacity, capacityUnit: t.capacityUnit,
    from: t.from, to: t.to, address: t.address || {}, vehicleModel: t.vehicleModel || '', bodyType: t.bodyType || '', lengthFt: t.lengthFt ?? null, availableDate: t.availableDate, rateType: t.rateType, rateLabel: RATE_TYPES[t.rateType], rateMinor: t.rateMinor, gps: !!t.gps, notes: t.notes || '', photo: t.photo || null, status: t.status, location, ...(from && location ? { distanceKm: Math.round(distanceKm(from, location)) } : {}), ...(owner ? { driverName: t.driverName || '', driverPhone: t.driverPhone || '' } : {}),
    transporter: s ? { name: s.publicName, slug: s.slug, city: s.city, verified: s.verificationStatus === 'verified' } : null,
  };
}
async function bookingView(b, { qr = false, forBuyer = false } = {}) {
  const pay = { merchant: MANUAL_PAYMENT_DETAILS, amountMinor: b.tokenMinor, reference: b.reference };
  const upiUri = paymentUpiUri(pay);
  let transporterContact = null;
  if (forBuyer && ['confirmed', 'in_transit', 'delivered'].includes(b.status)) {
    const seller = await SellerProfile.findById(b.sellerId).select('publicName userId').lean();
    const owner = seller ? await User.findById(seller.userId).select('phone email').lean() : null;
    const truck = await Truck.findById(b.truckId).select('driverName driverPhone').lean();
    transporterContact = { name: seller?.publicName || b.truck?.transporter, phone: owner?.phone || null, email: owner?.email || null, driverName: truck?.driverName || null, driverPhone: truck?.driverPhone || null };
  }
  return {
    ...b, statusLabel: STATUS_LABEL[b.status], remainingMinor: Math.max(0, (b.estimateMinor || 0) - (b.tokenMinor || 0)), merchant: MANUAL_PAYMENT_DETAILS, upiUri,
    ...(qr && b.status === 'awaiting_token' ? { qrDataUrl: await QRCode.toDataURL(upiUri, { width: 300, margin: 4, errorCorrectionLevel: 'M' }) } : {}),
    ...(forBuyer ? { transporterContact } : {}),
  };
}
const pushHistory = (status, by, note = '') => ({ $push: { history: { status, at: new Date(), by, note } } });

export const trucksRouter = Router();

// ---------------------------------------------------------------- public search
trucksRouter.get('/trucks/meta', (_req, res) => ok(res, { services: LOGISTICS_SERVICES, vehicleTypes: TRUCK_VEHICLE_TYPES, rateTypes: RATE_TYPES, tokenSlabs: TOKEN_SLABS.map(([max, token]) => ({ upToMinor: Number.isFinite(max) ? max : null, tokenMinor: token })), statuses: STATUS_LABEL }));

const searchQuery = z.object({
  from: z.string().trim().max(80).optional(), to: z.string().trim().max(80).optional(), date: z.coerce.date().optional(),
  vehicleType: z.enum(TRUCK_VEHICLE_TYPES).optional(), capacity: z.coerce.number().int().min(1).max(100000).optional(), service: z.enum(LOGISTICS_SERVICES).optional(),
  // Near a point (the buyer's location or a searched place): trucks within radiusKm, nearest first.
  lat: z.coerce.number().min(6).max(38).optional(), lng: z.coerce.number().min(68).max(98).optional(), radiusKm: z.coerce.number().min(1).max(3000).default(150),
  page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).optional(),
});
async function truckFilter(q) {
  const and = [{ status: 'active' }, { availableDate: { $gte: startOfToday() } }];
  const placeMatch = (field, v) => { const rx = new RegExp(escapeRegex(v), 'i'); return { $or: [{ [field + '.state']: rx }, { [field + '.city']: rx }] }; };
  // "From" also finds trucks standing at that address / city / pincode now.
  if (q.from) { const rx = new RegExp(escapeRegex(q.from), 'i'); and.push({ $or: [...placeMatch('from', q.from).$or, { 'address.city': rx }, { 'address.state': rx }, { 'address.pincode': rx }, { 'address.line': rx }] }); }
  if (q.to) and.push(placeMatch('to', q.to));
  if (q.date) { const d = new Date(q.date); d.setHours(23, 59, 59, 999); and.push({ availableDate: { $lte: d } }); } // free on or before the pickup date
  if (q.vehicleType) and.push({ vehicleTypes: q.vehicleType });
  if (q.capacity) and.push({ capacity: { $gte: q.capacity } });
  if (q.service) and.push({ service: q.service });
  if (q.lat != null && q.lng != null) and.push({ location: { $geoWithin: { $centerSphere: [[q.lng, q.lat], q.radiusKm / 6378.1] } } });
  const activeSellers = (await SellerProfile.find({ status: 'active' }).select('_id').lean()).map((s) => s._id);
  and.push({ sellerId: { $in: activeSellers } });
  return { $and: and };
}
const nearOf = (q) => (q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : null);
const SELLER_FIELDS = 'publicName slug city verificationStatus';
trucksRouter.get('/trucks', validate(searchQuery, 'query'), asyncHandler(async (req, res) => {
  const q = req.validatedQuery;
  const p = parsePagination(q);
  const filter = await truckFilter(q);
  const near = nearOf(q);
  if (near) { // nearest first; a radius keeps the set small, so sort by distance in memory
    const all = (await Truck.find(filter).limit(1000).populate('sellerId', SELLER_FIELDS).lean()).map((t) => publicTruck(t, false, near)).sort((x, y) => x.distanceKm - y.distanceKm);
    return ok(res, all.slice(p.skip, p.skip + p.limit), pageMeta(p, all.length));
  }
  const [rows, total] = await Promise.all([
    Truck.find(filter).sort({ availableDate: 1, rateMinor: 1 }).skip(p.skip).limit(p.limit).populate('sellerId', SELLER_FIELDS).lean(),
    Truck.countDocuments(filter),
  ]);
  ok(res, rows.map((t) => publicTruck(t)), pageMeta(p, total));
}));
/** Every matching truck that has a map point (same filters as the search), for the OpenStreetMap view. */
trucksRouter.get('/trucks/map', validate(searchQuery, 'query'), asyncHandler(async (req, res) => {
  const q = req.validatedQuery;
  const filter = await truckFilter(q);
  filter.$and.push({ location: { $exists: true } });
  const rows = await Truck.find(filter).sort({ availableDate: 1 }).limit(500).populate('sellerId', SELLER_FIELDS).lean();
  ok(res, rows.map((t) => publicTruck(t, false, nearOf(q))));
}));

// ---------------------------------------------------------------- OpenStreetMap place search (Nominatim, cached + throttled)
const geoLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test', handler: (_req, res) => res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Too many map searches. Please wait a minute.' } }) });
const geoBusy = () => new ApiError(503, 'Map search is busy, please try again in a moment', 'GEO_UNAVAILABLE');
trucksRouter.get('/geo/places', geoLimiter, validate(z.object({ q: z.string().trim().min(3).max(200) }), 'query'), asyncHandler(async (req, res) => {
  let rows; try { rows = await searchPlaces(req.validatedQuery.q); } catch { throw geoBusy(); }
  ok(res, rows);
}));
trucksRouter.get('/geo/reverse', geoLimiter, validate(z.object({ lat: z.coerce.number(), lng: z.coerce.number() }), 'query'), asyncHandler(async (req, res) => {
  const { lat, lng } = req.validatedQuery;
  if (!inIndia(lat, lng)) throw ApiError.badRequest('Choose a place in India');
  let place; try { place = await reversePlace(lat, lng); } catch { throw geoBusy(); }
  ok(res, place);
}));
trucksRouter.get('/trucks/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const t = await Truck.findOne({ _id: req.params.id, status: 'active' }).populate('sellerId', 'publicName slug city verificationStatus').lean();
  if (!t) throw ApiError.notFound('This truck is not available');
  ok(res, publicTruck(t));
}));

// ---------------------------------------------------------------- buyer bookings
trucksRouter.use(['/truck-bookings'], authenticate);
const bookingInput = z.object({
  truckId: z.string().regex(/^[a-f\d]{24}$/i),
  pickupDate: z.coerce.date(),
  vehicleType: z.enum(TRUCK_VEHICLE_TYPES),
  quantity: z.coerce.number().int().min(1).max(100000),
  distanceKm: z.coerce.number().min(0).max(10000).default(0),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
  note: z.string().trim().max(1000).default(''),
  pickupAddress: z.string().trim().min(5, 'Enter the pickup address').max(300),
  dropAddress: z.string().trim().max(300).default(''),
}).strict();
trucksRouter.post('/truck-bookings', validate(bookingInput), asyncHandler(async (req, res) => {
  const b = req.body;
  const t = await Truck.findOne({ _id: b.truckId, status: 'active' }).populate('sellerId', 'publicName status userId').lean();
  if (!t || t.sellerId?.status !== 'active') throw ApiError.notFound('This truck is not available');
  if (String(t.sellerId.userId) === String(req.user._id)) throw ApiError.badRequest('You cannot book your own truck');
  if (b.pickupDate < startOfToday()) throw ApiError.badRequest('Choose a pickup date from today');
  if (t.rateType !== 'fixed' && !b.distanceKm) throw ApiError.badRequest('Enter the approximate distance in km');
  if (b.quantity > t.capacity) throw ApiError.badRequest(`This truck carries up to ${t.capacity} ${t.capacityUnit}`);
  if (await TruckBooking.countDocuments({ buyerId: req.user._id, status: 'awaiting_token' }) >= 3) throw ApiError.badRequest('Pay or cancel your pending truck bookings first');
  const estimateMinor = estimateFor(t, b.distanceKm);
  const doc = await TruckBooking.create({
    reference: `GEV-TRK-${randomBytes(4).toString('hex').toUpperCase()}`,
    truckId: t._id, sellerId: t.sellerId._id, buyerId: req.user._id,
    truck: { truckNumber: t.truckNumber, service: t.service, rateType: t.rateType, rateMinor: t.rateMinor, from: t.from, to: t.to, gps: t.gps, transporter: t.sellerId.publicName },
    pickupDate: b.pickupDate, vehicleType: b.vehicleType, quantity: b.quantity, distanceKm: b.distanceKm, estimateMinor, tokenMinor: tokenFor(estimateMinor),
    contact: { name: b.name, phone: b.phone }, note: b.note, pickupAddress: b.pickupAddress, dropAddress: b.dropAddress,
    history: [{ status: 'awaiting_token', at: new Date(), by: 'buyer' }],
  });
  created(res, await bookingView(doc.toObject(), { qr: true, forBuyer: true }));
}));
trucksRouter.get('/truck-bookings', asyncHandler(async (req, res) => {
  const p = parsePagination(req.query);
  const [rows, total] = await Promise.all([TruckBooking.find({ buyerId: req.user._id }).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(), TruckBooking.countDocuments({ buyerId: req.user._id })]);
  ok(res, await Promise.all(rows.map((b) => bookingView(b, { forBuyer: true }))), pageMeta(p, total));
}));
trucksRouter.get('/truck-bookings/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const b = await TruckBooking.findOne({ _id: req.params.id, buyerId: req.user._id }).lean();
  if (!b) throw ApiError.notFound('Booking not found');
  ok(res, await bookingView(b, { qr: true, forBuyer: true }));
}));
trucksRouter.post('/truck-bookings/:id/token', validate(z.object({ method: z.enum(['upi', 'bank']), utr: z.string().trim().min(6, 'Enter the UTR / transaction reference').max(40) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const utr = normalizeTransferReference(req.body.utr);
  let doc;
  try {
    doc = await TruckBooking.findOneAndUpdate(
      { _id: req.params.id, buyerId: req.user._id, status: 'awaiting_token' },
      { $set: { status: 'requested', payment: { method: req.body.method, utr, submittedAt: new Date(), status: 'submitted' } }, ...pushHistory('requested', 'buyer', `Token UTR ${utr}`) },
      { returnDocument: 'after' },
    ).lean();
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('This UTR is already used for another booking');
    throw err;
  }
  if (!doc) throw ApiError.conflict('This booking is not waiting for a token payment');
  const seller = await SellerProfile.findById(doc.sellerId).select('userId').lean();
  if (seller) notifyUsers({ userIds: [seller.userId], type: 'logistics', link: '/seller/truck-bookings', title: 'New truck booking request', body: `${doc.reference}: ${doc.truck.from?.state} → ${doc.truck.to?.state} on ${doc.pickupDate.toISOString().slice(0, 10)}. Confirm after ZorinMart verifies the token.` });
  alertAdmins({ subject: `Truck booking token to verify: ${doc.reference}`, heading: 'Truck booking token submitted', rows: [['Booking', doc.reference], ['Token', `₹${(doc.tokenMinor / 100).toLocaleString('en-IN')}`], ['UTR', utr]], path: '/admin/truck-bookings' });
  ok(res, await bookingView(doc, { forBuyer: true }));
}));
trucksRouter.post('/truck-bookings/:id/cancel', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await TruckBooking.findOneAndUpdate({ _id: req.params.id, buyerId: req.user._id, status: { $in: ['awaiting_token', 'requested'] } }, { $set: { status: 'cancelled' }, ...pushHistory('cancelled', 'buyer') }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('Only bookings that are not yet confirmed can be cancelled');
  ok(res, await bookingView(doc, { forBuyer: true }));
}));

// ---------------------------------------------------------------- transporter (seller) panel
trucksRouter.use(['/seller/trucks', '/seller/truck-bookings', '/seller/capabilities'], authenticate, authorize('seller'));
/** Which seller-panel sections apply: only transporters (logistics vendors) list trucks; OEMs book them. */
trucksRouter.get('/seller/capabilities', asyncHandler(async (req, res) => {
  const s = await SellerProfile.findOne({ userId: req.user._id }).select('_id vendorCategories').lean();
  const transporter = req.user.roles.includes('logistics') || !!s?.vendorCategories?.includes('logistics') || (s ? !!(await Truck.exists({ sellerId: s._id })) : false);
  ok(res, { transporter });
}));
async function sellerOf(req) {
  const s = await SellerProfile.findOne({ userId: req.user._id }).lean();
  if (!s) throw new ApiError(409, 'Complete your business profile first', 'ONBOARDING_REQUIRED');
  return s;
}
trucksRouter.get('/seller/trucks', asyncHandler(async (req, res) => {
  const s = await sellerOf(req);
  ok(res, (await Truck.find({ sellerId: s._id, status: { $ne: 'blocked' } }).sort({ availableDate: -1 }).limit(200).lean()).map((t) => publicTruck(t, true)));
}));
trucksRouter.post('/seller/trucks', validate(truckInput), asyncHandler(async (req, res) => {
  const s = await sellerOf(req);
  if (s.status !== 'active') throw ApiError.forbidden('Your seller account is not active');
  if (await Truck.countDocuments({ sellerId: s._id }) >= 200) throw ApiError.badRequest('You can list up to 200 trucks');
  const point = await truckPoint(req.body);
  created(res, publicTruck((await Truck.create({ ...truckFields(req.body), ...(point || {}), sellerId: s._id, userId: req.user._id })).toObject(), true));
}));
trucksRouter.patch('/seller/trucks/:id', validate(truckInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const s = await sellerOf(req);
  const doc = await Truck.findOneAndUpdate({ _id: req.params.id, sellerId: s._id, status: { $ne: 'blocked' } }, await truckUpdate(req.body), { returnDocument: 'after', runValidators: true }).lean();
  if (!doc) throw ApiError.notFound('Truck not found');
  ok(res, publicTruck(doc, true));
}));
trucksRouter.delete('/seller/trucks/:id', asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const s = await sellerOf(req);
  if (await TruckBooking.exists({ truckId: req.params.id, status: { $in: ['requested', 'confirmed', 'in_transit'] } })) throw ApiError.conflict('This truck has open bookings — pause it instead');
  if (!(await Truck.deleteOne({ _id: req.params.id, sellerId: s._id })).deletedCount) throw ApiError.notFound('Truck not found');
  ok(res, { deleted: true });
}));
trucksRouter.get('/seller/truck-bookings', asyncHandler(async (req, res) => {
  const s = await sellerOf(req);
  const p = parsePagination(req.query);
  // Unpaid requests stay hidden from the transporter until the buyer submits the token.
  const filter = { sellerId: s._id, status: { $ne: 'awaiting_token' } };
  const [rows, total] = await Promise.all([TruckBooking.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(), TruckBooking.countDocuments(filter)]);
  ok(res, await Promise.all(rows.map((b) => bookingView(b))), pageMeta(p, total));
}));
const NEXT = { requested: ['confirmed', 'rejected'], confirmed: ['in_transit', 'cancelled'], in_transit: ['delivered'] };
async function moveBooking(filter, to, by, note) {
  const current = await TruckBooking.findOne(filter).lean();
  if (!current) throw ApiError.notFound('Booking not found');
  if (!(NEXT[current.status] || []).includes(to)) throw ApiError.conflict(`A ${STATUS_LABEL[current.status].toLowerCase()} booking cannot become ${STATUS_LABEL[to].toLowerCase()}`);
  if (to === 'confirmed' && current.payment?.status !== 'verified') throw ApiError.conflict('Wait until ZorinMart verifies the token payment, then confirm');
  const doc = await TruckBooking.findOneAndUpdate({ _id: current._id, status: current.status }, { $set: { status: to }, ...pushHistory(to, by, note) }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('This booking changed. Refresh and try again.');
  notifyUsers({ userIds: [doc.buyerId], type: 'logistics', link: '/buyer/truck-bookings', title: `Truck booking ${STATUS_LABEL[to].toLowerCase()}`, body: `${doc.reference}${note ? ` — ${note}` : ''}` });
  return doc;
}
const statusInput = z.object({ status: z.enum(['confirmed', 'rejected', 'in_transit', 'delivered', 'cancelled']), note: z.string().trim().max(500).default('') }).strict();
trucksRouter.post('/seller/truck-bookings/:id/status', validate(statusInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const s = await sellerOf(req);
  ok(res, await bookingView(await moveBooking({ _id: req.params.id, sellerId: s._id }, req.body.status, 'transporter', req.body.note)));
}));

// ---------------------------------------------------------------- admin
export const adminTrucksRouter = Router();
adminTrucksRouter.get('/trucks', can('logistics.view'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.query);
  const filter = req.query.status && ['active', 'paused', 'blocked'].includes(req.query.status) ? { status: req.query.status } : {};
  const [rows, total] = await Promise.all([Truck.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('sellerId', 'publicName slug city verificationStatus').lean(), Truck.countDocuments(filter)]);
  ok(res, rows.map((t) => publicTruck(t, true)), pageMeta(p, total));
}));
adminTrucksRouter.patch('/trucks/:id', can('logistics.manage'), validate(z.object({ status: z.enum(['active', 'paused', 'blocked']) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await Truck.findByIdAndUpdate(req.params.id, { $set: { status: req.body.status } }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.notFound('Truck not found');
  ok(res, publicTruck(doc));
}));
adminTrucksRouter.get('/truck-bookings', can('logistics.view'), asyncHandler(async (req, res) => {
  const p = parsePagination(req.query);
  const filter = {};
  if (BOOKING_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.payment === 'submitted') filter['payment.status'] = 'submitted';
  const [rows, total, counts] = await Promise.all([
    TruckBooking.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate('buyerId', 'name phone email').lean(),
    TruckBooking.countDocuments(filter),
    TruckBooking.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  ok(res, await Promise.all(rows.map((b) => bookingView(b))), { ...pageMeta(p, total), counts: Object.fromEntries(counts.map((c) => [c._id, c.n])), tokensToVerify: await TruckBooking.countDocuments({ 'payment.status': 'submitted' }) });
}));
adminTrucksRouter.post('/truck-bookings/:id/verify-token', can('payments.manage', 'logistics.manage'), validate(z.object({ receivedAmount: z.coerce.number().positive().max(10000000) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const b = await TruckBooking.findOne({ _id: req.params.id, 'payment.status': 'submitted' }).lean();
  if (!b) throw ApiError.conflict('No submitted token payment to verify');
  if (!amountMatches(req.body.receivedAmount, b.tokenMinor)) throw ApiError.badRequest('The credited amount must match the token amount');
  const doc = await TruckBooking.findOneAndUpdate({ _id: b._id, 'payment.status': 'submitted' }, { $set: { 'payment.status': 'verified', 'payment.verifiedAt': new Date(), 'payment.verifiedBy': req.admin.user._id } }, { returnDocument: 'after' }).lean();
  const seller = await SellerProfile.findById(doc.sellerId).select('userId').lean();
  if (seller) notifyUsers({ userIds: [seller.userId], type: 'logistics', link: '/seller/truck-bookings', title: 'Truck booking token verified', body: `${doc.reference}: confirm the booking for the buyer.` });
  ok(res, await bookingView(doc));
}));
adminTrucksRouter.post('/truck-bookings/:id/reject-token', can('payments.manage', 'logistics.manage'), validate(z.object({ reason: z.string().trim().min(3).max(500) }).strict()), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  const doc = await TruckBooking.findOneAndUpdate({ _id: req.params.id, 'payment.status': 'submitted' }, { $set: { status: 'awaiting_token', 'payment.status': 'rejected', 'payment.note': req.body.reason }, $unset: { 'payment.utr': '' }, ...pushHistory('awaiting_token', 'admin', `Token not verified: ${req.body.reason}`) }, { returnDocument: 'after' }).lean();
  if (!doc) throw ApiError.conflict('No submitted token payment to reject');
  notifyUsers({ userIds: [doc.buyerId], type: 'logistics', link: '/buyer/truck-bookings', title: 'Truck booking token not verified', body: `${doc.reference}: ${req.body.reason}. Submit the correct UTR to try again.` });
  ok(res, await bookingView(doc));
}));
adminTrucksRouter.post('/truck-bookings/:id/status', can('logistics.manage'), validate(statusInput), asyncHandler(async (req, res) => {
  assertObjectId(req.params.id);
  ok(res, await bookingView(await moveBooking({ _id: req.params.id }, req.body.status, 'admin', req.body.note)));
}));
