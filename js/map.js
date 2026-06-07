/* ============================================
   Mallorcalas — Interactive Map Module
   js/map.js
   Leaflet.js + OpenStreetMap — no API key needed
   ============================================ */

/**
 * Initialize the interactive Leaflet map with beach markers
 * @param {Array} playas - array of beach objects with lat/lng
 * @param {Function} onMarkerClick - callback when a marker is clicked
 */
export function initInteractiveMap(playas, onMarkerClick) {
  const container = document.getElementById('leaflet-map');
  if (!container) return;

  // Mallorca center coordinates
  const MALLORCA_CENTER = [39.6953, 3.0176];
  const ZOOM_LEVEL = 9;

  // Init Leaflet map
  const map = L.map('leaflet-map', {
    center: MALLORCA_CENTER,
    zoom: ZOOM_LEVEL,
    zoomControl: true,
    scrollWheelZoom: false, // prevent accidental scroll-zoom
  });

  // OpenStreetMap tile layer (free, no API key)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    maxZoom: 18,
  }).addTo(map);

  // Enable scroll zoom only on click/focus
  container.addEventListener('click', () => map.scrollWheelZoom.enable());
  container.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());

  // Custom marker icon
  function createBeachIcon(sustrato) {
    const colors = {
      'arena_fina': '#005e97',
      'conchas_coral': '#005e97',
      'piedras': '#6b7c8d',
      'rocosa': '#6b7c8d'
    };
    const color = colors[sustrato] || '#005e97';

    return L.divIcon({
      className: 'beach-map-marker',
      html: `
        <div class="marker-pin" style="background:${color}">
          <span class="marker-icon">🏖️</span>
        </div>
        <div class="marker-shadow"></div>
      `,
      iconSize: [36, 44],
      iconAnchor: [18, 44],
      popupAnchor: [0, -46],
    });
  }

  // Difficulty badge color
  function difficultyBadge(access) {
    const a = (access || '').toLowerCase();
    if (a.includes('facil')) return { text: 'Fácil', color: '#10b981' };
    if (a.includes('dificil')) return { text: 'Difícil', color: '#ef4444' };
    return { text: 'Media', color: '#f59e0b' };
  }

  // Feature icons map
  const featureIcons = {
    parking:    '🅿️',
    restaurante: '🍽️',
    accesible:  '♿',
  };

  // Add a marker for each beach
  const markers = [];
  playas.forEach(beach => {
    if (!beach.lat || !beach.lng) return;

    const diff = difficultyBadge(beach.access);
    const feats = (beach.features || [])
      .filter(f => featureIcons[f])
      .map(f => `<span title="${f}">${featureIcons[f]}</span>`)
      .join(' ');

    const stars = Math.round(beach.rating || 0);
    const starsHTML = '★'.repeat(stars) + '☆'.repeat(5 - stars);

    const popupHTML = `
      <div class="map-popup">
        <div class="map-popup-img">
          <img src="${beach.thumbImg || beach.img || './media/img/playas/cala-mondrago/1-thumb.webp'}"
               alt="${beach.name}"
               onerror="this.onerror=null; this.src='./media/img/playas/cala-mondrago/1.webp'"/>
          <div class="map-popup-badge" style="background:${diff.color}">${diff.text}</div>
        </div>
        <div class="map-popup-body">
          <h3 class="map-popup-title">${beach.name}</h3>
          <p class="map-popup-region">${beach.region} · ${beach.zone || ''}</p>
          <div class="map-popup-rating">
            <span class="map-popup-stars">${starsHTML}</span>
            <span class="map-popup-score">${beach.rating}</span>
            <span class="map-popup-reviews">(${beach.reviews} reseñas)</span>
          </div>
          <div class="map-popup-type">
            <span class="map-popup-chip" data-i18n="explore.filters.sustratos.${beach.sustrato}">${t(`beach.sustratos.${beach.sustrato}`) || beach.sustrato || '—'}</span>
            ${feats ? `<span class="map-popup-features">${feats}</span>` : ''}
          </div>
          <p class="map-popup-desc">${(beach.description || '').slice(0, 90)}…</p>
          <button class="map-popup-btn" data-beach-id="${beach.id}">
            Ver detalle →
          </button>
        </div>
      </div>
    `;

    const marker = L.marker([beach.lat, beach.lng], {
      icon: createBeachIcon(beach.sustrato),
      title: beach.name,
      alt: beach.name,
    });

    const popup = L.popup({
      maxWidth: 280,
      minWidth: 240,
      className: 'leaflet-beach-popup',
      closeButton: true,
    }).setContent(popupHTML);

    marker.bindPopup(popup);

    // Open detail on popup button click
    marker.on('popupopen', () => {
      setTimeout(() => {
        const btn = document.querySelector(`.map-popup-btn[data-beach-id="${beach.id}"]`);
        btn?.addEventListener('click', () => {
          map.closePopup();
          if (onMarkerClick) onMarkerClick(beach.id);
        });
      }, 50);
    });

    marker.addTo(map);
    markers.push({ marker, beach });
  });

  // Fit map to all markers
  if (markers.length) {
    const group = L.featureGroup(markers.map(m => m.marker));
    map.fitBounds(group.getBounds().pad(0.15), { maxZoom: 9 });
  }

  // Legend
  const legend = L.control({ position: 'bottomright' });
  legend.onAdd = () => {
    const div = L.DomUtil.create('div', 'map-legend');
    div.innerHTML = `
      <div class="map-legend-inner">
        <p class="map-legend-title">Tipo de cala</p>
        <div class="map-legend-item"><span class="map-legend-dot" style="background:#005e97"></span>Arena</div>
        <div class="map-legend-item"><span class="map-legend-dot" style="background:#6b7c8d"></span>Rocosa</div>
        <p class="map-legend-title" style="margin-top:0.5rem">Dificultad</p>
        <div class="map-legend-item"><span class="map-legend-dot" style="background:#10b981"></span>Fácil</div>
        <div class="map-legend-item"><span class="map-legend-dot" style="background:#f59e0b"></span>Media</div>
        <div class="map-legend-item"><span class="map-legend-dot" style="background:#ef4444"></span>Difícil</div>
      </div>
    `;
    return div;
  };
  legend.addTo(map);

  // User location button
  const locBtn = L.control({ position: 'topleft' });
  locBtn.onAdd = () => {
    const btn = L.DomUtil.create('button', 'map-locate-btn');
    btn.innerHTML = '📍';
    btn.title = 'Mi ubicación';
    btn.setAttribute('aria-label', 'Mostrar mi ubicación en el mapa');
    btn.onclick = () => {
      if (!navigator.geolocation) return;
      btn.innerHTML = '⏳';
      navigator.geolocation.getCurrentPosition(
        pos => {
          const { latitude: lat, longitude: lng } = pos.coords;
          L.circleMarker([lat, lng], {
            radius: 10,
            fillColor: '#005e97',
            color: '#fff',
            weight: 3,
            fillOpacity: 0.9,
          }).addTo(map).bindPopup('📍 Estás aquí').openPopup();
          map.setView([lat, lng], 12);
          btn.innerHTML = '📍';
        },
        () => { btn.innerHTML = '📍'; }
      );
    };
    return btn;
  };
  locBtn.addTo(map);

  return map;
}
