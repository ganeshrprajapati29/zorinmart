import { Subscription } from '../models/Subscription.js';
import { Plan } from '../models/Content.js';
import { BuyRequirement } from '../models/BuyRequirement.js';
import { SellerProfile } from '../models/SellerProfile.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { LeadUnlock } from '../models/LeadUnlock.js';
import { ApiError } from '../utils/ApiError.js';

export const leadAudienceFor = (user) => ['seller', 'logistics', 'provider'].find((role) => user.roles.includes(role)) || 'buyer';
const compatible = (plan, user) => plan && plan.isActive && (plan.audience === 'all' || plan.audience === leadAudienceFor(user));

/** Resolve the live plan each time: quota edits take effect without reassigning members. */
export async function membershipFor(user, now = new Date()) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const subscription = await Subscription.findOne({ userId: user._id }).lean();
    const plan = subscription ? await Plan.findById(subscription.planId).lean() : null;
    const defaults = await Plan.find({ isDefault: true, isActive: true, priceMinor: 0, audience: { $in: [leadAudienceFor(user), 'all'] } }).sort({ createdAt: -1 }).lean();
    const fallback = defaults.find((p) => p.audience === leadAudienceFor(user)) || defaults[0];
    const current = subscription?.status === 'active' && subscription.startedAt <= now && (!subscription.expiresAt || subscription.expiresAt > now) && compatible(plan, user);
    if (current && (subscription.origin !== 'default' || String(plan._id) === String(fallback?._id))) return { subscription, plan };
    // A scheduled paid assignment must not be overwritten by automatic free-plan selection.
    if (subscription?.origin === 'admin' && subscription.status === 'active' && subscription.startedAt > now) return null;
    if (!fallback) return null;
    const data = { planId: fallback._id, origin: 'default', status: 'active', startedAt: user.createdAt || now, expiresAt: null, leadIds: [], periodKey: null };
    if (!subscription) {
      try { await Subscription.create({ userId: user._id, ...data }); } catch (err) { if (err.code !== 11000) throw err; }
    } else await Subscription.updateOne({ _id: subscription._id, revision: subscription.revision }, { $set: data, $inc: { revision: 1 } });
  }
  throw new ApiError(409, 'Membership changed. Please retry.', 'MEMBERSHIP_CHANGED');
}

function monthAt(start, offset) {
  const date = new Date(start);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(start.getUTCDate(), last));
  return date;
}

export function leadPeriod(subscription, plan, now = new Date()) {
  const start = new Date(subscription.startedAt);
  const period = plan.leadQuota?.period || 'term';
  let from;
  let until;
  if (period === 'month') {
    let offset = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth();
    if (monthAt(start, offset) > now) offset -= 1;
    from = monthAt(start, Math.max(0, offset)); until = monthAt(start, Math.max(0, offset) + 1);
  } else {
    const length = (period === 'week' ? 7 : plan.durationDays) * 86400000;
    const offset = Math.max(0, Math.floor((now - start) / length));
    from = new Date(+start + offset * length); until = new Date(+from + length);
  }
  if (subscription.expiresAt && subscription.expiresAt < until) until = subscription.expiresAt;
  return { key: `${period}:${from.toISOString()}`, from, until };
}

/** used = contacts bought in the current allowance period. */
export function membershipSummary(membership, now = new Date(), used = 0) {
  if (!membership) return { plan: null, quota: 0, allocated: 0, remaining: 0, expiresAt: null, resetsAt: null };
  const { subscription, plan } = membership;
  const period = leadPeriod(subscription, plan, now);
  const quota = (plan.leadQuota?.quantity ?? 0) + (plan.freeLeads || 0);
  const allocated = Math.min(quota, used);
  return { plan: { id: plan._id, name: plan.name, audience: plan.audience, leadQuota: plan.leadQuota, freeLeads: plan.freeLeads || 0 }, quota, allocated, remaining: Math.max(0, quota - allocated), expiresAt: subscription.expiresAt, resetsAt: period.until };
}

/** Contacts bought in the current period. Leads revealed by the old automatic allocation this period are carried over once. */
async function usage(user, membership, now) {
  if (!membership) return 0;
  const { subscription, plan } = membership;
  const period = leadPeriod(subscription, plan, now);
  if (subscription.periodKey === period.key && subscription.leadIds?.length) {
    await LeadUnlock.bulkWrite(
      subscription.leadIds.map((leadId) => ({ updateOne: { filter: { userId: user._id, leadId }, update: { $setOnInsert: { unlockedAt: period.from } }, upsert: true } })),
      { ordered: false },
    ).catch(() => {});
  }
  return LeadUnlock.countDocuments({ userId: user._id, unlockedAt: { $gte: period.from, $lt: period.until, $lte: now } });
}

