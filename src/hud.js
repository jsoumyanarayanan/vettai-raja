// HUD: minimap, panic stars, timer/ammo, dose meter, phone popups, toasts, touch buttons.
import { MAP } from './data.js';
import { world } from './world.js';
import { input } from './input.js';
import { fmtTime } from './util.js';
import { suspendAudio, resumeAudio } from './audio.js';
import { t } from './i18n.js';
import * as THREE from 'three';

const $ = s => document.querySelector(s);
const WHO = {
  boss: { name: 'Ranger Murugesan', icon: '👮', cls: 'call' },
  auto: { name: 'Auto Anna', icon: '🛺', cls: 'wa' },
  tea: { name: 'Selvam Tea Kadai', icon: '☕', cls: 'wa' },
  reporter: { name: 'Breaking Bala · PULI TV', icon: '🎤', cls: 'news' },
  fwd: { name: 'Vandalur Veterans 🙏 · ⚠️ FAKE FWD', icon: '📲', cls: 'wa' },
  civ: { name: 'Public', icon: '🗣️', cls: 'wa' },
  raja: { name: 'Kutti Raja (thoughts)', icon: '🐯', cls: 'raja' },
};
const pv = new THREE.Vector3();

export class HUD {
  constructor() {
    this.mm = $('#minimap'); this.mctx = this.mm.getContext('2d');
    this.big = $('#bigmap'); this.bctx = this.big.getContext('2d');
    this.queue = []; this.popT = 0; this.toastT = 0; this.tick = 0; this.lastStars = -1;
    // Desktop: on-screen buttons are clickable too.
    document.querySelectorAll('#controls [data-act], #bigmapWrap, #intro').forEach(b => b.addEventListener('click', e => { if (!input.isTouch) { input.pressed.add(b.dataset.act); e.stopPropagation(); } }));
    document.body.classList.toggle('touch', input.isTouch);
    // Radial tool wheel: lay the 10 tool buttons on a circle.
    const tools = [...document.querySelectorAll('#toolbar .tool')];
    tools.forEach((b, i) => { const a = i / tools.length * Math.PI * 2 - Math.PI / 2; b.style.left = `calc(${Math.cos(a) * 118}px - 28px)`; b.style.top = `calc(${Math.sin(a) * 118}px - 28px)`; });
    this.bubbles = [];
  }
  wheel(on) { $('#toolbar').classList.toggle('open', on); $('#wheelBack').classList.toggle('hidden', !on); $('#btnTools').classList.toggle('on', on); }
  intro(M, G) {
    const el = $('#intro'); if (!M) { el.classList.add('hidden'); return; }
    $('#introTop').textContent = M.id === 'HUNT' ? t('intro.top', { n: M.title.replace(/\D+/g, '') }) : M.title;
    $('#introMain').textContent = t('intro.main', { name: G.tigerName.toUpperCase() });
    $('#introSub').textContent = t('intro.sub'); $('#introSkip').textContent = t('intro.skip');
    el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }
  slowmo() { const s = $('#slowmo'); s.textContent = t('slowmo'); s.classList.remove('show'); void s.offsetWidth; s.classList.add('show'); navigator.vibrate?.([30, 30, 90]); }
  // Comic speech bubble pinned over a world position; returns false when it would be off-screen (caller falls back to a pop-up).
  bubble(who, text, pos, camera) {
    camera.updateMatrixWorld(); pv.set(pos.x, (pos.y ?? 2.3) + 0.4, pos.z).project(camera);
    if (pv.z > 1 || Math.abs(pv.x) > 0.95 || Math.abs(pv.y) > 0.95) return false;
    const el = document.createElement('div'); el.className = 'bubble ' + who; el.textContent = text.replace(/\bKutti Raja\b/g, this.G?.tigerName || 'Kutti Raja');
    $('#bubbles').appendChild(el);
    if (this.bubbles.length > 2) this.bubbles.shift().el.remove();
    this.bubbles.push({ el, pos: { x: pos.x, y: pos.y ?? 2.3, z: pos.z }, live: pos, ttl: 3.8 });
    return true;
  }
  updateBubbles(G, dt) {
    if (this.bubbles.length) G.camera.updateMatrixWorld();
    for (const b of [...this.bubbles]) {
      b.ttl -= dt; if (b.live?.x !== undefined) { b.pos.x = b.live.x; b.pos.z = b.live.z; }
      pv.set(b.pos.x, b.pos.y + 0.4, b.pos.z).project(G.camera);
      const on = pv.z < 1 && Math.abs(pv.x) < 1.1 && Math.abs(pv.y) < 1.1;
      b.el.style.display = on ? '' : 'none';
      if (on) b.el.style.transform = `translate(${(pv.x + 1) / 2 * innerWidth}px, ${(1 - pv.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
      if (b.ttl <= 0) { b.el.remove(); this.bubbles.splice(this.bubbles.indexOf(b), 1); }
    }
  }
  clearBubbles() { this.bubbles.forEach(b => b.el.remove()); this.bubbles = []; }
  reset(M, G) {
    this.G = G; this.queue = []; $('#popup').className = 'hidden'; $('#toast').className = 'hidden';
    $('#objective').textContent = ''; $('#ticker').classList.add('hidden'); this.lastStars = -1;
    $('#hud').classList.remove('hidden'); $('#controls').classList.remove('hidden');
    $('#missionName').textContent = M.title;
    $('#btnDrone').classList.toggle('off', !!M.noDrone);
    this.toggleBigMap(false); this.clearBubbles(); this.wheel(false); $('#navBanner').classList.add('hidden'); $('#pip').classList.add('hidden');
    $('#panicLabel').dataset.i18n = 'hud.panic';
  }
  hide() { $('#hud').classList.add('hidden'); $('#controls').classList.add('hidden'); this.clearBubbles(); $('#intro').classList.add('hidden'); $('#pip').classList.add('hidden'); }
  popup(who, text) {
    if (this.queue.length > 2) this.queue.shift();
    this.queue.push({ who, text: text.replace(/\bKutti Raja\b/g, this.G?.tigerName || 'Kutti Raja') });
  }
  toast(text, sec = 2.5) { const t = $('#toast'); t.textContent = text; t.className = ''; this.toastT = sec; }
  objective(text) { $('#objective').textContent = text; }
  flashRoar() { const r = $('#roar'); r.classList.remove('show'); void r.offsetWidth; r.classList.add('show'); navigator.vibrate?.(80); }
  hurt() { const h = $('#hurt'); h.classList.remove('show'); void h.offsetWidth; h.classList.add('show'); navigator.vibrate?.([60, 40, 120]); }
  hitMarker() { const h = $('#hitm'); h.classList.remove('show'); void h.offsetWidth; h.classList.add('show'); navigator.vibrate?.(30); }
  pause(on) { $('#pauseScreen').classList.toggle('hidden', !on); if (on) { suspendAudio(); $('#btnResume').focus(); } else resumeAudio(); }
  toggleBigMap(force) {
    const el = $('#bigmapWrap'); const show = force ?? el.classList.contains('hidden'); el.classList.toggle('hidden', !show);
    if (show && this.G) this.drawBig();
  }

  update(G, visible, dt = 1 / 60) {
    this.tick++;
    // Popups (one at a time, 3.5 s each).
    this.popT -= dt;
    if (this.popT <= 0 && this.queue.length) {
      const p = this.queue.shift(), w = WHO[p.who] || WHO.civ, el = $('#popup');
      el.className = w.cls; el.innerHTML = `<b>${w.icon} ${w.name}</b><span></span>`; el.querySelector('span').textContent = p.text;
      this.popT = 3.8;
    } else if (this.popT <= 0) $('#popup').className = 'hidden';
    if ((this.toastT -= dt) <= 0) $('#toast').className = 'hidden';

    const P = G.player, T = G.tiger;
    if (this.tick % 6 === 0) {
      $('#timer').textContent = fmtTime(G.timeLeft);
      $('#timer').classList.toggle('low', G.timeLeft < 60);
      $('#ammo').textContent = `💉 ${P.mag}/${P.reserve}${P.reloadT > 0 ? ' ⟳' : ''}`;
      $('#nets').textContent = `🕸️ ${P.nets}`; $('#baits').textContent = `🍖 ${P.baits}`;
      const stars = Math.min(5, Math.floor(G.panic / 20));
      if (stars !== this.lastStars) {
        $('#stars').innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < stars ? 'on' : ''}">★</i>`).join('');
        $('#ticker').classList.toggle('hidden', stars < 2);
        if (stars >= 2) $('#tickerText').textContent = tickerLine(G);
        this.lastStars = stars;
      }
      $('#panicLabel').textContent = G.fiveStarT > 0 ? `PANIC! ${Math.ceil(20 - G.fiveStarT)}s` : t('hud.panic');
      $('#panicLabel').classList.toggle('alarm', G.fiveStarT > 0);
      let ts = t((visible || T.state === 'drowsy') ? 'st.' + T.state : 'st.unseen');
      if (visible && T.state !== 'captured') ts += (T.injured ? ' · 🦵 limping' : '') + (T.drinkT > 0 ? ' · 💧 drinking' : T.thirst > 65 ? ' · thirsty' : '') + (T.hunger > 75 ? ' · hungry' : '');
      if (T.dose > 0 && T.dose < 1 && T.state !== 'drowsy') { const left = Math.ceil(10 - (G.time - T.lastHit)); ts += left > 0 ? ` · ⏱ next dart ${left}s` : ' · 📉 dose falling!'; }
      $('#tstate').textContent = ts;
      // Dart range cue: green = full dose (≤15 m), amber = half (15–25 m), grey = out of range.
      const fd = Math.hypot(T.x - P.x, T.z - P.z), fire = $('#btnFire');
      fire.className = 'btn ' + (fd <= 15 ? 'r1' : fd <= 25 ? 'r2' : 'r0');
      fire.textContent = t(fd > 15 && fd <= 25 ? 'hud.dartHalf' : 'hud.dart');
      if (G.ghost) { const g = $('#ghost'); g.classList.remove('hidden'); const used = G.M.timer - G.timeLeft; g.textContent = `vs ${G.ghost.by} ${fmtTime(G.ghost.t)}`; g.classList.toggle('behind', used > G.ghost.t); } else $('#ghost').classList.add('hidden');
      for (const [id, n] of Object.entries(P.kit)) { const b = document.querySelector(`[data-act="tool:${id}"] i`); if (b) b.textContent = n; }
      const C = G.cordon, st = $('#stealth');
      st.classList.toggle('hidden', !C); $('#btnSneak').classList.toggle('hidden', !!P.vehicle); $('#btnSneak').classList.toggle('on', !!P.sneak);
      if (C) { const a = C.alert; $('#stealthTxt').textContent = a < 15 ? (P.sneak ? '🤫 Hidden · sneaking' : '👁 Hidden') : a < 60 ? '⚠️ Suspicious…' : '🚨 SPOTTED! Get to cover!'; $('#stealthBar').style.width = a + '%'; st.classList.toggle('seen', a >= 60); }
      $('#btnCall').classList.toggle('cd', G.kit.callCD > 0); $('#btnCall').classList.toggle('hidden', !!P.vehicle);
      $('#btnCall').lastChild.textContent = G.kit.callCD > 0 ? ` ${Math.ceil(G.kit.callCD)}` : '';
      $('#droneCd').textContent = P.droneCD > 0 ? Math.ceil(P.droneCD) : '';
      $('#btnDrone').classList.toggle('cd', P.droneCD > 0);
      // Context buttons.
      const td = Math.hypot(T.x - P.x, T.z - P.z);
      $('#btnAct').textContent = t(td < 8 && !P.vehicle ? 'hud.net' : 'hud.bait');
      $('#btnAct').classList.toggle('hot', td < 8 && T.state === 'drowsy');
      // EXIT is always reachable while in a vehicle, flying the drone or under the canopy.
      const out = P.vehicle || G.fpv || P.para;
      $('#btnEnter').classList.toggle('hidden', !(out || G.nearV));
      $('#btnEnter').textContent = t(out ? 'hud.exit' : 'hud.enter');
      $('#btnHorn').classList.toggle('hidden', !P.vehicle);
      $('#vehInfo').textContent = P.vehicle ? `${P.vehicle.stats.name} · ${Math.round(Math.abs(P.vehicle.speed) * 3.6)} km/h · ${Math.max(0, Math.round(P.vehicle.hp / P.vehicle.stats.hp * 100))}%` : (G.nearV ? `Press ${input.isTouch ? 'ENTER' : 'E'}: borrow ${G.nearV.stats.name}` : '');
      if (G.fpv) $('#vehInfo').textContent = `🚁 Recon drone · battery ${Math.ceil(G.fpv.bat)} s · DART drops bait · ENTER returns`;
      else if (P.para) $('#vehInfo').textContent = P.para.landing ? '🪂 Landing…' : P.para.lift > 0 ? `🚁 Climbing to ${Math.round(P.para.top)} m…` : `🪂 ${Math.round(P.para.alt)} m · glide left ≈ ${Math.round((P.para.reach || 0) / 10) * 10} m · pull back to float · EXIT to land`;
      $('#place').textContent = '📍 ' + (G.stats.placeHere = placeShort(P.x, P.z));
      // Maps-style turn banner.
      const nb = G.nav.banner(G.camYaw), el = $('#navBanner');
      el.classList.toggle('hidden', !nb);
      if (nb) { $('#navArrow').textContent = nb.arrow; $('#navDist').textContent = nb.dist >= 1000 ? (nb.dist / 1000).toFixed(1) + ' km' : nb.dist + ' m'; $('#navLabel').textContent = nb.label; }
      // Raja-cam frame (the view itself is rendered by main.js).
      $('#pip').classList.toggle('hidden', !G.pip);
      $('#btnGate').classList.toggle('hidden', !G.gateOffer); $('#btnGate').textContent = t('gate.btn');
      if (G.pip) $('#pipTxt').textContent = `● ${t('pip')} · ${Math.round(td)} m`;
    }
    $('#dose').style.width = Math.round(T.dose * 100) + '%';
    $('#dosebar').classList.toggle('full', T.dose >= 1);
    this.updateBubbles(G, dt);
    if (this.tick % 2 === 0) this.drawMinimap(G);
    if (!$('#bigmapWrap').classList.contains('hidden') && this.tick % 10 === 0) this.drawBig();
  }

  drawMinimap(G) {
    const c = this.mctx, W = this.mm.width, P = G.player;
    const S = MAP.half * 2, base = world.minimapBase, scale = base.width / S;
    const view = 320; // metres across
    c.save(); c.clearRect(0, 0, W, W);
    c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 2, 0, 7); c.clip();
    // Heading-up (like Maps navigation): rotate so the camera's forward points to the top.
    const rot = Math.PI + G.camYaw;
    c.fillStyle = '#6b7b45'; c.fillRect(0, 0, W, W);
    c.translate(W / 2, W / 2); c.rotate(rot); c.translate(-W / 2, -W / 2);
    const v2 = view * 1.5, sx = (P.x + MAP.half - v2 / 2) * scale, sz = (P.z + MAP.half - v2 / 2) * scale;
    c.drawImage(base, sx, sz, v2 * scale, v2 * scale, -W / 4, -W / 4, W * 1.5, W * 1.5);
    const toMM = (x, z) => [(x - P.x) / view * W + W / 2, (z - P.z) / view * W + W / 2];
    const path = G.nav.minimapPath();
    if (path) { c.lineCap = c.lineJoin = 'round'; for (const [w, col] of [[7, 'rgba(255,255,255,.9)'], [4, '#1a73e8']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); path.forEach(([x, z], i) => { const [a, b] = toMM(x, z); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); } }
    if (G.ghostRig) { const [gx, gy] = toMM(G.ghostPos.x, G.ghostPos.z); c.fillStyle = '#66ccff'; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.arc(gx, gy, 4.5, 0, 7); c.fill(); c.stroke(); }
    this.drawMarks(c, G, toMM, W / view, true);
    // Player arrow.
    c.translate(W / 2, W / 2); c.rotate(-(P.vehicle ? P.vehicle.yaw : P.yaw) + Math.PI);
    c.fillStyle = '#3cff6a'; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 2, 0, 7); c.stroke();
    // North marker rides the rim.
    const nAng = Math.atan2(-Math.cos(rot), Math.sin(rot)), r0 = W / 2 - 12; // map north (0,-1) after rotation
    c.fillStyle = '#fff'; c.font = 'bold 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', W / 2 + Math.cos(nAng) * r0, W / 2 + Math.sin(nAng) * r0); c.textBaseline = 'alphabetic';
  }
  drawMarks(c, G, toMM, pxPerM, edge = false) {
    const T = G.tiger, K = G.knownTiger, now = G.time;
    for (const rb of G.roadblocks) { const [x, y] = toMM(rb.x, rb.z); c.fillStyle = '#d62828'; c.fillRect(x - 5, y - 2, 10, 4); }
    if (G.reporter) { const [x, y] = toMM(G.reporter.van.x, G.reporter.van.z); c.font = '14px system-ui'; c.fillText('🎤', x - 7, y + 5); }
    for (const b of G.baits) if (!b.eaten) { const [x, y] = toMM(b.x, b.z); c.fillStyle = '#b03030'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); c.strokeStyle = 'rgba(176,48,48,0.4)'; c.beginPath(); c.arc(x, y, 40 * pxPerM, 0, 7); c.stroke(); }
    if (G.player.droneT > 0 || (K && K.kind === 'flash' && now - K.t < 1.5)) {
      const [x, y] = toMM(T.x, T.z); const r = 6 + (now * 8 % 8);
      c.fillStyle = '#ff2a2a'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
      c.strokeStyle = '#ff2a2a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
    } else if (K) {
      const age = now - K.t, a = Math.max(0, 1 - age / 30);
      if (a > 0) {
        const [x, y] = toMM(K.x, K.z); c.globalAlpha = a; c.font = `${K.kind === 'tip' ? 18 : 16}px system-ui`; c.textAlign = 'center';
        c.fillText(K.kind === 'roar' ? '🔊' : K.kind === 'tip' ? '❔' : '🐾', x, y + 6); c.globalAlpha = 1;
        if (K.kind === 'tip' || K.kind === 'roar') { c.strokeStyle = `rgba(255,140,0,${a})`; c.setLineDash([3, 3]); c.beginPath(); c.arc(x, y, (K.kind === 'tip' ? 30 : 12) * pxPerM, 0, 7); c.stroke(); c.setLineDash([]); }
      }
    }
    // Edge arrow toward the last known position when it is off the minimap.
    if (edge && K && now - K.t < 30) {
      const [x, y] = toMM(K.x, K.z), W2 = this.mm.width / 2, dx = x - W2, dy = y - W2, d = Math.hypot(dx, dy);
      if (d > W2 - 10) { const ux = dx / d, uy = dy / d, ax = W2 + ux * (W2 - 14), ay = W2 + uy * (W2 - 14);
        c.save(); c.translate(ax, ay); c.rotate(Math.atan2(uy, ux)); c.fillStyle = '#ff8c00'; c.strokeStyle = '#000'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -7); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke(); c.restore(); }
    }
    if (G.cordon) G.cordon.drawMarks(c, toMM, pxPerM, G.player);
    if (G.fpv) { const [x, y] = toMM(G.fpv.x, G.fpv.z); c.fillStyle = '#f2c200'; c.strokeStyle = '#000'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); c.stroke(); c.strokeStyle = 'rgba(242,194,0,0.5)'; c.beginPath(); c.arc(x, y, 45 * pxPerM, 0, 7); c.stroke(); }
    if (G.M.escape) { const [x, y] = toMM(G.M.escape[0], G.M.escape[1]); c.font = '16px system-ui'; c.fillText('🚫', x, y + 5); }
  }
  drawBig() {
    const G = this.G, c = this.bctx, W = this.big.width, S = MAP.half * 2;
    c.drawImage(world.minimapBase, 0, 0, W, W);
    const toMM = (x, z) => [(x + MAP.half) / S * W, (z + MAP.half) / S * W];
    c.font = 'bold 11px system-ui'; c.textAlign = 'center';
    for (const l of MAP.landmarks) { const [x, y] = toMM(l.x, l.z); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillText(l.name, x + 1, y + 1); c.fillStyle = '#fff'; c.fillText(l.name, x, y); }
    this.drawMarks(c, G, toMM, W / S);
    const [px, py] = toMM(G.player.x, G.player.z); c.fillStyle = '#3cff6a'; c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); c.strokeStyle = '#000'; c.stroke();
  }
}

function placeShort(x, z) {
  let best = null, bd = 90;
  for (const l of MAP.landmarks) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l.name; } }
  if (best) return best;
  const Z = MAP.zoo; if (x > Z.x0 && x < Z.x1 && z > Z.z0 && z < Z.z1) return 'Inside the zoo';
  if (x > Z.x1) return 'Reserve Forest';
  return 'Vandalur';
}
function tickerLine(G) {
  const n = G.tigerName.toUpperCase();
  const lines = [`GAME NEWS: ${n} SPOTTED NEAR ${(G.stats.place || 'VANDALUR').toUpperCase()}`, 'SELVAM KADAI: VADAI STOCK OVER, TEA STILL HOT', `ROOKIE OFFICER VETRI ON THE CHASE`, 'TEA SALES UP 300% AT SELVAM KADAI', 'WHATSAPP UNCLES: "NASA CONFIRMED"'];
  return lines.join('   ✦   ');
}
