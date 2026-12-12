// Endless "Operation Kutti Raja": numbered episodes forever. Each episode = a place, a time of day,
// 1-3 twists that escalate, and a drama intro (news, paper, press meet, CCTV, WhatsApp, superior's order)
// that remembers how the previous episode went. Deterministic per episode number.
import { MAP, at, MISSIONS } from './data.js';
import { world, inLake, inZoo } from './world.js';
import { mulberry32 } from './util.js';

export const RANKS = ['Forest Guard', 'Forester', 'Deputy Ranger', 'Range Officer', 'Asst. Conservator', 'District Forest Officer', 'Wildlife Warden', 'Chief Tiger Whisperer'];
export const rankFor = n => RANKS[Math.min(RANKS.length - 1, Math.floor((n - 1) / 3))];

const PLACES = [
  ['gate', 'the Zoo Main Gate'], ['kcbt', 'Kilambakkam Bus Terminus'], ['station', 'Vandalur Railway Station'], ['junction', 'Vandalur Flyover'],
  ['temple', 'Temple Street'], ['lake', 'Otteri Lake'], ['enclosure', 'the old tiger enclosure'], ['crescent', 'the university campus'],
  ['perungalathur', 'Perungalathur'], ['mudichur', 'Mudichur Road'], ['urapakkam', 'Urapakkam'], ['teakadai', "Selvam's tea kadai"],
];
const STARTS = () => [at('gate', -80, -120), at('kcbt', 180, -90), at('gate', -30, 5), at('station', 45, 30), at('junction', 135, -40), at('temple', -150, 250)];
const TODS = ['dawn', 'noon', 'dusk', 'night'];

// Twists: name shown in the order, a story phrase, and what it changes.
const TWISTS = [
  { id: 'monsoon', name: 'monsoon downpour', say: 'Heavy rain is lashing the area', apply: M => { M.rain = 1; } },
  { id: 'night', name: 'pitch-dark night', say: 'It is well past midnight', apply: M => { M.time = 'night'; } },
  { id: 'noDrone', name: 'drone grounded', say: 'The department drone is grounded for repairs', apply: M => { M.noDrone = true; } },
  { id: 'sprinter', name: 'adrenaline Raja', say: 'He is jumpy and faster than usual', apply: M => { M.sprinter = true; }, hard: 1 },
  { id: 'reporter', name: 'TV van on your tail', say: 'A PULI TV van is following you live', apply: M => { M.reporterStart = true; } },
  { id: 'rush', name: 'convoy traffic', say: 'Police convoys are crowding the roads', apply: M => { M.traffic = 2; } },
  { id: 'crowd', name: 'curious onlookers', say: 'A crowd of onlookers refuses to go home', apply: M => { M.crowd = 1; M.maxCivHits = 3; }, hard: 1 },
  { id: 'fewDarts', name: 'only 8 darts', say: 'The vet unit could spare only 8 darts', apply: M => { M.fewDarts = true; }, hard: 1 },
  { id: 'oneNet', name: 'one net only', say: 'The second net tore yesterday', apply: M => { M.oneNet = true; } },
  { id: 'escape', name: 'city-edge breakout', say: 'He is heading for the city edge. Stop him before Perungalathur', apply: M => { M.escape = at('perungalathur', 0, -20); }, hard: 2 },
  { id: 'short', name: 'race against time', say: 'HQ wants this wrapped up fast', apply: M => { M.timer = Math.max(200, M.timer - 120); }, hard: 1 },
];
const PERKS = [
  { id: 'jeep', name: 'forest jeep ready', say: 'A forest jeep is waiting for you', apply: M => { M.startVehicle = 'jeep'; } },
  { id: 'bike', name: 'bike ready', say: 'A bike is parked next to you', apply: M => { M.startVehicle = 'bike'; } },
  { id: 'extraDarts', name: 'extra darts', say: 'The vet unit sent a full extra case of darts', apply: M => { M.extraDarts = true; } },
];

