# Assumptions and decisions (mobile)

Each item is labelled with its source:
- **A** — confirmed in the client's PDF
- **B** — confirmed in the screenshots
- **C** — a proposal that needs client approval

Business rules remain configurable on the server.

| # | Decision | Source | Status |
| --- | --- | --- | --- |
| A1 | **Flutter (Dart)** instead of React Native/Expo. The project owner explicitly asked for this on 2026-10-19. State management uses Riverpod (TanStack Query/Zustand equivalents), navigation uses go_router, and HTTP uses dio. | Owner | Decided |
| A2 | The app reuses the existing `/api/v1` backend and its MongoDB database. No second backend. | Prompt | Done |
| A3 | **Brand = the client's logo** (`assets/logo.jpeg`, received 2026-10-20). Palette sampled from it: deep blue `#042B78`, royal blue `#0337A4`, green accent `#088A2E` (logo green `#16C23A` deepened so white button text stays readable; `#067608` for green text on white). App icon, splash, favicon and headers use the "G + bolt" emblem; onboarding/About show the full badge. The same palette is used on the website. | Client | Done |
| A4 | Bottom tabs: Home · Categories · Post RFQ · My Deals / Seller Hub (adapts to role) · Account. Sellers can switch between Selling and Buying. | C | Needs approval |
| A5 | Guests can browse, send enquiries and post RFQs (same as the website). Requirements and enquiries are linked to an account once the phone number is OTP-verified. | A | Done |
| A6 | Logistics, loans, dealership, services, advertising, partner applications and account deletion are submitted as **requests** through the existing `/contact` endpoint with a topic. Every screen says that a person will follow up. There is no fake booking, loan approval or tracking. | A | Interim |
| A7 | Saved products are stored **on the device** until a saved-items API exists (labelled "Saved on this device"). | C | Interim |
| A8 | Prices are shown as indicative. Final price, taxes and delivery come from the supplier. Seller plans are marked provisional, and in-app payment is not enabled. | A | Needs approval |
| A9 | Privacy and store answers based on the current build: the app collects name, email, phone and business details that the user enters. It uses no location, camera, contacts, advertising ID or analytics SDK. Tokens are kept in the Keystore/Keychain. Account deletion is requested in-app (Account → Delete account) and processed by staff within 30 days until an automated endpoint ships. | C | Review with legal counsel (DPDP) |
| A10 | Light theme only for v1. The font scale is respected up to 1.35×, and card heights adapt to it. Dark mode comes after the light UI is approved. | C | Planned |
| A11 | The app ID is `com.zorinmart.app` on both platforms. | C | Needs approval before the first store upload |
| A12 | Demo listings show a visible "Demo" badge everywhere. The "Verified" badge appears only when the backend marks a supplier as verified. | Prompt | Done |
| A13 | Push notifications, chat, product uploads, quotations, lead unlocks, cart and payments are **not** shown as working. Dashboards say they are coming next (see `IMPLEMENTATION_TRACKER.md`). | Prompt | Honest status |
| A14 | Reference PDF and screenshots were not available in the repo. The layout follows the written spec and the existing website. | — | Re-check once the files are added under `references/` |
