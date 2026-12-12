// Bootstrap: renderer, lights, world, menus, daily hunt, streaks, leaderboard, challenge links.
import * as THREE from 'three';
import { buildWorld, world, collide, inLake, inZoo } from './world.js';
import { buildAmbience } from './ambience.js';
import { Game } from './game.js';
import { HUD } from './hud.js';
import { initInput, pollKeys, endFrame, input } from './input.js';
import { initAudio, setMuted, muted } from './audio.js';
import { MISSIONS, FACTS, MAP } from './data.js';
import { store, todaySeed, fmtTime, pick, rescueNo } from './util.js';
import { makeCard, makeHeadline, shareCard, cardBlob } from './card.js';
import { t, setLang, lang, applyStatic } from './i18n.js';
import { BADGES, awardBadges, badgeCount } from './badges.js';
import { Clip } from './clip.js';
import { episodeConfig, episodeStory, rankFor, awardFor, REWARDS } from './campaign.js';
import { playStory } from './cinema.js';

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
let game, hud, clip, updateReady = false;
const pipCam = new THREE.PerspectiveCamera(50, 1, 0.3, 140);
requestAnimationFrame(() => setTimeout(boot, 30)); // let the loading screen paint first
function boot() {
  buildWorld(scene, quality);
  const ambience = buildAmbience(scene, quality);
  hud = new HUD();
  game = new Game({ renderer, scene, camera, lights: { hemi, sun, torch }, hud, quality });
  { const t0 = performance.now(); game.nav.prepare(); console.log('nav grid ms', Math.round(performance.now() - t0)); }
  game.onEnd = onEnd; game.pipCam = pipCam; game.settings = store.get('settings', { assist: true });
  clip = new Clip(canvas, quality.low);
  setLang(lang);
  initInput(canvas, $('#ui'));
  $('#loading').classList.add('hidden');
  bindMenu();
  menu();
  if (params.has('debug')) { if (!params.has('tour')) store.set('toured', true); window.__game = game; window.__world = { collide, inLake, inZoo, world }; const s = game.start.bind(game); game.start = c => { show(null); lastCfg = c; game.skipIntro = !c.intro; s(c); }; } // QA hook
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    pollKeys();
    ambience.update(now / 1000, game.env || {});
    if (game.running) game.update(dt * game.timeScale(dt));
    else { const k = now / 9000; camera.position.set(Math.cos(k) * 260 + 150, 120, Math.sin(k) * 260 - 80); camera.lookAt(150, 0, -80); } // menu flyover
    renderer.render(scene, camera);
    if (game.running && game.pip) { // Kumar-cam picture-in-picture, drawn into the #pip frame
      const r = $('#pip').getBoundingClientRect(), b = 3, s = r.width - b * 2;
      renderer.setScissorTest(true); renderer.setScissor(r.left + b, innerHeight - r.bottom + b, s, s); renderer.setViewport(r.left + b, innerHeight - r.bottom + b, s, s);
      renderer.render(scene, pipCam);
      renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
    }
    clip.frame(game, now);
    endFrame();
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden && game?.running && !game.over) { game.paused = true; hud.pause(true); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#nameDlg').classList.contains('hidden')) menu(); });

// ---------- Persistent state ----------
const params = new URLSearchParams(location.search);
const pSeed = Number(params.get('seed'));
const challenge = Number.isInteger(pSeed) && pSeed > 20260000 ? { seed: pSeed, t: +params.get('t') || 0, n: (params.get('n') || '').slice(0, 18), by: (params.get('by') || 'A friend').slice(0, 18), path: decodePath(params.get('g')) } : null;
const tigerName = () => { const n = store.get('tigerName', 'Kumar'); return n === 'Kutti Raja' ? 'Kumar' : n; }; // old saves kept the old default name
const officerName = () => store.get('officer', '') || 'Ranger';
const camp = () => store.get('campaign', { level: 1, prev: null, total: 0 });
const dayNo = () => { const s = String(todaySeed()); return Math.floor(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)) / 864e5); };
function streak() { const st = store.get('streak', { n: 0, day: 0 }); return st.day >= dayNo() - 1 ? st.n : 0; }
function bumpStreak() {
  const st = store.get('streak', { n: 0, day: 0 }), d = dayNo();
  if (st.day === d) return st.n;
  const n = st.day === d - 1 ? st.n + 1 : 1; store.set('streak', { n, day: d }); return n;
}

