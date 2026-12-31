import type { Game } from '../types/models';

export type ValidationErrors = Partial<Record<string, string>>;

/**
 * Validates a Game draft before saving.
 * Enforces logical bounds (player counts, rating ranges, complexity, non-future purchase dates).
 */
export function validateGame(game: Game): ValidationErrors {
  const errors: ValidationErrors = {};
  const currentYear = new Date().getFullYear();

  if (!game.title.trim()) {
    errors.title = 'Game title is required.';
  }

  if (!Number.isInteger(game.minPlayers) || game.minPlayers < 1) {
    errors.minPlayers = 'Minimum players must be at least 1.';
  }

  if (!Number.isInteger(game.maxPlayers) || game.maxPlayers < 1) {
    errors.maxPlayers = 'Maximum players must be at least 1.';
  } else if (game.maxPlayers < game.minPlayers) {
    errors.maxPlayers = `Maximum players (${game.maxPlayers}) cannot be less than minimum (${game.minPlayers}).`;
  }

  if (game.bestPlayerCounts.length > 0) {
    const outOfRange = game.bestPlayerCounts.filter(
      (n) => n < game.minPlayers || n > game.maxPlayers
    );
    if (outOfRange.length > 0) {
      errors.bestPlayerCounts = `"Best at" count (${outOfRange.join(', ')}) must be between ${game.minPlayers} and ${game.maxPlayers}.`;
    }
  }

  if (!Number.isFinite(game.playtimeMinutes) || game.playtimeMinutes < 1) {
    errors.playtimeMinutes = 'Playing time must be at least 1 minute.';
  } else if (game.playtimeMinutes > 1440) {
    errors.playtimeMinutes = 'Playing time seems too high (max 1,440 min).';
  }

  if (game.yearPublished !== null) {
    if (
      !Number.isInteger(game.yearPublished) ||
      game.yearPublished < 1800 ||
      game.yearPublished > currentYear + 3
    ) {
      errors.yearPublished = `Year must be between 1800 and ${currentYear + 3}.`;
    }
  }

  if (game.boxMinAge !== null && (game.boxMinAge < 1 || game.boxMinAge > 99)) {
    errors.boxMinAge = 'Box minimum age must be between 1 and 99.';
  }

  if (
    game.recommendedAge !== null &&
    (game.recommendedAge < 1 || game.recommendedAge > 99)
  ) {
    errors.recommendedAge = 'Recommended age must be between 1 and 99.';
  }

  if (game.complexity !== null && (game.complexity < 1 || game.complexity > 5)) {
    errors.complexity = 'Complexity/weight must be between 1.0 and 5.0.';
  }

  if (game.myRating !== null && (game.myRating < 1 || game.myRating > 10)) {
    errors.myRating = 'Your rating must be between 1 and 10.';
  }

  for (const [playerId, rating] of Object.entries(game.playerRatings)) {
    if (rating < 1 || rating > 10) {
      errors[`playerRating_${playerId}`] = 'Player ratings must be between 1 and 10.';
    }
  }

  if (game.bggRating !== null && (game.bggRating < 0 || game.bggRating > 10)) {
    errors.bggRating = 'BGG rating must be between 0 and 10.';
  }

  if (game.bggRank !== null && (!Number.isInteger(game.bggRank) || game.bggRank < 1)) {
    errors.bggRank = 'BGG rank must be a positive whole number.';
  }

  if (game.bggId !== null && (!Number.isInteger(game.bggId) || game.bggId < 1)) {
    errors.bggId = 'BGG ID must be a positive whole number.';
  }

  if (game.pricePaid !== null && game.pricePaid < 0) {
    errors.pricePaid = 'Price paid cannot be negative.';
  }

  // Purchase date shouldn't be in the future for owned games
  if (game.purchaseDate && game.status !== 'wishlist') {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (game.purchaseDate > todayIso) {
      errors.purchaseDate = 'Purchase date cannot be in the future for an owned game.';
    }
  }

  if (game.isExpansion && game.baseGameId === game.id) {
    errors.baseGameId = 'An expansion cannot link to itself as its base game.';
  }

  if (game.publisherUrl.trim() && !/^https?:\/\//i.test(game.publisherUrl.trim())) {
    errors.publisherUrl = 'Publisher URL must start with http:// or https://.';
  }

  if (
    game.cover.source === 'url' &&
    game.cover.sourceUrl &&
    !/^https?:\/\//i.test(game.cover.sourceUrl.trim())
  ) {
    errors.coverUrl = 'Cover image URL must start with http:// or https://.';
  }

  return errors;
}

/** Formats player count cleanly, e.g. "2–4" or "2". */
export function formatPlayerCount(min: number, max: number): string {
  return min === max ? `${min}` : `${min}–${max}`;
}

/** Formats playtime minutes cleanly, e.g. "45m" or "2h" or "1h 30m". */
export function formatPlaytime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

/** Human-readable complexity label for 1–5 weight. */
export function getComplexityLabel(weight: number | null): string {
  if (weight === null) return 'Unrated';
  if (weight < 1.8) return 'Light';
  if (weight < 2.6) return 'Light-Med';
  if (weight < 3.4) return 'Medium';
  if (weight < 4.1) return 'Med-Heavy';
  return 'Heavy';
}
