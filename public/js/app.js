(() => {
  let siteData = null;
  let activeCategory = 'Tất cả';
  let searchQuery = '';
  let filteredArtworks = [];
  let lightboxIndex = -1;

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  function getStatusMeta(status) {
    if (status === 'waitlist') return { cls: 'waitlist', label: 'Đang nhận danh sách chờ' };
    if (status === 'closed') return { cls: 'closed', label: 'Tạm đóng Commission' };
    return { cls: 'open', label: 'Đang mở Commission' };
  }

  function renderProfile(profile, commissions, socials) {
    document.title = `${profile.name} — Art Studio Portfolio`;
    $('nav-brand-name').textContent = profile.name;
    $('profile-avatar').src = profile.avatar || '/uploads/sample-avatar.jpg';
    $('profile-avatar').alt = profile.name;
    $('profile-location').textContent = profile.location || 'Việt Nam';
    $('profile-handle').textContent = profile.handle || '';
    $('profile-role').textContent = profile.role || '';
    $('profile-name').textContent = profile.name || '';
    $('profile-bio').textContent = profile.bio || '';
    $('footer-name').textContent = profile.name || '';
    $('footer-year').textContent = new Date().getFullYear();

    // Status pill in navbar
    const statusMeta = getStatusMeta(commissions.status);
    const pill = $('nav-commission-pill');
    pill.className = `status-pill ${statusMeta.cls}`;
    $('nav-commission-text').textContent = statusMeta.label;

    // Quick social icon bar in hero
    const enabledSocials = (socials || []).filter((s) => s.enabled && s.url);
    $('hero-quick-socials').innerHTML = enabledSocials
      .map(
        (s) => `
      <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="quick-social-btn" title="${escapeHtml(s.label)}">
        ${window.getSocialIcon(s.platform)}
      </a>
    `
      )
      .join('');

    // Contact section
    $('contact-note').textContent = profile.contactNote || '';
    const email = profile.email || '';
    const emailLink = $('contact-email-link');
    emailLink.textContent = email;
    emailLink.href = `mailto:${email}`;
    $('send-email-btn').href = `mailto:${email}?subject=${encodeURIComponent('Liên hệ Commission / Hợp tác')}`;
  }

  function renderCategories() {
    const categories = ['Tất cả', ...(siteData.categories || [])];
    const bar = $('category-filters');
    bar.innerHTML = categories
      .map(
        (cat) => `
      <button type="button" class="filter-pill ${cat === activeCategory ? 'active' : ''}" data-category="${escapeHtml(cat)}">
        ${escapeHtml(cat)}
      </button>
    `
      )
      .join('');

    bar.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.category;
        renderCategories();
        renderGallery();
      });
    });
  }

  function renderGallery() {
    const q = searchQuery.trim().toLowerCase();
    filteredArtworks = (siteData.artworks || []).filter((art) => {
      const catMatch = activeCategory === 'Tất cả' || art.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const haystack = [art.title, art.category, art.medium, art.description, ...(art.tags || [])]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const grid = $('gallery-grid');
    const empty = $('gallery-empty');

    if (filteredArtworks.length === 0) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = filteredArtworks
      .map(
        (art, idx) => `
      <article class="art-card" data-index="${idx}" tabindex="0" role="button" aria-label="Xem ${escapeHtml(art.title)}">
        <div class="art-card-img-wrap">
          <img src="${escapeHtml(art.image)}" alt="${escapeHtml(art.title)}" loading="lazy" />
          <div class="art-card-overlay">
            <span class="art-overlay-hint">Xem chi tiết ↗</span>
          </div>
        </div>
        <div class="art-card-footer">
          <h3 class="art-card-title">${escapeHtml(art.title)}</h3>
          <span class="art-card-cat">${escapeHtml(art.category)}</span>
        </div>
      </article>
    `
      )
      .join('');

    grid.querySelectorAll('.art-card').forEach((card) => {
      const open = () => openLightbox(Number(card.dataset.index));
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function renderSocials(socials) {
    const enabled = (socials || []).filter((s) => s.enabled && s.url);
    $('socials-grid').innerHTML = enabled
      .map(
        (s) => `
      <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="social-card">
        <div class="social-icon-box">${window.getSocialIcon(s.platform)}</div>
        <div class="social-card-info">
          <div class="social-card-label">${escapeHtml(s.label)}</div>
          <div class="social-card-handle">${escapeHtml(s.handle || s.url)}</div>
        </div>
        <span class="social-card-arrow">↗</span>
      </a>
    `
      )
      .join('');
  }

  function renderCommissions(commissions) {
    $('commission-intro').textContent = commissions.intro || '';
    const statusMeta = getStatusMeta(commissions.status);
    const banner = $('commission-status-banner');
    banner.className = `commission-status-banner ${statusMeta.cls}`;
    $('commission-status-label').textContent = statusMeta.label;
    $('commission-slots-text').textContent = commissions.slotsText || '';

    $('pricing-grid').innerHTML = (commissions.packages || [])
      .map(
        (pkg) => `
      <div class="pricing-card ${pkg.popular ? 'popular' : ''}">
        ${pkg.popular ? '<span class="popular-tag">Phổ biến</span>' : ''}
        <h3 class="pricing-name">${escapeHtml(pkg.name)}</h3>
        <div class="pricing-price">${escapeHtml(pkg.price)}</div>
        <div class="pricing-turnaround">Thời gian dự kiến: ${escapeHtml(pkg.turnaround || 'Thỏa thuận')}</div>
        <p class="pricing-desc">${escapeHtml(pkg.description || '')}</p>
        <ul class="pricing-features">
          ${(pkg.features || []).map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
        </ul>
        <a href="#contact" class="btn ${pkg.popular ? 'btn-primary' : 'btn-secondary'}">Đặt gói này</a>
      </div>
    `
      )
      .join('');

    $('terms-list').innerHTML = (commissions.terms || [])
      .map((t) => `<li>${escapeHtml(t)}</li>`)
      .join('');
  }

  // Lightbox logic
  function openLightbox(index) {
    if (index < 0 || index >= filteredArtworks.length) return;
    lightboxIndex = index;
    const art = filteredArtworks[lightboxIndex];
    const stage = $('lightbox-stage');
    stage.classList.remove('zoomed');

    $('lightbox-img').src = art.image;
    $('lightbox-img').alt = art.title;
    $('lightbox-category').textContent = art.category || '';
    $('lightbox-year').textContent = art.year || '';
    $('lightbox-title').textContent = art.title || '';
    $('lightbox-medium').textContent = art.medium || '';
    $('lightbox-desc').textContent = art.description || '';
    $('lightbox-tags').innerHTML = (art.tags || [])
      .map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`)
      .join('');

    $('lightbox').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    $('lightbox').classList.add('hidden');
    document.body.style.overflow = '';
    lightboxIndex = -1;
  }

  function stepLightbox(delta) {
    if (filteredArtworks.length === 0) return;
    const next = (lightboxIndex + delta + filteredArtworks.length) % filteredArtworks.length;
    openLightbox(next);
  }

  function bindEvents() {
    $('gallery-search').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderGallery();
    });

    $('copy-email-btn').addEventListener('click', async () => {
      const email = siteData?.profile?.email;
      if (!email) return;
      try {
        await navigator.clipboard.writeText(email);
        showToast('Đã sao chép địa chỉ email!');
      } catch {
        showToast(`Email: ${email}`);
      }
    });

    $('lightbox-close').addEventListener('click', closeLightbox);
    $('lightbox-prev').addEventListener('click', () => stepLightbox(-1));
    $('lightbox-next').addEventListener('click', () => stepLightbox(1));
    $('lightbox-stage').addEventListener('click', () => {
      $('lightbox-stage').classList.toggle('zoomed');
    });

    $('lightbox').addEventListener('click', (e) => {
      if (e.target === $('lightbox')) closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      if (lightboxIndex === -1) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    });
  }

  async function init() {
    bindEvents();
    try {
      const res = await fetch('/api/site');
      if (!res.ok) throw new Error('Không thể tải dữ liệu');
      siteData = await res.json();
      renderProfile(siteData.profile, siteData.commissions, siteData.socials);
      renderCategories();
      renderGallery();
      renderSocials(siteData.socials);
      renderCommissions(siteData.commissions);
    } catch (err) {
      console.error(err);
      showToast('Không thể kết nối đến máy chủ dữ liệu.');
    }
  }

  init();
})();
