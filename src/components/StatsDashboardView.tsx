import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Dices,
  DollarSign,
  Download,
  Printer,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { Game, PlaySession, Player } from '../types/models';
import {
  computeGamePlaySummary,
  getCompletedPlays,
  getGameWinRates,
  getOverdueGames,
  getPlayerWinRates,
  getPlaysPerMonth,
  recommendTonightGames,
} from '../utils/stats';

interface StatsDashboardViewProps {
  games: Game[];
  players: Player[];
  plays: PlaySession[];
  minGamesForWinRate: number;
  onSelectGame: (gameId: string) => void;
  onUpdateMinGames: (n: number) => void;
}

export function StatsDashboardView({
  games,
  players,
  plays,
  minGamesForWinRate,
  onSelectGame,
  onUpdateMinGames,
}: StatsDashboardViewProps) {
  const selfPlayer = players.find((p) => p.isSelf) ?? players[0];
  const selfPlayerId = selfPlayer?.id ?? 'player-emmett';

  const completedPlays = useMemo(() => getCompletedPlays(plays), [plays]);
  const ownedGames = useMemo(() => games.filter((g) => g.status === 'owned'), [games]);
  const ownedBaseGames = useMemo(
    () => ownedGames.filter((g) => !g.isExpansion),
    [ownedGames]
  );
  const wishlistGames = useMemo(
    () => games.filter((g) => g.status === 'wishlist'),
    [games]
  );

  // Recap selector state
  const currentYear = new Date().getFullYear();
  const [recapYear, setRecapYear] = useState(currentYear);
  const [recapMonth, setRecapMonth] = useState<string>('all'); // 'all' or '01'..'12'
  const [showRecapModal, setShowRecapModal] = useState(false);

  // "What should I play tonight?" state
  const [tonightPlayerIds, setTonightPlayerIds] = useState<string[]>(() =>
    players.slice(0, 3).map((p) => p.id)
  );
  const [tonightMaxTime, setTonightMaxTime] = useState(90);
  const [tonightCoop, setTonightCoop] = useState<'any' | 'coop' | 'competitive'>('any');

  // Core KPIs
  const totalMinutes = useMemo(
    () => completedPlays.reduce((acc, p) => acc + (p.durationMinutes ?? 45), 0),
    [completedPlays]
  );
  const uniquePlayedIds = useMemo(
    () => new Set(completedPlays.map((p) => p.gameId)),
    [completedPlays]
  );
  const totalCollectionValue = useMemo(
    () => ownedGames.reduce((sum, g) => sum + (g.pricePaid ?? 0), 0),
    [ownedGames]
  );

  // Per-game summaries
  const gameSummaries = useMemo(
    () =>
      ownedBaseGames.map((game) => ({
        game,
        summary: computeGamePlaySummary(game, completedPlays, selfPlayerId),
      })),
    [ownedBaseGames, completedPlays, selfPlayerId]
  );

  const mostPlayed = useMemo(
    () =>
      [...gameSummaries]
        .filter((x) => x.summary.playCount > 0)
        .sort((a, b) => b.summary.playCount - a.summary.playCount)
        .slice(0, 5),
    [gameSummaries]
  );

  const leastPlayed = useMemo(
    () =>
      [...gameSummaries]
        .filter((x) => x.summary.playCount > 0)
        .sort((a, b) => a.summary.playCount - b.summary.playCount)
        .slice(0, 5),
    [gameSummaries]
  );

  const unplayedGames = useMemo(
    () => gameSummaries.filter((x) => x.summary.playCount === 0).map((x) => x.game),
    [gameSummaries]
  );

  const overdueGames = useMemo(
    () => getOverdueGames(games, completedPlays),
    [games, completedPlays]
  );

  const monthlyData = useMemo(
    () => getPlaysPerMonth(completedPlays, recapYear),
    [completedPlays, recapYear]
  );
  const maxMonthPlays = Math.max(1, ...monthlyData.map((m) => m.count));

  const playerWinRates = useMemo(
    () => getPlayerWinRates(players, completedPlays, minGamesForWinRate),
    [players, completedPlays, minGamesForWinRate]
  );

  const gameWinRates = useMemo(
    () => getGameWinRates(games, completedPlays, selfPlayerId, minGamesForWinRate),
    [games, completedPlays, selfPlayerId, minGamesForWinRate]
  );

  const costPerPlayRank = useMemo(
    () =>
      gameSummaries
        .filter((x) => x.summary.costPerPlay !== null)
        .sort((a, b) => a.summary.costPerPlay! - b.summary.costPerPlay!),
    [gameSummaries]
  );

  // Playtime by Player Count
  const playtimeByPlayerCount = useMemo(() => {
    const map = new Map<number, { mins: number; plays: number }>();
    for (const p of completedPlays) {
      const n = p.players.length;
      if (n < 1) continue;
      const cur = map.get(n) ?? { mins: 0, plays: 0 };
      cur.mins += p.durationMinutes ?? 45;
      cur.plays += 1;
      map.set(n, cur);
    }
    return Array.from(map.entries())
      .map(([count, data]) => ({
        count,
        hours: Number((data.mins / 60).toFixed(1)),
        plays: data.plays,
      }))
      .sort((a, b) => a.count - b.count);
  }, [completedPlays]);

  // Playtime by Category/Mechanic
  const playtimeByMechanic = useMemo(() => {
    const gameMap = new Map(games.map((g) => [g.id, g]));
    const map = new Map<string, number>();
    for (const p of completedPlays) {
      const g = gameMap.get(p.gameId);
      if (!g) continue;
      const mins = p.durationMinutes ?? g.playtimeMinutes;
      for (const m of g.mechanics.slice(0, 3)) {
        map.set(m, (map.get(m) ?? 0) + mins);
      }
    }
    return Array.from(map.entries())
      .map(([mechanic, mins]) => ({
        mechanic,
        hours: Number((mins / 60).toFixed(1)),
      }))
      .sort((a, b) => b.hours - a.hours)
      .slice(0, 8);
  }, [completedPlays, games]);

  // Scatter plot data: Rating (1..10) vs Play Count
  const scatterPoints = useMemo(
    () =>
      gameSummaries
        .filter((x) => x.game.myRating !== null)
        .map((x) => ({
          game: x.game,
          rating: x.game.myRating!,
          plays: x.summary.playCount,
        })),
    [gameSummaries]
  );
  const maxScatterPlays = Math.max(4, ...scatterPoints.map((s) => s.plays));

  // "What should I play tonight?" picks
  const tonightPicks = useMemo(
    () =>
      recommendTonightGames(games, completedPlays, {
        selectedPlayerIds: tonightPlayerIds,
        playerCountOverride: Math.max(1, tonightPlayerIds.length),
        maxMinutes: tonightMaxTime,
        coopPreference: tonightCoop,
      }),
    [games, completedPlays, tonightPlayerIds, tonightMaxTime, tonightCoop]
  );

  // Recap filtering (year or specific month)
  const recapPlays = useMemo(() => {
    const prefix = recapMonth === 'all' ? `${recapYear}-` : `${recapYear}-${recapMonth}`;
    return completedPlays.filter((p) => p.date.startsWith(prefix));
  }, [completedPlays, recapYear, recapMonth]);

  const recapSummary = useMemo(() => {
    const mins = recapPlays.reduce((s, p) => s + (p.durationMinutes ?? 45), 0);
    const counts = new Map<string, number>();
    for (const p of recapPlays) counts.set(p.gameId, (counts.get(p.gameId) ?? 0) + 1);
    const topEntry = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
    const topGame = topEntry ? games.find((g) => g.id === topEntry[0]) : null;
    return {
      totalPlays: recapPlays.length,
      hours: (mins / 60).toFixed(1),
      uniqueGames: counts.size,
      topGameTitle: topGame ? `${topGame.title} (${topEntry[1]} plays)` : '—',
    };
  }, [recapPlays, games]);

  const exportRecapPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm parchment & forest card
    ctx.fillStyle = '#F6F1E7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#2C5E46';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    ctx.fillStyle = '#271E16';
    ctx.font = 'bold 38px Georgia, serif';
    const title =
      recapMonth === 'all'
        ? `Emmett’s Board Game Shelf — ${recapYear} Year in Review`
        : `Emmett’s Shelf Recap — ${recapYear}-${recapMonth}`;
    ctx.fillText(title, 56, 94);

    ctx.fillStyle = '#5C4E41';
    ctx.font = '20px sans-serif';
    ctx.fillText(
      `Owned Collection: ${ownedGames.length} games ($${totalCollectionValue.toFixed(0)}) · Wishlist: ${wishlistGames.length}`,
      56,
      134
    );

    const kpis = [
      ['Total Plays', String(recapSummary.totalPlays)],
      ['Hours Played', `${recapSummary.hours}h`],
      ['Unique Games', String(recapSummary.uniqueGames)],
    ];
    kpis.forEach(([label, value], i) => {
      const x = 56 + i * 305;
      ctx.fillStyle = '#FFFDF9';
      ctx.fillRect(x, 172, 280, 128);
      ctx.strokeStyle = '#DFD4C2';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 172, 280, 128);

      ctx.fillStyle = '#847465';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(label.toUpperCase(), x + 22, 212);
      ctx.fillStyle = '#2C5E46';
      ctx.font = 'bold 46px monospace';
      ctx.fillText(value, x + 22, 272);
    });

    ctx.fillStyle = '#271E16';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(`Most Played: ${recapSummary.topGameTitle}`, 56, 360);

    ctx.fillStyle = '#5C4E41';
    ctx.font = '18px sans-serif';
    const topPlayersText = playerWinRates
      .slice(0, 4)
      .map((s) => `${s.player.name}: ${s.winRate}% (${s.wins}/${s.gamesPlayed})`)
      .join('  ·  ');
    ctx.fillText(`Table Win Rates: ${topPlayersText}`, 56, 412);

    ctx.fillStyle = '#847465';
    ctx.font = '15px sans-serif';
    ctx.fillText('Generated locally by Emmett’s Board Game Shelf', 56, 512);

    const link = document.createElement('a');
    link.download = `emmetts-shelf-recap-${recapYear}${recapMonth === 'all' ? '' : '-' + recapMonth}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Stats Dashboard</h1>
          <p className="page-subtitle">
            Patterns across your shelf, play hours, table win rates, and cost-per-play value.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowRecapModal(true)}
        >
          <Download size={15} />
          Monthly / Yearly Recap (PNG & PDF)
        </button>
      </header>

      {/* TOP KPI CARDS */}
      <section className="kpi-grid">
        <div className="panel kpi-card">
          <span className="stat-tile-label">Total Logged Plays</span>
          <div className="kpi-number">{completedPlays.length}</div>
          <span className="stat-tile-sub">{uniquePlayedIds.size} unique games played</span>
        </div>
        <div className="panel kpi-card">
          <span className="stat-tile-label">Total Hours Played</span>
          <div className="kpi-number">{(totalMinutes / 60).toFixed(1)}h</div>
          <span className="stat-tile-sub">
            Avg{' '}
            {completedPlays.length > 0
              ? Math.round(totalMinutes / completedPlays.length)
              : 0}
            m per session
          </span>
        </div>
        <div className="panel kpi-card">
          <span className="stat-tile-label">Collection Value</span>
          <div className="kpi-number">${totalCollectionValue.toFixed(0)}</div>
          <span className="stat-tile-sub">
            {ownedGames.length} owned · {wishlistGames.length} wishlist
          </span>
        </div>
        <div className="panel kpi-card">
          <span className="stat-tile-label">Unplayed / Overdue</span>
          <div className="kpi-number">
            {unplayedGames.length} / {overdueGames.length}
          </div>
          <span className="stat-tile-sub">Never played · 6+ mo overdue</span>
        </div>
      </section>

      {/* WHAT SHOULD I PLAY TONIGHT? PICKER */}
      <section className="panel" style={{ marginBottom: 22 }}>
        <h2 className="panel-title">
          <Sparkles size={18} color="var(--accent-amber)" />
          What Should I Play Tonight?
        </h2>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            alignItems: 'flex-end',
            marginBottom: 16,
          }}
        >
          <div className="field" style={{ flex: 1, minWidth: 220 }}>
            <span className="field-label">Who is playing? ({tonightPlayerIds.length} players)</span>
            <div className="pill-selector">
              {players.map((p) => {
                const active = tonightPlayerIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pill-option${active ? ' selected' : ''}`}
                    onClick={() =>
                      setTonightPlayerIds((prev) =>
                        active ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                      )
                    }
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field" style={{ width: 170 }}>
            <label className="field-label">Available Time ({tonightMaxTime}m)</label>
            <input
              type="range"
              min={15}
              max={180}
              step={15}
              value={tonightMaxTime}
              onChange={(e) => setTonightMaxTime(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <span className="field-label">Mode</span>
            <div className="segmented">
              {(['any', 'coop', 'competitive'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`segmented-btn${tonightCoop === m ? ' active' : ''}`}
                  onClick={() => setTonightCoop(m)}
                >
                  {m === 'any' ? 'Any' : m === 'coop' ? 'Co-op' : 'Competitive'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {tonightPicks.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13.5 }}>
            No owned base games match that exact player count and time limit—try increasing
            available time!
          </p>
        ) : (
          <div className="tonight-grid">
            {tonightPicks.slice(0, 3).map((pick, idx) => (
              <div
                key={pick.game.id}
                className="tonight-card"
                role="button"
                tabIndex={0}
                onClick={() => onSelectGame(pick.game.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="tag-pill accent">#{idx + 1} Pick</span>
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {pick.game.playtimeMinutes}m · {pick.game.minPlayers}–{pick.game.maxPlayers}p
                  </span>
                </div>
                <h3 className="font-display" style={{ margin: '8px 0 6px', fontSize: 19 }}>
                  {pick.game.title}
                </h3>
                <div className="tag-row">
                  {pick.reasons.slice(0, 3).map((r) => (
                    <span key={r} className="tag-pill amber">
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CHARTS ROW 1: PLAYS PER MONTH + RATING VS PLAY COUNT SCATTER */}
      <div className="detail-grid" style={{ marginBottom: 22 }}>
        <section className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 className="panel-title" style={{ margin: 0 }}>
              <TrendingUp size={17} color="var(--accent-primary)" />
              Plays Per Month ({recapYear})
            </h2>
            <select
              className="select"
              style={{ width: 'auto', padding: '5px 10px', fontSize: 12.5 }}
              value={recapYear}
              onChange={(e) => setRecapYear(Number(e.target.value))}
            >
              {[currentYear, currentYear - 1, currentYear - 2].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
          <svg viewBox="0 0 560 210" className="chart-svg" role="img" aria-label="Plays per month bar chart">
            {monthlyData.map((m, i) => {
              const barW = 30;
              const gap = 14;
              const x = 18 + i * (barW + gap);
              const h = Math.round((m.count / maxMonthPlays) * 140);
              const y = 165 - h;
              return (
                <g key={m.key}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(4, h)}
                    rx={6}
                    fill={m.count > 0 ? 'var(--accent-primary)' : 'var(--border-subtle)'}
                  />
                  {m.count > 0 && (
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="var(--text-primary)"
                    >
                      {m.count}
                    </text>
                  )}
                  <text
                    x={x + barW / 2}
                    y={188}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--text-muted)"
                  >
                    {m.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="panel">
          <h2 className="panel-title">
            <Dices size={17} color="var(--accent-amber)" />
            Rating vs. Play Count (Find Neglected Favorites)
          </h2>
          {(() => {
            const minRatingAxis = Math.max(
              1,
              Math.floor(Math.min(7, ...scatterPoints.map((p) => p.rating)) - 1)
            );
            const ratingSpan = Math.max(1, 10 - minRatingAxis);
            const bucketSeen = new Map<string, number>();

            return (
              <svg
                viewBox="0 0 460 230"
                className="chart-svg"
                role="img"
                aria-label="Rating versus play count scatter plot"
              >
                {/* Highlight "High rating, low plays" hidden gem zone */}
                <rect
                  x={50}
                  y={16}
                  width={132}
                  height={98}
                  rx={8}
                  fill="var(--accent-amber-soft)"
                />
                <text
                  x={58}
                  y={106}
                  fontSize="10"
                  fontWeight="600"
                  fill="var(--accent-amber)"
                >
                  Neglected Favorites
                </text>

                {/* Axes */}
                <line x1={50} y1={188} x2={440} y2={188} stroke="var(--border-strong)" />
                <line x1={50} y1={16} x2={50} y2={188} stroke="var(--border-strong)" />

                {/* Y-axis ticks */}
                {[minRatingAxis, Math.round((minRatingAxis + 10) / 2), 10].map((tick) => {
                  const y = 178 - ((tick - minRatingAxis) / ratingSpan) * 150;
                  return (
                    <text
                      key={tick}
                      x={43}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {tick}
                    </text>
                  );
                })}

                {/* X-axis ticks */}
                {[0, Math.ceil(maxScatterPlays / 2), maxScatterPlays].map((tick) => {
                  const x = 68 + (tick / maxScatterPlays) * 340;
                  return (
                    <text
                      key={tick}
                      x={x}
                      y={202}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {tick}
                    </text>
                  );
                })}

                <text x={245} y={220} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
                  Play Count →
                </text>
                <text
                  x={14}
                  y={102}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--text-muted)"
                  transform="rotate(-90 14 102)"
                >
                  My Rating
                </text>

                {scatterPoints.map((pt) => {
                  const key = `${pt.plays}_${pt.rating.toFixed(1)}`;
                  const slot = bucketSeen.get(key) ?? 0;
                  bucketSeen.set(key, slot + 1);

                  const jitterX = slot === 0 ? 0 : slot % 2 === 1 ? -10 : 10;
                  const labelDy = slot === 0 ? -11 : slot % 2 === 1 ? 18 : -22;

                  const cx = 68 + (pt.plays / maxScatterPlays) * 340 + jitterX;
                  const cy = 178 - ((pt.rating - minRatingAxis) / ratingSpan) * 150;
                  const shortName =
                    pt.game.title.length > 13
                      ? `${pt.game.title.slice(0, 12)}…`
                      : pt.game.title;

                  return (
                    <g
                      key={pt.game.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => onSelectGame(pt.game.id)}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={6.5}
                        fill={
                          pt.plays <= 1 && pt.rating >= 8.5
                            ? 'var(--accent-amber)'
                            : 'var(--accent-primary)'
                        }
                        stroke="var(--bg-surface)"
                        strokeWidth={1.5}
                      />
                      <title>{`${pt.game.title}: Rated ${pt.rating}/10, ${pt.plays} plays`}</title>
                      <text
                        x={cx}
                        y={cy + labelDy}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="500"
                        fill="var(--text-secondary)"
                      >
                        {shortName}
                      </text>
                    </g>
                  );
                })}
              </svg>
            );
          })()}
        </section>
      </div>

      {/* WIN RATES WITH MIN-GAMES THRESHOLD + COST PER PLAY */}
      <div className="detail-grid" style={{ marginBottom: 22 }}>
        <section className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title" style={{ margin: 0 }}>
              <Trophy size={17} color="var(--accent-amber)" />
              Win Rates (Player & Game)
            </h2>
            <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
              Min plays threshold:
              <input
                type="number"
                min={1}
                max={20}
                className="input"
                style={{ width: 58, padding: '4px 7px', fontSize: 12.5 }}
                value={minGamesForWinRate}
                onChange={(e) => onUpdateMinGames(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>
          </div>

          <h4 style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            By Player
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {playerWinRates.map((s) => (
              <div key={s.player.id} className="bar-stat-row" style={{ opacity: s.meetsThreshold ? 1 : 0.55 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>
                    <strong>{s.player.name}</strong>
                    {!s.meetsThreshold && (
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {' '}
                        (below {minGamesForWinRate}-play min)
                      </span>
                    )}
                  </span>
                  <span className="font-mono">
                    {s.winRate}% ({s.wins}/{s.gamesPlayed})
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${s.winRate}%`, background: s.player.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          <h4 style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            {selfPlayer?.name ?? 'Your'} Win Rate by Game
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {gameWinRates.map((g) => (
              <div
                key={g.game.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  opacity: g.meetsThreshold ? 1 : 0.55,
                }}
              >
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onSelectGame(g.game.id)}
                >
                  {g.game.title}
                </button>
                <span className="font-mono">
                  {g.winRate}% ({g.emmettWins}/{g.plays})
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* COST PER PLAY & AVERAGE TIME/SCORE */}
        <section className="panel">
          <h2 className="panel-title">
            <DollarSign size={17} color="var(--accent-primary)" />
            Cost Per Play & Time Value Ranking
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {costPerPlayRank.map(({ game, summary }, idx) => (
              <div key={game.id} className="resource-row">
                <div>
                  <button
                    type="button"
                    className="link-btn"
                    style={{ fontWeight: 600 }}
                    onClick={() => onSelectGame(game.id)}
                  >
                    #{idx + 1} {game.title}
                  </button>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Paid ${game.pricePaid?.toFixed(2)} · {summary.playCount} plays ·{' '}
                    {(summary.totalMinutes / 60).toFixed(1)}h total (avg{' '}
                    {summary.avgDurationMinutes}m)
                    {summary.myAvgScore !== null ? ` · avg score ${summary.myAvgScore}` : ''}
                  </div>
                </div>
                <span className="tag-pill accent font-mono">
                  ${summary.costPerPlay!.toFixed(2)} / play
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* PLAYTIME BY PLAYER COUNT & CATEGORY + MOST/LEAST/OVERDUE */}
      <div className="detail-grid">
        <section className="panel">
          <h2 className="panel-title">
            <Clock size={17} color="var(--accent-primary)" />
            Playtime Breakdown
          </h2>
          <h4 style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Hours by Player Count
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 16 }}>
            {playtimeByPlayerCount.map((row) => {
              const maxH = Math.max(1, ...playtimeByPlayerCount.map((r) => r.hours));
              return (
                <div key={row.count} className="bar-stat-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{row.count} Players</span>
                    <span className="font-mono">
                      {row.hours}h ({row.plays} plays)
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${(row.hours / maxH) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <h4 style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Hours by Mechanic / Category
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {playtimeByMechanic.map((row) => {
              const maxH = Math.max(1, ...playtimeByMechanic.map((r) => r.hours));
              return (
                <div key={row.mechanic} className="bar-stat-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{row.mechanic}</span>
                    <span className="font-mono">{row.hours}h</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${(row.hours / maxH) * 100}%`,
                        background: 'var(--accent-amber)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <h2 className="panel-title">
            <AlertCircle size={17} color="var(--accent-danger)" />
            Shelf Highlights & Overdue (6+ Months)
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <strong style={{ fontSize: 13 }}>Most Played</strong>
              <div className="tag-row" style={{ marginTop: 5 }}>
                {mostPlayed.map(({ game, summary }) => (
                  <button
                    key={game.id}
                    type="button"
                    className="pill-option"
                    onClick={() => onSelectGame(game.id)}
                  >
                    {game.title} ({summary.playCount})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <strong style={{ fontSize: 13 }}>Least Played (1+ plays)</strong>
              <div className="tag-row" style={{ marginTop: 5 }}>
                {leastPlayed.map(({ game, summary }) => (
                  <button
                    key={game.id}
                    type="button"
                    className="pill-option"
                    onClick={() => onSelectGame(game.id)}
                  >
                    {game.title} ({summary.playCount})
                  </button>
                ))}
              </div>
            </div>

            <div>
              <strong style={{ fontSize: 13 }}>Never Played ({unplayedGames.length})</strong>
              <div className="tag-row" style={{ marginTop: 5 }}>
                {unplayedGames.length === 0 ? (
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Every owned game has been played!
                  </span>
                ) : (
                  unplayedGames.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className="pill-option"
                      onClick={() => onSelectGame(g.id)}
                    >
                      {g.title}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div>
              <strong style={{ fontSize: 13, color: 'var(--accent-danger)' }}>
                Overdue — Not Played in 6+ Months ({overdueGames.length})
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                {overdueGames.length === 0 ? (
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    Nothing overdue right now!
                  </span>
                ) : (
                  overdueGames.map(({ game, lastPlayedDate, daysOverdue }) => (
                    <div key={game.id} className="resource-row">
                      <button
                        type="button"
                        className="link-btn"
                        style={{ fontWeight: 600 }}
                        onClick={() => onSelectGame(game.id)}
                      >
                        {game.title}
                      </button>
                      <span className="tag-pill danger font-mono">
                        {lastPlayedDate
                          ? `${Math.floor(daysOverdue / 30)} mo ago`
                          : 'Never played'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* MONTHLY / YEARLY RECAP MODAL (EXPORT AS PNG OR PDF) */}
      {showRecapModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRecapModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Monthly & Yearly Recap</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowRecapModal(false)}
              >
                Close
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                <select
                  className="select"
                  style={{ width: 120 }}
                  value={recapYear}
                  onChange={(e) => setRecapYear(Number(e.target.value))}
                >
                  {[currentYear, currentYear - 1, currentYear - 2].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  style={{ width: 170 }}
                  value={recapMonth}
                  onChange={(e) => setRecapMonth(e.target.value)}
                >
                  <option value="all">Full Year</option>
                  {[
                    ['01', 'January'],
                    ['02', 'February'],
                    ['03', 'March'],
                    ['04', 'April'],
                    ['05', 'May'],
                    ['06', 'June'],
                    ['07', 'July'],
                    ['08', 'August'],
                    ['09', 'September'],
                    ['10', 'October'],
                    ['11', 'November'],
                    ['12', 'December'],
                  ].map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="recap-poster">
                <div className="font-display" style={{ fontSize: 24, fontWeight: 700 }}>
                  Emmett’s Shelf ·{' '}
                  {recapMonth === 'all' ? `${recapYear} Year in Review` : `${recapYear}-${recapMonth}`}
                </div>
                <div className="detail-stats-strip" style={{ marginTop: 14 }}>
                  <div className="stat-tile">
                    <div className="stat-tile-label">Plays</div>
                    <div className="stat-tile-value">{recapSummary.totalPlays}</div>
                  </div>
                  <div className="stat-tile">
                    <div className="stat-tile-label">Hours</div>
                    <div className="stat-tile-value">{recapSummary.hours}h</div>
                  </div>
                  <div className="stat-tile">
                    <div className="stat-tile-label">Unique Games</div>
                    <div className="stat-tile-value">{recapSummary.uniqueGames}</div>
                  </div>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 14 }}>
                  <strong>Top Table Hit:</strong> {recapSummary.topGameTitle}
                </p>
              </div>
            </div>
            <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                <Printer size={15} />
                Export PDF (Print)
              </button>
              <button type="button" className="btn btn-primary" onClick={exportRecapPng}>
                <Download size={15} />
                Export PNG Image
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
