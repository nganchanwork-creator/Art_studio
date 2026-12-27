require('dotenv').config();
const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const {
  IS_CLOUD,
  readDb,
  writeDb,
  getPublicSiteData,
  uploadImage,
  deleteImageIfUnused,
  hashPassword,
  verifyPassword
} = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.json({ limit: '10mb' }));
app.use(express.static(PUBLIC_DIR));

// Stateless HMAC-signed session tokens (7-day TTL, survives cloud restarts!)
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSigningSecret(db) {
  return `${process.env.SESSION_SECRET || 'art-studio-secret'}:${db.auth.salt}:${db.auth.hash}`;
}

function createSessionToken(db) {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret(db)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token, db) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret(db))
    .update(payload)
    .digest('base64url');
  if (sig.length !== expectedSig.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function getTokenFromReq(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function requireAuth(req, res, next) {
  try {
    const db = await readDb();
    const token = getTokenFromReq(req);
    if (!verifySessionToken(token, db)) {
      return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
    }
    req.db = db;
    next();
  } catch (err) {
    next(err);
  }
}

// Memory storage for Multer (works cleanly for both Supabase Cloud and Local disk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, WEBP, GIF, AVIF).'));
    }
  }
});

// Public site data
app.get('/api/site', async (_req, res, next) => {
  try {
    const data = await getPublicSiteData();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Auth endpoints
app.get('/api/auth/status', async (req, res, next) => {
  try {
    const db = await readDb();
    const token = getTokenFromReq(req);
    res.json({
      authenticated: verifySessionToken(token, db),
      usingDefaultPassword: Boolean(db.auth && db.auth.usingDefaultPassword),
      storageMode: IS_CLOUD ? 'supabase-cloud' : 'local'
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Vui lòng nhập mật khẩu.' });
    }
    const db = await readDb();
    if (!verifyPassword(password, db.auth.salt, db.auth.hash)) {
      return res.status(401).json({ error: 'Mật khẩu không chính xác.' });
    }
    const token = createSessionToken(db);
    res.json({
      token,
      usingDefaultPassword: Boolean(db.auth.usingDefaultPassword),
      storageMode: IS_CLOUD ? 'supabase-cloud' : 'local'
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Mật khẩu mới cần ít nhất 6 ký tự.' });
    }
    const db = req.db;
    if (!verifyPassword(currentPassword, db.auth.salt, db.auth.hash)) {
      return res.status(401).json({ error: 'Mật khẩu hiện tại không đúng.' });
    }
    const { salt, hash } = hashPassword(newPassword);
    db.auth = { salt, hash, usingDefaultPassword: false };
    await writeDb(db);
    const token = createSessionToken(db);
    res.json({ ok: true, token });
  } catch (err) {
    next(err);
  }
});

// Image upload endpoint
app.post('/api/upload', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Không tìm thấy tệp ảnh.' });
    }
    const url = await uploadImage(req.file);
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

// Profile update
app.put('/api/profile', requireAuth, async (req, res, next) => {
  try {
    const db = req.db;
    const incoming = req.body || {};
    const prevAvatar = db.profile.avatar;
    db.profile = {
      ...db.profile,
      name: String(incoming.name ?? db.profile.name).trim(),
      handle: String(incoming.handle ?? db.profile.handle).trim(),
      role: String(incoming.role ?? db.profile.role).trim(),
      bio: String(incoming.bio ?? db.profile.bio).trim(),
      location: String(incoming.location ?? db.profile.location).trim(),
      email: String(incoming.email ?? db.profile.email).trim(),
      avatar: String(incoming.avatar ?? db.profile.avatar).trim(),
      commissionUrl: String(incoming.commissionUrl ?? db.profile.commissionUrl ?? '').trim(),
      contactNote: String(incoming.contactNote ?? db.profile.contactNote).trim()
    };
    await writeDb(db);
    if (prevAvatar && prevAvatar !== db.profile.avatar) {
      await deleteImageIfUnused(prevAvatar, db);
    }
    res.json(db.profile);
  } catch (err) {
    next(err);
  }
});

// Backgrounds update (Desktop & Mobile hero slideshow)
app.put('/api/backgrounds', requireAuth, async (req, res, next) => {
  try {
    const db = req.db;
    const incoming = req.body || {};
    const prevAll = [...(db.backgrounds?.desktop || []), ...(db.backgrounds?.mobile || [])];
    const desktop = Array.isArray(incoming.desktop)
      ? incoming.desktop.map((u) => String(u).trim()).filter(Boolean)
      : db.backgrounds?.desktop || [];
    const mobile = Array.isArray(incoming.mobile)
      ? incoming.mobile.map((u) => String(u).trim()).filter(Boolean)
      : db.backgrounds?.mobile || [];

    db.backgrounds = { desktop, mobile };
    await writeDb(db);

    for (const oldUrl of prevAll) {
      if (!desktop.includes(oldUrl) && !mobile.includes(oldUrl)) {
        await deleteImageIfUnused(oldUrl, db);
      }
    }
    res.json(db.backgrounds);
  } catch (err) {
    next(err);
  }
});

// Categories update
app.put('/api/categories', requireAuth, async (req, res, next) => {
  try {
    const { categories } = req.body || {};
    if (!Array.isArray(categories)) {
      return res.status(400).json({ error: 'Danh sách danh mục không hợp lệ.' });
    }
    const cleaned = [...new Set(categories.map((c) => String(c).trim()).filter(Boolean))];
    const db = req.db;
    db.categories = cleaned;
    await writeDb(db);
    res.json(db.categories);
  } catch (err) {
    next(err);
  }
});

// Artworks CRUD
app.post('/api/artworks', requireAuth, async (req, res, next) => {
  try {
    const { title, category, medium, year, description, tags, image, featured } = req.body || {};
    if (!title || !image) {
      return res.status(400).json({ error: 'Cần có tiêu đề và hình ảnh tác phẩm.' });
    }
    const db = req.db;
    const normalizedTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : String(tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

    const cat = String(category || db.categories[0] || 'Tranh minh họa').trim();
    if (cat && !db.categories.includes(cat)) {
      db.categories.push(cat);
    }

    const artwork = {
      id: `art-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      title: String(title).trim(),
      category: cat,
      medium: String(medium || '').trim(),
      year: String(year || new Date().getFullYear()).trim(),
      description: String(description || '').trim(),
      tags: normalizedTags,
      image: String(image).trim(),
      featured: Boolean(featured),
      createdAt: new Date().toISOString()
    };

    db.artworks.unshift(artwork);
    await writeDb(db);
    res.status(201).json(artwork);
  } catch (err) {
    next(err);
  }
});

app.put('/api/artworks/:id', requireAuth, async (req, res, next) => {
  try {
    const db = req.db;
    const idx = db.artworks.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Không tìm thấy tác phẩm.' });
    }
    const existing = db.artworks[idx];
    const incoming = req.body || {};
    const normalizedTags = Array.isArray(incoming.tags)
      ? incoming.tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof incoming.tags === 'string'
        ? incoming.tags.split(',').map((t) => t.trim()).filter(Boolean)
        : existing.tags;

    const cat = String(incoming.category ?? existing.category).trim();
    if (cat && !db.categories.includes(cat)) {
      db.categories.push(cat);
    }

    const prevImage = existing.image;
    db.artworks[idx] = {
      ...existing,
      title: String(incoming.title ?? existing.title).trim(),
      category: cat,
      medium: String(incoming.medium ?? existing.medium).trim(),
      year: String(incoming.year ?? existing.year).trim(),
      description: String(incoming.description ?? existing.description).trim(),
      tags: normalizedTags,
      image: String(incoming.image ?? existing.image).trim(),
      featured: incoming.featured !== undefined ? Boolean(incoming.featured) : existing.featured
    };

    await writeDb(db);
    if (prevImage && prevImage !== db.artworks[idx].image) {
      await deleteImageIfUnused(prevImage, db);
    }
    res.json(db.artworks[idx]);
  } catch (err) {
    next(err);
  }
});

app.put('/api/artworks/:id/spotlight', requireAuth, async (req, res, next) => {
  try {
    const db = req.db;
    const exists = db.artworks.some((a) => a.id === req.params.id);
    if (!exists) {
      return res.status(404).json({ error: 'Không tìm thấy tác phẩm.' });
    }
    db.artworks = db.artworks.map((a) => ({
      ...a,
      spotlight: a.id === req.params.id
    }));
    await writeDb(db);
    res.json({ ok: true, spotlightId: req.params.id });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/artworks/:id', requireAuth, async (req, res, next) => {
  try {
    const db = req.db;
    const idx = db.artworks.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Không tìm thấy tác phẩm.' });
    }
    const [removed] = db.artworks.splice(idx, 1);
    await writeDb(db);
    await deleteImageIfUnused(removed.image, db);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Social links update
app.put('/api/socials', requireAuth, async (req, res, next) => {
  try {
    const { socials } = req.body || {};
    if (!Array.isArray(socials)) {
      return res.status(400).json({ error: 'Danh sách mạng xã hội không hợp lệ.' });
    }
    const db = req.db;
    db.socials = socials.map((s, i) => ({
      id: String(s.id || `soc-${Date.now()}-${i}`),
      platform: String(s.platform || 'website').trim().toLowerCase(),
      label: String(s.label || 'Website').trim(),
      handle: String(s.handle || '').trim(),
      url: String(s.url || '').trim(),
      enabled: s.enabled !== false
    }));
    await writeDb(db);
    res.json(db.socials);
  } catch (err) {
    next(err);
  }
});

// Commissions update
app.put('/api/commissions', requireAuth, async (req, res, next) => {
  try {
    const incoming = req.body || {};
    const db = req.db;
    const validStatuses = ['open', 'waitlist', 'closed'];
    db.commissions = {
      status: validStatuses.includes(incoming.status) ? incoming.status : db.commissions.status,
      slotsText: String(incoming.slotsText ?? db.commissions.slotsText).trim(),
      intro: String(incoming.intro ?? db.commissions.intro).trim(),
      packages: Array.isArray(incoming.packages)
        ? incoming.packages.map((p, i) => ({
            id: String(p.id || `pkg-${Date.now()}-${i}`),
            name: String(p.name || 'Gói Commission').trim(),
            price: String(p.price || '').trim(),
            turnaround: String(p.turnaround || '').trim(),
            popular: Boolean(p.popular),
            description: String(p.description || '').trim(),
            features: Array.isArray(p.features)
              ? p.features.map((f) => String(f).trim()).filter(Boolean)
              : String(p.features || '')
                  .split('\n')
                  .map((f) => f.trim())
                  .filter(Boolean)
          }))
        : db.commissions.packages,
      terms: Array.isArray(incoming.terms)
        ? incoming.terms.map((t) => String(t).trim()).filter(Boolean)
        : db.commissions.terms
    };
    await writeDb(db);
    res.json(db.commissions);
  } catch (err) {
    next(err);
  }
});

// Backup export
app.get('/api/backup', requireAuth, async (_req, res, next) => {
  try {
    const data = await getPublicSiteData();
    res.setHeader('Content-Disposition', 'attachment; filename="art-studio-backup.json"');
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message || 'Có lỗi xảy ra.' });
});

app.listen(PORT, () => {
  console.log(`Art Studio Portfolio running at http://localhost:${PORT}`);
  console.log(`Storage mode: ${IS_CLOUD ? 'Supabase Cloud (DB + Storage)' : 'Local disk (data/db.json)'}`);
});
