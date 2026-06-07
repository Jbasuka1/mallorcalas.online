/* ============================================
   Mallorcalas — Main Application Logic
   js/main.js
   ============================================ */

import { filterBeaches, sortBeaches, sanitizeHTML, formatRelativeTime, generateStarsHTML } from './utils.js';
import { getFavoriteIds, toggleFavoriteId, isFavorite, getVisitedIds, toggleVisitedId, isVisited, savePrefs, getPrefs, saveReview, getReviews, syncUserDataFromCloud, getAllBeachStats, saveSupportMessage } from './storage.js';
import { logoutUser, getCurrentUser, isAuthenticated, initGoogleAuth, onAuthChange, loginWithEmail, registerWithEmail } from './auth.js';
import { fetchWeatherForBeach } from './weather.js';
import { getUserPosition, sortByRealDistance, formatDistance, haversineKm } from './geolocation.js';
import { loadTranslations, initLang, setLang, getLang, t, applyLangToDOM } from './i18n.js';
/* ─??─??─?? App State ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
let playas = [];
let fishingSpots = [];
let currentBeachId = null;
let homeCarouselTimer = null;
let activeFilters = { zones: [], types: [], entornos: [], sustratos: [], dinamicas: [], difficulties: [], services: [], visited: [] };
let currentSort = 'rating';
let userPosition = null;
let currentCustomAudio = null;

/* ─??─??─?? Toast System ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
/**
 * Show a toast notification to the user
 * @param {string} msg
 * @param {'success'|'error'|'info'|'warning'} type
 * @param {number} duration
 */
export function showToast(msg, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'polite');

  const icons = { success: 'check_circle', error: 'error', info: 'info', warning: 'warning' };
  toast.innerHTML = `
    <span class="material-symbols-outlined toast-icon">${icons[type] || 'info'}</span>
    <span>${sanitizeHTML(msg)}</span>
    <button class="toast-close" aria-label="Cerrar notificación">
      <span class="material-symbols-outlined text-sm">close</span>
    </button>
  `;

  toast.querySelector('.toast-close').addEventListener('click', () => removeToast(toast));
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => removeToast(toast), duration);
}

function removeToast(toast) {
  toast.classList.remove('is-visible');
  toast.addEventListener('transitionend', () => toast.remove(), { once: true });
}

/* ─??─??─?? Router ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
const SECTION_PAGES = new Set(['home', 'featured', 'nearby', 'map', 'explore', 'favorites', 'support', 'team']);

const MOBILE_NAV_FALLBACK = { featured: 'home', nearby: 'home' };

function scrollToSection(sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const navOffset = 80;
  const y = section.getBoundingClientRect().top + window.scrollY - navOffset;
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
}

function navigate(page, beachId = null, options = {}) {
  const { pushHistory = true, smooth = true } = options;

  if (SECTION_PAGES.has(page)) {
    const beachView = document.getElementById('view-beach');
    if (beachView) {
      beachView.classList.remove('active');
      stopBeachVideo();
    }
    document.body.classList.remove('beach-open');
    updateNavHighlight(page);

    if (smooth) scrollToSection(page);
    else {
      const section = document.getElementById(page);
      if (section) section.scrollIntoView({ block: 'start' });
    }

    if (pushHistory) history.pushState({ page }, '', `#${page}`);
    return;
  }

  if (page !== 'beach' || !beachId) return;

  currentBeachId = beachId;
  renderBeachDetail(beachId);

  const beachView = document.getElementById('view-beach');
  if (beachView) beachView.classList.add('active');
  document.body.classList.add('beach-open');
  const beachPanel = document.querySelector('#view-beach .beach-modal-panel');
  if (beachPanel) beachPanel.scrollTo({ top: 0, behavior: 'auto' });

  updateNavHighlight(page);
  if (pushHistory) history.pushState({ page, beachId }, '', `#${page}/${beachId}`);
}

function stopBeachVideo() {
  const videoIframe = document.getElementById('beach-detail-video-iframe');
  const localVideo = document.getElementById('beach-detail-local-video');
  if (videoIframe) videoIframe.src = '';
  if (localVideo) {
    localVideo.pause();
    localVideo.src = '';
  }
  if (currentCustomAudio) {
    currentCustomAudio.pause();
    currentCustomAudio = null;
  }
}

function closeBeachModal(options = {}) {
  const { pushHistory = true } = options;
  const beachView = document.getElementById('view-beach');
  if (beachView) beachView.classList.remove('active');
  document.body.classList.remove('beach-open');
  currentBeachId = null;
  updateNavHighlight('explore');
  if (pushHistory) history.pushState({ page: 'explore' }, '', '#explore');
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  stopBeachVideo();
}

function updateNavHighlight(page) {
  const mobilePage = MOBILE_NAV_FALLBACK[page] || page;

  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.navPage === page);
  });
  document.querySelectorAll('.mob-nav-btn').forEach(btn => {
    const isActive = btn.dataset.navPage === mobilePage;
    btn.classList.toggle('active', isActive);
    const icon = btn.querySelector('.material-symbols-outlined');
    if (icon) {
      icon.style.fontVariationSettings = isActive
        ? "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24"
        : "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24";
    }
  });
  syncDesktopNavIndicator();
}

function syncDesktopNavIndicator() {
  const desktopNav = document.getElementById('desktop-nav');
  const indicator = document.getElementById('desktop-nav-indicator');
  if (!desktopNav || !indicator) return;

  const activeLink = desktopNav.querySelector('.nav-link.active');
  if (!activeLink) { indicator.style.opacity = '0'; return; }

  requestAnimationFrame(() => {
    const navRect = desktopNav.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    indicator.style.width = `${linkRect.width}px`;
    indicator.style.transform = `translateX(${linkRect.left - navRect.left}px)`;
    indicator.style.opacity = '1';
  });
}

function initDesktopNavIndicator() {
  syncDesktopNavIndicator();
  window.addEventListener('resize', syncDesktopNavIndicator);
  window.addEventListener('langChanged', syncDesktopNavIndicator);
}

/* ─??─??─?? Section reveal + scroll spy ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initSectionReveal() {
  const revealEls = document.querySelectorAll('.section-reveal');
  if (!revealEls.length) return;
  const observer = new IntersectionObserver(
    (entries) => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-visible'); observer.unobserve(e.target); } }),
    { threshold: 0, rootMargin: '0px 0px -10% 0px' }
  );
  revealEls.forEach(el => observer.observe(el));
}

function initSectionScrollSpy() {
  const sectionEls = [...SECTION_PAGES].map(id => document.getElementById(id)).filter(Boolean);
  if (!sectionEls.length) return;

  const ratioMap = new Map(sectionEls.map(s => [s.id, 0]));

  function syncActiveSection() {
    if (document.body.classList.contains('beach-open')) return;
    let bestId = 'home', bestRatio = 0;
    ratioMap.forEach((r, id) => { if (r > bestRatio) { bestRatio = r; bestId = id; } });
    if (bestRatio === 0) {
      const anchor = window.innerHeight * 0.4;
      let minDist = Infinity;
      sectionEls.forEach(s => {
        const dist = Math.abs(s.getBoundingClientRect().top - anchor);
        if (dist < minDist) { minDist = dist; bestId = s.id; }
      });
    }
    updateNavHighlight(bestId);
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(e => ratioMap.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0));
      syncActiveSection();
    },
    { threshold: [0, 0.15, 0.3, 0.45, 0.6, 0.75] }
  );
  sectionEls.forEach(s => observer.observe(s));
  window.addEventListener('scroll', syncActiveSection, { passive: true });
  window.addEventListener('resize', syncActiveSection);
  syncActiveSection();
}

/* ─??─??─?? Hash-based routing ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function resolveInitialRoute() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  const [page, beachId] = hash.split('/');
  if (page === 'beach' && beachId) {
    navigate('beach', beachId, { pushHistory: false, smooth: false });
  } else if (SECTION_PAGES.has(page)) {
    navigate(page, null, { pushHistory: false, smooth: false });
  }
}

/* ??? Data loading ??? */
async function loadFishingData() {
  try {
    const res = await fetch('https://www.pescamallorca.online/assets/data/zonas_es.json', { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data['@graph'])) return [];

    return data['@graph']
      .filter(item => item['@type'] === 'Place' && item.geo)
      .map(item => {
        const props = {};
        if (Array.isArray(item.additionalProperty)) {
          item.additionalProperty.forEach(p => {
            if (p.name && p.value) {
              const key = p.name.toLowerCase().replace(/\s+/g, '');
              props[key] = p.value;
            }
          });
        }
        return {
          id: item['@id'],
          name: item.name,
          lat: item.geo.latitude,
          lng: item.geo.longitude,
          description: item.description || '',
          access: props.acceso || '',
          seabed: props.fondomarino || '',
          species: props.especiesfrecuentes || '',
          techniques: props.tecnicasrecomendadas || '',
          timeOfDay: props.momentodeldia || ''
        };
      });
  } catch (e) {
    console.warn('[Data] Failed to load fishing/fauna data:', e.message);
    return [];
  }
}

