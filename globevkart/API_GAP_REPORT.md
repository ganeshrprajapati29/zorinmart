# API gap report (mobile ↔ `/api/v1`)

Audit date: 2026-10-19. Source: `backend/src/modules/*`. Status key:
- ✅ — exists and the app uses it
- 🆕 — added for the app in this phase (with tests)
- 🟡 — interim workaround
- ⬜ — missing; the app shows "coming soon" instead of faking it

## Auth
| Endpoint (prompt) | Backend today | Status | Notes |
| --- | --- | --- | --- |
| POST /auth/register | same | ✅ | role buyer\|seller |
| POST /auth/login | same | ✅ | email or phone |
| POST /auth/send-otp, /auth/verify-otp | `/auth/otp/send`, `/auth/otp/verify` | ✅ | purpose `login` / `verify_phone`; demo code only when `MESSAGING_MODE=demo-log` |
| POST /auth/refresh, /auth/logout | same | 🆕 | **Native mode**: header `X-Client-Platform: mobile` → the refresh token is sent and read in the JSON body, never from cookies. Covered by `tests/integration/mobile-auth.test.js` (rotation, reuse detection, logout). |
| GET /auth/me | same | ✅ | |
| POST /auth/forgot-password | same | ✅ | reset link opens on the website |
| POST/DELETE /auth/device-token | — | ⬜ | needed for push notifications |
| DELETE /account | — | 🟡 | in-app request via `/contact` (topic support) until an automated anonymise-and-revoke endpoint exists |

## Marketplace
| Endpoint | Status | Notes |
| --- | --- | --- |
| GET /home, /categories, /categories/:slug, /products, /products/:slug, /suppliers, /suppliers/:slug, /regions, /regions/:slug, /plans, /faqs, /cms/:slug, /settings/site | ✅ | |
| GET /search/suggestions | 🟡 | the app calls `/products?q=&limit=6` (debounced) plus local category matching |
| GET /brands | ✅ (not used yet) | |
| Report listing | 🟡 | `/contact` topic support with the listing title |

## Buyer
| Endpoint | Status |
| --- | --- |
| POST /requirements (guest or signed in), GET /buyer/requirements, PATCH /buyer/requirements/:id/close | ✅ |
| POST /enquiries, GET /buyer/enquiries, GET /buyer/dashboard | ✅ |
| PATCH /buyer/requirements/:id (edit) | ⬜ |
| GET /buyer/quotations, /buyer/quotations/:id, /compare | ⬜ (Milestone 5) |
| POST/DELETE /buyer/saved-products | ⬜ (device-local for now) |
| Cart, checkout, orders | ⬜ (Milestone 7, needs policy approval) |

## Seller
| Endpoint | Status | Notes |
| --- | --- | --- |
| GET /seller/dashboard, POST /seller/onboarding, GET /seller/enquiries, PATCH /seller/enquiries/:id | ✅ | |
| GET /seller/profile | 🆕 | now returns `gstinMasked` (e.g. `27AB•••••••F1Z5`) to the owner and never the full GSTIN; test added |
| PATCH /seller/company | ⬜ | profile editing |
| GET/POST/PATCH/DELETE /seller/products, POST /uploads/presign | ⬜ | product CRUD + signed image uploads (Milestone 5) |
| Leads, unlocks, quotations, subscription checkout, analytics, dealer applications | ⬜ | Milestones 5–7 |

## Messaging, notifications, commerce, logistics, services
| Area | Status |
| --- | --- |
| Conversations / messages / Socket.IO | ⬜ |
| GET /notifications, push delivery | ⬜ |
| Payments (Razorpay create/verify/webhook), orders | ⬜ |
| Logistics requests / quotes / bookings | 🟡 `/contact` topic logistics |
| Services, loan enquiries | 🟡 `/contact` topics services / loans |
| Dealer applications | 🟡 `/contact` topic general |

## Envelope and conventions
- Success: `{ success, data, meta: { page, limit, total, totalPages } }`. Pagination uses `totalPages` rather than `hasNextPage`; the app derives `hasNextPage`.
- Error: `{ success:false, error:{ code, message, details[{path,message}], requestId } }`. The app shows field errors next to the inputs.
- Non-GET requests from browsers are origin-checked. Native apps send no `Origin`, so they pass.
- An OpenAPI document is still pending (it will be generated once the Milestone 5 modules exist).
