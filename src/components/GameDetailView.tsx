import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Camera,
  ClipboardList,
  Clock,
  Dices,
  Edit3,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Layers,
  Maximize2,
  RefreshCw,
  Star,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  CommunityPlayPhoto,
  Game,
  PlaySession,
  Player,
  UserBlock,
  UserProfile,
  WantToPlayEntry,
} from '../types/models';
import {
  formatPlayerCount,
  formatPlaytime,
  getComplexityLabel,
} from '../utils/validation';
import { computeGamePlaySummary } from '../utils/stats';
import { fetchCoverForGame } from '../services/bggService';
import { getGameFrameTheme } from '../utils/cardFrames';
import { CoverArt } from './CoverArt';
import { RulesVideoSection } from './RulesVideoSection';
import { ChatThreadSection } from './ChatThreadSection';
import { TableToolkitModal } from './TableToolkitModal';

interface GameDetailViewProps {
  game: Game;
  players: Player[];
  plays: PlaySession[];
  comments: ChatMessage[];
  users: UserProfile[];
  blocks: UserBlock[];
  currentUser: UserProfile | null;
  loungeRules: string;
  thumbSrc?: string;
  gameplaySrc?: string;
  communityPlayPhotos: CommunityPlayPhoto[];
  wantToPlay: WantToPlayEntry[];
  isUnplayed: boolean;
  playPhotos: Record<string, string>;
  canManageLibrary: boolean;
  onBack: () => void;
  onEdit: (game: Game) => void;
  onUpdateGame: (updated: Game, newThumbUrl?: string | null) => void;
  onQuickUploadCover: (game: Game, file: File) => void;
  onUploadGameplayPhoto: (game: Game, file: File) => void;
  onUploadCommunityPlayPhoto: (
    game: Game,
    file: File,
    caption: string,
    guestName?: string
  ) => Promise<void>;
  onDeleteCommunityPlayPhoto: (photo: CommunityPlayPhoto) => void;
  onToggleWantToPlay: (gameId: string) => void;
  onToggleUnplayed: (gameId: string) => void;
  onSavePlayFromScorepad: (play: PlaySession) => void;
  onAddSavedPlayer: (name: string, color: string) => void;
  onDelete: (game: Game) => void;
  onQuickLogPlay: (gameId: string) => void;
  onDeletePlay: (play: PlaySession) => void;
  onPostMessage: (payload: {
    threadId: string;
    gameId: string | null;
    body: string;
    parentId: string | null;
    flaggedReason: string | null;
  }) => void;
  onEditMessage: (id: string, body: string) => void;
  onSoftDeleteMessage: (id: string) => void;
  onRestoreMessage: (id: string) => void;
  onReportMessage: (id: string, reason: string) => void;
  onAcceptGuidelines: () => void;
  onViewProfile: (userId: string) => void;
  onRequireAuth: () => void;
}

type DetailTab = 'overview' | 'rules' | 'plays' | 'discussion';

const GAME_BACKDROPS: Record<string, string> = {
  'game-7-wonders-architects': '/backdrops/game-7-wonders-architects.jpg',
  'game-azul': '/backdrops/game-azul.jpg',
  'game-betrayal-3rd': '/backdrops/game-betrayal-3rd.jpg',
  'game-catan': '/backdrops/game-catan.jpg',
  'game-dune-uprising': '/backdrops/game-dune-uprising.jpg',
  'game-everdell': '/backdrops/game-everdell.jpg',
  'game-furnace': '/backdrops/game-furnace.jpg',
  'game-gloomhaven-jotl': '/backdrops/game-gloomhaven-jotl.jpg',
  'game-mysterium': '/backdrops/game-mysterium.jpg',
  'game-sky-team': '/backdrops/game-sky-team.jpg',
  'game-splendor': '/backdrops/game-splendor.jpg',
  'game-treasure-island': '/backdrops/game-treasure-island.jpg',
  'game-war-of-the-ring': '/backdrops/game-war-of-the-ring.jpg',
};

