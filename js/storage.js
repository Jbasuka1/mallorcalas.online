/* ============================================
   Mallorcalas — Storage Module
   js/storage.js
   Firebase Firestore for persistence + localStorage for cache/prefs
   ============================================ */

let fbCache = null;
async function getFirebase() {
  if (!fbCache) fbCache = await import('./firebase-config.js');
  return fbCache;
}

const PREFIX = 'mallorcalas_';

/* ─── LocalStorage Helpers (for cache and prefs) ─── */
export function getItem(key, defaultValue = null) {
  try {
    const val = localStorage.getItem(PREFIX + key);
    return val !== null ? JSON.parse(val) : defaultValue;
  } catch (e) {
    return defaultValue;
  }
}

export function setItem(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {}
}

export function removeItem(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch (e) {}
}

/* ─── User Favorites (Firestore synced with LocalCache) ─── */

function favKey(userId) {
  return userId ? `favorites_${userId}` : 'favorites_guest';
}

/**
 * Fetch user data (favorites and prefs) from Firestore and cache locally
 */
export async function syncUserDataFromCloud(userId) {
  if (!userId) return;
  try {
    const { db, doc, getDoc } = await getFirebase();
    const docRef = doc(db, 'users', userId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data.favorites) {
        setItem(favKey(userId), data.favorites);
      }
      if (data.visited) {
        setItem(visitedKey(userId), data.visited);
      }
      if (data.prefs) {
        const currentLocal = getItem('prefs', {});
        setItem('prefs', { ...currentLocal, ...data.prefs });
      }
    }
  } catch (e) {
    console.error("Error syncing user data", e);
  }
}

export function getFavoriteIds(userId) {
  return getItem(favKey(userId), []);
}

export async function toggleFavoriteId(beachId, userId) {
  if (!userId) {
    // Guest mode
    const ids = getFavoriteIds();
    const index = ids.indexOf(beachId);
    let isFav = false;
    if (index === -1) { ids.push(beachId); isFav = true; }
    else { ids.splice(index, 1); isFav = false; }
    setItem(favKey(), ids);
    return isFav;
  }

  // Authenticated user
  const ids = getFavoriteIds(userId);
  const index = ids.indexOf(beachId);
  let isFav = false;
  if (index === -1) {
    ids.push(beachId);
    isFav = true;
  } else {
    ids.splice(index, 1);
    isFav = false;
  }
  
  // Optimistic UI update
  setItem(favKey(userId), ids);

  // Sync to Firestore
  try {
    const { db, doc, setDoc } = await getFirebase();
    const docRef = doc(db, 'users', userId);
    await setDoc(docRef, { favorites: ids }, { merge: true });
  } catch (error) {
    console.error("Error updating favorite in Firestore", error);
  }

  return isFav;
}

export function isFavorite(beachId, userId) {
  return getFavoriteIds(userId).includes(beachId);
}

export function clearUserFavorites(userId) {
  if (userId) removeItem(favKey(userId));
}

/* 📍 User Visited Beaches (Firestore synced with LocalCache) */

function visitedKey(userId) {
  return userId ? `visited_${userId}` : 'visited_guest';
}

export function getVisitedIds(userId) {
  return getItem(visitedKey(userId), []);
}

export async function toggleVisitedId(beachId, userId) {
  if (!userId) {
    // Guest mode
    const ids = getVisitedIds();
    const index = ids.indexOf(beachId);
    let isVis = false;
    if (index === -1) { ids.push(beachId); isVis = true; }
    else { ids.splice(index, 1); isVis = false; }
    setItem(visitedKey(), ids);
    return isVis;
  }

  // Authenticated user
  const ids = getVisitedIds(userId);
  const index = ids.indexOf(beachId);
  let isVis = false;
  if (index === -1) {
    ids.push(beachId);
    isVis = true;
  } else {
    ids.splice(index, 1);
    isVis = false;
  }
  
  // Save locally
  setItem(visitedKey(userId), ids);

  // Sync to Firestore
  try {
    const { db, doc, setDoc } = await getFirebase();
    const docRef = doc(db, 'users', userId);
    await setDoc(docRef, { visited: ids }, { merge: true });
  } catch (error) {
    console.error("Error updating visited in Firestore", error);
  }

  return isVis;
}

