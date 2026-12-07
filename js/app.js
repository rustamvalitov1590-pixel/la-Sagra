/**
 * La SAGRA — Italian Kitchen & Wine (г. Уральск, ул. Маншук Маметовой, 44, ЖК Central)
 * Мультиязычность RU/KZ/EN, предзаказ с количеством порций, теги меню, умное бронирование и свайпы
 */

document.addEventListener('DOMContentLoaded', () => {
  const PREORDER_STORAGE_KEY = 'lasagra_preorder_v2';
  const LEGACY_PREORDER_KEY = 'lasagra_preorder_v1';
  const LANG_STORAGE_KEY = 'lasagra_lang_v1';
  const SUPPORTED_LANGS = ['ru', 'kk', 'en'];

  function loadSavedLang() {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
    } catch (err) {
      // ignore storage errors
    }
    return 'ru';
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch (err) {
      // ignore storage errors
    }
  }

  function loadSavedDishes() {
    const validIds = new Set(MENU_ITEMS.map(item => item.id));
    const map = new Map();
    try {
      const rawV2 = localStorage.getItem(PREORDER_STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (Array.isArray(parsed)) {
          parsed.forEach(entry => {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && validIds.has(entry[0])) {
              const qty = parseInt(entry[1], 10);
              if (Number.isFinite(qty) && qty > 0) {
                map.set(entry[0], Math.min(99, qty));
              }
            }
          });
          return map;
        }
      }

      const rawV1 = localStorage.getItem(LEGACY_PREORDER_KEY);
      if (rawV1) {
        const parsedV1 = JSON.parse(rawV1);
        if (Array.isArray(parsedV1)) {
          parsedV1.forEach(id => {
            if (typeof id === 'string' && validIds.has(id)) {
              map.set(id, 1);
            }
          });
        }
      }
    } catch (err) {
      return new Map();
    }
    return map;
  }

  function saveSelectedDishes(dishMap) {
    try {
      localStorage.setItem(PREORDER_STORAGE_KEY, JSON.stringify(Array.from(dishMap.entries())));
    } catch (err) {
      // ignore storage errors
    }
  }

  const state = {
    lang: loadSavedLang(),
    activeCategory: 'all',
    activeTag: 'all',
    menuView: 'grid', // 'grid' | 'list'
    searchQuery: '',
    selectedDishes: loadSavedDishes(), // Map<dishId, qty>
    activeGalleryCategory: 'all',
    currentDishId: null,
    lightboxItems: [],
    lightboxIndex: 0
  };

  // DOM-элементы
  const walkStepsNav = document.getElementById('walk-steps-nav');
  const mobileZonesSelect = document.getElementById('mobile-zones-select');
  const zonesHorizontalRail = document.getElementById('zones-horizontal-rail');
  const zonesWalkTrack = document.getElementById('zones-walk-track');

  const categoryContainer = document.getElementById('category-container');
  const mobileMenuCategorySelect = document.getElementById('mobile-menu-category-select');
  const menuTagsContainer = document.getElementById('menu-tags-container');
  const menuGrid = document.getElementById('menu-grid');
  const emptyMenuState = document.getElementById('empty-menu-state');
  const menuSearchInput = document.getElementById('menu-search-input');
  const resetMenuFilterBtn = document.getElementById('reset-menu-filter');
  const viewGridBtn = document.getElementById('view-grid-btn');
  const viewListBtn = document.getElementById('view-list-btn');
  const cartaHoverPreview = document.getElementById('carta-hover-preview');
  const cartaHoverImg = document.getElementById('carta-hover-img');

  const headerWishlistBtn = document.getElementById('header-wishlist-btn');
  const wishlistCounter = document.getElementById('wishlist-counter');
  const floatingTray = document.getElementById('floating-dinner-tray');
  const trayCountBadge = document.getElementById('tray-count-badge');
  const trayTotalText = document.getElementById('tray-total-text');
  const trayClearBtn = document.getElementById('tray-clear-btn');
  const scrollTopBtn = document.getElementById('scroll-top-btn');

  const galleryGrid = document.getElementById('gallery-grid');
  const galleryFilters = document.getElementById('gallery-filters');
  const mobileGalleryFilterSelect = document.getElementById('mobile-gallery-filter-select');
  const reviewsGrid = document.getElementById('reviews-grid');

  // Модальные окна и мобильное меню
  const dishModal = document.getElementById('dish-modal');
  const reservationModal = document.getElementById('reservation-modal');
  const confirmationModal = document.getElementById('confirmation-modal');
  const lightboxModal = document.getElementById('lightbox-modal');
  const mobileDrawer = document.getElementById('mobile-menu-drawer');

  function formatPrice(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₸';
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function syncBodyScrollLock() {
    const hasOpenModal = [dishModal, reservationModal, confirmationModal, lightboxModal]
      .some(m => m && !m.classList.contains('hidden'));
    const hasOpenDrawer = Boolean(mobileDrawer && !mobileDrawer.classList.contains('hidden'));
    document.body.classList.toggle('modal-open', hasOpenModal || hasOpenDrawer);
  }

  function getUralskNow() {
    return new Date(Date.now() + 5 * 3600 * 1000);
  }

  function getSelectedDishesList() {
    const list = [];
    MENU_ITEMS.forEach(item => {
      const qty = state.selectedDishes.get(item.id) || 0;
      if (qty > 0) {
        list.push({ dish: getLocalizedDish(item, state.lang), qty });
      }
    });
    return list;
  }

  function getTotalDishCount() {
    let total = 0;
    state.selectedDishes.forEach(qty => {
      total += qty;
    });
    return total;
  }

  function getTotalDishSum() {
    let sum = 0;
    MENU_ITEMS.forEach(item => {
      const qty = state.selectedDishes.get(item.id) || 0;
      if (qty > 0) sum += item.price * qty;
    });
    return sum;
  }

  // =========================================================================
  // 1. Статус работы ресторана (UTC+5 Уральск)
  // =========================================================================
  function updateLiveStatus() {
    const statusEl = document.getElementById('live-open-status');
    if (!statusEl) return;
    const now = getUralskNow();
    const uralskHours = now.getUTCHours() + now.getUTCMinutes() / 60;

    if (uralskHours >= 12 && uralskHours < 23) {
      statusEl.textContent = t('status.open', state.lang);
    } else if (uralskHours >= 23 && uralskHours < 24) {
      statusEl.textContent = t('status.barOnly', state.lang);
    } else {
      statusEl.textContent = t('status.hours', state.lang);
    }
  }

  // =========================================================================
  // 2. ЭФФЕКТ №1: ВХОД ЧЕРЕЗ РАСШИРЯЮЩУЮСЯ РИМСКУЮ АРКУ
  // =========================================================================
  const heroTrack = document.getElementById('hero-portal-track');
  const portalArchMask = document.getElementById('portal-arch-mask');
  const portalArchImg = document.getElementById('portal-arch-inner-img');
  const portalWordLeft = document.getElementById('portal-word-left');
  const portalWordRight = document.getElementById('portal-word-right');
  const portalInsideContent = document.getElementById('portal-inside-content');
  const portalTopCaption = document.getElementById('portal-top-caption');
  const portalScrollHint = document.getElementById('portal-scroll-hint');

  function updatePortalOnScroll() {
    if (!heroTrack || !portalArchMask) return;

    if (window.innerWidth < 1024) {
      portalArchMask.style.width = '';
      portalArchMask.style.height = '';
      portalArchMask.style.marginTop = '';
      portalArchMask.style.borderRadius = '';
      if (portalArchImg) portalArchImg.style.transform = '';
      if (portalWordLeft) {
        portalWordLeft.style.transform = '';
        portalWordLeft.style.opacity = '';
      }
      if (portalWordRight) {
        portalWordRight.style.transform = '';
        portalWordRight.style.opacity = '';
      }
      if (portalTopCaption) {
        portalTopCaption.style.opacity = '';
        portalTopCaption.style.transform = '';
      }
      if (portalScrollHint) portalScrollHint.style.opacity = '';
      if (portalInsideContent) portalInsideContent.classList.add('revealed');
      return;
    }

    const rect = heroTrack.getBoundingClientRect();
    const scrollable = Math.max(1, heroTrack.offsetHeight - window.innerHeight);
    const rawProgress = -rect.top / scrollable;
    const p = Math.min(1, Math.max(0, rawProgress));

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const startW = Math.min(320, vw * 0.74);
    const startH = Math.min(430, vh * 0.52);
    const startMarginTop = 40;

    const expandP = Math.min(1, p / 0.76);
    const eased = 1 - Math.pow(1 - expandP, 2.4);

    const curW = startW + (vw - startW) * eased;
    const curH = startH + (vh - startH) * eased;
    const curMarginTop = startMarginTop * (1 - eased);
    const topRadius = Math.round(250 * (1 - eased));
    const bottomRadius = Math.round(28 * (1 - eased));

    portalArchMask.style.width = `${curW}px`;
    portalArchMask.style.height = `${curH}px`;
    portalArchMask.style.marginTop = `${curMarginTop.toFixed(1)}px`;
    portalArchMask.style.borderRadius = `${topRadius}px ${topRadius}px ${bottomRadius}px ${bottomRadius}px`;

    if (portalArchImg) {
      const imgScale = 1.15 - 0.15 * eased;
      portalArchImg.style.transform = `scale(${imgScale.toFixed(3)})`;
    }

    const shiftX = eased * Math.min(340, vw * 0.28);
    const fadeOut = Math.max(0, 1 - eased * 1.6);

    if (portalWordLeft) {
      portalWordLeft.style.transform = `translate3d(-${shiftX}px, -50%, 0)`;
      portalWordLeft.style.opacity = fadeOut.toFixed(2);
    }
    if (portalWordRight) {
      portalWordRight.style.transform = `translate3d(${shiftX}px, -50%, 0)`;
      portalWordRight.style.opacity = fadeOut.toFixed(2);
    }
    if (portalTopCaption) {
      portalTopCaption.style.opacity = fadeOut.toFixed(2);
      portalTopCaption.style.transform = `translate3d(-50%, -${(eased * 28).toFixed(1)}px, 0)`;
    }
    if (portalScrollHint) {
      portalScrollHint.style.opacity = fadeOut.toFixed(2);
    }

    if (portalInsideContent) {
      if (eased >= 0.68) {
        portalInsideContent.classList.add('revealed');
      } else {
        portalInsideContent.classList.remove('revealed');
      }
    }
  }

  // =========================================================================
  // 3. ЭФФЕКТ №2: ГОРИЗОНТАЛЬНАЯ ПРОГУЛКА ПО 4 ЗАЛАМ + ВЫПАДАЮЩИЙ СПИСОК НА МОБИЛЬНЫХ
  // =========================================================================
  const ITALIAN_WATERMARKS = [
    'Le Volte',
    'Il Camino',
    'Il Forno',
    'La Galleria'
  ];

  function renderHorizontalZonesWalk() {
    if (!zonesHorizontalRail) return;
    const zones = ARCHITECTURAL_ZONES.map(z => getLocalizedZone(z, state.lang));

    if (walkStepsNav) {
      walkStepsNav.innerHTML = zones.map((z, idx) => `
        <button type="button" data-walk-step="${idx}" class="walk-step-btn ${idx === 0 ? 'active' : ''}">
          <span class="walk-step-line1">${z.floor} · ${z.shortCapacity || z.capacity}</span>
          <span class="walk-step-line2">${z.name}</span>
        </button>
      `).join('');
    }

    if (mobileZonesSelect) {
      const prevVal = mobileZonesSelect.value;
      mobileZonesSelect.innerHTML = zones.map((z, idx) => `
        <option value="${idx}">${z.floor} · ${z.name}</option>
      `).join('');
      if (prevVal && mobileZonesSelect.querySelector(`option[value="${prevVal}"]`)) {
        mobileZonesSelect.value = prevVal;
      }
    }

    zonesHorizontalRail.innerHTML = zones.map((z, idx) => {
      return `
        <article class="zone-walk-panel" data-zone-panel="${idx}">
          <div class="zone-bg-watermark" data-zone-watermark="${idx}">
            ${ITALIAN_WATERMARKS[idx] || z.name}
          </div>

          <div class="max-w-[1340px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-16 items-center relative z-10">
            
            <div class="lg:col-span-5 space-y-3.5 xl:space-y-5 min-w-0">
              <div class="inline-flex items-center gap-3 text-sm text-[#3A1212]">
                <span class="font-serif italic text-xl">${z.floor}</span>
                <span class="text-[#181412]/25">·</span>
                <span class="text-[#564C42]">${z.capacity}</span>
              </div>

              <h3 class="font-serif text-3xl sm:text-4xl xl:text-5xl text-[#181412] leading-[1.06]">
                ${z.name}
              </h3>

              <p class="font-serif italic text-xl text-[#3A1212]">
                ${z.subtitle}
              </p>

              <p class="text-base text-[#564C42] leading-relaxed">
                ${z.atmosphere}
              </p>

              <div class="flex flex-wrap gap-2 pt-1">
                ${z.features.map(f => `
                  <span class="px-4 py-1.5 rounded-full bg-[#FAF7F2] text-xs text-[#564C42] shadow-sm">${f}</span>
                `).join('')}
              </div>

              <div class="pt-3">
                <button type="button" data-book-specific-zone="${z.id}" class="btn-bordeaux">
                  <span>${t('zones.bookInZone', state.lang)}</span>
                </button>
              </div>
            </div>

            <div class="lg:col-span-7 relative">
              <div class="grid grid-cols-12 gap-4 sm:gap-6 items-center w-full">
                
                <div class="col-span-12 sm:col-span-7 arch-frame aspect-[4/5] bg-[#162432] cursor-pointer group" data-open-zone-idx="${idx}" data-open-photo-idx="0">
                  <img src="${z.mainPhoto}" alt="${z.name}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700">
                </div>

                <div class="col-span-12 sm:col-span-5 flex sm:flex-col gap-4 sm:gap-6" data-zone-fg="${idx}">
                  <div class="flex-1 aspect-[4/3] soft-photo-card cursor-pointer group" data-open-zone-idx="${idx}" data-open-photo-idx="1">
                    <img src="${z.secondaryPhoto}" alt="${z.name}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700">
                  </div>

                  <div class="flex-1 aspect-[4/3] soft-photo-card cursor-pointer group relative" data-open-zone-idx="${idx}" data-open-photo-idx="2">
                    <img src="${z.detailPhoto}" alt="${z.name}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700">
                  </div>
                </div>

              </div>
            </div>

          </div>
        </article>
      `;
    }).join('');

    if (walkStepsNav) {
      walkStepsNav.querySelectorAll('[data-walk-step]').forEach(btn => {
        btn.addEventListener('click', () => {
          const stepIdx = parseInt(btn.getAttribute('data-walk-step'), 10);
          if (window.innerWidth >= 1024 && zonesWalkTrack) {
            const trackTop = zonesWalkTrack.getBoundingClientRect().top + window.scrollY;
            const scrollable = zonesWalkTrack.offsetHeight - window.innerHeight;
            const targetScroll = trackTop + (scrollable * (stepIdx / Math.max(1, ARCHITECTURAL_ZONES.length - 1)));
            window.scrollTo({ top: targetScroll, behavior: 'smooth' });
          } else {
            const panel = zonesHorizontalRail.querySelector(`[data-zone-panel="${stepIdx}"]`);
            if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    }

    zonesHorizontalRail.querySelectorAll('[data-book-specific-zone]').forEach(btn => {
      btn.addEventListener('click', () => {
        openReservationModal({ zone: btn.getAttribute('data-book-specific-zone') });
      });
    });

    zonesHorizontalRail.querySelectorAll('[data-open-zone-idx]').forEach(el => {
      el.addEventListener('click', () => {
        const zoneIdx = parseInt(el.getAttribute('data-open-zone-idx'), 10);
        const photoIdx = parseInt(el.getAttribute('data-open-photo-idx'), 10) || 0;
        const zone = zones[zoneIdx];
        if (!zone) return;
        const zoneGallery = [
          { image: zone.mainPhoto, zoneLabel: `${zone.floor} · ${t('zones.lightboxZoneLabel', state.lang)}`, title: zone.name, subtitle: zone.subtitle },
          { image: zone.secondaryPhoto, zoneLabel: `${zone.floor} · ${t('zones.lightboxZoneLabel', state.lang)}`, title: zone.name, subtitle: zone.atmosphere },
          { image: zone.detailPhoto, zoneLabel: `${zone.floor} · ${t('zones.lightboxDetailLabel', state.lang)}`, title: zone.name, subtitle: zone.subtitle }
        ];
        openLightbox(zoneGallery, photoIdx);
      });
    });
  }

  function updateHorizontalWalkOnScroll() {
    if (!zonesWalkTrack || !zonesHorizontalRail) return;
    if (window.innerWidth < 1024) {
      zonesHorizontalRail.style.transform = '';
      zonesHorizontalRail.querySelectorAll('[data-zone-watermark], [data-zone-fg]').forEach(el => {
        el.style.transform = '';
      });
      return;
    }

    const rect = zonesWalkTrack.getBoundingClientRect();
    const scrollable = Math.max(1, zonesWalkTrack.offsetHeight - window.innerHeight);
    const rawP = -rect.top / scrollable;
    const p = Math.min(1, Math.max(0, rawP));

    const totalPanels = ARCHITECTURAL_ZONES.length;
    const maxShiftVw = (totalPanels - 1) * 100;
    const currentShiftVw = p * maxShiftVw;

    zonesHorizontalRail.style.transform = `translate3d(-${currentShiftVw.toFixed(2)}vw, 0, 0)`;

    const activeIdx = Math.min(totalPanels - 1, Math.round(p * (totalPanels - 1)));
    if (walkStepsNav) {
      walkStepsNav.querySelectorAll('[data-walk-step]').forEach((btn, idx) => {
        btn.classList.toggle('active', idx === activeIdx);
      });
    }

    zonesHorizontalRail.querySelectorAll('[data-zone-watermark]').forEach((wm, idx) => {
      const localOffset = (p * (totalPanels - 1) - idx) * 130;
      wm.style.transform = `translate3d(${localOffset.toFixed(1)}px, 0, 0)`;
    });

    zonesHorizontalRail.querySelectorAll('[data-zone-fg]').forEach((fg, idx) => {
      const localOffset = (p * (totalPanels - 1) - idx) * -40;
      fg.style.transform = `translate3d(0, ${localOffset.toFixed(1)}px, 0)`;
    });
  }

  // =========================================================================
  // 4. МЕНЮ (КАТЕГОРИИ, ТЕГИ, ПОИСК, СТЕППЕР ПОРЦИЙ, ТИПОГРАФИКА БЕЗ ФОТО)
  // =========================================================================
  function getCategoryName(cat) {
    const pack = I18N[state.lang] || I18N.ru;
    return (pack.categories && pack.categories[cat.id]) || cat.name;
  }

  function getTagName(tag) {
    const pack = I18N[state.lang] || I18N.ru;
    return (pack.tags && pack.tags[tag.id]) || tag.name;
  }

  function renderCategories() {
    if (categoryContainer) {
      categoryContainer.innerHTML = MENU_CATEGORIES.map(cat => {
        const isActive = cat.id === state.activeCategory;
        return `
          <button type="button" data-cat-id="${cat.id}" class="category-pill ${isActive ? 'active' : ''}">
            <span>${getCategoryName(cat)}</span>
          </button>
        `;
      }).join('');

      categoryContainer.querySelectorAll('[data-cat-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeCategory = btn.getAttribute('data-cat-id');
          renderCategories();
          renderMenu();
        });
      });
    }

    if (mobileMenuCategorySelect) {
      mobileMenuCategorySelect.innerHTML = MENU_CATEGORIES.map(cat => `
        <option value="${cat.id}">${getCategoryName(cat)}</option>
      `).join('');
      mobileMenuCategorySelect.value = state.activeCategory;
    }
  }

  function renderMenuTags() {
    if (!menuTagsContainer || typeof MENU_TAGS === 'undefined') return;
    menuTagsContainer.innerHTML = MENU_TAGS.map(tag => {
      const isActive = tag.id === state.activeTag;
      return `
        <button type="button" data-menu-tag="${tag.id}" class="menu-tag-chip ${isActive ? 'active' : ''}">
          ${getTagName(tag)}
        </button>
      `;
    }).join('');

    menuTagsContainer.querySelectorAll('[data-menu-tag]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeTag = btn.getAttribute('data-menu-tag');
        renderMenuTags();
        renderMenu();
      });
    });
  }

  function renderDishWishControl(dishId, variant = 'grid') {
    const qty = state.selectedDishes.get(dishId) || 0;
    if (qty > 0) {
      const smClass = variant === 'list' ? 'qty-stepper-sm' : '';
      return `
        <div class="qty-stepper ${smClass}" data-dish-stepper="${dishId}">
          <button type="button" data-qty-delta="-1" data-qty-dish="${dishId}" class="qty-btn" aria-label="−">−</button>
          <span class="qty-val">${qty}</span>
          <button type="button" data-qty-delta="1" data-qty-dish="${dishId}" class="qty-btn" aria-label="+">+</button>
        </div>
      `;
    }

    if (variant === 'modal') {
      return `
        <button type="button" data-qty-delta="1" data-qty-dish="${dishId}" class="btn-bordeaux w-full">
          ${t('dishModal.addBtn', state.lang)}
        </button>
      `;
    }

    const label = variant === 'list' ? t('menu.addShort', state.lang) : t('menu.addToTable', state.lang);
    const padClass = variant === 'list' ? 'px-4 py-2 bg-[#F3EFE6]' : 'px-5 py-2.5 bg-[#FAF7F2] shadow-sm';
    return `
      <button type="button" data-qty-delta="1" data-qty-dish="${dishId}" class="${padClass} rounded-full text-xs font-medium text-[#181412] hover:bg-[#3A1212] hover:text-[#F5F0E6] transition-all whitespace-nowrap">
        ${label}
      </button>
    `;
  }

  function bindQtyButtons(container) {
    if (!container) return;
    container.querySelectorAll('[data-qty-dish]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-qty-dish');
        const delta = parseInt(btn.getAttribute('data-qty-delta'), 10) || 0;
        changeDishQty(id, delta);
      });
    });
  }

  function getFilteredMenuItems() {
    const q = state.searchQuery.toLowerCase().trim();
    return MENU_ITEMS
      .filter(raw => {
        const matchesCat = state.activeCategory === 'all' || raw.category === state.activeCategory;
        if (!matchesCat) return false;
        const matchesTag = state.activeTag === 'all' || (Array.isArray(raw.tags) && raw.tags.includes(state.activeTag));
        if (!matchesTag) return false;
        if (!q) return true;
        const loc = getLocalizedDish(raw, state.lang);
        const fields = [
          loc.title,
          raw.title,
          raw.titleIt,
          loc.description,
          raw.description,
          loc.termExplain || '',
          ...(loc.ingredients || []),
          ...(raw.ingredients || [])
        ];
        return fields.some(f => f && f.toLowerCase().includes(q));
      })
      .map(raw => getLocalizedDish(raw, state.lang));
  }

  function renderMenu() {
    if (!menuGrid) return;
    const items = getFilteredMenuItems();

    if (items.length === 0) {
      menuGrid.classList.add('hidden');
      if (emptyMenuState) emptyMenuState.classList.remove('hidden');
      return;
    }

    menuGrid.classList.remove('hidden');
    if (emptyMenuState) emptyMenuState.classList.add('hidden');

    if (state.menuView === 'grid') {
      menuGrid.className = 'grid grid-cols-1 lg:grid-cols-12 gap-y-16 lg:gap-x-14 lg:gap-y-24 items-start';
      menuGrid.innerHTML = items.map((dish, idx) => {
        const pattern = idx % 3;
        const colClass = pattern === 0
          ? 'lg:col-span-7'
          : pattern === 1
          ? 'lg:col-span-5 lg:mt-20'
          : 'lg:col-span-6 lg:col-start-4';

        const imgAspect = pattern === 0 ? 'aspect-[16/10]' : 'aspect-[4/3]';
        const visualHtml = dish.image
          ? `<img src="${dish.image}" alt="${escapeHtml(dish.title)}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700">`
          : `
            <div class="dish-typographic-plate">
              <div class="dish-typographic-arch">
                <span class="dish-typographic-la">La</span>
                <p class="font-serif italic text-lg sm:text-xl text-[#3A1212] text-center leading-snug px-2">${escapeHtml(dish.titleIt)}</p>
                <span class="text-[10px] uppercase tracking-[0.22em] text-[#6E6256] mt-1.5">${t('menu.typographicLabel', state.lang)}</span>
              </div>
            </div>
          `;

        return `
          <article class="editorial-dish-card ${colClass} min-w-0" data-dish-card="${dish.id}">
            <div class="dish-photo-vessel ${imgAspect} cursor-pointer group" data-open-dish="${dish.id}">
              ${visualHtml}
              ${dish.note ? `<span class="absolute top-3.5 left-3.5 max-w-[calc(100%-2rem)] truncate px-3.5 py-1.5 rounded-full bg-[#181412]/75 backdrop-blur-md text-[#F5F0E6] text-xs">${escapeHtml(dish.note)}</span>` : ''}
              <span class="absolute bottom-3.5 right-3.5 px-3.5 py-1 rounded-full bg-[#FAF7F2]/90 backdrop-blur-md text-[#181412] text-xs tabular-nums">
                ${escapeHtml(dish.weight)}
              </span>
            </div>

            <div class="pt-5 sm:pt-6 px-1 space-y-3 min-w-0">
              <div class="flex items-baseline justify-between gap-3 sm:gap-4">
                <div class="min-w-0">
                  <p class="font-serif italic text-base sm:text-lg text-[#3A1212] break-words">${escapeHtml(dish.titleIt)}</p>
                  <h3 class="font-serif text-2xl sm:text-3xl font-semibold text-[#181412] leading-snug cursor-pointer hover:text-[#3A1212] transition-colors break-words" data-open-dish="${dish.id}">
                    ${escapeHtml(dish.title)}
                  </h3>
                </div>
                <div class="font-serif text-2xl sm:text-3xl font-semibold text-[#3A1212] tabular-nums whitespace-nowrap shrink-0">
                  ${formatPrice(dish.price)}
                </div>
              </div>

              ${dish.termExplain ? `
                <div class="term-glossary-box">
                  <strong class="text-[#1E3F66] font-medium">${t('menu.aboutDish', state.lang)}</strong> ${escapeHtml(dish.termExplain)}
                </div>
              ` : ''}

              <p class="text-sm sm:text-base text-[#564C42] leading-relaxed">
                ${escapeHtml(dish.description)}
              </p>

              <div class="pt-3 flex flex-wrap items-center justify-between gap-3">
                <button type="button" data-open-dish="${dish.id}" class="text-xs font-medium text-[#564C42] hover:text-[#181412] underline underline-offset-4">
                  ${t('menu.detailsBtn', state.lang)}
                </button>
                ${renderDishWishControl(dish.id, 'grid')}
              </div>
            </div>
          </article>
        `;
      }).join('');

      bindEditorialCardTilt();
    } else {
      menuGrid.className = 'bg-[#FAF7F2] rounded-[24px] sm:rounded-[32px] p-4 sm:p-10 shadow-sm divide-y divide-[#181412]/10';
      menuGrid.innerHTML = items.map(dish => {
        return `
          <div class="carta-row" data-dish-row="${dish.id}" data-preview-img="${dish.image || ''}">
            <div class="flex-1 min-w-0 pr-0 md:pr-4" data-open-dish="${dish.id}">
              <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h3 class="font-serif text-xl sm:text-2xl font-semibold text-[#181412] break-words">${escapeHtml(dish.title)}</h3>
                <span class="font-serif italic text-sm sm:text-base text-[#3A1212]">${escapeHtml(dish.titleIt)}</span>
              </div>
              <p class="text-sm text-[#564C42] mt-1">${escapeHtml(dish.description)}</p>
              ${dish.termExplain ? `<p class="text-xs text-[#1E3F66] mt-1.5 italic">${escapeHtml(dish.termExplain)}</p>` : ''}
            </div>

            <div class="w-full md:w-auto flex items-center justify-between md:justify-end flex-wrap gap-3 sm:gap-5 pt-2 md:pt-0">
              <div class="flex items-baseline gap-3">
                <span class="text-xs text-[#6E6256] tabular-nums whitespace-nowrap">${escapeHtml(dish.weight)}</span>
                <span class="font-serif text-xl sm:text-2xl font-semibold text-[#3A1212] tabular-nums whitespace-nowrap">${formatPrice(dish.price)}</span>
              </div>
              ${renderDishWishControl(dish.id, 'list')}
            </div>
          </div>
        `;
      }).join('');

      menuGrid.querySelectorAll('[data-dish-row]').forEach(row => {
        row.addEventListener('mouseenter', () => {
          const imgUrl = row.getAttribute('data-preview-img');
          if (cartaHoverImg && cartaHoverPreview && imgUrl) {
            cartaHoverImg.src = imgUrl;
            cartaHoverPreview.classList.add('visible');
          } else if (cartaHoverPreview) {
            cartaHoverPreview.classList.remove('visible');
          }
        });
        row.addEventListener('mousemove', (e) => {
          if (cartaHoverPreview && cartaHoverPreview.classList.contains('visible')) {
            cartaHoverPreview.style.left = `${e.clientX + 24}px`;
            cartaHoverPreview.style.top = `${Math.max(20, e.clientY - 90)}px`;
          }
        });
        row.addEventListener('mouseleave', () => {
          if (cartaHoverPreview) cartaHoverPreview.classList.remove('visible');
        });
      });
    }

    menuGrid.querySelectorAll('[data-open-dish]').forEach(el => {
      el.addEventListener('click', () => openDishModal(el.getAttribute('data-open-dish')));
    });

    bindQtyButtons(menuGrid);
  }

  function bindEditorialCardTilt() {
    if (window.innerWidth < 1024) return;
    document.querySelectorAll('.editorial-dish-card').forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = `perspective(1000px) rotateX(${(-y * 2.5).toFixed(2)}deg) rotateY(${(x * 2.5).toFixed(2)}deg) translateY(-4px)`;
      });
      card.addEventListener('mouseleave', () => {
        card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0)';
      });
    });
  }

  function changeDishQty(dishId, delta) {
    const current = state.selectedDishes.get(dishId) || 0;
    const next = current + delta;
    if (next <= 0) {
      state.selectedDishes.delete(dishId);
    } else {
      state.selectedDishes.set(dishId, Math.min(99, next));
    }
    saveSelectedDishes(state.selectedDishes);
    updateWishlistUI();
    renderMenu();
    if (state.currentDishId === dishId && dishModal && !dishModal.classList.contains('hidden')) {
      renderDishModalWishControl(dishId);
    }
  }

  function clearPreorder() {
    if (state.selectedDishes.size === 0) return;
    state.selectedDishes.clear();
    saveSelectedDishes(state.selectedDishes);
    updateWishlistUI();
    renderMenu();
    if (state.currentDishId && dishModal && !dishModal.classList.contains('hidden')) {
      renderDishModalWishControl(state.currentDishId);
    }
  }

  function updateWishlistUI() {
    const totalCount = getTotalDishCount();
    const totalSum = getTotalDishSum();

    if (wishlistCounter) wishlistCounter.textContent = totalCount.toString();
    document.body.classList.toggle('has-dinner-tray', totalCount > 0);

    if (headerWishlistBtn) {
      if (totalCount > 0) {
        headerWishlistBtn.classList.remove('hidden', 'inline-flex');
        headerWishlistBtn.classList.add('hidden', 'sm:inline-flex');
      } else {
        headerWishlistBtn.classList.add('hidden');
        headerWishlistBtn.classList.remove('sm:inline-flex', 'inline-flex');
      }
    }

    if (floatingTray) {
      if (totalCount > 0) {
        floatingTray.classList.add('visible');
        if (trayCountBadge) trayCountBadge.textContent = totalCount.toString();
        if (trayTotalText) trayTotalText.textContent = `${formatPrice(totalSum)} · ${pluralizeDishes(totalCount, state.lang)}`;
      } else {
        floatingTray.classList.remove('visible');
      }
    }

    const selectedEntries = getSelectedDishesList();
    document.querySelectorAll('[data-clear-preorder]').forEach(btn => {
      btn.classList.toggle('hidden', selectedEntries.length === 0);
    });

    const inlineList = document.getElementById('inline-selected-dishes-list');
    const modalList = document.getElementById('modal-selected-dishes-list');

    if (selectedEntries.length === 0) {
      if (inlineList) inlineList.textContent = t('booking.preorderEmptyInline', state.lang);
      if (modalList) modalList.textContent = t('booking.preorderEmptyModal', state.lang);
      return;
    }

    const pillsHtml = `
      <div class="flex flex-wrap gap-2 mb-2.5">
        ${selectedEntries.map(({ dish, qty }) => `
          <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl max-w-full leading-snug bg-[#FAF7F2] text-xs text-[#181412] shadow-sm">
            <span class="break-words">${escapeHtml(dish.title)} (${formatPrice(dish.price * qty)})</span>
            <div class="qty-stepper qty-stepper-sm shrink-0">
              <button type="button" data-qty-delta="-1" data-qty-dish="${dish.id}" class="qty-btn" aria-label="−">−</button>
              <span class="qty-val">${qty}</span>
              <button type="button" data-qty-delta="1" data-qty-dish="${dish.id}" class="qty-btn" aria-label="+">+</button>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="text-xs text-[#3A1212] font-semibold tabular-nums">
        ${t('booking.preorderTotalPrefix', state.lang)} ${formatPrice(totalSum)} (${pluralizeDishes(totalCount, state.lang)})
      </div>
    `;

    if (inlineList) {
      inlineList.innerHTML = pillsHtml;
      bindQtyButtons(inlineList);
    }
    if (modalList) {
      modalList.innerHTML = pillsHtml;
      bindQtyButtons(modalList);
    }
  }

  // =========================================================================
  // 5. Модальное окно блюда
  // =========================================================================
  function renderDishModalWishControl(dishId) {
    const controlEl = document.getElementById('modal-dish-wish-control');
    if (!controlEl) return;
    const qty = state.selectedDishes.get(dishId) || 0;
    controlEl.innerHTML = qty > 0
      ? `<div class="w-full flex items-center justify-between px-4 py-2 rounded-full bg-[#3A1212]/10 border border-[#3A1212]/20">
           <span class="text-xs font-medium text-[#3A1212]">${t('nav.preorder', state.lang)}:</span>
           ${renderDishWishControl(dishId, 'modal')}
         </div>`
      : renderDishWishControl(dishId, 'modal');
    bindQtyButtons(controlEl);
  }

  function openDishModal(dishId) {
    const rawDish = MENU_ITEMS.find(d => d.id === dishId);
    if (!rawDish || !dishModal) return;
    const dish = getLocalizedDish(rawDish, state.lang);
    state.currentDishId = dish.id;

    const modalImg = document.getElementById('modal-dish-image');
    const modalTypographic = document.getElementById('modal-dish-typographic');
    const modalTypographicIt = document.getElementById('modal-dish-typographic-it');

    if (dish.image) {
      if (modalImg) {
        modalImg.src = dish.image;
        modalImg.alt = dish.title;
        modalImg.classList.remove('hidden');
      }
      if (modalTypographic) modalTypographic.classList.add('hidden');
    } else {
      if (modalImg) modalImg.classList.add('hidden');
      if (modalTypographic) modalTypographic.classList.remove('hidden');
      if (modalTypographicIt) modalTypographicIt.textContent = dish.titleIt;
    }

    document.getElementById('modal-dish-note').textContent = dish.note || 'La SAGRA';
    document.getElementById('modal-dish-title-it').textContent = dish.titleIt;
    document.getElementById('modal-dish-title').textContent = dish.title;
    document.getElementById('modal-dish-price').textContent = formatPrice(dish.price);
    document.getElementById('modal-dish-meta').textContent = `${dish.weight} · ${dish.calories}`;
    document.getElementById('modal-dish-desc').textContent = dish.description;
    document.getElementById('modal-dish-wine').textContent = dish.winePairing;

    const termBox = document.getElementById('modal-dish-term-box');
    if (termBox) {
      if (dish.termExplain) {
        termBox.classList.remove('hidden');
        termBox.innerHTML = `<strong class="text-[#1E3F66]">${t('menu.aboutDish', state.lang)}</strong> ${escapeHtml(dish.termExplain)}`;
      } else {
        termBox.classList.add('hidden');
      }
    }

    const ingContainer = document.getElementById('modal-dish-ingredients');
    if (ingContainer) {
      ingContainer.innerHTML = dish.ingredients.map(ing => `
        <span class="px-3.5 py-1.5 rounded-full bg-[#F3EFE6] text-xs text-[#181412]">${escapeHtml(ing)}</span>
      `).join('');
    }

    renderDishModalWishControl(dish.id);

    const bookNowBtn = document.getElementById('modal-dish-book-now');
    if (bookNowBtn) {
      bookNowBtn.onclick = () => {
        if ((state.selectedDishes.get(dish.id) || 0) === 0) {
          changeDishQty(dish.id, 1);
        }
        closeModal(dishModal);
        openReservationModal();
      };
    }

    dishModal.classList.remove('hidden');
    dishModal.classList.add('flex');
    syncBodyScrollLock();
  }

  // =========================================================================
  // 6. Фотогалерея 2ГИС, Лайтбокс со свайпами и Отзывы гостей
  // =========================================================================
  function renderGallery() {
    if (!galleryGrid) return;
    const filtered = (state.activeGalleryCategory === 'all'
      ? GALLERY_ITEMS
      : GALLERY_ITEMS.filter(g => g.category === state.activeGalleryCategory)
    ).map(g => getLocalizedGallery(g, state.lang));

    galleryGrid.innerHTML = filtered.map((item, idx) => {
      const colSpan = idx === 0 || idx === 3
        ? 'md:col-span-7 aspect-[16/11]'
        : idx === 1 || idx === 2
        ? 'md:col-span-5 aspect-[4/3]'
        : 'md:col-span-4 aspect-[4/3]';

      return `
        <figure class="gallery-item ${colSpan} group" data-gallery-idx="${idx}">
          <img src="${item.image}" alt="${escapeHtml(item.title)}" loading="lazy">
          <figcaption class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0E1822]/90 via-[#0E1822]/40 to-transparent p-5 sm:p-6 pt-14">
            <span class="font-serif italic text-base text-[#C59B5F] block mb-0.5">${escapeHtml(item.zoneLabel)}</span>
            <h3 class="font-serif text-xl sm:text-2xl text-[#F5F0E6] leading-snug">${escapeHtml(item.title)}</h3>
            <p class="text-xs text-[#CFC5B7] mt-1 line-clamp-2">${escapeHtml(item.subtitle)}</p>
          </figcaption>
        </figure>
      `;
    }).join('');

    galleryGrid.querySelectorAll('[data-gallery-idx]').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.getAttribute('data-gallery-idx'), 10) || 0;
        openLightbox(filtered, idx);
      });
    });
  }

  function renderLightboxSlide() {
    const item = state.lightboxItems[state.lightboxIndex];
    if (!item || !lightboxModal) return;
    document.getElementById('lightbox-image').src = item.image;
    document.getElementById('lightbox-image').alt = item.title || '';
    document.getElementById('lightbox-zone').textContent = item.zoneLabel || 'La SAGRA';
    document.getElementById('lightbox-title').textContent = item.title || '';
    document.getElementById('lightbox-subtitle').textContent = item.subtitle || '';

    const counterEl = document.getElementById('lightbox-counter');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    const total = state.lightboxItems.length;

    if (counterEl) {
      counterEl.textContent = total > 1 ? `${state.lightboxIndex + 1} / ${total}` : '';
    }
    if (prevBtn) prevBtn.classList.toggle('hidden', total <= 1);
    if (nextBtn) nextBtn.classList.toggle('hidden', total <= 1);
  }

  function stepLightbox(delta) {
    const total = state.lightboxItems.length;
    if (total <= 1) return;
    state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
    renderLightboxSlide();
  }

  function openLightbox(itemsOrItem, index = 0) {
    if (!lightboxModal) return;
    const list = Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem];
    if (list.length === 0) return;
    state.lightboxItems = list;
    state.lightboxIndex = Math.max(0, Math.min(index, list.length - 1));
    renderLightboxSlide();
    lightboxModal.classList.remove('hidden');
    lightboxModal.classList.add('flex');
    syncBodyScrollLock();
  }

  function renderReviews() {
    if (!reviewsGrid) return;
    const items = REVIEWS_DATA.map(r => getLocalizedReview(r, state.lang));
    reviewsGrid.innerHTML = items.map(rev => `
      <article class="bg-[#FAF7F2] rounded-[28px] p-8 sm:p-10 shadow-sm flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between gap-3 pb-5 mb-5 border-b border-[#181412]/10">
            <div>
              <h3 class="font-serif text-2xl font-semibold text-[#181412]">${escapeHtml(rev.author)}</h3>
              <p class="text-xs text-[#564C42] mt-0.5">${escapeHtml(rev.date)}</p>
            </div>
            <span class="px-3.5 py-1 rounded-full bg-[#3A1212] text-[#F5F0E6] text-xs tabular-nums">
              5.0 ★
            </span>
          </div>

          <p class="text-base text-[#181412] leading-relaxed mb-6">
            «${escapeHtml(rev.text)}»
          </p>
        </div>

        <div class="pt-4 border-t border-[#181412]/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-serif italic text-base text-[#3A1212]">${escapeHtml(rev.tag)}</span>
          <span class="text-[#564C42]">${escapeHtml(rev.staffMention)}</span>
        </div>
      </article>
    `).join('');
  }

  // =========================================================================
  // 7. Умная форма бронирования (время, доставка/ДР, телефон) + WhatsApp/Telegram
  // =========================================================================
  function parseTimeMinutes(hhmm) {
    const parts = (hhmm || '').split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  }

  function syncAvailableTimes(formEl, allowAutoTomorrow = false) {
    if (!formEl) return;
    const dateInput = formEl.querySelector('input[name="date"]');
    const timeSelect = formEl.querySelector('select[name="time"]');
    const hintEl = formEl.querySelector('[data-time-hint]');
    if (!dateInput || !timeSelect) return;

    const now = getUralskNow();
    const todayStr = now.toISOString().split('T')[0];
    const tomorrowDate = new Date(now.getTime() + 24 * 3600 * 1000);
    const tomorrowStr = tomorrowDate.toISOString().split('T')[0];
    const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

    dateInput.min = todayStr;
    if (!dateInput.value) dateInput.value = todayStr;

    const isToday = dateInput.value === todayStr;
    let enabledCount = 0;
    let firstEnabledVal = null;

    Array.from(timeSelect.options).forEach(opt => {
      const slotMinutes = parseTimeMinutes(opt.value);
      const disabled = isToday && slotMinutes <= nowMinutes + 30;
      opt.disabled = disabled;
      if (!disabled) {
        enabledCount++;
        if (!firstEnabledVal) firstEnabledVal = opt.value;
      }
    });

    if (isToday && enabledCount === 0 && allowAutoTomorrow) {
      dateInput.value = tomorrowStr;
      Array.from(timeSelect.options).forEach(opt => {
        opt.disabled = false;
      });
      if (hintEl) {
        hintEl.textContent = t('booking.timeHintTomorrow', state.lang);
        hintEl.classList.remove('hidden');
      }
      return;
    }

    if (isToday && firstEnabledVal) {
      const currentOpt = timeSelect.options[timeSelect.selectedIndex];
      if (!currentOpt || currentOpt.disabled) {
        timeSelect.value = firstEnabledVal;
      }
    }

    if (hintEl) {
      if (isToday && enabledCount < timeSelect.options.length) {
        hintEl.textContent = enabledCount === 0
          ? t('booking.timeHintTomorrow', state.lang)
          : t('booking.timeHintToday', state.lang);
        hintEl.classList.remove('hidden');
      } else {
        hintEl.classList.add('hidden');
      }
    }
  }

  function syncVisitTypeUI(formEl) {
    if (!formEl) return;
    const visitType = (formEl.querySelector('input[name="visitType"]:checked') || {}).value || 'dinner';
    const deliveryMode = (formEl.querySelector('input[name="deliveryMode"]:checked') || {}).value || 'courier';

    const guestsWrap = formEl.querySelector('[data-field-guests]');
    const guestsSel = formEl.querySelector('select[name="guests"]');
    const zoneWrap = formEl.querySelector('[data-field-zone]');
    const deliveryWrap = formEl.querySelector('[data-field-delivery]');
    const addressWrap = formEl.querySelector('[data-address-wrap]');
    const addressInput = formEl.querySelector('input[name="address"]');
    const birthdayHint = formEl.querySelector('[data-birthday-hint]');

    const isDelivery = visitType === 'delivery';
    const isBirthday = visitType === 'birthday';

    if (guestsWrap) guestsWrap.classList.toggle('hidden', isDelivery);
    if (guestsSel) guestsSel.disabled = isDelivery;
    if (zoneWrap) zoneWrap.classList.toggle('hidden', isDelivery);
    if (deliveryWrap) deliveryWrap.classList.toggle('hidden', !isDelivery);
    if (birthdayHint) birthdayHint.classList.toggle('hidden', !isBirthday);

    if (addressWrap && addressInput) {
      const needAddress = isDelivery && deliveryMode === 'courier';
      addressWrap.classList.toggle('hidden', !needAddress);
      addressInput.required = needAddress;
      if (!needAddress) addressInput.value = addressInput.value;
    }
  }

  function syncFormSelectLabels() {
    const zones = ARCHITECTURAL_ZONES.map(z => getLocalizedZone(z, state.lang));
    ['booking-zone', 'modal-booking-zone'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const curVal = sel.value;
      sel.innerHTML = zones.map(z => `
        <option value="${z.id}">${escapeHtml(z.floor)} — ${escapeHtml(z.name)}</option>
      `).join('');
      if (curVal && sel.querySelector(`option[value="${curVal}"]`)) {
        sel.value = curVal;
      }
    });

    ['booking-guests', 'modal-booking-guests'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      Array.from(sel.options).forEach(opt => {
        opt.textContent = t(`booking.guests.${opt.value}`, state.lang);
      });
    });

    ['booking-time', 'modal-booking-time'].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      Array.from(sel.options).forEach(opt => {
        opt.textContent = t(`booking.time.${opt.value}`, state.lang);
      });
    });

    ['inline-booking-form', 'modal-booking-form'].forEach(formId => {
      const form = document.getElementById(formId);
      syncAvailableTimes(form, false);
      syncVisitTypeUI(form);
    });
  }

  function initBookingDates() {
    ['inline-booking-form', 'modal-booking-form'].forEach(formId => {
      const form = document.getElementById(formId);
      if (!form) return;
      const dateInput = form.querySelector('input[name="date"]');
      if (dateInput) {
        dateInput.value = getUralskNow().toISOString().split('T')[0];
      }
      syncAvailableTimes(form, true);
      syncVisitTypeUI(form);
    });
  }

  function openReservationModal(prefill = {}) {
    if (!reservationModal) return;
    if (prefill.zone) {
      const zoneSel = document.getElementById('modal-booking-zone');
      if (zoneSel && zoneSel.querySelector(`option[value="${prefill.zone}"]`)) zoneSel.value = prefill.zone;
      const inlineZoneSel = document.getElementById('booking-zone');
      if (inlineZoneSel && inlineZoneSel.querySelector(`option[value="${prefill.zone}"]`)) inlineZoneSel.value = prefill.zone;
    }
    if (prefill.time) {
      ['modal-booking-time', 'booking-time'].forEach(id => {
        const timeSel = document.getElementById(id);
        if (timeSel) {
          const opt = timeSel.querySelector(`option[value="${prefill.time}"]`);
          if (opt && !opt.disabled) timeSel.value = prefill.time;
        }
      });
    }
    const modalForm = document.getElementById('modal-booking-form');
    syncAvailableTimes(modalForm, false);
    syncVisitTypeUI(modalForm);

    reservationModal.classList.remove('hidden');
    reservationModal.classList.add('flex');
    syncBodyScrollLock();
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    modalEl.classList.remove('flex');
    syncBodyScrollLock();
  }

  function formatKzPhone(rawValue) {
    let digits = rawValue.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('8')) {
      digits = '7' + digits.slice(1);
    } else if (!digits.startsWith('7')) {
      digits = '7' + digits;
    }
    digits = digits.slice(0, 11);

    const rest = digits.slice(1);
    let formatted = '+7';
    if (rest.length > 0) formatted += ' (' + rest.slice(0, 3);
    if (rest.length >= 3) formatted += ') ';
    if (rest.length > 3) formatted += rest.slice(3, 6);
    if (rest.length > 6) formatted += '-' + rest.slice(6, 8);
    if (rest.length > 8) formatted += '-' + rest.slice(8, 10);
    return formatted;
  }

  function isValidKzPhone(rawValue) {
    const digits = (rawValue || '').replace(/\D/g, '');
    return digits.length === 11 && digits.startsWith('7');
  }

  function getVisitTypeLabel(visitType) {
    if (visitType === 'birthday') return t('booking.visitBirthday', state.lang);
    if (visitType === 'delivery') return t('booking.visitDelivery', state.lang);
    return t('booking.visitDinner', state.lang);
  }

  function getDeliveryModeLabel(mode) {
    return mode === 'pickup'
      ? t('booking.deliveryPickup', state.lang)
      : t('booking.deliveryCourier', state.lang);
  }

  function getZoneLabelById(zoneId) {
    const raw = ARCHITECTURAL_ZONES.find(z => z.id === zoneId) || ARCHITECTURAL_ZONES[0];
    const loc = getLocalizedZone(raw, state.lang);
    return `${loc.floor} — ${loc.name}`;
  }

  function handleBookingSubmit(formEl) {
    const phoneInput = formEl.querySelector('input[type="tel"]');
    const phoneError = formEl.querySelector('[data-phone-error]');

    if (!formEl.reportValidity()) {
      return;
    }

    if (phoneInput && !isValidKzPhone(phoneInput.value)) {
      phoneInput.classList.add('input-error');
      if (phoneError) phoneError.classList.remove('hidden');
      phoneInput.focus();
      return;
    }

    const formData = new FormData(formEl);
    const visitType = (formData.get('visitType') || 'dinner').toString();
    const visitTypeLabel = getVisitTypeLabel(visitType);
    const deliveryMode = (formData.get('deliveryMode') || 'courier').toString();
    const deliveryModeLabel = getDeliveryModeLabel(deliveryMode);
    const address = (formData.get('address') || '').toString().trim();
    const name = (formData.get('name') || '').toString().trim();
    const phone = (formData.get('phone') || '').toString().trim();
    const date = (formData.get('date') || '').toString();
    const time = (formData.get('time') || '19:30').toString();
    const guestsKey = (formData.get('guests') || '2').toString();
    const guestsLabel = t(`booking.guests.${guestsKey}`, state.lang);
    const zoneId = (formData.get('zone') || 'vaults').toString();
    const zoneLabel = getZoneLabelById(zoneId);
    const notes = (formData.get('notes') || '').toString().trim();

    const code = 'LS-' + Math.floor(1000 + Math.random() * 9000);
    const selectedEntries = getSelectedDishesList();
    const totalSum = getTotalDishSum();

    const dishesText = selectedEntries.length > 0
      ? selectedEntries.map(({ dish, qty }) => `• ${dish.title} × ${qty} (${formatPrice(dish.price * qty)})`).join('\n') +
        `\n${t('wa.preorderTotal', state.lang)} ${formatPrice(totalSum)}`
      : '';

    const isDelivery = visitType === 'delivery';

    const waLines = [
      t('wa.greeting', state.lang),
      `${t('wa.requestPrefix', state.lang)} ${code} (${visitTypeLabel})`,
      `${t('wa.name', state.lang)} ${name}`,
      `${t('wa.phone', state.lang)} ${phone}`,
      `${t('wa.dateTime', state.lang)} ${date} · ${time}`,
      !isDelivery ? `${t('wa.guests', state.lang)} ${guestsLabel}` : '',
      !isDelivery ? `${t('wa.zone', state.lang)} ${zoneLabel}` : '',
      isDelivery ? `${t('wa.deliveryMode', state.lang)} ${deliveryModeLabel}` : '',
      isDelivery && deliveryMode === 'courier' && address ? `${t('wa.address', state.lang)} ${address}` : '',
      selectedEntries.length > 0 ? `\n${t('wa.preorderHeader', state.lang)}\n${dishesText}` : '',
      notes ? `\n${t('wa.notes', state.lang)} ${notes}` : ''
    ].filter(Boolean).join('\n');

    const waUrl = `https://wa.me/77784551342?text=${encodeURIComponent(waLines)}`;

    const confirmCodeEl = document.getElementById('confirm-code');
    const confirmDetailsEl = document.getElementById('confirm-details');
    const confirmWaLink = document.getElementById('confirm-whatsapp-link');
    const confirmClearBtn = document.getElementById('confirm-clear-preorder');

    if (confirmCodeEl) confirmCodeEl.textContent = code;
    if (confirmWaLink) confirmWaLink.href = waUrl;
    if (confirmClearBtn) confirmClearBtn.classList.toggle('hidden', selectedEntries.length === 0);

    if (confirmDetailsEl) {
      confirmDetailsEl.innerHTML = `
        <div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.formatLabel', state.lang)}</span><strong class="text-right break-words">${escapeHtml(visitTypeLabel)}</strong></div>
        <div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.guestLabel', state.lang)}</span><strong class="text-right break-words">${escapeHtml(name)} (${escapeHtml(phone)})</strong></div>
        <div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.dateTimeLabel', state.lang)}</span><strong class="tabular-nums text-right">${escapeHtml(date)} · ${escapeHtml(time)}</strong></div>
        ${!isDelivery ? `<div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.guestsLabel', state.lang)}</span><strong class="text-right">${escapeHtml(guestsLabel)}</strong></div>` : ''}
        ${!isDelivery ? `<div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.zoneLabel', state.lang)}</span><strong class="text-right break-words">${escapeHtml(zoneLabel)}</strong></div>` : ''}
        ${isDelivery ? `<div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.deliveryLabel', state.lang)}</span><strong class="text-right break-words">${escapeHtml(deliveryModeLabel)}</strong></div>` : ''}
        ${isDelivery && deliveryMode === 'courier' && address ? `<div class="flex justify-between gap-3 py-1.5 border-b border-[#181412]/10"><span class="text-[#564C42] shrink-0">${t('confirmModal.addressLabel', state.lang)}</span><strong class="text-right break-words">${escapeHtml(address)}</strong></div>` : ''}
        ${selectedEntries.length > 0 ? `<div class="pt-2"><span class="text-[#3A1212] font-semibold block mb-1">${t('confirmModal.preorderLabel', state.lang)} (${formatPrice(totalSum)}):</span><p class="text-xs text-[#564C42]">${selectedEntries.map(({ dish, qty }) => `${escapeHtml(dish.title)} × ${qty}`).join(', ')}</p></div>` : ''}
        ${notes ? `<div class="pt-2"><span class="text-[#564C42] block mb-0.5 text-xs">${t('confirmModal.notesLabel', state.lang)}</span><p class="text-xs text-[#181412] break-words">${escapeHtml(notes)}</p></div>` : ''}
      `;
    }

    // Неблокирующая отправка на сервер (если настроен Telegram-бот)
    fetch('/api/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        lang: state.lang,
        visitType,
        visitTypeLabel,
        name,
        phone,
        date,
        time,
        guests: isDelivery ? '' : guestsLabel,
        zone: isDelivery ? '' : zoneLabel,
        deliveryMode: isDelivery ? deliveryModeLabel : '',
        address: isDelivery && deliveryMode === 'courier' ? address : '',
        preorderText: dishesText,
        notes
      })
    }).catch(() => {
      // Работаем автономно через WhatsApp, даже если открыт статический файл без сервера
    });

    closeModal(reservationModal);
    if (confirmationModal) {
      confirmationModal.classList.remove('hidden');
      confirmationModal.classList.add('flex');
      syncBodyScrollLock();
    }
  }

  // =========================================================================
  // 8. Переключение языка RU / KK / EN
  // =========================================================================
  function applyLanguage(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) lang = 'ru';
    state.lang = lang;
    saveLang(lang);

    const pack = I18N[lang] || I18N.ru;
    document.documentElement.lang = pack.meta.htmlLang;
    document.title = pack.meta.title;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', pack.meta.description);

    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
    });

    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key, lang);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key, lang));
    });

    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', t(key, lang));
    });

    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key, lang));
    });

    updateLiveStatus();
    renderHorizontalZonesWalk();
    renderCategories();
    renderMenuTags();
    renderMenu();
    renderGallery();
    renderReviews();
    updateWishlistUI();
    syncFormSelectLabels();

    if (state.currentDishId && dishModal && !dishModal.classList.contains('hidden')) {
      openDishModal(state.currentDishId);
    }
  }

  // =========================================================================
  // 9. Единый цикл скролл-драйверов + Умная шапка
  // =========================================================================
  function initChoreographyLoop() {
    const header = document.getElementById('main-header');
    let lastScrollY = window.scrollY;
    let ticking = false;

    function onFrame() {
      const currentY = window.scrollY;

      updatePortalOnScroll();
      updateHorizontalWalkOnScroll();

      if (header) {
        header.classList.toggle('header-scrolled', currentY > 40);

        if (currentY > lastScrollY + 5 && currentY > 100) {
          header.classList.add('header-hidden');
        } else if (currentY < lastScrollY - 5 || currentY <= 80) {
          header.classList.remove('header-hidden');
        }
      }

      if (scrollTopBtn) {
        scrollTopBtn.classList.toggle('visible', currentY > 450);
      }

      if (window.innerWidth >= 768) {
        document.querySelectorAll('[data-parallax-speed]').forEach(el => {
          const speed = parseFloat(el.getAttribute('data-parallax-speed') || '0');
          const r = el.getBoundingClientRect();
          const centerOffset = (r.top + r.height / 2) - window.innerHeight / 2;
          el.style.transform = `translate3d(0, ${(centerOffset * speed).toFixed(1)}px, 0)`;
        });
      } else {
        document.querySelectorAll('[data-parallax-speed]').forEach(el => {
          el.style.transform = '';
        });
      }

      lastScrollY = Math.max(0, currentY);
      ticking = false;
    }

    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(onFrame);
        ticking = true;
      }
    }, { passive: true });

    window.addEventListener('resize', () => {
      updatePortalOnScroll();
      updateHorizontalWalkOnScroll();
    });

    onFrame();

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          entry.target.classList.add('in-view');
        }
      });
    }, { threshold: 0.12 });

    document.querySelectorAll('.reveal, .curtain-reveal-box, .curtain-mask').forEach(el => {
      revealObserver.observe(el);
    });

    const navLinks = Array.from(document.querySelectorAll('#main-header .nav-link'));
    const sectionIds = ['zones', 'rituals', 'menu', 'gallery', 'reviews', 'contacts'];
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          navLinks.forEach(link => {
            link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
          });
        }
      });
    }, { rootMargin: '-40% 0px -45% 0px', threshold: 0 });

    sectionIds.forEach(id => {
      const sec = document.getElementById(id);
      if (sec) sectionObserver.observe(sec);
    });

    if (mobileZonesSelect && zonesHorizontalRail) {
      const zoneObserver = new IntersectionObserver((entries) => {
        if (window.innerWidth >= 1024) return;
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const idx = entry.target.getAttribute('data-zone-panel');
            if (idx !== null) mobileZonesSelect.value = idx;
          }
        });
      }, { rootMargin: '-35% 0px -45% 0px', threshold: 0 });

      const observeZonePanels = () => {
        zoneObserver.disconnect();
        zonesHorizontalRail.querySelectorAll('[data-zone-panel]').forEach(p => zoneObserver.observe(p));
      };
      observeZonePanels();

      const railMutationObserver = new MutationObserver(observeZonePanels);
      railMutationObserver.observe(zonesHorizontalRail, { childList: true });
    }
  }

  // =========================================================================
  // 10. Привязка событий
  // =========================================================================
  function bindEvents() {
    document.querySelectorAll('[data-lang]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyLanguage(btn.getAttribute('data-lang'));
      });
    });

    if (scrollTopBtn) {
      scrollTopBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    if (trayClearBtn) {
      trayClearBtn.addEventListener('click', clearPreorder);
    }

    document.querySelectorAll('[data-clear-preorder]').forEach(btn => {
      btn.addEventListener('click', clearPreorder);
    });

    const confirmClearBtn = document.getElementById('confirm-clear-preorder');
    if (confirmClearBtn) {
      confirmClearBtn.addEventListener('click', () => {
        clearPreorder();
        confirmClearBtn.classList.add('hidden');
      });
    }

    if (mobileZonesSelect && zonesHorizontalRail) {
      mobileZonesSelect.addEventListener('change', (e) => {
        const idx = parseInt(e.target.value, 10);
        const panel = zonesHorizontalRail.querySelector(`[data-zone-panel="${idx}"]`);
        if (panel) {
          const top = panel.getBoundingClientRect().top + window.scrollY - 84;
          window.scrollTo({ top, behavior: 'smooth' });
        }
      });
    }

    const mapTab2gis = document.getElementById('map-tab-2gis');
    const mapTabYandex = document.getElementById('map-tab-yandex');
    const mapIframe2gis = document.getElementById('map-iframe-2gis');
    const mapIframeYandex = document.getElementById('map-iframe-yandex');

    if (mapTab2gis && mapTabYandex && mapIframe2gis && mapIframeYandex) {
      mapTab2gis.addEventListener('click', () => {
        mapIframe2gis.classList.remove('hidden');
        mapIframeYandex.classList.add('hidden');
        mapTab2gis.className = 'px-3.5 py-1 rounded-full text-xs font-medium bg-[#C59B5F] text-[#14100E] transition-all whitespace-nowrap';
        mapTabYandex.className = 'px-3.5 py-1 rounded-full text-xs font-medium text-[#CFC5B7] hover:text-white transition-all whitespace-nowrap';
      });
      mapTabYandex.addEventListener('click', () => {
        mapIframeYandex.classList.remove('hidden');
        mapIframe2gis.classList.add('hidden');
        mapTabYandex.className = 'px-3.5 py-1 rounded-full text-xs font-medium bg-[#C59B5F] text-[#14100E] transition-all whitespace-nowrap';
        mapTab2gis.className = 'px-3.5 py-1 rounded-full text-xs font-medium text-[#CFC5B7] hover:text-white transition-all whitespace-nowrap';
      });
    }

    if (viewGridBtn && viewListBtn) {
      viewGridBtn.addEventListener('click', () => {
        state.menuView = 'grid';
        viewGridBtn.className = 'px-3 sm:px-5 py-2 rounded-full text-xs font-medium bg-[#3A1212] text-[#F5F0E6] transition-all whitespace-nowrap text-center';
        viewListBtn.className = 'px-3 sm:px-5 py-2 rounded-full text-xs font-medium text-[#564C42] hover:text-[#181412] transition-all whitespace-nowrap text-center';
        renderMenu();
      });
      viewListBtn.addEventListener('click', () => {
        state.menuView = 'list';
        viewListBtn.className = 'px-3 sm:px-5 py-2 rounded-full text-xs font-medium bg-[#3A1212] text-[#F5F0E6] transition-all whitespace-nowrap text-center';
        viewGridBtn.className = 'px-3 sm:px-5 py-2 rounded-full text-xs font-medium text-[#564C42] hover:text-[#181412] transition-all whitespace-nowrap text-center';
        renderMenu();
      });
    }

    if (mobileMenuCategorySelect) {
      mobileMenuCategorySelect.addEventListener('change', (e) => {
        state.activeCategory = e.target.value;
        renderCategories();
        renderMenu();
      });
    }

    if (menuSearchInput) {
      menuSearchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderMenu();
      });
    }

    if (resetMenuFilterBtn) {
      resetMenuFilterBtn.addEventListener('click', () => {
        state.activeCategory = 'all';
        state.activeTag = 'all';
        state.searchQuery = '';
        if (menuSearchInput) menuSearchInput.value = '';
        renderCategories();
        renderMenuTags();
        renderMenu();
      });
    }

    if (galleryFilters) {
      galleryFilters.querySelectorAll('[data-gallery-cat]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeGalleryCategory = btn.getAttribute('data-gallery-cat');
          galleryFilters.querySelectorAll('[data-gallery-cat]').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          if (mobileGalleryFilterSelect) mobileGalleryFilterSelect.value = state.activeGalleryCategory;
          renderGallery();
        });
      });
    }

    if (mobileGalleryFilterSelect) {
      mobileGalleryFilterSelect.addEventListener('change', (e) => {
        state.activeGalleryCategory = e.target.value;
        if (galleryFilters) {
          galleryFilters.querySelectorAll('[data-gallery-cat]').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-gallery-cat') === state.activeGalleryCategory);
          });
        }
        renderGallery();
      });
    }

    document.querySelectorAll('[data-open-booking]').forEach(btn => {
      btn.addEventListener('click', () => openReservationModal());
    });

    if (headerWishlistBtn) {
      headerWishlistBtn.addEventListener('click', () => openReservationModal());
    }

    document.querySelectorAll('[data-quick-zone]').forEach(btn => {
      btn.addEventListener('click', () => {
        openReservationModal({ zone: btn.getAttribute('data-quick-zone') });
      });
    });

    document.querySelectorAll('[data-quick-time]').forEach(btn => {
      btn.addEventListener('click', () => {
        openReservationModal({ time: btn.getAttribute('data-quick-time') });
      });
    });

    const closeDishBtn = document.getElementById('close-dish-modal');
    if (closeDishBtn) closeDishBtn.addEventListener('click', () => closeModal(dishModal));

    const closeResBtn = document.getElementById('close-reservation-modal');
    if (closeResBtn) closeResBtn.addEventListener('click', () => closeModal(reservationModal));

    const closeConfBtn = document.getElementById('close-confirmation-modal');
    if (closeConfBtn) closeConfBtn.addEventListener('click', () => closeModal(confirmationModal));

    const closeLbBtn = document.getElementById('close-lightbox');
    if (closeLbBtn) closeLbBtn.addEventListener('click', () => closeModal(lightboxModal));

    const prevLbBtn = document.getElementById('lightbox-prev');
    if (prevLbBtn) prevLbBtn.addEventListener('click', () => stepLightbox(-1));

    const nextLbBtn = document.getElementById('lightbox-next');
    if (nextLbBtn) nextLbBtn.addEventListener('click', () => stepLightbox(1));

    // Свайпы пальцем в лайтбоксе на мобильных устройствах
    const lightboxStage = document.getElementById('lightbox-stage');
    if (lightboxStage) {
      let touchStartX = 0;
      let touchStartY = 0;
      lightboxStage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      lightboxStage.addEventListener('touchend', (e) => {
        if (e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
          stepLightbox(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    [dishModal, reservationModal, confirmationModal, lightboxModal].forEach(modal => {
      if (!modal) return;
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        [dishModal, reservationModal, confirmationModal, lightboxModal].forEach(closeModal);
        if (mobileDrawer && !mobileDrawer.classList.contains('hidden')) {
          mobileDrawer.classList.add('hidden');
          syncBodyScrollLock();
        }
      } else if (lightboxModal && !lightboxModal.classList.contains('hidden')) {
        if (e.key === 'ArrowLeft') stepLightbox(-1);
        if (e.key === 'ArrowRight') stepLightbox(1);
      }
    });

    document.querySelectorAll('input[type="tel"]').forEach(input => {
      input.addEventListener('input', (e) => {
        const val = e.target.value;
        e.target.classList.remove('input-error');
        const form = e.target.closest('form');
        const errEl = form && form.querySelector('[data-phone-error]');
        if (errEl) errEl.classList.add('hidden');
        if (!val) return;
        e.target.value = formatKzPhone(val);
      });
    });

    ['inline-booking-form', 'modal-booking-form'].forEach(formId => {
      const form = document.getElementById(formId);
      if (!form) return;

      const dateInput = form.querySelector('input[name="date"]');
      if (dateInput) {
        dateInput.addEventListener('change', () => syncAvailableTimes(form, false));
      }

      form.querySelectorAll('input[name="visitType"], input[name="deliveryMode"]').forEach(radio => {
        radio.addEventListener('change', () => syncVisitTypeUI(form));
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleBookingSubmit(form);
      });
    });

    const mobileToggle = document.getElementById('mobile-menu-toggle');
    const mobileClose = document.getElementById('mobile-menu-close');
    const mobileBackdrop = document.getElementById('mobile-menu-backdrop');

    if (mobileToggle && mobileDrawer) {
      mobileToggle.addEventListener('click', () => {
        mobileDrawer.classList.remove('hidden');
        syncBodyScrollLock();
      });
    }
    [mobileClose, mobileBackdrop].forEach(el => {
      if (el && mobileDrawer) {
        el.addEventListener('click', () => {
          mobileDrawer.classList.add('hidden');
          syncBodyScrollLock();
        });
      }
    });
    document.querySelectorAll('.mobile-nav-link').forEach(link => {
      link.addEventListener('click', () => {
        if (mobileDrawer) {
          mobileDrawer.classList.add('hidden');
          syncBodyScrollLock();
        }
      });
    });
  }

  // Запуск
  initBookingDates();
  applyLanguage(state.lang);
  bindEvents();
  initChoreographyLoop();
});
