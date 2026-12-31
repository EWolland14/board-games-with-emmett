import type { CommunityRating, Game, PlaySession, Player } from '../types/models';

export interface GamePlaySummary {
  gameId: string;
  playCount: number;
  totalMinutes: number;
  avgDurationMinutes: number | null;
  lastPlayedDate: string | null;
  myAvgScore: number | null;
  myWinCount: number;
  myWinRate: number | null;
  costPerPlay: number | null;
  autoParagraph: string;
}

export interface PlayerWinStat {
  player: Player;
  gamesPlayed: number;
  wins: number;
  winRate: number;
  meetsThreshold: boolean;
}

export interface GameWinStat {
  game: Game;
  plays: number;
  emmettWins: number;
  winRate: number;
  meetsThreshold: boolean;
}

export interface TonightPick {
  game: Game;
  score: number;
  reasons: string[];
  daysSinceLastPlayed: number | null;
  groupAvgRating: number | null;
}

/** Completed (non-planned) plays only for historical analytics. */
export function getCompletedPlays(plays: PlaySession[]): PlaySession[] {
  return plays.filter((p) => !p.isPlanned);
}

/** Computes community rating averages and counts for each game. */
export function computeCommunityRatingStats(
  ratings: CommunityRating[]
): Record<string, { avg: number; count: number; distribution: number[] }> {
  const buckets: Record<string, { sum: number; count: number; distribution: number[] }> = {};
  for (const r of ratings) {
    if (!buckets[r.gameId]) {
      buckets[r.gameId] = { sum: 0, count: 0, distribution: Array(10).fill(0) };
    }
    buckets[r.gameId].sum += r.score;
    buckets[r.gameId].count += 1;
    const idx = Math.min(9, Math.max(0, Math.round(r.score) - 1));
    buckets[r.gameId].distribution[idx] += 1;
  }

  const out: Record<string, { avg: number; count: number; distribution: number[] }> = {};
  for (const [gameId, b] of Object.entries(buckets)) {
    out[gameId] = {
      avg: b.sum / b.count,
      count: b.count,
      distribution: b.distribution,
    };
  }
  return out;
}

