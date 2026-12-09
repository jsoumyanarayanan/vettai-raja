export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
export function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
export function todaySeed(d = new Date()) {
  // Daily seed in IST so all Chennai players share the same day.
  const ist = new Date(d.getTime() + (330 + d.getTimezoneOffset()) * 60000);
  return ist.getFullYear() * 10000 + (ist.getMonth() + 1) * 100 + ist.getDate();
}
export const store = {
  get(k, def) { try { const v = localStorage.getItem('vte_' + k); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem('vte_' + k, JSON.stringify(v)); } catch { /* private mode: progress not saved */ } },
};
export function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
// Day number since launch (9 Dec 2026 = #1), shown instead of the raw YYYYMMDD seed.
export function rescueNo(seed) {
  const s = String(seed); const d = Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6));
  return Math.max(1, Math.round((d - Date.UTC(2026, 11, 9)) / 864e5) + 1);
}
