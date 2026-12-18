// Local artwork storage. Saved works stay in this browser (IndexedDB), so the
// user does not need to download files to keep their drawings.

const DB_NAME = 'aircanvas';
const DB_VERSION = 1;
const STORE_NAME = 'artworks';

let dbPromise = null;

function openDB() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('This browser does not support local artwork storage.'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error('Could not open local artwork storage.'));
      request.onblocked = () =>
        reject(new Error('Local artwork storage is blocked by another browser tab.'));
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Local storage request failed.'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Local storage transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('Local storage transaction was aborted.'));
  });
}

export function newArtworkId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `art-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function listArtworks() {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const items = await requestResult(tx.objectStore(STORE_NAME).getAll());
  return [...(items || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function getArtwork(id) {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const item = await requestResult(tx.objectStore(STORE_NAME).get(id));
  return item || null;
}

export async function saveArtwork(artwork) {
  const db = await openDB();
  const existing = await getArtwork(artwork.id);
  const now = Date.now();
  const name = (artwork.name || '').trim() || 'Untitled Canvas';
  const record = {
    ...artwork,
    name,
    strokes: Array.isArray(artwork.strokes) ? artwork.strokes : [],
    createdAt: existing?.createdAt ?? artwork.createdAt ?? now,
    updatedAt: now,
  };
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).put(record);
  await transactionDone(tx);
  return record;
}

export async function renameArtwork(id, name) {
  const existing = await getArtwork(id);
  if (!existing) throw new Error('Artwork not found.');
  const record = {
    ...existing,
    name: (name || '').trim() || 'Untitled Canvas',
    updatedAt: Date.now(),
  };
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).put(record);
  await transactionDone(tx);
  return record;
}

export async function deleteArtwork(id) {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  tx.objectStore(STORE_NAME).delete(id);
  await transactionDone(tx);
}
