# Backend deployment

The API can run as a Node service or using `compose.production.yml`. The production compose file deploys only the API, uses an external MongoDB, and binds port 5050 to loopback for an HTTPS reverse proxy. It does not deploy TLS, DNS, a database or messaging providers for you.

## 1. Prepare production services

- Create an authenticated MongoDB database/user with access restricted to this application's database. Permit connections from your server, enable backups, and retain the connection URI privately. Never use the local demo seed against a live database: it deletes catalogue/content collections.
- Set up your frontend domain and HTTPS. Prefer serving `/api` on the same domain using the supplied Nginx location example (`infra/nginx/api-production.conf.example`).
- Configure an SMS and email gateway. These integrations are required because signup, phone verification and password reset depend on them. The application includes a generic HTTP adapter; you must supply a gateway that maps it to your provider's API and approved SMS templates.

Gateway contract: HTTPS POST, `Authorization: Bearer MESSAGING_WEBHOOK_TOKEN`, JSON `{channel:"sms",to,text}` or `{channel:"email",to,subject,text}`. Return 2xx only after the provider accepts the message. Requests time out after 10 seconds and are not retried automatically. Keep tokens, OTPs and reset links out of gateway logs. Provider delivery and Indian SMS template/DLT setup must be verified with your chosen provider before launch.

## 2. Configure secrets

Copy `backend/.env.production.example` to `backend/.env.production` (this real secret file is ignored by Git). Replace every example URL and credential. Generate three independent secrets, each using:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Use two for JWT access/refresh and configure the third both here and at your messaging gateway. Set `CLIENT_ORIGINS` to comma-separated exact HTTPS origins without trailing slashes; set `PUBLIC_SITE_URL` to the frontend HTTPS URL. `TRUST_PROXY_HOPS=1` assumes exactly one trusted reverse proxy and no public access to the API port. Change it to match your actual hosting network; use 0 for direct access.

Keep `COOKIE_SAME_SITE=lax` for a frontend and API on the same site. Different sites require `none`, HTTPS and browsers that permit third-party cookies; using the same site is more reliable. For a separate API origin set the frontend build variable `VITE_API_URL=https://api.your-domain.com/api/v1` and rebuild the frontend. Never put server secrets in Vite variables.

## 3. Deploy

From the repository root on a Docker host:

```sh
docker compose -f compose.production.yml up -d --build
docker compose -f compose.production.yml ps
docker compose -f compose.production.yml logs --tail=100 api
curl --fail http://127.0.0.1:5050/api/v1/health
```

Configure your HTTPS proxy to forward `/api/` to `127.0.0.1:5050`, using the Nginx snippet provided. The snippet is for a host-level proxy, not a proxy container. Port 5050 remains private. Do not expose local MongoDB/Redis ports on a public host. `docker-compose.yml` is a development preview, not the production deployment file.

Initialize indexes and missing categories/regions safely (no demo sellers/products, no deletions or overwriting existing content):

```sh
docker compose -f compose.production.yml run --rm api npm run db:init
```

To create the first admin, temporarily set `SEED_ADMIN_EMAIL` and a unique `SEED_ADMIN_PASSWORD` (12+ characters) in the production env file and run `docker compose -f compose.production.yml run --rm api npm run admin:create`. Remove these values afterwards. Existing accounts are never overwritten or promoted. This provisions an account only; it does not implement admin management APIs/UI.

For a managed Node host, use `backend` as the service root, build command `npm ci --omit=dev`, start command `npm start`, Node 22 or newer, and set the same environment variables in its secret settings. The hosting platform may override `PORT`. Health check path: `/api/v1/health`. Set proxy hops to match the platform. Do not upload `.env` files.

## 4. Validate before accepting users

### Hostinger Node.js deployment

