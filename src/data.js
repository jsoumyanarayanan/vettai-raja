// Map layout, missions and all Tanglish content. Units are metres; +x east, -z north.
// The map is a compressed (~1.4 km) but topologically faithful Vandalur:
// GST Road spine, zoo east of it, rail + station west, junction/ORR north, KCBT + Crescent south.

export const MAP = {
  half: 700,
  roads: [
    { id: 'gst', name: 'GST Road (NH32)', width: 18, kind: 'highway', traffic: 1, pts: [[30, -700], [15, -400], [5, -150], [0, 100], [-10, 350], [-30, 700]] },
    { id: 'vkr', name: 'Vandalur–Kelambakkam Rd', width: 11, kind: 'arterial', traffic: 0.6, pts: [[15, -400], [200, -430], [450, -420], [700, -470]] },
    { id: 'orr', name: 'Outer Ring Road', width: 20, kind: 'highway', traffic: 0.8, pts: [[15, -400], [-150, -450], [-400, -470], [-700, -520]] },
    { id: 'mud', name: 'Mudichur Rd', width: 9, kind: 'arterial', traffic: 0.4, pts: [[-150, -450], [-260, -560], [-420, -700]] },
    { id: 'kcbt', name: 'KCBT Approach', width: 12, kind: 'arterial', traffic: 0.7, pts: [[-10, 350], [-120, 360], [-200, 380]] },
    { id: 'cres', name: 'Crescent Rd', width: 7, kind: 'local', traffic: 0.2, pts: [[-6, 430], [90, 430], [200, 440]] },
    { id: 'gate', name: 'Zoo Gate Rd', width: 8, kind: 'local', traffic: 0, pts: [[0, 0], [70, 0]] },
    { id: 'loop', name: 'Zoo Battery-car Loop', width: 6, kind: 'path', traffic: 0, pts: [[70, 0], [150, -60], [200, -110], [330, -200], [460, -230], [540, -140], [520, 40], [400, 160], [250, 180], [130, 80], [70, 0]] },
    { id: 'west', name: 'Station Rd', width: 7, kind: 'local', traffic: 0.3, pts: [[15, -400], [-60, -330], [-180, -300], [-300, -200], [-320, 100], [-220, 300], [-120, 360]] },
    { id: 'south', name: 'Urapakkam Rd', width: 9, kind: 'arterial', traffic: 0.4, pts: [[-10, 350], [150, 560], [300, 700]] },
  ],
  rail: [[-40, -700], [-55, -400], [-65, -150], [-70, 100], [-80, 350], [-100, 700]],
  zoo: { x0: 70, x1: 660, z0: -380, z1: 300 },
  lake: { x: 230, z: -200, rx: 95, rz: 55, name: 'Otteri Lake' },
  enclosure: { x: 470, z: -120, r: 28 },           // Kumar's home (replaced by applyOSM on the live map)
  landmarks: [
    { id: 'gate', name: 'Zoo Main Gate', x: 70, z: 0 },
    { id: 'station', name: 'Vandalur Station', x: -75, z: -380 },
    { id: 'junction', name: 'Vandalur Junction', x: 15, z: -400 },
    { id: 'kcbt', name: 'Kilambakkam Bus Terminus', x: -240, z: 420 },
    { id: 'crescent', name: 'College Campus', x: 140, z: 480 },
    { id: 'perungalathur', name: 'Perungalathur', x: 20, z: -640 },
    { id: 'mudichur', name: 'Mudichur', x: -400, z: -640 },
    { id: 'teakadai', name: 'Selvam Tea Kadai', x: -22, z: 28 },
    { id: 'temple', name: 'Amman Kovil', x: -150, z: -250 },
    { id: 'lake', name: 'Otteri Lake', x: 230, z: -200 },
    { id: 'urapakkam', name: 'Urapakkam', x: 250, z: 650 },
    { id: 'enclosure', name: 'Tiger Enclosure', x: 470, z: -120 },
  ],
};

