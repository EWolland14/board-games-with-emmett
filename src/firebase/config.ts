/**
 * Firebase & Named Firestore (`emmettboardgames-db`) Client Setup
 * ---------------------------------------------------------------
 * Reads public Firebase Web SDK config from EITHER:
 *   1. Vite build-time `.env.local` (`import.meta.env.VITE_FIREBASE_*`)
 *   2. Runtime Cloud Run env vars injected into `window.__SHELF_CONFIG__` by `server.mjs`
 *
 * Only public browser Firebase keys ever touch client code; security is enforced
 * server-side by `firestore.rules` on the named database `emmettboardgames-db`.
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export interface RuntimeShelfConfig {
  firebaseApiKey?: string;
  firebaseAuthDomain?: string;
  firebaseProjectId?: string;
  firebaseStorageBucket?: string;
  firebaseMessagingSenderId?: string;
  firebaseAppId?: string;
  firestoreDatabaseId?: string;
  ownerEmail?: string;
}

declare global {
  interface Window {
    __SHELF_CONFIG__?: RuntimeShelfConfig;
  }
}

function runtimeCfg(): RuntimeShelfConfig {
  if (typeof window !== 'undefined' && window.__SHELF_CONFIG__) {
    return window.__SHELF_CONFIG__;
  }
  return {};
}

export const FIRESTORE_DATABASE_ID =
  runtimeCfg().firestoreDatabaseId ||
  import.meta.env.VITE_FIRESTORE_DATABASE_ID ||
  'emmettboardgames-db';

export const OWNER_EMAIL = (
  runtimeCfg().ownerEmail ||
  import.meta.env.VITE_OWNER_EMAIL ||
  'emmettwolland@gmail.com'
).toLowerCase();

function getFirebaseWebConfig() {
  const rt = runtimeCfg();
  return {
    apiKey: rt.firebaseApiKey || import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: rt.firebaseAuthDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: rt.firebaseProjectId || import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: rt.firebaseStorageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId:
      rt.firebaseMessagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: rt.firebaseAppId || import.meta.env.VITE_FIREBASE_APP_ID || '',
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseWebConfig();
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  databaseId: string;
} | null {
  if (!isFirebaseConfigured()) return null;

  if (!cachedApp) {
    cachedApp = getApps()[0] ?? initializeApp(getFirebaseWebConfig());
    cachedAuth = getAuth(cachedApp);
    // Persist sessions in localStorage so returning accounts auto-login cleanly
    setPersistence(cachedAuth, browserLocalPersistence).catch(() => {});
    // Explicitly target the named Firestore database `emmettboardgames-db`
    cachedDb = getFirestore(cachedApp, FIRESTORE_DATABASE_ID);
  }

  return {
    app: cachedApp,
    auth: cachedAuth!,
    db: cachedDb!,
    databaseId: FIRESTORE_DATABASE_ID,
  };
}