For this backend use framework Express, application root `backend`, entry file `src/server.js`, start command `npm start`, install/build command `npm ci --omit=dev`, and Node.js 22 or newer. This API has no compilation/output directory. Configure production variables in hPanel from `backend/.env.production.example`, including real MongoDB access, distinct JWT secrets and messaging gateway settings. Let the host supply `PORT` and keep `HOST=0.0.0.0`. Apply changes with a redeployment.

After deployment open `https://goldenrod-porcupine-224781.hostingersite.com/health` for process status, and `/api/v1/health` for database readiness. If either shows the hosting HTML 503 page rather than JSON, inspect the application's runtime/startup logs. In particular look for `Invalid environment configuration`, MongoDB connection errors, missing dependencies or an incorrect entry file. A successful build alone does not prove the Node process started. This repository does not grant access to your hPanel or deploy code automatically.

Hostinger reference: https://www.hostinger.com/support/fix-failed-to-build-application-error-hostinger-node-js/

- Opening the backend `/` or `/health` (also `/healthz`, `/api/v1/live`) returns 200 with `ZorinMart backend is running`, uptime and timestamp. These are process/liveness checks. `/ready` and `/api/v1/health` return 200 only with MongoDB connected, otherwise 503; use these for readiness/traffic routing. Do not replace readiness with liveness to conceal a database failure.
- An HTML "Service Unavailable" page may come from the hosting proxy before Express receives the request. Check service logs, `npm start`, the platform-assigned `PORT`, environment validation failures and MongoDB connectivity. Adding a route cannot fix a process that never starts. The current server connects to MongoDB before listening and exits if that initial connection fails.
- Check categories/products/home/settings through the public HTTPS frontend. Run `db:init` for taxonomy; import reviewed CMS/site content and real catalogue data through a controlled process. The demo seed is destructive and is not a production initializer.
- Test registration, actual SMS receipt, OTP verification, password login, refresh/logout and a real password reset email over HTTPS. Confirm cookies are Secure/HttpOnly and allowed origins match your domain.
- Restart the container and confirm data persists in your external database. Verify your database backup restore procedure independently.

## Operations and limits

Run `npm run lint --prefix backend` and `npm test --prefix backend` before release; tests require a local MongoDB and use a separate `_test` database. Update with `docker compose -f compose.production.yml up -d --build`; preserve a previous image tag for rollback. Logs are JSON with bounded container log rotation. The container runs as a non-root user with a read-only filesystem, drops capabilities, and handles SIGTERM with a bounded shutdown.

Start with one API instance: rate limits use per-process memory. Redis is not integrated with rate limiting despite the existing reserved REDIS_URL variable. Multiple replicas require a shared limiter/session race review. Payment processing, media upload and admin management APIs/UI are not implemented by this deployment setup; reserved Razorpay/Cloudinary environment fields do not enable those features. This setup prepares the existing APIs for deployment and does not complete unfinished marketplace features.

Reference: Express health checks and graceful shutdown https://expressjs.com/en/advanced/healthcheck-graceful-shutdown/ and Docker build context guidance https://docs.docker.com/build/concepts/context/.

## Client demo on the shared VPS (72.60.110.25)

Live at **https://zorinmart.72-60-110-25.sslip.io** (Let's Encrypt certificate, auto-renewed by `certbot.timer`, webroot `/var/www/zorinmart-acme`).

- Isolated Docker Compose project `zorinmart` in `/srv/zorinmart` (`compose.yml`): `zorinmart-api` on `127.0.0.1:5020`, plus `zorinmart-mongo` (auth on, WiredTiger cache 0.25 GB) and `zorinmart-redis` on a private network with no host ports. Other projects on the server (khatupay, calc) are separate and untouched.
- Secrets are only in `/srv/zorinmart/.env` (mode 600, generated on the server). They are not stored in this repo.
- Nginx site: `/etc/nginx/sites-available/zorinmart` serves `/srv/zorinmart/frontend` and proxies `/api/` and `/sitemap.xml` to port 5020.
- `MESSAGING_MODE=demo-log`: no SMS or email is sent. OTPs are shown in the UI and written to the API log. **Remove this flag and configure the messaging gateway before any real launch.**
- The database contains the fictional demo seed.