// Live map: when tools/fetch-osm.sh has produced src/osm-map.js, real OpenStreetMap geometry replaces the sketch above.
const OSM = Object.values(import.meta.glob('./osm-map.js', { eager: true }))[0]?.OSM;
if (OSM) applyOSM(OSM);
function applyOSM(o) {
  MAP.live = true; MAP.half = o.half; MAP.roads = o.roads; if (o.rail) MAP.rail = o.rail;
  MAP.buildings = o.buildings; MAP.green = o.green; MAP.waterPolys = o.water; MAP.source = o.source;
  const bbox = p => { const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
  if (o.zoo) { MAP.zoo = bbox(o.zoo); MAP.zooPoly = o.zoo; }
  const Z = MAP.zoo, zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2];
  // Otteri: the largest water body inside the zoo box.
  const lakes = o.water.map(p => ({ p, b: bbox(p) })).filter(w => w.b.x0 >= Z.x0 - 50 && w.b.x1 <= Z.x1 + 50 && w.b.z0 >= Z.z0 - 50 && w.b.z1 <= Z.z1 + 50)
    .sort((a, b) => (b.b.x1 - b.b.x0) * (b.b.z1 - b.b.z0) - (a.b.x1 - a.b.x0) * (a.b.z1 - a.b.z0));
  if (lakes[0]) { const b = lakes[0].b; MAP.lake = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, rx: (b.x1 - b.x0) / 2, rz: (b.z1 - b.z0) / 2, name: 'Otteri Lake' }; MAP.lakePoly = lakes[0].p; }
  // Gate: the zoo boundary point nearest the main highway (GST Road).
  const hw = o.roads.filter(r => r.kind === 'highway');
  let gate = [Z.x0, zc[1]], best = Infinity;
  for (const q of MAP.zooPoly || []) for (const r of hw) for (const p of r.pts) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; gate = q; } }
  const away = Math.atan2(gate[0] - zc[0], gate[1] - zc[1]);
  const north = hw.flatMap(r => r.pts).sort((a, b) => a[1] - b[1])[0] || [0, -o.half];
  const set = (id, x, z, name) => { const l = MAP.landmarks.find(l => l.id === id); if (l) Object.assign(l, { x, z }, name ? { name } : {}); };
  set('gate', gate[0], gate[1]);
  set('teakadai', gate[0] + Math.sin(away) * 45, gate[1] + Math.cos(away) * 45);
  set('lake', MAP.lake.x, MAP.lake.z);
  set('enclosure', zc[0] + (Z.x1 - Z.x0) * 0.2, zc[1]); MAP.enclosure = { x: zc[0] + (Z.x1 - Z.x0) * 0.2, z: zc[1], r: 28 };
  set('perungalathur', north[0], north[1] + 40);
  for (const l of o.landmarks) set(l.id, l.x, l.z, l.name);
  const enc = MAP.landmarks.find(l => l.id === 'enclosure'); MAP.enclosure = { x: enc.x, z: enc.z, r: 28 };
  const fly = o.roads.find(r => /flyover/i.test(r.name)); const st = MAP.landmarks.find(l => l.id === 'station');
  if (fly) set('junction', fly.pts[0][0], fly.pts[0][1]); else set('junction', st.x + 60, st.z);
  // Places off the data: Mudichur lies west on the Walajabad road, Urapakkam south of KCBT.
  const wal = o.roads.find(r => /walajabad/i.test(r.name)); if (wal) { const p = wal.pts.reduce((a, b) => (b[0] < a[0] ? b : a)); set('mudichur', p[0] + 60, p[1]); }
  const kc = MAP.landmarks.find(l => l.id === 'kcbt'); set('urapakkam', kc.x - 250, kc.z + 400);
}
// Positions are written relative to landmarks so missions work on both the sketch and the live map.
export const at = (id, dx = 0, dz = 0) => { const l = MAP.landmarks.find(l => l.id === id); return [l.x + dx, l.z + dz]; };

