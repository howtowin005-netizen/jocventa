import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db, initializeDatabase, UPLOADS_DIR } from './server/db';
import { parseCookieHeader } from './server/middleware';
import { hashToken, resolveUploadPath } from './server/security';
import authRoutes from './server/routes/auth';
import publicRoutes from './server/routes/public';
import customerRoutes from './server/routes/customer';
import adminRoutes from './server/routes/admin';

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Protected upload serving with path-confinement and ownership verification
app.get('/uploads/:filename', (req, res) => {
  const safePath = resolveUploadPath(UPLOADS_DIR, req.params.filename);
  if (!safePath || !fs.existsSync(safePath)) {
    return res.status(404).json({ error: 'File not found.' });
  }

  const relativeUrl = `/uploads/${path.basename(safePath)}`;

  // Allow public catalog assets (QR codes, category icons, task thumbnails)
  const isPublicAsset =
    db
      .prepare(`SELECT 1 FROM platform_settings WHERE key IN ('easypaisa_qr_url', 'jazzcash_qr_url') AND value = ?`)
      .get(relativeUrl) ||
    db.prepare(`SELECT 1 FROM task_categories WHERE image_url = ?`).get(relativeUrl) ||
    db.prepare(`SELECT 1 FROM tasks WHERE thumbnail_url = ?`).get(relativeUrl);

  if (!isPublicAsset) {
    // Check session cookie or bearer token for private proofs/screenshots
    const cookies = parseCookieHeader(req.headers.cookie);
    const authHeader = req.headers.authorization;
    const rawToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : cookies.fogypay_session || '';

    if (!rawToken) {
      return res.status(401).json({ error: 'Authentication required to view receipt.' });
    }

    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const userRow = db
      .prepare(
        `
        SELECT u.id, u.role
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
      `
      )
      .get(tokenHash, nowIso) as { id: number; role: string } | undefined;

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid session.' });
    }

    if (userRow.role !== 'admin') {
      const ownsFile =
        db
          .prepare(`SELECT 1 FROM deposits WHERE user_id = ? AND screenshot_path = ?`)
          .get(userRow.id, relativeUrl) ||
        db
          .prepare(`SELECT 1 FROM user_memberships WHERE user_id = ? AND screenshot_path = ?`)
          .get(userRow.id, relativeUrl) ||
        db
          .prepare(`SELECT 1 FROM task_submissions WHERE user_id = ? AND proof_screenshot_path = ?`)
          .get(userRow.id, relativeUrl);

      if (!ownsFile) {
        return res.status(403).json({ error: 'Access denied.' });
      }
    }
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.sendFile(safePath);
});

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/admin', adminRoutes);

// API error handler (including multer upload errors)
app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err?.status || 400;
  res.status(status).json({ error: err?.message || 'Request failed.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FOGYPAY server listening on http://localhost:${PORT}`);
  });
}

startServer();
