import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Maximize2,
  RefreshCw,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  Game,
  PlaySession,
  Player,
  UserBlock,
  UserProfile,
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
  canManageLibrary: boolean;
  onBack: () => void;
  onEdit: (game: Game) => void;
  onUpdateGame: (updated: Game, newThumbUrl?: string | null) => void;
  onQuickUploadCover: (game: Game, file: File) => void;
  onUploadGameplayPhoto: (game: Game, file: File) => void;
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
  canManageLibrary,
  onBack,
  onEdit,
  onUpdateGame,
  onQuickUploadCover,
  onUploadGameplayPhoto,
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
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const gameplayFileRef = useRef<HTMLInputElement>(null);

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
    <div>
      <div className="detail-back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Shelf
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                onClick={() => setLightboxOpen(true)}
                aria-label={`View full-size gameplay and pieces photo for ${game.title}`}
              >
                <img
                  src={gameplaySrc}
                  alt={`${game.title} gameplay setup and pieces`}
                  className="gameplay-photo-img"
                  loading="lazy"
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

      {/* FULL-SCREEN LIGHTBOX FOR GAMEPLAY & PIECES */}
      {lightboxOpen && gameplaySrc && (
        <div
          className="modal-backdrop lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-bar">
              <span className="font-display" style={{ fontSize: 19, fontWeight: 700, color: '#f6ecd9' }}>
                {game.title} — Gameplay &amp; Pieces
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLightboxOpen(false)}
              >
                <X size={15} /> Close
              </button>
            </div>
            <img
              src={gameplaySrc}
              alt={`${game.title} gameplay and pieces full view`}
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
    </div>
  );
}
