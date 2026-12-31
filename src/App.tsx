import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookMarked,
  CheckCircle2,
  ClipboardList,
  Dices,
  Heart,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import type {
  ActivePage,
  AppSettings,
  AuditLogEntry,
  ChatMessage,
  CommunityRating,
  FilterPreset,
  Game,
  ModerationReport,
  PlaySession,
  Player,
  ReportStatus,
  ShelfDatabase,
  UserNotification,
} from './types/models';
import { loadDatabase, saveDatabase } from './storage/localStore';
import {
  clearAllCoverRecords,
  deleteCoverRecord,
  getAllCoverThumbnails,
  getAllPlayPhotos,
} from './storage/imageStore';
import { createSampleDatabase } from './data/sampleData';
import { extractMentions } from './utils/textSafety';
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

export function App() {
  const [db, setDb] = useState<ShelfDatabase>(() => loadDatabase());
  const [activePage, setActivePage] = useState<ActivePage>('library');
  const [returnPage, setReturnPage] = useState<ActivePage>('library');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [logPlayGameId, setLogPlayGameId] = useState<string | null>(null);

  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [playPhotos, setPlayPhotos] = useState<Record<string, string>>({});

  // Modals & popovers
  const [formOpen, setFormOpen] = useState(false);
  const [editingGame, setEditingGame] = useState<Game | null>(null);
  const [formDefaultStatus, setFormDefaultStatus] = useState<'owned' | 'wishlist'>('owned');
  const [authOpen, setAuthOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);

  // Confirmations
  const [pendingDeleteGame, setPendingDeleteGame] = useState<Game | null>(null);
  const [pendingDeletePlay, setPendingDeletePlay] = useState<PlaySession | null>(null);
  const [pendingDeletePlayer, setPendingDeletePlayer] = useState<Player | null>(null);
  const [pendingResetData, setPendingResetData] = useState(false);
  const [pendingDeleteAccount, setPendingDeleteAccount] = useState(false);

  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2900);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', db.settings.theme);
  }, [db.settings.theme]);

  useEffect(() => {
    const res = saveDatabase(db);
    setSaveError(res.ok ? null : res.error ?? 'Autosave failed');
  }, [db]);

  useEffect(() => {
    getAllCoverThumbnails().then(setThumbs);
    getAllPlayPhotos().then(setPlayPhotos);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingDeleteGame) setPendingDeleteGame(null);
        else if (pendingDeletePlay) setPendingDeletePlay(null);
        else if (pendingDeletePlayer) setPendingDeletePlayer(null);
        else if (pendingResetData) setPendingResetData(false);
        else if (pendingDeleteAccount) setPendingDeleteAccount(false);
        else if (authOpen) setAuthOpen(false);
        else if (formOpen) setFormOpen(false);
        else if (notifsOpen) setNotifsOpen(false);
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
    authOpen,
    formOpen,
    notifsOpen,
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
  const wishlistCount = useMemo(
    () => db.games.filter((g) => g.status === 'wishlist').length,
    [db.games]
  );
  const openReportsCount = useMemo(
    () => db.reports.filter((r) => r.status === 'open').length,
    [db.reports]
  );
  const myNotifications = useMemo(
    () =>
      currentUser
        ? db.notifications
            .filter((n) => n.userId === currentUser.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [db.notifications, currentUser]
  );
  const unreadNotifCount = myNotifications.filter((n) => !n.read).length;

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
    const entry: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ownerId: currentUser.id,
      action,
      targetId,
      summary,
      createdAt: new Date().toISOString(),
    };
    return [entry, ...prev.auditLogs];
  };

  /* ---------- Navigation Helpers ---------- */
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

  /* ---------- Library CRUD (Owner Only) ---------- */
  const openAddModal = (defaultStatus: 'owned' | 'wishlist' = 'owned') => {
    if (!isOwner) {
      showToast('Only the shelf owner can add or edit games.');
      return;
    }
    setEditingGame(null);
    setFormDefaultStatus(defaultStatus);
    setFormOpen(true);
  };

  const openEditModal = (game: Game) => {
    if (!isOwner) return;
    setEditingGame(game);
    setFormDefaultStatus(game.status === 'wishlist' ? 'wishlist' : 'owned');
    setFormOpen(true);
  };

  const handleSaveGame = (saved: Game, updatedThumbUrl?: string | null) => {
    if (!isOwner) return;
    setDb((prev) => {
      const exists = prev.games.some((g) => g.id === saved.id);
      const nextGames = exists
        ? prev.games.map((g) => (g.id === saved.id ? saved : g))
        : [saved, ...prev.games];

      const nextLocations =
        saved.location &&
        saved.status === 'owned' &&
        !prev.settings.savedLocations.includes(saved.location)
          ? [...prev.settings.savedLocations, saved.location]
          : prev.settings.savedLocations;

      const mergedTags = Array.from(
        new Set([...prev.settings.savedTags, ...saved.customTags])
      );

      return {
        ...prev,
        games: nextGames,
        settings: {
          ...prev.settings,
          savedLocations: nextLocations,
          savedTags: mergedTags,
        },
      };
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
      games: prev.games
        .filter((g) => g.id !== target.id)
        .map((g) => (g.baseGameId === target.id ? { ...g, baseGameId: null } : g)),
    }));

    if (selectedGameId === target.id) {
      setSelectedGameId(null);
      setActivePage('library');
    }
    showToast(`Deleted "${target.title}"`);
  };

  const handleMarkOwned = (game: Game) => {
    if (!isOwner) return;
    handleInlineUpdateGame({
      ...game,
      status: 'owned',
      purchaseDate: game.purchaseDate || new Date().toISOString().slice(0, 10),
      condition: game.condition === 'Unopened' ? 'Mint' : game.condition,
      location: game.location === 'Wishlist' ? '' : game.location,
      updatedAt: new Date().toISOString(),
    });
  };

  /* ---------- Play Logging ---------- */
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
    showToast('Play session logged!');
  };

  const confirmDeletePlay = () => {
    if (!pendingDeletePlay) return;
    const target = pendingDeletePlay;
    setPendingDeletePlay(null);
    setDb((prev) => ({
      ...prev,
      plays: prev.plays.filter((p) => p.id !== target.id),
    }));
    showToast('Deleted play session');
  };

  /* ---------- Community Ratings ---------- */
  const handleSaveCommunityRating = (rating: CommunityRating) => {
    if (!currentUser || !currentUser.emailVerified || currentUser.banned) return;
    if (rating.userId !== currentUser.id) return;
    setDb((prev) => {
      const exists = prev.communityRatings.some((r) => r.id === rating.id);
      return {
        ...prev,
        communityRatings: exists
          ? prev.communityRatings.map((r) => (r.id === rating.id ? rating : r))
          : [rating, ...prev.communityRatings],
      };
    });
    showToast('Community rating saved!');
  };

  const handleDeleteCommunityRating = (ratingId: string) => {
    if (!currentUser) return;
    setDb((prev) => ({
      ...prev,
      communityRatings: prev.communityRatings.filter(
        (r) => !(r.id === ratingId && r.userId === currentUser.id)
      ),
    }));
    showToast('Removed your rating');
  };

  /* ---------- Chat, Mentions, Notifications & Auto-Flagging ---------- */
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

      // Generate notifications for replies, @mentions, and comments on games a user rated
      const newNotifs: UserNotification[] = [];
      const notifiedUsers = new Set<string>([currentUser.id]);

      if (payload.parentId) {
        const parent = prev.comments.find((c) => c.id === payload.parentId);
        if (parent && !notifiedUsers.has(parent.userId)) {
          notifiedUsers.add(parent.userId);
          newNotifs.push({
            id: `notif-${Date.now()}-reply`,
            userId: parent.userId,
            actorUserId: currentUser.id,
            type: 'reply',
            gameId: payload.gameId,
            commentId: newMsg.id,
            message: `@${currentUser.username} replied to your comment.`,
            read: false,
            createdAt: now,
          });
        }
      }

      for (const uname of extractMentions(payload.body)) {
        const target = prev.users.find((u) => u.username.toLowerCase() === uname);
        if (target && !notifiedUsers.has(target.id)) {
          notifiedUsers.add(target.id);
          newNotifs.push({
            id: `notif-${Date.now()}-m-${target.id}`,
            userId: target.id,
            actorUserId: currentUser.id,
            type: 'mention',
            gameId: payload.gameId,
            commentId: newMsg.id,
            message: `@${currentUser.username} mentioned you in ${
              payload.gameId ? 'a game thread' : 'the Global Lounge'
            }.`,
            read: false,
            createdAt: now,
          });
        }
      }

      if (payload.gameId) {
        const g = prev.games.find((x) => x.id === payload.gameId);
        for (const r of prev.communityRatings) {
          if (r.gameId === payload.gameId && !notifiedUsers.has(r.userId)) {
            notifiedUsers.add(r.userId);
            newNotifs.push({
              id: `notif-${Date.now()}-g-${r.userId}`,
              userId: r.userId,
              actorUserId: currentUser.id,
              type: 'game_comment',
              gameId: payload.gameId,
              commentId: newMsg.id,
              message: `@${currentUser.username} commented on ${g?.title || 'a game you rated'}.`,
              read: false,
              createdAt: now,
            });
          }
        }
      }

      return {
        ...prev,
        comments: [...prev.comments, newMsg],
        reports: nextReports,
        notifications: [...newNotifs, ...prev.notifications],
      };
    });

    if (payload.flaggedReason) {
      showToast('Message posted and flagged for owner review.');
    }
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
      if (!msg) return prev;
      if (msg.userId !== currentUser.id && currentUser.role !== 'owner') return prev;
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
    showToast('Report submitted to owner moderation queue.');
  };

  /* ---------- Owner Moderation ---------- */
  const handleResolveReport = (reportId: string, status: ReportStatus, note?: string) => {
    if (!isOwner) return;
    setDb((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? { ...r, status, resolutionNote: note, resolvedAt: new Date().toISOString() }
          : r
      ),
      auditLogs: appendAudit(
        prev,
        'resolve_report',
        reportId,
        `Marked report ${reportId} as ${status}${note ? ` (${note})` : ''}`
      ),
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
    showToast('Updated member status');
  };

  /* ---------- Blocks, Guidelines, Account Deletion ---------- */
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
    setDb((prev) => ({
      ...prev,
      activeUserId: null,
      users: prev.users.filter((u) => u.id !== uid),
      communityRatings: prev.communityRatings.filter((r) => r.userId !== uid),
      comments: prev.comments.map((c) =>
        c.userId === uid ? { ...c, deleted: true, body: '' } : c
      ),
      blocks: prev.blocks.filter((b) => b.blockerId !== uid && b.blockedId !== uid),
      notifications: prev.notifications.filter((n) => n.userId !== uid),
    }));
    setActivePage('library');
    showToast('Your account and content have been deleted.');
  };

  /* ---------- Settings & Presets ---------- */
  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleSavePreset = (preset: FilterPreset) => {
    setDb((prev) => ({ ...prev, filterPresets: [...prev.filterPresets, preset] }));
    showToast(`Saved filter preset "${preset.name}"`);
  };

  const handleDeletePreset = (presetId: string) => {
    setDb((prev) => ({
      ...prev,
      filterPresets: prev.filterPresets.filter((p) => p.id !== presetId),
    }));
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
      games: prev.games.map((g) => {
        if (!(target.id in g.playerRatings)) return g;
        const nextRatings = { ...g.playerRatings };
        delete nextRatings[target.id];
        return { ...g, playerRatings: nextRatings };
      }),
    }));
    showToast(`Removed player "${target.name}"`);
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
    showToast('Reset to 10 sample games, plays & community data');
  };

  const toggleTheme = () =>
    handleUpdateSettings({ theme: db.settings.theme === 'light' ? 'dark' : 'light' });

  const navItems: {
    id: ActivePage;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    ownerOnly?: boolean;
  }[] = [
    { id: 'library', label: 'Library', icon: <BookMarked size={18} />, badge: ownedCount },
    { id: 'wishlist', label: 'Wishlist', icon: <Heart size={18} />, badge: wishlistCount },
    { id: 'log-play', label: 'Log a Play', icon: <ClipboardList size={18} />, ownerOnly: true },
    { id: 'stats', label: 'Stats Dashboard', icon: <BarChart3 size={18} /> },
    {
      id: 'lounge',
      label: 'Global Lounge',
      icon: <MessageSquare size={18} />,
      badge: db.comments.filter((c) => c.threadId === 'global-lounge' && !c.deleted).length,
    },
    {
      id: 'moderation',
      label: 'Moderation',
      icon: <Shield size={18} />,
      badge: openReportsCount > 0 ? openReportsCount : undefined,
      ownerOnly: true,
    },
    { id: 'settings', label: 'Settings', icon: <Settings size={18} /> },
  ];

  const visibleNavItems = navItems.filter((item) => !item.ownerOnly || isOwner);

  return (
    <div className="app-shell">
      {/* DESKTOP SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Dices size={20} />
          </div>
          <div>
            <div className="brand-title">Emmett's Shelf</div>
            <div className="brand-subtitle">Shared Board Game Hub</div>
          </div>
        </div>

        {/* ACTIVE ACCOUNT / ROLE SWITCHER BUTTON */}
        <button
          type="button"
          className="account-pill"
          onClick={() => setAuthOpen(true)}
          title="Switch account, sign up, or test permissions"
        >
          <span
            className="avatar-dot"
            style={{ background: currentUser?.avatarColor || 'var(--text-muted)' }}
          >
            {currentUser ? currentUser.username[0].toUpperCase() : '?'}
          </span>
          <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentUser ? `@${currentUser.username}` : 'Visitor (Read-only)'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {currentUser
                ? currentUser.role === 'owner'
                  ? 'Owner · Admin'
                  : currentUser.emailVerified
                  ? 'Verified Member'
                  : 'Unverified Email'
                : 'Sign in / Switch role'}
            </div>
          </div>
        </button>

        {/* PROFILE & NOTIFICATIONS QUICK ROW */}
        {currentUser && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flex: 1 }}
              onClick={() => openProfile(currentUser.id)}
            >
              <User size={13} /> Profile
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ position: 'relative' }}
              onClick={() => setNotifsOpen((v) => !v)}
              aria-label="Notifications"
            >
              <Bell size={14} />
              {unreadNotifCount > 0 && (
                <span className="notif-badge">{unreadNotifCount}</span>
              )}
            </button>
          </div>
        )}

        <nav className="nav-list" aria-label="Primary navigation">
          {visibleNavItems.map((item) => {
            const isActive =
              activePage === item.id ||
              (activePage === 'detail' && returnPage === item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item${isActive ? ' active' : ''}`}
                onClick={() => setActivePage(item.id)}
              >
                <span className="nav-item-left">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {isOwner && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={() => openAddModal(activePage === 'wishlist' ? 'wishlist' : 'owned')}
            >
              <Plus size={16} />
              Add Game
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ width: '100%' }}
            onClick={toggleTheme}
          >
            {db.settings.theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            {db.settings.theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>

          <div className="autosave-pill" title={saveError ?? 'Autosaved locally'}>
            <span
              className="autosave-dot"
              style={{
                background: saveError ? 'var(--accent-danger)' : 'var(--accent-primary)',
              }}
            />
            <span>{saveError ? 'Storage warning' : 'Autosaved locally'}</span>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="main-area">
        {/* MOBILE TOP BAR */}
        <header className="mobile-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div className="brand-mark" style={{ width: 32, height: 32 }}>
              <Dices size={17} />
            </div>
            <span className="brand-title">Emmett's Shelf</span>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setAuthOpen(true)}
            >
              {currentUser ? `@${currentUser.username}` : 'Sign In'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {db.settings.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
          </div>
        </header>

        {/* NOTIFICATIONS PANEL */}
        {notifsOpen && currentUser && (
          <div className="notif-drawer panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>Notifications ({unreadNotifCount} unread)</strong>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDb((prev) => ({
                    ...prev,
                    notifications: prev.notifications.map((n) =>
                      n.userId === currentUser.id ? { ...n, read: true } : n
                    ),
                  }));
                }}
              >
                Mark all read
              </button>
            </div>
            {myNotifications.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                You’re all caught up!
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {myNotifications.slice(0, 8).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className="linked-card"
                    style={{
                      textAlign: 'left',
                      background: n.read ? 'var(--bg-inset)' : 'var(--accent-primary-soft)',
                    }}
                    onClick={() => {
                      setDb((prev) => ({
                        ...prev,
                        notifications: prev.notifications.map((x) =>
                          x.id === n.id ? { ...x, read: true } : x
                        ),
                      }));
                      setNotifsOpen(false);
                      if (n.gameId) openGameDetail(n.gameId);
                      else setActivePage('lounge');
                    }}
                  >
                    <span style={{ fontSize: 13 }}>{n.message}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <main className="main-content">
          {(activePage === 'library' || activePage === 'wishlist') && (
            <LibraryView
              mode={activePage}
              games={db.games}
              plays={db.plays}
              communityRatings={db.communityRatings}
              presets={db.filterPresets}
              thumbs={thumbs}
              viewMode={db.settings.defaultView}
              canManageLibrary={isOwner}
              onViewModeChange={(mode) => handleUpdateSettings({ defaultView: mode })}
              onSelectGame={openGameDetail}
              onAddGame={() => openAddModal(activePage === 'wishlist' ? 'wishlist' : 'owned')}
              onSavePreset={handleSavePreset}
              onDeletePreset={handleDeletePreset}
            />
          )}

          {activePage === 'detail' && selectedGame && (
            <GameDetailView
              game={selectedGame}
              allGames={db.games}
              players={db.players}
              plays={db.plays}
              communityRatings={db.communityRatings}
              comments={db.comments}
              users={db.users}
              blocks={db.blocks}
              currentUser={currentUser}
              loungeRules={db.settings.loungeRules}
              thumbSrc={thumbs[selectedGame.id]}
              canManageLibrary={isOwner}
              onBack={() =>
                setActivePage(returnPage === 'wishlist' ? 'wishlist' : 'library')
              }
              onEdit={openEditModal}
              onUpdateGame={handleInlineUpdateGame}
              onDelete={(g) => setPendingDeleteGame(g)}
              onSelectGame={openGameDetail}
              onMarkOwned={handleMarkOwned}
              onQuickLogPlay={(gid) => {
                setLogPlayGameId(gid);
                setActivePage('log-play');
              }}
              onDeletePlay={(p) => setPendingDeletePlay(p)}
              onSaveCommunityRating={handleSaveCommunityRating}
              onDeleteCommunityRating={handleDeleteCommunityRating}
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
                showToast('Guidelines accepted! You can now post in chat.');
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

          {activePage === 'lounge' && (
            <div>
              <header className="page-header">
                <div>
                  <h1 className="page-title">Global Lounge</h1>
                  <p className="page-subtitle">
                    Plan upcoming game nights, debate mechanics, and share tabletop recommendations with members.
                  </p>
                </div>
              </header>
              <ChatThreadSection
                threadId="global-lounge"
                gameId={null}
                title="Member Lounge Chat"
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
              communityRatings={db.communityRatings}
              blocks={db.blocks}
              onBack={() => setActivePage(returnPage === 'profile' ? 'library' : returnPage)}
              onSelectGame={openGameDetail}
              onUpdateProfile={(updated) => {
                setDb((prev) => ({
                  ...prev,
                  users: prev.users.map((u) => (u.id === updated.id ? updated : u)),
                }));
                showToast('Profile updated');
              }}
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
                    'Updated Global Lounge rules'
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
      </div>

      {/* MOBILE BOTTOM NAV */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {visibleNavItems.slice(0, 5).map((item) => {
          const isActive =
            activePage === item.id ||
            (activePage === 'detail' && returnPage === item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn${isActive ? ' active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              {item.icon}
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* MODALS */}
      <GameFormModal
        open={formOpen}
        initialGame={editingGame}
        defaultStatus={formDefaultStatus}
        allGames={db.games}
        players={db.players}
        savedLocations={db.settings.savedLocations}
        savedTags={db.settings.savedTags}
        existingThumbSrc={editingGame ? thumbs[editingGame.id] : undefined}
        onSave={handleSaveGame}
        onClose={() => setFormOpen(false)}
      />

      <AuthModal
        open={authOpen}
        users={db.users}
        activeUserId={db.activeUserId}
        onSelectLocalUser={(uid) => {
          setDb((prev) => ({ ...prev, activeUserId: uid }));
          const found = db.users.find((u) => u.id === uid);
          showToast(found ? `Signed in as @${found.username}` : 'Viewing as read-only Visitor');
        }}
        onRegisterLocalUser={(profile) => {
          setDb((prev) => ({
            ...prev,
            users: [...prev.users, profile],
            activeUserId: profile.id,
          }));
          showToast(`Created @${profile.username} — verify email to rate & chat!`);
        }}
        onVerifyActiveEmail={() => {
          if (!currentUser) return;
          setDb((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === currentUser.id ? { ...u, emailVerified: true } : u
            ),
          }));
          showToast(`Verified email for @${currentUser.username}`);
        }}
        onClose={() => setAuthOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteGame)}
        title="Delete Game?"
        message={
          pendingDeleteGame
            ? `Permanently remove "${pendingDeleteGame.title}" and its cached cover image?`
            : ''
        }
        confirmLabel="Delete Game"
        danger
        onConfirm={confirmDeleteGame}
        onCancel={() => setPendingDeleteGame(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePlay)}
        title="Delete Play Session?"
        message="Remove this logged play session from your history and stats?"
        confirmLabel="Delete Play"
        danger
        onConfirm={confirmDeletePlay}
        onCancel={() => setPendingDeletePlay(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeletePlayer)}
        title="Remove Player?"
        message={
          pendingDeletePlayer
            ? `Remove "${pendingDeletePlayer.name}" from your saved players?`
            : ''
        }
        confirmLabel="Remove Player"
        danger
        onConfirm={confirmDeletePlayer}
        onCancel={() => setPendingDeletePlayer(null)}
      />

      <ConfirmDialog
        open={pendingDeleteAccount}
        title="Delete Your Account & All Content?"
        message="This removes your profile, all community ratings, blocks, and soft-deletes your chat messages. This cannot be undone."
        confirmLabel="Delete Everything"
        danger
        onConfirm={confirmDeleteMyAccount}
        onCancel={() => setPendingDeleteAccount(false)}
      />

      <ConfirmDialog
        open={pendingResetData}
        title="Reset to Sample Data?"
        message="Replace your local collection, play logs, and community demo data with the built-in sample dataset?"
        confirmLabel="Reset Shelf"
        danger
        onConfirm={confirmResetSampleData}
        onCancel={() => setPendingResetData(false)}
      />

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
