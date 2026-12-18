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
      bosses: Math.max(0, Math.floor(Number(entry.bosses) || 0)),
      totalTokens: Math.max(0, Math.floor(Number(entry.totalTokens) || 0)),
    });
  }
  return out;
}

export function usageSummaryText(row, lang = 'pl') {
  if (!row) return '';
  const n = (v) => formatNumberLang(v, lang);
  if (lang === 'en') {
    return `${row.runs} ${row.runs === 1 ? 'run' : 'runs'} • best ${n(row.bestScore)} pts • wave ${row.bestLevel} • avg ${n(row.avgScore)} pts • ${formatClock(row.playTime)}`;
  }
  const runWord = row.runs === 1 ? 'bieg' : row.runs < 5 ? 'biegi' : 'biegów';
  return `${row.runs} ${runWord} • rekord ${n(row.bestScore)} pkt • fala ${row.bestLevel} • śr. ${n(row.avgScore)} pkt • ${formatClock(row.playTime)}`;
}
