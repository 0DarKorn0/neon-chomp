// Wave contracts: one seeded objective per wave with a token + score reward.
// Pure module — definitions, deterministic selection and progress helpers.
import { hash01 } from './modes.js';

export const CONTRACTS = Object.freeze([
  {
    id: 'ghostChain',
    name: 'Łańcuch w Mocy',
    icon: 'i-ghost',
    color: '#ff7be8',
    desc: 'Zjedz 3 duchy w jednej Mocy lub jednym Szału.',
    target: 3,
    rewardTokens: 2,
    rewardPoints: 500,
  },
  {
    id: 'crystal',
    name: 'Kryształowy Łup',
    icon: 'i-gem',
    color: '#3ff2ff',
    desc: 'Zjedz kryształ w tej fali.',
    target: 1,
    rewardTokens: 1,
    rewardPoints: 250,
  },
  {
    id: 'noPower',
    name: 'Czysta Energia',
    icon: 'i-bolt',
    color: '#ffe14a',
    desc: 'Ukończ falę bez zjadania kulek energii.',
    target: 1,
    rewardTokens: 3,
    rewardPoints: 600,
  },
  {
    id: 'noShieldBreak',
    name: 'Bez Rysy',
    icon: 'i-shield',
    color: '#4fe9ff',
    desc: 'Ukończ falę bez złamania tarczy.',
    target: 1,
    rewardTokens: 2,
    rewardPoints: 400,
  },
  {
    id: 'flawless',
    name: 'Bez Skazy',
    icon: 'i-heart',
    color: '#6dffb0',
    desc: 'Ukończ falę bez utraty życia.',
    target: 1,
    rewardTokens: 2,
    rewardPoints: 450,
  },
  {
    id: 'timed',
    name: 'Na Czas',
    icon: 'i-clock',
    color: '#ffb347',
    desc: 'Ukończ falę przed upływem limitu czasu.',
    target: 1,
    rewardTokens: 3,
    rewardPoints: 550,
  },
  {
    id: 'bossBane',
    name: 'Kres Nadzorcy',
    icon: 'i-crown',
    color: '#ffd45c',
    desc: 'Zjedz bossa w tej fali.',
    target: 1,
    rewardTokens: 3,
    rewardPoints: 700,
  },
  {
    id: 'abilityMaster',
    name: 'Mistrz Zdolności',
    icon: 'i-bolt',
    color: '#3ff2ff',
    desc: 'Użyj dowolnych zdolności 2 razy w tej fali.',
    target: 2,
    rewardTokens: 2,
    rewardPoints: 450,
  },
  {
    id: 'goldenRush',
    name: 'Złota Fala',
    icon: 'i-spark',
    color: '#ffd45c',
    desc: 'Zjedz 6 Złotych Kropek w tej fali.',
    target: 6,
    rewardTokens: 2,
    rewardPoints: 500,
  },
]);

export const CONTRACT_BY_ID = Object.freeze(Object.fromEntries(CONTRACTS.map((c) => [c.id, c])));

export function getContract(id) {
  return CONTRACT_BY_ID[id] || null;
}

/**
 * Deterministic contract for a wave. `prevId` avoids two identical contracts
 * in a row. The pick depends only on the wave number (seed-independent, so
 * replays and daily runs stay fair).
 */
export function rollContract(
  level,
  { boss = false, hasShield = false, hasAbilities = true, prevId = null, baseSeconds = 60, seed = null } = {},
) {
  const lv = Math.max(1, Math.floor(Number(level) || 1));
  if (lv === 1) return null; // first wave is a calm tutorial wave
  if (boss) {
    const def = CONTRACT_BY_ID.bossBane;
    return instantiate(def, lv, baseSeconds);
  }
  const hasSeed = seed !== null && seed !== undefined && seed !== '';
  const pool = ['ghostChain', 'crystal', 'timed', 'flawless', 'noPower'];
  if (hasShield) pool.push('noShieldBreak');
  if (hasSeed) {
    if (hasAbilities) pool.push('abilityMaster');
    pool.push('goldenRush');
  }
  let saltB = 17;
  let saltC = 3;
  if (hasSeed) {
    const s = String(seed);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    saltB = 17 + ((h >>> 0) % 997);
    saltC = 3 + ((h >>> 10) % 97);
  }
  const start = Math.floor(hash01(lv, saltB, saltC) * pool.length) % pool.length;
  let id = pool[start];
  if (id === prevId && pool.length > 1) id = pool[(start + 1) % pool.length];
  const def = CONTRACT_BY_ID[id];
  return instantiate(def, lv, baseSeconds);
}

export function instantiate(def, level = 1, baseSeconds = 60) {
  if (!def) return null;
  const lv = Math.max(1, Math.floor(level));
  const contract = {
    id: def.id,
    name: def.name,
    icon: def.icon,
    color: def.color,
    desc: def.desc,
    target: def.target,
    rewardTokens: def.rewardTokens,
    rewardPoints: def.rewardPoints,
    progress: 0,
    status: 'active',
    level: lv,
    elapsed: 0,
    timeLimit: 0,
  };
  if (def.id === 'timed') {
    // Roughly 45% of the expected board-clear time plus a small margin.
    contract.timeLimit = Math.max(25, Math.round(baseSeconds * 0.52));
    contract.desc = `Ukończ falę w ciągu ${contract.timeLimit} s.`;
  }
  return contract;
}

/** Human readable progress label for the HUD (English default, localise in UI). */
export function contractProgressLabel(contract, lang = 'pl') {
  if (!contract) return '';
  const pl = lang !== 'en';
  if (contract.status === 'done') return pl ? 'WYKONANY' : 'COMPLETED';
  if (contract.status === 'failed') return pl ? 'NIEUDANY' : 'FAILED';
  if (
    contract.id === 'ghostChain' ||
    contract.id === 'abilityMaster' ||
    contract.id === 'goldenRush'
  ) {
    return `${Math.min(contract.target, contract.progress)} / ${contract.target}`;
  }
  if (contract.id === 'timed') {
    const left = Math.max(0, contract.timeLimit - contract.elapsed);
    return `${Math.ceil(left)} s`;
  }
  if (contract.progress > 0) return pl ? 'GOTOWE' : 'READY';
  return pl ? 'W TOKU' : 'IN PROGRESS';
}

/** True when the objective has been satisfied. */
export function isContractComplete(contract) {
  if (!contract) return false;
  if (contract.status === 'failed') return false;
  if (contract.id === 'timed') {
    return contract.progress >= 1 || contract.elapsed <= contract.timeLimit;
  }
  return contract.progress >= contract.target;
}