Redeploy after code changes:
1. Locally: `VITE_SITE_URL=https://zorinmart.72-60-110-25.sslip.io npm run build --prefix frontend`
2. Upload `backend/` (without `node_modules`, `.env`, `.git` or `tests`) to `/srv/zorinmart/app/backend`, `infra/Dockerfile.server` to `/srv/zorinmart/app/infra/`, and `frontend/dist/*` to `/srv/zorinmart/frontend/`.
3. On the server: `cd /srv/zorinmart && docker compose -f compose.yml up -d --build api && curl -s http://127.0.0.1:5020/api/v1/health`

### 2026-11-18: demo updated to latest source

Bundle `.deploy-artifacts/demo-20261118.tgz` (SHA-256 `a6b46c407164d6aa86e190fd9ccba0cfadb83b8678a8bb14271c7a83692f193e`) contains `app/backend`, `app/infra`, `frontend` (built for the sslip.io URL) and `uploads/{regions,catalog}` photos. Uploaded to `/srv/zorinmart/releases/`. Backup taken before the change: `/srv/zorinmart/releases/before-demo-20261118T122305Z` (mongodump + app/frontend/compose/.env/nginx) and image `zorinmart-api:before-demo-20261118T122305Z`.

Server changes: `./uploads` bind-mounted to `/app/uploads` (owner 1000:1000), Nginx proxies `/uploads/` to the API, and `client_max_body_size` was raised to 50m. Ran `db:init` and `sync-regions.js --apply`. Before the release, 183 backend tests, lint and the build passed. Notes: `MESSAGING_MODE` is no longer read by the code, so OTP sign-up fails until `APITXT_AUTH_KEY` is set. The demo database has no staff/admin account; create one with `admin:create`.

Useful commands: `docker compose -f compose.yml ps`, `docker compose -f compose.yml logs --tail=100 api`. To read demo OTPs from the log: `docker logs zorinmart-api 2>&1 | grep DEV`.

## Production: zorinmart.in (client VPS 187.127.108.131) — live since 2026-10-20

### 2026-11-29: client PDF — posters, battery variants, place order, parcel / loans, lead formats

`prod-20261129a` (SHA-256 `b726d826564b507684bce42e9acb738eb870022137c6c213f263a4666d093bd2`). Backup: `releases/before-prod-20261129a-20261129T130500Z`.
- **Typing fix:** `Modal` no longer re-runs its focus effect when callers pass an inline `onClose`. Previously, typing in the truck form and other modals jumped back to the first field.
- **Banners:** a "Full poster" toggle on banners makes the uploaded image fill the whole hero tile (eB2Bmart style).
- **EV forms:**
  - "Battery details" are now variants: type, condition, chemistry, V, Ah, charging time, range, warranty (e.g. "1 + 2"), price and remarks, with "Add variant". The old "Battery options" section was removed.
  - Older battery data is moved into the first variant.
  - The Summary table shows Colour × Battery with warranty and price worked out, and remarks typed by the seller. The product page shows the battery variant table and the price summary.
- **Other products:** "Colours & variants" rows now have warranty terms and photos. Choosing a variant switches the gallery.
- **Place order** on every product, including price-on-request ones (`POST /order-requests`):
  - The request goes to the seller's Enquiry inbox with an "Order" badge.
  - The buyer immediately sees the seller's company details: name, phone, WhatsApp, e-mail, address and GSTIN.
  - Cart order pages also show the company details.
