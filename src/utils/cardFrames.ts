import type { Game } from '../types/models';

export interface GameFrameTheme {
  id: string;
  label: string;
  /** Primary themed metallic/pigment border color */
  border: string;
  /** Brighter highlight accent for corners, badges & hover border */
  accent: string;
  /** Soft outer halo color on hover */
  glow: string;
  /** Subtle matte tint behind the framed artwork */
  matBg: string;
  /** Subtle outer cardstock rim gradient (light mode) */
  rimLight: string;
  /** Subtle outer cardstock rim gradient (dark mode) */
  rimDark: string;
  /** Small decorative motif symbol stamped in the frame crest */
  emblem: string;
}

const FRAME_THEMES: Record<string, GameFrameTheme> = {
  desert: {
    id: 'desert',
    label: 'Arrakis Spice',
    border: '#9e5a24',
    accent: '#e09b3d',
    glow: 'rgba(224, 155, 61, 0.78)',
    matBg: '#2e1a0d',
    rimLight: 'linear-gradient(160deg, #f7e6c9 0%, #e7c796 100%)',
    rimDark: 'linear-gradient(160deg, #3a2415 0%, #24150b 100%)',
    emblem: '◈',
  },
  mystic: {
    id: 'mystic',
    label: 'Moonlit Vision',
    border: '#5e458c',
    accent: '#a98be6',
    glow: 'rgba(169, 139, 230, 0.76)',
    matBg: '#1c152b',
    rimLight: 'linear-gradient(160deg, #ede7f7 0%, #d4c6eb 100%)',
    rimDark: 'linear-gradient(160deg, #2b2140 0%, #191326 100%)',
    emblem: '✦',
  },
  woodland: {
    id: 'woodland',
    label: 'Everdell Moss',
    border: '#2e6b48',
    accent: '#5fb57e',
    glow: 'rgba(95, 181, 126, 0.76)',
    matBg: '#13291c',
    rimLight: 'linear-gradient(160deg, #e3f0e6 0%, #c1dcc7 100%)',
    rimDark: 'linear-gradient(160deg, #1c3325 0%, #112117 100%)',
    emblem: '❀',
  },
  royal: {
    id: 'royal',
    label: 'Renaissance Gem',
    border: '#8c2d48',
    accent: '#dc6385',
    glow: 'rgba(220, 99, 133, 0.74)',
    matBg: '#2b0f18',
    rimLight: 'linear-gradient(160deg, #f7e3e8 0%, #e5bec9 100%)',
    rimDark: 'linear-gradient(160deg, #3b1924 0%, #240e15 100%)',
    emblem: '♦',
  },
  ancient: {
    id: 'ancient',
    label: 'Aegean Gold',
    border: '#a67b24',
    accent: '#e5bc54',
    glow: 'rgba(229, 188, 84, 0.8)',
    matBg: '#29200e',
    rimLight: 'linear-gradient(160deg, #faf1d7 0%, #ead39a 100%)',
    rimDark: 'linear-gradient(160deg, #382c14 0%, #21190b 100%)',
    emblem: '❖',
  },
  industrial: {
    id: 'industrial',
    label: 'Forge Copper',
    border: '#994626',
    accent: '#e37749',
    glow: 'rgba(227, 119, 73, 0.78)',
    matBg: '#26140d',
    rimLight: 'linear-gradient(160deg, #f4e2d8 0%, #e0bda9 100%)',
    rimDark: 'linear-gradient(160deg, #361d14 0%, #21110b 100%)',
    emblem: '⚙',
  },
  frontier: {
    id: 'frontier',
    label: 'Harvest Coast',
    border: '#b06420',
    accent: '#e8a246',
    glow: 'rgba(232, 162, 70, 0.78)',
    matBg: '#291a0b',
    rimLight: 'linear-gradient(160deg, #f9ebd4 0%, #ebd0a3 100%)',
    rimDark: 'linear-gradient(160deg, #382512 0%, #211509 100%)',
    emblem: '⬡',
  },
  nautical: {
    id: 'nautical',
    label: 'Pirate Compass',
    border: '#1f6c7d',
    accent: '#49b5c9',
    glow: 'rgba(73, 181, 201, 0.78)',
    matBg: '#0d242b',
    rimLight: 'linear-gradient(160deg, #dff0f3 0%, #b7dbe3 100%)',
    rimDark: 'linear-gradient(160deg, #16323a 0%, #0d1f24 100%)',
    emblem: '🧭',
  },
  gothic: {
    id: 'gothic',
    label: 'Haunted Manor',
    border: '#7a262e',
    accent: '#cf535f',
    glow: 'rgba(207, 83, 95, 0.76)',
    matBg: '#240b0e',
    rimLight: 'linear-gradient(160deg, #f2dfe1 0%, #dbb7bc 100%)',
    rimDark: 'linear-gradient(160deg, #331418 0%, #1f0b0d 100%)',
    emblem: '♱',
  },
  aviation: {
    id: 'aviation',
    label: 'Cockpit Sky',
    border: '#25608a',
    accent: '#59ace3',
    glow: 'rgba(89, 172, 227, 0.78)',
    matBg: '#0e2233',
    rimLight: 'linear-gradient(160deg, #e1eef7 0%, #bad6eb 100%)',
    rimDark: 'linear-gradient(160deg, #172e40 0%, #0e1d29 100%)',
    emblem: '✈',
  },
  ceramic: {
    id: 'ceramic',
    label: 'Azulejo Tile',
    border: '#265c99',
    accent: '#5298e6',
    glow: 'rgba(82, 152, 230, 0.78)',
    matBg: '#0f2036',
    rimLight: 'linear-gradient(160deg, #e2ecf8 0%, #bdd4f0 100%)',
    rimDark: 'linear-gradient(160deg, #182c45 0%, #0f1c2e 100%)',
    emblem: '❖',
  },
  dungeon: {
    id: 'dungeon',
    label: 'Dungeon Torch',
    border: '#8c4223',
    accent: '#df7d49',
    glow: 'rgba(223, 125, 73, 0.78)',
    matBg: '#24120a',
    rimLight: 'linear-gradient(160deg, #f2e2d8 0%, #dcbca9 100%)',
    rimDark: 'linear-gradient(160deg, #331d13 0%, #1f100a 100%)',
    emblem: '⚔',
  },
  ring: {
    id: 'ring',
    label: 'One Ring Gold',
    border: '#8f6920',
    accent: '#f0be52',
    glow: 'rgba(240, 190, 82, 0.84)',
    matBg: '#1c150c',
    rimLight: 'linear-gradient(160deg, #f2ead8 0%, #d9c598 100%)',
    rimDark: 'linear-gradient(160deg, #2e2414 0%, #1a140b 100%)',
    emblem: '◎',
  },
};

