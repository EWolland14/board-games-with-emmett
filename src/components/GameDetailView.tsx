import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ExternalLink,
  Gift,
  History,
  Layers,
  MapPin,
  Puzzle,
  RefreshCw,
  Star,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ChatMessage,
  CommunityRating,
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
import { CoverArt } from './CoverArt';
import { RulesVideoSection } from './RulesVideoSection';
import { CommunityRatingsSection } from './CommunityRatingsSection';
import { ChatThreadSection } from './ChatThreadSection';

interface GameDetailViewProps {
  game: Game;
  allGames: Game[];
  players: Player[];
  plays: PlaySession[];
  communityRatings: CommunityRating[];
  comments: ChatMessage[];
  users: UserProfile[];
  blocks: UserBlock[];
  currentUser: UserProfile | null;
  loungeRules: string;
  thumbSrc?: string;
  canManageLibrary: boolean;
  onBack: () => void;
  onEdit: (game: Game) => void;
  onUpdateGame: (updated: Game, newThumbUrl?: string | null) => void;
  onDelete: (game: Game) => void;
  onSelectGame: (gameId: string) => void;
  onMarkOwned?: (game: Game) => void;
  onQuickLogPlay: (gameId: string) => void;
  onDeletePlay: (play: PlaySession) => void;
  onSaveCommunityRating: (rating: CommunityRating) => void;
  onDeleteCommunityRating: (ratingId: string) => void;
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

export function GameDetailView({
  game,
  allGames,
  players,
  plays,
  communityRatings,
  comments,
  users,
  blocks,
  currentUser,
  loungeRules,
  thumbSrc,
  canManageLibrary,
  onBack,
  onEdit,
  onUpdateGame,
  onDelete,
  onSelectGame,
  onMarkOwned,
  onQuickLogPlay,
  onDeletePlay,
  onSaveCommunityRating,
  onDeleteCommunityRating,
  onPostMessage,
  onEditMessage,
  onSoftDeleteMessage,
  onRestoreMessage,
  onReportMessage,
  onAcceptGuidelines,
  onViewProfile,
  onRequireAuth,
}: GameDetailViewProps) {
  const [refreshingCover, setRefreshingCover] = useState(false);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(game.customSummary);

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

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const baseGame = game.baseGameId
    ? allGames.find((g) => g.id === game.baseGameId) ?? null
    : null;
  const linkedExpansions = allGames.filter(
    (g) => g.isExpansion && g.baseGameId === game.id
  );

  const playerRatingsList = Object.entries(game.playerRatings)
    .map(([playerId, score]) => {
      const player = players.find((p) => p.id === playerId);
      return player ? { player, score } : null;
    })
    .filter((x): x is { player: Player; score: number } => x !== null);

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
      setCoverNote(`Cover refreshed from ${res.source.toUpperCase()}.`);
    } else {
      setCoverNote(res.reason ?? 'Could not refresh cover.');
    }
    setRefreshingCover(false);
  };

  return (
    <div>
      <div className="detail-back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} />
          Back to {game.status === 'wishlist' ? 'Wishlist' : 'Library'}
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canManageLibrary && game.status === 'owned' && !game.isExpansion && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onQuickLogPlay(game.id)}
            >
              <ClipboardList size={15} />
              Log a Play
            </button>
          )}
          {canManageLibrary && game.status === 'wishlist' && onMarkOwned && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onMarkOwned(game)}
            >
              <CheckCircle2 size={15} />
              Move to Owned Shelf
            </button>
          )}
          {canManageLibrary && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onEdit(game)}
              >
                <Edit3 size={15} />
                Edit Game
              </button>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => onDelete(game)}
              >
                <Trash2 size={15} />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      {/* HERO SECTION */}
      <section className="detail-hero">
        <div className="detail-cover-box">
          <div className="detail-cover-frame">
            <CoverArt game={game} variant="full" thumbSrc={thumbSrc} />
          </div>
          <div className="detail-cover-caption">
            <span>
              Cover:{' '}
              <strong style={{ textTransform: 'capitalize' }}>{game.cover.source}</strong>
              {game.cover.hasLocalImage ? ' · Offline cached' : ''}
            </span>
            {canManageLibrary && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '3px 7px' }}
                disabled={refreshingCover}
                onClick={handleRefreshCover}
                title="Refresh cover from BGG or publisher page"
              >
                <RefreshCw size={12} />
                {refreshingCover ? 'Fetching…' : 'Refresh cover'}
              </button>
            )}
          </div>
          {coverNote && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{coverNote}</div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 8 }}>
            <span
              className={`tag-pill ${
                game.status === 'owned'
                  ? 'accent'
                  : game.status === 'wishlist'
                  ? 'amber'
                  : ''
              }`}
            >
              {game.status === 'owned'
                ? 'Owned'
                : game.status === 'wishlist'
                ? 'Wishlist'
                : 'Previously Owned'}
            </span>
            {game.isExpansion && (
              <span className="tag-pill expansion">
                <Puzzle size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Expansion
              </span>
            )}
            {game.isCooperative && <span className="tag-pill coop">Cooperative</span>}
            {game.missingPieces && (
              <span className="tag-pill danger">
                <AlertTriangle size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Missing Pieces
              </span>
            )}
          </div>

          <h1 className="page-title" style={{ fontSize: 34 }}>
            {game.title}
          </h1>

          <p style={{ margin: '6px 0 12px', color: 'var(--text-secondary)', fontSize: 14.5 }}>
            {[
              game.yearPublished ? String(game.yearPublished) : null,
              game.publisher || null,
              game.designers.length > 0 ? `Designed by ${game.designers.join(', ')}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {game.shortDescription && (
            <p style={{ margin: '0 0 14px', fontSize: 15.5, lineHeight: 1.55 }}>
              {game.shortDescription}
            </p>
          )}

          {/* KEY TABLETOP STATS STRIP */}
          <div className="detail-stats-strip">
            <div className="stat-tile">
              <div className="stat-tile-label">
                <Users size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Players
              </div>
              <div className="stat-tile-value">
                {formatPlayerCount(game.minPlayers, game.maxPlayers)}
              </div>
              <div className="stat-tile-sub">
                {game.bestPlayerCounts.length > 0
                  ? `Best at ${game.bestPlayerCounts.join(', ')}`
                  : 'Any count'}
              </div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Playtime
              </div>
              <div className="stat-tile-value">{formatPlaytime(game.playtimeMinutes)}</div>
              <div className="stat-tile-sub">
                {game.playtimeScalesWithPlayers ? 'Scales with players' : 'Fixed length'}
              </div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Layers size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Complexity
              </div>
              <div className="stat-tile-value">
                {game.complexity !== null ? `${game.complexity.toFixed(2)} / 5` : '—'}
              </div>
              <div className="stat-tile-sub">{getComplexityLabel(game.complexity)}</div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">Age</div>
              <div className="stat-tile-value">
                {game.boxMinAge !== null ? `${game.boxMinAge}+` : '—'}
              </div>
              <div className="stat-tile-sub">
                {game.recommendedAge !== null ? `Rec: ${game.recommendedAge}+` : 'On box'}
              </div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Star size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                Owner Rating
              </div>
              <div
                className="stat-tile-value"
                style={{ color: game.myRating !== null ? 'var(--accent-amber)' : undefined }}
              >
                {game.myRating !== null ? `${game.myRating.toFixed(1)} / 10` : 'Unrated'}
              </div>
              <div className="stat-tile-sub">
                {game.bggRating !== null
                  ? `BGG ${game.bggRating.toFixed(2)}${game.bggRank ? ` (#${game.bggRank})` : ''}`
                  : 'No BGG data'}
              </div>
            </div>
          </div>

          <div className="tag-row">
            {game.mechanics.map((m) => (
              <span key={m} className="tag-pill">
                {m}
              </span>
            ))}
            {game.themes.map((t) => (
              <span key={t} className="tag-pill amber">
                {t}
              </span>
            ))}
            {game.customTags.map((tag) => (
              <span key={tag} className="tag-pill accent">
                #{tag}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* MAIN TWO-COLUMN BODY */}
      <div className="detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Auto-Generated & Editable Per-Game Summary */}
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 className="panel-title" style={{ margin: 0 }}>
                Play Summary & Review
              </h2>
              {canManageLibrary && !editingSummary && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setSummaryDraft(game.customSummary || summary.autoParagraph);
                    setEditingSummary(true);
                  }}
                >
                  <Edit3 size={13} /> Edit Summary
                </button>
              )}
            </div>

            {editingSummary ? (
              <div>
                <textarea
                  className="textarea"
                  rows={3}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      onUpdateGame({ ...game, customSummary: '' });
                      setEditingSummary(false);
                    }}
                  >
                    Use Auto-Summary
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onUpdateGame({ ...game, customSummary: summaryDraft.trim() });
                      setEditingSummary(false);
                    }}
                  >
                    <Check size={14} /> Save
                  </button>
                </div>
              </div>
            ) : (
              <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.55 }}>
                {game.customSummary || summary.autoParagraph}
              </p>
            )}

            {game.shortReview && (
              <blockquote
                style={{
                  margin: '0 0 12px',
                  padding: '10px 14px',
                  borderLeft: '3px solid var(--accent-amber)',
                  background: 'var(--bg-inset)',
                  borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                  fontStyle: 'italic',
                }}
              >
                "{game.shortReview}"
              </blockquote>
            )}

            {game.notes && (
              <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)', fontSize: 14 }}>
                {game.notes}
              </p>
            )}
          </section>

          {/* RULES & EMBEDDED YOUTUBE VIDEOS */}
          <RulesVideoSection
            game={game}
            canEdit={canManageLibrary}
            onUpdateGame={(updated) => onUpdateGame(updated)}
          />

          {/* COMMUNITY RATINGS & REVIEWS */}
          <CommunityRatingsSection
            game={game}
            ratings={communityRatings}
            users={users}
            blocks={blocks}
            currentUser={currentUser}
            onSaveRating={onSaveCommunityRating}
            onDeleteRating={onDeleteCommunityRating}
            onViewProfile={onViewProfile}
            onRequireAuth={onRequireAuth}
          />

          {/* GAME DISCUSSION CHAT THREAD */}
          <ChatThreadSection
            threadId={`game:${game.id}`}
            gameId={game.id}
            title={`${game.title} Discussion Thread`}
            subtitle="Ask rules questions, share favorite strategies, or plan a game night for this title."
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
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* PLAY HISTORY FOR THIS GAME */}
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="panel-title" style={{ margin: 0 }}>
                <History size={17} color="var(--accent-primary)" />
                Play History ({gamePlays.length})
              </h2>
              {canManageLibrary && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onQuickLogPlay(game.id)}
                >
                  + Log
                </button>
              )}
            </div>

            <div className="detail-stats-strip" style={{ marginTop: 0, marginBottom: 12 }}>
              <div className="stat-tile">
                <div className="stat-tile-label">Total Hours</div>
                <div className="stat-tile-value">{(summary.totalMinutes / 60).toFixed(1)}h</div>
              </div>
              <div className="stat-tile">
                <div className="stat-tile-label">Cost / Play</div>
                <div className="stat-tile-value">
                  {summary.costPerPlay !== null ? `$${summary.costPerPlay.toFixed(2)}` : '—'}
                </div>
              </div>
              <div className="stat-tile">
                <div className="stat-tile-label">Avg Score</div>
                <div className="stat-tile-value">{summary.myAvgScore ?? '—'}</div>
              </div>
            </div>

            {gamePlays.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                No plays logged for {game.title} yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {gamePlays.map((p) => {
                  const winners = p.players
                    .filter((x) => x.isWinner)
                    .map((x) => playerMap.get(x.playerId)?.name)
                    .filter(Boolean);
                  return (
                    <div key={p.id} className="play-log-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="font-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                          {p.date} · {p.durationMinutes ?? '?'}m
                        </span>
                        {canManageLibrary && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-icon"
                            onClick={() => onDeletePlay(p)}
                            aria-label="Delete play"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                      <div className="tag-row" style={{ marginTop: 4 }}>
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
                        <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {p.moodNotes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* SHELF & ACQUISITION */}
          <section className="panel">
            <h2 className="panel-title">
              <MapPin size={17} color="var(--accent-primary)" />
              Shelf & Acquisition
            </h2>
            <div className="kv-list">
              <span className="kv-label">Location</span>
              <span className="kv-value">{game.location || 'Not assigned'}</span>

              <span className="kv-label">Condition</span>
              <span className="kv-value">{game.condition}</span>

              <span className="kv-label">Acquired</span>
              <span className="kv-value">
                {game.purchaseDate || '—'}
                {game.isGift && (
                  <span className="tag-pill amber" style={{ marginLeft: 8 }}>
                    <Gift size={10} style={{ marginRight: 3 }} /> Gift
                  </span>
                )}
              </span>

              <span className="kv-label">Price Paid</span>
              <span className="kv-value font-mono">
                {game.pricePaid !== null ? `$${game.pricePaid.toFixed(2)}` : '—'}
              </span>

              <span className="kv-label">Where Bought</span>
              <span className="kv-value">{game.whereBought || '—'}</span>

              <span className="kv-label">Pieces</span>
              <span className="kv-value">
                {game.missingPieces ? (
                  <span style={{ color: 'var(--accent-danger)' }}>
                    Missing: {game.missingPiecesNotes || 'Yes'}
                  </span>
                ) : (
                  'Complete'
                )}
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
                      BGG #{game.bggId} <ExternalLink size={12} />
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
                      Product page <ExternalLink size={12} />
                    </a>
                  </span>
                </>
              )}
            </div>
          </section>

          {/* Local Group Ratings */}
          {playerRatingsList.length > 0 && (
            <section className="panel">
              <h2 className="panel-title">Game-Night Group Ratings</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {playerRatingsList.map(({ player, score }) => (
                  <div
                    key={player.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 11px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        background: player.color,
                      }}
                    />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{player.name}</span>
                    <span className="font-mono" style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>
                      {score.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Linked Base Game or Expansions */}
          {(baseGame || linkedExpansions.length > 0) && (
            <section className="panel">
              <h2 className="panel-title">
                <Puzzle size={17} color="var(--accent-expansion)" />
                {baseGame ? 'Base Game' : `Expansions (${linkedExpansions.length})`}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {baseGame && (
                  <div className="linked-card" onClick={() => onSelectGame(baseGame.id)}>
                    <div>
                      <div className="font-display" style={{ fontWeight: 600 }}>
                        {baseGame.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Base game</div>
                    </div>
                    <span className="tag-pill accent">Open</span>
                  </div>
                )}
                {linkedExpansions.map((exp) => (
                  <div
                    key={exp.id}
                    className="linked-card"
                    onClick={() => onSelectGame(exp.id)}
                  >
                    <div>
                      <div className="font-display" style={{ fontWeight: 600 }}>
                        {exp.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {exp.status === 'owned' ? exp.location || 'Owned' : 'Wishlist'}
                      </div>
                    </div>
                    <span className="tag-pill expansion">Expansion</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
