// Drama intros before each episode: TV news, newspaper, press meet, CCTV, residents' WhatsApp, superior's order.
// Pure HTML/CSS overlays (no assets). Tap = next beat, Skip = straight to the game.
import { sfx } from './audio.js';

const CSS = `
#cinema { position: fixed; inset: 0; z-index: 50; background: #000; color: #fff; font-family: "Oswald", "Noto Sans Tamil", system-ui, sans-serif; overflow: hidden; touch-action: manipulation; }
#cinema .beat { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; animation: cfade .35s ease-out; }
#cinema .skip { position: absolute; right: 16px; top: 14px; z-index: 3; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.3); color: #fff; padding: 8px 14px; border-radius: 20px; font: 600 13px "Oswald", system-ui; letter-spacing: .08em; }
#cinema .tap { position: absolute; left: 0; right: 0; bottom: 10px; text-align: center; font-size: 12px; letter-spacing: .2em; opacity: .55; z-index: 3; }
#cinema .eptitle { position: absolute; left: 18px; top: 16px; z-index: 3; font-size: 13px; letter-spacing: .2em; text-transform: uppercase; opacity: .85; }
/* TV */
.tv { background: radial-gradient(ellipse at 30% 40%, #1c3f8a, #07142f 70%); }
.tv .live { position: absolute; left: 6%; top: 12%; background: #e11; padding: 3px 10px; font-weight: 700; letter-spacing: .1em; animation: blink 1s infinite; }
.tv .logo { position: absolute; right: 6%; top: 11%; font: 400 28px "Anton", system-ui; letter-spacing: .05em; color: #ffd23f; }
.tv .anchor { position: absolute; left: 9%; bottom: 30%; width: 22vmin; height: 34vmin; }
.tv .anchor i { position: absolute; left: 30%; top: 0; width: 40%; height: 34%; border-radius: 50%; background: #c98b5e; }
.tv .anchor b { position: absolute; left: 0; bottom: 0; width: 100%; height: 66%; border-radius: 45% 45% 0 0; background: #2a2a40; }
.tv .anchor b::after { content: ''; position: absolute; left: 44%; top: 6%; width: 12%; height: 40%; background: #b31; }
.tv .desk { position: absolute; left: 0; right: 0; bottom: 18%; height: 14%; background: linear-gradient(#0c1d44, #050b1d); }
.tv .quote { position: absolute; left: 36%; right: 6%; top: 22%; font-size: clamp(16px, 2.6vw, 26px); font-weight: 500; line-height: 1.35; }
.tv .l3 { position: absolute; left: 0; right: 0; bottom: 18%; }
.tv .l3 .tag { display: inline-block; background: #e11; padding: 4px 14px; font-weight: 700; letter-spacing: .12em; margin-left: 4%; }
.tv .l3 .head { background: #fff; color: #0b0b0f; font: 400 clamp(22px, 4.4vw, 44px) "Anton", system-ui; padding: 6px 4%; animation: wipe .5s ease-out; }
.tv .tick { position: absolute; left: 0; right: 0; bottom: 12%; height: 30px; background: #ffd23f; color: #111; overflow: hidden; font-weight: 600; line-height: 30px; }
.tv .tick span { white-space: nowrap; display: inline-block; padding-left: 100%; animation: tick 14s linear infinite; }
/* Newspaper */
.paper { background: #1b1b1b; }
.paper .sheet { width: min(78vw, 640px); background: #f3ead6; color: #1b1b1b; padding: 18px 22px; box-shadow: 0 20px 60px rgba(0,0,0,.8); animation: spinIn .9s cubic-bezier(.2,.8,.2,1); font-family: Georgia, "Times New Roman", serif; }
.paper .mast { font: 700 clamp(26px, 5vw, 46px) Georgia, serif; text-align: center; border-bottom: 3px double #1b1b1b; letter-spacing: .02em; }
.paper .meta { display: flex; justify-content: space-between; font-size: 11px; border-bottom: 1px solid #1b1b1b; padding: 3px 0; margin-bottom: 8px; }
.paper .h { font: 400 clamp(20px, 3.6vw, 36px) "Anton", system-ui; line-height: 1.05; text-transform: uppercase; }
.paper .s { font-style: italic; margin: 6px 0 8px; font-size: clamp(13px, 1.8vw, 17px); color: #7a1010; }
.paper .ph { height: min(26vh, 220px); background: #222 center/cover; filter: grayscale(.6) contrast(1.1); display: flex; align-items: center; justify-content: center; font-size: 60px; }
.paper .fic { font: 700 10px system-ui; color: #a00; letter-spacing: .1em; margin-top: 6px; text-align: center; }
/* Press meet */
.press { background: radial-gradient(ellipse at 50% 30%, #3a3a46, #0d0d12 70%); }
.press .flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; animation: flashes 2.4s infinite; }
.press .pod { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 34vmin; height: 34vmin; background: linear-gradient(#5b3a1e, #2d1c0d); border-radius: 6px 6px 0 0; }
.press .pod::before { content: 'FOREST DEPARTMENT · PRESS BRIEFING'; position: absolute; left: 0; right: 0; top: 18%; text-align: center; font-size: 1.6vmin; letter-spacing: .1em; color: #ffd23f; }
.press .mics { position: absolute; left: 50%; bottom: 33vmin; transform: translateX(-50%); font-size: 5vmin; letter-spacing: -1vmin; }
.press .box { position: absolute; left: 5%; right: 5%; top: 8%; }
.press .who { color: #ffd23f; letter-spacing: .1em; font-size: 14px; text-transform: uppercase; }
.press .st { font-size: clamp(16px, 2.4vw, 24px); margin: 4px 0 14px; line-height: 1.3; }
.press .qa { font-size: clamp(14px, 2vw, 19px); margin: 6px 0; opacity: 0; animation: cfade .4s forwards; line-height: 1.3; }
.press .qa b { color: #6ec1ff; font-weight: 600; } .press .qa i { font-style: normal; color: #fff; }
/* CCTV */
.cctv { background: #050805; }
.cctv .scr { position: absolute; inset: 6%; border: 2px solid #2f4; background: radial-gradient(ellipse, #12301a, #030a05); overflow: hidden; filter: contrast(1.2); }
.cctv .scr::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(0deg, rgba(0,0,0,.35) 0 2px, transparent 2px 4px); pointer-events: none; }
.cctv .hud { position: absolute; left: 12px; top: 10px; font: 600 14px ui-monospace, monospace; color: #9f9; } .cctv .rec { color: #f33; animation: blink 1s infinite; }
.cctv .clk { position: absolute; right: 12px; top: 10px; font: 600 16px ui-monospace, monospace; color: #9f9; }
.cctv .fence { position: absolute; left: 0; right: 0; bottom: 18%; height: 30%; background: repeating-linear-gradient(90deg, rgba(160,255,160,.25) 0 3px, transparent 3px 26px); }
.cctv .cat { position: absolute; bottom: 20%; font-size: 15vmin; filter: grayscale(1) brightness(1.6) sepia(1) hue-rotate(70deg); animation: prowl 4s linear forwards; transform: scaleX(-1); }
.cctv .txt { position: absolute; left: 12px; right: 12px; bottom: 12px; font: 500 clamp(14px, 2vw, 18px) ui-monospace, monospace; color: #cfc; background: rgba(0,0,0,.5); padding: 6px 8px; }
/* WhatsApp */
.chat { background: #0b141a; }
.chat .ph { width: min(420px, 86vw); height: 88%; background: #0b141a; border: 1px solid #223; border-radius: 18px; overflow: hidden; display: flex; flex-direction: column; font-family: system-ui, sans-serif; }
.chat .top { background: #1f2c34; padding: 12px 14px; font-weight: 600; } .chat .top small { display: block; font-weight: 400; opacity: .6; font-size: 11px; }
.chat .msgs { flex: 1; padding: 10px; display: flex; flex-direction: column; gap: 7px; overflow: hidden; justify-content: flex-end; }
.chat .m { align-self: flex-start; max-width: 86%; background: #202c33; border-radius: 0 10px 10px 10px; padding: 6px 9px; font-size: 14px; opacity: 0; animation: cfade .3s forwards; }
.chat .m b { display: block; font-size: 12px; color: #53bdeb; } .chat .m:nth-child(3n) b { color: #f7a; } .chat .m:nth-child(3n+1) b { color: #9d8; }
/* Order */
.order { background: #2a241a; }
.order .memo { position: relative; width: min(80vw, 600px); background: #fbf7ec; color: #1d1d1d; padding: 22px 26px; font-family: "Courier New", ui-monospace, monospace; box-shadow: 0 20px 60px rgba(0,0,0,.7); animation: slideUp .5s ease-out; }
.order .lh { text-align: center; font: 700 13px system-ui; letter-spacing: .08em; border-bottom: 2px solid #1d1d1d; padding-bottom: 6px; margin-bottom: 10px; }
.order .ln { font-size: clamp(13px, 1.9vw, 16px); line-height: 1.45; white-space: pre-wrap; min-height: 9em; }
.order .stamp { position: absolute; right: 26px; top: 46px; border: 4px solid #c11; color: #c11; font: 900 28px system-ui; padding: 2px 10px; transform: rotate(-12deg) scale(3); opacity: 0; letter-spacing: .1em; animation: stamp .35s 1.6s forwards; }
.order .boss { color: #fff; background: #c11; position: absolute; left: 26px; top: -14px; padding: 2px 10px; font: 700 12px system-ui; letter-spacing: .15em; }
/* Award ceremony */
.award { background: radial-gradient(ellipse at 30% 50%, #3a2a08, #0b0905 70%); gap: 4vw; padding: 0 5vw; }
.award .medal { position: relative; flex: none; width: 30vmin; height: 44vmin; animation: medalIn .9s cubic-bezier(.2,.9,.3,1.2); }
.award .rib { position: absolute; left: 22%; right: 22%; top: 0; height: 42%; background: repeating-linear-gradient(90deg, #c11 0 22%, #fff 22% 34%, #1a7 34% 66%, #fff 66% 78%, #c11 78%); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%); }
.award .disc { position: absolute; left: 0; right: 0; bottom: 0; height: 30vmin; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff6c8, #ffd23f 30%, #b8860b 70%, #6b4a00); box-shadow: 0 0 40px rgba(255,210,63,.6), inset 0 0 0 1.4vmin rgba(255,255,255,.25); display: flex; align-items: center; justify-content: center; font-size: 13vmin; animation: shine 2.4s linear infinite; }
.award .disc.silver { background: radial-gradient(circle at 35% 30%, #fff, #d9dde3 30%, #8b929c 70%, #4b5058); box-shadow: 0 0 40px rgba(220,230,255,.5); }
.award .disc.bronze { background: radial-gradient(circle at 35% 30%, #ffe2c4, #d08a4a 30%, #8a4f1e 70%, #4a2a0e); box-shadow: 0 0 40px rgba(255,160,90,.45); }
.award .note { max-width: 56vw; font-family: Georgia, serif; }
.award .kick { font: 600 13px "Oswald", system-ui; letter-spacing: .25em; color: #ffd23f; }
.award .name { font: 400 clamp(26px, 5vw, 50px) "Anton", system-ui; line-height: 1.02; margin: 4px 0 8px; color: #fff; }
.award .txt { font-size: clamp(13px, 1.8vw, 17px); line-height: 1.45; color: #eee; }
.award .rw { margin-top: 10px; display: inline-block; background: #ffd23f; color: #111; padding: 6px 12px; font: 700 clamp(13px, 1.8vw, 16px) "Oswald", system-ui; letter-spacing: .04em; border-radius: 4px; animation: cfade .4s 1.2s both; }
@keyframes medalIn { from { transform: translateY(-60vh) rotate(-30deg); } }
@keyframes shine { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.25); } }
@keyframes cfade { from { opacity: 0; } to { opacity: 1; } }
@keyframes wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes spinIn { from { transform: rotate(-540deg) scale(.05); } to { transform: rotate(-2deg) scale(1); } }
@keyframes flashes { 0%, 8%, 30%, 33%, 70%, 74%, 100% { opacity: 0; } 4%, 31%, 72% { opacity: .55; } }
@keyframes prowl { from { left: -20%; } to { left: 105%; } }
@keyframes slideUp { from { transform: translateY(40px); opacity: 0; } }
@keyframes stamp { to { transform: rotate(-12deg) scale(1); opacity: .85; } }
`;
let styled = false;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function render(b) {
  switch (b.type) {
    case 'tv': return { ms: 5000, html: `<div class="beat tv"><div class="live">● LIVE</div><div class="logo">PULI TV</div><div class="anchor"><i></i><b></b></div><div class="quote">“${esc(b.anchor)}”</div><div class="desk"></div><div class="l3"><span class="tag">BREAKING</span><div class="head">${esc(b.head)}</div></div><div class="tick"><span>${b.ticker.map(esc).join('  •  ')}</span></div></div>`, sfx: 'ping' };
    case 'paper': return { ms: 4200, html: `<div class="beat paper"><div class="sheet"><div class="mast">PULI TIMES</div><div class="meta"><span>Vandalur Edition</span><span>After Episode ${b.ep}</span><span>GAME · NOT REAL NEWS</span></div><div class="h">${esc(b.head)}</div><div class="s">${esc(b.sub)}</div><div class="ph" style="${b.photo ? `background-image:url(${b.photo})` : ''}">${b.photo ? '' : '🐯'}</div><div class="fic">A fictional game story</div></div></div>`, sfx: 'hit' };
    case 'press': return { ms: 2400 + b.qa.length * 2100, html: `<div class="beat press"><div class="flash"></div><div class="box"><div class="who">${esc(b.speaker)}</div><div class="st">“${esc(b.statement)}”</div>${b.qa.map(([q, a], i) => `<div class="qa" style="animation-delay:${1.5 + i * 2.1}s"><b>Reporter: ${esc(q)}</b><br><i>${esc(a)}</i></div>`).join('')}</div><div class="mics">🎤🎤🎙️🎤🎤</div><div class="pod"></div></div>`, sfx: 'ping' };
    case 'cctv': return { ms: 4200, html: `<div class="beat cctv"><div class="scr"><div class="hud"><span class="rec">● REC</span> ${esc(b.cam)}</div><div class="clk">${esc(b.clock)}</div><div class="fence"></div><div class="cat">🐅</div><div class="txt">${esc(b.text)}</div></div></div>`, sfx: 'roar' };
    case 'chat': return { ms: 1500 + b.msgs.length * 950, html: `<div class="beat chat"><div class="ph"><div class="top">${esc(b.group)}<small>${b.msgs.length + 180} members · muted (not really)</small></div><div class="msgs">${b.msgs.map(([w, t], i) => `<div class="m" style="animation-delay:${0.3 + i * 0.85}s"><b>${esc(w)}</b>${esc(t)}</div>`).join('')}</div></div></div>`, sfx: 'ping' };
    case 'award': return { ms: 6500, html: `<div class="beat award"><div class="medal"><div class="rib"></div><div class="disc ${b.tier}">${esc(b.icon)}</div></div><div class="note"><div class="kick">PRESS NOTE · FOREST DEPARTMENT (FICTIONAL)</div><div class="name">${esc(b.title)}</div><div class="txt">${esc(b.text)}</div>${b.reward ? `<div class="rw">🎁 ${esc(b.reward)}</div>` : ''}</div></div>`, sfx: 'success' };
    case 'order': return { ms: 5800, typed: [`ORDER No. ${b.no}\nTo: ${b.to}\nSubject: ${b.subject}\n\n`, ...b.points.map((p, i) => `${i + 1}. ${p}\n`), `\n${b.sign}`].join(''), html: `<div class="beat order"><div class="memo">${b.boss ? '<div class="boss">BOSS NIGHT</div>' : ''}<div class="lh">OFFICE OF THE RANGE OFFICER · VANDALUR (FICTIONAL)</div><div class="ln"></div><div class="stamp">URGENT</div></div></div>`, sfx: 'success' };
  }
}

