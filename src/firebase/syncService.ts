/**
 * Live Multi-Device Firestore Sync (`emmettboardgames-db`)
 * --------------------------------------------------------
 * When Firebase Web keys (`VITE_FIREBASE_*`) are configured, subscribes in real
 * time via `onSnapshot` to shared collections:
 *   - `users` (member profiles)
 *   - `comments` (Lounge & game discussion threads)
 *   - `polls` (Game Night voting polls)
 *   - `want_to_play` ("Want to Play" interest badges)
 *   - `table_photos` (community "Photos of Us Playing" metadata + image URLs)
 *   - `plays` (shared play session history)
 *
 * When Firebase is not configured, every helper is a safe no-op and the app
 * runs smoothly in Local Mode (localStorage + IndexedDB + local server).
 */

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseServices, isFirebaseConfigured } from './config';
import type {
  ChatMessage,
  CommunityPlayPhoto,
  Friendship,
  GameNightPoll,
  PlaySession,
  UnplayedMark,
  UserGameRanking,
  UserProfile,
  WantToPlayEntry,
} from '../types/models';

export interface LiveSyncCallbacks {
  onUsers: (users: UserProfile[]) => void;
  onComments: (comments: ChatMessage[]) => void;
  onPolls: (polls: GameNightPoll[]) => void;
  onWantToPlay: (entries: WantToPlayEntry[]) => void;
  onFriendships: (friendships: Friendship[]) => void;
  onRankings: (rankings: UserGameRanking[]) => void;
  onUnplayedMarks: (marks: UnplayedMark[]) => void;
  onTablePhotos: (
    photos: CommunityPlayPhoto[],
    inlineImageMap: Record<string, string>
  ) => void;
  onPlays: (plays: PlaySession[]) => void;
  onStatusChange?: (status: 'offline' | 'connecting' | 'live' | 'error', detail?: string) => void;
}

export function subscribeLiveCloudSync(callbacks: LiveSyncCallbacks): () => void {
  if (!isFirebaseConfigured()) {
    callbacks.onStatusChange?.('offline', 'Local browser storage');
    return () => {};
  }

  const services = getFirebaseServices();
  if (!services) {
    callbacks.onStatusChange?.('offline', 'Local browser storage');
    return () => {};
  }

  const { db } = services;
  const unsubs: Unsubscribe[] = [];
  callbacks.onStatusChange?.('connecting', `Connecting to ${services.databaseId}…`);

  const handleErr = (label: string) => (err: Error) => {
    console.warn(`[LiveSync:${label}]`, err.message);
    callbacks.onStatusChange?.('error', err.message);
  };

  unsubs.push(
    onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }));
        if (list.length > 0) callbacks.onUsers(list);
        callbacks.onStatusChange?.('live', `Synced with ${services.databaseId}`);
      },
      handleErr('users')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'comments'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        callbacks.onComments(list);
      },
      handleErr('comments')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'polls'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<GameNightPoll, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        callbacks.onPolls(list);
      },
      handleErr('polls')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'want_to_play'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WantToPlayEntry, 'id'>),
        }));
        callbacks.onWantToPlay(list);
      },
      handleErr('want_to_play')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'table_photos'),
      (snap) => {
        const photos: CommunityPlayPhoto[] = [];
        const inlineMap: Record<string, string> = {};
        for (const d of snap.docs) {
          const data = d.data() as Omit<CommunityPlayPhoto, 'id'> & { inlineDataUrl?: string };
          photos.push({
            id: d.id,
            gameId: data.gameId,
            userId: data.userId ?? null,
            authorName: data.authorName || 'Player',
            caption: data.caption || '',
            createdAt: data.createdAt || new Date().toISOString(),
            serverUrl: data.serverUrl ?? null,
          });
          if (data.inlineDataUrl) {
            inlineMap[d.id] = data.inlineDataUrl;
          }
        }
        photos.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        callbacks.onTablePhotos(photos, inlineMap);
      },
      handleErr('table_photos')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'plays'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PlaySession, 'id'>) }))
          .sort((a, b) => b.date.localeCompare(a.date));
        callbacks.onPlays(list);
      },
      handleErr('plays')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'friendships'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Friendship, 'id'>),
        }));
        callbacks.onFriendships(list);
      },
      handleErr('friendships')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'rankings'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          userId: d.id,
          ...(d.data() as Omit<UserGameRanking, 'userId'>),
        }));
        callbacks.onRankings(list);
      },
      handleErr('rankings')
    )
  );

  unsubs.push(
    onSnapshot(
      collection(db, 'unplayed_marks'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UnplayedMark, 'id'>),
        }));
        callbacks.onUnplayedMarks(list);
      },
      handleErr('unplayed_marks')
    )
  );

  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

