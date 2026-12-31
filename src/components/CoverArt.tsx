import { useEffect, useState } from 'react';
import type { Game } from '../types/models';
import { getCoverRecord } from '../storage/imageStore';

interface CoverArtProps {
  game: Game;
  /** 'thumb' uses the lightweight resized grid cache; 'full' loads full resolution on Detail page. */
  variant?: 'thumb' | 'full';
  /** Preloaded thumbnail map from App state for instant rendering without per-card IDB hits. */
  thumbSrc?: string;
  compact?: boolean;
}

const FALLBACK_PALETTE = [
  '#2D5A43',
  '#8C4A2F',
  '#3A5A78',
  '#6E4C7A',
  '#A86C28',
  '#4A3B32',
  '#2B6777',
  '#8F3A4A',
];

function pickColorForTitle(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
}

export function CoverArt({
  game,
  variant = 'thumb',
  thumbSrc,
  compact = false,
}: CoverArtProps) {
  const [fullSrc, setFullSrc] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    if (variant !== 'full' || !game.cover.hasLocalImage) {
      setFullSrc(null);
      return;
    }

    let cancelled = false;
    getCoverRecord(game.id).then((rec) => {
      if (!cancelled && rec?.fullDataUrl) {
        setFullSrc(rec.fullDataUrl);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [game.id, game.cover.hasLocalImage, game.cover.fetchedAt, variant]);

  const resolvedSrc =
    variant === 'full'
      ? fullSrc || thumbSrc || game.cover.sourceUrl
      : thumbSrc || game.cover.sourceUrl;

  if (resolvedSrc && !imgFailed) {
    return (
      <img
        src={resolvedSrc}
        alt={`${game.title} cover`}
        className="cover-img"
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    );
  }

  const bg = game.cover.accentColor || pickColorForTitle(game.title);

  return (
    <div
      className={`cover-placeholder${compact ? ' compact' : ''}`}
      style={{ backgroundColor: bg }}
      aria-label={`${game.title} placeholder cover`}
    >
      <div className="cover-placeholder-content">
        <div className="cover-placeholder-sub">
          {compact ? '' : game.publisher || 'Board Game'}
        </div>
        <div className="cover-placeholder-title">{game.title}</div>
        {!compact && (
          <div className="cover-placeholder-sub">
            {[game.designers[0], game.yearPublished].filter(Boolean).join(' · ')}
          </div>
        )}
      </div>
    </div>
  );
}
