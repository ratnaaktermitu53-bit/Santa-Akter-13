import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SessionManager } from './session-manager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';
const secret = process.env.ADMIN_SECRET_KEY;
if (!secret || secret.length < 24) {
  throw new Error('Set ADMIN_SECRET_KEY to a random secret of at least 24 characters.');
}

const manager = new SessionManager({
  dataDir: path.resolve(process.env.DATA_DIR || './data'),
  maxActive: process.env.MAX_ACTIVE_SESSIONS || 5
});
await manager.init();

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: '32kb' }));

function requireAdmin(req, res, next) {
  const supplied = req.get('authorization') || '';
  const token = supplied.startsWith('Bearer ') ? supplied.slice(7) : '';
  if (token.length !== secret.length ||
      !Buffer.from(token).equals(Buffer.from(secret))) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/api/health', (_req, res) => res.json({ ok: true, slots: 50 }));
app.use('/api', requireAdmin);

app.get('/api/accounts', (_req, res) => {
  res.json({
    maxSlots: 50,
    maxActive: manager.maxActive,
    active: manager.activeCount(),
    accounts: manager.list()
  });
});

app.post('/api/accounts/:id/start', async (req, res) => {
  try {
    res.json(await manager.start(req.params.id));
  } catch (err) {
    res.status(400).json({ error: manager.safeError(err) });
  }
});

app.post('/api/accounts/:id/stop', async (req, res) => {
  try { res.json(await manager.stop(req.params.id)); }
  catch (err) { res.status(400).json({ error: manager.safeError(err) }); }
});

app.delete('/api/accounts/:id', async (req, res) => {
  try { res.json(await manager.logout(req.params.id)); }
  catch (err) { res.status(400).json({ error: manager.safeError(err) }); }
});

app.use(express.static(path.join(__dirname, '../public')));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));

const server = app.listen(port, host, () => {
  console.log(`Santa Akter dashboard listening on ${host}:${port}`);
});

async function shutdown() {
  await manager.shutdown();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