/* ---------- Best-Effort Cloud Write Mirrors (Safe No-Ops in Local Mode) ---------- */

export async function cloudUpsertUser(user: UserProfile): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'users', user.id), user, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] user write skipped:', err);
  }
}

export async function cloudUpsertComment(msg: ChatMessage): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'comments', msg.id), msg, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] comment write skipped:', err);
  }
}

export async function cloudUpsertPoll(poll: GameNightPoll): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'polls', poll.id), poll, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] poll write skipped:', err);
  }
}

export async function cloudVotePoll(pollId: string, userId: string, gameId: string): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await updateDoc(doc(s.db, 'polls', pollId), { [`votes.${userId}`]: gameId });
  } catch (err) {
    console.warn('[LiveSync] poll vote skipped:', err);
  }
}

export async function cloudDeletePoll(pollId: string): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await deleteDoc(doc(s.db, 'polls', pollId));
  } catch (err) {
    console.warn('[LiveSync] poll delete skipped:', err);
  }
}

export async function cloudSetWantToPlay(
  entry: WantToPlayEntry,
  want: boolean
): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    if (want) {
      await setDoc(doc(s.db, 'want_to_play', entry.id), entry);
    } else {
      await deleteDoc(doc(s.db, 'want_to_play', entry.id));
    }
  } catch (err) {
    console.warn('[LiveSync] want_to_play skipped:', err);
  }
}

export async function cloudSaveTablePhoto(
  photo: CommunityPlayPhoto,
  dataUrl: string
): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    // Store compressed dataUrl directly if under ~650KB Firestore document limit
    const inlineDataUrl = dataUrl.length < 650_000 ? dataUrl : undefined;
    await setDoc(doc(s.db, 'table_photos', photo.id), {
      ...photo,
      ...(inlineDataUrl ? { inlineDataUrl } : {}),
    });
  } catch (err) {
    console.warn('[LiveSync] table_photo write skipped:', err);
  }
}

export async function cloudDeleteTablePhoto(photoId: string): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await deleteDoc(doc(s.db, 'table_photos', photoId));
  } catch (err) {
    console.warn('[LiveSync] table_photo delete skipped:', err);
  }
}

export async function cloudUpsertPlay(play: PlaySession): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'plays', play.id), play, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] play write skipped:', err);
  }
}

export async function cloudDeletePlay(playId: string): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await deleteDoc(doc(s.db, 'plays', playId));
  } catch (err) {
    console.warn('[LiveSync] play delete skipped:', err);
  }
}

export async function cloudUpsertFriendship(friendship: Friendship): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'friendships', friendship.id), friendship, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] friendship write skipped:', err);
  }
}

export async function cloudDeleteFriendship(friendshipId: string): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await deleteDoc(doc(s.db, 'friendships', friendshipId));
  } catch (err) {
    console.warn('[LiveSync] friendship delete skipped:', err);
  }
}

export async function cloudUpsertRanking(ranking: UserGameRanking): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    await setDoc(doc(s.db, 'rankings', ranking.userId), ranking, { merge: true });
  } catch (err) {
    console.warn('[LiveSync] ranking write skipped:', err);
  }
}

export async function cloudSetUnplayedMark(
  mark: UnplayedMark,
  isUnplayed: boolean
): Promise<void> {
  const s = getFirebaseServices();
  if (!s) return;
  try {
    if (isUnplayed) {
      await setDoc(doc(s.db, 'unplayed_marks', mark.id), mark);
    } else {
      await deleteDoc(doc(s.db, 'unplayed_marks', mark.id));
    }
  } catch (err) {
    console.warn('[LiveSync] unplayed_mark skipped:', err);
  }
}