let lastCfg = null;
function menu() {
  if (updateReady) return location.reload(); // finish the run on the old version, then pick up the new one
  game.running = false; hud.hide(); show('#menu');
  const seed = todaySeed(), s = streak();
  applyStatic();
  const C = camp();
  $('#huntSub').textContent = `Episode ${C.level} · ${rankFor(C.level)}` + (C.prev?.win ? ` · last caught near ${C.prev.place} in ${C.prev.time}` : C.prev ? ' · he slipped away last time' : ' · the operation begins');
  $('#dailySub').textContent = t('menu.playSub', { n: rescueNo(seed) }) + (s ? ' · ' + t('menu.streak', { n: s }) : '');
  $('#btnBadges').textContent = t('menu.badges', { n: badgeCount(), m: BADGES.length });
  $('#btnLang').textContent = t('menu.lang');
  $('#btnAssist').textContent = t(game.settings.assist ? 'menu.assistOn' : 'menu.assistOff');
  $('#btnCtrl').textContent = t(game.settings.controls === 'classic' ? 'menu.ctrlClassic' : 'menu.ctrlSteer');
  const done = store.get('done', {});
  $('#missionSub').textContent = `Story mode · ${Object.keys(done).length}/${MISSIONS.length} done`;
  if (challenge) {
    $('#challenge').classList.remove('hidden');
    $('#challenge').textContent = `⚔️ ${challenge.by} got ${challenge.n || 'Kumar'} home in ${fmtTime(challenge.t)} · Puli Rescue #${rescueNo(challenge.seed)}. Unga turn!`;
  }
  $('#btnSound').textContent = t(muted ? 'menu.soundOff' : 'menu.soundOn');
}
function bindMenu() {
  document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => menu());
  $('#btnHunt').onclick = () => { initAudio(); ensureName(() => playEpisode(camp().level)); }; // endless operation
  $('#btnDaily').onclick = () => { initAudio(); ensureName(() => run({ mode: 'hunt', seed: challenge?.seed || todaySeed() })); };
  $('#helloForm').onsubmit = e => { e.preventDefault(); const v = $('#helloIn').value.replace(/[<>&"]/g, '').trim().slice(0, 18); if (!v) return; store.set('officer', v); const cb = helloNext; helloNext = null; cb ? cb() : menu(); };
  $('#btnBadges').onclick = () => badgeScreen();
  $('#btnLang').onclick = () => { setLang(lang === 'ta' ? 'en' : 'ta'); menu(); };
  $('#btnCtrl').onclick = () => { game.settings.controls = game.settings.controls === 'classic' ? 'steer' : 'classic'; store.set('settings', game.settings); menu(); };
  $('#btnAssist').onclick = () => { game.settings.assist = !game.settings.assist; store.set('settings', game.settings); menu(); };
  $('#btnMissions').onclick = () => { initAudio(); missionList(); };
  $('#btnSound').onclick = () => { initAudio(); setMuted(!muted); menu(); };
  $('#btnName').onclick = () => { $('#nameIn').value = tigerName(); $('#officerIn').value = officerName(); show('#nameDlg'); $('#nameIn').focus(); };
  $('#nameForm').onsubmit = e => {
    e.preventDefault();
    const clean = v => v.replace(/[<>&"]/g, '').trim().slice(0, 18);
    store.set('tigerName', clean($('#nameIn').value) || 'Kumar'); store.set('officer', clean($('#officerIn').value) || 'Vetri'); menu();
  };
  $('#btnResume').onclick = () => { game.paused = false; hud.pause(false); };
  $('#btnTour').onclick = () => { hud.pause(false); game.coach.tour(); };
  $('#btnRestart').onclick = () => { hud.pause(false); run(lastCfg); };
  $('#btnQuit').onclick = () => { hud.pause(false); game.cleanup(); menu(); };
  $('#btnRetry').onclick = () => run(runAgain = lastCfg);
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
// Self-update: friends keep the same base URL open; when a newer deploy lands, reload (never mid-run).
const myBuild = document.querySelector('meta[name="build"]')?.content;
async function checkUpdate() {
  if (!myBuild || !/github\.io$/.test(location.hostname)) return;
  try {
    const html = await (await fetch(location.pathname + '?u=' + Date.now(), { cache: 'no-store' })).text();
    const live = html.match(/<meta name="build" content="([^"]+)"/)?.[1];
    if (!live || live === myBuild) return;
    if (game?.running) { if (!updateReady) { updateReady = true; hud.toast('🆕 New version ready. It loads after this run.', 4); } return; }
    if (sessionStorage.getItem('reloadedFor') === live) return; // the CDN may still serve the old page: don't loop
    sessionStorage.setItem('reloadedFor', live); location.reload();
  } catch { /* offline or blocked: keep playing this version */ }
}
setInterval(checkUpdate, 5 * 60 * 1000); setTimeout(checkUpdate, 4000);
addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
// First launch: ask the player's own name before the first run.
let helloNext = null;
function ensureName(cb) { if (store.get('officer', '')) return cb(); helloNext = cb; show('#hello'); setTimeout(() => $('#helloIn').focus(), 50); }
// Endless operation: drama intro, then the episode.
let episodeBusy = false;
async function playEpisode(n) {
  clearInterval(nextTimer); if (episodeBusy) return; episodeBusy = true; // one intro at a time: a tap and the countdown must not both start it
  const M = episodeConfig(n), story = episodeStory(n, M, camp().prev, { tiger: tigerName(), officer: officerName() });
  show(null); await playStory(story);
  episodeBusy = false;
  const C = camp(); run({ mode: 'campaign', level: n, reward: C.level === n ? C.reward : null });
}
// Keep the newspaper photo small in storage.
function shrink(url, w = 480) {
  return new Promise(res => { if (!url) return res(null); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(im.height * w / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.7)); }; im.onerror = () => res(null); im.src = url; });
}
let nextTimer = 0;
function badgeScreen() {
  const have = store.get('badges', {});
  $('#badgeList').innerHTML = '';
  for (const b of BADGES) $('#badgeList').appendChild(badgeEl(b, !have[b.id], false));
  show('#badgeScreen');
}
function badgeEl(b, locked, fresh) {
  const d = document.createElement('div'); d.className = 'badge' + (locked ? ' locked' : '') + (fresh ? ' new' : '');
  d.innerHTML = '<b></b><strong></strong><div style="opacity:.7"></div>';
  d.querySelector('b').textContent = b.icon; d.querySelector('strong').textContent = (fresh ? 'NEW · ' : '') + b[lang === 'ta' ? 'ta' : 'en']; d.lastChild.textContent = b.how;
  return d;
}
function brief(cfg, title, area, text) {
  $('#briefTitle').textContent = title; $('#briefArea').textContent = area; $('#briefText').textContent = text;
  $('#briefHow').textContent = 'Track pugmarks 🐾 and tips. 3 darts within ~25 s make him drowsy, then NET within 20 s. Keep city panic low: don\'t crash, don\'t dart civilians, don\'t chase him into crowds.';
  $('#btnGo').onclick = () => run(cfg);
  show('#brief');
}
function run(cfg) {
  lastCfg = cfg; show(null); clip.reset();
  game.ghost = cfg.mode === 'hunt' && challenge && challenge.seed === cfg.seed ? challenge : null;
  game.skipIntro = cfg === runAgain; // retry skips the intro
  game.start({ ...cfg, tigerName: tigerName(), officer: officerName() });
}
let runAgain = null;

// ---------- End of run ----------
async function onEnd(r) {
  hud.hide(); game.coach?.hideTip();
  const cfg = game.cfg; lastCfg = cfg; const name = tigerName();
  // After a successful hunt: medal and press note, plus a reward that carries into the next episode.
  const reward = r.win && cfg.mode === 'campaign' ? REWARDS[cfg.level % REWARDS.length] : null;
  if (r.win) await playStory({ title: 'Award ceremony', beats: [awardFor(r, { officer: officerName(), rank: cfg.mode === 'campaign' ? rankFor(cfg.level) : '', tiger: name, place: game.M.place || game.stats.place || '', time: fmtTime(r.time), boss: game.M.boss, cordon: !!game.M.cordon, reward })] });
  show('#result');
  $('#resFact').textContent = pick(FACTS);
  const isHunt = cfg.mode === 'hunt';
  clearInterval(nextTimer);
  $('#btnNext').classList.toggle('hidden', !(r.win && ((cfg.mode === 'mission' && cfg.index < MISSIONS.length - 1) || cfg.mode === 'campaign')));
  $('#btnNext').onclick = () => cfg.mode === 'campaign' ? playEpisode(cfg.level + 1) : run({ mode: 'mission', index: cfg.index + 1 });
  $('#btnRetry').textContent = cfg.mode === 'campaign' ? `↻ Retry Episode ${cfg.level}` : t('res.retry');
  if (cfg.mode === 'campaign') {
    const C = camp(), place = game.M.place || '';
    if (r.win) { C.level = cfg.level + 1; C.reward = reward?.id || null; C.total = (C.total || 0) + r.score; C.prev = { win: true, place, time: fmtTime(r.time), officer: officerName(), photo: await shrink(r.snapshot) }; }
    else C.prev = { win: false, place, officer: officerName(), photo: C.prev?.photo || null };
    store.set('campaign', C);
  }
  $('#btnChallenge').classList.toggle('hidden', !(r.win && isHunt));
  $('#btnShare').classList.toggle('hidden', !r.win);
  $('#resultImg').classList.add('hidden'); $('#resBadges').innerHTML = ''; $('#btnClip').classList.add('hidden'); applyStatic();
  if (isHunt) bumpStreak(); // a played day counts, win or lose
  if (!r.win) {
    $('#resBig').textContent = 'MISSION FAILED'; $('#resBig').className = 'fail'; $('#resSmall').textContent = (game.M?.title || '');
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
    extra = `<p style="text-align:center">🔥 ${s}-day streak · Naalaikku pudhu Kumar in ${Math.floor(ms / 36e5)}h ${Math.floor(ms % 36e5 / 6e4)}m</p><table class="lb">${lb.slice(0, 5).map((e, i) => `<tr><td>#${i + 1}</td><td>${fmtTime(Number(e.t))}</td><td>${(Number(e.s) || 0).toLocaleString('en-IN')} pts</td></tr>`).join('')}</table>`;
    if (challenge && challenge.seed === cfg.seed) extra = `<p style="text-align:center;font-weight:800">${r.time < challenge.t ? `🏆 You beat ${escapeHtml(challenge.by)} by ${fmtTime(challenge.t - r.time)}!` : `${escapeHtml(challenge.by)} still faster by ${fmtTime(r.time - challenge.t)}. Retry!`}</p>` + extra;
  }
  // Badges, then the capture clip (it finishes encoding a moment after the cutscene).
  const { earned, fresh } = awardBadges(r);
  for (const b of earned) $('#resBadges').appendChild(badgeEl(b, false, fresh.has(b.id)));
  Promise.race([clip.done, new Promise(res => setTimeout(res, 3000))]).then(() => {
    if (!clip.blob) return;
    $('#btnClip').classList.remove('hidden');
    $('#btnClip').onclick = async () => { const res = await clip.share(`${name} caught in ${fmtTime(r.time)} · Kumar Escape`); if (res === 'downloaded') $('#btnClip').textContent = '✅ Clip saved'; };
  });
  $('#resBig').textContent = cfg.mode === 'campaign' ? `EPISODE ${cfg.level} COMPLETE` : 'MISSION PASSED'; $('#resBig').className = '';
  const promoted = cfg.mode === 'campaign' && rankFor(cfg.level + 1) !== rankFor(cfg.level);
  $('#resSmall').textContent = `Rescue +${r.score.toLocaleString('en-IN')} · Grade ${r.grade}` + (promoted ? ` · PROMOTED: ${rankFor(cfg.level + 1)}` : '');
  if (cfg.mode === 'campaign') { // the story keeps going: next episode starts by itself unless you stay to share
    let n = 6; const lab = () => { $('#btnNext').textContent = `▶ Episode ${cfg.level + 1} in ${n}s`; }; lab();
    nextTimer = setInterval(() => { if (--n <= 0) { clearInterval(nextTimer); playEpisode(cfg.level + 1); } else lab(); }, 1000);
    $('#result').addEventListener('pointerdown', e => { if (!e.target.closest('#btnNext')) { clearInterval(nextTimer); $('#btnNext').textContent = `▶ Episode ${cfg.level + 1}`; } }, { once: true });
  }
  $('#resTitle').textContent = `${name.toUpperCase()} CAPTURED! · ${r.grade}`;
  $('#resSub').textContent = `${fmtTime(r.time)} · ${r.darts} darts · ${r.score.toLocaleString('en-IN')} pts`;
  $('#resStats').innerHTML = extra;
  const url = shareUrl(cfg, r, name);
  const headline = makeHeadline(r, name);
  const modeLabel = isHunt ? `Puli Rescue #${rescueNo(cfg.seed)}` : cfg.mode === 'campaign' ? `Operation Kumar · Episode ${cfg.level}` : MISSIONS[cfg.index].title;
  const card = await makeCard(r, { tigerName: name, modeLabel, url, headline, badges: earned.map(b => b.icon).join(' ') });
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
  return `${base}?seed=${cfg.seed}&t=${Math.round(r.time)}&n=${encodeURIComponent(name)}&by=${encodeURIComponent(officerName())}&g=${encodePath(r.trail)}`;
}
// Ghost path in the challenge link: [step, x0, z0, dx1, dz1, ...] as int16, base64url. At most ~300 points.
export function encodePath(trail = []) {
  if (trail.length < 2) return '';
  const step = Math.ceil(trail.length / 300), pts = trail.filter((_, i) => i % step === 0);
  const a = new Int16Array(3 + (pts.length - 1) * 2); a[0] = step; a[1] = pts[0][0]; a[2] = pts[0][1];
  for (let i = 1; i < pts.length; i++) { a[1 + i * 2] = pts[i][0] - pts[i - 1][0]; a[2 + i * 2] = pts[i][1] - pts[i - 1][1]; }
  return btoa(String.fromCharCode(...new Uint8Array(a.buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Untrusted input (anyone can craft a link): bounded size, finite numbers, clamped to the map.
export function decodePath(s) {
  try {
    if (!s || s.length > 3000) return null;
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')), u = Uint8Array.from(bin, c => c.charCodeAt(0));
    if (u.length < 10 || u.length % 2) return null;
    const a = new Int16Array(u.buffer), step = a[0]; if (step < 1 || step > 20) return null;
    const pts = [[a[1], a[2]]], H = MAP.half;
    for (let i = 3; i + 1 < a.length; i += 2) { const p = pts[pts.length - 1]; pts.push([Math.max(-H, Math.min(H, p[0] + a[i])), Math.max(-H, Math.min(H, p[1] + a[i + 1]))]); }
    return { step, pts };
  } catch { return null; }
}
function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
