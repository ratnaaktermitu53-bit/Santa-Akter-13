# Santa Akter — 50 WhatsApp Session Starter

Mobile-first dashboard scaffold for up to 50 separately saved WhatsApp Web linked-device sessions. Sessions are **on-demand**: the server does not automatically open all 50 on boot.

## Included
- 50 fixed account slots
- Start a slot to request a WhatsApp QR code
- Show connected / connecting / disconnected status
- Stop a socket but keep its saved auth directory
- Logout and clear one slot's saved auth data
- Concurrent active-session limit (default 5)
- Admin-key protected API
- Local persistent directory per account slot

## Important limitations
- This is a **development starter**, not a production-ready 50-account service.
- It uses Baileys' `useMultiFileAuthState` for a straightforward first test. Baileys documentation warns this is not suitable for production scale because of disk I/O. Replace it with a carefully tested database-backed auth/key store before production.
- A Render persistent disk is required for local auth folders. A single service instance is assumed; do not scale horizontally without a shared, concurrency-safe auth store and a single-owner/lease mechanism per account.
- `MAX_ACTIVE_SESSIONS=5` is a conservative starting cap, not a guarantee that five sessions fit on every server. Load-test and raise it only after measuring memory, CPU, network and reconnect behavior.
- Baileys is unofficial, not affiliated with WhatsApp, and can break when WhatsApp changes its protocol. Account linking requires the account owner to approve from WhatsApp. No security bypass is implemented.
- No message sending, message reading, calls, remote phone control, or multi-tenant user management is included.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set `ADMIN_SECRET_KEY` to a long random secret (at least 24 characters).
4. Install and start:

   ```bash
   npm install
   npm start
   ```

5. Open `http://localhost:3000` and enter the admin key.
6. Select an account slot and press **Start / QR**.
7. On the account's own primary phone, open WhatsApp → Linked Devices → Link a Device and scan the QR.

## Session behavior
- `Start / QR`: starts only that slot. Existing saved credentials may reconnect without showing a QR.
- `Stop`: closes the current socket but keeps the saved credentials in `data/account-N`.
- `Logout & Clear`: logs out (when possible) and deletes that slot's saved credentials.
- Server restart: sessions are not auto-started. Start only the slots you need.

## Render
Use a paid web-service instance with a persistent disk. Review `render.yaml` before syncing. Set a strong `ADMIN_SECRET_KEY` in Render Environment. Do not commit `.env`, `data/`, QR images, or auth files.

The sample Render Blueprint is a starting point. Choose a plan with sufficient RAM/CPU after testing. A single 10 GB disk size is illustrative and should be adjusted to observed auth-state usage.

## Before production
1. Implement a database-backed Baileys auth state that persists both credentials and Signal keys atomically.
2. Encrypt auth-state material at rest with a key stored only in the server's secret manager.
3. Add proper admin login, rate limiting, audit logs, CSRF protection if cookie auth is introduced, and per-account ownership checks.
4. Add per-slot process/worker isolation and distributed locks if multiple workers are used.
5. Test reconnect, logout, restartRequired, expired QR, disk-full, and backup/restore paths.
6. Confirm current Baileys/WhatsApp compatibility and terms before deployment.
