// Pure presentation helpers shared by main.js: number/time formatting,
// HTML escaping, key labels and small colour utilities. No DOM access so they
// can be unit tested in Node.

export function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function formatMult(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function hexToRgb(hex) {
  let h = String(hex || '#ffffff').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return '255,255,255';
  return `${(num >> 16) & 255},${(num >> 8) & 255},${num & 255}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, '&#39;');
}

const KEY_CODE_LABELS = Object.freeze({
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Enter: 'ENTER',
  Escape: 'ESC',
  ShiftLeft: 'L-SHIFT',
  ShiftRight: 'R-SHIFT',
  ControlLeft: 'L-CTRL',
  ControlRight: 'R-CTRL',
  AltLeft: 'L-ALT',
  AltRight: 'R-ALT',
  Tab: 'TAB',
  Backspace: 'BACKSPACE',
});

export function formatKeyCodeText(code, lang = 'pl') {
  if (code === 'Space') return lang === 'en' ? 'SPACE' : 'SPACJA';
  if (KEY_CODE_LABELS[code]) return KEY_CODE_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return code.replace('Numpad', 'NUM ');
  return String(code || '—').toUpperCase();
}
