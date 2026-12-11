# Decisions needed from the client

Items below are **not** specified in the requirement PDF. Where the build needed a value, a configurable default was used and is flagged here. Nothing in this list should be presented to users as an approved policy.

## Reference material
1. **Reference screenshots / PDF** — the requirement PDF and the eight eB2bMart screenshots were not available in the development environment. The homepage follows the written section-by-section specification. Please attach them so layout can be compared pixel-by-pixel.

## Brand & contact
2. **Company contact details** — support email, phone, WhatsApp number and up to three office addresses. The footer hides these blocks until real values are entered (`settings.site` in MongoDB).
3. **Social media URLs** — Facebook, Instagram, LinkedIn, YouTube, X. Icons appear only when URLs exist.
4. **Logo** — an original placeholder mark (globe + bolt) is in `frontend/public/logo.svg`. Confirm or supply final artwork.

## Commercial rules (defaults in use are provisional)
5. **Seller plan prices & quotas** — seeded as Starter (free, 5 leads/month), Growth (₹14,999/yr, 15 leads/week), Leader (₹39,999/yr, 50 leads/week), all marked `isProvisional`. The packages page shows a "pending approval" notice.
6. **Lead distribution** — how many sellers receive each RFQ, matching rules (category/state/plan), exclusivity windows, rollover of unused leads, timezone for weekly periods.
7. **Lead unlock pricing** — whether leads are unlocked from quota only or can be bought individually.
8. **Guest submissions** — currently guests can post RFQs and send enquiries without an account (stored as unverified, pending moderation, rate-limited, honeypot-protected). Confirm whether OTP should be mandatory before an RFQ is shared with suppliers.
9. **Dealer territory exclusivity** — whether OEMs can grant exclusive territories.

## Payments & orders
10. **Payment gateway** — Razorpay assumed; need sandbox and live keys, webhook secret, GSTIN for invoices.
11. **Online purchase flow** — whether the platform collects payment (marketplace/escrow) or buyers pay sellers directly; settlement, commissions, refunds and cancellation windows.
12. **Refund & shipping policies** — the published pages are drafts and say so.

## Services
13. **SMS / WhatsApp / email providers** — vendor choice (e.g. MSG91, Gupshup, AWS SES) and DLT template registration for OTP SMS.
14. **Loan partners** — list of banks/NBFCs, consent wording reviewed by legal, document-handling policy. The platform will only refer; it never approves loans.
15. **Logistics partners** — onboarding criteria, whether GPS tracking is integrated, liability for battery transport.
16. **Legal pages** — Privacy Policy and Terms are drafts that require legal review before launch.

## Infrastructure
17. **Hosting & domain** — production domain, hosting provider, MongoDB Atlas tier, image CDN (Cloudinary vs S3 + CloudFront), backup retention.
