// Pure view-model helpers for per-mode / per-character usage stats.
import { formatClock } from './format.js';
import { formatNumberLang } from '../i18n.js';

/** Turn a sanitized save.modeStats / charStats map into renderable rows. */
export function usageRows(statsMap, ids, labels = {}) {
  const out = [];
  if (!statsMap || typeof statsMap !== 'object') return out;
  for (const id of ids || []) {
    const entry = statsMap[id];
    if (!entry || typeof entry !== 'object') continue;
    const runs = Math.max(0, Math.floor(Number(entry.runs) || 0));
    if (runs <= 0) continue;
    const totalScore = Math.max(0, Math.floor(Number(entry.totalScore) || 0));
    out.push({
      id,
      label: labels[id] || id,
      runs,
      bestScore: Math.max(0, Math.floor(Number(entry.bestScore) || 0)),
      bestLevel: Math.max(1, Math.floor(Number(entry.bestLevel) || 1)),
      totalScore,
      avgScore: Math.round(totalScore / runs),
      playTime: Math.max(0, Number(entry.playTime) || 0),
      bestTime: Math.max(0, Number(entry.bestTime) || 0),
      bosses: Math.max(0, Math.floor(Number(entry.bosses) || 0)),
      totalTokens: Math.max(0, Math.floor(Number(entry.totalTokens) || 0)),
      wins: Math.max(0, Math.floor(Number(entry.wins) || 0)),
      bestAscension: Math.max(0, Math.floor(Number(entry.bestAscension) || 0)),
    });
  }
  return out;
}

export function usageSummaryText(row, lang = 'pl') {
  if (!row) return '';
  const n = (v) => formatNumberLang(v, lang);
  const en = lang === 'en';
  const bestTimePart = row.bestTime > 0 ? ` • ${en ? 'best time' : 'naj. czas'} ${formatClock(row.bestTime)}` : '';
  if (en) {
    return `${row.runs} ${row.runs === 1 ? 'run' : 'runs'} • best ${n(row.bestScore)} pts • wave ${row.bestLevel} • avg ${n(row.avgScore)} pts • ${formatClock(row.playTime)}${bestTimePart}`;
  }
  const runWord = row.runs === 1 ? 'bieg' : row.runs < 5 ? 'biegi' : 'biegów';
  return `${row.runs} ${runWord} • rekord ${n(row.bestScore)} pkt • fala ${row.bestLevel} • śr. ${n(row.avgScore)} pkt • ${formatClock(row.playTime)}${bestTimePart}`;
}

export function weeklyHistoryRows(save) {
  const weekly = save && save.weekly && typeof save.weekly === 'object' ? save.weekly : {};
  return Object.entries(weekly)
    .map(([week, entry]) => ({
      week,
      score: Math.max(0, Math.floor(Number(entry && entry.score) || 0)),
      level: Math.max(1, Math.floor(Number(entry && entry.level) || 1)),
      time: Math.max(0, Number(entry && entry.time) || 0),
      character: (entry && entry.character) || 'classic',
      runs: Math.max(1, Math.floor(Number(entry && entry.runs) || 1)),
      medal: entry && (entry.medal === 'gold' || entry.medal === 'silver' || entry.medal === 'bronze') ? entry.medal : null,
    }))
    .sort((a, b) => (a.week < b.week ? 1 : -1));
}

export function dailyStreakSummary(streak, lang = 'pl') {
  const cur = Math.max(0, Math.floor(Number(streak && streak.current) || 0));
  const best = Math.max(0, Math.floor(Number(streak && streak.best) || 0));
  const playedToday = !!(streak && streak.playedToday);
  if (lang === 'en') {
    return {
      text: `Streak: ${cur}d (best ${best}d)${playedToday ? ' • played today' : ' • ready today'}`,
      current: cur,
      best,
      playedToday,
    };
  }
  return {
    text: `Seria: ${cur} d. (rekord ${best} d.)${playedToday ? ' • rozegrano dziś' : ' • gotowe na dziś'}`,
    current: cur,
    best,
    playedToday,
  };
}

export function codexSummaryRows(summary, lang = 'pl') {
  const cats = summary && summary.categories ? summary.categories : {};
  const labels = lang === 'en'
    ? { augments: 'Augments', evolutions: 'Evolutions', synergies: 'Synergies', bosses: 'Bosses', curses: 'Curses' }
    : { augments: 'Augmenty', evolutions: 'Ewolucje', synergies: 'Synergie', bosses: 'Bossy', curses: 'Klątwy' };
  return ['augments', 'evolutions', 'synergies', 'bosses', 'curses'].map((id) => {
    const entry = cats[id] || { count: 0, total: 0, pct: 0 };
    return {
      id,
      label: labels[id],
      count: entry.count || 0,
      total: entry.total || 0,
      pct: entry.pct || 0,
    };
  });
}

/** Build interactive discovery grid items (discovered chip vs `???` silhouette). */
export function codexGridItems(save, defs = [], category = 'bosses') {
  const discoveredList = save && save.codex && Array.isArray(save.codex[category]) ? save.codex[category] : [];
  const discovered = new Set(discoveredList);
  const items = Array.isArray(defs) ? defs : [];
  return items.map((def) => ({
    id: String(def.id || ''),
    name: discovered.has(def.id) ? String(def.name || def.id) : '???',
    desc: discovered.has(def.id) ? String(def.desc || def.blurb || '') : '',
    icon: def.icon || 'i-spark',
    color: def.color || '#ffe14a',
    discovered: discovered.has(def.id),
  }));
}