- **Seller panel:** "My Trucks" and received truck bookings are shown only to transporters (`GET /seller/capabilities`: logistics vendor category or role, or already has trucks). New entries: "Book a Truck", "Parcel Pickup" (`/seller/parcel`) and "Loan Apply" (`/seller/loans`).
- **Buyer:** "Parcel & Loans" (`/buyer/services`) shows only the parcel pickup and loan forms with their request lists. Parcel uses the new transport load type `parcel`.
- **Leads:**
  - Excel templates in the client formats: the mobile no. format (Lead For, Category, Date, Title, Name, Phone, E-Mail, City, State, Pin Code, Message, Source, Page Link, Status), and the Facebook format, where the phone is optional if a page link is given.
  - New fields `pincode` and `leadDate`.
  - Members see leads in the same table format with a category filter. The page link is hidden until the lead is bought. Facebook pack leads use the same table.
- Ran 215 backend tests, lint for both apps and the build. Headless renders of EV and price-on-request product pages and the home page showed no console errors. Live smoke checks passed.

### 2026-11-23: GST and PAN documents optional at registration

`prod-20261123a` (SHA-256 `3e914c61a60b120777226a3fd2d3e4588175814e938f5ee277e3c00429e905b6`). Backup: `releases/before-prod-20261123a-20261123T175419Z`. In "Become a vendor", the GST certificate and PAN card are now optional for every category. This replaces the earlier "GST or PAN — any one" rule and the PAN requirement for banking, legal, digital marketing and accessories. The GST number field was already optional, and the backend never required these documents. Ran vendor tests, lint and the build. Checks after deploy: home, `/become-a-vendor` and health returned 200, and the live bundle matches the build.

### 2026-11-22 (c): category-wise leads, dynamic form fields, truck address

`prod-20261122c` (SHA-256 `481a188c24bc8c64ae9196029177283da406d82d60728710975d478b6b467637`). Backup: `releases/before-prod-20261122c-20261122T163245Z`.
- **Leads by category:** sellers see only leads of their categories (profile categories plus the categories of their own listings, with sub- and parent categories) plus uncategorised leads. "Lead for: Manufacturer" goes to manufacturer / OEM / importer sellers, and "Dealer" goes to dealer / distributor / trader sellers. The same applies to Facebook packs ordered without categories.
- **Contact details:** phone numbers and e-mails written in a lead's title or message stay hidden until the lead is bought. Contact-type columns of Meta exports are no longer copied into the message.
- **Charger form:** the "Compatibility & technical specifications" section now has only Volt, Ah, Cut off and Price.
- **Admin → Product form fields** (`/admin/form-fields`, Setting `listingForms`): per form (EV 2-Wheeler, E-Rickshaw, Charger, CKD) the admin can hide or show built-in fields, make them required or optional, and add, hide or remove extra fields (text, number or dropdown). The seller form and validation follow it immediately, and the product page shows the extra values with their labels. Sellers can still add their own rows under "Extra specifications".
- **Trucks:** listings now have vehicle make/model, body type, length, driver name and mobile, and the truck's current address. A "From" search also matches that address, city or pincode. Bookings require a pickup address (drop address optional). The driver's contact is shown to the buyer after confirmation. The transporter can add a note with every status change, and the buyer panel shows the status history.
- Ran 208 backend tests and lint, and the frontend lint and build. Headless Chrome renders of a product, a charger and truck search pages showed no console errors.

### 2026-11-22: banner fix, colours / warranty / battery pricing, charger form, currency, CKD packing list, truck booking