export const DIALOGUE = {
  auto: [
    'Sir, meter podala, puli-kku free ride-aa?',
    'Enna sir, en auto-va eduthukureenga? EMI innum 6 month irukku!',
    'Left-la ponga sir, puli right-la pochu. Naan paathen, sathiyama!',
    'Sir, puli GST-la right eduthuchu. Enakku shortcut theriyum, pidinga!',
    'Sir, horn adikaatheenga, puli kovam aagum.',
    'Auto-la scratch vandha neenga dhaan pay pannanum, sollitten!',
  ],
  tea: [
    'Oru tea, oru bun, oru tranquilizer, sir?',
    'Puli inga vandhuchu, rendu vadai eduthuttu pochu. Bill yaaru kudupa?',
    'Sir, tea saapdunga first. Puli enga oda poguthu, Vandalur dhaan.',
    'En kadai-la WiFi illa, aana puli news fresh-aa irukku!',
    'Strong tea vechirukken, puli-kku illa, ungalukku!',
  ],
  reporter: [
    'BREAKING: Vandalur-la puli! Rookie officer kaila oru gun, kanla bayam!',
    'Sir, oru byte kudunga! Puli unga kitta enna sonnuchu?',
    'Live from GST Road: traffic jam-ku kaaranam puli-aa illa bus-aa?',
    'Exclusive: Puli-kku Instagram account irukka? Investigation continues!',
    'Sir, camera-va paarunga! Puli-ya illa, ENNA paarunga!',
    "Next 10 minutes: 'Puli vs Officer'. Stay tuned!",
  ],
  boss: [
    'Vetri! Puli-ya pidi, Twitter-la trending aagaama!',
    'Moonu dart, oru net. Adhukku mela waste panna salary-la cut!',
    'Civilians safe-aa irukanum. Puli-um safe-aa irukanum. Nee… paathukalam.',
    'Panic level paaru da! Head office-la irundhu phone mela phone!',
    'Pugmark paaru. Fresh-aa irundha orange. Unga career maadhiri illa.',
    'Rain vandhuduchu. Drone pochu. Kannu dhaan unga drone ippo.',
  ],
  fwd: [
    'FWD: Puli ippo IT company-la join pannidichu, WFH dhaan. Pls share to 10 groups. NASA confirmed.',
    'FWD: Puli-kku turmeric water kudutha calm aayidum. Proven by my uncle.',
    'FWD: Puli-kku filter coffee romba pidikkum. Strong-aa podunga, weak coffee-ku varaadhu.',
    'FWD: Idhu puli illa, Kumar costume-la oru paiyan reel edukkuraan. Wake up.',
    'FWD: Good morning 🌞 Puli-um oru uyir dhaan. Be safe. 🙏',
    'FWD: Puli bus-la ticket illama poyiduchu. Conductor shock. (Fake fwd, nambadheenga!)',
  ],
  civ: [
    'Bro, en bike-a eduthuttu poreenga-naa, petrol potrunga at least!',
    'Sir, indha bus Vandalur stop varaikum dhaan. Puli stop-la nirutha mudiyaadhu!',
    'Kumar-va adikaatheenga! Avan nalla paiyan!',
    'Machan, reel edu, reel edu! Puli + officer collab!',
    'Passengers kindly note, tiger is not allowed on platform number two.',
  ],
  start: [
    'Vetri, ellarum thedi thedi tired. Nee dhaan ippo. Mella, kavanama.',
    'Day after day, cage kaali. Avan pazhakkam unakku dhaan theriyum. Po.',
    'Roads ellaam kaali. Police, CRPF mattum dhaan. Nee mattum dhaan avana pidikkura chance.',
    'Avan pasiyila, thaagathula, kaal valiyila irukkaan. Bayamuruthaadha, mella neragu.',
    'Court order: uyiroda pidikkanum. Dart, net, porumai. Adhu dhaan namma tools.',
  ],
  hint: [
    'Pugmarks follow pannu. Fresh-aa irundha orange, pazhasu-na brown.',
    'Avanukku kaal adi pattirukku. Romba dhooram oda maattaan, nizhal-la padutthiruppaan.',
    'Thaagam vandha lake pakkam varuvaan. Thanni kitta wait pannu.',
    'Pasi adhigamaana bait-ku varuvaan. Bait vechu thalli nillu.',
    'Drone vidu, illa tracker dart podu. Kannu mattum podhaadhu.',
    'Madhiyam veyil-la adarndha pudhar-la thoonguvaan. Mella po.',
  ],
  trip: ['Aiyo, odum podhu slipper pochu!', 'Kaai-kari bag ellaam keezha! Naan OK sir.', 'Puli illa sir, naan dhaan vazhukki vizhunden!'],
  raja: [
    'Naan summa walk ponen. Ellarum ivlo drama-va?',
    'Biryani smell vandhuchu, adhaan veliya vandhen.',
    'Zzz… next time Otteri-la boat-la varen.',
    'Auto-la free ride kedaikum-nu sonnanga…',
    'Tea kadai vadai semma. 5 stars.',
  ],
  hijack: {
    auto: 'Auto anna: "Sir, official duty-aa? Seri, aana meter on!"',
    bike: 'Bike bro: "Petrol reserve-la irukku bro, paathu!"',
    car: 'Taxi driver: "Sir, rating 5 star kudunga!"',
    jeep: 'Ranger jeep ready. Beacon ON!',
    bus: 'Conductor: "Sir, bus-a eduthuteenga-naa depot-la naan enna solradhu?!"',
    bigbus: 'Driver: "Sir, idhu Madurai bus, Vandalur illa! Passengers-ku yaar badhil solradhu?"',
    police: 'Constable: "Ranger-aa sir? Seri, vandi edunga. Beacon on pannunga!"',
    vet: 'Vet: "Darts, ketamine kit pin seat-la irukku. Paathu ottunga!"',
    crpf: 'CRPF jawan: "Sir, truck heavy. Slow-aa thirumbunga."',
  },
};

