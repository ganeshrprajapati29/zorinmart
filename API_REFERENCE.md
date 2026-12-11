# API reference (v1)

Base URL: `/api/v1`. All responses use one envelope:

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 52, "totalPages": 3 } }
{ "success": false, "error": { "code": "BAD_REQUEST", "message": "Validation failed", "details": [{ "path": "phone", "message": "…" }], "requestId": "…" } }
```

Status codes: `200` OK · `201` created · `400` validation · `401` not authenticated / expired · `403` role or suspension · `404` not found or not owned · `409` conflict / onboarding required · `413` payload too large · `429` rate limited · `500` internal.

Auth: `Authorization: Bearer <accessToken>` (15 min). Browsers receive the refresh token as an HttpOnly cookie `gek_rt` scoped to `/api/v1/auth`. Native apps send `X-Client-Platform: mobile`; the refresh token is then returned as `data.refreshToken` and must be sent back in the body (`{ refreshToken }`) to `/auth/refresh` and `/auth/logout`. In that mode the cookie is never read.

## Public catalogue
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | DB status |
| GET | `/home` | Banners by placement, homepage CMS copy, category tree, showcase sections, regions |
| GET | `/categories` | Tree with published product counts |
| GET | `/categories/:slug[/:subslug]` | Category, children with counts, breadcrumbs |
| GET | `/products`, `/search` | Query: `q, category, sub, state, seller, brand, minPrice, maxPrice` (₹), `moqMax, verified, featured, sort (relevance\|newest\|price_asc\|price_desc\|popular), page, limit≤60` |
| GET | `/products/:slug` | Product, seller summary, related products, breadcrumbs (increments views) |
| GET | `/suppliers` | Query: `q, state, category, type, verified, page, limit` |
| GET | `/suppliers/:slug` | Supplier profile and up to 24 products |
| GET | `/brands`, `/brands/:slug` | Brand directory and detail |
| GET | `/regions`, `/regions/:slug` | Regions with product and supplier counts |
| GET | `/banners` | Active hero banners keyed by placement (respects schedule) |
| GET | `/settings/site` | Footer links, contact info, socials |
| GET | `/cms/:slug`, `/faqs`, `/plans?audience=seller` | Content |
| GET | `/sitemap.xml` | XML sitemap |

## Public forms (rate-limited: 10 per 15 min per IP; honeypot field `website` must be empty)
| Method | Path | Body |
| --- | --- | --- |
| POST | `/requirements` | `title, categoryId?, name, phone, email?, quantity, unit, state, city, message?, source` → `201 { id, moderationStatus }`; an identical repeat within 10 minutes returns `200 { id, duplicate: true }` |
| POST | `/enquiries` | `productId` or `sellerSlug`, `name, phone, email?, quantity?, message` |
| POST | `/contact` | `name, email, phone?, topic (general\|advertise\|logistics\|loans\|services\|support), subject?, message` |
| POST | `/newsletter` | `email` (idempotent) |

If a valid access token is sent, RFQs and enquiries are attached to that user.

## Auth (rate-limited: 20 per 15 min per IP)
| Method | Path | Body / notes |
| --- | --- | --- |
| POST | `/auth/register` | `name, email, phone, password (8+, letter + number), role (buyer\|seller)` → session + phone OTP issued |
| POST | `/auth/login` | `identifier` (email or phone), `password` |
| POST | `/auth/otp/send` | `phone, purpose (login\|verify_phone)`; `verify_phone` requires auth. 45 s resend cooldown |
| POST | `/auth/otp/verify` | `phone, code, purpose` → session. Codes are single-use, expire after 10 min, max 5 attempts |
| POST | `/auth/refresh` | Rotates the cookie. Reusing a rotated token revokes the whole session family. Without a cookie it returns `data: null` |
| POST | `/auth/logout` | Revokes the current refresh session |
| GET | `/auth/me` | Current user (and seller profile summary) |
| POST | `/auth/forgot-password` | `email` → always 200 (no account enumeration) |
| POST | `/auth/reset-password` | `token, password` → revokes every session |

In non-production environments, OTP responses include `devCode` because no SMS provider is configured.

## Buyer (role `buyer`)
| Method | Path |
| --- | --- |
| GET | `/buyer/dashboard` |
| GET | `/buyer/requirements?page&status` |
| PATCH | `/buyer/requirements/:id/close` |
| GET | `/buyer/enquiries?page` |

Ownership: records created while signed in, plus guest records with the same phone number once that number is OTP-verified.

## Seller (role `seller`)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/seller/dashboard` | `{ onboardingRequired: true }` until a profile exists |
| GET | `/seller/profile` | Own profile; GSTIN only as `gstinMasked` |
| POST | `/seller/onboarding` | `legalName, publicName, businessType, city, state, gstin?, yearEstablished?, about?, categoryIds[]` |
| GET | `/seller/enquiries?page&status` | Own enquiries only; `409 ONBOARDING_REQUIRED` before onboarding |
| PATCH | `/seller/enquiries/:id` | `status (read\|replied\|closed\|spam)`; another seller's ID returns 404 |

Planned endpoints (products, leads, quotations, chat, orders, payments, admin and the rest) are listed per milestone in `IMPLEMENTATION_PLAN.md`. An OpenAPI document will be generated once those modules exist.
