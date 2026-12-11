# Leads and subscription allowances

Admin > Leads & bulk import supports manual create/edit/delete and UTF-8 CSV import. Download the template, fill its header columns, upload, validate, review row errors, then import. Excel/Sheets files must be exported as CSV. Limits: 1,000 lead rows and 2 MB per upload. Preview never writes data. Invalid rows require correction or explicit skip approval; repeated imports skip duplicates and do not overwrite existing leads.

Admin > Plans controls the audience, price, duration, included lead quantity, additional free leads and reset period. The total allowance is **lead quota + additional free leads**. Weekly periods are seven days from membership start; months use the signup day with month-end clamping; term periods use the configured duration. Default free plans continue across terms. Paid plans require an admin assignment and expire on their configured date.

To grant free leads automatically, create a zero-price plan, set its allowance, enable visibility and select **Automatic free default for this audience**. One active default is allowed for each audience. A matching audience default takes precedence over an Everyone default. No configured or assigned plan means zero distributed leads. Existing pricing plans are not automatically assigned as paid memberships.

Admin > Subscriptions & lead access assigns/renews an active user plan. Each member has one current assignment. Assignment and renewal intentionally start a fresh allowance. Cancelling or expiring an assignment falls back to an available free default. Future assignments are preserved. Assigned plan records cannot be deleted; deactivate them to withdraw access. Editing plan quotas changes member access immediately without reassigning users.

Members use `/leads` on the website or **My leads & plan** in app version 1.0.7+8. Buyer and vendor dashboards link there. Pricing and member screens read the same plan fields. For accounts with multiple roles the lead audience is seller, then logistics, provider, then buyer; Everyone plans work across all audiences. Numeric lead promises in legacy free-text marketing features are excluded from customer display, so the structured allowance remains authoritative.

Only approved, open/quoted, unexpired leads for the member audience are eligible. Sellers with configured categories match those categories and their subcategories. A member's own RFQs are excluded. Contacts are allocated to a persistent per-member ledger before returning a paginated page; optimistic revision checks prevent concurrent requests from exceeding the allowance. Refreshes, new lead arrivals and pagination cannot rotate through additional contacts. Withdrawn leads disappear but still count as contacts already allocated in that period. Reducing a quota hides excess allocated contacts. Increasing it adds only the unused difference.

Distributed leads are separate from a buyer's own RFQ records and enquiries sent directly to a seller. Those owned records remain in their normal dashboards. All lead/subscription changes are validated, permission checked and audited. This release does not collect subscription payments or process refunds.

Relevant APIs: public authenticated `GET /api/v1/leads`, `GET /api/v1/membership`; admin `/api/v1/admin/leads`, `/leads/import`, `/leads/import-template`, `/memberships`, `/membership-users`. CSV audience accepts `vendor` as an alias for `seller`.

## Lead system — Excel upload and lead management (Nov 2026)

Admin > Leads is the client's "Lead System – Bulk Lead Management" screen.

- **Excel format** (download from *Excel template*): `Title` (Mr./Ms.), `Name`, `Phone`, `E-Mail`, `Category`, `City`, `State`, `Message`, `Source`, `Page Link`, `Status`, optional `Lead For`. `.xlsx` or CSV, up to 5 MB and 2,000 rows. Phone numbers such as `+91 98765 43210` are normalised; only Phone is mandatory.
- **Category** cells may list several names (`EV Scooter, EV Rikshaw`). Client names (EV Scooter, EV Motorcycle, EV Rikshaw, EV E-Loader, EV E-Cart, EV Cargo Vehicle, EV Battery, EV Charger, EV Parts & Accessories, CKD / SKD Kits) and catalogue category names are matched automatically; anything else is kept as "Other category". Rows with an empty Category use the categories ticked in the upload dialog.
- **Lead for** (Manufacturer / Dealer), **Source** (Facebook, Instagram, Google, Website, WhatsApp, IndiaMART, TradeIndia, Other) and **Status** (New, Follow Up, In Progress, Converted, Not Interested, Rejected) are stored per lead, filterable, and shown as a status summary. Status can be changed inline or in bulk; leads can be exported to Excel in the same columns.
- Rejected and Not Interested leads are no longer distributed to members or Facebook lead packs.
- Ticking *Sell through Facebook lead packs* imports the rows as Facebook pack leads (also works with Meta Leads Center CSV/TSV exports). The original CSV template (`title,name,phone,…,categorySlug`) is still accepted.
- APIs: `GET /admin/leads` (filters `q, crmStatus, leadSource, leadFor, categoryId, state`; `meta.counts` per status), `GET /admin/leads/export`, `GET /admin/leads/import-template` (`?format=csv` for the old CSV), `POST /admin/leads/import`, `PATCH /admin/leads/:id/status`, `POST /admin/leads/bulk`.
