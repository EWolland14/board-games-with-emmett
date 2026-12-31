import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Gift,
  History,
  Layers,
  MapPin,
  Puzzle,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type { Game, Player } from '../types/models';
import {
  formatPlayerCount,
  formatPlaytime,
  getComplexityLabel,
} from '../utils/validation';
import { CoverArt } from './CoverArt';

interface GameDetailViewProps {
  game: Game;
  allGames: Game[];
  players: Player[];
  thumbSrc?: string;
  onBack: () => void;
  onEdit: (game: Game) => void;
  onDelete: (game: Game) => void;
  onSelectGame: (gameId: string) => void;
  onMarkOwned?: (game: Game) => void;
}

export function GameDetailView({
  game,
  allGames,
  players,
  thumbSrc,
  onBack,
  onEdit,
  onDelete,
  onSelectGame,
  onMarkOwned,
}: GameDetailViewProps) {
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

  return (
    <div>
      <div className="detail-back-row">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} />
          Back to {game.status === 'wishlist' ? 'Wishlist' : 'Library'}
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {game.status === 'wishlist' && onMarkOwned && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onMarkOwned(game)}
            >
              <CheckCircle2 size={15} />
              Move to Owned Shelf
            </button>
          )}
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
              <strong style={{ textTransform: 'capitalize' }}>
                {game.cover.source}
              </strong>
              {game.cover.hasLocalImage ? ' · Offline cached' : ''}
            </span>
            {game.cover.fetchedAt && (
              <span>{new Date(game.cover.fetchedAt).toLocaleDateString()}</span>
            )}
          </div>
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
                <AlertTriangle
                  size={11}
                  style={{ verticalAlign: '-1px', marginRight: 4 }}
                />
                Missing Pieces
              </span>
            )}
          </div>

          <h1 className="page-title" style={{ fontSize: 34 }}>
            {game.title}
          </h1>

          <p
            style={{
              margin: '6px 0 12px',
              color: 'var(--text-secondary)',
              fontSize: 14.5,
            }}
          >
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
                {game.recommendedAge !== null
                  ? `Rec: ${game.recommendedAge}+`
                  : 'Printed on box'}
              </div>
            </div>

            <div className="stat-tile">
              <div className="stat-tile-label">
                <Star size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                My Rating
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

          {/* TAXONOMY TAGS */}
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

      {/* BODY PANELS */}
      <div className="detail-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Review & Notes */}
          <section className="panel">
            <h2 className="panel-title">Review & Personal Notes</h2>
            {game.shortReview ? (
              <blockquote
                style={{
                  margin: '0 0 14px',
                  padding: '10px 14px',
                  borderLeft: '3px solid var(--accent-amber)',
                  background: 'var(--bg-inset)',
                  borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                  fontStyle: 'italic',
                  color: 'var(--text-primary)',
                }}
              >
                "{game.shortReview}"
              </blockquote>
            ) : (
              <p style={{ margin: '0 0 12px', color: 'var(--text-muted)', fontSize: 13.5 }}>
                No short review written yet.
              </p>
            )}

            {game.notes ? (
              <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>
                {game.notes}
              </p>
            ) : (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
                No additional notes yet. Click Edit Game to add setup reminders or personal notes.
              </p>
            )}

            {game.playtimeNotes && (
              <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                <strong>Playtime note:</strong> {game.playtimeNotes}
              </p>
            )}
          </section>

          {/* Group Ratings */}
          {playerRatingsList.length > 0 && (
            <section className="panel">
              <h2 className="panel-title">Group Ratings</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {playerRatingsList.map(({ player, score }) => (
                  <div
                    key={player.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 12px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: player.color,
                      }}
                    />
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{player.name}</span>
                    <span
                      className="font-mono"
                      style={{ color: 'var(--accent-amber)', fontWeight: 600 }}
                    >
                      {score.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Rules & Videos Preview (Phase 3) */}
          <section className="panel">
            <h2 className="panel-title">
              <BookOpen size={17} color="var(--accent-primary)" />
              Rules & Teaching Resources
              <span className="nav-pill-soon" style={{ marginLeft: 'auto' }}>
                Full editor in Phase 3
              </span>
            </h2>
            {game.teachInFiveMinutes ? (
              <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>
                  How to teach in 5 minutes:
                </strong>{' '}
                {game.teachInFiveMinutes}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
                Rulebooks, quick-reference cards, and embedded YouTube tutorials will live here in Phase 3.
              </p>
            )}
          </section>

          {/* Play History Preview (Phase 4) */}
          <section className="panel">
            <h2 className="panel-title">
              <History size={17} color="var(--accent-primary)" />
              Play History & Game Stats
              <span className="nav-pill-soon" style={{ marginLeft: 'auto' }}>
                Arrives in Phase 4–5
              </span>
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
              Once play logging is added in Phase 4, this panel will track every session,
              win rate, average score, cost per play, and an auto-generated summary.
            </p>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Shelf, Condition & Acquisition */}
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
                  <span
                    className="tag-pill amber"
                    style={{ marginLeft: 8, verticalAlign: '1px' }}
                  >
                    <Gift size={10} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                    Gift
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
                    Missing: {game.missingPiecesNotes || 'Yes (no details)'}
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
                      BGG #{game.bggId}
                      <ExternalLink size={12} />
                    </a>
                  </span>
                </>
              )}

              {game.publisherUrl && (
                <>
                  <span className="kv-label">Publisher Page</span>
                  <span className="kv-value">
                    <a
                      href={game.publisherUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      Visit site
                      <ExternalLink size={12} />
                    </a>
                  </span>
                </>
              )}
            </div>
          </section>

          {/* Linked Base Game or Expansions */}
          {(baseGame || linkedExpansions.length > 0) && (
            <section className="panel">
              <h2 className="panel-title">
                <Puzzle size={17} color="var(--accent-expansion)" />
                {baseGame ? 'Base Game' : `Owned Expansions (${linkedExpansions.length})`}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {baseGame && (
                  <div
                    className="linked-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectGame(baseGame.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSelectGame(baseGame.id);
                    }}
                  >
                    <div>
                      <div className="font-display" style={{ fontWeight: 600 }}>
                        {baseGame.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Base game · {baseGame.yearPublished ?? ''}
                      </div>
                    </div>
                    <span className="tag-pill accent">Open</span>
                  </div>
                )}
                {linkedExpansions.map((exp) => (
                  <div
                    key={exp.id}
                    className="linked-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectGame(exp.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSelectGame(exp.id);
                    }}
                  >
                    <div>
                      <div className="font-display" style={{ fontWeight: 600 }}>
                        {exp.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {exp.status === 'owned' ? exp.location || 'Owned' : 'Wishlist'}
                        {exp.pricePaid !== null ? ` · $${exp.pricePaid.toFixed(2)}` : ''}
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