- `prod-20261122a` (hotfix): the homepage hero showed empty slots because two banners shared one slot each. Extra banners now fill empty hero slots (centre first). The admin Banners page warns about shared or empty slots. Backup: `releases/before-prod-20261122a-20261122T042922Z`.
- `prod-20261122b` (SHA-256 `719f6536b105f74cc80651d92804666ba63806451b21fb98b0f85055e195a084`). Backup: `releases/before-prod-20261122b-20261122T050518Z`, Nginx `/root/zorinmart-nginx.bak2`.
  - Vehicle models have two prices: without warranty and with 1-year warranty.
  - Colours are dynamic rows, each with its own photos and optional prices. Battery options are dynamic rows added to the vehicle price. Every colour × warranty × battery combination is a cart option.
  - The product page has a colour / warranty / battery picker. Choosing a colour switches the gallery to that colour's photos.
  - Charger listing form follows the client sheet.
  - Product currency is selectable (INR, CNY, USD, EUR, AED, GBP, JPY). Non-INR listings show prices in that currency and are enquiry-only, with no cart.
  - CKD form adds colour-wise quantities and a packing list. The factory Excel can be uploaded through `/seller|admin/products/packing-list`, and the packing list is shown on the product page.
  - New truck module:
    - Transporters list trucks at `/seller/trucks`.
    - Buyers search and "Add to truck" at `/trucks`, then pay a token through UPI (slabs ₹250 / 500 / 1,000 / 2,000).
    - Admin verifies the token at `/admin/trucks`; the transporter can confirm only after that.
    - Trip status: in transit → delivered. The buyer sees the transporter's contact once the booking is confirmed.
  - Nginx bulk regex now also covers the packing-list routes. Ran 201 backend tests, lint and the build. A headless Chrome render of the product and truck pages showed no console errors.
  - Android app not updated. The app's cart still lists the new options, but the colour-photo switching and the truck module are web only.

### 2026-11-21: client change list (vehicle / CKD forms, lead system, spare parts bulk upload)

Deployed `.deploy-artifacts/prod-20261121.tgz` (SHA-256 `7bea6bccf59857c0fe7e6f80e4d6bfc92246c217123ce41cfefb7bcf1d390ebe`). Backup: `/srv/zorinmart/releases/before-prod-20261121T102559Z` and image `zorinmart-api:before-prod-20261121T102559Z`. Previous Nginx site saved to `/root/zorinmart-nginx.bak`. Changes: vendor documents (GST or PAN), vehicle / e-rickshaw / CKD listing forms, category-wise product views, Excel lead system, and spare parts bulk upload with photos. See `docs/leads-and-subscriptions.md` and `docs/vendor-registration-and-listings.md`. The new backend dependency is `exceljs@4.4.0`; `npm audit fix` updated body-parser, mongoose and multer within their ranges. Nginx now has a regex location for `/api/v1/(admin/leads/import|seller/products/bulk|admin/products/bulk-parts)` with 30m body and 300 s timeouts; other API routes keep 2m. `db:init` ran to add the new lead indexes. Verified: 195 backend tests (12 new), lint for both apps and the production build passed. Live checks: public pages, health, categories, listing-fields and products returned 200. The bulk routes accept 6 MB bodies (401 without login), and other routes still return 413. No Android build in this release; the website forms are not in the app's native editor yet.

### 2026-11-18: latest source (shop orders, lead unlock, Nov 11–17 work)

Deployed bundle `.deploy-artifacts/prod-20261118.tgz` (SHA-256 `d312ef625fdd8e571ce8b073e6e3589e67fb179659c13c825a18238f6918bdb7`, frontend built with `VITE_SITE_URL=https://zorinmart.in`). Backup: `/srv/zorinmart/releases/before-prod-20261118T125018Z` (mongodump, app/frontend/compose/.env/nginx, uploads) plus image `zorinmart-api:before-prod-20261118T125018Z`. The production `.env`, compose file and Nginx were unchanged. Region photos were added to `uploads/regions` without overwriting existing files. Ran `db:init` and `sync-regions.js --apply`: 22 regions created and 14 built-in SVGs replaced with photos. Admin-set photos are kept. Before the release, 183 backend tests, lint and the build passed. Smoke checks: home, admin login, become-vendor, cart, health, categories, listing-fields, products, uploads and sitemap all returned 200. The live JS bundle matches the local build. No test orders/payments were created. No new APK was built.

### 2026-11-08: vendor registration and listing fields