export function isVisited(beachId, userId) {
  return getVisitedIds(userId).includes(beachId);
}

export function clearUserVisited(userId) {
  if (userId) removeItem(visitedKey(userId));
}

/* ─── User Preferences (Local) ────────── */
export async function savePrefs(prefs, userId = null) {
  const current = getItem('prefs', {});
  const merged = { ...current, ...prefs };
  setItem('prefs', merged);

  if (userId) {
    try {
      const { db, doc, setDoc } = await getFirebase();
      const docRef = doc(db, 'users', userId);
      await setDoc(docRef, { prefs: merged }, { merge: true });
    } catch (e) {
      console.error("Error saving prefs to Firestore", e);
    }
  }
}

export function getPrefs() {
  return getItem('prefs', { theme: 'light', lang: 'es' });
}

/* ─── Recently Viewed (Local) ─────────── */
export function addRecentlyViewed(beachId) {
  const list = getItem('recently_viewed', []);
  const filtered = list.filter(id => id !== beachId);
  filtered.unshift(beachId);
  setItem('recently_viewed', filtered.slice(0, 5));
}

export function getRecentlyViewed() {
  return getItem('recently_viewed', []);
}

/* ─── Reviews (Firestore) ─────────────── */

export async function saveReview(beachId, review) {
  try {
    const { db, collection, addDoc } = await getFirebase();
    const reviewsRef = collection(db, 'reviews');
    await addDoc(reviewsRef, {
      ...review,
      beachId: beachId,
      date: new Date().toISOString(),
      timestamp: Date.now()
    });
  } catch (e) {
    console.error("Error saving review to Firestore", e);
  }
}

export async function getReviews(beachId) {
  try {
    const { db, collection, query, where, getDocs } = await getFirebase();
    const q = query(
      collection(db, 'reviews'), 
      where("beachId", "==", beachId)
    );
    const querySnapshot = await getDocs(q);
    const reviews = [];
    querySnapshot.forEach((doc) => {
      reviews.push({ id: doc.id, ...doc.data() });
    });
    // Sort by timestamp descending
    reviews.sort((a, b) => b.timestamp - a.timestamp);
    return reviews;
  } catch (e) {
    console.error("Error getting reviews from Firestore", e);
    // Fallback to old localStorage reviews if offline/error
    const oldReviews = getItem('reviews', {});
    return oldReviews[beachId] || [];
  }
}

export async function getAllBeachStats() {
  try {
    const { db, collection, query, getDocs } = await getFirebase();
    const q = query(collection(db, 'reviews'));
    const querySnapshot = await getDocs(q);
    const stats = {};
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      const bId = data.beachId;
      if (bId && data.rating) {
        if (!stats[bId]) stats[bId] = { sum: 0, count: 0 };
        stats[bId].sum += data.rating;
        stats[bId].count += 1;
      }
    });
    const result = {};
    for (const [bId, s] of Object.entries(stats)) {
      result[bId] = {
        rating: Number((s.sum / s.count).toFixed(1)),
        reviews: s.count
      };
    }
    return result;
  } catch (e) {
    console.error("Error getting all reviews stats", e);
    return {};
  }
}

/**
 * Save support form messages to Firestore
 * @param {Object} messageData 
 * @returns {Promise<void>}
 */
export async function saveSupportMessage(messageData) {
  try {
    const { db, collection, addDoc } = await getFirebase();
    const supportRef = collection(db, 'support');
    await addDoc(supportRef, {
      ...messageData,
      timestamp: new Date() // Stores as native Firestore Timestamp (legible calendar date & queryable!)
    });
  } catch (e) {
    console.error("Error saving support message to Firestore", e);
    throw e;
  }
}
