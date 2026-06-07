/* ============================================
   Mallorcalas — External API Module
   js/api.js
   Open-Meteo weather API + external data loading
   ============================================ */

import { t } from './i18n.js';

/**
 * Fetch real weather for a beach using Open-Meteo API (no key needed)
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<Object>} weather data
 */
export async function fetchWeatherForBeach(lat, lng) {
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weathercode,windspeed_10m,precipitation&daily=sunset&wind_speed_unit=kmh&timezone=Europe%2FMadrid`;
  const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lng}&current=wave_height`;

  try {
    const [wRes, mRes] = await Promise.all([
      fetch(weatherUrl, { signal: AbortSignal.timeout(6000) }),
      fetch(marineUrl, { signal: AbortSignal.timeout(6000) }).catch(() => null)
    ]);
    
    if (!wRes.ok) throw new Error(`HTTP ${wRes.status}`);
    const data = await wRes.json();
    
    let waveHeight = null;
    if (mRes && mRes.ok) {
        const mData = await mRes.json();
        if (mData.current && typeof mData.current.wave_height === 'number') {
            waveHeight = mData.current.wave_height.toFixed(1);
        }
    }

    const sunsetISO = data.daily?.sunset?.[0];
    const sunset = sunsetISO ? sunsetISO.split('T')[1] : null;

    return {
      temperature: Math.round(data.current.temperature_2m),
      windspeed: Math.round(data.current.windspeed_10m),
      weathercode: data.current.weathercode,
      precipitation: data.current.precipitation,
      description: getWeatherDescription(data.current.weathercode),
      sunset: sunset,
      waveHeight: waveHeight
    };
  } catch (e) {
    console.warn('[API] Weather fetch failed:', e.message);
    return null;
  }
}

/**
 * Map WMO weather codes to Spanish descriptions
 * @param {number} code
 * @returns {string}
 */
function getWeatherDescription(code) {
  if (code === 0) return t('weather.clear') || 'Despejado ☀️';
  if (code <= 2) return t('weather.partlyCloudy') || 'Parcialmente nublado 🌤️';
  if (code <= 3) return t('weather.cloudy') || 'Nublado ☁️';
  if (code <= 49) return t('weather.fog') || 'Niebla 🌫️';
  if (code <= 59) return t('weather.drizzle') || 'Llovizna 🌦️';
  if (code <= 69) return t('weather.rain') || 'Lluvia 🌧️';
  if (code <= 79) return t('weather.snow') || 'Nieve ❄️';
  if (code <= 82) return t('weather.showers') || 'Chubascos 🌦️';
  if (code <= 99) return t('weather.thunderstorm') || 'Tormenta ⛈️';
  return t('weather.variable') || 'Variable 🌤️';
}

