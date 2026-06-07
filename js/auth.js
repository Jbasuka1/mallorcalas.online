/* ============================================
   Mallorcalas — Authentication Module
   js/auth.js
   Firebase Authentication — Google Sign-In (Lazy Loaded)
   ============================================ */

let fbCache = null;
async function getFirebase() {
  if (!fbCache) fbCache = await import('./firebase-config.js');
  return fbCache;
}

let currentUser = null;
let authListeners = [];
let isAuthListenerStarted = false;

// 1. Instant UI rendering: read cached session if it exists
try {
  const cachedUser = localStorage.getItem('mallorcalas_auth_session');
  if (cachedUser) {
    currentUser = JSON.parse(cachedUser);
  }
} catch (e) {}

// 2. Start the real listener to sync state with Google Auth
async function startAuthListener() {
  if (isAuthListenerStarted) return;
  isAuthListenerStarted = true;
  
  try {
    const { auth, onAuthStateChanged } = await getFirebase();
    onAuthStateChanged(auth, (user) => {
      if (user) {
        currentUser = {
          sub: user.uid,
          name: user.displayName || user.email.split('@')[0],
          email: user.email,
          picture: user.photoURL,
        };
        localStorage.setItem('mallorcalas_auth_session', JSON.stringify(currentUser));
      } else {
        currentUser = null;
        localStorage.removeItem('mallorcalas_auth_session');
      }
      authListeners.forEach(fn => fn(currentUser));
    });
  } catch (e) {
    console.error("Error starting Auth listener", e);
  }
}

/* ─── Public API ─────────────────────────── */

export function getCurrentUser() {
  return currentUser;
}

export function isAuthenticated() {
  return currentUser !== null;
}

export async function logoutUser() {
  try {
    const { auth, signOut } = await getFirebase();
    await signOut(auth);
    console.info('[Auth] Firebase user signed out');
    currentUser = null;
    localStorage.removeItem('mallorcalas_auth_session');
    authListeners.forEach(fn => fn(null));
  } catch (error) {
    console.error('[Auth] Logout error', error);
  }
}

/**
 * Register a listener for auth state changes (e.g., page load restore session)
 */
export function onAuthChange(callback) {
  authListeners.push(callback);
  
  // Fire immediately with cached state for zero-latency UI updates
  callback(currentUser);

  // If the user might be logged in (we have a cache), OR they explicitly 
  // interacted with auth before, start the heavy Firebase listener in the background
  if (currentUser || sessionStorage.getItem('auth_check_forced')) {
    startAuthListener();
  }
}

export function initGoogleAuth(onSuccess) {
  const btnContainer = document.getElementById('google-signin-btn');
  if (btnContainer) {
    btnContainer.innerHTML = '';
    const btn = document.createElement('button');
    btn.className = 'w-full py-3 px-4 border border-outline-variant rounded-full flex items-center justify-center gap-3 hover:bg-black/5 dark:hover:bg-white/10 transition-colors font-semibold text-on-surface';
    btn.innerHTML = `<img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" class="w-5 h-5" alt="Google"> <span data-i18n="auth.continueWithGoogle">Continuar con Google</span>`;
    
    btn.addEventListener('click', async () => {
      try {
        sessionStorage.setItem('auth_check_forced', '1');
        const { auth, GoogleAuthProvider, signInWithPopup } = await getFirebase();
        const provider = new GoogleAuthProvider();
        const result = await signInWithPopup(auth, provider);
        const user = result.user;
        const userData = {
          sub: user.uid,
          name: user.displayName,
          email: user.email,
          picture: user.photoURL,
        };
        currentUser = userData;
        localStorage.setItem('mallorcalas_auth_session', JSON.stringify(currentUser));
        startAuthListener(); // Ensure global sync
        if (onSuccess) onSuccess(userData);
      } catch (error) {
        console.error("Error signing in with Firebase", error);
      }
    });

    btnContainer.appendChild(btn);
  }
}

export async function loginWithEmail(email, password, onSuccess) {
  try {
    sessionStorage.setItem('auth_check_forced', '1');
    const { auth, signInWithEmailAndPassword } = await getFirebase();
    const result = await signInWithEmailAndPassword(auth, email, password);
    const user = result.user;
    const userData = {
      sub: user.uid,
      name: user.displayName || user.email.split('@')[0],
      email: user.email,
      picture: user.photoURL,
    };
    currentUser = userData;
    localStorage.setItem('mallorcalas_auth_session', JSON.stringify(currentUser));
    startAuthListener();
    if (onSuccess) onSuccess(userData);
    return { success: true };
  } catch (error) {
    console.error("Error signing in with Email", error);
    return { success: false, error: error.code };
  }
}

export async function registerWithEmail(name, email, password, onSuccess) {
  try {
    sessionStorage.setItem('auth_check_forced', '1');
    const { auth, createUserWithEmailAndPassword } = await getFirebase();
    const result = await createUserWithEmailAndPassword(auth, email, password);
    const user = result.user;
    const userData = {
      sub: user.uid,
      name: name || user.email.split('@')[0],
      email: user.email,
      picture: user.photoURL,
    };
    currentUser = userData;
    localStorage.setItem('mallorcalas_auth_session', JSON.stringify(currentUser));
    startAuthListener();
    if (onSuccess) onSuccess(userData);
    return { success: true };
  } catch (error) {
    console.error("Error registering with Email", error);
    return { success: false, error: error.code };
  }
}