// How he got out again (one per episode, gentle and fictional; nobody is hurt). Each gives the episode its title.
const INCIDENTS = [
  ['The Rubber Band Latch', "The transport van's back latch was held shut with a rubber band. {t} disagreed with the arrangement."],
  ['Coconut Protocol', 'A coconut fell on the cage lock at 2 a.m. Engineers are calling it "a coconut-related security incident".'],
  ['Check-Up, Check-Out', "A vet came to check {t}'s paw. {t} checked out instead."],
  ['Highlights Package', 'The night watchman was watching cricket highlights. {t} made his own highlights.'],
  ['Cracker Night', "Festival crackers went off near the rescue centre. {t} cleared the wall like a long-jumper."],
  ['Selfie Season', 'Someone tried a selfie through the bars. The bars lost.'],
  ['Soft Soil', 'Three days of rain softened the soil under the fence. {t} dug his own exit.'],
  ['Firmware Update', 'The new automatic gate installed a firmware update overnight. Then it opened, politely.'],
  ['Night Shift Biryani', 'The night shift ordered biryani. The delivery came in through the side gate. So did the smell. Out went {t}.'],
  ['School Trip', 'A school trip sang very loudly near the enclosure. {t} took it personally.'],
  ['Ten Minutes Early', 'Transfer to the new enclosure was scheduled for 10 a.m. {t} left at 9:50.'],
  ['The Wrong Key', 'Two keepers each thought the other had locked the gate. Both were very confident.'],
  ['Power Cut', 'A power cut knocked out the electric fence for eleven minutes. {t} only needed four.'],
  ['Moving Day', 'The crane lifting his crate sneezed. Cranes do not sneeze. This one did.'],
];
const ANCHOR = [
  'Good evening, Chennai. If you thought this story was over, so did the Forest Department.',
  'Breaking news, and yes, it is the same tiger again.',
  'Chennai, lock your gates. {t} is out, and he looks very well rested.',
  'Day {n} of Operation Kutti Raja, and the city has a new favourite celebrity.',
  'We interrupt this serial to bring you, once again, a tiger.',
];
const TICKER = [
  'Residents near {p} advised to stay indoors', 'Call 112 for sightings, do not approach', 'Schools near {p} shift to online classes',
  'Food delivery apps pause orders around {p}', 'Office cabs rerouted away from {p}', 'Forest teams, drones and vet units deployed',
  'Goat prices up 40% in Vandalur', '"He looked at me like I owed him money": local resident', 'Tea kadai sales double: everyone is awake',
];
const PRESS = [
  ['Sir, is it true {t} has a fan page now?', 'No comments. Please like and share responsibly.'],
  ['Why not just call him back?', 'We tried. He left us on seen.'],
  ['Will {o} get a promotion if this works?', 'If {t} is home tonight, yes. Write that down.'],
  ['How many goats has he taken so far?', 'The goats are fine. They have formed a union.'],
  ['Is it safe to go to office tomorrow?', 'Work from home near {p}. Stay indoors and call 112 for sightings.'],
  ["What is {t}'s mood today?", 'Hungry, thirsty and slightly dramatic. Like all of us.'],
  ['Sir, is the operation over budget?', 'The tranquiliser budget is fine. The tea budget is not.'],
  ['Who is leading the team on the ground?', '{r} {o}. Best tracker we have. Also the only one who answered the phone.'],
  ['Why does he keep escaping?', 'He is very motivated. We are also motivated. It is a motivated situation.'],
  ['Any message for the public?', 'Please do not go looking for him. Let {o} do the looking.'],
];
const CHAT = [
  ['Uncle Raghu', 'Good morning 🌞 TIGER SEEN NEAR {P} ⚠️ forward to all groups'],
  ['Divya', 'Uncle that photo is from Kerala 2019 🙄'],
  ['Karthik (Office)', 'anyone going to office today? asking for a friend 🐯'],
  ['Milk Anna', 'Milk packet delivery cancelled today. Tiger reason. 🙏'],
  ['Priya', '{o} sir is on it. My cousin is his neighbour 💪'],
  ['RWA Secretary', 'PLEASE STAY INSIDE. Official advice: call 112, do not go looking.'],
  ['Senthil', 'My cat is also missing since morning. Related?? 😟'],
  ['Divya', 'Food delivery guy refusing to come to {p} 😭'],
  ['Aunty Meena', 'Kids, no evening cricket today. Not even indoor.'],
  ['Karthik (Office)', 'Manager asked for a "tiger update" in standup 🙃'],
  ['Uncle Raghu', 'Sharing a video. (Video: a cat in a striped sweater.)'],
  ['Arun', 'heard a roar near {p}?? or was it my neighbour snoring'],
];
const SIGHT = ['Fresh pugmarks found near {p}.', 'A camera trap near {p} caught a stripe and a tail.', 'A night guard near {p} heard something very big and very calm.', 'Residents near {p} report a missing goat and a very satisfied silence.'];

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Mission config for episode n.
export function episodeConfig(n) {
  const r = mulberry32(n * 977 + 13);
  if (n % 7 === 0) { // every 7th episode: the cordon stealth special
    const C = MISSIONS.find(m => m.cordon);
    return { ...C, id: 'EP' + n, ep: n, title: `Ep ${n} · Cordon Breaker`, place: 'the sealed zoo', twists: [{ name: 'police cordon (stealth)', say: 'HQ has sealed the zoo with a police cordon' }], player: [...C.player], tiger: [...C.tiger] };
  }
  // Places come from a shuffled deck: all 12 appear once before any repeats.
  const cyc = Math.floor((n - 1) / PLACES.length), dr = mulberry32(cyc * 7919 + 3), deck = PLACES.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(dr() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const [pid, pname] = PLACES[deck[(n - 1) % PLACES.length]];
  const L = MAP.landmarks.find(l => l.id === pid) || MAP.landmarks[0];
  // Raja starts at the tiger waypoint nearest the place; the ranger 150-350 m away.
  let tg = [L.x, L.z], best = 1e9;
  for (const w of world.tigerWaypoints) { const d = Math.hypot(w.x - L.x, w.z - L.z); if (d < best && !inLake(w.x, w.z, 4)) { best = d; tg = [w.x, w.z]; } }
  // The ranger starts 180-300 m from Raja, on the same side of the zoo wall.
  const want = 180 + r() * 120, side = inZoo(tg[0], tg[1]);
  let st = null, sd = 1e9;
  for (const w of world.tigerWaypoints) { if (inZoo(w.x, w.z) !== side || inLake(w.x, w.z, 4)) continue; const e = Math.abs(Math.hypot(w.x - tg[0], w.z - tg[1]) - want); if (e < sd) { sd = e; st = [w.x, w.z]; } }
  if (!st) st = STARTS()[0];
  const M = { id: 'EP' + n, ep: n, title: `Ep ${n}`, place: pname, player: st, tiger: tg, time: TODS[(n + 1) % 4], rain: 0, timer: Math.max(300, 540 - n * 15), traffic: 1, twists: [] };
  const boss = n % 5 === 0;
  const count = boss ? 3 : Math.min(3, 1 + Math.floor(n / 3));
  const pool = TWISTS.filter(t => (t.hard || 0) <= Math.floor(n / 3));
  if (boss) { for (const id of ['night', 'sprinter', 'reporter']) { const t = TWISTS.find(x => x.id === id); t.apply(M); M.twists.push(t); } }
  else for (let i = 0; i < count && pool.length; i++) { const t = pool.splice(Math.floor(r() * pool.length), 1)[0]; t.apply(M); M.twists.push(t); }
  if (pid === 'lake' && n > 1 && r() < 0.6) { M.swim = true; M.tiger = at('lake', 10, 0); M.twists.push({ name: 'lake swimmer', say: 'He is cooling off in the water' }); }
  if (n <= 2 || r() < 0.4) { const p = pick(r, PERKS); p.apply(M); M.twists.push(p); }
  M.boss = boss;
  // Some episodes open with Raja breaking out of his transport cage right in front of the ranger.
  M.escapeIntro = n > 1 && !M.swim && !M.escape && r() < 0.45;
  if (M.escapeIntro) M.tiger = [...st];
  M.brief = `${pname}. ${M.twists.map(t => t.say).join('. ')}.`;
  return M;
}

// Rewards that carry into the next episode.
export const REWARDS = [
  { id: 'darts', label: 'Reward: +6 darts next episode', apply: (M, G) => { G.player.reserve += 6; } },
  { id: 'jeep', label: 'Reward: a forest jeep waits at your next start', apply: M => { M.startVehicle = 'jeep'; } },
  { id: 'time', label: 'Reward: +60 seconds on the next clock', apply: M => { M.timer += 60; } },
  { id: 'thermal', label: 'Reward: +2 thermal goggles next episode', apply: (M, G) => { G.player.kit.thermal += 2; } },
  { id: 'drone', label: 'Reward: +1 recon drone next episode', apply: (M, G) => { G.player.kit.fpv += 1; } },
];
// The medal and press note after a successful hunt.
export function awardFor(r, ctx) {
  const name = ctx.officer, rank = ctx.rank ? ctx.rank + ' ' : '';
  let medal = r.grade === 'S' ? ['Vandalur Valour Medal', '🐯', ''] : r.grade === 'A' ? ['Forest Star', '⭐', 'silver'] : ['Commendation Certificate', '📜', 'bronze'];
  if (ctx.boss) medal = ['Night Hunter Shield', '🌙', ''];
  else if (ctx.cordon && r.maxAlert < 60) medal = ['Ghost of Vandalur', '👻', ''];
  else if ((r.tricks || 0) >= 5) medal = ['Traceur Pin', '🤸', 'silver'];
  else if (r.darts > 0 && r.hits === r.darts && r.hits >= 3) medal = ['Marksman Badge', '🎯', 'silver'];
  const text = `${rank}${name} safely recaptured ${ctx.tiger}${ctx.place ? ' near ' + ctx.place : ''} in ${ctx.time}, with ${r.hits || 0} darts on target${(r.tricks || 0) ? ' and ' + r.tricks + ' parkour moves' : ''}. No person and no animal was harmed. The Department awards the officer the ${medal[0]}.`;
  return { type: 'award', title: medal[0].toUpperCase(), icon: medal[1], tier: medal[2], text, reward: ctx.reward?.label };
}

// Drama beats shown before the episode. prev = summary of the last episode (or null).
export function episodeStory(n, M, prev, names) {
  const r = mulberry32(n * 131 + 7);
  const [title, incident] = n === 1 ? ['The Great Escape', ''] : INCIDENTS[(n - 2) % INCIDENTS.length];
  const v = { t: names.tiger, T: names.tiger.toUpperCase(), o: names.officer, r: rankFor(n), n, p: M.place, P: M.place.toUpperCase(), pp: prev?.place || '', pt: prev?.time || '', min: Math.round(M.timer / 60) };
  const beats = [];
  if (n === 1) {
    beats.push({ type: 'cctv', cam: 'CAM 07 · RESCUE CENTRE', clock: '02:14:33', text: fill('Enclosure gate: OPEN. Motion: large, striped, in no hurry.', v) });
    beats.push({ type: 'tv', head: fill('{T} ESCAPES VANDALUR ZOO', v), anchor: fill('Good evening, Chennai. A tiger named {t} has walked out of the rescue centre, and nobody saw him go.', v), ticker: TICKER.slice(0, 5).map(s => fill(s, v)) });
  } else if (prev?.win) {
    beats.push({ type: 'paper', head: fill(`${prev.officer.toUpperCase()} NETS ${v.T} NEAR ${prev.place.toUpperCase()} IN ${prev.time}`, v), sub: fill('City sleeps easy for one night. Then this happened…', v), photo: prev.photo, ep: n - 1 });
    beats.push(pick(r, [
      { type: 'tv', head: fill('{T} ESCAPES AGAIN', v), anchor: fill(pick(r, ANCHOR) + ' ' + incident, v), ticker: [...TICKER].sort(() => r() - 0.5).slice(0, 5).map(s => fill(s, v)) },
      { type: 'cctv', cam: 'CAM ' + (10 + Math.floor(r() * 80)) + ' · RESCUE CENTRE', clock: `0${1 + Math.floor(r() * 4)}:${10 + Math.floor(r() * 49)}:${10 + Math.floor(r() * 49)}`, text: fill(incident, v) },
      { type: 'chat', group: 'Vandalur Residents 🙏', msgs: [['Night Guard', fill(incident, v)], ...[...CHAT].sort(() => r() - 0.5).slice(0, 3).map(([a, b]) => [a, fill(b, v)])] },
    ]));
  } else {
    beats.push({ type: 'tv', head: fill('{T} GIVES RANGER THE SLIP', v), anchor: fill(`${prev?.officer || v.o} came close${prev?.place ? ' near ' + prev.place : ''}, but {t} was gone by dawn. The department says the hunt resumes tonight.`, v), ticker: [...TICKER].sort(() => r() - 0.5).slice(0, 4).map(s => fill(s, v)) });
  }
  // Middle beat: the city reacts (press meet or the residents' group), from episode 2 on.
  if (n > 1) beats.push(r() < 0.5
    ? { type: 'press', speaker: 'Forest Department Spokesperson', statement: fill(`${pick(r, SIGHT)} Teams are moving in. We ask everyone near {p} to stay indoors.`, v), qa: [...PRESS].sort(() => r() - 0.5).slice(0, 2).map(([q, a]) => [fill(q, v), fill(a, v)]) }
    : { type: 'chat', group: 'Vandalur Residents 🙏', msgs: [...CHAT].sort(() => r() - 0.5).slice(0, 4).map(([a, b]) => [a, fill(b, v)]) });
  // Last beat: the superior's order, which is also the briefing.
  beats.push({ type: 'order', no: `${n}/OKR/2026`, to: `${v.r} ${v.o}`, subject: fill(`Recapture of {t}, last seen near {p}`, v),
    points: ['Capture alive: dart to full dose, then net.', `Conditions: ${M.twists.map(t => t.name).join(', ') || 'clear'}.`, `Time allotted: ${v.min} minutes.`, ...(M.escape ? ['He must NOT reach Perungalathur.'] : []), ...(M.cordon ? ['Stay out of sight of the police cordon.'] : [])],
    sign: n >= 10 ? 'Sd/- Chief Wildlife Warden (fictional)' : 'Sd/- Ranger Murugesan', boss: M.boss, title });
  return { title: `Episode ${n} · ${title}`, beats };
}
