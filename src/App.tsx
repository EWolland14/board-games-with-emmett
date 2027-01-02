import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  BookMarked,
  Check,
  CheckCircle2,
  ClipboardList,
  Dices,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  Sun,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivePage,
  AppSettings,
  AuditLogEntry,
  ChatMessage,
  CommunityPlayPhoto,
  Friendship,
  Game,
  GameNightPoll,
  ModerationReport,
  PlaySession,
  Player,
  ReportStatus,
  ShelfDatabase,
  UnplayedMark,
  UserGameRanking,
  WantToPlayEntry,
} from './types/models';
import { loadDatabase, saveAuthSession, saveDatabase } from './storage/localStore';
import {
  firebaseUserToProfile,
  signOutFirebase,
  subscribeToFirebaseAuth,
} from './firebase/authService';
import {
  cloudDeleteFriendship,
  cloudDeletePlay,
  cloudDeletePoll,
  cloudDeleteTablePhoto,
  cloudSaveTablePhoto,
  cloudSetUnplayedMark,
  cloudSetWantToPlay,
  cloudUpsertComment,
  cloudUpsertFriendship,
  cloudUpsertPlay,
  cloudUpsertPoll,
  cloudUpsertRanking,
  cloudUpsertUser,
  cloudVotePoll,
  subscribeLiveCloudSync,
} from './firebase/syncService';
import {
  fetchServerSocialState,
  serverDeleteFriendship,
  serverDeletePoll,
  serverDeleteTablePhoto,
  serverDeleteUser,
  serverSaveTablePhoto,
  serverSetUnplayed,
  serverSetWant,
  serverUpsertComment,
  serverUpsertFriendship,
  serverUpsertPoll,
  serverUpsertRanking,
  serverUpsertUser,
} from './services/socialApi';
import {
  getDeviceNotifPermission,
  loadSeenNotifKeys,
  markNotifKeysSeen,
  requestDeviceNotifPermission,
  sendDeviceNotification,
  type DeviceNotifPermission,
} from './services/deviceNotifications';
import {
  clearAllCoverRecords,
  deleteCoverRecord,
  deletePlayPhotoBlob,
  getAllCoverThumbnails,
  getAllGameplayPhotos,
  getAllPlayPhotos,
  isSupportedImageFile,
  saveCoverBlob,
  saveGameplayBlob,
  savePlayPhotoBlob,
} from './storage/imageStore';
import { createSampleDatabase } from './data/sampleData';
import { LibraryView } from './components/LibraryView';
import { GameDetailView } from './components/GameDetailView';
import { GameFormModal } from './components/GameFormModal';
import { LogPlayView } from './components/LogPlayView';
import { StatsDashboardView } from './components/StatsDashboardView';
import { ChatThreadSection } from './components/ChatThreadSection';
import { ProfileView } from './components/ProfileView';
import { ModerationView } from './components/ModerationView';
import { SettingsView } from './components/SettingsView';
import { AuthModal } from './components/AuthModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { TonightPickerModal } from './components/TonightPickerModal';
import { LoungePollSection } from './components/LoungePollSection';
import { FriendsView } from './components/FriendsView';