/** Computes per-game play summary including auto-generated one-paragraph recap. */
export function computeGamePlaySummary(
  game: Game,
  plays: PlaySession[],
  selfPlayerId: string
): GamePlaySummary {
  const gamePlays = getCompletedPlays(plays)
    .filter((p) => p.gameId === game.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  const playCount = gamePlays.length;
  const durations = gamePlays
    .map((p) => p.durationMinutes ?? game.playtimeMinutes)
    .filter((d): d is number => Number.isFinite(d) && d > 0);
  const totalMinutes = durations.reduce((acc, n) => acc + n, 0);
  const avgDurationMinutes =
    durations.length > 0 ? Math.round(totalMinutes / durations.length) : null;

  const lastPlayedDate = gamePlays[0]?.date ?? null;

  const myScores: number[] = [];
  let myWinCount = 0;
  let myParticipations = 0;

  for (const p of gamePlays) {
    const me = p.players.find((pp) => pp.playerId === selfPlayerId);
    if (!me) continue;
    myParticipations += 1;
    if (me.score !== null && Number.isFinite(me.score)) {
      myScores.push(me.score);
    }
    if (p.isCooperativePlay) {
      if (p.coopWon) myWinCount += 1;
    } else if (me.isWinner) {
      myWinCount += 1;
    }
  }

  const myAvgScore =
    myScores.length > 0
      ? Number((myScores.reduce((a, b) => a + b, 0) / myScores.length).toFixed(1))
      : null;

  const myWinRate =
    myParticipations > 0 ? Math.round((myWinCount / myParticipations) * 100) : null;

  const costPerPlay =
    game.pricePaid !== null && game.pricePaid > 0 && playCount > 0
      ? game.pricePaid / playCount
      : null;

  // Build friendly auto-generated summary paragraph
  const parts: string[] = [];
  if (playCount === 0) {
    parts.push(
      `${game.title} hasn't hit the table yet${
        game.status === 'owned' ? ' — a prime candidate for your next game night.' : '.'
      }`
    );
  } else {
    const hrs = (totalMinutes / 60).toFixed(1);
    parts.push(
      `You've played ${game.title} ${playCount} ${playCount === 1 ? 'time' : 'times'} (${hrs} total hours, averaging ${avgDurationMinutes ?? game.playtimeMinutes} min per session), most recently on ${lastPlayedDate}.`
    );
  }
  if (myAvgScore !== null) {
    parts.push(`Your average score is ${myAvgScore}.`);
  }
  if (myWinRate !== null && myParticipations > 0) {
    parts.push(`You've won ${myWinRate}% of your logged sessions.`);
  }
  if (game.myRating !== null) {
    parts.push(`You rate it ${game.myRating.toFixed(1)}/10.`);
  }
  if (costPerPlay !== null) {
    parts.push(`At $${costPerPlay.toFixed(2)} per play, it's delivering real table value.`);
  }

  return {
    gameId: game.id,
    playCount,
    totalMinutes,
    avgDurationMinutes,
    lastPlayedDate,
    myAvgScore,
    myWinCount,
    myWinRate,
    costPerPlay,
    autoParagraph: parts.join(' '),
  };
}

/** Days since an ISO YYYY-MM-DD date string. */
export function daysSince(isoDate: string): number {
  const then = new Date(`${isoDate}T12:00:00`).getTime();
  const now = Date.now();
  return Math.max(0, Math.floor((now - then) / 86_400_000));
}

/** Overdue owned base games: not played in 6+ months (180+ days), or never played if owned 6+ months. */
export function getOverdueGames(
  games: Game[],
  plays: PlaySession[]
): { game: Game; lastPlayedDate: string | null; daysOverdue: number }[] {
  const completed = getCompletedPlays(plays);
  const latestByGame = new Map<string, string>();
  for (const p of completed) {
    const prev = latestByGame.get(p.gameId);
    if (!prev || p.date > prev) latestByGame.set(p.gameId, p.date);
  }

  const results: { game: Game; lastPlayedDate: string | null; daysOverdue: number }[] = [];
  for (const g of games) {
    if (g.status !== 'owned' || g.isExpansion) continue;
    const last = latestByGame.get(g.id) ?? null;
    if (last) {
      const d = daysSince(last);
      if (d >= 180) results.push({ game: g, lastPlayedDate: last, daysOverdue: d });
    } else if (g.purchaseDate) {
      const d = daysSince(g.purchaseDate);
      if (d >= 180) results.push({ game: g, lastPlayedDate: null, daysOverdue: d });
    }
  }
  return results.sort((a, b) => b.daysOverdue - a.daysOverdue);
}

/** Plays per month for the trailing 12 months (or a specific year). */
export function getPlaysPerMonth(
  plays: PlaySession[],
  year?: number
): { label: string; key: string; count: number; hours: number }[] {
  const completed = getCompletedPlays(plays);
  const targetYear = year ?? new Date().getFullYear();
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  return months.map((label, idx) => {
    const key = `${targetYear}-${String(idx + 1).padStart(2, '0')}`;
    const matching = completed.filter((p) => p.date.startsWith(key));
    const mins = matching.reduce((sum, p) => sum + (p.durationMinutes ?? 45), 0);
    return {
      label,
      key,
      count: matching.length,
      hours: Number((mins / 60).toFixed(1)),
    };
  });
}

/** Win rate per saved player with configurable minimum-games threshold. */
export function getPlayerWinRates(
  players: Player[],
  plays: PlaySession[],
  minGames: number
): PlayerWinStat[] {
  const completed = getCompletedPlays(plays);
  const stats = players.map((player) => {
    let gamesPlayed = 0;
    let wins = 0;
    for (const p of completed) {
      const part = p.players.find((x) => x.playerId === player.id);
      if (!part) continue;
      gamesPlayed += 1;
      if (p.isCooperativePlay ? p.coopWon : part.isWinner) {
        wins += 1;
      }
    }
    return {
      player,
      gamesPlayed,
      wins,
      winRate: gamesPlayed > 0 ? Math.round((wins / gamesPlayed) * 100) : 0,
      meetsThreshold: gamesPlayed >= minGames,
    };
  });

  return stats.sort((a, b) => {
    if (a.meetsThreshold !== b.meetsThreshold) return a.meetsThreshold ? -1 : 1;
    return b.winRate - a.winRate || b.gamesPlayed - a.gamesPlayed;
  });
}

/** Win rate per game (for selfPlayer) with min-games threshold. */
export function getGameWinRates(
  games: Game[],
  plays: PlaySession[],
  selfPlayerId: string,
  minGames: number
): GameWinStat[] {
  const completed = getCompletedPlays(plays);
  const map = new Map<string, { plays: number; wins: number }>();

  for (const p of completed) {
    const me = p.players.find((x) => x.playerId === selfPlayerId);
    if (!me) continue;
    const cur = map.get(p.gameId) ?? { plays: 0, wins: 0 };
    cur.plays += 1;
    if (p.isCooperativePlay ? p.coopWon : me.isWinner) cur.wins += 1;
    map.set(p.gameId, cur);
  }

  return games
    .filter((g) => map.has(g.id))
    .map((game) => {
      const data = map.get(game.id)!;
      return {
        game,
        plays: data.plays,
        emmettWins: data.wins,
        winRate: Math.round((data.wins / data.plays) * 100),
        meetsThreshold: data.plays >= minGames,
      };
    })
    .sort((a, b) => {
      if (a.meetsThreshold !== b.meetsThreshold) return a.meetsThreshold ? -1 : 1;
      return b.winRate - a.winRate || b.plays - a.plays;
    });
}

/**
 * "What should I play tonight?" recommender.
 * Matches owned base games fitting selected player count & available time,
 * weighted toward games not played recently + high ratings from the people playing tonight!
 */
export function recommendTonightGames(
  games: Game[],
  plays: PlaySession[],
  options: {
    selectedPlayerIds: string[];
    playerCountOverride: number;
    maxMinutes: number;
    coopPreference: 'any' | 'coop' | 'competitive';
  }
): TonightPick[] {
  const completed = getCompletedPlays(plays);
  const latestByGame = new Map<string, string>();
  for (const p of completed) {
    const prev = latestByGame.get(p.gameId);
    if (!prev || p.date > prev) latestByGame.set(p.gameId, p.date);
  }

  const count = Math.max(1, options.playerCountOverride);
  const candidates = games.filter((g) => {
    if (g.status !== 'owned' || g.isExpansion) return false;
    if (count < g.minPlayers || count > g.maxPlayers) return false;
    if (g.playtimeMinutes > options.maxMinutes) return false;
    if (options.coopPreference === 'coop' && !g.isCooperative) return false;
    if (options.coopPreference === 'competitive' && g.isCooperative) return false;
    return true;
  });

  return candidates
    .map((game) => {
      let score = 50;
      const reasons: string[] = [];

      // 1. Recency boost (heavily favors games not played recently or never played)
      const last = latestByGame.get(game.id) ?? null;
      const days = last ? daysSince(last) : null;
      if (days === null) {
        score += 28;
        reasons.push('Unplayed on your shelf');
      } else if (days >= 180) {
        score += 25;
        reasons.push(`Overdue (${Math.floor(days / 30)} mo ago)`);
      } else if (days >= 60) {
        score += 15;
        reasons.push(`Not played in ${Math.floor(days / 30)} mo`);
      } else if (days < 14) {
        score -= 10;
      }

      // 2. "Best at N players" boost
      if (game.bestPlayerCounts.includes(count)) {
        score += 18;
        reasons.push(`Best at ${count} players`);
      }

      // 3. Group rating boost (combines Emmett's rating + selected players' ratings)
      const ratings: number[] = [];
      if (game.myRating !== null) ratings.push(game.myRating);
      for (const pid of options.selectedPlayerIds) {
        const pr = game.playerRatings[pid];
        if (pr !== undefined) ratings.push(pr);
      }
      const groupAvgRating =
        ratings.length > 0
          ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
          : null;

      if (groupAvgRating !== null) {
        score += (groupAvgRating - 5) * 4;
        if (groupAvgRating >= 8.5) {
          reasons.push(`Loved by this group (${groupAvgRating}/10)`);
        }
      }

      // 4. Time fit bonus
      if (game.playtimeMinutes <= options.maxMinutes * 0.85) {
        reasons.push(`Fits comfortably in ${options.maxMinutes}m`);
      }

      return {
        game,
        score: Math.round(score),
        reasons,
        daysSinceLastPlayed: days,
        groupAvgRating,
      };
    })
    .sort((a, b) => b.score - a.score);
}
