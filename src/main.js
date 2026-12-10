// Bootstrap: renderer, lights, world, menus, daily hunt, streaks, leaderboard, challenge links.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { buildAmbience } from './ambience.js';
import { Game } from './game.js';
import { HUD } from './hud.js';
import { initInput, pollKeys, endFrame, input } from './input.js';
import { initAudio, setMuted, muted } from './audio.js';
import { MISSIONS, FACTS } from './data.js';
import { store, todaySeed, fmtTime, pick, rescueNo } from './util.js';
import { makeCard, makeHeadline, shareCard, cardBlob } from './card.js';

const $ = s => document.querySelector(s);
const show = id => { document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden')); if (id) $(id).classList.remove('hidden'); };

// ---------- Quality ----------
const lowEnd = input.isTouch || (navigator.hardwareConcurrency || 4) <= 4;
const quality = { low: lowEnd, shadows: !lowEnd, ratio: Math.min(devicePixelRatio, lowEnd ? 1.25 : 1.5) };

const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowEnd, powerPreference: 'high-performance' });
renderer.setPixelRatio(quality.ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9dce8, 30, 420);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 900);
camera.position.set(0, 30, 60);

const hemi = new THREE.HemisphereLight(0xdfefff, 0x6b5a3a, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3dd, 1.2); sun.castShadow = quality.shadows;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 250 });
scene.add(sun, sun.target);
const torch = new THREE.SpotLight(0xfff1c8, 60, 45, 0.45, 0.5, 1.2); torch.visible = false; scene.add(torch, torch.target);

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------- Boot ----------
let game, hud;
requestAnimationFrame(() => setTimeout(boot, 30)); // let the loading screen paint first
function boot() {
  buildWorld(scene, quality);
  const ambience = buildAmbience(scene, quality);
  hud = new HUD();
  game = new Game({ renderer, scene, camera, lights: { hemi, sun, torch }, hud, quality });
  game.onEnd = onEnd;
  initInput(canvas, $('#ui'));
  $('#loading').classList.add('hidden');
  bindMenu();
  menu();
  if (params.has('debug')) { window.__game = game; const s = game.start.bind(game); game.start = c => { show(null); lastCfg = c; s(c); }; } // QA hook
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    pollKeys();
    ambience.update(now / 1000, game.env || {});
    if (game.running) game.update(dt);
    else { const t = now / 9000; camera.position.set(Math.cos(t) * 260 + 150, 120, Math.sin(t) * 260 - 80); camera.lookAt(150, 0, -80); } // menu flyover
    renderer.render(scene, camera);
    endFrame();
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden && game?.running && !game.over) { game.paused = true; hud.pause(true); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#nameDlg').classList.contains('hidden')) menu(); });

// ---------- Persistent state ----------
const params = new URLSearchParams(location.search);
const pSeed = Number(params.get('seed'));
const challenge = Number.isInteger(pSeed) && pSeed > 20260000 ? { seed: pSeed, t: +params.get('t') || 0, n: (params.get('n') || '').slice(0, 18), by: (params.get('by') || 'A friend').slice(0, 18) } : null;
const tigerName = () => store.get('tigerName', 'Kutti Raja');
const officerName = () => store.get('officer', 'Vetri');
const dayNo = () => { const s = String(todaySeed()); return Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) / 864e5); };
function streak() { const st = store.get('streak', { n: 0, day: 0 }); return st.day >= dayNo() - 1 ? st.n : 0; }
function bumpStreak() {
  const st = store.get('streak', { n: 0, day: 0 }), d = dayNo();
  if (st.day === d) return st.n;
  const n = st.day === d - 1 ? st.n + 1 : 1; store.set('streak', { n, day: d }); return n;
}

