// Pure view-model helpers for retention surfaces: affordable cosmetic alerts,
// next unlockable goal, closest achievements and post-run progress hooks.
// Zero DOM access so it can be unit-tested in Node.
import { COSMETICS, normalizeCosmetics } from '../cosmetics.js';
import { ACHIEVEMENTS, BOUNTY_BY_ID, getAchievementProgress, isAchievementUnlocked } from '../meta.js';
import { localizedEntry } from '../i18n.js';

/** Build renderable view models for the 3 active rotating run bounties. */
export function bountyCardViews(save, lang = 'pl') {
  const list = save && Array.isArray(save.bounties) ? save.bounties : [];
  const out = [];
  for (const slot of list) {
    const def = slot && BOUNTY_BY_ID[slot.id];
    if (!def) continue;
    out.push({
      id: def.id,
      name: localizedEntry(lang, 'bounties', def, 'name'),
      desc: localizedEntry(lang, 'bounties', def, 'desc'),
      icon: def.icon,
      reward: def.reward,
      target: def.target,
    });
  }
  return out;
}

/** True if the player can currently buy at least one unowned cosmetic. */
export function hasAffordableCosmetic(save) {
  return !!nextAffordableCosmetic(save);
}

/**
 * Returns the cheapest unowned cosmetic the player can afford right now,
 * or null if none are affordable.
 */
export function nextAffordableCosmetic(save) {
  if (!save || typeof save !== 'object') return null;
  const sparks = Math.max(0, Math.floor(Number(save.sparks) || 0));
  const clean = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  const owned = new Set(clean.owned);
  const candidates = COSMETICS.filter((item) => item.cost > 0 && !owned.has(item.id) && item.cost <= sparks);
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
  return candidates[0];
}

/**
 * Returns the cheapest unowned cosmetic overall (for "N sparks away" teasers),
 * or null if the player owns every cosmetic.
 */
export function nextGoalCosmetic(save) {
  if (!save || typeof save !== 'object') return null;
  const clean = normalizeCosmetics(save.ownedCosmetics, save.equipped);
  const owned = new Set(clean.owned);
  const candidates = COSMETICS.filter((item) => item.cost > 0 && !owned.has(item.id));
  if (!candidates.length) return null;
  const sparks = Math.max(0, Math.floor(Number(save.sparks) || 0));
  candidates.sort((a, b) => {
    const gapA = Math.max(0, a.cost - sparks);
    const gapB = Math.max(0, b.cost - sparks);
    return gapA - gapB || a.cost - b.cost || a.id.localeCompare(b.id);
  });
  const item = candidates[0];
  return {
    item,
    sparks,
    missing: Math.max(0, item.cost - sparks),
    ratio: item.cost > 0 ? Math.min(1, sparks / item.cost) : 1,
    affordable: sparks >= item.cost,
  };
}

/**
 * Returns up to `limit` locked achievements that have measurable progress,
 * sorted by highest completion ratio first.
 */
export function closestAchievements(save, limit = 2, lang = 'pl') {
  if (!save || typeof save !== 'object') return [];
  const cap = Math.max(1, Math.min(6, Math.floor(Number(limit) || 2)));
  const out = [];
  for (const def of ACHIEVEMENTS) {
    if (isAchievementUnlocked(save, def.id)) continue;
    const prog = getAchievementProgress(def.id, save);
    if (!prog) continue;
    out.push({
      id: def.id,
      name: localizedEntry(lang, 'achievements', def, 'name'),
      desc: localizedEntry(lang, 'achievements', def, 'desc'),
      icon: def.icon,
      color: def.color,
      sparks: def.sparks || 0,
      reward: def.reward || null,
      current: prog.current,
      target: prog.target,
      ratio: Math.max(0, Math.min(1, prog.ratio)),
    });
  }
  out.sort((a, b) => b.ratio - a.ratio || (a.target - a.current) - (b.target - b.current) || a.id.localeCompare(b.id));
  return out.slice(0, cap);
}