Deployed `vendor-listings-20261108` to `https://zorinmart.in` on `187.127.108.131`. Image `zorinmart-api:vendor-listings-20261108` (also `latest`), SHA-256 `bb7c62376d221e43a83105f9e497201eb9d4b0f76730f50fc4955e20bebe5ce7`. Release archive: `/srv/zorinmart/releases/vendor-listings-20261108.tgz`, SHA-256 `6D6E16D35F2741F2C9F15E968335C476F5BB3355594D41435055A2D22019DC4B`. Backup: `/srv/zorinmart/releases/before-vendor-listings-20261108T112316Z`. Production environment, accounts, existing applications/listings, memberships and uploads were preserved.

Registration now has four steps without Products & services. The original category-specific catalogue controls moved into the shared seller/admin product editor; Android's native product editor uses the shared `/api/v1/listing-fields` metadata and persists the same optional listing details. See `docs/vendor-registration-and-listings.md`.

Validation: 151 backend tests and 35 Flutter tests passed; backend/frontend lint, frontend production build and Flutter analysis passed. Live smoke checks confirmed the four-step registration bundle, upload fields in the product editor, all 12 category definitions, owner product responses, payload validation, authentication guards, HTTPS pages and healthy API/database. No applications or products were created/modified during smoke checks. **No APK was built and no app version was changed**, as requested; the existing APK hash remains `D95DD85A6CB9B3F7F890C23551E38DDCCF46C03CAD8233CB30C9CA9359DD46AC`. The user will build the updated app source.

### 2026-11-08: manual UPI/bank payments and paid lead activation

Deployed release `manual-payments-20261108` to `187.127.108.131`, serving `https://zorinmart.in`. Image: `zorinmart-api:manual-payments-20261108` (also `latest`), image SHA-256 `f2506fd4d821b26243a50fc34604ad726cfd7c549841cff2504951dd2503c535d`. Release archive SHA-256: `F0CB03F9516E61EECFA7814B2E6532E5F4D1EAA7051F0C4D1F2B989019CC6DAB`. Backup: `/srv/zorinmart/releases/before-manual-payments-20261108T101935Z` (database, source/static files, environment and prior image). Existing accounts, memberships, uploads and production environment were preserved.

Website and Android checkout share the merchant's IDBI/UPI details, server-calculated GST-inclusive amounts, order QR codes, reference submission and payment history. Admin review is at `/admin/payments`; approval after checking the actual credit activates the purchased plan and its dynamic lead allowance. See `docs/manual-payments.md` for expiry, duplicate-reference protection, corrections and retry-safe activation.

Validation passed: 150 backend tests, 33 Flutter tests, backend/frontend lint, frontend production build and Flutter analysis. Production smoke checks verified authenticated admin review, member quote/history, exact bank destination and amount, QR generation, authentication guards, HTTPS pages and healthy API/database. Smoke checks created no payment orders or membership assignments; no real bank transfer was tested. Android source version is `1.0.8+9`.

Signed Android APK built and signature verified: `zorinmart/build/app/outputs/flutter-apk/app-release.apk` (package `com.zorinmart.app`, versionName `1.0.8`, versionCode `9`, minimum Android API 24). SHA-256: `D95DD85A6CB9B3F7F890C23551E38DDCCF46C03CAD8233CB30C9CA9359DD46AC`. Install this updated APK to use native manual payments; no Play Store release was published.

### 2026-11-08: previous lead release

Deployed backend and frontend release `leads-20261108` to this VPS. Docker image: `zorinmart-api:leads-20261108` (also tagged `latest`). Source and static bundle: `/srv/zorinmart/releases/leads-20261108.tgz`. Backup of database, source, frontend, environment and prior Docker image: `/srv/zorinmart/releases/before-leads-20261108T044116Z`; environment and database backup stay private on the server. Production `.env`, MongoDB, Redis and uploads were preserved.

Verified 134 backend tests, 31 Flutter tests, frontend build/lint, backend lint and Flutter analysis. Live smoke checks passed for the admin leads/plans/memberships APIs, CSV template and preview (without writing leads), authentication guards, public HTTPS pages and database readiness. See `docs/leads-and-subscriptions.md` for free defaults, paid assignments and quota rules. Android source is version `1.0.7+8`; existing app installations require an updated APK for the new lead screens.

