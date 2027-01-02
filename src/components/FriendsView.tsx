import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellRing,
  Check,
  Copy,
  Crown,
  GripVertical,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { DeviceNotifPermission } from '../services/deviceNotifications';
import type {
  Friendship,
  Game,
  UserGameRanking,
  UserProfile,
} from '../types/models';
import { CoverArt } from './CoverArt';

interface FriendsViewProps {
  games: Game[];
  thumbs: Record<string, string>;
  users: UserProfile[];
  currentUser: UserProfile | null;
  friendships: Friendship[];
  rankings: UserGameRanking[];
  myUnplayedGameIds: Set<string>;
  onSaveRanking: (rankedGameIds: string[]) => void;
  onToggleUnplayed: (gameId: string) => void;
  onSendFriendRequest: (targetUserId: string) => void;
  onAcceptFriendRequest: (friendshipId: string) => void;
  onRemoveFriendship: (friendshipId: string) => void;
  onRefreshSocial?: () => Promise<void> | void;
  deviceNotifPermission?: DeviceNotifPermission;
  onEnableDeviceNotifications?: () => Promise<void> | void;
  onSelectGame: (gameId: string) => void;
  onViewProfile: (userId: string) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string) => void;
}

type FriendsSubTab = 'rank' | 'group' | 'friends';