/** Selects a bespoke thematic frame matching each game's identity or fallback genre. */
export function getGameFrameTheme(game: Game): GameFrameTheme {
  const t = game.title.toLowerCase();
  if (t.includes('dune')) return FRAME_THEMES.desert;
  if (t.includes('mysterium')) return FRAME_THEMES.mystic;
  if (t.includes('everdell')) return FRAME_THEMES.woodland;
  if (t.includes('splendor')) return FRAME_THEMES.royal;
  if (t.includes('7 wonders')) return FRAME_THEMES.ancient;
  if (t.includes('furnace')) return FRAME_THEMES.industrial;
  if (t.includes('catan')) return FRAME_THEMES.frontier;
  if (t.includes('treasure island')) return FRAME_THEMES.nautical;
  if (t.includes('betrayal')) return FRAME_THEMES.gothic;
  if (t.includes('sky team')) return FRAME_THEMES.aviation;
  if (t.includes('azul')) return FRAME_THEMES.ceramic;
  if (t.includes('gloomhaven')) return FRAME_THEMES.dungeon;
  if (t.includes('war of the ring') || t.includes('lord of the rings')) return FRAME_THEMES.ring;

  // Smart fallback for newly added games based on theme/mechanics
  const joined = [...game.themes, ...game.mechanics].join(' ').toLowerCase();
  if (joined.includes('nature') || joined.includes('animal')) return FRAME_THEMES.woodland;
  if (joined.includes('sci-fi') || joined.includes('space')) return FRAME_THEMES.aviation;
  if (joined.includes('horror') || joined.includes('mystery')) return FRAME_THEMES.gothic;
  if (joined.includes('pirate') || joined.includes('ocean') || joined.includes('nautical')) {
    return FRAME_THEMES.nautical;
  }
  if (joined.includes('industrial') || joined.includes('economic')) return FRAME_THEMES.industrial;
  if (joined.includes('fantasy') || joined.includes('dungeon')) return FRAME_THEMES.dungeon;
  return FRAME_THEMES.ancient;
}