let lastCfg = null;
function menu() {
  game.running = false; hud.hide(); show('#menu');
  const seed = todaySeed(), s = streak();
  $('#huntSub').textContent = `Puli Rescue #${rescueNo(seed)} · same tiger for all Chennai today${s ? ` · 🔥 ${s}-day streak` : ''}`;
  const done = store.get('done', {});
  $('#missionSub').textContent = `Story mode · ${Object.keys(done).length}/${MISSIONS.length} done`;
  if (challenge) {
    $('#challenge').classList.remove('hidden');
    $('#challenge').textContent = `⚔️ ${challenge.by} got ${challenge.n || 'Kutti Raja'} home in ${fmtTime(challenge.t)} · Puli Rescue #${rescueNo(challenge.seed)}. Unga turn!`;
  }
  $('#btnSound').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
}
function bindMenu() {
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => menu());
  $('#btnHunt').onclick = () => { initAudio(); const seed = challenge?.seed || todaySeed(); briefHunt(seed); };
  $('#btnMissions').onclick = () => { initAudio(); missionList(); };
  $('#btnSound').onclick = () => { initAudio(); setMuted(!muted); menu(); };
  $('#btnName').onclick = () => { $('#nameIn').value = tigerName(); $('#officerIn').value = officerName(); show('#nameDlg'); $('#nameIn').focus(); };
  $('#nameForm').onsubmit = e => {
    e.preventDefault();
    const clean = v => v.replace(/[<>&"]/g, '').trim().slice(0, 18);
    store.set('tigerName', clean($('#nameIn').value) || 'Kutti Raja'); store.set('officer', clean($('#officerIn').value) || 'Vetri'); menu();
  };
  $('#btnResume').onclick = () => { game.paused = false; hud.pause(false); };
  $('#btnRestart').onclick = () => { hud.pause(false); run(lastCfg); };
  $('#btnQuit').onclick = () => { hud.pause(false); game.cleanup(); menu(); };
  $('#btnRetry').onclick = () => run(lastCfg);
  $('#btnMenu').onclick = () => menu();
}
function missionList() {
  const done = store.get('done', {}), list = $('#missionList'); list.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const unlocked = i === 0 || done[MISSIONS[i - 1].id] || done[m.id];
    const b = document.createElement('button'); b.className = 'mission'; b.disabled = !unlocked;
    b.innerHTML = `<div><b></b><small></small></div><span class="g">${done[m.id] || (unlocked ? '' : '🔒')}</span>`;
    b.querySelector('b').textContent = `${m.id === 'P' ? 'Prologue' : 'Mission ' + m.id.slice(1)}: ${m.title}`;
    b.querySelector('small').textContent = `${m.area} · ${m.time}${m.rain ? ' · rain' : ''}`;
    b.onclick = () => brief({ mode: 'mission', index: i }, m.title, m.area, m.brief);
    list.appendChild(b);
  });
  show('#missions');
}
function briefHunt(seed) {
  const M = game.huntConfig(seed);
  brief({ mode: 'hunt', seed }, M.title, `Whole map · ${M.time}${M.rain ? ' · rain' : ''}`, M.brief + (challenge && challenge.seed === seed ? `  Target: beat ${fmtTime(challenge.t)}.` : ''));
}
function brief(cfg, title, area, text) {
  $('#briefTitle').textContent = title; $('#briefArea').textContent = area; $('#briefText').textContent = text;
  $('#briefHow').textContent = 'Track pugmarks 🐾 and tips. 3 darts within ~25 s make him drowsy, then NET within 20 s. Keep city panic low: don\'t crash, don\'t dart civilians, don\'t chase him into crowds.';
  $('#btnGo').onclick = () => run(cfg);
  show('#brief');
}
function run(cfg) {
  lastCfg = cfg; show(null);
  game.start({ ...cfg, tigerName: tigerName() });
  game.ghost = cfg.mode === 'hunt' && challenge && challenge.seed === cfg.seed ? challenge : null;
}