export function GameDetailView({
  game,
  players,
  plays,
  comments,
  users,
  blocks,
  currentUser,
  loungeRules,
  thumbSrc,
  gameplaySrc,
  communityPlayPhotos,
  wantToPlay,
  isUnplayed,
  playPhotos,
  canManageLibrary,
  onBack,
  onEdit,
  onUpdateGame,
  onQuickUploadCover,
  onUploadGameplayPhoto,
  onUploadCommunityPlayPhoto,
  onDeleteCommunityPlayPhoto,
  onToggleWantToPlay,
  onToggleUnplayed,
  onSavePlayFromScorepad,
  onAddSavedPlayer,
  onDelete,
  onQuickLogPlay,
  onDeletePlay,
  onPostMessage,
  onEditMessage,
  onSoftDeleteMessage,
  onRestoreMessage,
  onReportMessage,
  onAcceptGuidelines,
  onViewProfile,
  onRequireAuth,
}: GameDetailViewProps) {
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [refreshingCover, setRefreshingCover] = useState(false);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string; subtitle?: string } | null>(null);
  const [showPhotoComposer, setShowPhotoComposer] = useState(false);
  const [pendingPlayFile, setPendingPlayFile] = useState<File | null>(null);
  const [pendingPlayPreview, setPendingPlayPreview] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [guestName, setGuestName] = useState('');
  const [uploadingPlayPhoto, setUploadingPlayPhoto] = useState(false);
  const [toolkitOpen, setToolkitOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const gameplayFileRef = useRef<HTMLInputElement>(null);
  const communityPhotoRef = useRef<HTMLInputElement>(null);

  const gameWants = useMemo(
    () => wantToPlay.filter((w) => w.gameId === game.id),
    [wantToPlay, game.id]
  );
  const iWantToPlay = Boolean(
    currentUser && gameWants.some((w) => w.userId === currentUser.id)
  );
  const userMap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const gameCommunityPhotos = useMemo(
    () =>
      communityPlayPhotos
        .filter((p) => p.gameId === game.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [communityPlayPhotos, game.id]
  );

  const handleSelectCommunityFile = (file: File | undefined) => {
    if (!file) return;
    setPendingPlayFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPendingPlayPreview(reader.result);
    };
    reader.readAsDataURL(file);
    setShowPhotoComposer(true);
  };

  const handleSubmitCommunityPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPlayFile) return;
    setUploadingPlayPhoto(true);
    try {
      await onUploadCommunityPlayPhoto(game, pendingPlayFile, photoCaption.trim(), guestName.trim());
      setPendingPlayFile(null);
      setPendingPlayPreview(null);
      setPhotoCaption('');
      setShowPhotoComposer(false);
    } finally {
      setUploadingPlayPhoto(false);
    }
  };

  const selfPlayer = players.find((p) => p.isSelf) ?? players[0];
  const summary = useMemo(
    () => computeGamePlaySummary(game, plays, selfPlayer?.id ?? 'player-emmett'),
    [game, plays, selfPlayer]
  );

  const gamePlays = useMemo(
    () =>
      plays
        .filter((p) => p.gameId === game.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [plays, game.id]
  );

  const threadCount = useMemo(
    () =>
      comments.filter((c) => c.threadId === `game:${game.id}` && !c.deleted).length,
    [comments, game.id]
  );

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const frame = getGameFrameTheme(game);
  const heroFrameVars = {
    '--frame-border': frame.border,
    '--frame-accent': frame.accent,
    '--frame-glow': frame.glow,
    '--frame-mat': frame.matBg,
    '--frame-rim-light': frame.rimLight,
    '--frame-rim-dark': frame.rimDark,
  } as CSSProperties;
  const backdropUrl = GAME_BACKDROPS[game.id] ?? null;

  const handleRefreshCover = async () => {
    setRefreshingCover(true);
    setCoverNote(null);
    const res = await fetchCoverForGame(game, { force: false });
    if (res.ok && res.source && res.thumbDataUrl) {
      onUpdateGame(
        {
          ...game,
          cover: {
            ...game.cover,
            source: res.source,
            sourceUrl: res.sourceUrl ?? null,
            fetchedAt: res.fetchedAt ?? new Date().toISOString(),
            hasLocalImage: true,
          },
          updatedAt: new Date().toISOString(),
        },
        res.thumbDataUrl
      );
      setCoverNote(`Fetched from ${res.source.toUpperCase()}.`);
    } else {
      setCoverNote(res.reason ?? 'Could not fetch cover — upload your own anytime.');
    }
    setRefreshingCover(false);
  };

  return (
    <div className={backdropUrl ? 'detail-with-backdrop' : undefined}>
      {/* FULL-BLEED CUSTOM GAME WORLD BACKGROUND (LOCAL PREVIEW — NO BANNER) */}
      {backdropUrl && (
        <div className="game-world-backdrop" aria-hidden="true">
          <img src={backdropUrl} alt="" className="game-world-backdrop-img" />
          <div className="game-world-backdrop-vignette" />
        </div>
      )}

      <div className="detail-foreground">
      <div className="detail-back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Shelf
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${isUnplayed ? 'btn-star-active' : 'btn-secondary'}`}
            onClick={() => onToggleUnplayed(game.id)}
            aria-pressed={isUnplayed}
            title="Star this game to mark that you haven't played it yet"
          >
            <Star size={14} fill={isUnplayed ? 'currentColor' : 'none'} />
            {isUnplayed ? '★ Haven’t Played Yet' : 'Mark Haven’t Played'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${iWantToPlay ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              onToggleWantToPlay(game.id);
            }}
            title="Mark that you want to play this game next"
          >
            <Heart size={14} fill={iWantToPlay ? 'currentColor' : 'none'} />
            {iWantToPlay ? 'Want to Play' : 'Want to Play'}
            {gameWants.length > 0 ? ` (${gameWants.length})` : ''}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setToolkitOpen(true)}
            title="First-player picker, dice/coin & live scorepad"
          >
            <Dices size={14} /> Table Tools
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onQuickLogPlay(game.id)}
          >
            <ClipboardList size={14} /> Track a Play
          </button>
          {canManageLibrary && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onEdit(game)}
              >
                <Edit3 size={14} /> Edit
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-sm"
                onClick={() => onDelete(game)}
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* CLEAN HERO */}
      <section className="detail-hero themed-detail-hero" style={heroFrameVars}>
        <div className="detail-cover-box">
          <div className="detail-cover-frame">
            <CoverArt game={game} variant="full" thumbSrc={thumbSrc} />
          </div>

          {canManageLibrary && (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onQuickUploadCover(game, file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ flex: 1 }}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={13} /> Upload Cover
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={refreshingCover}
                onClick={handleRefreshCover}
                title="Try fetching cover from BGG or publisher page"
              >
                <RefreshCw size={13} /> {refreshingCover ? '…' : 'Fetch'}
              </button>
            </div>
          )}
          {coverNote && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{coverNote}</div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <h1 className="page-title" style={{ fontSize: 32 }}>
            {game.title}
          </h1>

          <p style={{ margin: '6px 0 14px', color: 'var(--text-secondary)', fontSize: 14.5 }}>
            {[
              game.yearPublished ? String(game.yearPublished) : null,
              game.publisher || null,
              game.designers.length > 0 ? game.designers.join(', ') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {game.shortDescription && (
            <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.6 }}>
              {game.shortDescription}
            </p>
          )}

          <div className="detail-stats-strip" style={{ marginBottom: 14 }}>
            <div className="stat-tile">
              <div className="stat-tile-label">
                <Users size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                Players
              </div>
              <div className="stat-tile-value">
                {formatPlayerCount(game.minPlayers, game.maxPlayers)}
              </div>
              {game.bestPlayerCounts.length > 0 && (
                <div className="stat-tile-sub">Best at {game.bestPlayerCounts.join(', ')}</div>
              )}
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Clock size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                Playtime
              </div>
              <div className="stat-tile-value">{formatPlaytime(game.playtimeMinutes)}</div>
              <div className="stat-tile-sub">
                {game.playtimeScalesWithPlayers ? 'Scales with players' : 'Fixed length'}
              </div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Layers size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                Complexity
              </div>
              <div className="stat-tile-value">
                {game.complexity !== null ? `${game.complexity.toFixed(1)} / 5` : '—'}
              </div>
              <div className="stat-tile-sub">{getComplexityLabel(game.complexity)}</div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">Age</div>
              <div className="stat-tile-value">
                {game.boxMinAge !== null ? `${game.boxMinAge}+` : '—'}
              </div>
              <div className="stat-tile-sub">On box</div>
            </div>
          </div>

          <div className="tag-row">
            {game.isCooperative && <span className="tag-pill coop">Co-op</span>}
            {game.mechanics.map((m) => (
              <span key={m} className="tag-pill">
                {m}
              </span>
            ))}
          </div>

          {gameWants.length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent-amber)', fontWeight: 600 }}>
              <Heart size={12} fill="currentColor" style={{ marginRight: 5, verticalAlign: '-1px' }} />
              {gameWants
                .map((w) => {
                  const u = userMap.get(w.userId);
                  return u ? `@${u.username}` : 'a member';
                })
                .join(', ')}{' '}
              {gameWants.length === 1 ? 'wants' : 'want'} to play this next
            </div>
          )}
        </div>
      </section>

      {/* CLEAN DETAIL SUB-TABS */}
      <div className="subtabs" role="tablist">
        {(
          [
            ['overview', 'Overview'],
            ['rules', 'Rules & Videos'],
            ['plays', `Plays (${gamePlays.length})`],
            ['discussion', `Discussion (${threadCount})`],
          ] as [DetailTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={detailTab === id}
            className={`subtab-btn${detailTab === id ? ' active' : ''}`}
            onClick={() => setDetailTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {detailTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* GAMEPLAY & PIECES ON THE TABLE SHOWCASE */}
          <section className="panel gameplay-showcase" style={heroFrameVars}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 className="panel-title" style={{ margin: 0 }}>
                  <ImageIcon size={17} color="var(--frame-border, var(--accent-primary))" />
                  Gameplay &amp; Pieces on the Table
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  See how {game.title} looks set up with its board, cards, and pieces.
                  {gameplaySrc ? ' Click image to zoom.' : ''}
                </p>
              </div>
              {canManageLibrary && (
                <>
                  <input
                    ref={gameplayFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadGameplayPhoto(game, file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => gameplayFileRef.current?.click()}
                  >
                    <Upload size={13} />
                    {gameplaySrc ? 'Swap Photo' : 'Upload Table Photo'}
                  </button>
                </>
              )}
            </div>

            {gameplaySrc ? (
              <button
                type="button"
                className="gameplay-photo-frame"
                onClick={() =>
                  setLightboxImage({
                    src: gameplaySrc,
                    title: `${game.title} — Gameplay & Pieces`,
                  })
                }
                aria-label={`View full-size gameplay and pieces photo for ${game.title}`}
              >
                <img
                  src={gameplaySrc}
                  alt={`${game.title} gameplay setup and pieces`}
                  className="gameplay-photo-img"
                />
                <span className="gameplay-zoom-pill">
                  <Maximize2 size={12} /> Inspect Pieces
                </span>
              </button>
            ) : (
              <div
                style={{
                  padding: '28px 16px',
                  textAlign: 'center',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                  fontSize: 13.5,
                }}
              >
                No gameplay setup photo added yet.
              </div>
            )}
          </section>

          {/* COMMUNITY TABLE PHOTOS — ANYONE CAN UPLOAD PHOTOS OF THEM PLAYING */}
          <section className="panel">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 className="panel-title" style={{ margin: 0 }}>
                  <Camera size={17} color="var(--accent-primary)" />
                  Photos of Us Playing ({gameCommunityPhotos.length})
                </h2>
                <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  Played {game.title} at game night? Upload a photo of your table or group playing!
                </p>
              </div>
              <div>
                <input
                  ref={communityPhotoRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    handleSelectCommunityFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => communityPhotoRef.current?.click()}
                >
                  <Camera size={14} /> Upload Play Photo
                </button>
              </div>
            </div>

            {showPhotoComposer && pendingPlayPreview && (
              <form
                onSubmit={handleSubmitCommunityPhoto}
                className="community-photo-composer"
              >
                <img
                  src={pendingPlayPreview}
                  alt="Preview of your play photo"
                  className="community-photo-preview"
                />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {!currentUser && (
                    <div className="field">
                      <label className="field-label">Your Name (optional)</label>
                      <input
                        className="input"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="e.g. Alex (or leave blank for Guest)"
                        maxLength={40}
                      />
                    </div>
                  )}
                  <div className="field">
                    <label className="field-label">Caption (optional)</label>
                    <input
                      className="input"
                      value={photoCaption}
                      onChange={(e) => setPhotoCaption(e.target.value)}
                      placeholder={`e.g. Epic ${game.title} finish on Friday night!`}
                      maxLength={200}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setShowPhotoComposer(false);
                        setPendingPlayFile(null);
                        setPendingPlayPreview(null);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={uploadingPlayPhoto}
                    >
                      <Upload size={13} /> {uploadingPlayPhoto ? 'Uploading…' : 'Post Play Photo'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {gameCommunityPhotos.length === 0 ? (
              <div
                style={{
                  padding: '22px 16px',
                  textAlign: 'center',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border-strong)',
                  color: 'var(--text-muted)',
                  fontSize: 13.5,
                }}
              >
                No player table photos shared for {game.title} yet. Tap “Upload Play Photo” to share the first one!
              </div>
            ) : (
              <div className="community-photo-grid">
                {gameCommunityPhotos.map((photo) => {
                  const imgSrc = playPhotos[photo.id] || photo.serverUrl || '';
                  if (!imgSrc) return null;
                  const canDelete =
                    canManageLibrary ||
                    (currentUser !== null && photo.userId === currentUser.id);
                  return (
                    <figure key={photo.id} className="community-photo-card">
                      <button
                        type="button"
                        className="community-photo-thumb-btn"
                        onClick={() =>
                          setLightboxImage({
                            src: imgSrc,
                            title: `${game.title} — Played by ${photo.authorName}`,
                            subtitle: photo.caption || undefined,
                          })
                        }
                        aria-label={`View play photo by ${photo.authorName}`}
                      >
                        <img src={imgSrc} alt={photo.caption || `Playing ${game.title}`} loading="lazy" />
                      </button>
                      <figcaption className="community-photo-meta">
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                            {photo.authorName}
                          </div>
                          {photo.caption && (
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {photo.caption}
                            </div>
                          )}
                          <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                            {photo.createdAt.slice(0, 10)}
                          </div>
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => onDeleteCommunityPlayPhoto(photo)}
                            aria-label="Delete play photo"
                            title="Delete play photo"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
          </section>

          <div className="detail-grid">
            <section className="panel">
              <h2 className="panel-title">Notes</h2>
              {game.notes ? (
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>
                  {game.notes}
                </p>
              ) : (
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
                  No personal notes yet.
                </p>
              )}
              {game.playtimeNotes && (
                <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  <strong>Playtime:</strong> {game.playtimeNotes}
                </p>
              )}
            </section>

            <section className="panel">
              <h2 className="panel-title">Shelf Details</h2>
              <div className="kv-list">
                <span className="kv-label">Location</span>
                <span className="kv-value">{game.location || 'Main Shelf'}</span>

                <span className="kv-label">Condition</span>
                <span className="kv-value">{game.condition}</span>

                <span className="kv-label">Pieces</span>
                <span className="kv-value">
                  {game.missingPieces
                    ? `Missing: ${game.missingPiecesNotes || 'Yes'}`
                    : 'Complete'}
                </span>

                {game.bggId && (
                  <>
                    <span className="kv-label">BoardGameGeek</span>
                    <span className="kv-value">
                      <a
                        href={`https://boardgamegeek.com/boardgame/${game.bggId}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        BGG #{game.bggId}
                        {game.bggRating ? ` (${game.bggRating.toFixed(1)})` : ''}
                        <ExternalLink size={12} />
                      </a>
                    </span>
                  </>
                )}

                {game.publisherUrl && (
                  <>
                    <span className="kv-label">Publisher</span>
                    <span className="kv-value">
                      <a
                        href={game.publisherUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        Visit site <ExternalLink size={12} />
                      </a>
                    </span>
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* FULL-SCREEN LIGHTBOX FOR GAMEPLAY & COMMUNITY PLAY PHOTOS */}
      {lightboxImage && (
        <div
          className="modal-backdrop lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
        >
          <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-bar">
              <div>
                <div className="font-display" style={{ fontSize: 19, fontWeight: 700, color: '#f6ecd9' }}>
                  {lightboxImage.title}
                </div>
                {lightboxImage.subtitle && (
                  <div style={{ fontSize: 13, color: 'rgba(246, 236, 217, 0.8)' }}>
                    {lightboxImage.subtitle}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLightboxImage(null)}
              >
                <X size={15} /> Close
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.title}
              className="lightbox-img"
            />
          </div>
        </div>
      )}

      {/* TAB 2: RULES & VIDEOS */}
      {detailTab === 'rules' && (
        <RulesVideoSection
          game={game}
          canEdit={canManageLibrary}
          onUpdateGame={(updated) => onUpdateGame(updated)}
        />
      )}

      {/* TAB 3: PLAYS */}
      {detailTab === 'plays' && (
        <section className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <h2 className="panel-title" style={{ margin: 0 }}>
                Play History ({gamePlays.length})
              </h2>
              {gamePlays.length > 0 && (
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  {(summary.totalMinutes / 60).toFixed(1)}h total · Last played {summary.lastPlayedDate}
                </p>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onQuickLogPlay(game.id)}
            >
              + Log a Play
            </button>
          </div>

          {gamePlays.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
              No plays tracked for {game.title} yet. Logging plays is completely optional—click
              “Log a Play” whenever you want to record a session.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {gamePlays.map((p) => {
                const winners = p.players
                  .filter((x) => x.isWinner)
                  .map((x) => playerMap.get(x.playerId)?.name)
                  .filter(Boolean);
                return (
                  <div key={p.id} className="play-log-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="font-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                        {p.date} · {p.durationMinutes ?? '?'}m · {p.location}
                      </span>
                      {canManageLibrary && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => onDeletePlay(p)}
                          aria-label="Delete play"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <div className="tag-row" style={{ marginTop: 6 }}>
                      {p.isCooperativePlay ? (
                        <span className={`tag-pill ${p.coopWon ? 'accent' : 'danger'}`}>
                          Co-op {p.coopWon ? 'Win' : 'Loss'}
                        </span>
                      ) : winners.length > 0 ? (
                        <span className="tag-pill amber">
                          <Trophy size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                          {winners.join(', ')}
                        </span>
                      ) : null}
                      <span className="tag-pill">
                        {p.players
                          .map((x) => {
                            const nm = playerMap.get(x.playerId)?.name ?? '?';
                            return x.score !== null ? `${nm} (${x.score})` : nm;
                          })
                          .join(', ')}
                      </span>
                    </div>
                    {p.moodNotes && (
                      <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                        {p.moodNotes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: DISCUSSION */}
      {detailTab === 'discussion' && (
        <ChatThreadSection
          threadId={`game:${game.id}`}
          gameId={game.id}
          title={`${game.title} Chat`}
          subtitle="Share strategies, house rules, or plan a session."
          loungeRules={loungeRules}
          messages={comments}
          users={users}
          blocks={blocks}
          currentUser={currentUser}
          onPostMessage={onPostMessage}
          onEditMessage={onEditMessage}
          onSoftDeleteMessage={onSoftDeleteMessage}
          onRestoreMessage={onRestoreMessage}
          onReportMessage={onReportMessage}
          onAcceptGuidelines={onAcceptGuidelines}
          onViewProfile={onViewProfile}
          onRequireAuth={onRequireAuth}
        />
      )}
      {/* QUICK TABLE UTILITIES MODAL (FIRST PLAYER, DICE/COIN, LIVE SCOREPAD) */}
      <TableToolkitModal
        open={toolkitOpen}
        game={game}
        players={players}
        onSavePlayFromScorepad={onSavePlayFromScorepad}
        onAddSavedPlayer={onAddSavedPlayer}
        onClose={() => setToolkitOpen(false)}
      />
      </div>
    </div>
  );
}
