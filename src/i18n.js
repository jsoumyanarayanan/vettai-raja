// English / Tamil UI text. Dialogue stays Tanglish (it is the game's voice); menus, HUD and guidance switch.
import { store } from './util.js';

const D = {
  en: {
    'menu.play': '▶ PLAY', 'menu.playSub': 'Puli Rescue #{n} · same tiger for all Chennai today', 'menu.streak': '🔥 {n}-day streak',
    'menu.missions': '📋 Missions', 'menu.names': '✏️ Names', 'menu.soundOn': '🔊 Sound on', 'menu.soundOff': '🔇 Sound off', 'menu.badges': '🏅 Badges {n}/{m}',
    'menu.assistOn': '🧭 Route assist: on', 'menu.assistOff': '🧭 Route assist: off', 'menu.lang': 'தமிழ்',
    'menu.disc': 'Pure fiction. Kutti Raja is a cartoon, not any real tiger, and nobody is ever harmed. Real wildlife emergency? Stay indoors, keep away and call 112.',
    'hud.panic': 'CITY PANIC', 'hud.dart': 'DART', 'hud.dartHalf': 'DART ½', 'hud.net': 'NET', 'hud.bait': 'BAIT', 'hud.enter': 'ENTER', 'hud.exit': 'EXIT',
    'st.roam': '🐾 roaming', 'st.stalk': '👀 stalking you', 'st.hide': '🌿 hiding', 'st.flee': '💨 running', 'st.charge': '⚠️ CHARGE!', 'st.warn': '😾 snarling: back off', 'st.bunch': '⚠️ about to charge!', 'st.drowsy': '😴 drowsy: NET NOW', 'st.captured': '✅ captured', 'st.unseen': '❓ not in sight',
    'nav.goal': 'Objective', 'nav.seen': 'Raja last seen', 'nav.live': 'Raja · live', 'nav.collar': 'Raja · collar signal', 'nav.roar': 'Roar heard here', 'nav.tip': 'Tip: Raja seen around', 'nav.crate': 'Supply crate',
    'intro.top': 'PULI RESCUE #{n}', 'intro.mission': '{title}', 'intro.main': '{name} IS STILL OUT', 'intro.sub': 'Bring him home safe. Nobody gets hurt.', 'intro.skip': 'tap to skip',
    'pause.title': 'PAUSED', 'pause.resume': '▶ Resume', 'pause.restart': '↻ Restart', 'pause.menu': '⌂ Menu',
    'res.share': '📲 Share card', 'res.clip': '🎬 Share capture clip', 'res.challenge': '🔗 Copy challenge link', 'res.retry': '↻ Retry', 'res.next': 'Next ➜', 'res.menu': '⌂ Menu', 'res.badges': 'Badges earned',
    'gate.btn': '🪪 Ranger entry (−15 s)', 'gate.hint': 'Raja is inside the zoo. Run into the wall to climb it, use the gate, or tap 🪪 Ranger entry.', 'gate.done': '🪪 Ranger ID shown. Waved through the gate. Raja is somewhere inside.',
    'menu.ctrlSteer': '🕹️ Controls: heading-up', 'menu.ctrlClassic': '🕹️ Controls: classic',
    'badges.title': 'BADGES', 'back': '⬅ Back', 'slowmo': 'FULL DOSE!', 'pip': 'RAJA-CAM',
  },
  ta: {
    'menu.play': '▶ விளையாடு', 'menu.playSub': 'புலி மீட்பு #{n} · இன்று சென்னை முழுக்க அதே புலி', 'menu.streak': '🔥 {n} நாள் தொடர்',
    'menu.missions': '📋 மிஷன்கள்', 'menu.names': '✏️ பெயர்கள்', 'menu.soundOn': '🔊 ஒலி ஆன்', 'menu.soundOff': '🔇 ஒலி ஆஃப்', 'menu.badges': '🏅 பேட்ஜ்கள் {n}/{m}',
    'menu.assistOn': '🧭 வழிகாட்டி: ஆன்', 'menu.assistOff': '🧭 வழிகாட்டி: ஆஃப்', 'menu.lang': 'English',
    'menu.disc': 'இது முழுக்க கற்பனை. குட்டி ராஜா ஒரு கார்ட்டூன், எந்த உண்மையான புலியும் இல்லை, யாருக்கும் தீங்கு இல்லை. உண்மையான வனவிலங்கு அவசரமா? வீட்டுக்குள் இருங்கள், தள்ளி இருங்கள், 112 அழையுங்கள்.',
    'hud.panic': 'நகர பதற்றம்', 'hud.dart': 'டார்ட்', 'hud.dartHalf': 'டார்ட் ½', 'hud.net': 'வலை', 'hud.bait': 'இரை', 'hud.enter': 'ஏறு', 'hud.exit': 'இறங்கு',
    'st.roam': '🐾 சுற்றுகிறான்', 'st.stalk': '👀 உன்னை கவனிக்கிறான்', 'st.hide': '🌿 ஒளிந்திருக்கிறான்', 'st.flee': '💨 ஓடுகிறான்', 'st.charge': '⚠️ பாய்கிறான்!', 'st.warn': '😾 சீறுகிறான்: பின்வாங்கு', 'st.bunch': '⚠️ பாயப் போகிறான்!', 'st.drowsy': '😴 மயக்கம்: இப்போ வலை!', 'st.captured': '✅ பிடிபட்டான்', 'st.unseen': '❓ கண்ணில் படவில்லை',
    'nav.goal': 'இலக்கு', 'nav.seen': 'ராஜா கடைசியா தெரிந்த இடம்', 'nav.live': 'ராஜா · லைவ்', 'nav.collar': 'ராஜா · காலர் சிக்னல்', 'nav.roar': 'இங்கே கர்ஜனை கேட்டது', 'nav.tip': 'தகவல்: ராஜா இந்த பக்கம்', 'nav.crate': 'சப்ளை பெட்டி',
    'intro.top': 'புலி மீட்பு #{n}', 'intro.mission': '{title}', 'intro.main': '{name} இன்னும் வெளியே!', 'intro.sub': 'பத்திரமா வீட்டுக்கு கூட்டிட்டு வா. யாருக்கும் அடிபடக் கூடாது.', 'intro.skip': 'தொட்டால் ஸ்கிப்',
    'pause.title': 'இடைநிறுத்தம்', 'pause.resume': '▶ தொடர்', 'pause.restart': '↻ மீண்டும்', 'pause.menu': '⌂ மெனு',
    'res.share': '📲 கார்டு பகிர்', 'res.clip': '🎬 பிடிபட்ட கிளிப் பகிர்', 'res.challenge': '🔗 சவால் லிங்க் காப்பி', 'res.retry': '↻ மீண்டும்', 'res.next': 'அடுத்து ➜', 'res.menu': '⌂ மெனு', 'res.badges': 'கிடைத்த பேட்ஜ்கள்',
    'gate.btn': '🪪 ரேஞ்சர் நுழைவு (−15 வி)', 'gate.hint': 'ராஜா பூங்காவுக்குள் இருக்கிறான். சுவரை நோக்கி ஓடு, ஏறிக் குதிக்கலாம்; அல்லது கேட், அல்லது 🪪 ரேஞ்சர் நுழைவு.', 'gate.done': '🪪 ரேஞ்சர் ID காட்டியாச்சு. கேட் திறந்தது. ராஜா உள்ளே எங்கோ.',
    'menu.ctrlSteer': '🕹️ கட்டுப்பாடு: முன்னோக்கு', 'menu.ctrlClassic': '🕹️ கட்டுப்பாடு: கிளாசிக்',
    'badges.title': 'பேட்ஜ்கள்', 'back': '⬅ பின்', 'slowmo': 'முழு டோஸ்!', 'pip': 'ராஜா-கேம்',
  },
};

export let lang = store.get('lang', 'en');
export function setLang(l) { lang = D[l] ? l : 'en'; store.set('lang', lang); document.documentElement.lang = lang === 'ta' ? 'ta' : 'en'; applyStatic(); }
export function t(key, vars = {}) {
  const s = D[lang][key] ?? D.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
// Elements marked data-i18n="key" get their text swapped.
export function applyStatic() { document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); }); }
