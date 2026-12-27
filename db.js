require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_BUCKET = (process.env.SUPABASE_BUCKET || 'artworks').trim();

const IS_CLOUD = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
const supabase = IS_CLOUD
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  : null;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
}

const DEFAULT_BACKGROUNDS = {
  desktop: [
    '/backgrounds/bg1.webp',
    '/backgrounds/bg2.webp',
    '/backgrounds/bg3.webp',
    '/backgrounds/bg4.webp',
    '/backgrounds/bg5.webp',
    '/backgrounds/bg6.webp'
  ],
  mobile: [
    '/backgrounds_mobile/m1.webp',
    '/backgrounds_mobile/m2.webp',
    '/backgrounds_mobile/m3.webp',
    '/backgrounds_mobile/m4.webp',
    '/backgrounds_mobile/m5.webp',
    '/backgrounds_mobile/m6.webp'
  ]
};

function normalizeDb(data) {
  if (!data || typeof data !== 'object') return createDefaultData();
  if (!data.profile) data.profile = createDefaultData().profile;
  if (data.profile.commissionUrl === undefined) {
    data.profile.commissionUrl = '';
  }
  if (!data.backgrounds || typeof data.backgrounds !== 'object') {
    data.backgrounds = {
      desktop: [...DEFAULT_BACKGROUNDS.desktop],
      mobile: [...DEFAULT_BACKGROUNDS.mobile]
    };
  } else {
    if (!Array.isArray(data.backgrounds.desktop)) {
      data.backgrounds.desktop = [...DEFAULT_BACKGROUNDS.desktop];
    }
    if (!Array.isArray(data.backgrounds.mobile)) {
      data.backgrounds.mobile = [...DEFAULT_BACKGROUNDS.mobile];
    }
  }
  if (!Array.isArray(data.categories) || data.categories.length === 0) {
    data.categories = ['Original', 'Fanart'];
  }
  if (!Array.isArray(data.artworks)) data.artworks = [];
  if (!Array.isArray(data.socials)) data.socials = [];
  return data;
}

function createDefaultData() {
  const initialPw = (process.env.ADMIN_PASSWORD || '').trim();
  const usingDefaultPassword = !initialPw;
  const { salt, hash } = hashPassword(initialPw || 'admin123');

  return {
    auth: {
      salt,
      hash,
      usingDefaultPassword
    },
    profile: {
      name: 'Atelier Nocturne',
      handle: '@atelier.nocturne',
      role: 'Họa sĩ Minh họa & Nhiếp ảnh gia',
      bio: 'Lưu giữ những khoảnh khắc trầm lắng qua nét vẽ kỹ thuật số, phác thảo than chì và ống kính film đêm. Nhận vẽ Commission cá nhân & thương mại.',
      location: 'Việt Nam',
      email: 'contact@atelier-nocturne.art',
      avatar: '/uploads/sample-avatar.jpg',
      commissionUrl: 'https://forms.gle/',
      contactNote: 'Phản hồi trong vòng 24 giờ qua Email hoặc tin nhắn trực tiếp trên Instagram / Facebook / Discord.'
    },
    backgrounds: {
      desktop: [...DEFAULT_BACKGROUNDS.desktop],
      mobile: [...DEFAULT_BACKGROUNDS.mobile]
    },
    categories: ['Original', 'Fanart'],
    artworks: [
      {
        id: 'art-1',
        title: 'Cá Chép Dưới Ánh Trăng Đêm',
        category: 'Tranh minh họa',
        medium: 'Digital Painting',
        year: '2026',
        description: 'Minh họa ánh sáng tương phản lấy cảm hứng từ sắc vàng kim và mực tàu trên nền đêm sâu.',
        tags: ['digital', 'fantasy', 'gold', 'portrait'],
        image: '/uploads/sample-celestial-koi.jpg',
        featured: true,
        createdAt: new Date().toISOString()
      },
      {
        id: 'art-2',
        title: 'Nghiên Cứu Than Chì & Nhũ Vàng',
        category: 'Phác thảo',
        medium: 'Charcoal & Gold Leaf',
        year: '2026',
        description: 'Bản phác thảo dáng vũ công trên nền giấy tối, kết hợp phấn trắng và điểm nhấn nhũ vàng.',
        tags: ['sketch', 'charcoal', 'study', 'figure'],
        image: '/uploads/sample-charcoal-study.jpg',
        featured: true,
        createdAt: new Date().toISOString()
      }
    ],
    socials: [
      {
        id: 'soc-1',
        platform: 'instagram',
        label: 'Instagram',
        handle: '@atelier.nocturne',
        url: 'https://instagram.com/',
        enabled: true
      },
      {
        id: 'soc-2',
        platform: 'facebook',
        label: 'Facebook',
        handle: 'Atelier Nocturne Art',
        url: 'https://facebook.com/',
        enabled: true
      },
      {
        id: 'soc-3',
        platform: 'tiktok',
        label: 'TikTok',
        handle: '@atelier.nocturne',
        url: 'https://tiktok.com/',
        enabled: true
      },
      {
        id: 'soc-4',
        platform: 'x',
        label: 'X (Twitter)',
        handle: '@ateliernocturne',
        url: 'https://x.com/',
        enabled: true
      },
      {
        id: 'soc-5',
        platform: 'pixiv',
        label: 'Pixiv',
        handle: 'Atelier Nocturne',
        url: 'https://pixiv.net/',
        enabled: true
      },
      {
        id: 'soc-6',
        platform: 'youtube',
        label: 'YouTube',
        handle: 'Speedpaint & Vlog',
        url: 'https://youtube.com/',
        enabled: true
      }
    ],
    commissions: {
      status: 'open',
      slotsText: 'Còn 3/5 slot trong tháng này',
      intro: 'Mình nhận vẽ tranh minh họa chân dung, nhân vật gốc (OC), fanart và ảnh nghệ thuật theo phong cách tả thực / bán tả thực.',
      packages: [
        {
          id: 'pkg-1',
          name: 'Chân dung (Bust-up)',
          price: '450.000đ',
          turnaround: '3 – 5 ngày',
          popular: false,
          description: 'Phù hợp làm avatar, ảnh đại diện hoặc chân dung nghệ thuật cận mặt.',
          features: [
            'Độ phân giải cao 300 DPI',
            'Nền đơn sắc hoặc ánh sáng studio tối giản',
            '2 lần chỉnh sửa miễn phí ở bước phác thảo'
          ]
        },
        {
          id: 'pkg-2',
          name: 'Nửa người (Half-body)',
          price: '750.000đ',
          turnaround: '5 – 7 ngày',
          popular: true,
          description: 'Lựa chọn phổ biến nhất cho nhân vật gốc (OC), quà tặng và tranh trưng bày.',
          features: [
            'Độ phân giải 4K / 300 DPI sắc nét',
            'Tả kỹ trang phục, phụ kiện & ánh sáng',
            'Nền gợi không gian cơ bản',
            '3 lần chỉnh sửa theo tiến độ'
          ]
        },
        {
          id: 'pkg-3',
          name: 'Toàn thân & Bối cảnh',
          price: '1.400.000đ',
          turnaround: '10 – 14 ngày',
          popular: false,
          description: 'Tác phẩm minh họa trọn vẹn với bố cục điện ảnh và bối cảnh chi tiết.',
          features: [
            'Minh họa toàn thân kèm bối cảnh hoàn chỉnh',
            'Xử lý ánh sáng & màu sắc theo yêu cầu riêng',
            'Bàn giao file gốc PNG không watermark',
            'Cập nhật tiến độ từng giai đoạn (Sketch → Base → Render)'
          ]
        }
      ],
      terms: [
        'Thanh toán trước 50% sau khi duyệt bản phác thảo (sketch) và 50% còn lại trước khi nhận file hoàn chỉnh.',
        'Hỗ trợ chuyển khoản ngân hàng nội địa (VN) hoặc PayPal cho khách quốc tế.',
        'Bảng giá áp dụng cho mục đích sử dụng cá nhân; sử dụng thương mại (commercial use) tính x2.',
        'Mình giữ quyền trưng bày tác phẩm có gắn watermark trên portfolio (vui lòng báo trước nếu cần bảo mật).'
      ]
    }
  };
}

function ensureLocalDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createDefaultData();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
  }
}

async function readDb() {
  if (IS_CLOUD) {
    const { data, error } = await supabase
      .from('studio_state')
      .select('data')
      .eq('id', 'main')
      .maybeSingle();

    if (error) {
      throw new Error(`Lỗi đọc Supabase DB: ${error.message}`);
    }

    if (!data) {
      const initial = createDefaultData();
      await writeDb(initial);
      return initial;
    }

    return normalizeDb(data.data);
  }

  ensureLocalDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return normalizeDb(JSON.parse(raw));
}

async function writeDb(state) {
  if (IS_CLOUD) {
    const { error } = await supabase.from('studio_state').upsert({
      id: 'main',
      data: state,
      updated_at: new Date().toISOString()
    });
    if (error) {
      throw new Error(`Lỗi ghi Supabase DB: ${error.message}`);
    }
    return;
  }

  ensureLocalDb();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

async function getPublicSiteData() {
  const db = await readDb();
  const { auth, ...publicData } = db;
  return publicData;
}

async function uploadImage({ buffer, originalname, mimetype }) {
  const ext = path.extname(originalname || '').toLowerCase() || '.png';
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'].includes(ext) ? ext : '.png';
  const filename = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}${safeExt}`;

  if (IS_CLOUD) {
    const { error } = await supabase.storage.from(SUPABASE_BUCKET).upload(filename, buffer, {
      contentType: mimetype || 'image/png',
      upsert: false
    });
    if (error) {
      throw new Error(`Lỗi tải ảnh lên Supabase Storage: ${error.message}`);
    }
    const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(filename);
    return data.publicUrl;
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const destPath = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(destPath, buffer);
  return `/uploads/${filename}`;
}

async function deleteImageIfUnused(imageUrl, db) {
  if (!imageUrl) return;
  const stillUsed =
    (db.artworks || []).some((a) => a.image === imageUrl) ||
    (db.profile && db.profile.avatar === imageUrl) ||
    (db.backgrounds?.desktop || []).includes(imageUrl) ||
    (db.backgrounds?.mobile || []).includes(imageUrl);
  if (stillUsed) return;

  if (IS_CLOUD) {
    const marker = `/storage/v1/object/public/${SUPABASE_BUCKET}/`;
    const idx = imageUrl.indexOf(marker);
    if (idx !== -1) {
      const objectPath = decodeURIComponent(imageUrl.slice(idx + marker.length));
      await supabase.storage.from(SUPABASE_BUCKET).remove([objectPath]).catch(() => {});
    }
    return;
  }

  if (imageUrl.startsWith('/uploads/')) {
    const filename = path.basename(imageUrl);
    if (!filename.startsWith('sample-')) {
      const filePath = path.join(UPLOADS_DIR, filename);
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
    }
  }
}

module.exports = {
  IS_CLOUD,
  SUPABASE_BUCKET,
  readDb,
  writeDb,
  getPublicSiteData,
  uploadImage,
  deleteImageIfUnused,
  hashPassword,
  verifyPassword
};
