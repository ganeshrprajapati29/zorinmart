# Admin console — status and gaps

Source status as of 8 Nov 2026. The CRUD changes below require deployment of both the API and frontend.

**COMPLETE** means the module works end to end on real data. **PARTIAL** means it works, but only part of what was asked for is done. **BLOCKED** refers to external integrations or business workflows. Administrative record management is now available for the modules listed below without those integrations.

## CRUD coverage added on 8 Nov 2026

Lead imports and real member plan assignments now replace the earlier manual subscription bookkeeping UI. See [leads and subscriptions](leads-and-subscriptions.md) for setup, quota rules and API coverage. The old operations-record API remains historical bookkeeping; it does not grant access.

- Users: create buyer accounts, edit identity, deactivate accounts and revoke sessions. Staff grants use the separate Staff module; linked seller profiles must be removed before deleting their owner account.
- Sellers: edit business details, categories and GSTIN; changing GSTIN resets verification. Location changes update product locations. Existing seller creation, moderation and deletion remain available.
- Vendor applications: create applications from the console; existing application editing, review, KYC viewing and deletion remain available. Admin-created applications start without documents or approval.
- Requirements, enquiries, loans, transport and contacts: create, edit and delete real records. Existing moderation, quote and customer notification workflows remain separate. Enquiry status can be updated from its list.
- Brands and plans: add deletion alongside their existing create/edit forms. Brands in use cannot be deleted.
- Staff: edit names/emails and remove console access with session revocation. Self-removal and removal of the last active super admin are blocked. Custom roles support naming, permission editing and deletion when unassigned; system roles are protected.
- Quotations, orders, payment/refund bookkeeping, subscriptions, dealer network, ads, disputes and campaign plans: paginated, searchable CRUD through `/api/v1/admin/operations/:module`. Each module uses a separate permission, status list and field allowlist. Records are stored in `OperationsRecord`, scoped by module, and mutations are audited.

The operations modules manage records entered by staff. Payment/refund entries do not initiate gateway transactions; subscriptions do not grant seller entitlements; ads do not publish banners; campaign plans do not send messages. Existing Banners and Push notifications handle publishing and sending. Online checkout, recurring billing, seller quotation acceptance and automated campaign scheduling remain separate work.

New write APIs for existing resources use `/api/v1/admin/records/:resource` (POST) and `/api/v1/admin/records/:resource/:id` (PATCH), with DELETE on the existing resource URL. All new endpoints run behind admin authentication, permission checks, validation and mutation audit logging. Dashboard, reports, audit history and system health remain derived or read-only views.

## COMPLETE

| Module | Notes |
|---|---|
| Admin sign-in (`/admin/login`) | Separate admin tokens and session cookie. Mandatory TOTP two-factor sign-in with 10 recovery codes. Lockout after 5 failed attempts. 30-minute idle timeout and 12-hour maximum session. Forgot/reset password and forced password change. Session list with revoke. |
| Roles and permissions (RBAC) | 10 system roles plus custom roles. Every API route checks its permission. Super admin cannot lose access. |
| Audit log | Every successful admin change and every sign-in is logged with actor, IP, user agent and before/after values. Filterable. |
| Dashboard | Live KPIs, 30/90-day trends, RFQ funnel, breakdown by category and by state, and integration status. |
| Users, buyers, sellers | Search, detail drawer, suspend/reactivate, seller detail page. |
| Seller verification | Approve or reject with a reason; the seller is notified. |
| Catalogue | Product moderation and editing, categories (CRUD, reorder, unique slugs), brands. |
| RFQ / enquiries moderation | Approve or reject requirements; enquiry list. |
| Plans | Create and edit membership plans (display only; no payments). |
| CMS | Homepage draft → publish with version history and restore. Site settings. Pages (privacy, terms, refund, shipping, about) and FAQs. |
| Banners | Draft or published, start/end scheduling, safe links only. |
| Media library | Uploads re-encoded to WebP; a file that is in use cannot be deleted. |
| Mobile app control | Minimum and latest version, store link, maintenance mode, announcement bar, feature flags. App version 1.0.1+2 reads these settings. |
| Notifications | Push and in-app broadcast. Delivery needs Firebase keys (see below). |
| Reports and export | Summary and CSV export, protected against spreadsheet formula injection. Every export is audited. |
| Vendor applications | 'Become a Vendor' 5-step form for the 12 categories in the client sheet. KYC documents are stored privately in GridFS, never public. Admin can list, filter, view, open documents, edit, set status, create the seller account and delete. Vendors (sellers) can also be permanently deleted. |
| Membership plans | Vendor ₹999/month with a 15-day trial, and Dealer ₹499/month, from the client sheet. Display only; no online payment. |
| Staff | Invite with a one-time password, change role, reset 2FA, revoke sessions, unlock. |
| System health | API, database, storage, integration and security status. |

## PARTIAL

| Module | What works | What is missing |
|---|---|---|
| Lead distribution | Sellers are notified of new enquiries. | Paid lead quotas and automatic matching rules need business rules. |
| Dealer network | Dealer applications and manual network record CRUD. | A dedicated dealer onboarding workflow. |
| Campaigns | Campaign planning CRUD plus broadcast push and in-app messages. | Automatic segmentation, scheduling and email delivery. |
| Support | Contact and support request CRUD with status tracking. | A ticketing system with SLAs and assignment. |
| Logistics and loans | Request CRUD, quotes, notes and status updates. | Partner portals and quote acceptance. |

## Integration gaps (manual record CRUD is available)

| Module | Needs |
|---|---|
| Payments, refunds, subscriptions billing | A Razorpay (or similar) account with API keys and a webhook secret. Approved GST invoicing and refund rules. |
| Online orders | Automated checkout, which depends on payments. |
| Seller/buyer quotation workflow | The quote format and acceptance rules. |
| Paid leads | Pricing and quota rules. |
| Automated ad serving | An ad inventory, tracking and pricing model. |
| Automated dispute handling | A dispute policy and escalation rules. |

## Credentials the owner still needs to supply

These go in `/srv/zorinmart/.env` on the server; then restart the API with `docker compose up -d api`.

- `APITXT_AUTH_KEY`: OTP SMS. Without it, mobile OTP sign-in returns an error. There is no mock OTP in production.
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `ADMIN_NOTIFY_EMAILS`: email for password reset, alerts and enquiries.
- `FIREBASE_SERVICE_ACCOUNT_BASE64`: server-side push. The app also needs `google-services.json` and a rebuild.
- Create the `support@zorinmart.in` mailbox. The privacy policy, delete-account page and Play listing all use it.
