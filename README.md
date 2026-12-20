# WhatsApp Account Manager — Android Studio Project

This ZIP contains:
- `app/`: native Android Studio client (Java) that securely opens your hosted dashboard over HTTPS.
- `backend/`: Node.js + Express dashboard backend and browser UI.

## Important architecture note
The Android app is a mobile client, not a standalone WhatsApp session host. WhatsApp Web sessions run on the backend server. You must deploy the backend first, then enter its HTTPS URL in the Android app. The Android app intentionally rejects plain HTTP URLs.

## Build the Android app
1. Install Android Studio (current stable) and Android SDK Platform 35.
2. Open this folder (`WhatsAppAccountManager`) in Android Studio.
3. Let Gradle sync complete. Use JDK 17.
4. Select Build > Build Bundle(s) / APK(s) > Build APK(s).
5. Android Studio creates the APK under `app/build/outputs/apk/debug/`.

## Run the backend
1. Install Node.js 20 or newer on a Linux server.
2. In `backend/`, copy `.env.example` to `.env`.
3. Set a unique `ADMIN_KEY` (at least 24 characters), account limits, and keep `.sessions` private.
4. Run `npm install` then `npm start`.
5. Put the backend behind a trusted HTTPS reverse proxy (for example, Caddy or Nginx with TLS).
6. Open the Android app and enter the HTTPS dashboard URL.

## Security and platform notes
- Do not expose the backend over public plain HTTP.
- Protect QR codes, `.env`, and `.sessions`; they grant access to WhatsApp accounts.
- Use only accounts you own or are authorized to manage. Do not use for unsolicited bulk messaging or spam.
- `whatsapp-web.js` is an unofficial WhatsApp Web automation library, not the official WhatsApp Business Platform. Compatibility and account availability are not guaranteed.
- This starter project needs production hardening, monitoring, backups, rate limiting, and load testing before public deployment.
- Multiple concurrent WhatsApp Web sessions consume substantial server RAM/CPU. A limit of 100 is a configured slot count, not a guarantee that 100 sessions can run on a small server.