// Headline generator slots, chosen by run events.
export const HEADLINE = {
  verbs: ['SPOTTED NEAR', 'TAKES A NAP NEAR', 'TRIES VADAI NEAR', 'GOES SIGHTSEEING NEAR', 'HOLDS PRESS MEET NEAR', 'DOES MORNING WALK NEAR', 'CAUSES TRAFFIC SNARL NEAR', 'VISITS'],
  places: { gst: 'GST ROAD', lake: 'OTTERI LAKE', kcbt: 'KCBT', station: 'VANDALUR STATION', zoo: 'THE ZOO', orr: 'ORR', teakadai: 'SELVAM TEA KADAI', forest: 'THE RESERVE FOREST', perungalathur: 'PERUNGALATHUR', crescent: 'COLLEGE CAMPUS', scrub: 'THE SCRUB' },
  outcomes: {
    S: ['ROOKIE OFFICER WRAPS IT UP BEFORE TEA COOLS', 'OFFICER VETRI NOW TRENDING #1', 'RANGER MURUGESAN SMILES FOR FIRST TIME SINCE 2009'],
    A: ['OFFICER CATCHES HIM, SKIPS LUNCH', 'CITY RELIEVED, TEA SALES UP 300%', 'RAJA BACK HOME, DEMANDS BIRYANI'],
    B: ['OFFICER GETS HIM AFTER LONG DAY', 'WHATSAPP UNCLES DECLARE VICTORY', 'TRAFFIC FINALLY MOVES'],
    C: ['OFFICER GETS HIM EVENTUALLY, BOSS ORDERS 40-PAGE REPORT', 'BREAKING BALA CALLS IT "MIXED RESULT"', 'AUTO ANNA STILL WAITING FOR FARE'],
  },
  extras: { bus: 'CHASED IN CITY BUS', auto: 'AUTO ANNA DRIVES CHASE', swim: 'AFTER OTTERI SWIM', rain: 'IN MONSOON RAIN', night: 'AT MIDNIGHT', perfect: 'WITH JUST 3 DARTS' },
};