async function loadPlayas() {
  try {
    const res = await fetch('./data/playas.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const uid = getCurrentUser()?.sub;

    // Parse strict Schema.org @graph format back into flat app format
    let raw = [];
    const isMobile = window.innerWidth < 768;
    const deviceFolder = isMobile ? 'movil' : 'pc';

    if (Array.isArray(data)) {
      raw = data;
    } else if (data['@graph']) {
      raw = data['@graph'].map(item => {
        const beach = {
          name: item.name,
          region: item.address?.addressLocality,
          lat: item.geo?.latitude,
          lng: item.geo?.longitude,
          rating: item.aggregateRating?.ratingValue,
          reviews: item.aggregateRating?.reviewCount
        };
        if (item.description) beach.description = item.description;
        if (item.image && Array.isArray(item.image)) {
          beach.images = [];
          item.image.forEach((imgUrl, i) => {
            const parts = imgUrl.replace('https://www.mallorcalas.online/', './').split('/');
            const file = parts.pop();
            const localPath = [...parts, deviceFolder, file].join('/');
            beach.images.push(localPath);
            if (i === 0) {
              beach.img = localPath;
              beach.thumbImg = isMobile ? beach.img : [...parts, deviceFolder, file.replace(/\.(webp|avif|jpg|png)$/, '-thumb.webp')].join('/');
            } else if (i === 1) {
              beach.heroImg = localPath;
            }
          });
        } else if (item.image) {
          const parts = item.image.replace('https://www.mallorcalas.online/', './').split('/');
          const file = parts.pop();
          beach.img = [...parts, deviceFolder, file].join('/');
        }

        if (Array.isArray(item.additionalProperty)) {
          item.additionalProperty.forEach(p => {
            beach[p.name] = p.value;
          });
        }
        return beach;
      });
    }

    // Merge isFavorite state (instantly from local cache)
    playas = raw.map(beach => {
      return {
        ...beach,
        isFavorite: isFavorite(beach.id, uid)
      };
    });

    // Expose globally so index.html map receives data & translations immediately
    window.playasData = playas;
    window.dispatchEvent(new CustomEvent('playasLoaded', { detail: playas }));

    // Live stats fetch moved to authChanged listener to prevent blocking Lighthouse Network Idle
  } catch (e) {
    console.error('[Main] Error loading playas:', e);
    showToast(t('toast.dataError'), 'error');
    playas = [];
  }
}



/* ??? Beach Detail Render ??? */
let beachCarouselImages = [];
let beachCarouselIndex = 0;

function updateBeachCarouselDOM() {
  const imgEl = document.getElementById('beach-detail-img');
  const dotsContainer = document.getElementById('beach-carousel-dots');
  const prevBtn = document.getElementById('beach-carousel-prev');
  const nextBtn = document.getElementById('beach-carousel-next');

  if (!imgEl || beachCarouselImages.length === 0) return;

  imgEl.style.opacity = '0.8';
  setTimeout(() => {
    imgEl.src = beachCarouselImages[beachCarouselIndex];
    imgEl.style.opacity = '1';
  }, 150);

  if (beachCarouselImages.length > 1) {
    prevBtn?.classList.remove('hidden');
    nextBtn?.classList.remove('hidden');
    dotsContainer?.classList.remove('hidden');

    if (dotsContainer) {
      dotsContainer.innerHTML = beachCarouselImages.map((_, i) => `
        <button class="w-2 h-2 rounded-full transition-all duration-300 ${i === beachCarouselIndex ? 'bg-white w-4' : 'bg-white/50 hover:bg-white/80'}"
          aria-label="Ir a la foto ${i + 1}"
          onclick="window.goToBeachCarousel(${i})"></button>
      `).join('');
    }
  } else {
    prevBtn?.classList.add('hidden');
    nextBtn?.classList.add('hidden');
    dotsContainer?.classList.add('hidden');
  }
}

window.goToBeachCarousel = function (index) {
  beachCarouselIndex = index;
  updateBeachCarouselDOM();
};

function initBeachCarousel() {
  const prevBtn = document.getElementById('beach-carousel-prev');
  const nextBtn = document.getElementById('beach-carousel-next');
  if (!prevBtn || !nextBtn) return;

  prevBtn.addEventListener('click', () => {
    if (beachCarouselImages.length <= 1) return;
    beachCarouselIndex = (beachCarouselIndex - 1 + beachCarouselImages.length) % beachCarouselImages.length;
    updateBeachCarouselDOM();
  });

  nextBtn.addEventListener('click', () => {
    if (beachCarouselImages.length <= 1) return;
    beachCarouselIndex = (beachCarouselIndex + 1) % beachCarouselImages.length;
    updateBeachCarouselDOM();
  });
}

async function renderBeachDetail(beachId) {
  const beach = playas.find(b => b.id === beachId);
  if (!beach) return;

  // Track recently viewed
  const { addRecentlyViewed } = await import('./storage.js');
  addRecentlyViewed(beachId);

  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const setHTML = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };

  const isEn = getLang() === 'en';
  set('beach-detail-title', beach.name);
  set('beach-detail-region', `${t('beach.region')} ${beach.region}`);
  set('beach-detail-desc', (isEn ? beach.description_en : beach.description) || beach.description || '');
  set('beach-detail-rating', beach.rating);
  set('beach-detail-reviews', `(${beach.reviews} ${t('beach.reviews')})`);

  // Favorite button state in detail
  const favBtn = document.getElementById('beach-detail-fav-btn');
  if (favBtn) {
    favBtn.dataset.beachId = beach.id;
    updateFavBtnState(favBtn, beach.id);
  }

  // Image Carousel
  beachCarouselImages = [];
  if (beach.images && beach.images.length > 0) {
    beachCarouselImages = [...beach.images];
  } else {
    if (beach.img) beachCarouselImages.push(beach.img);
    if (beach.heroImg && beach.heroImg !== beach.img) beachCarouselImages.push(beach.heroImg);
  }
  if (beachCarouselImages.length === 0) beachCarouselImages.push(`./media/img/playas/cala-mondrago/${window.innerWidth < 768 ? 'movil' : 'pc'}/1.webp`);

  beachCarouselIndex = 0;
  updateBeachCarouselDOM();
  const imgEl = document.getElementById('beach-detail-img');
  if (imgEl) imgEl.alt = beach.name;

  // Feature chips
  const featureMeta = {
    accesible: { label: t('explore.filters.accessible'), icon: 'accessible' },
    parking: { label: t('explore.filters.parking') || 'Parking', icon: 'local_parking' },
    restaurante: { label: t('explore.filters.restaurant'), icon: 'restaurant' },
  };
  const features = Array.isArray(beach.features) ? beach.features : [];
  const serviceChips = features.filter(f => featureMeta[f]).map(f =>
    `<div class="feature-chip"><span class="material-symbols-outlined text-base">${featureMeta[f].icon}</span>${featureMeta[f].label}</div>`
  ).join('');
  // New classification chips
  const entornoChip = beach.entorno ? `<div class="feature-chip feature-chip--entorno"><span class="material-symbols-outlined text-base">location_city</span>${t(`beach.entornos.${beach.entorno}`) || beach.entorno}</div>` : '';
  const sustratoChip = beach.sustrato ? `<div class="feature-chip feature-chip--sustrato"><span class="material-symbols-outlined text-base">landscape</span>${t(`beach.sustratos.${beach.sustrato}`) || beach.sustrato}</div>` : '';
  const dinamicaChip = beach.dinamica ? `<div class="feature-chip feature-chip--dinamica"><span class="material-symbols-outlined text-base">waves</span>${t(`beach.dinamicas.${beach.dinamica}`) || beach.dinamica}</div>` : '';
  setHTML('beach-detail-feature-chips', entornoChip + sustratoChip + dinamicaChip + serviceChips);

  // Access difficulty
  const rawDiff = String(beach.access || '').toLowerCase();
  let label = t('explore.filters.difficulties.media'), bars = 2, barClass = 'bg-amber-500';
  if (rawDiff.includes('facil') || rawDiff.includes('easy')) { label = t('explore.filters.difficulties.facil'); bars = 1; barClass = 'bg-emerald-500'; }
  else if (rawDiff.includes('dificil') || rawDiff.includes('hard')) { label = t('explore.filters.difficulties.dificil'); bars = 3; barClass = 'bg-red-500'; }
  set('beach-detail-access-difficulty', label);
  setHTML('beach-detail-difficulty-bars',
    Array.from({ length: 3 }, (_, i) =>
      `<div class="w-6 h-1.5 rounded-full ${i < bars ? barClass : 'bg-outline-variant'}"></div>`
    ).join('')
  );



  // Directions (Google Maps Link using latitude and longitude)
  const directionsBtn = document.getElementById('beach-detail-directions-btn');
  if (directionsBtn) {
    if (beach.lat && beach.lng) {
      directionsBtn.href = `https://www.google.com/maps/dir/?api=1&destination=${beach.lat},${beach.lng}`;
      directionsBtn.style.display = 'flex';
    } else {
      directionsBtn.style.display = 'none';
    }
  }

  // Map preview iframe (Google Maps Embed)
  const mapIframe = document.getElementById('beach-detail-map-iframe');
  if (mapIframe) {
    if (beach.lat && beach.lng) {
      mapIframe.src = `https://maps.google.com/maps?q=${beach.lat},${beach.lng}&z=15&output=embed`;
      mapIframe.style.display = 'block';
    } else {
      mapIframe.style.display = 'none';
    }
  }



  // Render local reviews
  renderLocalReviews(beachId);

  // Marine fauna details
  renderFaunaSection(beach);

  // Weather from Open-Meteo (async, non-blocking)
  if (beach.lat && beach.lng) {
    renderWeatherLoading();
    fetchWeatherForBeach(beach.lat, beach.lng).then(weatherData => {
      renderWeather(weatherData);
    });
  } else {
    renderWeatherFallback();
  }

  // Text-to-Speech button
  initTTS(beach);

  // Share button
  initShareButton(beach);

  // YouTube Video Player
  const videoSection = document.getElementById('beach-detail-video-section');
  const videoIframe = document.getElementById('beach-detail-video-iframe');
  const localVideo = document.getElementById('beach-detail-local-video');
  if (videoSection && videoIframe && localVideo) {
    const videoMap = {
      'cala-varques': 'uCV5pzlBAP8', // Cala Varques short
      'cala-mondrago': 'Kelnf0mKd1k', // Cala Mondrago short
      'sa-calobra': '49p3TxqdwSM', // Sa Calobra short
      'cala-deia': 'jYph7vwzzpk', // Cala Deia short
      'es-trenc': 'wcy74rzDpx8', // Es Trenc short
      'platja-formentor': 'UoTet-BX9Qg', // Formentor short
      'es-caragol': 'y0BmXZZ1lSA', // Es Caragol short
    };

    if (beach.id === 'illetes') {
      videoIframe.classList.add('hidden');
      videoIframe.src = '';
      localVideo.classList.remove('hidden');
      localVideo.src = `./media/video/illetes/${window.innerWidth < 768 ? 'movil' : 'pc'}/1.mp4`;
      videoSection.classList.remove('hidden');
    } else {
      const ytId = videoMap[beach.id] || 'uCV5pzlBAP8';
      localVideo.classList.add('hidden');
      localVideo.pause();
      if (ytId) {
        videoIframe.src = `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`;
        videoIframe.classList.remove('hidden');
        videoSection.classList.remove('hidden');
      } else {
        videoIframe.src = '';
        videoSection.classList.add('hidden');
      }
    }
  }
}

