import { useRef, type CSSProperties } from 'react';
import { Clock, Heart, Layers, Star, Upload, Users } from 'lucide-react';
import type { Game } from '../types/models';
import { formatPlayerCount, formatPlaytime } from '../utils/validation';
import { getGameFrameTheme } from '../utils/cardFrames';
import { CoverArt } from './CoverArt';

interface GameCardProps {
  game: Game;
  playCount?: number;
  wantCount?: number;
  isUnplayed?: boolean;
  complexityRank?: number;
  thumbSrc?: string;
  viewMode: 'grid' | 'list';
  canEditCover?: boolean;
  onSelect: (gameId: string) => void;
  onToggleUnplayed?: (gameId: string) => void;
  onQuickUploadCover?: (game: Game, file: File) => void;
}

export function GameCard({
  game,
  playCount = 0,
  wantCount = 0,
  isUnplayed = false,
  complexityRank,
  thumbSrc,
  viewMode,
  canEditCover = false,
  onSelect,
  onToggleUnplayed,
  onQuickUploadCover,
}: GameCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const frame = getGameFrameTheme(game);

  const frameVars = {
    '--frame-border': frame.border,
    '--frame-accent': frame.accent,
    '--frame-glow': frame.glow,
    '--frame-mat': frame.matBg,
    '--frame-rim-light': frame.rimLight,
    '--frame-rim-dark': frame.rimDark,
  } as CSSProperties;

  if (viewMode === 'list') {
    return (
      <div
        className="game-list-row themed-list-row"
        style={frameVars}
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
        <div className="game-list-thumb" style={{ borderColor: frame.border }}>
          <CoverArt game={game} variant="thumb" thumbSrc={thumbSrc} compact />
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {complexityRank !== undefined && (
              <span className="complexity-rank-inline font-mono">#{complexityRank}</span>
            )}
            <span className="font-display" style={{ fontWeight: 700, fontSize: 18 }}>
              {game.title}
            </span>
            {game.isCooperative && <span className="tag-pill coop">Co-op</span>}
            {isUnplayed && (
              <span className="tag-pill unplayed-tag" title="Starred: Haven't played yet">
                <Star size={10} fill="currentColor" style={{ marginRight: 3, verticalAlign: '-1px' }} />
                Haven’t Played
              </span>
            )}
            {wantCount > 0 && (
              <span className="tag-pill amber" title={`${wantCount} want to play`}>
                <Heart size={10} fill="currentColor" style={{ marginRight: 3, verticalAlign: '-1px' }} />
                {wantCount}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 2 }}>
            {[game.yearPublished, game.publisher].filter(Boolean).join(' · ')}
          </div>
        </div>

        <div
          className="list-col-hide-md font-mono"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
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
        </div>

        <div className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {playCount > 0 ? `${playCount} ${playCount === 1 ? 'play' : 'plays'}` : ''}
        </div>
      </div>
    );
  }

  return (
    <article
      className="game-card tabletop-card"
      style={frameVars}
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
      {/* Game-themed corner filigree brackets */}
      <span className="card-corner tl" aria-hidden="true" />
      <span className="card-corner tr" aria-hidden="true" />
      <span className="card-corner bl" aria-hidden="true" />
      <span className="card-corner br" aria-hidden="true" />

      {/* Subtle thematic crest medallion centered on top frame edge */}
      <span className="card-crest" aria-hidden="true" title={frame.label}>
        {frame.emblem}
      </span>

      <div className="tabletop-card-inner">
        <div className="game-card-cover-wrap tabletop-frame">
          <CoverArt game={game} variant="thumb" thumbSrc={thumbSrc} />

          {(complexityRank !== undefined || game.isCooperative) && (
            <div className="game-card-badges-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                {complexityRank !== undefined && (
                  <span
                    className="complexity-rank-pill font-mono"
                    title={
                      game.complexity !== null
                        ? `Complexity Rank #${complexityRank} (${game.complexity.toFixed(2)} / 5)`
                        : `Rank #${complexityRank}`
                    }
                  >
                    #{complexityRank}
                    {game.complexity !== null ? ` · ${game.complexity.toFixed(1)}/5` : ''}
                  </span>
                )}
                {game.isCooperative && <span className="status-pill coop">Co-op</span>}
              </div>
            </div>
          )}

          {onToggleUnplayed && (
            <button
              type="button"
              className={`unplayed-star-pill${isUnplayed ? ' active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleUnplayed(game.id);
              }}
              aria-pressed={isUnplayed}
              aria-label={
                isUnplayed
                  ? `Unstar ${game.title} (mark as played)`
                  : `Star ${game.title} as haven't played yet`
              }
              title={
                isUnplayed
                  ? 'Starred: Haven’t played yet (click to clear)'
                  : 'Star: I haven’t played this yet'
              }
            >
              <Star size={12} fill={isUnplayed ? 'currentColor' : 'none'} />
              <span>{isUnplayed ? 'Haven’t Played' : 'Unplayed?'}</span>
            </button>
          )}

          {canEditCover && onQuickUploadCover && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onQuickUploadCover(game, file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="cover-upload-pill"
                onClick={(e) => {
                  e.stopPropagation();
                  fileRef.current?.click();
                }}
                title="Upload cover art"
              >
                <Upload size={11} />
                {game.cover.hasLocalImage ? 'Change cover' : 'Add cover'}
              </button>
            </>
          )}
        </div>

        <div className="game-card-body">
          <div>
            <h3 className="game-card-title">{game.title}</h3>
            <div className="game-card-meta">
              {game.yearPublished && <span className="font-mono">{game.yearPublished}</span>}
              {game.publisher && <span>· {game.publisher}</span>}
            </div>
          </div>

          <div className="game-card-specs">
            <span className="spec-item" title="Players">
              <Users size={13} />
              {formatPlayerCount(game.minPlayers, game.maxPlayers)}p
            </span>
            <span className="spec-item" title="Typical playing time">
              <Clock size={13} />
              {formatPlaytime(game.playtimeMinutes)}
            </span>
            {game.complexity !== null && (
              <span className="spec-item" title="Complexity (1–5)">
                <Layers size={13} />
                {game.complexity.toFixed(1)}
              </span>
            )}
            {wantCount > 0 && (
              <span
                className="spec-item"
                style={{ color: 'var(--accent-amber)', fontWeight: 700 }}
                title={`${wantCount} ${wantCount === 1 ? 'person wants' : 'people want'} to play`}
              >
                <Heart size={12} fill="currentColor" />
                {wantCount}
              </span>
            )}
            {playCount > 0 && (
              <span style={{ marginLeft: 'auto', color: 'var(--frame-border)', fontWeight: 700 }}>
                {playCount}×
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