// ---------- End of run ----------
async function onEnd(r) {
  hud.hide(); show('#result');
  const cfg = game.cfg; lastCfg = cfg; const name = tigerName();
  $('#resFact').textContent = pick(FACTS);
  const isHunt = cfg.mode === 'hunt';
  $('#btnNext').classList.toggle('hidden', !(r.win && cfg.mode === 'mission' && cfg.index < MISSIONS.length - 1));
  $('#btnNext').onclick = () => run({ mode: 'mission', index: cfg.index + 1 });
  $('#btnChallenge').classList.toggle('hidden', !(r.win && isHunt));
  $('#btnShare').classList.toggle('hidden', !r.win);
  $('#resultImg').classList.add('hidden');
  if (isHunt) bumpStreak(); // a played day counts, win or lose
  if (!r.win) {
    $('#resTitle').textContent = 'OPERATION FAILED';
    $('#resSub').textContent = r.reason;
    $('#resStats').innerHTML = '';
    return;
  }
  // Progress, streak, leaderboard.
  let extra = '';
  if (cfg.mode === 'mission') {
    const done = store.get('done', {}), id = MISSIONS[cfg.index].id;
    const order = 'CBAS'; if (!done[id] || order.indexOf(r.grade) > order.indexOf(done[id])) done[id] = r.grade; store.set('done', done);
  } else {
    const s = streak();
    const key = 'lb_' + cfg.seed, lb = store.get(key, []).filter(e => Number.isFinite(e?.t));
    lb.push({ t: Math.round(r.time), s: r.score, d: Date.now() }); lb.sort((a, b) => a.t - b.t); store.set(key, lb.slice(0, 10));
    const next = new Date(); const ms = 864e5 - ((next.getTime() + 330 * 6e4) % 864e5);
    extra = `<p style="text-align:center">🔥 ${s}-day streak · Naalaikku pudhu Raja in ${Math.floor(ms / 36e5)}h ${Math.floor(ms % 36e5 / 6e4)}m</p><table class="lb">${lb.slice(0, 5).map((e, i) => `<tr><td>#${i + 1}</td><td>${fmtTime(Number(e.t))}</td><td>${(Number(e.s) || 0).toLocaleString('en-IN')} pts</td></tr>`).join('')}</table>`;
    if (challenge && challenge.seed === cfg.seed) extra = `<p style="text-align:center;font-weight:800">${r.time < challenge.t ? `🏆 You beat ${escapeHtml(challenge.by)} by ${fmtTime(challenge.t - r.time)}!` : `${escapeHtml(challenge.by)} still faster by ${fmtTime(r.time - challenge.t)}. Retry!`}</p>` + extra;
  }
  $('#resTitle').textContent = `${name.toUpperCase()} CAPTURED! · ${r.grade}`;
  $('#resSub').textContent = `${fmtTime(r.time)} · ${r.darts} darts · ${r.score.toLocaleString('en-IN')} pts`;
  $('#resStats').innerHTML = extra;
  const url = shareUrl(cfg, r, name);
  const headline = makeHeadline(r, name);
  const modeLabel = isHunt ? `Puli Rescue #${rescueNo(cfg.seed)}` : MISSIONS[cfg.index].title;
  const card = await makeCard(r, { tigerName: name, modeLabel, url, headline });
  $('#resultImg').src = card.toDataURL('image/jpeg', 0.9); $('#resultImg').classList.remove('hidden');
  const darts = '💉'.repeat(Math.min(r.hits, 8)) + '▫️'.repeat(Math.max(0, Math.min(r.darts - r.hits, 6)));
  const text = `PULI TIMES · ${modeLabel} 🐯\n${name} home in ${fmtTime(r.time)} · Grade ${r.grade}\n${darts}🕸️  Panic ${'⭐'.repeat(r.peakStars)}${'☆'.repeat(5 - r.peakStars)}\nUnga turn 👉`;
  const blob = await cardBlob(card);
  $('#btnShare').onclick = async () => { const res = await shareCard(blob, text + ' ' + url + '\n(Game · fiction)', ''); if (res.startsWith('downloaded')) $('#btnShare').textContent = res.includes('copied') ? '✅ Saved card + copied link' : '✅ Card saved'; };
  $('#btnChallenge').onclick = async () => { try { await navigator.clipboard.writeText(`${text} ${url}\n(Game · fiction)`); $('#btnChallenge').textContent = '✅ Link copied'; } catch { prompt('Copy this link', url); } };
}
function shareUrl(cfg, r, name) {
  const base = location.origin + location.pathname;
  if (cfg.mode !== 'hunt') return base;
  return `${base}?seed=${cfg.seed}&t=${Math.round(r.time)}&n=${encodeURIComponent(name)}&by=${encodeURIComponent(officerName())}`;
}
function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