function renderFaunaSection(beach) {
  const el = document.getElementById('beach-detail-fauna');
  if (!el) return;

  if (!fishingSpots || !fishingSpots.length) {
    el.innerHTML = `<p class="text-on-surface-variant text-sm">${t('beach.noFaunaData')}</p>`;
    return;
  }

  let closestSpot = null;
  let minDistance = Infinity;

  fishingSpots.forEach(spot => {
    if (spot.lat && spot.lng && beach.lat && beach.lng) {
      const dist = haversineKm(beach.lat, beach.lng, spot.lat, spot.lng);
      if (dist < minDistance) {
        minDistance = dist;
        closestSpot = spot;
      }
    }
  });

  if (!closestSpot) {
    el.innerHTML = `<p class="text-on-surface-variant text-sm">${t('beach.noFaunaData')}</p>`;
    return;
  }

  const idStr = closestSpot.id || '';
  const spotSlug = idStr.substring(idStr.lastIndexOf('/') + 1) || 'default';

  const nameTranslated = t(`fishing.${spotSlug}.name`) || closestSpot.name;
  const descTranslated = t(`fishing.${spotSlug}.description`) || closestSpot.description;
  const seabedTranslated = t(`fishing.${spotSlug}.seabed`) || closestSpot.seabed;
  const techniquesTranslated = t(`fishing.${spotSlug}.techniques`) || closestSpot.techniques;
  const speciesStr = t(`fishing.${spotSlug}.species`) || closestSpot.species;

  const speciesList = speciesStr ? speciesStr.split(',').map(s => s.trim()) : [];

  let html = `
    <div class="bg-surface-container-low rounded-2xl p-5 border border-outline-variant/30 shadow-sm hover:shadow-md transition-all duration-300">
      <div class="flex items-start justify-between gap-4 mb-3">
        <div>
          <h4 class="font-bold text-base text-on-surface">${sanitizeHTML(nameTranslated)}</h4>
        </div>
      </div>
      
      <p class="text-sm text-on-surface-variant mb-4 leading-relaxed italic">
        "${sanitizeHTML(descTranslated)}"
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        ${seabedTranslated ? `
        <div class="flex gap-2.5 items-start bg-surface-container/60 px-3.5 py-2.5 rounded-xl border border-outline-variant/10">
          <span class="material-symbols-outlined text-secondary text-lg mt-0.5">tsunami</span>
          <div>
            <span class="text-[10px] font-bold text-outline uppercase tracking-wider block mb-0.5">${t('beach.seabed')}</span>
            <span class="text-xs text-on-surface-variant leading-relaxed">${sanitizeHTML(seabedTranslated)}</span>
          </div>
        </div>` : ''}

        ${techniquesTranslated ? `
        <div class="flex gap-2.5 items-start bg-surface-container/60 px-3.5 py-2.5 rounded-xl border border-outline-variant/10">
          <span class="material-symbols-outlined text-secondary text-lg mt-0.5">phishing</span>
          <div>
            <span class="text-[10px] font-bold text-outline uppercase tracking-wider block mb-0.5">${t('beach.techniques')}</span>
            <span class="text-xs text-on-surface-variant leading-relaxed">${sanitizeHTML(techniquesTranslated)}</span>
          </div>
        </div>` : ''}
      </div>

      ${speciesList.length ? `
      <div>
        <h5 class="text-xs font-bold text-outline uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <span class="material-symbols-outlined text-sm">set_meal</span>
          ${t('beach.commonSpecies')}
        </h5>
        <div class="flex flex-wrap gap-2">
          ${speciesList.map(fish => `
            <a href="https://www.google.com/search?q=${encodeURIComponent(fish + (getLang() === 'en' ? ' fish' : ' pez'))}" 
               target="_blank" 
               rel="noopener noreferrer" 
               title="${getLang() === 'en' ? 'Search ' + sanitizeHTML(fish) + ' on Google' : 'Buscar ' + sanitizeHTML(fish) + ' en Google'}"
               class="flex items-center gap-1.5 bg-primary/5 hover:bg-primary/15 text-primary hover:text-sky-800 border border-primary/10 hover:border-primary/30 px-3.5 py-1.5 rounded-full text-xs font-semibold hover:scale-[1.04] active:scale-[0.96] transition-all duration-200 cursor-pointer shadow-sm hover:shadow">
              <span class="material-symbols-outlined text-[11px] flex-shrink-0">search</span>
              <span>${sanitizeHTML(fish)}</span>
              <span class="material-symbols-outlined text-[10px] flex-shrink-0 opacity-40 hover:opacity-100">open_in_new</span>
            </a>
          `).join('')}
        </div>
      </div>` : ''}
    </div>
  `;

  el.innerHTML = html;
}

function renderWeatherLoading() {
  const el = document.getElementById('beach-detail-weather-section');
  if (!el) return;
  el.innerHTML = `
    <div class="animate-pulse flex gap-6">
      <div class="h-8 w-20 bg-surface-container rounded-lg"></div>
      <div class="h-8 w-20 bg-surface-container rounded-lg"></div>
      <div class="h-8 w-20 bg-surface-container rounded-lg"></div>
    </div>`;
}

function renderWeather(weather) {
  const el = document.getElementById('beach-detail-weather-section');
  if (!el) return;
  if (!weather) {
    renderWeatherFallback();
    return;
  }

  el.innerHTML = `
    <div class="flex flex-wrap gap-4">
      <div class="weather-stat">
        <span class="material-symbols-outlined text-primary">thermostat</span>
        <div><span class="font-bold text-lg">${weather.temperature}°C</span><p class="text-xs text-on-surface-variant">${weather.description}</p></div>
      </div>
      <div class="weather-stat">
        <span class="material-symbols-outlined text-primary">air</span>
        <div><span class="font-bold text-lg">${weather.windspeed} km/h</span><p class="text-xs text-on-surface-variant">${t('beach.wind')}</p></div>
      </div>
      ${weather.waveHeight !== null ? `
      <div class="weather-stat">
        <span class="material-symbols-outlined text-primary">waves</span>
        <div><span class="font-bold text-lg">${weather.waveHeight}m</span><p class="text-xs text-on-surface-variant">${t('beach.waves')}</p></div>
      </div>` : ''}
      ${weather.sunset ? `
      <div class="weather-stat">
        <span class="material-symbols-outlined text-primary">wb_twilight</span>
        <div><span class="font-bold text-lg">${weather.sunset}</span><p class="text-xs text-on-surface-variant">${t('beach.sunset')}</p></div>
      </div>` : ''}
    </div>
    <p class="text-xs text-on-surface-variant mt-2">${t('beach.realtimeData')}</p>`;
}

function renderWeatherFallback() {
  const el = document.getElementById('beach-detail-weather-section');
  if (!el) return;
  el.innerHTML = `
    <div class="flex items-center gap-3 bg-surface-container px-4 py-3.5 rounded-xl text-on-surface-variant border border-outline-variant/20 max-w-md">
      <span class="material-symbols-outlined text-outline text-2xl" aria-hidden="true">cloud_off</span>
      <div>
        <p class="font-bold text-xs uppercase tracking-wider text-outline mb-0.5">${t('beach.weatherUnavailable')}</p>
        <p class="text-xs text-on-surface-variant leading-relaxed">${t('beach.weatherErrorDesc')}</p>
      </div>
    </div>`;
}



async function renderLocalReviews(beachId) {
  const container = document.getElementById('beach-local-reviews');
  if (!container) return;
  const reviews = await getReviews(beachId);
  if (!reviews.length) {
    container.innerHTML = `<p class="text-sm text-on-surface-variant" data-i18n="beach.beFirstToReview">${t('beach.beFirstToReview')}</p>`;
    return;
  }
  container.innerHTML = reviews.map(r => `
    <div class="flex gap-4 py-4 border-b border-surface-container-low last:border-0">
      <div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
        <span class="material-symbols-outlined text-primary">person</span>
      </div>
      <div class="flex-1">
        <div class="flex justify-between items-start mb-1">
          <div>
            <h4 class="font-bold text-sm">${sanitizeHTML(r.author || t('beach.anonymousUser') || 'Usuario')}</h4>
            <div class="flex">${generateStarsHTML(r.rating || 5)}</div>
          </div>
          <span class="text-xs text-on-surface-variant">${formatRelativeTime(r.date)}</span>
        </div>
        <p class="text-on-surface-variant text-sm leading-relaxed">${sanitizeHTML(r.text)}</p>
      </div>
    </div>
  `).join('');
}

function initTTS(beach) {
  let btn = document.getElementById('beach-tts-btn');
  if (!btn) return;

  const customAudioBeaches = ['cala-tuent', 'calo-des-moro', 'es-caragol'];
  const hasCustomAudio = customAudioBeaches.includes(beach.id);

  if (!hasCustomAudio && !('speechSynthesis' in window)) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = '';

  // Remove previous listeners by replacing the node
  const newBtn = btn.cloneNode(true);
  btn.parentNode.replaceChild(newBtn, btn);
  btn = newBtn;

  // Reset UI in case it was playing
  const icon = btn.querySelector('span');
  if (icon) icon.textContent = 'volume_up';
  btn.setAttribute('aria-label', t('beach.listen'));

  let speaking = false;
  btn.addEventListener('click', () => {
    const isEn = getLang() === 'en';
    if (speaking) {
      if (hasCustomAudio && currentCustomAudio) {
        currentCustomAudio.pause();
        currentCustomAudio = null;
      } else if ('speechSynthesis' in window) {
        speechSynthesis.cancel();
      }
      speaking = false;
      if (icon) icon.textContent = 'volume_up';
      btn.setAttribute('aria-label', t('beach.listen'));
      return;
    }

    speaking = true;
    if (icon) icon.textContent = 'stop_circle';
    btn.setAttribute('aria-label', 'Detener narración');

    if (hasCustomAudio) {
      if (currentCustomAudio) {
        currentCustomAudio.pause();
      }
      currentCustomAudio = new Audio(`./media/audio/${beach.id}/${beach.id}.mp3`);
      currentCustomAudio.play().catch(err => {
        console.error("Audio play failed:", err);
        speaking = false;
        if (icon) icon.textContent = 'volume_up';
      });
      currentCustomAudio.onended = () => {
        speaking = false;
        if (icon) icon.textContent = 'volume_up';
        btn.setAttribute('aria-label', t('beach.listen'));
      };
    } else {
      const desc = isEn ? (beach.description_en || beach.description) : beach.description;
      const text = `${beach.name}. ${desc}`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = getLang() === 'es' ? 'es-ES' : 'en-US';
      utterance.rate = 0.9;
      utterance.onend = () => {
        speaking = false;
        if (icon) icon.textContent = 'volume_up';
        btn.setAttribute('aria-label', t('beach.listen'));
      };
      speechSynthesis.speak(utterance);
    }
  });
}

function initShareButton(beach) {
  let btn = document.getElementById('beach-share-btn');
  if (!btn) return;

  // Remove previous listeners by replacing the node
  const newBtn = btn.cloneNode(true);
  btn.parentNode.replaceChild(newBtn, btn);
  btn = newBtn;

  btn.addEventListener('click', async () => {
    const isEn = getLang() === 'en';
    const url = `${window.location.origin}${window.location.pathname}#beach/${beach.id}`;
    if (navigator.share) {
      try {
        const shareDesc = isEn ? (beach.description_en || beach.description) : beach.description;
        await navigator.share({ title: beach.name, text: shareDesc?.slice(0, 100), url });
      } catch { /* user cancelled */ }
    } else {
      navigator.clipboard.writeText(url).then(() => showToast(t('toast.copied'), 'success'));
    }
  });
}

