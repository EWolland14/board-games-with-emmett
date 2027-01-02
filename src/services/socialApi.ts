/**
 * Client Bridge for Shared Server Social API (`/api/social`)
 * ----------------------------------------------------------
 * Syncs public user accounts, friend requests, drag rankings, polls, Want to Play,
 * Haven't Played Yet stars, Lounge comments, and Community Play Photos with the
 * running server (local Vite dev OR Cloud Run `server.mjs`) so newly created
 * accounts appear immediately for Emmett and friends to send friend requests!
 */

import type {
  ChatMessage,
  CommunityPlayPhoto,
  Friendship,
  GameNightPoll,
  UnplayedMark,
  UserGameRanking,
  UserProfile,
  WantToPlayEntry,
} from '../types/models';

export interface ServerSocialState {
  users: UserProfile[];
  friendships: Friendship[];
  rankings: UserGameRanking[];
  polls: GameNightPoll[];
  wantToPlay: WantToPlayEntry[];
  unplayedMarks: UnplayedMark[];
  comments: ChatMessage[];
  communityPlayPhotos: CommunityPlayPhoto[];
}

export async function fetchServerSocialState(): Promise<ServerSocialState | null> {
  try {
    const resp = await fetch('/api/social', { cache: 'no-cache' });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Partial<ServerSocialState>;
    return {
      users: Array.isArray(data.users) ? data.users : [],
      friendships: Array.isArray(data.friendships) ? data.friendships : [],
      rankings: Array.isArray(data.rankings) ? data.rankings : [],
      polls: Array.isArray(data.polls) ? data.polls : [],
      wantToPlay: Array.isArray(data.wantToPlay) ? data.wantToPlay : [],
      unplayedMarks: Array.isArray(data.unplayedMarks) ? data.unplayedMarks : [],
      comments: Array.isArray(data.comments) ? data.comments : [],
      communityPlayPhotos: Array.isArray(data.communityPlayPhotos)
        ? data.communityPlayPhotos
        : [],
    };
  } catch {
    return null;
  }
}

async function postSocial(path: string, body: unknown): Promise<void> {
  try {
    await fetch(`/api/social/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // Non-fatal in offline mode
  }
}

async function deleteSocial(path: string): Promise<void> {
  try {
    await fetch(`/api/social/${path}`, { method: 'DELETE' });
  } catch {
    // Non-fatal in offline mode
  }
}

export const serverUpsertUser = (user: UserProfile) => postSocial('user', user);
export const serverDeleteUser = (userId: string) =>
  deleteSocial(`user/${encodeURIComponent(userId)}`);

export const serverUpsertFriendship = (f: Friendship) => postSocial('friendship', f);
export const serverDeleteFriendship = (id: string) =>
  deleteSocial(`friendship/${encodeURIComponent(id)}`);

export const serverUpsertRanking = (r: UserGameRanking) => postSocial('ranking', r);

export const serverUpsertPoll = (p: GameNightPoll) => postSocial('poll', p);
export const serverDeletePoll = (id: string) =>
  deleteSocial(`poll/${encodeURIComponent(id)}`);

export const serverSetWant = (w: WantToPlayEntry, want: boolean) =>
  want ? postSocial('want', w) : deleteSocial(`want/${encodeURIComponent(w.id)}`);

export const serverSetUnplayed = (m: UnplayedMark, isUnplayed: boolean) =>
  isUnplayed ? postSocial('unplayed', m) : deleteSocial(`unplayed/${encodeURIComponent(m.id)}`);

export const serverUpsertComment = (c: ChatMessage) => postSocial('comment', c);

export const serverSaveTablePhoto = (p: CommunityPlayPhoto) => postSocial('table-photo', p);
export const serverDeleteTablePhoto = (id: string) =>
  deleteSocial(`table-photo/${encodeURIComponent(id)}`);
