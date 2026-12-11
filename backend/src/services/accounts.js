import { User } from '../models/User.js';
import { Cart } from '../models/Order.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { Product } from '../models/Product.js';
import { RefreshSession } from '../models/Auth.js';
import { DeviceToken, LoanEnquiry, Notification, TransportRequest } from '../models/Engagement.js';
import { OtpChallenge } from '../models/Auth.js';
import { AdminSession } from '../models/Admin.js';
import { Brand } from '../models/Brand.js';
import { BuyRequirement } from '../models/BuyRequirement.js';
import { Enquiry } from '../models/Enquiry.js';
import { ContactRequest, NewsletterSubscriber } from '../models/Content.js';
import { VendorApplication } from '../models/VendorApplication.js';
import { Subscription } from '../models/Subscription.js';
import { ManualPayment } from '../models/ManualPayment.js';
import { deleteFiles } from './privateFiles.js';

/**
 * Permanently removes a marketplace account and everything tied to it or to its email / mobile:
 * seller profile, listings, brands, vendor applications (+ KYC files), leads, enquiries, service
 * requests, contact forms, newsletter, membership, sessions, OTPs and notifications. The email and
 * mobile number are free to register again afterwards. Approved payments are kept as accounting
 * records (they hold no email). Used by the admin "Delete user" and "Delete seller" actions.
 */
export async function purgeUser(user) {
  const uid = user._id;
  const email = user.email?.toLowerCase();
  const phone = user.phone;
  const byContact = (field) => [...(email ? [{ [`${field}.email`]: email }] : []), ...(phone ? [{ [`${field}.phone`]: phone }] : [])];
  const seller = await SellerProfile.findOne({ userId: uid }).select('_id').lean();
  const sellerId = seller?._id;

  const apps = await VendorApplication.find({ $or: [{ userId: uid }, ...(sellerId ? [{ sellerId }] : []), ...(email ? [{ 'contactPerson.email': email }] : []), ...(phone ? [{ 'contactPerson.mobile': phone }] : [])] }).select('documents').lean();
  await deleteFiles(apps.flatMap((a) => (a.documents || []).map((d) => d.fileId)).filter(Boolean));

  await Promise.all([
    VendorApplication.deleteMany({ _id: { $in: apps.map((a) => a._id) } }),
    ...(sellerId ? [Product.deleteMany({ sellerId }), Brand.deleteMany({ sellerId }), SellerProfile.deleteOne({ _id: sellerId })] : []),
    BuyRequirement.deleteMany({ $or: [{ buyerId: uid }, ...byContact('contact')] }),
    Enquiry.deleteMany({ $or: [{ buyerId: uid }, ...(sellerId ? [{ sellerId }] : []), ...byContact('contact')] }),
    LoanEnquiry.deleteMany({ $or: [{ userId: uid }, ...byContact('contact')] }),
    TransportRequest.deleteMany({ $or: [{ userId: uid }, ...byContact('contact')] }),
    ...(email ? [ContactRequest.deleteMany({ email }), NewsletterSubscriber.deleteMany({ email })] : []),
    Subscription.deleteMany({ userId: uid }),
    ManualPayment.deleteMany({ userId: uid, status: { $ne: 'approved' } }),
    RefreshSession.deleteMany({ userId: uid }),
    AdminSession.deleteMany({ userId: uid }),
    OtpChallenge.deleteMany({ $or: [{ userId: uid }, ...[email, phone].filter(Boolean).map((target) => ({ target }))] }),
    Notification.deleteMany({ userId: uid }),
    DeviceToken.deleteMany({ userId: uid }),
    Cart.deleteMany({ userId: uid }),
  ]);
  await User.deleteOne({ _id: uid });
}

/**
 * Deletes a marketplace account: personal data is erased, sessions and devices are removed and seller
 * listings are taken down. The user record stays (anonymised) so past enquiries keep their references.
 * Used by "Delete my account" and by the admin "Delete user" action.
 */
export async function anonymiseUser(user) {
  const seller = await SellerProfile.findOne({ userId: user._id }).select('_id').lean();
  if (seller) {
    await Product.updateMany({ sellerId: seller._id }, { status: 'archived' });
    await SellerProfile.updateOne({ _id: seller._id }, { status: 'suspended' });
  }
  await Promise.all([
    RefreshSession.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() }),
    DeviceToken.deleteMany({ userId: user._id }),
    Notification.deleteMany({ userId: user._id }),
    // Service requests stay for the partner's records but lose the requester's contact details.
    ...[LoanEnquiry, TransportRequest].map((M) => M.updateMany({ userId: user._id }, { $set: { 'contact.name': 'Deleted user' }, $unset: { 'contact.phone': 1, 'contact.email': 1, meta: 1 } })),
    User.updateOne({ _id: user._id }, { $set: { name: 'Deleted user', status: 'deleted', deletedAt: new Date() }, $unset: { email: 1, phone: 1, passwordHash: 1 } }),
  ]);
}