/* ─??─??─?? Explore section ─?? dynamic rendering ─??─??─??─??─??─??─??─??─??─?? */
function getFilteredSortedBeaches() {
  let result = [...playas];
  const searchInputs = document.querySelectorAll('.explore-search-input');
  const activeSearch = Array.from(searchInputs).find(input => input.value);
  if (activeSearch) result = filterBeaches(result, activeSearch.value);
  if (activeFilters.zones.length) result = result.filter(b => activeFilters.zones.some(z => (b.zone || '').toLowerCase().includes(z)));
  if (activeFilters.types.length) result = result.filter(b => activeFilters.types.some(tp => (b.type || '').toLowerCase().includes(tp)));
  if (activeFilters.entornos.length) result = result.filter(b => activeFilters.entornos.includes(b.entorno));
  if (activeFilters.sustratos.length) result = result.filter(b => activeFilters.sustratos.includes(b.sustrato));
  if (activeFilters.dinamicas.length) result = result.filter(b => activeFilters.dinamicas.includes(b.dinamica));
  if (activeFilters.difficulties.length) result = result.filter(b => activeFilters.difficulties.some(d => (b.access || b.accessDifficulty || '').toLowerCase().includes(d)));
  if (activeFilters.services.length) result = result.filter(b => activeFilters.services.every(s => (b.features || []).includes(s)));

  if (activeFilters.visited.length > 0 && activeFilters.visited.length < 2) {
    const uid = getCurrentUser()?.sub;
    const checkVisited = activeFilters.visited.includes('true');
    result = result.filter(b => {
      const isVis = uid ? isVisited(b.id, uid) : false;
      return isVis === checkVisited;
    });
  }

  if (userPosition) {
    result = sortByRealDistance(result, userPosition);
  }

  return sortBeaches(result, currentSort);
}

/* ??? Pagination state ????????????????????? */
const CARDS_PER_PAGE = 9;
let _currentPage = 1;
let _lastData = [];

function renderExploreCards(data) {
  _lastData = data;
  _currentPage = 1;
  _renderCurrentPage();
}

function _renderCurrentPage() {
  const grid = document.getElementById('explore-cards-grid');
  if (!grid) return;

  const data = _lastData;
  // Update results count
  const countEl = document.getElementById('explore-results-count');
  if (countEl) {
    const resKey = data.length === 1 ? 'explore.result' : 'explore.results';
    countEl.textContent = `${data.length} ${t(resKey) || (data.length === 1 ? 'resultado' : 'resultados')}`;
  }

  if (!data.length) {
    grid.innerHTML = `
      <div class="col-span-full py-20 text-center flex flex-col items-center justify-center bg-surface-container-lowest rounded-xl border border-outline-variant/30">
        <span class="material-symbols-outlined text-6xl text-slate-300 mb-4 block">search_off</span>
        <h3 class="text-xl font-headline font-bold text-on-surface mb-2" data-i18n="explore.noResultsTitle">${t('explore.noResultsTitle') || 'No hemos encontrado calas'}</h3>
        <p class="text-on-surface-variant max-w-sm" data-i18n="explore.noResultsDesc">${t('explore.noResultsDesc') || 'Prueba a cambiar los filtros o utiliza otros términos de búsqueda.'}</p>
      </div>
    `;
    _renderPagination(0, 0);
    return;
  }

  const isEn = getLang() === 'en';
  const totalPages = Math.max(1, Math.ceil(data.length / CARDS_PER_PAGE));
  const start = (_currentPage - 1) * CARDS_PER_PAGE;
  const pageData = data.slice(start, start + CARDS_PER_PAGE);

  grid.innerHTML = pageData.map((beach, index) => {
    const uid = getCurrentUser()?.sub;
    const favored = isFavorite(beach.id, uid);
    const favClasses = favored
      ? "fav-btn absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-red-500 shadow-md flex items-center justify-center transition-all"
      : "fav-btn absolute top-4 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-md text-white flex items-center justify-center hover:bg-white hover:text-red-500 transition-all";

    const visited = isVisited(beach.id, uid);
    const visClasses = visited
      ? "visited-btn absolute top-16 right-4 w-10 h-10 rounded-full bg-primary text-white shadow-md flex items-center justify-center transition-all"
      : "visited-btn absolute top-16 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-md text-white flex items-center justify-center hover:bg-primary hover:text-white transition-all";
    return `
    <article class="group bg-surface-container-lowest rounded-xl overflow-hidden cursor-pointer"
             tabindex="0" data-page="beach" data-beach="${beach.id}"
             role="article" aria-label="${sanitizeHTML(beach.name)}">
      <div class="beach-card-img-wrap relative">
        <img
          alt="${sanitizeHTML(beach.name)}"
          class="w-full h-full object-cover"
          src="${beach.thumbImg || beach.img || './media/img/playas/cala-mondrago/pc/1-thumb.webp'}"
          loading="lazy"
          onerror="this.onerror=null; this.src='./media/img/playas/cala-mondrago/pc/1.webp'"
        />
        ${beach.realDistanceStr ? `
        <div class="absolute top-4 left-4 bg-black/40 backdrop-blur-md text-white px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm border border-white/10">
          <span class="material-symbols-outlined text-[14px]">near_me</span>
          ${beach.realDistanceStr}
        </div>
        ` : ''}
        <button
          class="${favClasses}"
          data-beach-id="${beach.id}"
          aria-label="${favored ? 'Quitar de favoritos' : 'Añadir a favoritos'}"
          aria-pressed="${favored}">
          <span class="material-symbols-outlined text-base" style="font-variation-settings:'FILL' ${favored ? 1 : 0}">favorite</span>
        </button>
        <button
          class="${visClasses}"
          data-visited-beach-id="${beach.id}"
          aria-label="${visited ? 'Marcar como no visitada' : 'Marcar como visitada'}"
          aria-pressed="${visited}">
          <span class="material-symbols-outlined text-base">check_circle</span>
        </button>
      </div>
      <div class="p-5">
        <div class="flex justify-between items-start mb-1">
          <div>
            <h3 class="font-headline font-bold text-lg text-on-surface leading-tight">${sanitizeHTML(beach.name)}</h3>
            <p class="text-xs text-on-surface-variant mt-0.5 capitalize">${sanitizeHTML(beach.region)} · ${sanitizeHTML((isEn ? beach.zone_en : beach.zone) || beach.zone || '')}</p>
          </div>
          <div class="flex items-center gap-1 bg-primary px-2 py-1 rounded-lg flex-shrink-0 ml-2">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-white fill-current"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
            <span class="text-xs font-bold text-white">${beach.rating}</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-outline-variant/30">
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
            <span class="material-symbols-outlined text-xs">location_city</span>
            <span>${sanitizeHTML(t(`beach.entornos.${beach.entorno}`) || beach.entorno || '—')}</span>
          </div>
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
            <span class="material-symbols-outlined text-xs">landscape</span>
            <span>${sanitizeHTML(t(`beach.sustratos.${beach.sustrato}`) || beach.sustrato || '—')}</span>
          </div>
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300">
            <span class="material-symbols-outlined text-xs">waves</span>
            <span>${sanitizeHTML(t(`beach.dinamicas.${beach.dinamica}`) || beach.dinamica || '—')}</span>
          </div>
        </div>
      </div>
    </article>`;
  }).join('');

  _renderPagination(_currentPage, totalPages);
}

