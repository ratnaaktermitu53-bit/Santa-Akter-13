require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const QRCode = require("qrcode");
const { Client, LocalAuth } = require("whatsapp-web.js");

const app = express();
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));

const PORT = Number(process.env.PORT || 3000);
const ADMIN_KEY = process.env.ADMIN_KEY || "";
const MAX_ACCOUNTS = Math.max(1, Math.min(100, Number(process.env.MAX_ACCOUNTS || 10)));
const MAX_ACTIVE = Math.max(1, Math.min(MAX_ACCOUNTS, Number(process.env.MAX_ACTIVE || 5)));
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || "./.sessions");

if (ADMIN_KEY.length < 24) {
  console.error("Set ADMIN_KEY in .env to a secret of at least 24 characters.");
  process.exit(1);
}
fs.mkdirSync(SESSION_DIR, { recursive: true });

const accounts = new Map();
for (let id = 1; id <= MAX_ACCOUNTS; id++) {
  accounts.set(id, { id, status: "empty", qr: null, lastError: null, client: null, starting: false });
}
function safeEqual(a, b) {
  const aa = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function auth(req, res, next) {
  const h = req.get("authorization") || "";
  if (!safeEqual(h.startsWith("Bearer ") ? h.slice(7) : "", ADMIN_KEY))
    return res.status(401).json({ error: "Invalid Admin Key" });
  next();
}
function activeCount() {
  return [...accounts.values()].filter(a => ["connecting", "qr", "connected"].includes(a.status)).length;
}
function publicAccount(a) {
  return { id: a.id, status: a.status, qr: a.qr, lastError: a.lastError };
}
function touch(a, status) { a.status = status; }
function makeClient(a) {
  return new Client({
    authStrategy: new LocalAuth({ clientId: `account_${a.id}`, dataPath: SESSION_DIR }),
    puppeteer: { headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] }
  });
}
async function startAccount(a) {
  if (a.starting || ["connected", "qr", "connecting"].includes(a.status)) return;
  if (activeCount() >= MAX_ACTIVE) throw new Error(`Active account limit reached (${MAX_ACTIVE}).`);
  a.starting = true; a.qr = null; a.lastError = null; touch(a, "connecting");
  const client = makeClient(a); a.client = client;
  client.on("qr", async qr => {
    try { a.qr = await QRCode.toDataURL(qr); touch(a, "qr"); }
    catch (_) { a.lastError = "Could not generate QR image."; touch(a, "error"); }
  });
  client.on("authenticated", () => { a.qr = null; touch(a, "connecting"); });
  client.on("ready", () => { a.qr = null; a.lastError = null; touch(a, "connected"); });
  client.on("auth_failure", msg => { a.qr = null; a.lastError = String(msg || "Authentication failed"); touch(a, "error"); });
  client.on("disconnected", reason => {
    a.qr = null; a.lastError = String(reason || "Disconnected");
    touch(a, "disconnected"); a.client = null; a.starting = false;
  });
  try { await client.initialize(); }
  catch (err) {
    a.lastError = err.message || "Initialization failed"; touch(a, "error");
    a.client = null; try { await client.destroy(); } catch (_) {}
  } finally { a.starting = false; }
}
app.use("/api", auth);
app.get("/api/accounts", (req, res) => res.json({
  active: activeCount(), maxActive: MAX_ACTIVE, maxAccounts: MAX_ACCOUNTS,
  accounts: [...accounts.values()].map(publicAccount)
}));
app.post("/api/accounts/:id/start", async (req, res) => {
  const a = accounts.get(Number(req.params.id));
  if (!a) return res.status(404).json({ error: "Account not found" });
  try { await startAccount(a); res.json({ ok: true, account: publicAccount(a) }); }
  catch (err) { res.status(409).json({ error: err.message }); }
});
app.post("/api/accounts/:id/stop", async (req, res) => {
  const a = accounts.get(Number(req.params.id));
  if (!a) return res.status(404).json({ error: "Account not found" });
  if (a.client) { const c = a.client; a.client = null; try { await c.destroy(); } catch (_) {} }
  a.qr = null; a.starting = false;
  touch(a, fs.existsSync(path.join(SESSION_DIR, `session-account_${a.id}`)) ? "saved" : "empty");
  res.json({ ok: true, account: publicAccount(a) });
});
app.delete("/api/accounts/:id", async (req, res) => {
  const a = accounts.get(Number(req.params.id));
  if (!a) return res.status(404).json({ error: "Account not found" });
  if (a.client) {
    const c = a.client; a.client = null;
    try { await c.logout(); } catch (_) {}
    try { await c.destroy(); } catch (_) {}
  }
  fs.rmSync(path.join(SESSION_DIR, `session-account_${a.id}`), { recursive: true, force: true });
  a.qr = null; a.lastError = null; a.starting = false; touch(a, "empty");
  res.json({ ok: true, account: publicAccount(a) });
});
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Dashboard listening on port ${PORT}`));
