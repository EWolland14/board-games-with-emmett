/**
 * IndexedDB Offline Image Cache
 * -----------------------------
 * Stores:
 *   1. `covers`: resized grid thumbnail (max 380px) + full detail copy (max 1200px) keyed by gameId
 *   2. `play_photos`: compressed optional photos attached to logged PlaySessions
 */

const DB_NAME = 'emmetts_shelf_images_v1';
const DB_VERSION = 2;
const COVERS_STORE = 'covers';
const PHOTOS_STORE = 'play_photos';

export interface StoredCoverRecord {
  gameId: string;
  thumbDataUrl: string;
  fullDataUrl: string;
  updatedAt: string;
}

export interface StoredPhotoRecord {
  id: string;
  dataUrl: string;
  createdAt: string;
}

function openImageDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COVERS_STORE)) {
        db.createObjectStore(COVERS_STORE, { keyPath: 'gameId' });
      }
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
        db.createObjectStore(PHOTOS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function resizeImageToDataUrl(
  blob: Blob,
  maxDimension: number,
  quality: number
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.drawImage(img, 0, 0, width, height);

    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function saveCoverBlob(
  gameId: string,
  blob: Blob
): Promise<StoredCoverRecord> {
  const [thumbDataUrl, fullDataUrl] = await Promise.all([
    resizeImageToDataUrl(blob, 380, 0.82),
    resizeImageToDataUrl(blob, 1200, 0.88),
  ]);

  const record: StoredCoverRecord = {
    gameId,
    thumbDataUrl,
    fullDataUrl,
    updatedAt: new Date().toISOString(),
  };

  const db = await openImageDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(COVERS_STORE, 'readwrite');
    tx.objectStore(COVERS_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function fetchAndCacheCoverUrl(
  gameId: string,
  url: string
): Promise<StoredCoverRecord> {
  let blob: Blob | null = null;
  try {
    const proxied = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
    if (proxied.ok) {
      const contentType = proxied.headers.get('content-type') || '';
      if (contentType.startsWith('image/')) {
        blob = await proxied.blob();
      }
    }
  } catch {
    // Fallback below
  }

  if (!blob) {
    const direct = await fetch(url);
    if (!direct.ok) throw new Error(`Image fetch failed (${direct.status})`);
    blob = await direct.blob();
  }

  return saveCoverBlob(gameId, blob);
}

export async function getCoverRecord(gameId: string): Promise<StoredCoverRecord | null> {
  try {
    const db = await openImageDb();
    const record = await new Promise<StoredCoverRecord | null>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readonly');
      const req = tx.objectStore(COVERS_STORE).get(gameId);
      req.onsuccess = () => resolve((req.result as StoredCoverRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function getAllCoverThumbnails(): Promise<Record<string, string>> {
  try {
    const db = await openImageDb();
    const map = await new Promise<Record<string, string>>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readonly');
      const req = tx.objectStore(COVERS_STORE).getAll();
      req.onsuccess = () => {
        const result: Record<string, string> = {};
        for (const rec of req.result as StoredCoverRecord[]) {
          result[rec.gameId] = rec.thumbDataUrl;
        }
        resolve(result);
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return map;
  } catch {
    return {};
  }
}

export async function deleteCoverRecord(gameId: string): Promise<void> {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVERS_STORE, 'readwrite');
      tx.objectStore(COVERS_STORE).delete(gameId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}

export async function savePlayPhotoBlob(blob: Blob): Promise<StoredPhotoRecord> {
  const dataUrl = await resizeImageToDataUrl(blob, 960, 0.82);
  const record: StoredPhotoRecord = {
    id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dataUrl,
    createdAt: new Date().toISOString(),
  };

  const db = await openImageDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PHOTOS_STORE, 'readwrite');
    tx.objectStore(PHOTOS_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return record;
}

export async function getAllPlayPhotos(): Promise<Record<string, string>> {
  try {
    const db = await openImageDb();
    const map = await new Promise<Record<string, string>>((resolve, reject) => {
      const tx = db.transaction(PHOTOS_STORE, 'readonly');
      const req = tx.objectStore(PHOTOS_STORE).getAll();
      req.onsuccess = () => {
        const out: Record<string, string> = {};
        for (const rec of req.result as StoredPhotoRecord[]) {
          out[rec.id] = rec.dataUrl;
        }
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
    db.close();
    return map;
  } catch {
    return {};
  }
}

export async function clearAllCoverRecords(): Promise<void> {
  try {
    const db = await openImageDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([COVERS_STORE, PHOTOS_STORE], 'readwrite');
      tx.objectStore(COVERS_STORE).clear();
      tx.objectStore(PHOTOS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal
  }
}