export function FriendsView({
  games,
  thumbs,
  users,
  currentUser,
  friendships,
  rankings,
  myUnplayedGameIds,
  onSaveRanking,
  onToggleUnplayed,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRemoveFriendship,
  onRefreshSocial,
  deviceNotifPermission = 'default',
  onEnableDeviceNotifications,
  onSelectGame,
  onViewProfile,
  onRequireAuth,
  onNotify,
}: FriendsViewProps) {
  const [subTab, setSubTab] = useState<FriendsSubTab>('friends');
  const [friendSearch, setFriendSearch] = useState('');
  const [directUsername, setDirectUsername] = useState('');
  const [directError, setDirectError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [compareUserId, setCompareUserId] = useState<string | null>(null);

  // Drag-and-drop state for personal ranking list
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const ownedGames = useMemo(
    () =>
      games
        .filter((g) => g.status === 'owned' && !g.isExpansion)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [games]
  );

  const gameMap = useMemo(() => new Map(ownedGames.map((g) => [g.id, g])), [ownedGames]);
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const rankingMap = useMemo(
    () => new Map(rankings.map((r) => [r.userId, r])),
    [rankings]
  );

  const mySavedRanking = currentUser ? rankingMap.get(currentUser.id) ?? null : null;

  // Local ordered draft initialized from saved ranking (excluding starred "Haven't Played Yet" games)
  const [draftIds, setDraftIds] = useState<string[]>(() => {
    const base =
      mySavedRanking && mySavedRanking.rankedGameIds.length > 0
        ? mySavedRanking.rankedGameIds.filter((id) => gameMap.has(id))
        : ownedGames.map((g) => g.id);
    return base.filter((id) => !myUnplayedGameIds.has(id));
  });

  // Sync draft when switching accounts, toggling unplayed stars, or receiving live cloud update
  const unplayedKey = useMemo(
    () => Array.from(myUnplayedGameIds).sort().join(','),
    [myUnplayedGameIds]
  );

  useEffect(() => {
    const base = mySavedRanking
      ? mySavedRanking.rankedGameIds.filter((id) => gameMap.has(id))
      : ownedGames.map((g) => g.id);
    setDraftIds(base.filter((id) => !myUnplayedGameIds.has(id)));
  }, [currentUser?.id, mySavedRanking?.updatedAt, ownedGames.length, unplayedKey]);

  const unrankedGames = useMemo(() => {
    const inDraft = new Set(draftIds);
    return ownedGames.filter((g) => !inDraft.has(g.id));
  }, [ownedGames, draftIds]);

  const persistOrder = (nextIds: string[]) => {
    setDraftIds(nextIds);
    if (currentUser) {
      onSaveRanking(nextIds);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1600);
    }
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= draftIds.length ||
      toIdx >= draftIds.length
    ) {
      return;
    }
    const next = [...draftIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    persistOrder(next);
  };

  const markAsUnplayed = (gameId: string) => {
    if (!myUnplayedGameIds.has(gameId)) {
      onToggleUnplayed(gameId);
    } else {
      persistOrder(draftIds.filter((id) => id !== gameId));
    }
  };

  const addBackToRanked = (gameId: string) => {
    if (myUnplayedGameIds.has(gameId)) {
      onToggleUnplayed(gameId);
      return;
    }
    if (draftIds.includes(gameId)) return;
    persistOrder([...draftIds, gameId]);
  };

  const resetOrderAlphabetical = () => {
    persistOrder(ownedGames.map((g) => g.id));
  };

  /* ---------- Friendships & Incoming Requests ---------- */
  const myFriendships = useMemo(() => {
    if (!currentUser) return [];
    return friendships.filter(
      (f) => f.requesterId === currentUser.id || f.recipientId === currentUser.id
    );
  }, [friendships, currentUser]);

  const acceptedFriends = useMemo(() => {
    if (!currentUser) return [];
    return myFriendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const otherId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
        return { friendship: f, user: userMap.get(otherId) ?? null };
      })
      .filter((x): x is { friendship: Friendship; user: UserProfile } => x.user !== null);
  }, [myFriendships, currentUser, userMap]);

  const incomingRequests = useMemo(() => {
    if (!currentUser) return [];
    return myFriendships
      .filter((f) => f.status === 'pending' && f.recipientId === currentUser.id)
      .map((f) => ({ friendship: f, user: userMap.get(f.requesterId) ?? null }))
      .filter((x): x is { friendship: Friendship; user: UserProfile } => x.user !== null);
  }, [myFriendships, currentUser, userMap]);

  const outgoingRequests = useMemo(() => {
    if (!currentUser) return [];
    return myFriendships
      .filter((f) => f.status === 'pending' && f.requesterId === currentUser.id)
      .map((f) => ({ friendship: f, user: userMap.get(f.recipientId) ?? null }))
      .filter((x): x is { friendship: Friendship; user: UserProfile } => x.user !== null);
  }, [myFriendships, currentUser, userMap]);

  const relationshipByUserId = useMemo(() => {
    const map = new Map<string, Friendship>();
    if (!currentUser) return map;
    for (const f of myFriendships) {
      const otherId = f.requesterId === currentUser.id ? f.recipientId : f.requesterId;
      map.set(otherId, f);
    }
    return map;
  }, [myFriendships, currentUser]);

  const discoverableMembers = useMemo(() => {
    const q = friendSearch.trim().toLowerCase().replace(/^@/, '');
    return users
      .filter((u) => !currentUser || u.id !== currentUser.id)
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q)
        );
      })
      // Show newest accounts at the top so newly registered friends are immediately visible
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [users, currentUser, friendSearch]);

  const handleDirectSendRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setDirectError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const targetName = directUsername.trim().replace(/^@/, '').toLowerCase();
    if (!targetName) return;
    if (targetName === currentUser.username.toLowerCase()) {
      setDirectError('You cannot send a friend request to yourself.');
      return;
    }
    const match = users.find((u) => u.username.toLowerCase() === targetName);
    if (!match) {
      setDirectError(
        `No account found for "@${targetName}" yet. Have them open your shelf link and create an account first!`
      );
      return;
    }
    onSendFriendRequest(match.id);
    setDirectUsername('');
  };

  const handleRefresh = async () => {
    if (!onRefreshSocial) return;
    setRefreshing(true);
    try {
      await onRefreshSocial();
      onNotify('Checked for new accounts & friend requests');
    } finally {
      setRefreshing(false);
    }
  };

  /* ---------- Group Consensus Ranking (Borda / Avg Rank across all submitted rankings) ---------- */
  const submittedRankings = useMemo(
    () => rankings.filter((r) => r.rankedGameIds.length > 0 && userMap.has(r.userId)),
    [rankings, userMap]
  );

  const consensusRows = useMemo(() => {
    if (submittedRankings.length === 0) return [];
    const totalGames = Math.max(1, ownedGames.length);
    const stats = new Map<
      string,
      { game: Game; rankSum: number; count: number; borda: number; firstPlaces: number }
    >();

    for (const r of submittedRankings) {
      r.rankedGameIds.forEach((gid, idx) => {
        const g = gameMap.get(gid);
        if (!g) return;
        const pos = idx + 1;
        const cur = stats.get(gid) ?? {
          game: g,
          rankSum: 0,
          count: 0,
          borda: 0,
          firstPlaces: 0,
        };
        cur.rankSum += pos;
        cur.count += 1;
        cur.borda += Math.max(1, totalGames - idx);
        if (pos === 1) cur.firstPlaces += 1;
        stats.set(gid, cur);
      });
    }

    return Array.from(stats.values())
      .map((s) => ({
        ...s,
        avgRank: s.rankSum / s.count,
      }))
      .sort((a, b) => a.avgRank - b.avgRank || b.borda - a.borda || a.game.title.localeCompare(b.game.title));
  }, [submittedRankings, ownedGames.length, gameMap]);

  const compareRanking = useMemo(() => {
    if (compareUserId) return rankingMap.get(compareUserId) ?? null;
    const other = submittedRankings.find((r) => r.userId !== currentUser?.id);
    return other ?? submittedRankings[0] ?? null;
  }, [compareUserId, rankingMap, submittedRankings, currentUser?.id]);

  const handleCopyInvite = async () => {
    const shareUrl = window.location.origin;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify('Shelf link copied! Text it to friends so they can sign up & rank your games.');
    } catch {
      onNotify(`Share this link with friends: ${shareUrl}`);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Friends &amp; Game Rankings</h1>
          <p className="page-subtitle">
            Add friends, drag Emmett’s games into your personal favorite order, and see where the
            group agrees.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {currentUser &&
            onEnableDeviceNotifications &&
            deviceNotifPermission !== 'unsupported' && (
              <button
                type="button"
                className={`btn btn-sm ${
                  deviceNotifPermission === 'granted' ? 'btn-secondary' : 'btn-primary'
                }`}
                onClick={onEnableDeviceNotifications}
                title={
                  deviceNotifPermission === 'granted'
                    ? 'Device notifications are enabled for incoming friend requests'
                    : deviceNotifPermission === 'denied'
                      ? 'Notifications are blocked in your browser site settings'
                      : 'Get notified on this device when someone sends you a friend request'
                }
              >
                {deviceNotifPermission === 'granted' ? (
                  <>
                    <BellRing size={14} /> Device Alerts On
                  </>
                ) : deviceNotifPermission === 'denied' ? (
                  <>
                    <Bell size={14} /> Alerts Blocked
                  </>
                ) : (
                  <>
                    <BellRing size={14} /> Enable Device Alerts
                  </>
                )}
              </button>
            )}
          <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyInvite}>
            <Copy size={14} /> Copy Invite Link
          </button>
        </div>
      </header>

      {/* SUB-TABS */}
      <div className="subtabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'friends'}
          className={`subtab-btn${subTab === 'friends' ? ' active' : ''}`}
          onClick={() => setSubTab('friends')}
        >
          Friends ({acceptedFriends.length}
          {incomingRequests.length > 0 ? ` · ${incomingRequests.length} new` : ''})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'rank'}
          className={`subtab-btn${subTab === 'rank' ? ' active' : ''}`}
          onClick={() => setSubTab('rank')}
        >
          Rank Games ({draftIds.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'group'}
          className={`subtab-btn${subTab === 'group' ? ' active' : ''}`}
          onClick={() => setSubTab('group')}
        >
          Group Consensus ({submittedRankings.length})
        </button>
      </div>

      {/* =================================================================
          SUB-TAB 1: DRAG-TO-RANK GAMES UI
         ================================================================= */}
      {subTab === 'rank' && (
        <section className="panel">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 14,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 className="panel-title" style={{ margin: 0 }}>
                <Trophy size={17} color="var(--accent-amber)" />
                {currentUser
                  ? `@${currentUser.username}’s Ranked Shelf`
                  : 'Drag to Rank Emmett’s Games'}
              </h2>
              <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                Drag any game up or down (or tap ▲ / ▼ on mobile) to order from your #1 favorite
                downward.{' '}
                <span className="tag-pill unplayed-tag" style={{ marginLeft: 4 }}>
                  <Star size={10} fill="currentColor" style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Star = Haven’t Played Yet
                </span>
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {justSaved && (
                <span className="tag-pill accent">
                  <Check size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                  Saved
                </span>
              )}
              {currentUser ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => persistOrder(draftIds)}
                  >
                    <Check size={14} /> Save My Ranking
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={resetOrderAlphabetical}
                    title="Reset to A–Z with all 13 games"
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={onRequireAuth}>
                  Sign In to Save Your Ranking
                </button>
              )}
            </div>
          </div>

          {/* DRAGGABLE RANK LIST */}
          <div className="rank-drag-list" role="list" aria-label="Ranked board games">
            {draftIds.map((gid, idx) => {
              const game = gameMap.get(gid);
              if (!game) return null;
              const rankNum = idx + 1;
              const isDragging = dragIndex === idx;
              const isOver = overIndex === idx && dragIndex !== null && dragIndex !== idx;
              const medalClass =
                rankNum === 1
                  ? 'gold'
                  : rankNum === 2
                    ? 'silver'
                    : rankNum === 3
                      ? 'bronze'
                      : '';

              return (
                <div
                  key={gid}
                  role="listitem"
                  draggable
                  onDragStart={(e) => {
                    setDragIndex(idx);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', gid);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (overIndex !== idx) setOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (overIndex === idx) setOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null && dragIndex !== idx) {
                      moveItem(dragIndex, idx);
                    }
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                  className={`rank-drag-item${isDragging ? ' is-dragging' : ''}${
                    isOver ? ' is-drop-target' : ''
                  }`}
                >
                  <span className="rank-grip" title="Drag to reorder" aria-hidden="true">
                    <GripVertical size={17} />
                  </span>

                  <span className={`rank-medal font-mono ${medalClass}`}>
                    {rankNum === 1 ? <Crown size={13} /> : `#${rankNum}`}
                  </span>

                  <div className="rank-thumb">
                    <CoverArt game={game} variant="thumb" thumbSrc={thumbs[game.id]} compact />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <button
                      type="button"
                      className="link-btn font-display"
                      style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.15 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectGame(game.id);
                      }}
                    >
                      {game.title}
                    </button>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {[
                        game.yearPublished ? String(game.yearPublished) : null,
                        game.publisher || null,
                        game.complexity !== null ? `Weight ${game.complexity.toFixed(1)}/5` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>

                  <div className="rank-controls">
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon rank-move-btn"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, idx - 1)}
                      aria-label={`Move ${game.title} up`}
                      title="Move up"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon rank-move-btn"
                      disabled={idx === draftIds.length - 1}
                      onClick={() => moveItem(idx, idx + 1)}
                      aria-label={`Move ${game.title} down`}
                      title="Move down"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm rank-star-btn"
                      onClick={() => markAsUnplayed(gid)}
                      aria-label={`Star ${game.title} as haven't played yet`}
                      title="Star: I haven’t played this yet"
                    >
                      <Star size={13} />
                      <span className="rank-star-label">Unplayed</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* HAVEN'T PLAYED YET STARRED TRAY */}
          {unrankedGames.length > 0 && (
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--accent-amber)',
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Star size={14} fill="currentColor" />
                Haven’t Played Yet ({unrankedGames.length}) — tap any starred game once you’ve played it to rank it
              </div>
              <div className="pill-selector">
                {unrankedGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="pill-option unplayed-tray-pill"
                    onClick={() => addBackToRanked(g.id)}
                  >
                    <Star size={11} fill="currentColor" style={{ marginRight: 5, verticalAlign: '-1px' }} />
                    {g.title}
                    <Plus size={11} style={{ marginLeft: 5, verticalAlign: '-1px', opacity: 0.7 }} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* =================================================================
          SUB-TAB 2: GROUP CONSENSUS & COMPARE FRIENDS' RANKINGS
         ================================================================= */}
      {subTab === 'group' && (
        <div className="detail-grid">
          <section className="panel">
            <h2 className="panel-title">
              <Crown size={17} color="var(--accent-amber)" />
              Group Consensus Ranking
            </h2>
            <p style={{ margin: '-6px 0 14px', fontSize: 13, color: 'var(--text-muted)' }}>
              Combined ranking across {submittedRankings.length}{' '}
              {submittedRankings.length === 1 ? 'person' : 'people'} who ranked Emmett’s shelf.
            </p>

            {consensusRows.length === 0 ? (
              <div style={{ padding: '20px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13.5 }}>
                No one has saved a ranking yet! Go to the <strong>Rank Games</strong> tab, drag your
                favorites to the top, and click <strong>Save My Ranking</strong>.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {consensusRows.map((row, idx) => {
                  const pos = idx + 1;
                  const medal = pos === 1 ? 'gold' : pos === 2 ? 'silver' : pos === 3 ? 'bronze' : '';
                  const myPos = mySavedRanking
                    ? mySavedRanking.rankedGameIds.indexOf(row.game.id) + 1
                    : 0;
                  return (
                    <div key={row.game.id} className="consensus-row">
                      <span className={`rank-medal font-mono ${medal}`}>
                        {pos === 1 ? <Crown size={13} /> : `#${pos}`}
                      </span>
                      <div className="rank-thumb">
                        <CoverArt game={row.game} variant="thumb" thumbSrc={thumbs[row.game.id]} compact />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <button
                          type="button"
                          className="link-btn font-display"
                          style={{ fontSize: 17, fontWeight: 700 }}
                          onClick={() => onSelectGame(row.game.id)}
                        >
                          {row.game.title}
                        </button>
                        <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Avg #{row.avgRank.toFixed(1)} · {row.count}{' '}
                          {row.count === 1 ? 'ranking' : 'rankings'}
                          {row.firstPlaces > 0 ? ` · ${row.firstPlaces}× #1 pick` : ''}
                        </div>
                      </div>
                      {myPos > 0 && (
                        <span className="tag-pill accent font-mono">You: #{myPos}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <h2 className="panel-title">
              <Users size={17} color="var(--accent-primary)" />
              Compare Friends’ Rankings
            </h2>

            {submittedRankings.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                Once you and your friends save rankings, tap any person here to compare their list
                against yours.
              </p>
            ) : (
              <>
                <div className="pill-selector" style={{ marginBottom: 14 }}>
                  {submittedRankings.map((r) => {
                    const u = userMap.get(r.userId);
                    if (!u) return null;
                    const active = compareRanking?.userId === r.userId;
                    return (
                      <button
                        key={r.userId}
                        type="button"
                        className={`pill-option${active ? ' selected' : ''}`}
                        onClick={() => setCompareUserId(r.userId)}
                      >
                        @{u.username} ({r.rankedGameIds.length})
                      </button>
                    );
                  })}
                </div>

                {compareRanking && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {compareRanking.rankedGameIds.map((gid, idx) => {
                      const g = gameMap.get(gid);
                      if (!g) return null;
                      const theirPos = idx + 1;
                      const myPos =
                        mySavedRanking && compareRanking.userId !== currentUser?.id
                          ? mySavedRanking.rankedGameIds.indexOf(gid) + 1
                          : 0;
                      const diff = myPos > 0 ? myPos - theirPos : 0;

                      return (
                        <div key={gid} className="resource-row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                            <span className="font-mono" style={{ fontWeight: 700, width: 26, color: 'var(--accent-amber)' }}>
                              #{theirPos}
                            </span>
                            <button
                              type="button"
                              className="link-btn"
                              style={{
                                fontWeight: 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              onClick={() => onSelectGame(g.id)}
                            >
                              {g.title}
                            </button>
                          </div>
                          {myPos > 0 && (
                            <span
                              className={`tag-pill font-mono ${
                                diff === 0 ? 'accent' : Math.abs(diff) >= 4 ? 'amber' : ''
                              }`}
                            >
                              {diff === 0 ? 'Same!' : `You #${myPos}`}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* =================================================================
          SUB-TAB 3: FRIENDS LIST & ADD FRIENDS
         ================================================================= */}
      {subTab === 'friends' && (
        <div className="detail-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* PENDING REQUESTS */}
            {incomingRequests.length > 0 && (
              <section className="panel">
                <h2 className="panel-title">
                  <UserPlus size={17} color="var(--accent-amber)" />
                  Friend Requests ({incomingRequests.length})
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {incomingRequests.map(({ friendship, user }) => (
                    <div key={friendship.id} className="resource-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="avatar-dot" style={{ background: user.avatarColor }}>
                          {user.username[0].toUpperCase()}
                        </span>
                        <div>
                          <div style={{ fontWeight: 600 }}>{user.displayName}</div>
                          <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            @{user.username}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onAcceptFriendRequest(friendship.id)}
                        >
                          <Check size={13} /> Accept
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onRemoveFriendship(friendship.id)}
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* MY FRIENDS */}
            <section className="panel">
              <h2 className="panel-title">
                <UserCheck size={17} color="var(--accent-primary)" />
                My Friends ({acceptedFriends.length})
              </h2>
              {!currentUser ? (
                <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                  <p style={{ margin: '0 0 10px' }}>Sign in to add friends and compare your game rankings.</p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={onRequireAuth}>
                    Sign In / Create Account
                  </button>
                </div>
              ) : acceptedFriends.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                  No friends added yet. Search people on Emmett’s Shelf on the right, or click{' '}
                  <strong>Copy Invite Link</strong> to invite your game group!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {acceptedFriends.map(({ friendship, user }) => {
                    const hasRanked = (rankingMap.get(user.id)?.rankedGameIds.length ?? 0) > 0;
                    return (
                      <div key={friendship.id} className="resource-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          {user.avatarUrl ? (
                            <img
                              src={user.avatarUrl}
                              alt={user.displayName}
                              className="avatar-dot"
                              style={{ objectFit: 'cover' }}
                            />
                          ) : (
                            <span className="avatar-dot" style={{ background: user.avatarColor }}>
                              {user.username[0].toUpperCase()}
                            </span>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <button
                              type="button"
                              className="link-btn"
                              style={{ fontWeight: 600 }}
                              onClick={() => onViewProfile(user.id)}
                            >
                              {user.displayName}
                            </button>
                            <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                              @{user.username}
                              {hasRanked
                                ? ` · Ranked ${rankingMap.get(user.id)!.rankedGameIds.length} games`
                                : ' · Not ranked yet'}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          {hasRanked && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setCompareUserId(user.id);
                                setSubTab('group');
                              }}
                            >
                              Rankings
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => onRemoveFriendship(friendship.id)}
                            aria-label={`Remove @${user.username}`}
                            title="Remove friend"
                          >
                            <UserMinus size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {outgoingRequests.length > 0 && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                    Sent Requests ({outgoingRequests.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {outgoingRequests.map(({ friendship, user }) => (
                      <div key={friendship.id} className="resource-row">
                        <span style={{ fontSize: 13 }}>
                          <strong>{user.displayName}</strong>{' '}
                          <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                            @{user.username}
                          </span>
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onRemoveFriendship(friendship.id)}
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* ADD FRIENDS DIRECTORY */}
          <section className="panel">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}
            >
              <h2 className="panel-title" style={{ margin: 0 }}>
                <UserPlus size={17} color="var(--accent-primary)" />
                Send Friend Request ({discoverableMembers.length})
              </h2>
              {onRefreshSocial && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={refreshing}
                  onClick={handleRefresh}
                  title="Check for newly created accounts"
                >
                  <RefreshCw size={13} /> {refreshing ? 'Checking…' : 'Refresh'}
                </button>
              )}
            </div>

            {/* QUICK SEND BY @USERNAME */}
            <form
              onSubmit={handleDirectSendRequest}
              style={{ display: 'flex', gap: 8, marginBottom: 10 }}
            >
              <input
                className="input"
                value={directUsername}
                onChange={(e) => {
                  setDirectUsername(e.target.value);
                  setDirectError(null);
                }}
                placeholder="Type exact @username to send request…"
                style={{ padding: '8px 11px', fontSize: 13.5 }}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <UserPlus size={13} /> Send
              </button>
            </form>
            {directError && (
              <div className="field-error" style={{ marginBottom: 10 }}>
                {directError}
              </div>
            )}

            <div className="search-wrap" style={{ marginBottom: 12 }}>
              <Search size={15} className="search-icon" />
              <input
                type="search"
                className="input search-input"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Filter registered accounts…"
              />
            </div>

            {discoverableMembers.length === 0 ? (
              <div style={{ fontSize: 13.5, color: 'var(--text-muted)', textAlign: 'center', padding: '16px 8px' }}>
                No other accounts found yet. As soon as a friend creates an account on your link,
                they’ll appear right here so you can send them a friend request!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {discoverableMembers.map((u) => {
                  const rel = relationshipByUserId.get(u.id);
                  const isRecent =
                    Date.now() - new Date(u.createdAt).getTime() < 7 * 86_400_000;
                  return (
                    <div key={u.id} className="resource-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        {u.avatarUrl ? (
                          <img
                            src={u.avatarUrl}
                            alt={u.displayName}
                            className="avatar-dot"
                            style={{ objectFit: 'cover' }}
                          />
                        ) : (
                          <span className="avatar-dot" style={{ background: u.avatarColor }}>
                            {u.username[0].toUpperCase()}
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="link-btn"
                              style={{ fontWeight: 600 }}
                              onClick={() => onViewProfile(u.id)}
                            >
                              {u.displayName}
                            </button>
                            {isRecent && u.role !== 'owner' && (
                              <span className="tag-pill accent">New</span>
                            )}
                          </div>
                          <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            @{u.username}
                            {u.role === 'owner' ? ' · Shelf Owner' : ''}
                          </div>
                        </div>
                      </div>

                      {!currentUser ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={onRequireAuth}
                        >
                          Sign In
                        </button>
                      ) : rel?.status === 'accepted' ? (
                        <span className="tag-pill accent">
                          <UserCheck size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                          Friends
                        </span>
                      ) : rel?.status === 'pending' && rel.recipientId === currentUser.id ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onAcceptFriendRequest(rel.id)}
                        >
                          <Check size={13} /> Accept
                        </button>
                      ) : rel?.status === 'pending' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="tag-pill">Requested</span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onRemoveFriendship(rel.id)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onSendFriendRequest(u.id)}
                        >
                          <UserPlus size={13} /> Send Request
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