function _renderPagination(page, totalPages) {
  // Find or create pagination container right after the grid
  let container = document.getElementById('explore-pagination');
  if (!container) {
    const grid = document.getElementById('explore-cards-grid');
    if (!grid) return;
    container = document.createElement('div');
    container.id = 'explore-pagination';
    grid.after(container);
  }

  if (totalPages <= 1) { container.innerHTML = ''; return; }

  // Build page buttons with ellipsis
  const delta = 2;
  const left = Math.max(1, page - delta);
  const right = Math.min(totalPages, page + delta);
  let btns = '';

  if (left > 1) {
    btns += `<button class="pg-btn" data-pg="1">1</button>`;
    if (left > 2) btns += `<span class="pg-dots">…</span>`;
  }
  for (let i = left; i <= right; i++) {
    btns += `<button class="pg-btn${i === page ? ' pg-active' : ''}" data-pg="${i}">${i}</button>`;
  }
  if (right < totalPages) {
    if (right < totalPages - 1) btns += `<span class="pg-dots">…</span>`;
    btns += `<button class="pg-btn" data-pg="${totalPages}">${totalPages}</button>`;
  }

  container.innerHTML = `
    <nav class="pg-nav" role="navigation" aria-label="Paginación">
      <button class="pg-btn pg-arrow" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Anterior">
        <span class="material-symbols-outlined">chevron_left</span>
      </button>
      ${btns}
      <button class="pg-btn pg-arrow" data-pg="${page + 1}" ${page === totalPages ? 'disabled' : ''} aria-label="Siguiente">
        <span class="material-symbols-outlined">chevron_right</span>
      </button>
    </nav>
    <p class="pg-info">Página ${page} de ${totalPages} &nbsp;·&nbsp; ${_lastData.length} playas en total</p>
  `;

  container.querySelectorAll('.pg-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const pg = parseInt(btn.dataset.pg, 10);
      if (pg < 1 || pg > totalPages || pg === _currentPage) return;
      _currentPage = pg;
      _renderCurrentPage();
      document.getElementById('explore-cards-grid')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

/* ─??─??─?? Explore controls ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initExploreControls() {
  // Mobile Filter Toggle
  const filterToggle = document.getElementById('mobile-filter-toggle');
  const filterContent = document.getElementById('filter-content');
  const filterIcon = document.getElementById('mobile-filter-icon');
  if (filterToggle && filterContent && filterIcon) {
    filterToggle.addEventListener('click', () => {
      filterContent.classList.toggle('hidden');
      const isExpanded = !filterContent.classList.contains('hidden');
      filterIcon.style.transform = isExpanded ? 'rotate(180deg)' : 'rotate(0deg)';
      filterToggle.setAttribute('aria-expanded', String(isExpanded));
    });
  }

  // Search
  const searchInputs = document.querySelectorAll('.explore-search-input');
  searchInputs.forEach(input => {
    let searchTimer;
    input.addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      // Sync the other search inputs
      searchInputs.forEach(other => { if (other !== e.target) other.value = e.target.value; });
      searchTimer = setTimeout(() => renderExploreCards(getFilteredSortedBeaches()), 250);
    });
  });

  // Sort buttons
  document.querySelectorAll('.sort-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('.sort-btn').forEach(b => {
        b.classList.remove('bg-white', 'text-primary', 'shadow-sm');
        b.classList.add('text-on-surface-variant');
      });
      btn.classList.add('bg-white', 'text-primary', 'shadow-sm');
      btn.classList.remove('text-on-surface-variant');
      currentSort = btn.dataset.sort;

      if (currentSort === 'distance') {
        if (!userPosition) {
          try {
            userPosition = await getUserPosition();
          } catch (e) {
            console.warn("Could not get position for sorting", e);
          }
        }
      }

      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Checkbox zone filters
  document.querySelectorAll('[data-filter-zone]').forEach(cb => {
    cb.addEventListener('change', () => {
      const zone = cb.dataset.filterZone;
      if (cb.checked) activeFilters.zones.push(zone);
      else activeFilters.zones = activeFilters.zones.filter(z => z !== zone);
      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Type filter buttons
  const typeButtons = document.querySelectorAll('[data-filter-type]');

  function setFilterTypeBtnActive(btn, isActive) {
    if (isActive) {
      btn.classList.add('bg-primary', 'text-white', 'border-primary', 'hover:bg-primary/90', 'hover:text-white');
      btn.classList.remove('bg-white', 'border-outline-variant', 'hover:bg-sky-50', 'text-on-surface');
      btn.setAttribute('aria-pressed', 'true');
    } else {
      btn.classList.remove('bg-primary', 'text-white', 'border-primary', 'hover:bg-primary/90', 'hover:text-white');
      btn.classList.add('bg-white', 'border-outline-variant', 'hover:bg-sky-50', 'text-on-surface');
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  typeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.filterType;
      const isCurrentlyActive = activeFilters.types.includes(type);

      // Mutually exclusive: deactivate all buttons first
      typeButtons.forEach(b => setFilterTypeBtnActive(b, false));
      activeFilters.types = [];

      // If it wasn't active, activate it now
      if (!isCurrentlyActive) {
        activeFilters.types.push(type);
        setFilterTypeBtnActive(btn, true);
      }

      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Difficulty checkboxes
  document.querySelectorAll('[data-filter-difficulty]').forEach(cb => {
    cb.addEventListener('change', () => {
      const diff = cb.dataset.filterDifficulty;
      if (cb.checked) activeFilters.difficulties.push(diff);
      else activeFilters.difficulties = activeFilters.difficulties.filter(d => d !== diff);
      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Service toggles
  document.querySelectorAll('[data-filter-service]').forEach(toggle => {
    toggle.addEventListener('change', () => {
      const service = toggle.dataset.filterService;
      if (toggle.checked) activeFilters.services.push(service);
      else activeFilters.services = activeFilters.services.filter(s => s !== service);
      _currentPage = 1;
      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Visited toggles
  document.querySelectorAll('[data-filter-visited]').forEach(toggle => {
    toggle.addEventListener('change', () => {
      const val = toggle.dataset.filterVisited;
      if (toggle.checked) activeFilters.visited.push(val);
      else activeFilters.visited = activeFilters.visited.filter(v => v !== val);
      _currentPage = 1;
      renderExploreCards(getFilteredSortedBeaches());
    });
  });

  // Classification chip-button helper
  // key: filter attribute name (e.g. 'filterEntorno'), arrayKey: activeFilters key (e.g. 'entornos')
  function makeChipFilter(selector, datasetKey, arrayKey) {
    const buttons = document.querySelectorAll(selector);
    buttons.forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset[datasetKey]; // e.g. btn.dataset.filterEntorno
        if (!val) return;
        const isActive = activeFilters[arrayKey].includes(val);
        // Deactivate all buttons in this group
        buttons.forEach(b => {
          b.classList.remove('bg-primary', 'text-white', 'border-primary');
          b.classList.add('bg-surface-container', 'border-outline-variant', 'text-on-surface', 'hover:bg-sky-50', 'hover:border-primary/50');
          b.setAttribute('aria-pressed', 'false');
        });
        // Clear this filter dimension
        activeFilters[arrayKey] = [];
        // If it wasn't active, activate it now
        if (!isActive) {
          activeFilters[arrayKey].push(val);
          btn.classList.remove('bg-surface-container', 'border-outline-variant', 'text-on-surface', 'hover:bg-sky-50', 'hover:border-primary/50');
          btn.classList.add('bg-primary', 'text-white', 'border-primary');
          btn.setAttribute('aria-pressed', 'true');
        }
        _currentPage = 1;
        renderExploreCards(getFilteredSortedBeaches());
      });
    });
  }

  makeChipFilter('[data-filter-entorno]', 'filterEntorno', 'entornos');
  makeChipFilter('[data-filter-sustrato]', 'filterSustrato', 'sustratos');
  makeChipFilter('[data-filter-dinamica]', 'filterDinamica', 'dinamicas');
}


/* ─??─??─?? Favorites section ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function renderFavoritesSection() {
  const grid = document.getElementById('favorites-grid');
  if (!grid) return;

  // If not logged in, show login prompt
  if (!isAuthenticated()) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-20">
        <span class="material-symbols-outlined text-5xl text-outline mb-4 block">lock</span>
        <p class="text-on-surface-variant text-lg font-medium" data-i18n="favorites.loginTitle">${t('favorites.loginTitle')}</p>
        <p class="text-sm text-on-surface-variant mt-2 mb-6" data-i18n="favorites.loginSubtitle">${t('favorites.loginSubtitle')}</p>
        <button id="fav-login-btn" class="inline-flex items-center gap-2 bg-primary text-white font-bold px-6 py-3 rounded-full hover:bg-primary/90 transition-colors">
          <span class="material-symbols-outlined text-base">account_circle</span>
          <span data-i18n="favorites.loginGoogle">${t('favorites.loginGoogle')}</span>
        </button>
      </div>`;
    document.getElementById('fav-login-btn')?.addEventListener('click', () => openAuthModal('login'));
    return;
  }

  const uid = getCurrentUser()?.sub;
  const favoriteIds = getFavoriteIds(uid);
  const favorites = playas.filter(b => favoriteIds.includes(b.id));

  if (!favorites.length) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-20">
        <span class="material-symbols-outlined text-5xl text-outline mb-4 block">favorite_border</span>
        <p class="text-on-surface-variant text-lg font-medium" data-i18n="favorites.empty">${t('favorites.empty')}</p>
        <p class="text-sm text-on-surface-variant mt-2" data-i18n="favorites.emptyHint">${t('favorites.emptyHint')}</p>
      </div>`;
    return;
  }

  const isEn = getLang() === 'en';
  grid.innerHTML = favorites.map(beach => `
    <article class="group bg-surface-container-lowest rounded-xl overflow-hidden hover:shadow-[0_20px_40px_rgba(0,29,52,0.12)] transition-all duration-500 cursor-pointer"
             tabindex="0" data-page="beach" data-beach="${beach.id}"
             role="article" aria-label="${sanitizeHTML(beach.name)}">
      <div class="relative aspect-[4/3.8] overflow-hidden">
        <img
          alt="${sanitizeHTML(beach.name)}"
          class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
          src="${beach.thumbImg || beach.img || './media/img/playas/cala-mondrago/pc/1-thumb.webp'}"
          loading="lazy"
          onerror="this.onerror=null; this.src='./media/img/playas/cala-mondrago/pc/1.webp'"
        />
        <button
          class="fav-btn absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-red-500 shadow-md flex items-center justify-center hover:bg-white transition-all opacity-100"
          data-beach-id="${beach.id}"
          aria-label="Quitar de favoritos"
          aria-pressed="true">
          <span class="material-symbols-outlined text-base" style="font-variation-settings:'FILL' 1">favorite</span>
        </button>
        <button
          class="visited-btn absolute top-16 right-4 w-10 h-10 rounded-full bg-primary text-white shadow-md flex items-center justify-center transition-all opacity-100"
          data-visited-beach-id="${beach.id}"
          aria-label="Marcar como no visitada"
          aria-pressed="true">
          <span class="material-symbols-outlined text-base">check_circle</span>
        </button>
      </div>
      <div class="p-4">
        <div class="flex justify-between items-start mb-2">
          <div>
            <h3 class="font-headline font-bold text-lg text-on-surface">${sanitizeHTML(beach.name)}</h3>
            <p class="text-xs text-on-surface-variant">${sanitizeHTML(beach.region)}, ${sanitizeHTML((isEn ? beach.zone_en : beach.zone) || beach.zone || '')}</p>
          </div>
          <div class="flex items-center gap-1 bg-primary px-2 py-1 rounded-lg">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 text-white fill-current"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
            <span class="text-xs font-bold text-white">${beach.rating}</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-outline-variant/30">
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
            <span class="material-symbols-outlined text-xs">location_city</span>
            <span>${sanitizeHTML(t(`beach.entornos.${beach.entorno}`) || beach.entorno || '—')}</span>
          </div>
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
            <span class="material-symbols-outlined text-xs">landscape</span>
            <span>${sanitizeHTML(t(`beach.sustratos.${beach.sustrato}`) || beach.sustrato || '—')}</span>
          </div>
          <div class="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold
               bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300">
            <span class="material-symbols-outlined text-xs">waves</span>
            <span>${sanitizeHTML(t(`beach.dinamicas.${beach.dinamica}`) || beach.dinamica || '—')}</span>
          </div>
        </div>
      </div>
    </article>
  `).join('');
}

/* ─??─??─?? Favorite button interactions ─??─??─??─??─??─??─??─??─??─??─??─?? */
function updateFavBtnState(btn, beachId) {
  const uid = getCurrentUser()?.sub;
  const favored = isFavorite(beachId, uid);
  const icon = btn.querySelector('.material-symbols-outlined');
  if (icon) icon.style.fontVariationSettings = `'FILL' ${favored ? 1 : 0}`;
  btn.setAttribute('aria-pressed', String(favored));
  btn.setAttribute('aria-label', favored ? 'Quitar de favoritos' : 'Añadir a favoritos');

  const isDetailBtn = btn.id === 'beach-detail-fav-btn';
  if (isDetailBtn) {
    if (favored) {
      btn.classList.remove('bg-white/20', 'text-white');
      btn.classList.add('bg-white', 'text-error', 'shadow-sm');
    } else {
      btn.classList.remove('bg-white', 'text-error', 'shadow-sm');
      btn.classList.add('bg-white/20', 'text-white');
    }
  } else {
    if (favored) {
      btn.classList.remove('opacity-0', 'group-hover:opacity-100', 'md:opacity-0', 'md:group-hover:opacity-100 focus:opacity-100', 'text-white', 'bg-black/30', 'bg-white/90', 'text-primary');
      btn.classList.add('opacity-100', 'text-red-500', 'bg-white', 'shadow-md');
    } else {
      btn.classList.remove('opacity-100', 'text-red-500', 'bg-white', 'shadow-md');
      btn.classList.add('opacity-100', 'md:opacity-0', 'md:group-hover:opacity-100 focus:opacity-100', 'text-white', 'bg-black/30');
    }
  }
}

async function handleFavClick(beachId) {
  if (!isAuthenticated()) {
    showToast(t('toast.favoriteLogin'), 'info', 4500);
    openAuthModal('login');
    return;
  }
  const uid = getCurrentUser()?.sub;
  const nowFav = await toggleFavoriteId(beachId, uid);
  showToast(nowFav ? t('favorites.addedToast') : t('favorites.removedToast'), nowFav ? 'success' : 'info');

  // Update all fav buttons for this beach
  document.querySelectorAll(`[data-beach-id="${beachId}"]`).forEach(btn => updateFavBtnState(btn, beachId));

  // Re-render favorites section if visible
  renderFavoritesSection();
}

function updateVisitedBtnState(btn, beachId) {
  const uid = getCurrentUser()?.sub;
  const visited = isVisited(beachId, uid);
  btn.setAttribute('aria-pressed', String(visited));
  btn.setAttribute('aria-label', visited ? 'Marcar como no visitada' : 'Marcar como visitada');

  const isDetailBtn = btn.id === 'beach-detail-visited-btn';
  if (isDetailBtn) {
    if (visited) {
      btn.classList.remove('bg-white/20', 'text-white');
      btn.classList.add('bg-primary', 'text-white', 'shadow-sm');
    } else {
      btn.classList.remove('bg-primary', 'shadow-sm');
      btn.classList.add('bg-white/20', 'text-white');
    }
  } else {
    if (visited) {
      btn.classList.remove('opacity-0', 'group-hover:opacity-100', 'md:opacity-0', 'md:group-hover:opacity-100 focus:opacity-100', 'bg-black/30', 'hover:bg-primary');
      btn.classList.add('opacity-100', 'bg-primary', 'shadow-md');
    } else {
      btn.classList.remove('opacity-100', 'bg-primary', 'shadow-md');
      btn.classList.add('opacity-100', 'md:opacity-0', 'md:group-hover:opacity-100 focus:opacity-100', 'bg-black/30', 'hover:bg-primary');
    }
  }
}

async function handleVisitedClick(beachId) {
  if (!isAuthenticated()) {
    openAuthModal('login');
    return;
  }
  const uid = getCurrentUser()?.sub;
  const nowVisited = await toggleVisitedId(beachId, uid);
  showToast(nowVisited ? t('toast.visitedAdd') : t('toast.visitedRemove'), nowVisited ? 'success' : 'info');

  document.querySelectorAll(`[data-visited-beach-id="${beachId}"]`).forEach(btn => updateVisitedBtnState(btn, beachId));

  // Re-render if filter is active
  if (activeFilters.visited.length === 1) {
    renderExploreCards(getFilteredSortedBeaches());
  }
}

/* ─??─??─?? Nearby section ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
async function initNearbySection() {
  const statusEl = document.getElementById('nearby-status');
  const gridEl = document.getElementById('nearby-grid');
  if (!gridEl) return;

  // Render loading skeletons while locating
  gridEl.innerHTML = `
    <div class="skeleton h-72 rounded-xl"></div>
    <div class="skeleton h-72 rounded-xl hidden sm:block"></div>
    <div class="skeleton h-72 rounded-xl hidden lg:block"></div>
    <div class="skeleton h-72 rounded-xl hidden lg:block"></div>
  `;

  if (statusEl) {
    statusEl.textContent = t('nearby.locating');
    statusEl.className = 'text-on-surface-variant text-sm';
  }

  try {
    userPosition = await getUserPosition();
    const sorted = sortByRealDistance(playas, userPosition);

    if (statusEl) statusEl.textContent = '';

    const isEn = getLang() === 'en';

    // Render nearest 4 beaches
    gridEl.innerHTML = sorted.slice(0, 4).map(beach => {
      const favored = isFavorite(beach.id, getCurrentUser()?.sub);
      const favClasses = favored
        ? "fav-btn absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-red-500 shadow-md flex items-center justify-center transition-all"
        : "fav-btn absolute top-4 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-md text-white flex items-center justify-center hover:bg-white hover:text-red-500 transition-all";

      const visited = isVisited(beach.id, getCurrentUser()?.sub);
      const visClasses = visited
        ? "visited-btn absolute top-16 right-4 w-10 h-10 rounded-full bg-primary text-white shadow-md flex items-center justify-center transition-all"
        : "visited-btn absolute top-16 right-4 w-10 h-10 rounded-full bg-black/30 backdrop-blur-md text-white flex items-center justify-center hover:bg-primary hover:text-white transition-all";

      const typeLabel = t(`explore.filters.sustratos.${beach.sustrato}`) || beach.sustrato || '';
      const descLabel = isEn ? (beach.description_en || beach.description) : beach.description;

      const featureLabels = {
        es: {
          accesible: 'Accesible',
          parking: 'Parking',
          restaurante: 'Restaurante'
        },
        en: {
          accesible: 'Accessible',
          parking: 'Parking',
          restaurante: 'Restaurant'
        }
      };
      const langKey = isEn ? 'en' : 'es';

      const favAriaLabel = favored
        ? (isEn ? 'Remove from favorites' : 'Quitar de favoritos')
        : (isEn ? 'Add to favorites' : 'Añadir a favoritos');
      const visAriaLabel = visited
        ? (isEn ? 'Mark as not visited' : 'Marcar como no visitada')
        : (isEn ? 'Mark as visited' : 'Marcar como visitada');

      return `
      <div class="group cursor-pointer" tabindex="0" data-page="beach" data-beach="${beach.id}">
        <div class="bg-surface-container-lowest rounded-xl overflow-hidden editorial-shadow">
          <div class="aspect-[4/5] overflow-hidden relative">
            <img
              class="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
              src="${beach.thumbImg || beach.img || './media/img/playas/cala-mondrago/pc/1-thumb.webp'}"
              alt="${sanitizeHTML(beach.name)}"
              loading="lazy"
              onerror="this.onerror=null; this.src='./media/img/playas/cala-mondrago/pc/1.webp'"
            />
            <button
              class="${favClasses}"
              data-beach-id="${beach.id}"
              aria-label="${favAriaLabel}"
              aria-pressed="${favored}">
              <span class="material-symbols-outlined text-base" style="font-variation-settings:'FILL' ${favored ? 1 : 0}">favorite</span>
            </button>
            <button
              class="${visClasses}"
              data-visited-beach-id="${beach.id}"
              aria-label="${visAriaLabel}"
              aria-pressed="${visited}">
              <span class="material-symbols-outlined text-base">check_circle</span>
            </button>
          </div>
          <div class="p-4">
            <div class="flex justify-between items-start mb-1">
              <h4 class="font-headline font-bold text-lg">${sanitizeHTML(beach.name)}</h4>
              <span class="text-primary font-bold text-sm">${beach.realDistanceStr}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 mb-3">
              <span class="bg-surface-container-highest px-2 py-0.5 rounded text-[10px] font-bold text-on-surface-variant uppercase">${sanitizeHTML(typeLabel || '—')}</span>
              ${(beach.features || []).slice(0, 2).map(f => {
        const label = (featureLabels[langKey] && featureLabels[langKey][f.toLowerCase()]) || f;
        return `<span class="bg-surface-container-highest px-2 py-0.5 rounded text-[10px] font-bold text-on-surface-variant uppercase">${sanitizeHTML(label)}</span>`;
      }).join('')}
            </div>
            <p class="text-on-surface-variant text-sm line-clamp-2">${sanitizeHTML(descLabel || '')}</p>
          </div>
        </div>
      </div>`;
    }).join('');

  } catch (err) {
    if (statusEl) statusEl.textContent = '';

    const isEn = getLang() === 'en';
    const errorTitle = isEn ? 'Location Required' : 'Ubicación requerida';
    const errorDesc = isEn
      ? 'To see the closest coves to your current position and get the exact real-time distance, please enable location access in your browser.'
      : 'Para ver las calas más cercanas a tu posición actual y conocer la distancia exacta en tiempo real, activa el acceso a la ubicación en tu navegador.';
    const errorBtn = isEn ? 'Enable Location' : 'Activar ubicación';

    gridEl.innerHTML = `
      <div class="col-span-full flex flex-col items-center justify-center text-center py-16 px-6 bg-surface-container-low rounded-2xl border border-outline-variant/20 max-w-xl mx-auto my-4 shadow-sm">
        <span class="material-symbols-outlined text-6xl text-outline mb-4 block" style="font-variation-settings: 'FILL' 0; color: var(--color-outline)">location_off</span>
        <h3 class="text-on-surface font-headline font-bold text-xl mb-2">${errorTitle}</h3>
        <p class="text-on-surface-variant text-sm mb-6 max-w-sm leading-relaxed">${errorDesc}</p>
        <button id="nearby-retry-btn" class="inline-flex items-center gap-2 bg-primary text-white font-bold px-6 py-3 rounded-full hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20 active:scale-95">
          <span class="material-symbols-outlined text-base">my_location</span>
          ${errorBtn}
        </button>
      </div>
    `;

    document.getElementById('nearby-retry-btn')?.addEventListener('click', () => {
      initNearbySection();
    });
  }
}

/* ─??─??─?? Featured section ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initFeaturedByRating() {
  const grid = document.getElementById('featured-grid');
  if (!grid || !playas.length) return;

  const isEn = getLang() === 'en';
  const sorted = [...playas].sort((a, b) => b.rating - a.rating || (b.reviews || 0) - (a.reviews || 0)).slice(0, 3);
  if (!sorted.length) return;

  const hero = sorted[0];
  const sides = sorted.slice(1);
  while (sides.length < 2) sides.push(sorted[0]);

  grid.innerHTML = `
    <div class="md:col-span-7 relative rounded-xl overflow-hidden group editorial-shadow h-96 md:h-full cursor-pointer" tabindex="0" data-page="beach" data-beach="${hero.id}">
      <img class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" src="${hero.heroImg || hero.img}" alt="${sanitizeHTML(hero.name)}" fetchpriority="high" loading="eager"/>
      <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"></div>
      <div class="absolute bottom-0 p-10 w-full">
        <h3 class="text-3xl font-headline font-bold text-white mb-1">${sanitizeHTML(hero.name)}</h3>
        <p class="text-white/70 text-sm">${sanitizeHTML(hero.region)}, ${sanitizeHTML((isEn ? hero.zone_en : hero.zone) || hero.zone || '')}</p>
        <div class="flex items-center gap-2 mt-3">
          <div class="flex items-center gap-1 bg-white/20 backdrop-blur-md px-2 py-1 rounded-full">
            <svg viewBox="0 0 24 24" class="w-4 h-4 text-secondary-fixed fill-current"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
            <span class="text-xs font-bold text-white">${hero.rating}</span>
          </div>
          <span class="text-white/70 text-xs">(${hero.reviews} ${t('beach.reviews')})</span>
        </div>
      </div>
    </div>
    <div class="md:col-span-5 grid grid-rows-2 gap-6 h-auto md:h-full">
      ${sides.map(beach => `
        <div class="relative rounded-xl overflow-hidden group editorial-shadow cursor-pointer h-64 md:h-full" tabindex="0" data-page="beach" data-beach="${beach.id}">
          <img class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" src="${beach.thumbImg || beach.heroImg || beach.img}" alt="${sanitizeHTML(beach.name)}" loading="lazy" onerror="this.onerror=null; this.src='./media/img/playas/cala-mondrago/pc/1.webp'"/>
          <div class="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors"></div>
          <div class="absolute inset-0 p-8 flex flex-col justify-end">
            <h3 class="text-xl font-headline font-bold text-white">${sanitizeHTML(beach.name)}</h3>
            <p class="text-white/70 text-xs">${sanitizeHTML(beach.region)}, ${sanitizeHTML((isEn ? beach.zone_en : beach.zone) || beach.zone || '')}</p>
          </div>
        </div>
      `).join('')}
    </div>`;
}

/* ─??─??─?? Home carousel ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initHomeCarousel() {
  const carousel = document.getElementById('home-carousel');
  const track = document.getElementById('home-carousel-track');
  const prevBtn = document.getElementById('home-carousel-prev');
  const nextBtn = document.getElementById('home-carousel-next');
  const dotsWrap = document.getElementById('home-carousel-dots');
  if (!carousel || !track || !playas.length) return;

  const slides = playas.slice(0, 4);
  const fallback = `./media/img/playas/cala-mondrago/${window.innerWidth < 768 ? 'movil' : 'pc'}/1.webp`;
  let currentIndex = 0;

  // Append remaining slides instead of overwriting the entire track
  // to prevent destroying the LCP image and causing a massive Speed Index spike.
  const additionalSlides = slides.slice(1).map((beach, i) => `
    <article class="home-carousel-slide" data-carousel-slide="${i + 1}">
      <img src="${beach.heroImg || beach.img || fallback}" data-fallback-src="${fallback}" alt="${sanitizeHTML(beach.name)}" loading="lazy">
    </article>
  `).join('');
  track.insertAdjacentHTML('beforeend', additionalSlides);

  if (dotsWrap) {
    dotsWrap.innerHTML = slides.map((_, i) => `
      <button type="button" class="home-carousel-dot ${i === 0 ? 'is-active' : ''}" data-carousel-dot="${i}" aria-label="Ir a la imagen ${i + 1}"></button>
    `).join('');
  }

  track.querySelectorAll('img[data-fallback-src]').forEach(img => {
    img.addEventListener('error', () => {
      if (img.dataset.triedFallback === '1') return;
      img.dataset.triedFallback = '1';
      img.src = img.dataset.fallbackSrc;
    });
  });

  function setSlide(index) {
    track.querySelectorAll('[data-carousel-slide]').forEach((s, i) => s.classList.toggle('is-active', i === index));
    dotsWrap?.querySelectorAll('[data-carousel-dot]').forEach((d, i) => d.classList.toggle('is-active', i === index));
    currentIndex = index;
  }

  function autoplay() {
    if (homeCarouselTimer) clearInterval(homeCarouselTimer);
    homeCarouselTimer = setInterval(() => setSlide((currentIndex + 1) % slides.length), 5200);
  }

  prevBtn?.addEventListener('click', () => { setSlide((currentIndex - 1 + slides.length) % slides.length); autoplay(); });
  nextBtn?.addEventListener('click', () => { setSlide((currentIndex + 1) % slides.length); autoplay(); });
  dotsWrap?.addEventListener('click', e => {
    const dot = e.target.closest('[data-carousel-dot]');
    if (!dot) return;
    setSlide(Number(dot.dataset.carouselDot));
    autoplay();
  });
  carousel.addEventListener('mouseenter', () => clearInterval(homeCarouselTimer));
  carousel.addEventListener('mouseleave', autoplay);

  setSlide(0);
  autoplay();
}

/* ─??─??─?? Auth Modal ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
let isLoginMode = true;

function openAuthModal(mode = 'login') {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  setAuthMode(mode);
  setTimeout(() => {
    const firstInput = modal.querySelector('input');
    if (firstInput) firstInput.focus();
  }, 50);
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  clearAuthErrors();
}

function setAuthMode(mode) {
  const nameField = document.getElementById('auth-name-field');
  const submitBtn = document.getElementById('auth-submit-btn');
  const errorMsg = document.getElementById('auth-error-msg');
  const modalTitle = document.getElementById('auth-modal-title');
  const toggleText = document.getElementById('auth-toggle-text');
  const toggleBtn = document.getElementById('auth-toggle-btn');

  isLoginMode = (mode === 'login');
  if (errorMsg) errorMsg.classList.add('hidden');

  if (isLoginMode) {
    if (modalTitle) modalTitle.setAttribute('data-i18n', 'auth.modalTitleLogin');
    if (submitBtn) submitBtn.setAttribute('data-i18n', 'auth.login');
    if (toggleText) toggleText.setAttribute('data-i18n', 'auth.noAccount');
    if (toggleBtn) toggleBtn.setAttribute('data-i18n', 'auth.registerLink');
    if (nameField) nameField.style.display = 'none';
    document.getElementById('auth-name')?.removeAttribute('required');
  } else {
    if (modalTitle) modalTitle.setAttribute('data-i18n', 'auth.modalTitleRegister');
    if (submitBtn) submitBtn.setAttribute('data-i18n', 'auth.register');
    if (toggleText) toggleText.setAttribute('data-i18n', 'auth.hasAccount');
    if (toggleBtn) toggleBtn.setAttribute('data-i18n', 'auth.loginLink');
    if (nameField) nameField.style.display = 'block';
    document.getElementById('auth-name')?.setAttribute('required', 'true');
  }

  if (typeof applyLangToDOM === 'function') {
    applyLangToDOM();
  }
  applyLangToDOM();
}

function clearAuthErrors() {
  document.querySelectorAll('.auth-error').forEach(el => { el.textContent = ''; el.classList.add('hidden'); });
}

function showAuthError(fieldId, msgKey) {
  const el = document.getElementById(fieldId);
  if (el) {
    el.textContent = t(`auth.errors.${msgKey}`);
    el.classList.remove('hidden');
  }
}

function updateAuthUI() {
  const user = getCurrentUser();
  const profileBtn = document.getElementById('nav-profile-btn');
  const logoutBtn = document.getElementById('nav-logout-btn');

  if (user) {
    if (profileBtn) {
      profileBtn.setAttribute('aria-label', `${t('nav.profile')} (${user.name})`);
      profileBtn.title = user.name;
      // Show real Google avatar if available
      if (user.picture) {
        profileBtn.innerHTML = `<img src="${user.picture}" alt="${user.name}" class="w-full h-full rounded-full object-cover" referrerpolicy="no-referrer" />`;
      } else {
        profileBtn.innerHTML = `<span class="material-symbols-outlined text-primary text-[28px] leading-none">account_circle</span>`;
      }
    }
    logoutBtn?.classList.remove('hidden');
    logoutBtn?.classList.add('flex');
  } else {
    if (profileBtn) {
      profileBtn.setAttribute('aria-label', t('nav.login'));
      profileBtn.title = t('nav.login');
      profileBtn.innerHTML = `<span class="material-symbols-outlined text-outline text-[28px] leading-none">account_circle</span>`;
    }
    logoutBtn?.classList.add('hidden');
    logoutBtn?.classList.remove('flex');
  }
}

function initAuthModal() {
  // Profile button → open modal if not signed in
  document.getElementById('nav-profile-btn')?.addEventListener('click', () => {
    if (!isAuthenticated()) openAuthModal('login');
  });

  // Close modal
  document.getElementById('auth-modal-close')?.addEventListener('click', closeAuthModal);
  document.getElementById('auth-modal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeAuthModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeAuthModal();
  });

  // Privacy Modal
  const privacyModal = document.getElementById('privacy-modal');
  const openPrivacy = () => {
    if (privacyModal) {
      privacyModal.classList.remove('hidden');
      privacyModal.setAttribute('aria-hidden', 'false');
    }
  };
  const closePrivacy = () => {
    if (privacyModal) {
      privacyModal.classList.add('hidden');
      privacyModal.setAttribute('aria-hidden', 'true');
    }
  };
  document.getElementById('privacy-link')?.addEventListener('click', openPrivacy);
  document.getElementById('privacy-modal-close')?.addEventListener('click', closePrivacy);
  privacyModal?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closePrivacy();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closePrivacy();
  });

  // Project Info Modal
  const projectInfoModal = document.getElementById('project-info-modal');
  const openProjectInfo = () => {
    if (projectInfoModal) {
      projectInfoModal.classList.remove('hidden');
      projectInfoModal.setAttribute('aria-hidden', 'false');
    }
  };
  const closeProjectInfo = () => {
    if (projectInfoModal) {
      projectInfoModal.classList.add('hidden');
      projectInfoModal.setAttribute('aria-hidden', 'true');
    }
  };
  document.getElementById('project-info-link')?.addEventListener('click', openProjectInfo);
  document.getElementById('project-info-close')?.addEventListener('click', closeProjectInfo);
  projectInfoModal?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeProjectInfo();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeProjectInfo();
  });

  // Logout
  document.getElementById('nav-logout-btn')?.addEventListener('click', async () => {
    await logoutUser();
    showToast(t('auth.success.loggedOut'), 'success');
  });

  // Boot Google Sign-In SDK and render button
  initGoogleAuth();

  // Email/Password Form Logic
  const emailForm = document.getElementById('auth-email-form');
  const toggleBtn = document.getElementById('auth-toggle-btn');
  const submitBtn = document.getElementById('auth-submit-btn');
  const errorMsg = document.getElementById('auth-error-msg');

  if (toggleBtn && emailForm) {
    toggleBtn.addEventListener('click', () => {
      setAuthMode(isLoginMode ? 'register' : 'login');
    });

    emailForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorMsg) errorMsg.classList.add('hidden');
      const email = document.getElementById('auth-email').value;
      const password = document.getElementById('auth-password').value;
      const name = document.getElementById('auth-name').value;

      submitBtn.disabled = true;
      submitBtn.style.opacity = '0.7';

      let result;
      if (isLoginMode) {
        result = await loginWithEmail(email, password);
      } else {
        result = await registerWithEmail(name, email, password);
      }

      submitBtn.disabled = false;
      submitBtn.style.opacity = '1';

      if (!result.success) {
        if (errorMsg) {
          errorMsg.classList.remove('hidden');
          switch (result.error) {
            case 'auth/invalid-credential':
              errorMsg.textContent = t('auth.errors.invalidCredential');
              break;
            case 'auth/email-already-in-use':
              errorMsg.textContent = t('auth.errors.emailExists');
              break;
            case 'auth/weak-password':
              errorMsg.textContent = t('auth.errors.passwordShort');
              break;
            default:
              errorMsg.textContent = t('auth.errors.invalidCredential') || ('Authentication error: ' + result.error);
          }
        }
      } else {
        emailForm.reset();
        // The onAuthChange listener will handle closing the modal and showing the toast
      }
    });
  }

  let initialAuthCheck = true;
  onAuthChange(async (user) => {
    if (user) {
      await syncUserDataFromCloud(user.sub);

      // Fetch live stats ONLY for logged-in users to prevent Lighthouse blocking
      getAllBeachStats().then(liveStats => {
        playas = playas.map(beach => {
          const stats = liveStats[beach.id];
          if (stats) {
            return { ...beach, rating: stats.rating, reviews: stats.reviews };
          }
          return beach;
        });
        window.playasData = playas;
        renderExploreCards(getFilteredSortedBeaches());
        if (currentBeachId) renderBeachDetail(currentBeachId);
      }).catch(e => console.warn("Failed to fetch live stats", e));

      // Apply synced preferences
      const syncedPrefs = getPrefs();
      applyTheme(syncedPrefs.theme || 'light');
      setLang(syncedPrefs.lang || 'es');
      applyLangToDOM();

      if (!initialAuthCheck) {
        closeAuthModal();
        const firstName = user.name ? user.name.split(' ')[0] : '';
        const welcomeMsg = getLang() === 'en'
          ? `Welcome back, ${firstName}! 👋`
          : `¡Bienvenido de vuelta, ${firstName}! 👋`;
        showToast(welcomeMsg, 'success');
      }
    }
    initialAuthCheck = false;
    updateAuthUI();
    // Re-render cards and favorites with new user context
    renderExploreCards(getFilteredSortedBeaches());
    initNearbySection();
    renderFavoritesSection();
    if (currentBeachId) {
      const favBtn = document.getElementById('beach-detail-fav-btn');
      if (favBtn) updateFavBtnState(favBtn, currentBeachId);
      const visBtn = document.getElementById('beach-detail-visited-btn');
      if (visBtn) updateVisitedBtnState(visBtn, currentBeachId);
    }
  });

  // Translate all newly created auth elements
  applyLangToDOM();
}

/* ─??─??─?? Accessibility ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initAccessibility() {
  const root = document.documentElement;
  const prefs = getPrefs();
  let currentFontSize = prefs.fontSize || 16;
  root.style.fontSize = `${currentFontSize}px`;

  const btnInc = document.getElementById('btn-font-inc');
  const btnDec = document.getElementById('btn-font-dec');

  if (btnInc) {
    btnInc.addEventListener('click', () => {
      if (currentFontSize < 24) {
        currentFontSize += 2;
        root.style.fontSize = `${currentFontSize}px`;
        savePrefs({ fontSize: currentFontSize }, getCurrentUser()?.sub);
      }
    });
  }

  if (btnDec) {
    btnDec.addEventListener('click', () => {
      if (currentFontSize > 12) {
        currentFontSize -= 2;
        root.style.fontSize = `${currentFontSize}px`;
        savePrefs({ fontSize: currentFontSize }, getCurrentUser()?.sub);
      }
    });
  }
}

/* ─??─??─?? Review form ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initReviewForm() {
  const form = document.getElementById('review-form');
  if (!form) return;

  // Star rating interaction
  const stars = form.querySelectorAll('[data-star]');
  let selectedRating = 0;
  stars.forEach(star => {
    star.addEventListener('click', () => {
      selectedRating = Number(star.dataset.star);
      stars.forEach((s, i) => {
        const icon = s.querySelector('svg');
        if (icon) {
          if (i < selectedRating) { icon.classList.add('fill-current'); icon.classList.remove('fill-transparent'); }
          else { icon.classList.add('fill-transparent'); icon.classList.remove('fill-current'); }
        }
      });
    });
    star.addEventListener('mouseenter', () => {
      const val = Number(star.dataset.star);
      stars.forEach((s, i) => {
        const icon = s.querySelector('svg');
        if (icon) {
          if (i < val) { icon.classList.add('fill-current'); icon.classList.remove('fill-transparent'); }
          else { icon.classList.add('fill-transparent'); icon.classList.remove('fill-current'); }
        }
      });
    });
    star.addEventListener('mouseleave', () => {
      stars.forEach((s, i) => {
        const icon = s.querySelector('svg');
        if (icon) {
          if (i < selectedRating) { icon.classList.add('fill-current'); icon.classList.remove('fill-transparent'); }
          else { icon.classList.add('fill-transparent'); icon.classList.remove('fill-current'); }
        }
      });
    });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const errorEl = document.getElementById('review-error');
    if (errorEl) errorEl.classList.add('hidden');

    if (!isAuthenticated()) {
      if (errorEl) { errorEl.textContent = t('review.errors.loginRequired'); errorEl.classList.remove('hidden'); }
      openAuthModal('login');
      return;
    }

    const text = form.querySelector('textarea')?.value || '';
    if (text.trim().length === 0) {
      if (errorEl) { errorEl.textContent = t('review.errors.textRequired'); errorEl.classList.remove('hidden'); }
      return;
    }
    if (!selectedRating) {
      if (errorEl) { errorEl.textContent = t('review.errors.ratingRequired'); errorEl.classList.remove('hidden'); }
      return;
    }

    const user = getCurrentUser();
    await saveReview(currentBeachId, { text: text.trim(), rating: selectedRating, author: user.name });
    form.reset();
    selectedRating = 0;
    stars.forEach(s => {
      const icon = s.querySelector('svg');
      if (icon) { icon.classList.add('fill-transparent'); icon.classList.remove('fill-current'); }
    });
    showToast(t('review.success'), 'success');
    renderLocalReviews(currentBeachId);
  });
}

/* ─??─??─?? Support Form ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initSupportForm() {
  const form = document.getElementById('support-form');
  if (!form) return;

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const name = document.getElementById('support-name')?.value || '';
    const lastname = document.getElementById('support-lastname')?.value || '';
    const email = document.getElementById('support-email')?.value || '';
    const subject = document.getElementById('support-subject')?.value || '';
    const message = document.getElementById('support-message')?.value || '';

    if (!name.trim() || !lastname.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      showToast(getLang() === 'en' ? 'Please fill in all fields.' : 'Por favor, rellena todos los campos.', 'error');
      return;
    }

    // Disable button to prevent double submits
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    try {
      await saveSupportMessage({
        name: name.trim(),
        lastname: lastname.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim()
      });
      showToast(t('support.success'), 'success');
      form.reset();
    } catch (err) {
      showToast(getLang() === 'en' ? 'Failed to send message. Please try again.' : 'Error al enviar el mensaje. Inténtalo de nuevo.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

/* ─??─??─?? Dark mode ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initDarkMode() {
  const prefs = getPrefs();
  const theme = prefs.theme || 'light';
  applyTheme(theme);

  document.getElementById('dark-mode-toggle')?.addEventListener('click', async () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    const user = getCurrentUser();
    await savePrefs({ theme: next }, user?.sub);
  });
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.querySelector('#dark-mode-toggle .material-symbols-outlined');
  if (icon) icon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
  const toggle = document.getElementById('dark-mode-toggle');
  if (toggle) toggle.setAttribute('aria-label', theme === 'dark' ? t('lightMode') : t('darkMode'));
  toggle?.setAttribute('title', theme === 'dark' ? t('lightMode') : t('darkMode'));
}

/* ─??─??─?? Language toggle ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initLangToggle() {
  document.getElementById('lang-toggle')?.addEventListener('click', async () => {
    const next = getLang() === 'es' ? 'en' : 'es';
    await setLang(next);
  });
}

/* ─??─??─?? Click delegation ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
function initClickDelegation() {
  document.addEventListener('click', e => {
    // Close beach modal
    if (e.target.closest('[data-close-beach]')) { closeBeachModal(); return; }

    // Favorite buttons
    const favBtn = e.target.closest('.fav-btn');
    if (favBtn) {
      const beachId = favBtn.dataset.beachId;
      if (beachId) { handleFavClick(beachId); return; }
    }

    // Visited buttons
    const visBtn = e.target.closest('.visited-btn');
    if (visBtn) {
      const beachId = visBtn.dataset.visitedBeachId;
      if (beachId) { handleVisitedClick(beachId); return; }
    }

    // Beach cards ➔ navigate
    const beachTarget = e.target.closest('[data-page="beach"][data-beach]');
    if (beachTarget && !e.target.closest('.fav-btn') && !e.target.closest('.visited-btn')) {
      navigate('beach', beachTarget.dataset.beach);
      return;
    }

    // Nav scroll targets
    const scrollTarget = e.target.closest('[data-scroll-target]');
    if (scrollTarget) {
      const page = scrollTarget.dataset.scrollTarget;
      if (SECTION_PAGES.has(page)) navigate(page);
    }
  });

  // Keyboard: Escape closes modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('beach-open')) closeBeachModal();
  });
}

/* ─??─??─?? Back button ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
window.addEventListener('popstate', e => {
  if (e.state?.page === 'beach' && e.state.beachId) {
    navigate(e.state.page, e.state.beachId, { pushHistory: false, smooth: false });
  } else if (e.state?.page && SECTION_PAGES.has(e.state.page)) {
    navigate(e.state.page, null, { pushHistory: false, smooth: false });
  } else {
    closeBeachModal({ pushHistory: false });
    resolveInitialRoute();
  }
});

/* ─??─??─?? Init ─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─??─?? */
document.addEventListener('DOMContentLoaded', async () => {
  // Load translations first
  await loadTranslations();
  initLang();
  applyLangToDOM();

  // Dispatch initial langChanged event so that non-module components like Leaflet Map update their popup translations!
  window.dispatchEvent(new Event('langChanged'));

  window.addEventListener('langChanged', () => {
    initFeaturedByRating();
    renderExploreCards(getFilteredSortedBeaches());
    renderFavoritesSection();
    initNearbySection();
    if (currentBeachId) {
      renderBeachDetail(currentBeachId);
    }
  });

  // Load data
  try {
    const [_, spots] = await Promise.all([loadPlayas(), loadFishingData()]);
    fishingSpots = spots || [];
  } catch (e) {
    console.warn('[Main] Error loading initial data:', e);
  }

  // Init UI
  initBeachCarousel();
  initHomeCarousel();
  initFeaturedByRating();
  renderExploreCards(getFilteredSortedBeaches());
  renderFavoritesSection();
  initExploreControls();
  initDesktopNavIndicator();
  initSectionReveal();
  initSectionScrollSpy();
  initClickDelegation();
  initAuthModal();
  updateAuthUI();
  initReviewForm();
  initSupportForm();
  initDarkMode();
  initLangToggle();
  initAccessibility();
  initNearbySection();
  // Initial route
  resolveInitialRoute();
});

