import mongoose from 'mongoose';

/** EV logistics (client sheet "EV Logistics – Onboarding & Booking Process", Nov 2026). */
export const LOGISTICS_SERVICES = ['EV Vehicle Transporter', 'EV Scooter Transporter', 'EV Three Wheeler Transporter', 'EV Battery Transporter', 'EV Spare Parts Transporter', 'EV Courier Service', 'EV Parcel Service', 'EV Reverse Pickup Service', 'EV Pan India Logistics'];
export const TRUCK_VEHICLE_TYPES = ['2-Wheeler', '3-Wheeler', 'Battery', 'Spare Parts', 'Courier', 'Parcel'];
export const RATE_TYPES = { 'up-down-per-km': 'Up & down per km', 'one-side-per-km': 'One side per km', fixed: 'Fixed price (whole trip)' };
export const BOOKING_STATUSES = ['awaiting_token', 'requested', 'confirmed', 'in_transit', 'delivered', 'rejected', 'cancelled'];

const place = { _id: false, state: { type: String, trim: true, maxlength: 60 }, city: { type: String, trim: true, maxlength: 80 } };
const ObjectId = mongoose.Schema.Types.ObjectId;
/** GeoJSON point [lng, lat] for the OpenStreetMap view and "trucks near me" search. */
const pointSchema = new mongoose.Schema({ type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true } }, { _id: false });

const truckSchema = new mongoose.Schema(
  {
    sellerId: { type: ObjectId, ref: 'SellerProfile', required: true, index: true },
    userId: { type: ObjectId, ref: 'User', required: true },
    service: { type: String, enum: LOGISTICS_SERVICES, required: true },
    vehicleTypes: [{ type: String, enum: TRUCK_VEHICLE_TYPES }],
    truckNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 16 },
    capacity: { type: Number, min: 1, max: 100000, required: true },
    capacityUnit: { type: String, enum: ['vehicles', 'kg', 'tonnes', 'boxes'], default: 'vehicles' },
    from: place,
    to: place,
    availableDate: { type: Date, required: true },
    rateType: { type: String, enum: Object.keys(RATE_TYPES), required: true },
    rateMinor: { type: Number, min: 100, required: true }, // ₹ per km, or the fixed trip price
    gps: { type: Boolean, default: false },
    notes: { type: String, trim: true, maxlength: 1000 },
    // Vehicle details and where the truck stands now (buyers searching from there find it).
    vehicleModel: { type: String, trim: true, maxlength: 80 },
    bodyType: { type: String, trim: true, maxlength: 40 },
    lengthFt: { type: Number, min: 0, max: 100 },
    driverName: { type: String, trim: true, maxlength: 80 },
    driverPhone: { type: String, trim: true, maxlength: 15 },
    address: { _id: false, line: { type: String, trim: true, maxlength: 200 }, city: { type: String, trim: true, maxlength: 80 }, state: { type: String, trim: true, maxlength: 60 }, pincode: { type: String, trim: true, maxlength: 6 } },
    photo: String,
    // Where the truck stands: the seller's map pin, or found from its address (OpenStreetMap).
    location: { type: pointSchema, default: undefined },
    locationSource: { type: String, enum: ['pin', 'address'] },
    status: { type: String, enum: ['active', 'paused', 'blocked'], default: 'active' },
  },
  { timestamps: true },
);
truckSchema.index({ status: 1, availableDate: 1 });
truckSchema.index({ location: '2dsphere' });
truckSchema.index({ 'from.state': 1, 'to.state': 1, status: 1 });
truckSchema.index({ 'address.pincode': 1, status: 1 });

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, unique: true },
    truckId: { type: ObjectId, ref: 'Truck', required: true },
    sellerId: { type: ObjectId, ref: 'SellerProfile', required: true, index: true },
    buyerId: { type: ObjectId, ref: 'User', required: true, index: true },
    truck: { truckNumber: String, service: String, rateType: String, rateMinor: Number, from: place, to: place, gps: Boolean, transporter: String },
    pickupDate: { type: Date, required: true },
    vehicleType: String,
    quantity: { type: Number, min: 1 },
    distanceKm: { type: Number, min: 0 },
    estimateMinor: { type: Number, min: 0 },
    tokenMinor: { type: Number, min: 0 },
    contact: { name: String, phone: String },
    note: { type: String, maxlength: 1000 },
    pickupAddress: { type: String, maxlength: 300 },
    dropAddress: { type: String, maxlength: 300 },
    status: { type: String, enum: BOOKING_STATUSES, default: 'awaiting_token' },
    payment: {
      method: { type: String, enum: ['upi', 'bank'] }, utr: String, submittedAt: Date,
      status: { type: String, enum: ['unpaid', 'submitted', 'verified', 'rejected'], default: 'unpaid' }, verifiedAt: Date, verifiedBy: ObjectId, note: String,
    },
    history: [{ _id: false, status: String, at: Date, by: String, note: String }],
  },
  { timestamps: true },
);
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ 'payment.utr': 1 }, { unique: true, partialFilterExpression: { 'payment.utr': { $type: 'string' } } });

export const Truck = mongoose.model('Truck', truckSchema);
export const TruckBooking = mongoose.model('TruckBooking', bookingSchema);
