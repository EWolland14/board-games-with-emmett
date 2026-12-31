/**
 * Firebase & Named Firestore (`emmettboardgames-db`) Client Setup
 * ---------------------------------------------------------------
 * All Firebase web keys are loaded from `.env.local` (never committed).
 * Only public browser Firebase keys (`VITE_FIREBASE_*`) are ever read here;
 * admin/service-account credentials never touch client code.
 *
 * When `.env.local` is not configured, the app runs seamlessly in Local Mode
 * (localStorage + IndexedDB + interactive Owner/Member/Visitor preview).
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const FIRESTORE_DATABASE_ID =
  import.meta.env.VITE_FIRESTORE_DATABASE_ID || 'emmettboardgames-db';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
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
    cachedApp = getApps()[0] ?? initializeApp(firebaseConfig);
    cachedAuth = getAuth(cachedApp);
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
