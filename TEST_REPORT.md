# Test report — 2026-10-19

Environment: Windows 11, Node 24.13, MongoDB 8.2 (local), Chrome headless for visual checks.

## Automated
| Check | Command | Result |
| --- | --- | --- |
| Backend lint | `npm run lint --prefix backend` | ✅ 0 problems |
| Frontend lint | `npm run lint --prefix frontend` | ✅ 0 problems |
| Backend integration tests | `npm test` | ✅ 23 / 23 passed (2 files) |
| Frontend production build | `npm run build` | ✅ built; main bundle 515 kB (157 kB gzip); routes are code-split |

### Covered by the integration tests
- Health check, category tree counts (drafts excluded), pagination meta, price filter, keyword search, invalid query params (400), 404 for unknown and draft products, product detail and breadcrumbs.
- RFQ validation errors, pending-moderation storage, duplicate submission handling, honeypot rejection, enquiry for an unknown product (404), malformed JSON (400 envelope).
- Auth: weak password, register (HttpOnly cookie, no password hash in the response), duplicate account (409), `/me` with valid, missing or invalid token, expired token, identical error for unknown user and wrong password, phone login, refresh rotation, revocation of the token family on reuse.
- OTP: wrong code, correct code, single-use codes, guest RFQ linked only after phone verification.
- Seller ownership: onboarding required (409), another seller's enquiry is not listed and cannot be updated (404, record unchanged), buyer blocked from seller endpoints (403).

## Manual / browser verification
- Homepage at 1440, 768 and 390 px: all sections render from API data, no horizontal overflow, no console errors.
- Pages checked at 1440 px: category, product detail, suppliers, supplier detail, region, post-requirement wizard, packages, search, loans, about, 404. Login and product detail also checked at 390 px.
- Browser flows that wrote to MongoDB:
  - Product card → Send Enquiry modal → submit → enquiry saved with the product ID.
  - Register as seller → OTP verify (development code) → redirected to the Seller Centre onboarding screen; user saved with roles `buyer, seller` and a verified phone.
  - The test records were deleted from the development database afterwards.

## Not yet tested / known gaps
- No frontend unit or end-to-end test suite yet (Playwright is planned for Milestone 8).
- Prerendering for SEO is not built; metadata is client-rendered.
- Screen-reader pass and Lighthouse audit not yet done; keyboard focus styles and ARIA labels are in place.
- The reference screenshots were not available, so there is no pixel comparison yet.
