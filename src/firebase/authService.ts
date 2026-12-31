/**
 * Google Sign-In & Auto-Login Session Helpers
 * -------------------------------------------
 * Uses Firebase Auth (`GoogleAuthProvider` + `browserLocalPersistence`) when
 * Firebase Web keys are configured, and cleanly bridges into `UserProfile`
 * with strict owner detection (`OWNER_EMAIL`).
 */

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseServices, isFirebaseConfigured, OWNER_EMAIL } from './config';
import type { UserProfile } from '../types/models';

const AVATAR_COLORS = ['#2D5A43', '#B85D3B', '#3E5C76', '#8C5E8A', '#C87D28', '#2B7A78'];

function deriveUsernameFromGoogle(email: string | null, displayName: string | null): string {
  const base = (email ? email.split('@')[0] : displayName || 'player')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  if (base.length >= 3) return base.slice(0, 20);
  return `player_${Math.random().toString(36).slice(2, 6)}`;
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}

export function firebaseUserToProfile(
  fbUser: FirebaseUser,
  existingUsers: UserProfile[]
): UserProfile {
  const owner = isOwnerEmail(fbUser.email);
  if (owner) {
    const existingOwner = existingUsers.find((u) => u.role === 'owner');
    if (existingOwner) {
      return {
        ...existingOwner,
        displayName: fbUser.displayName || existingOwner.displayName,
        avatarUrl: fbUser.photoURL || existingOwner.avatarUrl,
        emailVerified: true,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  const existingById = existingUsers.find((u) => u.id === `google-${fbUser.uid}`);
  if (existingById) {
    return {
      ...existingById,
      displayName: fbUser.displayName || existingById.displayName,
      avatarUrl: fbUser.photoURL || existingById.avatarUrl,
      emailVerified: true,
      updatedAt: new Date().toISOString(),
    };
  }

  let candidate = deriveUsernameFromGoogle(fbUser.email, fbUser.displayName);
  const taken = new Set(existingUsers.map((u) => u.username.toLowerCase()));
  if (taken.has(candidate.toLowerCase())) {
    candidate = `${candidate.slice(0, 15)}_${fbUser.uid.slice(0, 4).toLowerCase()}`;
  }

  const now = new Date().toISOString();
  return {
    id: owner ? 'user-emmett' : `google-${fbUser.uid}`,
    username: owner ? 'emmett' : candidate,
    displayName: fbUser.displayName || candidate,
    avatarUrl: fbUser.photoURL || null,
    avatarColor: AVATAR_COLORS[existingUsers.length % AVATAR_COLORS.length],
    bio: '',
    favoriteGameIds: [],
    location: '',
    isPrivate: false,
    role: owner ? 'owner' : 'member',
    emailVerified: fbUser.emailVerified || true,
    acceptedGuidelinesAt: null,
    banned: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function signInWithGooglePopup(): Promise<{
  ok: boolean;
  user?: FirebaseUser;
  error?: string;
}> {
  const services = getFirebaseServices();
  if (!services) {
    return { ok: false, error: 'FIREBASE_NOT_CONFIGURED' };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(services.auth, provider);
    return { ok: true, user: result.user };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
    if (msg.includes('popup-closed-by-user')) {
      return { ok: false, error: 'Sign-in popup was closed before completing.' };
    }
    if (msg.includes('unauthorized-domain')) {
      return {
        ok: false,
        error:
          'Add this domain to Firebase Console → Authentication → Settings → Authorized domains.',
      };
    }
    return { ok: false, error: msg };
  }
}

export function subscribeToFirebaseAuth(
  callback: (user: FirebaseUser | null) => void
): () => void {
  if (!isFirebaseConfigured()) {
    return () => {};
  }
  const services = getFirebaseServices();
  if (!services) return () => {};
  return onAuthStateChanged(services.auth, callback);
}

export async function signOutFirebase(): Promise<void> {
  const services = getFirebaseServices();
  if (!services) return;
  try {
    await firebaseSignOut(services.auth);
  } catch {
    // Ignore sign-out errors
  }
}
