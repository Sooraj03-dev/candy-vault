export const DIFFICULTIES = {
  easy: {
    key: 'easy',
    label: 'Easy',
    lives: 2,
    multiplier: 1,
    growSpeed: 3.6,
    previewDot: true,
    caneOscillate: false,
    movingRoofs: false,
    minWidthStart: 2.25,
    maxWidthStart: 2.95,
    minWidthEnd: 1.45,
    maxWidthEnd: 2.05,
    minGapStart: 1.15,
    maxGapStart: 2.15,
    minGapEnd: 1.7,
    maxGapEnd: 3.6,
  },
  hard: {
    key: 'hard',
    label: 'Hard',
    lives: 1,
    multiplier: 2,
    growSpeed: 4.7,
    previewDot: false,
    caneOscillate: false,
    movingRoofs: false,
    minWidthStart: 1.38,
    maxWidthStart: 1.92,
    minWidthEnd: 1.02,
    maxWidthEnd: 1.44,
    minGapStart: 1.65,
    maxGapStart: 3.1,
    minGapEnd: 2.35,
    maxGapEnd: 5.15,
  },
  impossible: {
    key: 'impossible',
    label: 'Impossible',
    lives: 1,
    multiplier: 5,
    growSpeed: 4.9,
    previewDot: false,
    caneOscillate: true,
    movingRoofs: true,
    minWidthStart: 1.08,
    maxWidthStart: 1.48,
    minWidthEnd: 1.02,
    maxWidthEnd: 1.36,
    minGapStart: 1.85,
    maxGapStart: 3.15,
    minGapEnd: 2.25,
    maxGapEnd: 4.45,
  },
};

const SCORES_STORAGE_KEY = 'candy_vault_scores_v2';

function defaultStore() {
  return {
    easy: { top5: [], bestRoof: null, bestEscape: 0 },
    hard: { top5: [], bestRoof: null, bestEscape: 0 },
    impossible: { top5: [], bestRoof: null, bestEscape: 0 },
  };
}

export function loadCompetitionStore() {
  try {
    const raw = window.localStorage.getItem(SCORES_STORAGE_KEY);
    if (!raw) return defaultStore();
    const parsed = JSON.parse(raw);
    const out = defaultStore();
    for (const key of ['easy', 'hard', 'impossible']) {
      if (parsed && parsed[key]) {
        const list = Array.isArray(parsed[key].top5) ? parsed[key].top5 : [];
        out[key].top5 = list
          .filter((item) => item && Number.isFinite(item.score))
          .slice(0, 5);
        out[key].bestRoof =
          Number.isFinite(parsed[key].bestRoof) && parsed[key].bestRoof > 0
            ? parsed[key].bestRoof
            : null;
        out[key].bestEscape =
          Number.isFinite(parsed[key].bestEscape) && parsed[key].bestEscape > 0
            ? parsed[key].bestEscape
            : 0;
      }
    }
    return out;
  } catch {
    return defaultStore();
  }
}

export function saveCompetitionStore(store) {
  try {
    window.localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function getBestScore(difficultyKey, store = loadCompetitionStore()) {
  const bucket = store[difficultyKey];
  if (!bucket || bucket.top5.length === 0) return 0;
  return bucket.top5[0].score || 0;
}

export function getBestRoof(difficultyKey, store = loadCompetitionStore()) {
  const bucket = store[difficultyKey];
  return bucket ? bucket.bestRoof : null;
}

export function getBestEscape(difficultyKey = 'impossible', store = loadCompetitionStore()) {
  const bucket = store[difficultyKey];
  return bucket && Number.isFinite(bucket.bestEscape) ? bucket.bestEscape : 0;
}

export function getTop5(difficultyKey, store = loadCompetitionStore()) {
  const bucket = store[difficultyKey];
  return bucket ? bucket.top5 : [];
}

/**
 * Records a completed run into the difficulty's top-5 leaderboard
 * and updates the roof index / longest escape where applicable.
 */
export function recordRunScore({ difficultyKey, score, roofIndex, isDaily, escapeRoofs = 0 }) {
  const store = loadCompetitionStore();
  const bucket = store[difficultyKey] || { top5: [], bestRoof: null, bestEscape: 0 };
  const prevBest = bucket.top5.length > 0 ? bucket.top5[0].score : 0;
  const isNewBest = score > prevBest;
  const prevBestEscape = Number.isFinite(bucket.bestEscape) ? bucket.bestEscape : 0;
  const safeEscape = Math.max(0, Math.floor(escapeRoofs || 0));
  const isNewBestEscape = safeEscape > prevBestEscape;
  let currentIndex = -1;

  if (score > 0) {
    const newEntry = {
      score,
      daily: Boolean(isDaily),
      date: getDailyDateKey(),
      _isCurrentRun: true,
    };
    bucket.top5.push(newEntry);
    bucket.top5.sort((a, b) => b.score - a.score);
    bucket.top5 = bucket.top5.slice(0, 5);
    currentIndex = bucket.top5.findIndex((item) => item._isCurrentRun);
    bucket.top5 = bucket.top5.map(({ _isCurrentRun, ...rest }) => rest);

    if (isNewBest && roofIndex > 0) {
      bucket.bestRoof = roofIndex;
    }
  }

  if (isNewBestEscape) {
    bucket.bestEscape = safeEscape;
  }

  store[difficultyKey] = bucket;
  saveCompetitionStore(store);

  return {
    bestScore: bucket.top5.length > 0 ? bucket.top5[0].score : 0,
    isNewBest,
    top5: bucket.top5,
    currentIndex,
    bestRoof: bucket.bestRoof,
    bestEscape: bucket.bestEscape,
    isNewBestEscape,
  };
}

export function getDailyDateKey(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function fnv1aHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic daily PRNG: identical sequence for all players on the same UTC day
 * for a given difficulty.
 */
export function createDailyRng(difficultyKey = 'easy', dateKey = getDailyDateKey()) {
  const seed = fnv1aHash(`candy-vault:${dateKey}:${difficultyKey}`);
  return mulberry32(seed);
}

export const LIVE_URL = '';

export function getShareUrl() {
  if (typeof window !== 'undefined' && window.location) {
    const { origin, pathname, hostname } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${origin}${pathname}`;
    }
  }
  return LIVE_URL || (typeof window !== 'undefined' ? window.location.href : '');
}

export async function shareScore({ score, difficultyKey, isDaily }) {
  const diffLabel = (DIFFICULTIES[difficultyKey] || DIFFICULTIES.easy).label;
  const modeTag = isDaily ? ` • Daily challenge (${getDailyDateKey()})` : '';
  const url = getShareUrl();
  const text = `Candy Vault — Score: ${score} (${diffLabel}${modeTag})`;

  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: 'Candy Vault', text, url });
      return 'shared';
    }
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return 'cancelled';
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      return 'copied';
    }
  } catch {
    // Fallback below
  }

  return 'copied';
}
