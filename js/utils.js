/* ============================================
   Mallorcalas — Utility Functions
   js/utils.js
   ============================================ */

/**
 * Format a numeric rating to one decimal place string.
 * @param {number} rating
 * @returns {string}
 */
export function formatRating(rating) {
  return Number(rating).toFixed(1);
}

/**
 * Format a review count with locale separators.
 * @param {number} count
 * @returns {string}
 */
export function formatReviews(count) {
  return count.toLocaleString('es-ES');
}

/**
 * Debounce a function call.
 * @param {Function} fn
 * @param {number} delay - milliseconds
 * @returns {Function}
 */
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Capitalize the first letter of a string.
 * @param {string} str
 * @returns {string}
 */
export function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Filter beaches by a search query against name, region, zone, type.
 * @param {Array} beaches
 * @param {string} query
 * @returns {Array}
 */
export function filterBeaches(beaches, query) {
  const q = query.toLowerCase().trim();
  if (!q) return beaches;
  return beaches.filter(b =>
    b.name.toLowerCase().includes(q) ||
    b.region.toLowerCase().includes(q) ||
    (b.zone || '').toLowerCase().includes(q) ||
    (b.type || '').toLowerCase().includes(q) ||
    (b.badge || '').toLowerCase().includes(q)
  );
}

/**
 * Sort beaches by field ascending or descending.
 * @param {Array} beaches
 * @param {'rating'|'distance'|'name'} field
 * @returns {Array}
 */
export function sortBeaches(beaches, field) {
  return [...beaches].sort((a, b) => {
    if (field === 'rating') return b.rating - a.rating;
    if (field === 'distance') {
      // Use realDistance if available (from geolocation), else parse static distance string
      const da = a.realDistance ?? parseFloat(a.distance) ?? 999;
      const db = b.realDistance ?? parseFloat(b.distance) ?? 999;
      return da - db;
    }
    return a.name.localeCompare(b.name, 'es');
  });
}

/**
 * Toggle a favorite status on a beach object (immutable).
 * @param {Object} beach
 * @returns {Object}
 */
export function toggleFavorite(beach) {
  return { ...beach, isFavorite: !beach.isFavorite };
}

/**
 * Return only beaches marked as favorite.
 * @param {Array} beaches
 * @returns {Array}
 */
export function getFavorites(beaches) {
  return beaches.filter(b => b.isFavorite);
}

/**
 * Get current time string in HH:MM format.
 * @returns {string}
 */
export function getCurrentTime() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Calculate Haversine distance between two coordinates in km
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number}
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg) { return deg * Math.PI / 180; }

/**
 * Sanitize a string for safe DOM insertion (prevent XSS)
 * @param {string} str
 * @returns {string}
 */
export function sanitizeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Format a date as a relative time string in Spanish
 * @param {string|Date} date
 * @returns {string}
 */
export function formatRelativeTime(date) {
  const now = new Date();
  const then = new Date(date);
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return 'hace un momento';
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} minutos`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} horas`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} días`;
  return then.toLocaleDateString('es-ES');
}

/**
 * Generate star rating HTML
 * @param {number} rating - 1 to 5
 * @returns {string} HTML string of star icons
 */
export function generateStarsHTML(rating) {
  return Array.from({ length: 5 }, (_, i) => {
    const filled = i < Math.floor(rating);
    const fillClass = filled ? 'fill-current' : 'fill-transparent';
    return `<svg viewBox="0 0 24 24" class="w-4 h-4 text-amber-400 stroke-current ${fillClass}" stroke-width="2" stroke-linejoin="round"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>`;
  }).join('');
}

/**
 * Apply active filter styles to buttons
 * @param {NodeList|Array} buttons
 * @param {Element} activeBtn
 */
export function setActiveButton(buttons, activeBtn) {
  buttons.forEach(btn => {
    btn.classList.remove('bg-white', 'text-primary', 'shadow-sm', 'bg-primary', 'text-white');
    btn.classList.add('text-on-surface-variant');
  });
  activeBtn.classList.remove('text-on-surface-variant');
  activeBtn.classList.add('bg-white', 'text-primary', 'shadow-sm');
}
