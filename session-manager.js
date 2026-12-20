import fs from 'node:fs/promises';
import path from 'node:path';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const SLOT_COUNT = 50;
const logger = pino({ level: 'silent' });

export class SessionManager {
  constructor({ dataDir, maxActive = 5 }) {
    this.dataDir = dataDir;
    this.maxActive = Math.max(1, Math.min(50, Number(maxActive) || 5));
    this.sessions = new Map();
    this.starting = new Set();
  }

  async init() {
    await fs.mkdir(this.dataDir, { recursive: true, mode: 0o700 });
    for (let id = 1; id <= SLOT_COUNT; id++) {
      await fs.mkdir(this.authDir(id), { recursive: true, mode: 0o700 });
    }
  }

  authDir(id) {
    return path.join(this.dataDir, `account-${id}`);
  }

  get(id) {
    const s = this.sessions.get(Number(id));
    return s || {
      id: Number(id),
      status: 'saved',
      qr: null,
      lastError: null
    };
  }

  list() {
    return Array.from({ length: SLOT_COUNT }, (_, i) => {
      const s = this.get(i + 1);
      return {
        id: i + 1,
        status: s.status,
        qr: s.qr,
        lastError: s.lastError
      };
    });
  }

  activeCount() {
    return [...this.sessions.values()].filter(s =>
      ['connecting', 'qr', 'connected'].includes(s.status)
    ).length;
  }

  async start(id) {
    id = Number(id);
    if (!Number.isInteger(id) || id < 1 || id > SLOT_COUNT) {
      throw new Error('Account slot must be between 1 and 50.');
    }
    const existing = this.sessions.get(id);
    if (existing && ['connecting', 'connected'].includes(existing.status)) {
      return this.publicState(id);
    }
    if (this.starting.has(id)) return this.publicState(id);
    if (this.activeCount() >= this.maxActive) {
      throw new Error(`Active session limit reached (${this.maxActive}). Stop another session first.`);
    }

    this.starting.add(id);
    const state = {
      id, status: 'connecting', qr: null, lastError: null,
      sock: null, intentionalStop: false, reconnecting: false
    };
    this.sessions.set(id, state);

    try {
      await this.openSocket(state);
    } catch (err) {
      state.status = 'error';
      state.lastError = this.safeError(err);
      this.starting.delete(id);
      throw err;
    }
    this.starting.delete(id);
    return this.publicState(id);
  }

  async openSocket(state) {
    const { state: authState, saveCreds } =
      await useMultiFileAuthState(this.authDir(state.id));

    const sock = makeWASocket({
      auth: authState,
      logger,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false
    });
    state.sock = sock;
    state.intentionalStop = false;
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      if (state.intentionalStop) return;

      if (update.qr) {
        try {
          state.qr = await QRCode.toDataURL(update.qr, {
            errorCorrectionLevel: 'M',
            margin: 2,
            width: 280
          });
          state.status = 'qr';
        } catch (err) {
          state.lastError = 'QR rendering failed.';
        }
      }

      if (update.connection === 'open') {
        state.status = 'connected';
        state.qr = null;
        state.lastError = null;
      }

      if (update.connection === 'close') {
        const code = update.lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.restartRequired && !state.reconnecting) {
          state.reconnecting = true;
          state.status = 'connecting';
          state.qr = null;
          try {
            await this.openSocket(state);
          } catch (err) {
            state.status = 'error';
            state.lastError = this.safeError(err);
          } finally {
            state.reconnecting = false;
          }
          return;
        }

        state.status = code === DisconnectReason.loggedOut ? 'logged_out' : 'disconnected';
        state.qr = null;
        state.sock = null;
        if (code === DisconnectReason.loggedOut) {
          state.lastError = 'This device was logged out from WhatsApp. Clear this slot and scan again.';
        }
      }
    });
  }

  publicState(id) {
    const s = this.get(id);
    return { id: Number(id), status: s.status, qr: s.qr, lastError: s.lastError };
  }

  async stop(id) {
    const s = this.sessions.get(Number(id));
    if (!s) return this.publicState(id);
    s.intentionalStop = true;
    try { s.sock?.end(new Error('Stopped by account owner')); } catch {}
    s.sock = null;
    s.qr = null;
    s.status = 'saved';
    return this.publicState(id);
  }

  async logout(id) {
    const s = this.sessions.get(Number(id));
    if (s) {
      s.intentionalStop = true;
      try { await s.sock?.logout(); } catch {}
      try { s.sock?.end(new Error('Logged out by account owner')); } catch {}
      this.sessions.delete(Number(id));
    }
    await fs.rm(this.authDir(Number(id)), { recursive: true, force: true });
    await fs.mkdir(this.authDir(Number(id)), { recursive: true, mode: 0o700 });
    return { id: Number(id), status: 'empty', qr: null, lastError: null };
  }

  safeError(err) {
    // Do not expose stack traces, auth data, or protocol payloads to the browser.
    return String(err?.message || 'Unexpected session error').slice(0, 180);
  }

  async shutdown() {
    for (const s of this.sessions.values()) {
      s.intentionalStop = true;
      try { s.sock?.end(new Error('Server shutting down')); } catch {}
    }
    this.sessions.clear();
  }
}
