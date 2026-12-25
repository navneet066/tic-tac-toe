/**
 * Tic-Tac-Pop! Persistence Adapter
 * Uses localStorage with safe fallback; clean interface for Capacitor Preferences later.
 */

const STORAGE_KEY = 'tictacpop_v1';

const DEFAULT_DATA = {
  theme: 'citrus',
  skin: 'classic',
  muted: false,
  mode: 'classic',
  powerUpsEnabled: true,
  opponent: 'ai', // 'ai' | 'pvp'
  aiPersona: 'tricky', // 'chill' | 'tricky' | 'turbo'
  playerName: '',
  stats: {
    winsX: 0,
    winsO: 0,
    draws: 0,
    streak: 0,
    bestStreak: 0,
    gamesPlayed: 0,
  },
  trophies: [],
};

function mergeDefaults(parsed) {
  return {
    ...DEFAULT_DATA,
    ...parsed,
    stats: {
      ...DEFAULT_DATA.stats,
      ...(parsed?.stats || {}),
    },
    trophies: Array.isArray(parsed?.trophies) ? [...new Set(parsed.trophies)] : [],
  };
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return mergeDefaults({});
    return mergeDefaults(JSON.parse(raw));
  } catch {
    return mergeDefaults({});
  }
}

export function saveStore(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
