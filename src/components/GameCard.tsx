import {
  AlertCircle,
  Clock,
  Dices,
  Layers,
  MapPin,
  Puzzle,
  Star,
  Users,
} from 'lucide-react';
import type { Game } from '../types/models';
import { formatPlayerCount, formatPlaytime } from '../utils/validation';
import { CoverArt } from './CoverArt';

interface GameCardProps {
  game: Game;
  baseGameTitle?: string;
  communityAvg?: number | null;
  communityCount?: number;
  playCount?: number;
  thumbSrc?: string;
  viewMode: 'grid' | 'list';
  onSelect: (gameId: string) => void;
}

export function GameCard({
  game,
  baseGameTitle,
  communityAvg = null,
  communityCount = 0,
  playCount = 0,
  thumbSrc,
  viewMode,
  onSelect,
}: GameCardProps) {
  if (viewMode === 'list') {
    return (
      <div
        className="game-list-row"
        role="button"
        tabIndex={0}
        onClick={() => onSelect(game.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(game.id);
          }
        }}
      >
        <div className="game-list-thumb">
          <CoverArt game={game} variant="thumb" thumbSrc={thumbSrc} compact />
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span
              className="font-display"
              style={{ fontWeight: 600, fontSize: 16, color: 'var(--text-primary)' }}
            >
              {game.title}
            </span>
            {game.yearPublished && (
              <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {game.yearPublished}
              </span>
            )}
            {game.isExpansion && (
              <span className="tag-pill expansion">
                Expansion{baseGameTitle ? ` · ${baseGameTitle}` : ''}
              </span>
            )}
            {game.isCooperative && <span className="tag-pill coop">Co-op</span>}
            {game.missingPieces && (
              <span className="tag-pill danger" title={game.missingPiecesNotes}>
                Missing piece
              </span>
            )}
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: 'var(--text-muted)',
              marginTop: 2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {[game.publisher, game.designers.join(', ')].filter(Boolean).join(' · ')}
            {game.location && game.status === 'owned' ? ` · ${game.location}` : ''}
          </div>
        </div>

        <div
          className="list-col-hide-md font-mono"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: 12.5,
            color: 'var(--text-secondary)',
          }}
        >
          <span className="spec-item" title="Players">
            <Users size={13} />
            {formatPlayerCount(game.minPlayers, game.maxPlayers)}
          </span>
          <span className="spec-item" title="Playtime">
            <Clock size={13} />
            {formatPlaytime(game.playtimeMinutes)}
          </span>
          {game.complexity !== null && (
            <span className="spec-item" title="Complexity (1–5)">
              <Layers size={13} />
              {game.complexity.toFixed(1)}
            </span>
          )}
          <span className="spec-item" title="Logged plays">
            <Dices size={13} />
            {playCount}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {communityAvg !== null && communityCount > 0 && (
            <span
              className="tag-pill accent font-mono"
              title={`Community avg from ${communityCount} member ratings`}
            >
              Comm {communityAvg.toFixed(1)} ({communityCount})
            </span>
          )}
          {game.myRating !== null ? (
            <span
              className="font-mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontWeight: 600,
                fontSize: 13.5,
                color: 'var(--accent-amber)',
              }}
              title="Owner rating"
            >
              <Star size={14} fill="currentColor" />
              {game.myRating.toFixed(1)}
            </span>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <article
      className="game-card"
      role="button"
      tabIndex={0}
      onClick={() => onSelect(game.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(game.id);
        }
      }}
    >
      <div className="game-card-cover-wrap">
        <CoverArt game={game} variant="thumb" thumbSrc={thumbSrc} />
        <div className="game-card-badges-top">
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {game.isExpansion && (
              <span className="status-pill expansion">
                <Puzzle size={11} />
                Expansion
              </span>
            )}
            {game.isCooperative && <span className="status-pill coop">Co-op</span>}
            {game.status === 'wishlist' && (
              <span className="status-pill wishlist">Wishlist</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            {communityAvg !== null && communityCount > 0 && (
              <span
                className="rating-badge"
                style={{ background: 'rgba(44, 94, 70, 0.9)', color: '#fff' }}
                title={`Community average (${communityCount} member ratings)`}
              >
                {communityAvg.toFixed(1)} ({communityCount})
              </span>
            )}
            {game.myRating !== null && (
              <span className="rating-badge" title="Owner rating (out of 10)">
                <Star size={11} fill="currentColor" />
                {game.myRating.toFixed(1)}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="game-card-body">
        <div>
          <h3 className="game-card-title">{game.title}</h3>
          <div className="game-card-meta">
            {game.yearPublished && <span className="font-mono">{game.yearPublished}</span>}
            {game.publisher && <span>· {game.publisher}</span>}
            {playCount > 0 && (
              <span className="font-mono" style={{ color: 'var(--accent-primary)' }}>
                · {playCount} {playCount === 1 ? 'play' : 'plays'}
              </span>
            )}
          </div>
        </div>

        {game.isExpansion && baseGameTitle && (
          <div style={{ fontSize: 12, color: 'var(--accent-expansion)', fontWeight: 500 }}>
            Expands: {baseGameTitle}
          </div>
        )}

        {game.shortDescription && (
          <p className="game-card-desc">{game.shortDescription}</p>
        )}

        <div className="tag-row">
          {game.mechanics.slice(0, 2).map((mech) => (
            <span key={mech} className="tag-pill">
              {mech}
            </span>
          ))}
          {game.customTags.slice(0, 1).map((tag) => (
            <span key={tag} className="tag-pill accent">
              {tag}
            </span>
          ))}
          {game.missingPieces && (
            <span className="tag-pill danger" title={game.missingPiecesNotes}>
              <AlertCircle size={10} style={{ verticalAlign: '-1px', marginRight: 3 }} />
              Missing piece
            </span>
          )}
        </div>

        <div className="game-card-specs">
          <span className="spec-item" title="Player count">
            <Users size={13} />
            {formatPlayerCount(game.minPlayers, game.maxPlayers)}p
            {game.bestPlayerCounts.length > 0 && (
              <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                ({game.bestPlayerCounts.join('/')})
              </span>
            )}
          </span>
          <span className="spec-item" title="Typical playing time">
            <Clock size={13} />
            {formatPlaytime(game.playtimeMinutes)}
          </span>
          {game.complexity !== null && (
            <span className="spec-item" title="Complexity / weight (1–5)">
              <Layers size={13} />
              {game.complexity.toFixed(1)}
            </span>
          )}
          {game.location && game.status === 'owned' && (
            <span
              className="spec-item"
              style={{
                marginLeft: 'auto',
                fontFamily: 'var(--font-sans)',
                fontSize: 11.5,
                color: 'var(--text-muted)',
                maxWidth: 110,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={game.location}
            >
              <MapPin size={11} />
              {game.location}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
