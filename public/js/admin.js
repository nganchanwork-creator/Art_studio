(() => {
  const TOKEN_KEY = 'art_studio_admin_token';
  let token = localStorage.getItem(TOKEN_KEY) || '';
  let siteData = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const toast = $('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 2800);
  }

  function escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      logoutLocal();
      throw new Error(data.error || 'Phiên đăng nhập hết hạn.');
    }
    if (!res.ok) {
      throw new Error(data.error || 'Có lỗi xảy ra.');
    }
    return data;
  }

  function logoutLocal() {
    token = '';
    localStorage.removeItem(TOKEN_KEY);
    $('admin-shell').classList.add('hidden');
    $('login-screen').classList.remove('hidden');
  }

  async function uploadImageFile(file) {
    const fd = new FormData();
    fd.append('image', file);
    const data = await apiFetch('/api/upload', { method: 'POST', body: fd });
    return data.url;
  }

  // ---- DATA LOADING & RENDERING ----
  async function loadSiteData() {
    siteData = await apiFetch('/api/site');
    $('sidebar-artist-name').textContent = siteData.profile.name || 'Studio';
    renderArtworksTab();
    renderBackgroundsTab();
    renderProfileTab();
    renderSocialsTab();
    renderCommissionsTab();
  }

  // ---- TAB 1: ARTWORKS ----
  function renderCategorySelect(selectedValue) {
    const select = $('art-category');
    const cats = siteData.categories || [];
    select.innerHTML = cats
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join('');
    if (selectedValue && cats.includes(selectedValue)) {
      select.value = selectedValue;
    }
  }

  function renderCategoryChips() {
    const container = $('admin-category-chips');
    container.innerHTML = (siteData.categories || [])
      .map(
        (cat) => `
      <span class="cat-chip">
        <span>${escapeHtml(cat)}</span>
        <button type="button" data-del-cat="${escapeHtml(cat)}" title="Xóa danh mục">×</button>
      </span>
    `
      )
      .join('');

    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = btn.dataset.delCat;
        const next = siteData.categories.filter((c) => c !== target);
        if (next.length === 0) {
          showToast('Cần giữ lại ít nhất 1 danh mục.');
          return;
        }
        try {
          siteData.categories = await apiFetch('/api/categories', {
            method: 'PUT',
            body: JSON.stringify({ categories: next })
          });
          renderCategoryChips();
          renderCategorySelect();
          showToast('Đã xóa danh mục.');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  function renderArtworksTab() {
    renderCategorySelect();
    renderCategoryChips();

    const arts = siteData.artworks || [];
    $('artworks-count').textContent = arts.length;
    const grid = $('admin-art-grid');
    if (arts.length === 0) {
      grid.innerHTML = '<p class="field-hint">Chưa có tác phẩm nào. Hãy tải lên tác phẩm đầu tiên ở khung phía trên!</p>';
      return;
    }

    const spotlightId = arts.find((a) => a.spotlight)?.id || arts[0]?.id;
    grid.innerHTML = arts
      .map(
        (art) => {
          const isSpot = art.id === spotlightId;
          return `
      <div class="admin-art-item" style="${isSpot ? 'border-color: var(--border-gold);' : ''}">
        <img src="${escapeHtml(art.image)}" alt="${escapeHtml(art.title)}" />
        <div class="admin-art-body">
          <div class="admin-art-title">${escapeHtml(art.title)}</div>
          <div class="admin-art-meta">${escapeHtml(art.category)} • ${escapeHtml(art.year || '')}</div>
          <button type="button" class="btn ${isSpot ? 'btn-primary' : 'btn-secondary'} btn-sm" style="width:100%;margin-top:6px;" data-spot-art="${escapeHtml(art.id)}" ${isSpot ? 'disabled' : ''}>
            ${isSpot ? '★ Đang hiện to (Spotlight)' : '☆ Chọn hiện to'}
          </button>
          <div class="admin-art-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-edit-art="${escapeHtml(art.id)}">Sửa</button>
            <button type="button" class="btn btn-danger btn-sm" data-del-art="${escapeHtml(art.id)}">Xóa</button>
          </div>
        </div>
      </div>
    `;
        }
      )
      .join('');

    grid.querySelectorAll('[data-spot-art]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.spotArt;
        try {
          await apiFetch(`/api/artworks/${id}/spotlight`, { method: 'PUT' });
          siteData.artworks = siteData.artworks.map((a) => ({ ...a, spotlight: a.id === id }));
          renderArtworksTab();
          showToast('Đã chọn tranh này hiện to trên Gallery!');
        } catch (err) {
          showToast(err.message);
        }
      });
    });

    grid.querySelectorAll('[data-edit-art]').forEach((btn) => {
      btn.addEventListener('click', () => startEditArtwork(btn.dataset.editArt));
    });

    grid.querySelectorAll('[data-del-art]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Bạn có chắc muốn xóa tác phẩm này?')) return;
        try {
          await apiFetch(`/api/artworks/${btn.dataset.delArt}`, { method: 'DELETE' });
          siteData.artworks = siteData.artworks.filter((a) => a.id !== btn.dataset.delArt);
          renderArtworksTab();
          showToast('Đã xóa tác phẩm.');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  function setArtworkPreview(url) {
    const img = $('art-preview-img');
    const ph = $('art-dropzone-placeholder');
    if (url) {
      img.src = url;
      img.classList.remove('hidden');
      ph.classList.add('hidden');
    } else {
      img.src = '';
      img.classList.add('hidden');
      ph.classList.remove('hidden');
    }
  }

  function resetArtworkForm() {
    $('art-edit-id').value = '';
    $('artwork-form').reset();
    $('art-year').value = new Date().getFullYear();
    $('art-image-url').value = '';
    setArtworkPreview('');
    $('artwork-form-heading').textContent = 'Đăng tác phẩm mới';
    $('art-submit-btn').textContent = 'Đăng tác phẩm';
    $('cancel-edit-artwork-btn').classList.add('hidden');
  }

  function startEditArtwork(id) {
    const art = siteData.artworks.find((a) => a.id === id);
    if (!art) return;
    $('art-edit-id').value = art.id;
    $('art-title').value = art.title || '';
    renderCategorySelect(art.category);
    $('art-year').value = art.year || '';
    $('art-medium').value = art.medium || '';
    $('art-tags').value = (art.tags || []).join(', ');
    $('art-desc').value = art.description || '';
    $('art-image-url').value = art.image || '';
    setArtworkPreview(art.image);
    $('artwork-form-heading').textContent = `Đang sửa: ${art.title}`;
    $('art-submit-btn').textContent = 'Lưu thay đổi';
    $('cancel-edit-artwork-btn').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- TAB 1.5: BACKGROUNDS ----
  function renderBackgroundsTab() {
    const bgs = siteData.backgrounds || { desktop: [], mobile: [] };
    renderBgList('bg-desktop-grid', bgs.desktop || [], 'desktop');
    renderBgList('bg-mobile-grid', bgs.mobile || [], 'mobile');
  }

  function renderBgList(containerId, list, kind) {
    const el = $(containerId);
    if (!el) return;
    if (!list.length) {
      el.innerHTML = '<p class="field-hint">Chưa có ảnh nền nào. Bấm nút tải lên ở góc trên phải để thêm.</p>';
      return;
    }
    el.innerHTML = list
      .map(
        (url, idx) => `
      <div class="admin-art-item">
        <img src="${escapeHtml(url)}" alt="Background ${idx + 1}" />
        <div class="admin-art-body">
          <div class="admin-art-meta">Ảnh #${idx + 1}</div>
          <div class="admin-art-actions">
            <button type="button" class="btn btn-danger btn-sm" data-del-bg-kind="${kind}" data-del-bg-idx="${idx}">Xóa ảnh</button>
          </div>
        </div>
      </div>
    `
      )
      .join('');

    el.querySelectorAll('[data-del-bg-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Xóa ảnh nền này khỏi slideshow?')) return;
        const k = btn.dataset.delBgKind;
        const idx = Number(btn.dataset.delBgIdx);
        const nextDesktop = [...(siteData.backgrounds?.desktop || [])];
        const nextMobile = [...(siteData.backgrounds?.mobile || [])];
        if (k === 'desktop') nextDesktop.splice(idx, 1);
        else nextMobile.splice(idx, 1);
        try {
          siteData.backgrounds = await apiFetch('/api/backgrounds', {
            method: 'PUT',
            body: JSON.stringify({ desktop: nextDesktop, mobile: nextMobile })
          });
          renderBackgroundsTab();
          showToast('Đã xóa ảnh nền!');
        } catch (err) {
          showToast(err.message);
        }
      });
    });
  }

  async function handleBgUpload(file, kind) {
    try {
      showToast('Đang tải ảnh nền lên...');
      const url = await uploadImageFile(file);
      const nextDesktop = [...(siteData.backgrounds?.desktop || [])];
      const nextMobile = [...(siteData.backgrounds?.mobile || [])];
      if (kind === 'desktop') nextDesktop.push(url);
      else nextMobile.push(url);
      siteData.backgrounds = await apiFetch('/api/backgrounds', {
        method: 'PUT',
        body: JSON.stringify({ desktop: nextDesktop, mobile: nextMobile })
      });
      renderBackgroundsTab();
      showToast('Đã thêm ảnh nền mới!');
    } catch (err) {
      showToast(err.message);
    }
  }

  // ---- TAB 2: PROFILE ----
  function renderProfileTab() {
    const p = siteData.profile || {};
    $('admin-avatar-preview').src = p.avatar || '/uploads/sample-avatar.jpg';
    $('prof-avatar').value = p.avatar || '';
    $('prof-name').value = p.name || '';
    $('prof-handle').value = p.handle || '';
    $('prof-role').value = p.role || '';
    $('prof-location').value = p.location || '';
    $('prof-bio').value = p.bio || '';
    $('prof-email').value = p.email || '';
    $('prof-commission-url').value = p.commissionUrl || '';
    $('prof-contact-note').value = p.contactNote || '';
  }

  // ---- TAB 3: SOCIALS ----
  function renderSocialsTab() {
    const list = $('socials-editor-list');
    const socials = siteData.socials || [];
    list.innerHTML = socials
      .map(
        (s, idx) => `
      <div class="social-editor-row" data-idx="${idx}">
        <select class="soc-platform">
          ${window.SOCIAL_PLATFORMS.map(
            (p) => `<option value="${p.id}" ${p.id === s.platform ? 'selected' : ''}>${p.name}</option>`
          ).join('')}
        </select>
        <input type="text" class="soc-label" value="${escapeHtml(s.label)}" placeholder="Tên hiển thị (VD: Instagram)" />
        <input type="text" class="soc-handle" value="${escapeHtml(s.handle)}" placeholder="@handle hoặc mô tả" />
        <input type="url" class="soc-url" value="${escapeHtml(s.url)}" placeholder="https://..." />
        <div class="social-row-controls">
          <label class="toggle-label" title="Hiện trên trang web">
            <input type="checkbox" class="soc-enabled" ${s.enabled !== false ? 'checked' : ''} />
            Hiện
          </label>
          <button type="button" class="btn btn-secondary btn-sm soc-up" title="Lên">↑</button>
          <button type="button" class="btn btn-secondary btn-sm soc-down" title="Xuống">↓</button>
          <button type="button" class="btn btn-danger btn-sm soc-del" title="Xóa">✕</button>
        </div>
      </div>
    `
      )
      .join('');

    list.querySelectorAll('.social-editor-row').forEach((row) => {
      const idx = Number(row.dataset.idx);
      row.querySelector('.soc-up').addEventListener('click', () => {
        syncSocialsFromDom();
        if (idx > 0) {
          [siteData.socials[idx - 1], siteData.socials[idx]] = [siteData.socials[idx], siteData.socials[idx - 1]];
          renderSocialsTab();
        }
      });
      row.querySelector('.soc-down').addEventListener('click', () => {
        syncSocialsFromDom();
        if (idx < siteData.socials.length - 1) {
          [siteData.socials[idx + 1], siteData.socials[idx]] = [siteData.socials[idx], siteData.socials[idx + 1]];
          renderSocialsTab();
        }
      });
      row.querySelector('.soc-del').addEventListener('click', () => {
        syncSocialsFromDom();
        siteData.socials.splice(idx, 1);
        renderSocialsTab();
      });
    });
  }

  function syncSocialsFromDom() {
    const rows = document.querySelectorAll('#socials-editor-list .social-editor-row');
    siteData.socials = Array.from(rows).map((row, idx) => ({
      id: siteData.socials[idx]?.id || `soc-${Date.now()}-${idx}`,
      platform: row.querySelector('.soc-platform').value,
      label: row.querySelector('.soc-label').value.trim(),
      handle: row.querySelector('.soc-handle').value.trim(),
      url: row.querySelector('.soc-url').value.trim(),
      enabled: row.querySelector('.soc-enabled').checked
    }));
  }

  // ---- TAB 4: COMMISSIONS ----
  function renderCommissionsTab() {
    const c = siteData.commissions || {};
    $('comm-status').value = c.status || 'open';
    $('comm-slots').value = c.slotsText || '';
    $('comm-intro').value = c.intro || '';
    $('comm-terms').value = (c.terms || []).join('\n');
    renderPackagesEditor();
  }

  function renderPackagesEditor() {
    const list = $('packages-editor-list');
    const pkgs = siteData.commissions.packages || [];
    list.innerHTML = pkgs
      .map(
        (pkg, idx) => `
      <div class="package-editor-card" data-pkg-idx="${idx}">
        <div class="package-editor-top">
          <div class="field">
            <label>Tên gói</label>
            <input type="text" class="pkg-name" value="${escapeHtml(pkg.name)}" />
          </div>
          <div class="field">
            <label>Giá</label>
            <input type="text" class="pkg-price" value="${escapeHtml(pkg.price)}" placeholder="VD: 500.000đ" />
          </div>
          <div class="field">
            <label>Thời gian hoàn thành</label>
            <input type="text" class="pkg-turnaround" value="${escapeHtml(pkg.turnaround)}" placeholder="VD: 3 - 5 ngày" />
          </div>
          <div style="display:flex;align-items:center;gap:10px;padding-bottom:6px;">
            <label class="toggle-label">
              <input type="checkbox" class="pkg-popular" ${pkg.popular ? 'checked' : ''} />
              Nổi bật
            </label>
            <button type="button" class="btn btn-danger btn-sm pkg-del">Xóa</button>
          </div>
        </div>
        <div class="field">
          <label>Mô tả ngắn</label>
          <input type="text" class="pkg-desc" value="${escapeHtml(pkg.description)}" />
        </div>
        <div class="field">
          <label>Chi tiết bao gồm (mỗi dòng 1 ý)</label>
          <textarea class="pkg-features" rows="3">${escapeHtml((pkg.features || []).join('\n'))}</textarea>
        </div>
      </div>
    `
      )
      .join('');

    list.querySelectorAll('.pkg-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncPackagesFromDom();
        const idx = Number(btn.closest('.package-editor-card').dataset.pkgIdx);
        siteData.commissions.packages.splice(idx, 1);
        renderPackagesEditor();
      });
    });
  }

  function syncPackagesFromDom() {
    const cards = document.querySelectorAll('#packages-editor-list .package-editor-card');
    siteData.commissions.packages = Array.from(cards).map((card, idx) => ({
      id: siteData.commissions.packages[idx]?.id || `pkg-${Date.now()}-${idx}`,
      name: card.querySelector('.pkg-name').value.trim(),
      price: card.querySelector('.pkg-price').value.trim(),
      turnaround: card.querySelector('.pkg-turnaround').value.trim(),
      popular: card.querySelector('.pkg-popular').checked,
      description: card.querySelector('.pkg-desc').value.trim(),
      features: card
        .querySelector('.pkg-features')
        .value.split('\n')
        .map((f) => f.trim())
        .filter(Boolean)
    }));
  }

  // ---- EVENTS ----
  function bindEvents() {
    // Login
    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('login-error').classList.add('hidden');
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: $('login-password').value })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Đăng nhập thất bại.');
        token = data.token;
        localStorage.setItem(TOKEN_KEY, token);
        $('login-password').value = '';
        await enterAdmin();
      } catch (err) {
        $('login-error').textContent = err.message;
        $('login-error').classList.remove('hidden');
      }
    });

    $('logout-btn').addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {}
      logoutLocal();
      showToast('Đã đăng xuất.');
    });

    // Tabs
    $('sidebar-nav').querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        $('sidebar-nav').querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
      });
    });

    // Artwork dropzone upload
    const dropzone = $('art-dropzone');
    const fileInput = $('art-file-input');

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer.files?.[0];
      if (file) await handleArtworkFileUpload(file);
    });

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (file) await handleArtworkFileUpload(file);
      fileInput.value = '';
    });

    $('art-image-url').addEventListener('input', (e) => {
      setArtworkPreview(e.target.value.trim());
    });

    $('cancel-edit-artwork-btn').addEventListener('click', resetArtworkForm);

    $('artwork-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = $('art-edit-id').value;
      const payload = {
        title: $('art-title').value.trim(),
        category: $('art-category').value,
        year: $('art-year').value.trim(),
        medium: $('art-medium').value.trim(),
        tags: $('art-tags').value,
        description: $('art-desc').value.trim(),
        image: $('art-image-url').value.trim()
      };

      try {
        if (editId) {
          const updated = await apiFetch(`/api/artworks/${editId}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
          const idx = siteData.artworks.findIndex((a) => a.id === editId);
          if (idx !== -1) siteData.artworks[idx] = updated;
          showToast('Đã cập nhật tác phẩm!');
        } else {
          const created = await apiFetch('/api/artworks', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          siteData.artworks.unshift(created);
          showToast('Đã đăng tác phẩm mới!');
        }
        resetArtworkForm();
        renderArtworksTab();
      } catch (err) {
        showToast(err.message);
      }
    });

    // Add category
    $('add-category-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = $('new-category-input').value.trim();
      if (!val) return;
      const next = [...new Set([...siteData.categories, val])];
      try {
        siteData.categories = await apiFetch('/api/categories', {
          method: 'PUT',
          body: JSON.stringify({ categories: next })
        });
        $('new-category-input').value = '';
        renderCategoryChips();
        renderCategorySelect(val);
        showToast(`Đã thêm danh mục "${val}".`);
      } catch (err) {
        showToast(err.message);
      }
    });

    // Background uploads (Desktop & Mobile)
    $('add-bg-desktop-btn').addEventListener('click', () => $('bg-desktop-file').click());
    $('bg-desktop-file').addEventListener('change', async () => {
      const f = $('bg-desktop-file').files?.[0];
      if (f) await handleBgUpload(f, 'desktop');
      $('bg-desktop-file').value = '';
    });
    $('add-bg-mobile-btn').addEventListener('click', () => $('bg-mobile-file').click());
    $('bg-mobile-file').addEventListener('change', async () => {
      const f = $('bg-mobile-file').files?.[0];
      if (f) await handleBgUpload(f, 'mobile');
      $('bg-mobile-file').value = '';
    });

    // Avatar upload
    $('avatar-upload-btn').addEventListener('click', () => $('avatar-file-input').click());
    $('avatar-file-input').addEventListener('change', async () => {
      const file = $('avatar-file-input').files?.[0];
      if (!file) return;
      try {
        showToast('Đang tải ảnh đại diện...');
        const url = await uploadImageFile(file);
        $('prof-avatar').value = url;
        $('admin-avatar-preview').src = url;
        showToast('Đã tải ảnh đại diện! Nhấn "Lưu hồ sơ" để áp dụng.');
      } catch (err) {
        showToast(err.message);
      }
      $('avatar-file-input').value = '';
    });

    // Profile save
    $('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        siteData.profile = await apiFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({
            avatar: $('prof-avatar').value.trim(),
            name: $('prof-name').value.trim(),
            handle: $('prof-handle').value.trim(),
            role: $('prof-role').value.trim(),
            location: $('prof-location').value.trim(),
            bio: $('prof-bio').value.trim(),
            email: $('prof-email').value.trim(),
            commissionUrl: $('prof-commission-url').value.trim(),
            contactNote: $('prof-contact-note').value.trim()
          })
        });
        $('sidebar-artist-name').textContent = siteData.profile.name;
        showToast('Đã lưu hồ sơ cá nhân!');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Socials
    $('add-social-btn').addEventListener('click', () => {
      syncSocialsFromDom();
      siteData.socials.push({
        id: `soc-${Date.now()}`,
        platform: 'instagram',
        label: 'Instagram',
        handle: '',
        url: 'https://',
        enabled: true
      });
      renderSocialsTab();
    });

    $('save-socials-btn').addEventListener('click', async () => {
      syncSocialsFromDom();
      try {
        siteData.socials = await apiFetch('/api/socials', {
          method: 'PUT',
          body: JSON.stringify({ socials: siteData.socials })
        });
        renderSocialsTab();
        showToast('Đã lưu danh sách mạng xã hội!');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Commissions
    $('add-package-btn').addEventListener('click', () => {
      syncPackagesFromDom();
      siteData.commissions.packages.push({
        id: `pkg-${Date.now()}`,
        name: 'Gói mới',
        price: '500.000đ',
        turnaround: '5 ngày',
        popular: false,
        description: '',
        features: ['Độ phân giải cao 300 DPI']
      });
      renderPackagesEditor();
    });

    $('save-commissions-btn').addEventListener('click', async () => {
      syncPackagesFromDom();
      const payload = {
        status: $('comm-status').value,
        slotsText: $('comm-slots').value.trim(),
        intro: $('comm-intro').value.trim(),
        packages: siteData.commissions.packages,
        terms: $('comm-terms')
          .value.split('\n')
          .map((t) => t.trim())
          .filter(Boolean)
      };
      try {
        siteData.commissions = await apiFetch('/api/commissions', {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        renderCommissionsTab();
        showToast('Đã lưu thông tin Commission & bảng giá!');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Change password
    $('password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = $('pw-current').value;
      const newPassword = $('pw-new').value;
      const confirmPw = $('pw-confirm').value;
      if (newPassword !== confirmPw) {
        showToast('Mật khẩu xác nhận không khớp.');
        return;
      }
      try {
        const res = await apiFetch('/api/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword })
        });
        if (res.token) {
          token = res.token;
          localStorage.setItem(TOKEN_KEY, token);
        }
        $('password-form').reset();
        $('default-pw-hint').classList.add('hidden');
        showToast('Đã đổi mật khẩu thành công!');
      } catch (err) {
        showToast(err.message);
      }
    });

    // Backup download
    $('backup-btn').addEventListener('click', async () => {
      try {
        const res = await fetch('/api/backup', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Không thể tải bản sao lưu.');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `art-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Đã tải tệp sao lưu!');
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  async function handleArtworkFileUpload(file) {
    try {
      showToast('Đang tải ảnh lên...');
      const url = await uploadImageFile(file);
      $('art-image-url').value = url;
      setArtworkPreview(url);
      if (!$('art-title').value.trim()) {
        $('art-title').value = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      }
      showToast('Tải ảnh lên thành công!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function enterAdmin() {
    $('login-screen').classList.add('hidden');
    $('admin-shell').classList.remove('hidden');
    resetArtworkForm();
    await loadSiteData();
  }

  async function init() {
    bindEvents();
    try {
      const res = await fetch('/api/auth/status', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const status = await res.json();
      if (status.usingDefaultPassword) {
        $('default-pw-hint').classList.remove('hidden');
      }
      if (status.authenticated) {
        await enterAdmin();
      }
    } catch (err) {
      console.error(err);
    }
  }

  init();
})();