export function App() {
  const [db, setDb] = useState<ShelfDatabase>(() => loadDatabase());
  const [activePage, setActivePage] = useState<ActivePage>('library');
  const [returnPage, setReturnPage] = useState<ActivePage>('library');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [logPlayGameId, setLogPlayGameId] = useState<string | null>(null);

  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [gameplayPhotos, setGameplayPhotos] = useState<Record<string, string>>({});
  const [playPhotos, setPlayPhotos] = useState<Record<string, string>>({});

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [tonightPickerOpen, setTonightPickerOpen] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{
    state: 'offline' | 'connecting' | 'live' | 'error';
    detail?: string;
  }>({ state: 'offline', detail: 'Local browser storage' });
  const [authOpen, setAuthOpen] = useState<boolean>(() => {
    if (db.activeUserId) return false;
    try {
      return !sessionStorage.getItem('emmett_shelf_welcome_dismissed');
    } catch {
      return true;
    }
  });
  const [isWelcomeAuthPrompt, setIsWelcomeAuthPrompt] = useState<boolean>(() => !db.activeUserId);

  // Confirmations
  const [pendingDeleteGame, setPendingDeleteGame] = useState<Game | null>(null);
  const [pendingDeletePlay, setPendingDeletePlay] = useState<PlaySession | null>(null);
  const [pendingDeletePlayer, setPendingDeletePlayer] = useState<Player | null>(null);
  const [pendingResetData, setPendingResetData] = useState(false);
  const [pendingDeleteAccount, setPendingDeleteAccount] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [deviceNotifPermission, setDeviceNotifPermission] = useState<DeviceNotifPermission>(() =>
    getDeviceNotifPermission()
  );
  const [liveFriendAlert, setLiveFriendAlert] = useState<{
    friendshipId: string;
    senderName: string;
    senderUsername: string;
    kind: 'incoming' | 'accepted';
  } | null>(null);
  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', db.settings.theme);
  }, [db.settings.theme]);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  useEffect(() => {
    getAllCoverThumbnails().then(setThumbs);
    getAllGameplayPhotos().then(setGameplayPhotos);
    getAllPlayPhotos().then(setPlayPhotos);
  }, []);

  // Auto-login returning Firebase / Google Sign-In sessions automatically
  useEffect(() => {
    const unsub = subscribeToFirebaseAuth((fbUser) => {
      if (!fbUser) return;
      setDb((prev) => {
        const profile = firebaseUserToProfile(fbUser, prev.users);
        cloudUpsertUser(profile);
        serverUpsertUser(profile);
        const exists = prev.users.some((u) => u.id === profile.id);
        const nextUsers = exists
          ? prev.users.map((u) => (u.id === profile.id ? profile : u))
          : [...prev.users, profile];
        saveAuthSession(profile.id);
        return { ...prev, users: nextUsers, activeUserId: profile.id };
      });
      setAuthOpen(false);
      setIsWelcomeAuthPrompt(false);
    });
    return unsub;
  }, []);

  // Pull & merge shared server social state (accounts, friend requests, rankings, polls, chat)
  const syncFromServerSocial = async () => {
    const remote = await fetchServerSocialState();
    if (!remote) return;
    setDb((prev) => {
      const mergeById = <T extends { id: string }>(local: T[], incoming: T[]) => {
        const map = new Map(local.map((x) => [x.id, x]));
        for (const item of incoming) map.set(item.id, item);
        return Array.from(map.values());
      };
      const rankMap = new Map((prev.rankings ?? []).map((r) => [r.userId, r]));
      for (const r of remote.rankings) rankMap.set(r.userId, r);

      return {
        ...prev,
        users: mergeById(prev.users, remote.users),
        friendships: remote.friendships.length > 0 ? remote.friendships : prev.friendships ?? [],
        rankings: Array.from(rankMap.values()),
        polls: remote.polls.length > 0 ? remote.polls : prev.polls ?? [],
        wantToPlay: mergeById(prev.wantToPlay ?? [], remote.wantToPlay),
        unplayedMarks: mergeById(prev.unplayedMarks ?? [], remote.unplayedMarks),
        comments: mergeById(prev.comments ?? [], remote.comments).sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        ),
        communityPlayPhotos: mergeById(
          prev.communityPlayPhotos ?? [],
          remote.communityPlayPhotos
        ).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      };
    });
  };

  useEffect(() => {
    // Ensure owner profile & any locally created accounts are registered in the server directory
    for (const u of db.users) {
      serverUpsertUser(u);
    }
    syncFromServerSocial();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromServerSocial();
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activePage === 'friends' || activePage === 'lounge') {
      syncFromServerSocial();
    }
  }, [activePage]);

  // Live Multi-Device Firestore Sync (auto-activates when VITE_FIREBASE_* keys are configured)
  useEffect(() => {
    return subscribeLiveCloudSync({
      onStatusChange: (state, detail) => setCloudSyncStatus({ state, detail }),
      onUsers: (cloudUsers) =>
        setDb((prev) => {
          const byId = new Map(prev.users.map((u) => [u.id, u]));
          for (const u of cloudUsers) byId.set(u.id, u);
          return { ...prev, users: Array.from(byId.values()) };
        }),
      onComments: (cloudComments) =>
        setDb((prev) => ({ ...prev, comments: cloudComments })),
      onPolls: (cloudPolls) =>
        setDb((prev) => ({ ...prev, polls: cloudPolls })),
      onWantToPlay: (cloudWants) =>
        setDb((prev) => ({ ...prev, wantToPlay: cloudWants })),
      onFriendships: (cloudFriendships) =>
        setDb((prev) => ({ ...prev, friendships: cloudFriendships })),
      onRankings: (cloudRankings) =>
        setDb((prev) => ({ ...prev, rankings: cloudRankings })),
      onUnplayedMarks: (cloudMarks) =>
        setDb((prev) => ({ ...prev, unplayedMarks: cloudMarks })),
      onTablePhotos: (cloudPhotos, inlineMap) => {
        if (Object.keys(inlineMap).length > 0) {
          setPlayPhotos((prev) => ({ ...prev, ...inlineMap }));
        }
        setDb((prev) => ({ ...prev, communityPlayPhotos: cloudPhotos }));
      },
      onPlays: (cloudPlays) =>
        setDb((prev) => ({ ...prev, plays: cloudPlays })),
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteGame) setPendingDeleteGame(null);
        else if (pendingDeletePlay) setPendingDeletePlay(null);
        else if (pendingDeletePlayer) setPendingDeletePlayer(null);
        else if (pendingResetData) setPendingResetData(false);
        else if (pendingDeleteAccount) setPendingDeleteAccount(false);
        else if (tonightPickerOpen) setTonightPickerOpen(false);
        else if (authOpen) setAuthOpen(false);
        else if (formOpen) setFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pendingDeleteGame,
    pendingDeletePlay,
    pendingDeletePlayer,
    pendingResetData,
    pendingDeleteAccount,
    tonightPickerOpen,
    authOpen,
    formOpen,
  ]);

  const currentUser = useMemo(
    () => (db.activeUserId ? db.users.find((u) => u.id === db.activeUserId) ?? null : null),
    [db.users, db.activeUserId]
  );

  const isOwner = currentUser?.role === 'owner';

  const ownedCount = useMemo(
    () => db.games.filter((g) => g.status === 'owned').length,
    [db.games]
  );

  const selectedGame = useMemo(
    () => (selectedGameId ? db.games.find((g) => g.id === selectedGameId) ?? null : null),
    [db.games, selectedGameId]
  );

  const viewedProfile = useMemo(() => {
    const targetId = selectedProfileId || currentUser?.id || db.users[0]?.id;
    return db.users.find((u) => u.id === targetId) ?? null;
  }, [db.users, selectedProfileId, currentUser]);

  const appendAudit = (
    prev: ShelfDatabase,
    action: AuditLogEntry['action'],
    targetId: string,
    summary: string
  ): AuditLogEntry[] => {
    if (!currentUser || currentUser.role !== 'owner') return prev.auditLogs;
    return [
      {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ownerId: currentUser.id,
        action,
        targetId,
        summary,
        createdAt: new Date().toISOString(),
      },
      ...prev.auditLogs,
    ];
  };

  /* ---------- Navigation ---------- */
  const openGameDetail = (gameId: string) => {
    if (activePage !== 'detail') setReturnPage(activePage);
    setSelectedGameId(gameId);
    setActivePage('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProfile = (userId: string) => {
    if (activePage !== 'profile') setReturnPage(activePage);
    setSelectedProfileId(userId);
    setActivePage('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Shelf CRUD (Owner Only) ---------- */
  const openAddModal = () => {
    if (!isOwner) {
      showToast('Only the shelf owner can add or edit games.');
      return;
    }
    setEditingGame(null);
    setFormOpen(true);
  };

  const openEditModal = (game: Game) => {
    if (!isOwner) return;
    setEditingGame(game);
    setFormOpen(true);
  };

  const handleSaveGame = (saved: Game, updatedThumbUrl?: string | null) => {
    if (!isOwner) return;
    setDb((prev) => {
      const exists = prev.games.some((g) => g.id === saved.id);
      const nextGames = exists
        ? prev.games.map((g) => (g.id === saved.id ? saved : g))
        : [saved, ...prev.games];
      return { ...prev, games: nextGames };
    });

    if (updatedThumbUrl !== undefined) {
      setThumbs((prev) => {
        const next = { ...prev };
        if (updatedThumbUrl) next[saved.id] = updatedThumbUrl;
        else delete next[saved.id];
        return next;
      });
    }

    setFormOpen(false);
    showToast(editingGame ? `Updated "${saved.title}"` : `Added "${saved.title}"`);
  };

  const handleInlineUpdateGame = (updated: Game, newThumbUrl?: string | null) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      games: prev.games.map((g) => (g.id === updated.id ? updated : g)),
    }));
    if (newThumbUrl !== undefined) {
      setThumbs((prev) => {
        const next = { ...prev };
        if (newThumbUrl) next[updated.id] = newThumbUrl;
        else delete next[updated.id];
        return next;
      });
    }
    showToast(`Saved "${updated.title}"`);
  };

  const handleQuickUploadCover = async (game: Game, file: File) => {
    if (!isOwner) {
      showToast('Sign in as @emmett (Owner) to change cover art.');
      return;
    }
    if (!isSupportedImageFile(file)) {
      showToast('Unsupported file type. Use PNG, JPG, WebP, GIF, or AVIF.');
      return;
    }
    try {
      const rec = await saveCoverBlob(game.id, file);
      setDb((prev) => ({
        ...prev,
        games: prev.games.map((g) =>
          g.id === game.id
            ? {
                ...g,
                cover: {
                  ...g.cover,
                  source: 'upload',
                  sourceUrl: rec.serverUrl ?? null,
                  fetchedAt: rec.updatedAt,
                  hasLocalImage: true,
                },
                updatedAt: new Date().toISOString(),
              }
            : g
        ),
      }));
      setThumbs((prev) => ({ ...prev, [game.id]: rec.thumbDataUrl }));
      showToast(
        rec.serverUrl
          ? `Saved "${game.title}" cover to browser & project folder`
          : `Saved "${game.title}" cover locally`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not save that cover image.'
      );
    }
  };

  const handleUploadGameplayPhoto = async (game: Game, file: File) => {
    if (!isOwner) {
      showToast('Sign in as @emmett (Owner) to update gameplay photos.');
      return;
    }
    if (!isSupportedImageFile(file)) {
      showToast('Unsupported file type. Use PNG, JPG, WebP, GIF, or AVIF.');
      return;
    }
    try {
      const res = await saveGameplayBlob(game.id, file);
      setGameplayPhotos((prev) => ({ ...prev, [game.id]: res.dataUrl }));
      showToast(`Saved gameplay photo for "${game.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save gameplay photo.');
    }
  };

  /** Anyone (owner, member, or guest) can upload a photo of them playing a game. */
  const handleUploadCommunityPlayPhoto = async (
    game: Game,
    file: File,
    caption: string,
    guestName?: string
  ) => {
    if (!isSupportedImageFile(file)) {
      showToast('Unsupported file type. Use PNG, JPG, WebP, GIF, or AVIF.');
      return;
    }
    try {
      const saved = await savePlayPhotoBlob(file);
      const authorName = currentUser
        ? `@${currentUser.username}`
        : guestName?.trim() || 'Guest Player';
      const entry: CommunityPlayPhoto = {
        id: saved.id,
        gameId: game.id,
        userId: currentUser?.id ?? null,
        authorName,
        caption,
        createdAt: saved.createdAt,
        serverUrl: saved.serverUrl ?? null,
      };
      setPlayPhotos((prev) => ({ ...prev, [saved.id]: saved.dataUrl }));
      setDb((prev) => ({
        ...prev,
        communityPlayPhotos: [entry, ...(prev.communityPlayPhotos ?? [])],
      }));
      cloudSaveTablePhoto(entry, saved.dataUrl);
      serverSaveTablePhoto(entry);
      showToast(`Shared play photo for "${game.title}"!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save play photo.');
    }
  };

  const handleDeleteCommunityPlayPhoto = async (photo: CommunityPlayPhoto) => {
    const canDelete =
      isOwner || (currentUser !== null && photo.userId === currentUser.id);
    if (!canDelete) return;
    await deletePlayPhotoBlob(photo.id);
    cloudDeleteTablePhoto(photo.id);
    serverDeleteTablePhoto(photo.id);
    setPlayPhotos((prev) => {
      const next = { ...prev };
      delete next[photo.id];
      return next;
    });
    setDb((prev) => ({
      ...prev,
      communityPlayPhotos: (prev.communityPlayPhotos ?? []).filter((p) => p.id !== photo.id),
    }));
    showToast('Removed play photo');
  };

  /* ---------- Want to Play Tagging ---------- */
  const handleToggleWantToPlay = (gameId: string) => {
    if (!currentUser) {
      setAuthOpen(true);
      return;
    }
    const entryId = `${currentUser.id}_${gameId}`;
    const existing = (db.wantToPlay ?? []).find((w) => w.id === entryId);
    if (existing) {
      setDb((prev) => ({
        ...prev,
        wantToPlay: (prev.wantToPlay ?? []).filter((w) => w.id !== entryId),
      }));
      cloudSetWantToPlay(existing, false);
      serverSetWant(existing, false);
      showToast('Removed from Want to Play');
    } else {
      const entry: WantToPlayEntry = {
        id: entryId,
        userId: currentUser.id,
        gameId,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        wantToPlay: [entry, ...(prev.wantToPlay ?? [])],
      }));
      cloudSetWantToPlay(entry, true);
      serverSetWant(entry, true);
      showToast('Marked as Want to Play!');
    }
  };

  /* ---------- Game Night Polls ---------- */
  const handleCreatePoll = (payload: { title: string; note: string; gameIds: string[] }) => {
    if (!currentUser) return;
    const poll: GameNightPoll = {
      id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title,
      note: payload.note,
      createdByUserId: currentUser.id,
      createdByName: `@${currentUser.username}`,
      gameIds: payload.gameIds,
      votes: {},
      closed: false,
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, polls: [poll, ...(prev.polls ?? [])] }));
    cloudUpsertPoll(poll);
    serverUpsertPoll(poll);
    showToast(`Created poll "${poll.title}"`);
  };

  const handleVotePoll = (pollId: string, gameId: string) => {
    if (!currentUser) return;
    setDb((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).map((p) => {
        if (p.id !== pollId || p.closed) return p;
        const updated = { ...p, votes: { ...(p.votes ?? {}), [currentUser.id]: gameId } };
        serverUpsertPoll(updated);
        return updated;
      }),
    }));
    cloudVotePoll(pollId, currentUser.id, gameId);
    showToast('Vote recorded!');
  };

  const handleToggleClosePoll = (pollId: string) => {
    setDb((prev) => {
      const next = (prev.polls ?? []).map((p) => {
        if (p.id !== pollId) return p;
        const updated = { ...p, closed: !p.closed };
        cloudUpsertPoll(updated);
        serverUpsertPoll(updated);
        return updated;
      });
      return { ...prev, polls: next };
    });
  };

  const handleDeletePoll = (pollId: string) => {
    setDb((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).filter((p) => p.id !== pollId),
    }));
    cloudDeletePoll(pollId);
    serverDeletePoll(pollId);
    showToast('Poll removed');
  };

  const myUnplayedGameIds = useMemo(() => {
    if (!currentUser) return new Set<string>();
    return new Set(
      (db.unplayedMarks ?? [])
        .filter((m) => m.userId === currentUser.id)
        .map((m) => m.gameId)
    );
  }, [db.unplayedMarks, currentUser]);

  const handleToggleUnplayed = (gameId: string) => {
    if (!currentUser) {
      setIsWelcomeAuthPrompt(false);
      setAuthOpen(true);
      showToast('Sign in to star games you haven’t played yet.');
      return;
    }
    const markId = `${currentUser.id}_${gameId}`;
    const existing = (db.unplayedMarks ?? []).find((m) => m.id === markId);
    const now = new Date().toISOString();

    if (existing) {
      // Unstar: mark as played & add back to saved ranking if they already created one
      setDb((prev) => {
        const nextMarks = (prev.unplayedMarks ?? []).filter((m) => m.id !== markId);
        const existingRank = (prev.rankings ?? []).find((r) => r.userId === currentUser.id);
        let nextRankings = prev.rankings ?? [];
        if (existingRank && !existingRank.rankedGameIds.includes(gameId)) {
          const updatedRank: UserGameRanking = {
            ...existingRank,
            rankedGameIds: [...existingRank.rankedGameIds, gameId],
            updatedAt: now,
          };
          nextRankings = nextRankings.map((r) =>
            r.userId === currentUser.id ? updatedRank : r
          );
          cloudUpsertRanking(updatedRank);
          serverUpsertRanking(updatedRank);
        }
        return { ...prev, unplayedMarks: nextMarks, rankings: nextRankings };
      });
      cloudSetUnplayedMark(existing, false);
      serverSetUnplayed(existing, false);
      showToast('Cleared “Haven’t Played Yet” star');
    } else {
      // Star: mark as "Haven't Played Yet" & remove from ranked order until played
      const mark: UnplayedMark = {
        id: markId,
        userId: currentUser.id,
        gameId,
        createdAt: now,
      };
      setDb((prev) => {
        const nextMarks = [mark, ...(prev.unplayedMarks ?? [])];
        const existingRank = (prev.rankings ?? []).find((r) => r.userId === currentUser.id);
        let nextRankings = prev.rankings ?? [];
        if (existingRank && existingRank.rankedGameIds.includes(gameId)) {
          const updatedRank: UserGameRanking = {
            ...existingRank,
            rankedGameIds: existingRank.rankedGameIds.filter((id) => id !== gameId),
            updatedAt: now,
          };
          nextRankings = nextRankings.map((r) =>
            r.userId === currentUser.id ? updatedRank : r
          );
          cloudUpsertRanking(updatedRank);
          serverUpsertRanking(updatedRank);
        }
        return { ...prev, unplayedMarks: nextMarks, rankings: nextRankings };
      });
      cloudSetUnplayedMark(mark, true);
      serverSetUnplayed(mark, true);
      showToast('★ Starred as “Haven’t Played Yet”');
    }
  };

  /* ---------- Friends & Drag-to-Rank Game Order ---------- */
  const handleSaveRanking = (rankedGameIds: string[]) => {
    if (!currentUser) {
      setAuthOpen(true);
      return;
    }
    const entry: UserGameRanking = {
      userId: currentUser.id,
      rankedGameIds,
      updatedAt: new Date().toISOString(),
    };
    setDb((prev) => {
      const existing = prev.rankings ?? [];
      const has = existing.some((r) => r.userId === currentUser.id);
      return {
        ...prev,
        rankings: has
          ? existing.map((r) => (r.userId === currentUser.id ? entry : r))
          : [...existing, entry],
      };
    });
    cloudUpsertRanking(entry);
    serverUpsertRanking(entry);
  };

  const handleSendFriendRequest = (targetUserId: string) => {
    if (!currentUser || targetUserId === currentUser.id) return;
    const pair = [currentUser.id, targetUserId].sort();
    const fid = `${pair[0]}_${pair[1]}`;
    const exists = (db.friendships ?? []).find((f) => f.id === fid);
    if (exists) {
      showToast(exists.status === 'accepted' ? 'Already friends!' : 'Request already pending');
      return;
    }
    const now = new Date().toISOString();
    const friendship: Friendship = {
      id: fid,
      requesterId: currentUser.id,
      recipientId: targetUserId,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({
      ...prev,
      friendships: [friendship, ...(prev.friendships ?? [])],
    }));
    cloudUpsertFriendship(friendship);
    serverUpsertFriendship(friendship);
    const target = db.users.find((u) => u.id === targetUserId);
    showToast(`Friend request sent to @${target?.username ?? 'player'}`);
  };

  const handleAcceptFriendRequest = (friendshipId: string) => {
    if (!currentUser) return;
    setDb((prev) => ({
      ...prev,
      friendships: (prev.friendships ?? []).map((f) => {
        if (f.id !== friendshipId) return f;
        const updated: Friendship = {
          ...f,
          status: 'accepted',
          updatedAt: new Date().toISOString(),
        };
        cloudUpsertFriendship(updated);
        serverUpsertFriendship(updated);
        return updated;
      }),
    }));
    showToast('Friend request accepted!');
  };

  const handleRemoveFriendship = (friendshipId: string) => {
    setDb((prev) => ({
      ...prev,
      friendships: (prev.friendships ?? []).filter((f) => f.id !== friendshipId),
    }));
    cloudDeleteFriendship(friendshipId);
    serverDeleteFriendship(friendshipId);
    showToast('Updated friends list');
  };

  const handleModalCoverPersisted = (
    gameId: string,
    cover: Game['cover'],
    thumbUrl: string | null
  ) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      games: prev.games.map((g) =>
        g.id === gameId ? { ...g, cover, updatedAt: new Date().toISOString() } : g
      ),
    }));
    setThumbs((prev) => {
      const next = { ...prev };
      if (thumbUrl) next[gameId] = thumbUrl;
      else delete next[gameId];
      return next;
    });
  };

  const confirmDeleteGame = async () => {
    if (!pendingDeleteGame || !isOwner) return;
    const target = pendingDeleteGame;
    setPendingDeleteGame(null);

    await deleteCoverRecord(target.id);
    setThumbs((prev) => {
      const next = { ...prev };
      delete next[target.id];
      return next;
    });

    setDb((prev) => ({
      ...prev,
      games: prev.games.filter((g) => g.id !== target.id),
    }));

    if (selectedGameId === target.id) {
      setSelectedGameId(null);
      setActivePage('library');
    }
    showToast(`Deleted "${target.title}"`);
  };

  /* ---------- Play Tracking (Optional) ---------- */
  const handleSavePlay = (play: PlaySession, newPhotos?: Record<string, string>) => {
    setDb((prev) => ({
      ...prev,
      plays: [play, ...prev.plays],
      settings: {
        ...prev.settings,
        lastUsedPlayerIds: play.players.map((p) => p.playerId),
      },
    }));
    if (newPhotos && Object.keys(newPhotos).length > 0) {
      setPlayPhotos((prev) => ({ ...prev, ...newPhotos }));
    }
    cloudUpsertPlay(play);
    showToast('Play session tracked!');
  };

  const confirmDeletePlay = () => {
    if (!pendingDeletePlay) return;
    const target = pendingDeletePlay;
    setPendingDeletePlay(null);
    cloudDeletePlay(target.id);
    setDb((prev) => ({
      ...prev,
      plays: prev.plays.filter((p) => p.id !== target.id),
    }));
    showToast('Removed play session');
  };

  /* ---------- Chat & Moderation ---------- */
  const handlePostMessage = (payload: {
    threadId: string;
    gameId: string | null;
    body: string;
    parentId: string | null;
    flaggedReason: string | null;
  }) => {
    if (!currentUser || !currentUser.emailVerified || currentUser.banned) return;
    const now = new Date().toISOString();
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      gameId: payload.gameId,
      threadId: payload.threadId,
      userId: currentUser.id,
      body: payload.body,
      parentId: payload.parentId,
      createdAt: now,
      editedAt: null,
      deleted: false,
      flaggedReason: payload.flaggedReason,
    };

    setDb((prev) => {
      const nextReports = [...prev.reports];
      if (payload.flaggedReason) {
        nextReports.unshift({
          id: `rep-auto-${Date.now()}`,
          reporterId: 'system-filter',
          targetType: 'comment',
          targetId: newMsg.id,
          reason: payload.flaggedReason,
          status: 'open',
          createdAt: now,
          resolvedAt: null,
        });
      }
      return {
        ...prev,
        comments: [...prev.comments, newMsg],
        reports: nextReports,
      };
    });
    cloudUpsertComment(newMsg);
    serverUpsertComment(newMsg);
  };

  const handleEditMessage = (messageId: string, newBody: string) => {
    if (!currentUser) return;
    setDb((prev) => ({
      ...prev,
      comments: prev.comments.map((c) =>
        c.id === messageId && c.userId === currentUser.id
          ? { ...c, body: newBody, editedAt: new Date().toISOString() }
          : c
      ),
    }));
  };

  const handleSoftDeleteMessage = (messageId: string) => {
    if (!currentUser) return;
    setDb((prev) => {
      const msg = prev.comments.find((c) => c.id === messageId);
      if (!msg || (msg.userId !== currentUser.id && currentUser.role !== 'owner')) return prev;
      const byOwner = currentUser.role === 'owner' && msg.userId !== currentUser.id;
      return {
        ...prev,
        comments: prev.comments.map((c) =>
          c.id === messageId
            ? { ...c, deleted: true, deletedByRole: byOwner ? 'owner' : 'author' }
            : c
        ),
        auditLogs: byOwner
          ? appendAudit(prev, 'delete_comment', messageId, `Soft-deleted comment ${messageId}`)
          : prev.auditLogs,
      };
    });
    showToast('Message removed');
  };

  const handleRestoreMessage = (messageId: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      comments: prev.comments.map((c) =>
        c.id === messageId ? { ...c, deleted: false, deletedByRole: undefined } : c
      ),
      auditLogs: appendAudit(prev, 'restore_comment', messageId, `Restored comment ${messageId}`),
    }));
    showToast('Message restored');
  };

  const handleReportTarget = (
    targetType: 'comment' | 'profile',
    targetId: string,
    reason: string
  ) => {
    if (!currentUser) return;
    const report: ModerationReport = {
      id: `rep-${Date.now()}`,
      reporterId: currentUser.id,
      targetType,
      targetId,
      reason,
      status: 'open',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    setDb((prev) => ({ ...prev, reports: [report, ...prev.reports] }));
    showToast('Report submitted.');
  };

  const handleResolveReport = (reportId: string, status: ReportStatus, note?: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? { ...r, status, resolutionNote: note, resolvedAt: new Date().toISOString() }
          : r
      ),
      auditLogs: appendAudit(prev, 'resolve_report', reportId, `Marked report ${status}`),
    }));
  };

  const handleToggleBanUser = (userId: string) => {
    if (!isOwner) return;
    setDb((prev) => {
      const target = prev.users.find((u) => u.id === userId);
      if (!target || target.role === 'owner') return prev;
      const nextBanned = !target.banned;
      return {
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, banned: nextBanned } : u)),
        auditLogs: appendAudit(
          prev,
          nextBanned ? 'ban_user' : 'unban_user',
          userId,
          `${nextBanned ? 'Banned' : 'Unbanned'} @${target.username}`
        ),
      };
    });
  };

  const handleToggleBlock = (targetUserId: string) => {
    if (!currentUser || targetUserId === currentUser.id) return;
    const blockId = `${currentUser.id}_${targetUserId}`;
    setDb((prev) => {
      const exists = prev.blocks.some((b) => b.id === blockId);
      return {
        ...prev,
        blocks: exists
          ? prev.blocks.filter((b) => b.id !== blockId)
          : [
              ...prev.blocks,
              {
                id: blockId,
                blockerId: currentUser.id,
                blockedId: targetUserId,
                createdAt: new Date().toISOString(),
              },
            ],
      };
    });
    showToast('Updated block list');
  };

  const confirmDeleteMyAccount = () => {
    if (!currentUser || currentUser.role === 'owner') return;
    const uid = currentUser.id;
    setPendingDeleteAccount(false);
    signOutFirebase();
    saveAuthSession(null);
    serverDeleteUser(uid);
    setDb((prev) => ({
      ...prev,
      activeUserId: null,
      users: prev.users.filter((u) => u.id !== uid),
      comments: prev.comments.map((c) => (c.userId === uid ? { ...c, deleted: true, body: '' } : c)),
      blocks: prev.blocks.filter((b) => b.blockerId !== uid && b.blockedId !== uid),
    }));
    setActivePage('library');
    showToast('Account deleted.');
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleAddPlayer = (name: string, color: string) => {
    const newPlayer: Player = {
      id: `player-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      color,
    };
    setDb((prev) => ({ ...prev, players: [...prev.players, newPlayer] }));
    showToast(`Added player "${name}"`);
  };

  const confirmDeletePlayer = () => {
    if (!pendingDeletePlayer) return;
    const target = pendingDeletePlayer;
    setPendingDeletePlayer(null);
    setDb((prev) => ({
      ...prev,
      players: prev.players.filter((p) => p.id !== target.id),
    }));
    showToast(`Removed "${target.name}"`);
  };

  const confirmResetSampleData = async () => {
    setPendingResetData(false);
    await clearAllCoverRecords();
    setThumbs({});
    setPlayPhotos({});
    const fresh = createSampleDatabase();
    fresh.settings.theme = db.settings.theme;
    setDb(fresh);
    setSelectedGameId(null);
    setActivePage('library');
    showToast('Reset to your 13 games');
  };

  const toggleTheme = () =>
    handleUpdateSettings({ theme: db.settings.theme === 'light' ? 'dark' : 'light' });

  const incomingFriendRequests = useMemo(() => {
    if (!currentUser) return [];
    return (db.friendships ?? [])
      .filter((f) => f.status === 'pending' && f.recipientId === currentUser.id)
      .map((f) => ({
        friendship: f,
        sender: db.users.find((u) => u.id === f.requesterId) ?? null,
      }));
  }, [db.friendships, db.users, currentUser]);

  const incomingFriendRequestsCount = incomingFriendRequests.length;

  // Reflect unread incoming friend requests in the browser tab title
  useEffect(() => {
    document.title =
      incomingFriendRequestsCount > 0
        ? `(${incomingFriendRequestsCount}) Emmett's Board Game Shelf`
        : "Emmett's Board Game Shelf";
  }, [incomingFriendRequestsCount]);

  // Trigger real OS/device notification + live on-screen banner when a new friend request arrives
  useEffect(() => {
    if (!currentUser) return;
    const seen = loadSeenNotifKeys();
    const newlySeen: string[] = [];

    for (const f of db.friendships ?? []) {
      // 1. New incoming friend request addressed to currentUser
      if (f.status === 'pending' && f.recipientId === currentUser.id) {
        const key = `req:${f.id}:${currentUser.id}`;
        if (!seen.has(key)) {
          newlySeen.push(key);
          const sender = db.users.find((u) => u.id === f.requesterId);
          const senderName = sender?.displayName || 'Someone';
          const senderUsername = sender?.username || 'player';
          setLiveFriendAlert({
            friendshipId: f.id,
            senderName,
            senderUsername,
            kind: 'incoming',
          });
          sendDeviceNotification(
            'New Friend Request — Emmett’s Shelf',
            `${senderName} (@${senderUsername}) sent you a friend request!`,
            {
              tag: key,
              onClick: () => {
                setActivePage('friends');
                setNotifPopoverOpen(false);
              },
            }
          );
        }
      }

      // 2. Friend request we sent was just accepted
      if (f.status === 'accepted' && f.requesterId === currentUser.id) {
        const key = `acc:${f.id}:${currentUser.id}`;
        if (!seen.has(key)) {
          newlySeen.push(key);
          const friend = db.users.find((u) => u.id === f.recipientId);
          const friendName = friend?.displayName || 'Your friend';
          const friendUsername = friend?.username || 'player';
          setLiveFriendAlert({
            friendshipId: f.id,
            senderName: friendName,
            senderUsername: friendUsername,
            kind: 'accepted',
          });
          sendDeviceNotification(
            'Friend Request Accepted — Emmett’s Shelf',
            `${friendName} (@${friendUsername}) accepted your friend request!`,
            {
              tag: key,
              onClick: () => {
                setActivePage('friends');
                setNotifPopoverOpen(false);
              },
            }
          );
        }
      }
    }

    if (newlySeen.length > 0) {
      markNotifKeysSeen(newlySeen);
    }
  }, [db.friendships, db.users, currentUser?.id]);

  const handleEnableDeviceNotifications = async () => {
    const perm = await requestDeviceNotifPermission();
    setDeviceNotifPermission(perm);
    if (perm === 'granted') {
      showToast('Device notifications enabled for friend requests!');
      sendDeviceNotification(
        'Emmett’s Board Game Shelf',
        'You’ll now get notified on this device whenever someone sends you a friend request.'
      );
    } else if (perm === 'denied') {
      showToast('Notifications are blocked in your browser settings.');
    } else {
      showToast('Notification prompt dismissed.');
    }
  };

  const mainTabs: {
    id: ActivePage;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    { id: 'library', label: 'Shelf', icon: <BookMarked size={16} />, count: ownedCount },
    { id: 'log-play', label: 'Plays', icon: <ClipboardList size={16} />, count: db.plays.length },
    { id: 'stats', label: 'Stats', icon: <BarChart3 size={16} /> },
    {
      id: 'friends',
      label: 'Friends',
      icon: <Users size={16} />,
      count: incomingFriendRequestsCount > 0 ? incomingFriendRequestsCount : undefined,
    },
    { id: 'lounge', label: 'Lounge', icon: <MessageSquare size={16} /> },
  ];

  return (
    <div className="top-shell">
      {/* MINIMALIST TOP TAB BAR */}
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="topbar-brand"
            onClick={() => setActivePage('library')}
          >
            <div className="brand-mark" style={{ width: 34, height: 34 }}>
              <Dices size={18} />
            </div>
            <span className="brand-title topbar-brand-text">Emmett’s Shelf</span>
          </button>

          <nav className="topbar-tabs" role="tablist" aria-label="Main tabs">
            {mainTabs.map((tab) => {
              const isActive =
                activePage === tab.id ||
                (activePage === 'detail' && tab.id === 'library');
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`tab-btn${isActive ? ' active' : ''}`}
                  onClick={() => setActivePage(tab.id)}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
                </button>
              );
            })}
          </nav>

          <div className="topbar-actions">
            {isOwner && (
              <button
                type="button"
                className="btn btn-primary btn-sm topbar-add-btn"
                onClick={openAddModal}
              >
                <Plus size={14} /> <span className="topbar-add-label">Add Game</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary btn-sm topbar-user-btn"
              onClick={() => {
                setIsWelcomeAuthPrompt(false);
                setAuthOpen(true);
              }}
              title="Account & Sign In"
            >
              {currentUser?.avatarUrl && (
                <img
                  src={currentUser.avatarUrl}
                  alt=""
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    flexShrink: 0,
                  }}
                />
              )}
              <span>{currentUser ? `@${currentUser.username}` : 'Sign In'}</span>
            </button>

            {currentUser && (
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className={`btn btn-ghost btn-icon${notifPopoverOpen ? ' active' : ''}`}
                  onClick={() => setNotifPopoverOpen((v) => !v)}
                  aria-label="Notifications"
                  title="Friend Request Notifications"
                  style={{ position: 'relative' }}
                >
                  {incomingFriendRequestsCount > 0 ? <BellRing size={17} /> : <Bell size={17} />}
                  {incomingFriendRequestsCount > 0 && (
                    <span className="notif-badge">{incomingFriendRequestsCount}</span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <div className="notif-popover" role="dialog" aria-label="Notifications">
                    <div className="notif-popover-header">
                      <strong>Notifications</strong>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        style={{ padding: 4 }}
                        onClick={() => setNotifPopoverOpen(false)}
                        aria-label="Close notifications"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    {deviceNotifPermission !== 'unsupported' && (
                      <div className="notif-device-row">
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {deviceNotifPermission === 'granted'
                            ? 'Device alerts are ON'
                            : deviceNotifPermission === 'denied'
                              ? 'Alerts blocked in browser'
                              : 'Get alerts on this device'}
                        </span>
                        {deviceNotifPermission !== 'granted' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 9px', fontSize: 11.5 }}
                            onClick={handleEnableDeviceNotifications}
                          >
                            <BellRing size={12} /> Enable
                          </button>
                        )}
                      </div>
                    )}

                    <div className="notif-popover-body">
                      {incomingFriendRequests.length === 0 ? (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 4px', textAlign: 'center' }}>
                          No new friend requests right now.
                        </div>
                      ) : (
                        incomingFriendRequests.map(({ friendship, sender }) => (
                          <div key={friendship.id} className="notif-item">
                            <div style={{ fontSize: 13, lineHeight: 1.35 }}>
                              <strong>{sender?.displayName ?? 'A player'}</strong>{' '}
                              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                @{sender?.username ?? 'player'}
                              </span>{' '}
                              sent you a friend request.
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ flex: 1 }}
                                onClick={() => {
                                  handleAcceptFriendRequest(friendship.id);
                                  setLiveFriendAlert(null);
                                }}
                              >
                                <Check size={13} /> Accept
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  handleRemoveFriendship(friendship.id);
                                  setLiveFriendAlert(null);
                                }}
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className={`btn btn-ghost btn-icon${activePage === 'settings' ? ' active' : ''}`}
              onClick={() => setActivePage('settings')}
              aria-label="Settings"
              title="Settings, Backup & Cover Fetch"
            >
              <Settings size={17} />
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={db.settings.theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            >
              {db.settings.theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="minimal-main">
        {activePage === 'library' && (
          <LibraryView
            games={db.games}
            plays={db.plays}
            wantToPlay={db.wantToPlay ?? []}
            myUnplayedGameIds={myUnplayedGameIds}
            thumbs={thumbs}
            viewMode={db.settings.defaultView}
            canManageLibrary={isOwner}
            onViewModeChange={(mode) => handleUpdateSettings({ defaultView: mode })}
            onSelectGame={openGameDetail}
            onToggleUnplayed={handleToggleUnplayed}
            onAddGame={openAddModal}
            onOpenTonightPicker={() => setTonightPickerOpen(true)}
            onQuickUploadCover={handleQuickUploadCover}
          />
        )}

        {activePage === 'detail' && selectedGame && (
          <GameDetailView
            game={selectedGame}
            players={db.players}
            plays={db.plays}
            comments={db.comments}
            users={db.users}
            blocks={db.blocks}
            currentUser={currentUser}
            loungeRules={db.settings.loungeRules}
            thumbSrc={thumbs[selectedGame.id]}
            gameplaySrc={gameplayPhotos[selectedGame.id]}
            communityPlayPhotos={db.communityPlayPhotos ?? []}
            wantToPlay={db.wantToPlay ?? []}
            isUnplayed={myUnplayedGameIds.has(selectedGame.id)}
            playPhotos={playPhotos}
            canManageLibrary={isOwner}
            onBack={() => setActivePage('library')}
            onEdit={openEditModal}
            onUpdateGame={handleInlineUpdateGame}
            onQuickUploadCover={handleQuickUploadCover}
            onUploadGameplayPhoto={handleUploadGameplayPhoto}
            onUploadCommunityPlayPhoto={handleUploadCommunityPlayPhoto}
            onDeleteCommunityPlayPhoto={handleDeleteCommunityPlayPhoto}
            onToggleWantToPlay={handleToggleWantToPlay}
            onToggleUnplayed={handleToggleUnplayed}
            onSavePlayFromScorepad={(play) => handleSavePlay(play)}
            onAddSavedPlayer={handleAddPlayer}
            onDelete={(g) => setPendingDeleteGame(g)}
            onQuickLogPlay={(gid) => {
              setLogPlayGameId(gid);
              setActivePage('log-play');
            }}
            onDeletePlay={(p) => setPendingDeletePlay(p)}
            onPostMessage={handlePostMessage}
            onEditMessage={handleEditMessage}
            onSoftDeleteMessage={handleSoftDeleteMessage}
            onRestoreMessage={handleRestoreMessage}
            onReportMessage={(mid, reason) => handleReportTarget('comment', mid, reason)}
            onAcceptGuidelines={() => {
              if (!currentUser) return;
              setDb((prev) => ({
                ...prev,
                users: prev.users.map((u) =>
                  u.id === currentUser.id
                    ? { ...u, acceptedGuidelinesAt: new Date().toISOString() }
                    : u
                ),
              }));
              showToast('Guidelines accepted!');
            }}
            onViewProfile={openProfile}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {activePage === 'log-play' && (
          <LogPlayView
            games={db.games}
            players={db.players}
            plays={db.plays}
            playPhotos={playPhotos}
            lastUsedPlayerIds={db.settings.lastUsedPlayerIds}
            preselectedGameId={logPlayGameId}
            onSavePlay={handleSavePlay}
            onDeletePlay={(p) => setPendingDeletePlay(p)}
            onSelectGame={openGameDetail}
          />
        )}

        {activePage === 'stats' && (
          <StatsDashboardView
            games={db.games}
            players={db.players}
            plays={db.plays}
            minGamesForWinRate={db.settings.minGamesForWinRate}
            onSelectGame={openGameDetail}
            onUpdateMinGames={(n) => handleUpdateSettings({ minGamesForWinRate: n })}
          />
        )}

        {activePage === 'friends' && (
          <FriendsView
            games={db.games}
            thumbs={thumbs}
            users={db.users}
            currentUser={currentUser}
            friendships={db.friendships ?? []}
            rankings={db.rankings ?? []}
            myUnplayedGameIds={myUnplayedGameIds}
            onSaveRanking={handleSaveRanking}
            onToggleUnplayed={handleToggleUnplayed}
            onSendFriendRequest={handleSendFriendRequest}
            onAcceptFriendRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onRefreshSocial={syncFromServerSocial}
            deviceNotifPermission={deviceNotifPermission}
            onEnableDeviceNotifications={handleEnableDeviceNotifications}
            onSelectGame={openGameDetail}
            onViewProfile={openProfile}
            onRequireAuth={() => setAuthOpen(true)}
            onNotify={showToast}
          />
        )}

        {activePage === 'lounge' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--wood-text)', fontWeight: 600, textShadow: '0 1px 4px rgba(18,10,4,0.5)' }}>
                  Members:
                </span>
                {db.users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="pill-option"
                    onClick={() => openProfile(u.id)}
                  >
                    @{u.username}
                  </button>
                ))}
              </div>
              {isOwner && db.reports.some((r) => r.status === 'open') && (
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => setActivePage('moderation')}
                >
                  Open Reports ({db.reports.filter((r) => r.status === 'open').length})
                </button>
              )}
            </div>

            <LoungePollSection
              polls={db.polls ?? []}
              games={db.games}
              users={db.users}
              currentUser={currentUser}
              isOwner={isOwner}
              onCreatePoll={handleCreatePoll}
              onVotePoll={handleVotePoll}
              onToggleClosePoll={handleToggleClosePoll}
              onDeletePoll={handleDeletePoll}
              onSelectGame={openGameDetail}
              onRequireAuth={() => setAuthOpen(true)}
            />

            <ChatThreadSection
              threadId="global-lounge"
              gameId={null}
              title="Game Night Lounge"
              subtitle="Casual chat for planning game nights and picking what hits the table."
              loungeRules={db.settings.loungeRules}
              messages={db.comments}
              users={db.users}
              blocks={db.blocks}
              currentUser={currentUser}
              onPostMessage={handlePostMessage}
              onEditMessage={handleEditMessage}
              onSoftDeleteMessage={handleSoftDeleteMessage}
              onRestoreMessage={handleRestoreMessage}
              onReportMessage={(mid, reason) => handleReportTarget('comment', mid, reason)}
              onAcceptGuidelines={() => {
                if (!currentUser) return;
                setDb((prev) => ({
                  ...prev,
                  users: prev.users.map((u) =>
                    u.id === currentUser.id
                      ? { ...u, acceptedGuidelinesAt: new Date().toISOString() }
                      : u
                  ),
                }));
                showToast('Guidelines accepted!');
              }}
              onViewProfile={openProfile}
              onRequireAuth={() => setAuthOpen(true)}
            />
          </div>
        )}

        {activePage === 'profile' && viewedProfile && (
          <ProfileView
            profile={viewedProfile}
            allUsers={db.users}
            currentUser={currentUser}
            games={db.games}
            blocks={db.blocks}
            friendship={
              currentUser
                ? (db.friendships ?? []).find(
                    (f) =>
                      (f.requesterId === currentUser.id && f.recipientId === viewedProfile.id) ||
                      (f.recipientId === currentUser.id && f.requesterId === viewedProfile.id)
                  ) ?? null
                : null
            }
            onBack={() => setActivePage(returnPage === 'profile' ? 'lounge' : returnPage)}
            onSelectGame={openGameDetail}
            onUpdateProfile={(updated) => {
              setDb((prev) => ({
                ...prev,
                users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
              }));
              cloudUpsertUser(updated);
              serverUpsertUser(updated);
              showToast('Profile updated');
            }}
            onSendFriendRequest={handleSendFriendRequest}
            onAcceptFriendRequest={handleAcceptFriendRequest}
            onRemoveFriendship={handleRemoveFriendship}
            onToggleBlock={handleToggleBlock}
            onReportProfile={(uid, reason) => handleReportTarget('profile', uid, reason)}
          />
        )}

        {activePage === 'moderation' && isOwner && (
          <ModerationView
            reports={db.reports}
            comments={db.comments}
            users={db.users}
            auditLogs={db.auditLogs}
            loungeRules={db.settings.loungeRules}
            onResolveReport={handleResolveReport}
            onSoftDeleteComment={handleSoftDeleteMessage}
            onRestoreComment={handleRestoreMessage}
            onToggleBanUser={handleToggleBanUser}
            onUpdateLoungeRules={(rules) => {
              setDb((prev) => ({
                ...prev,
                settings: { ...prev.settings, loungeRules: rules },
                auditLogs: appendAudit(
                  prev,
                  'update_lounge_rules',
                  'global-lounge',
                  'Updated Lounge rules'
                ),
              }));
              showToast('Updated lounge rules');
            }}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView
            db={db}
            currentUser={currentUser}
            isOwner={isOwner}
            cloudSyncStatus={cloudSyncStatus}
            players={db.players}
            settings={db.settings}
            blocks={db.blocks}
            onAddPlayer={handleAddPlayer}
            onDeletePlayer={(p) => setPendingDeletePlayer(p)}
            onUpdateSettings={handleUpdateSettings}
            onImportJson={(incoming) => {
              setDb((prev) => ({ ...prev, ...incoming }));
              showToast('JSON backup restored!');
            }}
            onImportCsvGames={(newGames) => {
              setDb((prev) => ({ ...prev, games: [...newGames, ...prev.games] }));
              showToast(`Imported ${newGames.length} games from CSV`);
            }}
            onBulkUpdateCovers={(updates) => {
              setDb((prev) => ({
                ...prev,
                games: prev.games.map((g) => {
                  const u = updates.find((x) => x.gameId === g.id);
                  return u ? { ...g, cover: u.cover } : g;
                }),
              }));
              setThumbs((prev) => {
                const next = { ...prev };
                for (const u of updates) next[u.gameId] = u.thumbUrl;
                return next;
              });
              showToast(`Updated ${updates.length} cover image(s)`);
            }}
            onUnblockUser={handleToggleBlock}
            onRequestDeleteAccount={() => setPendingDeleteAccount(true)}
            onRequestResetSampleData={() => setPendingResetData(true)}
          />
        )}
      </main>

      {/* MODALS */}
      <TonightPickerModal
        open={tonightPickerOpen}
        games={db.games}
        plays={db.plays}
        wantToPlay={db.wantToPlay ?? []}
        thumbs={thumbs}
        onSelectGame={openGameDetail}
        onClose={() => setTonightPickerOpen(false)}
      />

      <GameFormModal
        open={formOpen}
        initialGame={editingGame}
        defaultStatus="owned"
        allGames={db.games}
        players={db.players}
        savedLocations={db.settings.savedLocations}
        savedTags={db.settings.savedTags}
        existingThumbSrc={editingGame ? thumbs[editingGame.id] : undefined}
        onCoverPersisted={handleModalCoverPersisted}
        onSave={handleSaveGame}
        onClose={() => setFormOpen(false)}
      />

      <AuthModal
        open={authOpen}
        isWelcomePrompt={isWelcomeAuthPrompt && !currentUser}
        users={db.users}
        activeUserId={db.activeUserId}
        onSelectLocalUser={(uid) => {
          if (!uid) {
            signOutFirebase();
          }
          saveAuthSession(uid);
          setDb((prev) => ({ ...prev, activeUserId: uid }));
          setIsWelcomeAuthPrompt(false);
          const found = db.users.find((u) => u.id === uid);
          showToast(found ? `Signed in as @${found.username}` : 'Signed out');
        }}
        onRegisterLocalUser={(profile) => {
          saveAuthSession(profile.id);
          cloudUpsertUser(profile);
          serverUpsertUser(profile);
          setDb((prev) => ({
            ...prev,
            users: [...prev.users, profile],
            activeUserId: profile.id,
          }));
          setIsWelcomeAuthPrompt(false);
          showToast(`Welcome, @${profile.username}!`);
        }}
        onGoogleAuthSuccess={(profile) => {
          saveAuthSession(profile.id);
          cloudUpsertUser(profile);
          serverUpsertUser(profile);
          setDb((prev) => {
            const exists = prev.users.some((u) => u.id === profile.id);
            const nextUsers = exists
              ? prev.users.map((u) => (u.id === profile.id ? profile : u))
              : [...prev.users, profile];
            return { ...prev, users: nextUsers, activeUserId: profile.id };
          });
          setIsWelcomeAuthPrompt(false);
          showToast(`Signed in with Google as @${profile.username}`);
        }}
        onVerifyActiveEmail={() => {
          if (!currentUser) return;
          setDb((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === currentUser.id ? { ...u, emailVerified: true } : u
            ),
          }));
          showToast(`Verified @${currentUser.username}`);
        }}
        onDismissWelcome={() => {
          try {
            sessionStorage.setItem('emmett_shelf_welcome_dismissed', '1');
          } catch {
            // Ignore
          }
          setIsWelcomeAuthPrompt(false);
          setAuthOpen(false);
        }}
        onClose={() => {
          setIsWelcomeAuthPrompt(false);
          setAuthOpen(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteGame)}
        title="Delete Game?"
        message={
          pendingDeleteGame
            ? `Remove "${pendingDeleteGame.title}" and its cached cover image from your shelf?`
            : ''
        }
        confirmLabel="Delete Game"
        danger
        onConfirm={confirmDeleteGame}
        onCancel={() => setPendingDeleteGame(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePlay)}
        title="Delete Play?"
        message="Remove this tracked play session?"
        confirmLabel="Delete"
        danger
        onConfirm={confirmDeletePlay}
        onCancel={() => setPendingDeletePlay(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePlayer)}
        title="Remove Player?"
        message={pendingDeletePlayer ? `Remove "${pendingDeletePlayer.name}" from saved players?` : ''}
        confirmLabel="Remove"
        danger
        onConfirm={confirmDeletePlayer}
        onCancel={() => setPendingDeletePlayer(null)}
      />

      <ConfirmDialog
        open={pendingDeleteAccount}
        title="Delete Your Account?"
        message="This deletes your profile and removes your messages."
        confirmLabel="Delete Account"
        danger
        onConfirm={confirmDeleteMyAccount}
        onCancel={() => setPendingDeleteAccount(false)}
      />

      <ConfirmDialog
        open={pendingResetData}
        title="Reset Shelf?"
        message="Reset to your default 13 board games and clear uploaded covers?"
        confirmLabel="Reset Shelf"
        danger
        onConfirm={confirmResetSampleData}
        onCancel={() => setPendingResetData(false)}
      />

      {liveFriendAlert && (
        <div className="live-alert-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <div className="live-alert-icon">
              <UserPlus size={16} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                {liveFriendAlert.kind === 'incoming'
                  ? 'New Friend Request!'
                  : 'Friend Request Accepted!'}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                <strong>{liveFriendAlert.senderName}</strong> (@{liveFriendAlert.senderUsername}){' '}
                {liveFriendAlert.kind === 'incoming'
                  ? 'wants to be friends on Emmett’s Shelf.'
                  : 'accepted your friend request.'}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 9, flexWrap: 'wrap' }}>
                {liveFriendAlert.kind === 'incoming' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      handleAcceptFriendRequest(liveFriendAlert.friendshipId);
                      setLiveFriendAlert(null);
                    }}
                  >
                    <Check size={13} /> Accept
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setActivePage('friends');
                    setLiveFriendAlert(null);
                  }}
                >
                  Open Friends
                </button>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              style={{ padding: 4 }}
              onClick={() => setLiveFriendAlert(null)}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} color="var(--accent-primary)" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
export default App;
