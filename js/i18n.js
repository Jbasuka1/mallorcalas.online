/* ============================================
   Mallorcalas — i18n Module (i18next)
   js/i18n.js
   ============================================ */

import { getPrefs, savePrefs } from './storage.js';
import { getCurrentUser } from './auth.js';

let isInitialized = false;

/**
 * Load translations and initialize i18next
 */
export async function loadTranslations() {
  return new Promise((resolve) => {
    const prefs = getPrefs();
    const initialLang = prefs.lang || 'es';

    i18next
      .use(i18nextHttpBackend)
      .init({
        lng: initialLang,
        fallbackLng: 'en',
        backend: {
          loadPath: './locales/{{lng}}.json',
        }
      }, function(err, t) {
        if (err) console.error('[i18n] Error loading translations', err);
        isInitialized = true;
        document.documentElement.lang = initialLang;
        updateLangUI(initialLang);
        applyLangToDOM();
        resolve();
      });
  });
}

/**
 * Empty wrapper (handled in loadTranslations now)
 */
export function initLang() {
  if (isInitialized) {
    applyLangToDOM();
  }
}

/**
 * Switch to a different language and update the DOM
 * @param {'es'|'en'} lang
 */
export async function setLang(lang) {
  if (lang !== 'es' && lang !== 'en') return;
  
  await i18next.changeLanguage(lang);
  document.documentElement.lang = lang;
  updateLangUI(lang);
  applyLangToDOM();
  
  const user = getCurrentUser();
  await savePrefs({ lang }, user?.sub);
  
  // Dispatch event so other components (like nav indicator) can recalculate
  window.dispatchEvent(new Event('langChanged'));
}

/**
 * Get current language code
 * @returns {'es'|'en'}
 */
export function getLang() {
  return i18next.language || 'es';
}

/**
 * Translate a dot-notation key (wrapper for i18next.t)
 * @param {string} key
 * @param {Object} [vars]
 * @returns {string}
 */
export function t(key, vars = {}) {
  return i18next.t(key, vars);
}

/**
 * Apply translations to all elements with data-i18n attribute
 */
export function applyLangToDOM() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key.includes('[placeholder]')) {
      const actualKey = key.replace('[placeholder]', '');
      el.setAttribute('placeholder', i18next.t(actualKey));
    } else {
      // For elements with HTML inside, this might override it.
      // But standard i18next sets text/html based on logic. We'll use innerText or textContent.
      el.innerHTML = i18next.t(key);
    }
  });

  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    el.setAttribute('aria-label', i18next.t(el.dataset.i18nAria));
  });

  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    el.setAttribute('title', i18next.t(el.dataset.i18nTitle));
  });
}

/**
 * Update lang toggle button appearance
 */
function updateLangUI(lang) {
  const langToggle = document.getElementById('lang-toggle');
  if (langToggle) {
    langToggle.textContent = lang === 'es' ? 'EN' : 'ES';
    langToggle.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a Español');
    langToggle.setAttribute('title', lang === 'es' ? 'Switch to English' : 'Cambiar a Español');
  }
}
