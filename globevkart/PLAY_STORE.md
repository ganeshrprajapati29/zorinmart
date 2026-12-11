# Publishing ZorinMart on Google Play

## 1. Files
| File | What it is |
| --- | --- |
| `build/app/outputs/bundle/release/app-release.aab` | The release app bundle to upload |
| `android/upload-keystore.jks` + `android/key.properties` | Upload key and its password. **Back both up in two safe places (e.g. password manager + offline drive). Never commit or email them.** If they are lost, Play Console support can reset the upload key, but that takes days. |

App ID: `com.zorinmart.app`. The version comes from `pubspec.yaml` (currently `version: 1.0.4+5`). Increase the `+N` build number for every upload, e.g. `1.0.5+6`. After a release, set the new version in Admin → Mobile app control (latest version, and minimum version to force an update).

## 2. Play Console steps
1. **Create app:** Play Console → Create app → name "ZorinMart", default language English (India), type App, Free.
2. **App signing:** keep "Google-managed app signing" (recommended). When you upload the first `.aab`, Google stores the app-signing key, and this upload key is used for all later uploads.
3. **Release:** start with Testing → Internal testing (or Closed testing) → Create release → upload the `.aab`. New personal developer accounts must run a closed test (12+ testers for 14 days) before Production; organisation accounts can go straight to Production.
4. **Store listing:**
   - Short description (80 chars): `India's EV B2B marketplace — scooters, e-rickshaws, batteries & chargers.`
   - Full description: EV OEMs, dealers and buyers; post requirements; get quotes; truck booking and EV loan assistance.
   - App icon: `assets/brand/export/play-store-icon-512.png`
   - Feature graphic (1024×500): `assets/brand/export/play-feature-graphic-1024x500.png`
   - Phone screenshots: at least 2 (up to 8), taken from the running app
   - Category: Business. Contact email: `support@zorinmart.in` (create this mailbox first); website: `https://zorinmart.in`
5. **App content:**
   - Privacy policy URL: `https://zorinmart.in/privacy`
   - Account deletion URL: `https://zorinmart.in/delete-account` (deletion is also available in-app: Account → Delete account)
   - Ads: No ads
   - App access: some features need login, so give reviewers a test buyer account (create one on the site and share its email and password in "App access")
   - Target audience: 18+, not designed for children
   - Content rating questionnaire: business/utility app with no violence, gambling or user-to-user chat
   - Government app: No. Financial features: the app only collects loan enquiries and refers them to lenders. Declare "Loan referral / lead generation — no lending in app" if asked.
6. **Data safety** (answers based on the current build):
   - Data collected: name, email, phone number (account and enquiries); business info (seller profile); photos (seller product photos, only when the user uploads them); app activity (enquiries, requirements); device or other IDs (push notification token).
   - Data shared: contact details from an enquiry are shared with the supplier the user contacts. Loan enquiries are shared with lending partners, with the user's consent.
   - Encrypted in transit: Yes (HTTPS only). Users can request deletion: Yes.
   - Not collected: location, contacts, payment info, health data, advertising ID.

## 3. Push notifications (Firebase) — one-time setup
Push code is built in. It turns on when these Firebase files are present:
1. Create a project at https://console.firebase.google.com → add an Android app with package `com.zorinmart.app` → download **`google-services.json`** → put it in `android/app/`.
2. Project settings → Service accounts → Generate new private key (JSON). On the server, run `base64 -w0 key.json` and put the output in `FIREBASE_SERVICE_ACCOUNT_BASE64` in `/srv/zorinmart/.env`. Then run `docker compose up -d api`.
3. Rebuild the app with a higher build number (`flutter build appbundle --release`) and upload it.

## 4. Build commands
```bash
flutter clean && flutter pub get
flutter build appbundle --release      # Play Store
flutter build apk --release            # direct install / testing
```