export async function membershipStatus(user, now = new Date()) {
  const membership = await membershipFor(user, now);
  return membershipSummary(membership, now, await usage(user, membership, now));
}

/** Seller types each "Lead for" value reaches (Admin → Leads → Lead for). */
export const LEAD_FOR_TYPES = { manufacturer: ['manufacturer', 'oem', 'importer'], dealer: ['dealer', 'distributor', 'trader'] };

/**
 * Who a seller is for lead matching: their profile categories plus the categories of their own
 * listings (vendors onboarded from "Become a vendor" often have only products), with all
 * sub-categories and the parents of sub-categories, and their business type.
 */
export async function sellerLeadScope(profile) {
  if (!profile) return { categoryIds: [], businessType: null };
  const live = { sellerId: profile._id, status: { $in: ['published', 'submitted'] } };
  const [fromProducts, fromSubs] = await Promise.all([Product.distinct('categoryId', live), Product.distinct('subcategoryId', live)]);
  const own = [...(profile.categoryIds || []), ...fromProducts, ...fromSubs].filter(Boolean);
  const [children, parents] = own.length ? await Promise.all([
    Category.find({ parentId: { $in: own } }).select('_id').lean(),
    Category.find({ _id: { $in: own }, parentId: { $ne: null } }).select('parentId').lean(),
  ]) : [[], []];
  const ids = [...new Map([...own, ...children.map((c) => c._id), ...parents.map((c) => c.parentId)].map((id) => [String(id), id])).values()];
  return { categoryIds: ids, businessType: profile.businessType || null };
}

/** Lead conditions for a seller: category-wise and manufacturer / dealer-wise (client, Nov 2026). */
export function scopeConditions(scope) {
  const uncategorised = { $and: [{ $or: [{ categoryId: null }, { categoryId: { $exists: false } }] }, { 'categoryIds.0': { $exists: false } }] };
  const conds = [{ $or: [uncategorised, ...(scope.categoryIds.length ? [{ categoryId: { $in: scope.categoryIds } }, { categoryIds: { $in: scope.categoryIds } }] : [])] }];
  const forTypes = Object.entries(LEAD_FOR_TYPES).filter(([, types]) => types.includes(scope.businessType)).map(([k]) => k);
  conds.push({ leadFor: { $in: ['', null, ...forTypes] } });
  return conds;
}

async function eligibilityFor(user, now) {
  const audience = leadAudienceFor(user);
  const profile = audience === 'seller' ? await SellerProfile.findOne({ userId: user._id }).lean() : null;
  if (profile?.status === 'suspended') throw ApiError.forbidden('This seller account is suspended');
  const scope = audience === 'seller' ? await sellerLeadScope(profile) : null;
  // Facebook Lead Ads leads are sold in packs (services/facebookLeads.js), not part of the plan quota.
  return { moderationStatus: 'approved', status: { $in: ['open', 'quoted'] }, buyerId: { $ne: user._id }, source: { $ne: 'facebook' }, $and: [
    { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] },
    { $or: [{ leadAudience: { $in: [audience, 'all'] } }, ...(audience === 'seller' ? [{ leadAudience: { $exists: false } }] : [])] },
    // Sellers see only leads of their categories (and uncategorised ones), and only manufacturer / dealer leads meant for them.
    ...(scope ? scopeConditions(scope) : []),
    // CRM status from Admin → Leads: rejected / not-interested contacts are not distributed.
    { crmStatus: { $nin: ['rejected', 'not_interested'] } },
  ] };
}

const PHONE_RX = /(?:\+?91[\s-]?)?(?:\d[\s-]?){9}\d/g;
const EMAIL_RX = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
/** Hides numbers and e-mails written inside a lead's text until the member buys the lead. */
export const redactContact = (text) => (typeof text === 'string' ? text.replace(EMAIL_RX, '•••@•••').replace(PHONE_RX, '••••••••••') : text);