// Plays the beats; resolves when done or skipped.
export function playStory(story) {
  if (!styled) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
  return new Promise(resolve => {
    const root = document.createElement('div'); root.id = 'cinema';
    root.innerHTML = `<div class="eptitle">${esc(story.title)}</div><button class="skip">SKIP ⏭</button><div class="stage"></div><div class="tap">TAP TO CONTINUE</div>`;
    document.body.appendChild(root);
    let i = -1, timer = 0, typeT = 0, done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); clearInterval(typeT); root.remove(); resolve(); };
    const next = () => {
      clearTimeout(timer); clearInterval(typeT);
      if (++i >= story.beats.length) return finish();
      const r = render(story.beats[i]); root.querySelector('.stage').innerHTML = r.html;
      try { sfx[r.sfx]?.(); } catch { /* audio not started yet */ }
      if (r.typed) { const el = root.querySelector('.ln'); let k = 0; typeT = setInterval(() => { el.textContent = r.typed.slice(0, k += 2); if (k >= r.typed.length) clearInterval(typeT); }, 16); }
      timer = setTimeout(next, r.ms);
    };
    root.querySelector('.skip').onclick = e => { e.stopPropagation(); finish(); };
    root.addEventListener('click', next);
    addEventListener('keydown', function k(e) { if (done) return removeEventListener('keydown', k); if (e.key === 'Escape') finish(); else if (e.key === ' ' || e.key === 'Enter') next(); });
    next();
  });
}
