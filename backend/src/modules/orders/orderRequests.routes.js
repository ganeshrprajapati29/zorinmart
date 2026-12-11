import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, created } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { Product } from '../../models/Product.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { User } from '../../models/User.js';
import { Enquiry } from '../../models/Enquiry.js';
import { buyOptions } from '../../services/orders.js';
import { notifyUsers } from '../../services/notify.js';

/**
 * "Place order" on every product (client, Nov 2026): the buyer sends an order request — any
 * product, with or without an online price — and immediately gets the seller's company details
 * to finalise it directly. The request lands in the seller's Enquiry inbox marked as an order.
 */
export const orderRequestsRouter = Router();

const input = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i),
  optionKey: z.string().trim().max(300).default(''),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
  email: z.string().trim().toLowerCase().email().max(254).or(z.literal('')).default(''),
  address: z.string().trim().min(5, 'Enter the delivery address').max(400),
  note: z.string().trim().max(1000).default(''),
}).strict();

/** What the buyer sees after placing the order. */
export async function companyDetails(seller) {
  const owner = await User.findById(seller.userId).select('phone email').lean();
  const full = await SellerProfile.findById(seller._id).select('+gstin').lean();
  return {
    name: seller.publicName, legalName: seller.legalName, slug: seller.slug, verified: seller.verificationStatus === 'verified',
    phone: seller.contact?.phone || owner?.phone || null, whatsapp: seller.contact?.whatsapp || seller.contact?.phone || owner?.phone || null,
    email: seller.contact?.email || owner?.email || null, website: seller.contact?.website || null,
    address: [seller.address?.line, seller.city, seller.state].filter(Boolean).join(', '), mapLink: seller.address?.mapLink || null,
    gstin: full?.gstin || null,
  };
}

orderRequestsRouter.post('/order-requests', authenticate, validate(input), asyncHandler(async (req, res) => {
  const b = req.body;
  const product = await Product.findOne({ _id: b.productId, status: 'published' }).lean();
  if (!product) throw ApiError.notFound('This product is not available');
  const seller = await SellerProfile.findOne({ _id: product.sellerId, status: 'active' }).lean();
  if (!seller) throw ApiError.badRequest('The seller is not accepting orders right now');
  if (String(seller.userId) === String(req.user._id)) throw ApiError.badRequest('You cannot order your own product');
  const opt = b.optionKey ? buyOptions(product).find((o) => o.key === b.optionKey) : null;
  if (b.optionKey && !opt && b.optionKey !== 'standard') throw ApiError.badRequest('This option was changed by the seller — choose it again');
  const quantity = Math.max(b.quantity, opt?.moq || product.moq || 1);
  const unit = opt?.priceMinor ?? product.priceMinor ?? null;
  const money = (m) => (m ? `${product.currency || 'INR'} ${(m / 100).toLocaleString('en-IN')}` : 'price on request');
  const doc = await Enquiry.create({
    kind: 'order', buyerId: req.user._id, sellerId: seller._id, productId: product._id, quantity,
    contact: { name: b.name, phone: b.phone, email: b.email || undefined },
    order: { optionKey: opt?.key || '', optionLabel: opt?.label || '', unitPriceMinor: unit || undefined, currency: product.currency || 'INR', address: b.address },
    message: [`ORDER: ${quantity} × ${product.title}${opt ? ` (${opt.label})` : ''} at ${money(unit)} each`, `Deliver to: ${b.address}`, b.note && `Note: ${b.note}`].filter(Boolean).join('\n').slice(0, 2000),
    meta: { ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 200) },
  });
  notifyUsers({
    userIds: [seller.userId], type: 'order', link: '/seller/enquiries',
    title: `New order request: ${product.title}`.slice(0, 140),
    body: `${quantity} × ${opt?.label || product.title} from ${b.name} (+91 ${b.phone}).`.slice(0, 500),
    mail: { subject: `New order request — ${product.title}`.slice(0, 140), rows: [['Product', product.title], ['Option', opt?.label || '—'], ['Quantity', String(quantity)], ['Price', money(unit)], ['Buyer', `${b.name} · +91 ${b.phone}`], ['Deliver to', b.address]] },
  });
  created(res, { id: doc._id, quantity, optionLabel: opt?.label || '', unitPriceMinor: unit, currency: product.currency || 'INR', company: await companyDetails(seller) });
}));
