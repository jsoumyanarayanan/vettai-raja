// "PULI TIMES" capture card: 1080×1350 PNG for Instagram/WhatsApp. Always watermarked as fiction.
import { HEADLINE, DIALOGUE } from './data.js';
import { fmtTime, pick } from './util.js';

export function makeHeadline(r, tigerName) {
  const placeKey = mapPlace(r.place);
  const T = tigerName.toUpperCase();
  const main = `${T} ${pick(HEADLINE.verbs)} ${HEADLINE.places[placeKey]}`;
  const ex = r.usedBus ? HEADLINE.extras.bus : r.swim ? HEADLINE.extras.swim : r.perfect ? HEADLINE.extras.perfect : r.rain ? HEADLINE.extras.rain : r.night ? HEADLINE.extras.night : r.usedAuto ? HEADLINE.extras.auto : null;
  const out = pick(HEADLINE.outcomes[r.grade]);
  return { main, sub: ex ? `${ex}; ${out}` : out };
}
function mapPlace(p = '') {
  const s = (p || '').toLowerCase(); // place can be null on an instant capture
  if (s.includes('otteri')) return 'lake'; if (s.includes('kilambakkam') || s.includes('kcbt')) return 'kcbt';
  if (s.includes('station')) return 'station'; if (s.includes('gst')) return 'gst'; if (s.includes('ring') || s.includes('orr')) return 'orr';
  if (s.includes('tea')) return 'teakadai'; if (s.includes('forest')) return 'forest'; if (s.includes('perungalathur')) return 'perungalathur';
  if (s.includes('college')) return 'crescent'; if (s.includes('scrub')) return 'scrub';
  if (s.includes('zoo') || s.includes('gate') || s.includes('enclosure')) return 'zoo';
  return 'scrub';
}

function lines(g, text, maxW) { let n = 1, line = ''; for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { n++; line = w; } else line = t; } return n; }
function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
  g.fillText(line, x, yy); return yy + lh;
}