/** "Ravi Kumar" → "R**** K****", "9876543210" → "98******10", e-mail hidden. */
const maskWord = (w) => (w.length <= 1 ? w : w[0] + '*'.repeat(Math.min(w.length - 1, 5)));
export function maskContact(c = {}) {
  const phone = String(c.phone || '');
  return {
    name: String(c.name || '').split(/\s+/).filter(Boolean).map(maskWord).join(' '),
    phone: phone.length >= 6 ? `${phone.slice(0, 2)}${'*'.repeat(phone.length - 4)}${phone.slice(-2)}` : phone ? '******' : '',
    email: c.email ? `${c.email[0]}***@***` : '',
  };
}

const LEAD_FIELDS = 'title salutation contact categoryId categoryIds categoryOther leadFor leadSource pageLink pincode leadDate quantity unit budgetMinor city state message createdAt';

/**
 * Every eligible lead, newest first. Requirement, quantity, place and message are readable; the customer's name and
 * number stay masked until the member buys the lead (POST /leads/:id/unlock) from the plan allowance.
 * view=unlocked lists the member's bought leads (also ones that closed later).
 */
export async function leadsFor(user, now = new Date(), pagination = { skip: 0, limit: 20 }, view = 'all', categoryId = '') {
  const membership = await membershipFor(user, now);
  const summary = membershipSummary(membership, now, await usage(user, membership, now));
  const unlockedIds = (await LeadUnlock.find({ userId: user._id }).select('leadId').lean()).map((u) => u.leadId);
  const unlockedSet = new Set(unlockedIds.map(String));
  const base = view === 'unlocked' ? { _id: { $in: unlockedIds }, moderationStatus: 'approved' } : await eligibilityFor(user, now);
  // "Leads as per category": optional category filter on top of what the member may see.
  const filter = categoryId ? { $and: [base, { $or: [{ categoryId }, { categoryIds: categoryId }] }] } : base;
  const [rows, total] = await Promise.all([
    BuyRequirement.find(filter).sort({ createdAt: -1, _id: -1 }).skip(pagination.skip).limit(pagination.limit).select(LEAD_FIELDS).populate('categoryId', 'name slug').populate('categoryIds', 'name slug').lean(),
    BuyRequirement.countDocuments(filter),
  ]);
  const items = rows.map((r) => (unlockedSet.has(String(r._id)) ? { ...r, unlocked: true } : { ...r, unlocked: false, contact: maskContact(r.contact), title: redactContact(r.title), message: redactContact(r.message), pageLink: r.pageLink ? 'hidden' : '' }));
  return { items, total, membership: summary };
}

/** Buys one lead from the current allowance. A revision bump on the subscription serialises concurrent buys. */
export async function unlockLead(user, leadId, now = new Date()) {
  const populate = (q) => q.select(LEAD_FIELDS).populate('categoryId', 'name slug').populate('categoryIds', 'name slug').lean();
  if (await LeadUnlock.exists({ userId: user._id, leadId })) {
    const lead = await populate(BuyRequirement.findById(leadId));
    if (!lead) throw ApiError.notFound('This lead is no longer available');
    return { ...lead, unlocked: true };
  }
  const lead = await populate(BuyRequirement.findOne({ _id: leadId, ...(await eligibilityFor(user, now)) }));
  if (!lead) throw ApiError.notFound('This lead is no longer available');
  const membership = await membershipFor(user, now);
  if (!membership) throw new ApiError(402, 'Choose a membership plan to buy leads', 'PLAN_REQUIRED');
  const limitError = (quota) => new ApiError(402, `You have used all ${quota} leads of your plan for this period. Upgrade your plan to buy more.`, 'LEAD_LIMIT');
  const before = membershipSummary(membership, now, await usage(user, membership, now));
  if (before.remaining <= 0) throw limitError(before.quota);
  // Insert first, then re-count: concurrent buys can never end above the allowance (an over-quota insert is rolled back).
  let mine;
  try {
    mine = await LeadUnlock.create({ userId: user._id, leadId, unlockedAt: now });
  } catch (err) {
    if (err.code === 11000) return { ...lead, unlocked: true };
    throw err;
  }
  const period = leadPeriod(membership.subscription, membership.plan, now);
  const inPeriod = await LeadUnlock.find({ userId: user._id, unlockedAt: { $gte: period.from, $lt: period.until, $lte: now } }).sort({ unlockedAt: 1, _id: 1 }).select('_id').lean();
  if (inPeriod.findIndex((u) => String(u._id) === String(mine._id)) >= before.quota) {
    await LeadUnlock.deleteOne({ _id: mine._id });
    throw limitError(before.quota);
  }
  return { ...lead, unlocked: true };
}
