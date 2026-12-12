// Coach: a first-run tour of every control, and a tool tip at the moment a tool would actually help.
import { store } from './util.js';
import { TOOLS } from './kit.js';

const $ = s => document.querySelector(s);
const CSS = `
#coach { position: fixed; inset: 0; z-index: 60; pointer-events: auto; }
#coach .hole { position: absolute; border-radius: 16px; box-shadow: 0 0 0 9999px rgba(5,8,14,.72); outline: 3px solid #ffd23f; transition: all .25s ease; pointer-events: none; }
#coach .bub { position: absolute; min-width: min(280px, 86vw); max-width: min(360px, 86vw); background: #fff; color: #14181f; border-radius: 14px; padding: 14px 16px 12px; font: 15px/1.4 system-ui, sans-serif; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
#coach .bub h3 { margin: 0 0 4px; font: 700 18px "Oswald", system-ui; letter-spacing: .03em; }
#coach .bub .when { margin-top: 6px; color: #5a4a10; background: #fff3c4; border-radius: 8px; padding: 6px 8px; font-size: 14px; }
#coach .bub ul { margin: 6px 0 0; padding: 0 0 0 2px; list-style: none; max-height: 42vh; overflow: auto; font-size: 13.5px; }
#coach .bub li { margin: 3px 0; }
#coach .row { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; gap: 8px; }
#coach .row small { color: #777; } #coach .row span { display: flex; gap: 8px; flex: none; }
#coach button { border: 0; border-radius: 10px; padding: 9px 16px; font: 700 14px system-ui; }
#coach .nx { background: #e8862a; color: #fff; } #coach .sk { background: #eee; color: #333; }
#coachTip { position: fixed; left: 50%; top: calc(70px + env(safe-area-inset-top)); transform: translate(-50%, -20px); opacity: 0; z-index: 40; display: flex; align-items: center; gap: 10px; max-width: min(520px, 92vw); background: rgba(14,18,26,.92); color: #fff; border: 1px solid rgba(255,210,63,.6); border-radius: 14px; padding: 9px 10px 9px 14px; font: 14px/1.35 system-ui; transition: opacity .25s, transform .25s; pointer-events: none; }
#coachTip.show { opacity: 1; transform: translate(-50%, 0); } #coachTip.show button { pointer-events: auto; } /* taps fall through the tip to the game; only its buttons catch them */
#coachTip.reward { border-color: #4be08a; background: rgba(10,40,24,.94); }
#coachTip .ic { font-size: 26px; } #coachTip b { color: #ffd23f; } #coachTip.reward b { color: #7dffb0; }
@media (orientation: portrait) { #coachTip { top: calc(252px + env(safe-area-inset-top)); width: 94vw; max-width: 94vw; font-size: 13px; padding: 7px 8px 7px 10px; gap: 8px; } #coachTip .ic { font-size: 20px; } }
#coachTip button { flex: none; border: 0; border-radius: 10px; padding: 8px 12px; font: 700 13px system-ui; background: #ffd23f; color: #111; }
#coachTip .x { background: transparent; color: #aaa; padding: 6px; }
`;

const TOOL_HELP = {
  camtrap: 'Plant on a trail you think he uses. It pings you when he passes within 30 m.',
  cage: 'Baited cage. Set it when he is hungry and you have lost him; walk away and wait.',
  flare: 'Bright light 60 m around: Kumar moves away from it and the crowd calms. Use when he heads for people.',
  thermal: 'See him live on the map and through walls for 45 s. Use when you have lost him.',
  megaphone: 'Calms the public (panic stars drop). Use when the stars climb.',
  cracker: 'Thrown 18 m ahead with a loud bang that pulls guards over to look. Use to slip past the cordon.',
  parachute: 'Lifts you high and lets you glide far. Use when Kumar is far away.',
  fpv: 'Fly a drone ahead to spot him from the air. Get out of vehicles first.',
  tracker: 'Collar dart: once it hits, he shows on the map all the time. Use at first sight.',
  smoke: 'A cloud that cameras and guards cannot see into for ~14 s. Use when the alert bar fills.',
};

const STEPS = [
  { el: '#stick', t: 'Move', d: 'Drag here to walk. Push further to run.', w: 'Your ranger turns toward where you point.' },
  { el: null, t: 'Look around', d: 'Drag anywhere on the right half of the screen to turn the camera.' },
  { el: '#btnFire', t: 'Dart', d: 'Tranquilliser dart. 3 hits within about 25 s make Kumar drowsy.', w: 'Stand still to kneel for a steadier shot. Get within about 40 m.' },
  { el: '#btnAct', t: 'Bait / Net', d: 'Drops meat to lure him. Within 12 m it becomes NET: it tangles an awake tiger for a few seconds (darts hit 1.5× harder) and captures a drowsy one.', w: 'Don\'t net a charging tiger, he tears right through. Net a drowsy one within 20 s.' },
  { el: '#btnJump', t: 'Jump, vault, climb', d: 'Hop over things and do parkour tricks.', w: 'Run straight into a compound wall to climb over it into the zoo.' },
  { el: '#btnReload', t: 'Reload', d: '6 darts per magazine. Reload before you get close.' },
  { el: '#btnDrone', t: 'Drone scan', d: 'Shows where Kumar is for a few seconds, then recharges.', w: 'Use it when the map has no recent sighting.' },
  { el: '#btnCall', t: 'Call a jeep', d: 'A ranger jeep drives to you. Walk up to it and press ENTER.', w: 'Use when the pink route says hundreds of metres.' },
  { el: '#btnTools', t: 'Tool kit', d: 'Ten special tools. Tap to open the wheel:', tools: true },
  { el: '#minimap', t: 'Map and route', d: 'The pink line leads to the latest sighting or your goal. Tap 🗺️ for the big map.' },
  { el: '#btnPause', t: 'Pause', d: 'Replay this tour any time from Pause → How to play.', w: 'While you play, I will suggest the right tool at the right moment.' },
];

