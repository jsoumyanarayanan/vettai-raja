// Badge collection: rules over a win result, stored per device. New ones show on the result and the share card.
import { store } from './util.js';

export const BADGES = [
  { id: 'para', icon: '🪂', en: 'Parachute Ninja', ta: 'பாராசூட் நிஞ்ஜா', how: 'Win after a parachute drop', test: r => r.usedPara },
  { id: 'ghost', icon: '👻', en: 'Never Seen', ta: 'யாரும் பார்க்கல', how: 'Cordon Breaker without getting spotted', test: r => r.cordon && r.maxAlert < 60 },
  { id: 'thirst', icon: '💧', en: 'Thirst Trap', ta: 'தாகப் பொறி', how: 'Catch Kumar at the water', test: r => r.thirstyCatch },
  { id: 'sharp', icon: '🎯', en: 'Sharpshooter', ta: 'குறி தவறாது', how: 'Every dart hits (3+)', test: r => r.hits >= 3 && r.darts === r.hits },
  { id: 'collar', icon: '📡', en: 'Collared', ta: 'காலர் போட்டாச்சு', how: 'Land a GPS tracker dart', test: r => r.collared },
  { id: 'auto', icon: '🛺', en: "Auto Anna's Favourite", ta: 'ஆட்டோ அண்ணா ஃபேவரிட்', how: 'Borrow an auto and win', test: r => r.usedAuto },
  { id: 'zen', icon: '🧘', en: 'Zen Ranger', ta: 'அமைதி ரேஞ்சர்', how: 'Zero panic stars', test: r => r.peakStars === 0 },
  { id: 'fast', icon: '⚡', en: 'Under 3 Minutes', ta: '3 நிமிடத்தில்', how: 'Capture in under 3:00', test: r => r.time < 180 },
  { id: 'night', icon: '🌙', en: 'Night Owl', ta: 'இரவு ஆந்தை', how: 'Win at night', test: r => r.night },
  { id: 'rain', icon: '🌧️', en: 'Monsoon Warrior', ta: 'மழை வீரன்', how: 'Win in the rain', test: r => r.rain },
  { id: 'eye', icon: '🚁', en: 'Eye in the Sky', ta: 'வானத்தில் கண்', how: 'Spot Kumar with the recon drone', test: r => r.droneSeen },
  { id: 'gentle', icon: '🤝', en: 'Gentle Hands', ta: 'மென்மையான கை', how: 'No knockdowns, no crashes', test: r => r.knockdowns === 0 && r.damage === 0 },
];

// Returns { earned: [badge], fresh: Set(id) } and saves new ones.
export function awardBadges(r) {
  const have = store.get('badges', {}), earned = BADGES.filter(b => b.test(r)), fresh = new Set();
  for (const b of earned) if (!have[b.id]) { have[b.id] = Date.now(); fresh.add(b.id); }
  store.set('badges', have);
  return { earned, fresh };
}
export const badgeCount = () => Object.keys(store.get('badges', {})).filter(id => BADGES.some(b => b.id === id)).length;
