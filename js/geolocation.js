/* ============================================
   Mallorcalas — Geolocation Module
   js/geolocation.js
   Real GPS position + Haversine distance sorting
   ============================================ */

/**
 * Get user's current GPS position as a Promise
 * @returns {Promise<{lat: number, lng: number}>}
 */
export function getUserPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('geolocationNotSupported'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        if (err.code === 1) reject(new Error('denied'));
        else if (err.code === 2) reject(new Error('unavailable'));
        else reject(new Error('timeout'));
      },
      { timeout: 8000, maximumAge: 60000, enableHighAccuracy: false }
    );
  });
}

/**
 * Calculate Haversine distance between two coordinates in km
 * @param {number} lat1
 * @param {number} lng1
 * @param {number} lat2
 * @param {number} lng2
 * @returns {number} distance in km
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg) { return deg * Math.PI / 180; }

/**
 * Format distance for display
 * @param {number} km
 * @returns {string}
 */
export function formatDistance(km) {
  if (km < 1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(1)}km`;
}

/**
 * Sort beaches by real distance from user position
 * @param {Array} beaches
 * @param {{lat: number, lng: number}} userPos
 * @returns {Array} beaches with realDistance property, sorted ascending
 */
export function sortByRealDistance(beaches, userPos) {
  return beaches
    .map(beach => {
      const dist = (beach.lat && beach.lng)
        ? haversineKm(userPos.lat, userPos.lng, beach.lat, beach.lng)
        : 999;
      return { ...beach, realDistance: dist, realDistanceStr: formatDistance(dist) };
    })
    .sort((a, b) => a.realDistance - b.realDistance);
}