Signed Android APK built successfully and verified with `apksigner`: `zorinmart/build/app/outputs/flutter-apk/app-release.apk` (package `com.zorinmart.app`, versionName `1.0.7`, versionCode `8`). SHA-256: `0B90D7416A26793014940B1376068B04390EC687100096A5C6E1DD54E595EB4F`. The APK is a local release artifact; no Play Store release was published.

- **Server:** Ubuntu 26.04, 1 vCPU, 4 GB RAM. Installed: Docker + Compose, Nginx, Certbot. UFW allows only 22, 80, 443.
- **Stack:** `/srv/zorinmart/compose.yml` (project `zorinmart`): `zorinmart-mongo` (**mongo:7.0** — MongoDB 8.x refuses to start on Linux kernel ≥ 6.19, see SERVER-121912; this host runs kernel 7.0), `zorinmart-redis`, `zorinmart-api` (published only on `127.0.0.1:5050`). Secrets in `/srv/zorinmart/.env` (mode 600, generated on the server).
- **Web:** Nginx site `/etc/nginx/sites-available/zorinmart` serves `/srv/zorinmart/frontend` (built with `VITE_SITE_URL=https://zorinmart.in`) and proxies `/api/` and `/sitemap.xml` to the API. `www.zorinmart.in` and HTTP redirect (301) to `https://zorinmart.in`.
- **TLS:** Let's Encrypt certificate for `zorinmart.in` + `www.zorinmart.in` (webroot `/var/www/zorinmart-acme`), auto-renewed by `certbot.timer`.
- **Data:** migrated from the demo server with `mongodump`/`mongorestore` (174 documents, 0 failures). Old sessions and OTP challenges were cleared, so everyone signs in again.
- **Messaging:** still `MESSAGING_MODE=demo-log` (no SMS/email provider). OTPs appear on screen. Before a public launch, set `SMS_WEBHOOK_URL`/`EMAIL_WEBHOOK_URL`, remove `MESSAGING_MODE`, and run `docker compose up -d api`.
- **Mobile app:** release builds use `https://zorinmart.in/api/v1` by default.

Redeploy code: upload a bundle with `app/backend` (package*.json, src), `app/infra/Dockerfile.server` and `frontend` (dist). Then run `docker compose build api && docker compose up -d api` in `/srv/zorinmart`. Static files take effect immediately; no Nginx reload is needed.

### Production configuration (2026-10-20 release)

Fill these in `/srv/zorinmart/.env` on the server, then run `cd /srv/zorinmart && docker compose up -d api`. The admin dashboard at `/admin` shows a green "Active" status for each service once it is configured.

| Variable | Purpose |
| --- | --- |
| `APITXT_AUTH_KEY` | APITxT auth key. OTP SMS is sent with their default-OTP API (`POST https://apitxt.com/api/sendOTP`, no DLT template needed). Without the key, signup OTP, OTP login and phone verification return "could not be sent" (fails safely). |
| `SMTP_HOST`, `SMTP_PORT` (465 or 587), `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Transactional email: password reset, enquiry alerts to sellers, verification and status updates. |
| `ADMIN_NOTIFY_EMAILS` | Comma-separated team inboxes that get new RFQ, loan, logistics, contact and product-approval alerts. |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | Firebase service-account JSON, base64-encoded. Enables push notifications to the app. |

- **Uploads:** product and logo photos are re-encoded to WebP and stored in `/srv/zorinmart/uploads`. Nginx serves them at `/uploads/`. Include this directory in backups.
- **Admin panel:** `https://zorinmart.in/admin` (super admin `admin@zorinmart.in`). Admins add sellers and products, approve seller submissions and RFQs (approved RFQs notify sellers in that category), manage loans and logistics (quotes and status updates notify customers), and can send push broadcasts.
- **Sample data:** the fictional demo catalogue was deleted from production on 2026-10-20. `npm run seed:sample` loads it only in development.
- **Rollback:** every deploy saves `releases/before-<timestamp>.tgz`, `env-before-*` and `nginx-before-*` in `/srv/zorinmart`.