export const FACTS = [
  'India is home to about three-quarters of the world\'s wild tigers. Respect the stripes.',
  'Real tiger rescues use vets, tranquilisers and a lot of patience. Never approach a wild animal.',
  'Real wildlife emergency? Stay indoors, keep away and call 112.',
  'Tigers are mostly active at dawn and dusk. In this game too.',
  'A tiger\'s stripes are unique, like fingerprints. Rangers identify them with camera traps.',
];

// Missions. Twists are driven by these flags inside game.js.
export const MISSIONS = [
  { id: 'P', title: 'Day One, Da', area: 'Zoo Gate', brief: 'Training day. Kumar is half asleep near the gate. Learn to track, dart and net.', player: at('gate', -30, 5), tiger: at('gate', 60, -40), time: 'noon', rain: 0, timer: 300, tutorial: true, dose0: 0.68, panic: false, traffic: 0.3 },
  { id: 'M1', title: 'Gate Open, Puli Out', area: 'Zoo → Reserve Forest', brief: 'Kumar kanavula vadai paathu thookathula nadandhu poyitaan. Find him in the scrub. Use the drone.', player: at('gate', -15, 10), tiger: at('enclosure', 10, 60), time: 'dusk', rain: 0, timer: 360, traffic: 0.6 },
  { id: 'M2', title: 'Otteri Swim Club', area: 'Otteri Lake', brief: 'Kumar is cooling off in Otteri. Bait him to the bank and dart him there.', player: at('lake', -110, 80), tiger: at('lake', 10, 0), time: 'dawn', rain: 0, timer: 360, swim: true, traffic: 0.5 },
  { id: 'M3', title: 'GST Road Lockdown', area: 'GST Road + Station', brief: 'GST Road is sealed and empty. Kumar crossed it near the station. Only police and CRPF vehicles move. A stranded auto is your ride.', player: at('gate', -80, -120), tiger: at('junction', -5, 100), time: 'noon', rain: 0, timer: 360, traffic: 2, train: true, startVehicle: 'auto' },
  { id: 'M4', title: 'Empty Terminus', area: 'Kilambakkam Bus Terminus', brief: 'Services are suspended and KCBT is nearly empty. Kumar is hiding between the parked buses, near a few stranded passengers. Every miss is risky.', player: at('kcbt', 180, -90), tiger: at('kcbt', -10, 10), time: 'dusk', rain: 0, timer: 360, crowd: 1, maxCivHits: 3, traffic: 0.5 },
  { id: 'M5', title: 'Monsoon Night Hunt', area: 'Kelambakkam Rd + Forest', brief: 'Heavy rain, no drone. Follow pugmarks with your torch. Lightning helps.', player: at('junction', 185, -40), tiger: at('enclosure', -50, -200), time: 'night', rain: 1, timer: 420, noDrone: true, traffic: 0.4, startVehicle: 'jeep' },
  { id: 'M6', title: 'ORR Final Chase', area: 'ORR → Perungalathur', brief: 'Kumar is heading for Perungalathur. Stop him before he crosses the city edge.', player: at('junction', -135, 20), tiger: at('junction', -315, -70), time: 'noon', rain: 0, timer: 360, escape: at('perungalathur', 0, -20), reporterStart: true, traffic: 1.2, startVehicle: 'bus' },
  { id: 'M7', title: 'Cordon Breaker', area: 'Zoo perimeter · night', brief: "HQ took you off the case and sealed the zoo: police checkpoints, searchlight towers, CCTV and thermal drones all round the wall. Kumar is stressed and you know his habits. Slip through the cordon unseen, get into tiger territory and bring him in quietly. (Game only: in real life never cross a police or forest cordon.)", player: at('crescent', 0, 0), tiger: at('enclosure', 0, 0), time: 'night', rain: 0, timer: 600, cordon: true, noDrone: true, traffic: 0.3 },
];