// When a tool would help right now. Each returns a line, or nothing.
const RULES = [
  { id: 'net', act: 'act', icon: '🕸️', when: (G, P, T, td) => !P.vehicle && P.nets > 0 && td < 11 && !['charge', 'bunch', 'drowsy', 'captured'].includes(T.state) && !(T.netT > 0) && 'He\'s close! Throw the <b>NET</b> to tangle him for a few seconds, then dart.' },
  { id: 'sneak', act: 'sneak', icon: '🤫', when: (G, P, T, td) => !P.vehicle && !P.sneak && td > 14 && td < 40 && P.speed > 4.5 && ['roam', 'rest', 'hide', 'drink', 'eat'].includes(T.state) && 'Kumar hasn\'t noticed you. <b>Sneak</b> so he doesn\'t bolt.' },
  { id: 'tracker', icon: '📡', when: (G, P, T, td, vis) => vis && td < 32 && !T.collared && T.state !== 'drowsy' && 'He\'s in range. A <b>tracker dart</b> keeps him on your map for good.' },
  { id: 'flare', icon: '🎆', when: (G, P, T, td) => td < 90 && T.state !== 'drowsy' && G.crowd?.list.some(c => c.active && Math.hypot(c.x - T.x, c.z - T.z) < 30) && 'Kumar is near people. A <b>flare</b> pushes him away and calms them.' },
  { id: 'megaphone', icon: '📢', when: G => G.panic > 55 && 'Panic is rising. The <b>megaphone</b> calms the public.' },
  { id: 'smoke', icon: '💨', when: G => G.cordon && !G.cordon.inside && G.cordon.alert > 25 && 'They\'re onto you. Drop <b>smoke</b> to vanish for 14 s.' },
  { id: 'cracker', icon: '🧨', when: (G, P) => G.cordon && !G.cordon.inside && G.cordon.alert < 25 && G.cordon.obs.some(o => o.type === 'guard' && Math.hypot(o.x - P.x, o.z - P.z) < 40) && 'Guard ahead. Throw a <b>firecracker</b> past him to pull him away, then slip through.' },
  { id: 'thermal', icon: '🌡️', when: (G, P) => G.unseenT > 50 && P.thermalT <= 0 && 'Lost him? <b>Thermal goggles</b> show him through walls for 45 s.' },
  { id: 'fpv', icon: '🚁', when: (G, P) => G.unseenT > 85 && !P.vehicle && 'Still no sign. Fly the <b>recon drone</b> ahead and spot him from the air.' },
  { id: 'cage', icon: '🪤', when: (G, P, T) => T.hunger > 60 && G.unseenT > 45 && !P.vehicle && 'He\'s hungry. A baited <b>cage trap</b> here could catch him while you search.' },
  { id: 'camtrap', icon: '📷', when: (G, P) => G.unseenT > 60 && !P.vehicle && P.speed < 1.5 && 'Plant a <b>camera trap</b> here. It pings you when he passes within 30 m.' },
  { id: 'parachute', icon: '🪂', when: (G, P, T, td, vis, far) => far > 450 && !P.vehicle && 'Long way to go. The <b>parachute</b> lifts you up and glides you there.' },
  { id: 'call', act: 'call', icon: '🚙', when: (G, P, T, td, vis, far) => far > 300 && !P.vehicle && P.speed > 3 && 'That\'s far on foot. <b>Call a jeep</b> to your spot.' },
];

export class Coach {
  constructor(G) {
    this.G = G; this.mem = store.get('coach', { shown: {}, used: {} });
    if (!document.getElementById('coachCss')) { const s = document.createElement('style'); s.id = 'coachCss'; s.textContent = CSS; document.head.appendChild(s); }
    if (!$('#coachTip')) { const d = document.createElement('div'); d.id = 'coachTip'; document.body.appendChild(d); }
    this.reset();
  }
  reset() { this.gap = 22; this.cool = {}; this.tipT = 0; this.last = null; this.hideTip(); }
  save() { store.set('coach', this.mem); }

