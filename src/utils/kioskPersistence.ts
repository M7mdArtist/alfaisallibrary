import { User } from '../types';

const DB_NAME = 'faisal_kiosk_idb';
const DB_VERSION = 1;
const STORE_NAME = 'kiosk_meta';
const CACHE_NAME = 'faisal-kiosk-cache';
const CACHE_KEY = '/faisal_kiosk_session_token';

// Helper: Open IndexedDB
function openKioskDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Helper: Read/Write IndexedDB
async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openKioskDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(key: string, value: any): Promise<void> {
  try {
    const db = await openKioskDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore idb errors
  }
}

async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openKioskDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

// Cookie helpers
function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

function setCookie(name: string, value: string, days = 3650) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function deleteCookie(name: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

// CacheStorage helper (survives standard localStorage clear in modern browsers)
async function cacheGet(key: string): Promise<any | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(CACHE_NAME);
    const res = await cache.match(key);
    if (!res) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function cacheSet(key: string, value: any): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(CACHE_NAME);
    const res = new Response(JSON.stringify(value), {
      headers: { 'Content-Type': 'application/json' },
    });
    await cache.put(key, res);
  } catch {}
}

async function cacheDelete(key: string): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(CACHE_NAME);
    await cache.delete(key);
  } catch {}
}

// 1. Get or Generate Unique Persistent Kiosk Device ID
export async function getOrInitKioskDeviceId(): Promise<string> {
  // Check LocalStorage
  let id = localStorage.getItem('faisal_kiosk_device_id');
  if (id) return id;

  // Check Cookie
  id = getCookie('kiosk_device_id');
  if (id) {
    localStorage.setItem('faisal_kiosk_device_id', id);
    return id;
  }

  // Check IndexedDB
  id = await idbGet<string>('kiosk_device_id');
  if (id) {
    localStorage.setItem('faisal_kiosk_device_id', id);
    setCookie('kiosk_device_id', id);
    return id;
  }

  // Check CacheStorage
  const cachedMeta = await cacheGet(CACHE_KEY);
  if (cachedMeta?.deviceId) {
    id = cachedMeta.deviceId;
    localStorage.setItem('faisal_kiosk_device_id', id);
    setCookie('kiosk_device_id', id);
    await idbSet('kiosk_device_id', id);
    return id;
  }

  // Generate new UUID
  const newId = `KIOSK-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  localStorage.setItem('faisal_kiosk_device_id', newId);
  setCookie('kiosk_device_id', newId);
  await idbSet('kiosk_device_id', newId);
  await cacheSet(CACHE_KEY, { deviceId: newId });
  return newId;
}

// 2. Save Kiosk Session across ALL 5 storage mechanisms
export async function saveKioskSessionLocally(user: User, deviceId?: string): Promise<void> {
  const dId = deviceId || (await getOrInitKioskDeviceId());

  // 1. LocalStorage
  localStorage.setItem('faisal_library_user', JSON.stringify(user));
  localStorage.setItem('faisal_kiosk_device_id', dId);
  localStorage.setItem('faisal_kiosk_locked', 'true');

  // 2. SessionStorage
  try {
    sessionStorage.setItem('faisal_library_user', JSON.stringify(user));
    sessionStorage.setItem('faisal_kiosk_device_id', dId);
  } catch {}

  // 3. Cookie (10 years)
  setCookie('kiosk_device_id', dId);

  // 4. IndexedDB
  await idbSet('kiosk_user', user);
  await idbSet('kiosk_device_id', dId);
  await idbSet('kiosk_locked', true);

  // 5. CacheStorage
  await cacheSet(CACHE_KEY, { user, deviceId: dId, locked: true });
}

// 3. Clear Kiosk Session across ALL 5 storages (Supervisor Logout Only)
export async function clearKioskSessionLocally(): Promise<void> {
  // LocalStorage
  localStorage.removeItem('faisal_library_user');
  localStorage.removeItem('faisal_kiosk_device_id');
  localStorage.removeItem('faisal_kiosk_locked');

  // SessionStorage
  try {
    sessionStorage.removeItem('faisal_library_user');
    sessionStorage.removeItem('faisal_kiosk_device_id');
  } catch {}

  // Cookie
  deleteCookie('kiosk_device_id');

  // IndexedDB
  await idbDelete('kiosk_user');
  await idbDelete('kiosk_device_id');
  await idbDelete('kiosk_locked');

  // CacheStorage
  await cacheDelete(CACHE_KEY);
}

// 4. Restore Kiosk Session (Even if localStorage/cookies were completely cleared!)
export async function restoreKioskSession(): Promise<{ user: User | null; deviceId: string | null }> {
  let deviceId: string | null = null;
  let user: User | null = null;

  // Layer 1: Check localStorage
  const localUserStr = localStorage.getItem('faisal_library_user');
  if (localUserStr) {
    try {
      const parsed = JSON.parse(localUserStr);
      if (parsed && (parsed.is_search_only || parsed.role === 'search_only')) {
        user = parsed;
      }
    } catch {}
  }
  deviceId = localStorage.getItem('faisal_kiosk_device_id');

  // Layer 2: Check Cookie
  if (!deviceId) {
    deviceId = getCookie('kiosk_device_id');
  }

  // Layer 3: Check IndexedDB (Survives localStorage clearing)
  if (!user || !deviceId) {
    const idbUser = await idbGet<User>('kiosk_user');
    const idbDeviceId = await idbGet<string>('kiosk_device_id');
    if (idbUser && (idbUser.is_search_only || idbUser.role === 'search_only')) {
      user = idbUser;
    }
    if (!deviceId && idbDeviceId) {
      deviceId = idbDeviceId;
    }
  }

  // Layer 4: Check CacheStorage (Survives localStorage & cookie clearing)
  if (!user || !deviceId) {
    const cached = await cacheGet(CACHE_KEY);
    if (cached?.user && (cached.user.is_search_only || cached.user.role === 'search_only')) {
      user = cached.user;
    }
    if (!deviceId && cached?.deviceId) {
      deviceId = cached.deviceId;
    }
  }

  // Layer 5: Verify with Server API (Works even if ALL client storages were wiped via IP binding!)
  try {
    const headers: Record<string, string> = {};
    if (deviceId) headers['x-kiosk-device-id'] = deviceId;
    const res = await fetch(`/api/kiosk/status${deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : ''}`, {
      headers,
    });
    if (res.ok) {
      const data = await res.json();
      if (data.isKiosk && data.user) {
        user = data.user;
        deviceId = data.deviceId || deviceId;
        // Re-write back into all client storage layers!
        if (user && deviceId) {
          await saveKioskSessionLocally(user, deviceId);
        }
      }
    }
  } catch (e) {
    console.warn('[KioskPersistence] Server check failed (device might be offline):', e);
  }

  // If user was recovered from any offline layer, ensure re-persisted
  if (user && deviceId) {
    await saveKioskSessionLocally(user, deviceId);
  }

  return { user, deviceId };
}