export async function makeCard(r, { tigerName, modeLabel, url, headline, badges = '' }) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f3ead6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(120,100,60,${Math.random() * 0.06})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  // Masthead.
  g.fillStyle = '#111'; g.textAlign = 'center';
  g.font = '900 120px Georgia, "Times New Roman", serif'; g.fillText('PULI TIMES', W / 2, 135);
  g.fillRect(60, 160, W - 120, 5); g.fillRect(60, 210, W - 120, 2);
  g.font = 'italic 30px Georgia, serif';
  g.fillText(`Vandalur Edition  ·  GAME · NOT REAL NEWS  ·  ${modeLabel}`, W / 2, 198);
  // Headline.
  g.textAlign = 'left';
  let fs = 64; // shrink until the headline fits two lines
  for (; fs > 40; fs -= 6) { g.font = `900 ${fs}px "Arial Black", Impact, system-ui, sans-serif`; if (lines(g, headline.main, W - 120) <= 2) break; }
  let y = wrap(g, headline.main, 60, 340, W - 120, fs * 1.1);
  g.font = 'bold 36px Georgia, serif'; g.fillStyle = '#7a1d10'; y = wrap(g, headline.sub, 60, y + 4, W - 120, 44);
  // Photo.
  const ph = { x: 60, y: y + 10, w: W - 120, h: Math.min(560, H - 330 - (y + 10)) };
  g.fillStyle = '#222'; g.fillRect(ph.x - 6, ph.y - 6, ph.w + 12, ph.h + 12);
  if (r.snapshot) {
    const img = await loadImg(r.snapshot);
    const s = Math.max(ph.w / img.width, ph.h / img.height), iw = img.width * s, ih = img.height * s;
    g.save(); g.beginPath(); g.rect(ph.x, ph.y, ph.w, ph.h); g.clip();
    g.filter = 'contrast(1.1) saturate(1.15)'; g.drawImage(img, ph.x + (ph.w - iw) / 2, ph.y + (ph.h - ih) / 2, iw, ih); g.filter = 'none'; g.restore();
  } else { g.fillStyle = '#e8862a'; g.fillRect(ph.x, ph.y, ph.w, ph.h); g.font = '200px system-ui'; g.textAlign = 'center'; g.fillText('🐯', W / 2, ph.y + 360); g.textAlign = 'left'; }
  // Quote bubble.
  const quote = pick(DIALOGUE.raja);
  g.fillStyle = 'rgba(255,255,255,0.92)'; roundRect(g, ph.x + 24, ph.y + ph.h - 104, ph.w - 48, 80, 18); g.fill();
  g.fillStyle = '#111'; g.font = 'italic bold 30px Georgia, serif'; g.fillText(`🐯 ${tigerName}: "${quote}"`.slice(0, 64), ph.x + 48, ph.y + ph.h - 52);
  // Grade badge.
  const bx = W - 170, by = ph.y + 90;
  g.fillStyle = { S: '#d4a017', A: '#2e8b57', B: '#2a6ebd', C: '#8a8a8a' }[r.grade]; g.beginPath(); g.arc(bx, by, 84, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#fff'; g.font = '900 104px system-ui'; g.textAlign = 'center'; g.fillText(r.grade, bx, by + 36);
  // Stats row.
  const sy = ph.y + ph.h + 40, cells = [['TIME', fmtTime(r.time)], ['DARTS', `${r.darts}`], ['PANIC', '★'.repeat(r.peakStars) || '0'], ['DAMAGE', `₹${r.damage.toLocaleString('en-IN')}`], ['SCORE', r.score.toLocaleString('en-IN')]];
  const cw = (W - 120) / cells.length;
  cells.forEach(([k, v], i) => {
    const x = 60 + i * cw + cw / 2;
    g.fillStyle = '#555'; g.font = 'bold 24px system-ui'; g.fillText(k, x, sy + 24);
    g.fillStyle = '#111'; g.font = '900 44px system-ui'; g.fillText(v, x, sy + 76);
  });
  g.fillStyle = '#111'; g.fillRect(60, sy + 104, W - 120, 3);
  // Footer CTA.
  g.font = '900 42px system-ui'; g.fillText(`Can you beat ${fmtTime(r.time)}? 🐯`, W / 2, sy + 160);
  if (badges) { g.font = '40px system-ui'; g.fillText(badges, W / 2, sy + 112); }
  g.font = 'bold 26px system-ui'; g.fillStyle = '#7a1d10'; g.fillText(url.replace(/^https?:\/\//, '').split('?')[0].slice(0, 60), W / 2, sy + 196);
  g.fillStyle = '#555'; g.font = '20px system-ui';
  g.fillText('A fictional game. Made-up characters, no tiger harmed.', W / 2, H - 46);
  g.fillText('Real wildlife: keep away and follow forest department advice.', W / 2, H - 20);
  // Diagonal fiction watermark so the card can never pass as real news.
  g.save(); g.translate(W / 2, H / 2); g.rotate(-0.42); g.globalAlpha = 0.22; g.fillStyle = '#b00000';
  g.font = '900 150px system-ui'; g.fillText('GAME · FICTION', 0, 0); g.restore();
  g.save(); g.fillStyle = '#b00000'; roundRect(g, 60, 225, 290, 42, 8); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 26px system-ui'; g.textAlign = 'center'; g.fillText('🎮 GAME · FICTION', 205, 255); g.restore();
  return c;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

// Inside the Claude artifact viewer, plain downloads are blocked; the downloads capability saves instead.
const dlP = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
export const cardBlob = canvas => new Promise(r => canvas.toBlob(r, 'image/png'));
// blob is prepared before the tap so iOS keeps the user activation for navigator.share.
export async function shareCard(blob, text, url) {
  const file = new File([blob], 'puli-times.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: `${text} ${url}`.trim() }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const dl = await Promise.race([dlP, new Promise(r => setTimeout(() => r(null), 1500))]);
  if (dl) {
    try { await dl.save({ filename: 'puli-times.png', data: blob }); } catch { /* declined or unavailable: still copy the link below */ }
    try { await navigator.clipboard.writeText(`${text} ${url}`.trim()); } catch { /* clipboard blocked */ }
    return 'downloaded+copied';
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'puli-times.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { await navigator.clipboard.writeText(`${text} ${url}`.trim()); return 'downloaded+copied'; } catch { return 'downloaded'; }
}