/**
 * Build compact, motivating post-run goal cards for the game-over / victory screen.
 */
export function buildPostRunGoals({
  save,
  runScore = 0,
  runWave = 1,
  prevBestScore = 0,
  prevBestWave = 1,
  codexAdded = 0,
  bountiesCompleted = [],
  lang = 'pl',
} = {}) {
  const en = lang === 'en';
  const goals = [];
  const score = Math.max(0, Math.floor(Number(runScore) || 0));
  const wave = Math.max(1, Math.floor(Number(runWave) || 1));
  const bestScore = Math.max(0, Math.floor(Number(prevBestScore) || 0));
  const bestWave = Math.max(1, Math.floor(Number(prevBestWave) || 1));
  const newCodex = Math.max(0, Math.floor(Number(codexAdded) || 0));

  if (Array.isArray(bountiesCompleted) && bountiesCompleted.length > 0) {
    const totalBonus = bountiesCompleted.reduce((sum, b) => sum + (Number(b && b.reward) || 0), 0);
    goals.push({
      kind: 'bounty',
      icon: 'i-flame',
      label: en ? 'MISSION DONE!' : 'MISJA WYKONANA!',
      text: `${bountiesCompleted.map((b) => b.name).join(', ')} • +${totalBonus} ✦`,
      ratio: 1,
      highlight: true,
    });
  }

  if (newCodex > 0) {
    goals.push({
      kind: 'codex',
      icon: 'i-eye',
      label: en ? 'CODEX' : 'KODEKS',
      text: en ? `+${newCodex} new ${newCodex === 1 ? 'entry' : 'entries'} discovered` : `+${newCodex} ${newCodex === 1 ? 'nowy wpis' : newCodex < 5 ? 'nowe wpisy' : 'nowych wpisów'}`,
      ratio: 1,
      highlight: true,
    });
  }

  if (bestScore > 0 && score < bestScore) {
    const gap = bestScore - score;
    goals.push({
      kind: 'record',
      icon: 'i-trophy',
      label: en ? 'RECORD' : 'REKORD',
      text: en ? `${gap} pts short of personal best` : `Brakuje ${gap} pkt do rekordu`,
      ratio: Math.min(1, score / bestScore),
      highlight: score / bestScore >= 0.75,
    });
  } else if (bestWave > 1 && wave < bestWave) {
    goals.push({
      kind: 'wave',
      icon: 'i-rocket',
      label: en ? 'BEST WAVE' : 'REKORD FALI',
      text: en ? `Wave ${wave} / ${bestWave}` : `Fala ${wave} / ${bestWave}`,
      ratio: Math.min(1, wave / bestWave),
      highlight: bestWave - wave <= 2,
    });
  }

  const cosmetic = nextGoalCosmetic(save);
  if (cosmetic) {
    const cosmeticName = localizedEntry(lang, 'cosmetics', cosmetic.item, 'name');
    goals.push({
      kind: 'cosmetic',
      icon: 'i-spark',
      label: en ? 'WARDROBE' : 'SZATA',
      text: cosmetic.affordable
        ? (en ? `Can buy: ${cosmeticName}` : `Do kupienia: ${cosmeticName}`)
        : (en ? `${cosmetic.missing} ✦ to ${cosmeticName}` : `${cosmetic.missing} ✦ do: ${cosmeticName}`),
      ratio: cosmetic.ratio,
      highlight: cosmetic.affordable,
    });
  }

  const nextAch = closestAchievements(save, 1, lang)[0];
  if (nextAch) {
    goals.push({
      kind: 'achievement',
      icon: nextAch.icon || 'i-star',
      label: nextAch.name,
      text: `${nextAch.current} / ${nextAch.target}${nextAch.sparks > 0 ? ` • +${nextAch.sparks} ✦` : ''}`,
      ratio: nextAch.ratio,
      highlight: nextAch.ratio >= 0.65,
    });
  }

  return goals.slice(0, 4);
}