  // ---------- Tips ----------
  tip(html, icon, btn, cls = '') {
    const el = $('#coachTip');
    el.className = cls; el.innerHTML = `<span class="ic">${icon}</span><span>${html}</span>${btn ? `<button class="use">${btn.label}</button>` : ''}<button class="x" aria-label="Dismiss">✕</button>`;
    if (btn) el.querySelector('.use').onclick = () => { btn.go(); this.hideTip(); };
    el.querySelector('.x').onclick = () => this.hideTip();
    void el.offsetWidth; el.classList.add('show'); this.tipT = 1;
    clearTimeout(this.hideTO); this.hideTO = setTimeout(() => this.hideTip(), (cls ? 6 : 8) * 1000); // wall-clock, so pauses and run ends can't leave it stuck
  }
  hideTip() { clearTimeout(this.hideTO); $('#coachTip')?.classList.remove('show'); this.tipT = 0; }
  reward(r, before, after) { // make the carried-over reward visible the moment it lands
    this.tip(`<b>Reward credited</b> · ${r.label.replace('Reward: ', '').replace(' next episode', '')}${before != null ? ` (${before} → ${after})` : ''}`, '🎁', null, 'reward');
    $('#btnTools')?.animate([{ boxShadow: '0 0 0 0 #4be08a' }, { boxShadow: '0 0 0 14px transparent' }], { duration: 900, iterations: 4 });
  }
  noteUse(id) { this.mem.used[id] = (this.mem.used[id] || 0) + 1; this.save(); }

  update(dt) {
    const G = this.G, P = G.player, T = G.tiger;
    if (!store.get('toured', false) && G.time > 2 && !G.introT && !G.M.tutorial) return this.tour();
    if ((this.gap -= dt) > 0 || this.tipT > 0 || P.para || G.fpv || P.trick || G.over || ['drowsy', 'captured'].includes(T.state)) return;
    const td = Math.hypot(T.x - P.x, T.z - P.z), vis = G.knownTiger?.kind === 'seen' && G.time - G.knownTiger.t < 1;
    const tg = G.navTarget(), far = tg ? Math.hypot(tg.x - P.x, tg.z - P.z) : 0;
    for (const r of RULES) {
      const tool = !r.act;
      if (tool && !(P.kit[r.id] > 0)) continue;
      if ((this.cool[r.id] || 0) > G.time) continue;
      if ((this.mem.used[r.id] || 0) >= 2 || (this.mem.shown[r.id] || 0) >= 4) continue; // they know this one now
      const line = r.when(G, P, T, td, vis, far); if (!line) continue;
      this.mem.shown[r.id] = (this.mem.shown[r.id] || 0) + 1; this.save();
      this.cool[r.id] = G.time + 150; this.gap = 40;
      const label = tool ? `Use ${TOOLS[r.id].icon}${P.kit[r.id] > 1 ? ' ×' + P.kit[r.id] : ''}` : { sneak: 'Sneak 🤫', call: 'Call 🚙', act: 'Net 🕸️' }[r.act];
      this.tip(line, r.icon, { label, go: () => G.input.pressed.add(tool ? 'tool:' + r.id : r.act) });
      return;
    }
  }

  // ---------- Tour ----------
  tour() {
    const G = this.G; store.set('toured', true);
    if (G.running) G.paused = true;
    const root = document.createElement('div'); root.id = 'coach';
    root.innerHTML = '<div class="hole"></div><div class="bub"></div>'; document.body.appendChild(root);
    const steps = STEPS.filter(s => !s.el || ($(s.el) && $(s.el).offsetParent));
    let i = 0;
    const end = () => { root.remove(); if (G.running) G.paused = false; };
    const show = () => {
      const s = steps[i], hole = root.querySelector('.hole'), bub = root.querySelector('.bub');
      const r = s.el ? $(s.el).getBoundingClientRect() : { left: innerWidth * 0.55, top: innerHeight * 0.25, width: innerWidth * 0.4, height: innerHeight * 0.5 };
      Object.assign(hole.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
      const tools = s.tools ? `<ul>${Object.entries(TOOLS).map(([id, t]) => `<li>${t.icon} <b>${t.name}</b> · ${TOOL_HELP[id]}</li>`).join('')}</ul>` : '';
      bub.innerHTML = `<h3>${s.t}</h3><div>${s.d}</div>${s.w ? `<div class="when">💡 ${s.w}</div>` : ''}${tools}<div class="row"><small>${i + 1} / ${steps.length}</small><span><button class="sk">Skip tour</button> <button class="nx">${i === steps.length - 1 ? 'Let\'s go' : 'Next'}</button></span></div>`;
      const bw = bub.offsetWidth, bh = bub.offsetHeight, cx = r.left + r.width / 2;
      let top = r.top + r.height + 14; if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 14);
      if (s.tools) top = Math.max(8, Math.min(innerHeight - bh - 8, r.top));
      let left = s.tools ? r.left + r.width + 16 : cx - bw / 2; if (left + bw > innerWidth - 8) left = s.tools ? Math.max(8, r.left - bw - 16) : innerWidth - bw - 8;
      Object.assign(bub.style, { left: Math.max(8, left) + 'px', top: top + 'px' });
      bub.querySelector('.sk').onclick = end;
      bub.querySelector('.nx').onclick = () => { if (++i >= steps.length) end(); else show(); };
    };
    show();
  }
}