### 2026-11-29 (b) — eB2Bmart-style poster hero (prod-20261129b)
- Home hero: when the centre banner is a "Full poster", columns become 1 : 3 : 1, the centre is 16:9 and each side poster fills half its height (matches the client's eB2Bmart reference). Posters use object-contain on white, so their own text is never cropped.
- Admin → Banners: new banners default to "Full poster"; list cards preview posters full-size; suggested sizes centre 1600×900, sides 800×650.
- Backup on server: releases/before-prod-20261129b-20261129T134117Z.

### 2026-11-29 (c) — Seeded hero posters (prod-20261129c)
- 5 ZorinMart posters in the eB2Bmart layout: frontend/public/images/hero/poster-*.webp (centre 1600×900, sides 800×650). Seed data BANNERS now uses them (poster: true).
- Production DB: the 5 old text banners were set to Draft (not deleted, can be re-published in Admin → Banners); 5 poster banners are live. Done with a one-off script piped into the API container (`docker exec -i -w /app zorinmart-api node --input-type=module - < script.mjs`; the container root fs is read-only).
- Flutter app: Banner model has `poster`; the home carousel shows posters full-size. Needs a new app build (1.0.16+18 or higher) to reach users.
- Backup on server: releases/before-prod-20261129c-20261129T142045Z.

### 2026-11-29 (d) — Full verification + product form fix (prod-20261129d)
- Verified end-to-end in a real browser (puppeteer, seller/transporter/buyer/admin): 78 checks — every public, seller, buyer and admin page loads without JS/API errors; typing in modals; Place order → company details → "Order" in seller inbox; EV battery variants edit → save → DB; seller sidebar per role; lead templates; poster banners.
- Bug found and fixed: opening a product's edit page directly showed "Choose category"/"Choose brand" (uncontrolled selects mounted before categories/brands loaded), which also hid the EV battery-variant form. ProductForm now waits for categories and brands (seller + admin editors).
- Backup on server: releases/before-prod-20261129d-20261129T154240Z.

### 2026-12-02 — Trucks on OpenStreetMap (prod-20261202a / b)
- Truck.location (GeoJSON point, 2dsphere index) + locationSource 'pin' | 'address'. Seller pin wins; without a pin the server geocodes address → pincode → city → route start (Nominatim, services/geocode.js: 1 req/s queue, 7-day cache, 8 s timeout, max ~9 s per save, never blocks the save).
- API: GET /trucks?lat&lng&radiusKm (nearest first, distanceKm), GET /trucks/map (all matching trucks with a point, max 500), GET /geo/places?q (OSM place search), GET /geo/reverse?lat&lng (address for a pin). Both geo routes: 30 req/min per IP. (/geo/search is the older offline pincode directory, unchanged.)
- Web: Leaflet 1.9.4 + react-leaflet 5.0.0, lazy chunk TruckMaps (~49 KB gz) only on truck pages. /trucks: map + "Trucks near me" (browser GPS) + "Near the From place" + radius; marker popup → Book. Seller Add/Edit truck: map picker (click / drag pin, search place, "Find address on map", "Use my current location"; the pin fills city/state/pincode). Seller My trucks + Admin Truck listings: map of trucks; admin table links each to openstreetmap.org.
- Leaflet popups stop click propagation, so the popup Book button uses a native onclick.
- Existing truck backfilled from its address (one-off script via `docker exec -i ... node --input-type=module -`).
- Tests: tests/integration/truck-map.test.js (fake geocoder via setGeocoder). 220 tests pass.
- Backups: releases/before-prod-20261202a-20261202T170413Z, before-prod-20261202b-20261202T170932Z.
