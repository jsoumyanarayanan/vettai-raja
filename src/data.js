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
  enclosure: { x: 470, z: -120, r: 28 },           // Raja's home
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
  ],
};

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
    'FWD: Idhu puli illa, Raja costume-la oru paiyan reel edukkuraan. Wake up.',
    'FWD: Good morning 🌞 Puli-um oru uyir dhaan. Be safe. 🙏',
    'FWD: Puli bus-la ticket illama poyiduchu. Conductor shock. (Fake fwd, nambadheenga!)',
  ],
  civ: [
    'Bro, en bike-a eduthuttu poreenga-naa, petrol potrunga at least!',
    'Sir, indha bus Vandalur stop varaikum dhaan. Puli stop-la nirutha mudiyaadhu!',
    'Kutti Raja-va adikaatheenga! Avan nalla paiyan!',
    'Machan, reel edu, reel edu! Puli + officer collab!',
    'Passengers kindly note, tiger is not allowed on platform number two.',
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
  { id: 'P', title: 'Day One, Da', area: 'Zoo Gate', brief: 'Training day. Raja is half asleep near the gate. Learn to track, dart and net.', player: [40, 5], tiger: [130, -40], time: 'noon', rain: 0, timer: 300, tutorial: true, dose0: 0.68, panic: false, traffic: 0.3 },
  { id: 'M1', title: 'Gate Open, Puli Out', area: 'Zoo → Reserve Forest', brief: 'Raja kanavula vadai paathu thookathula nadandhu poyitaan. Find him in the scrub. Use the drone.', player: [55, 10], tiger: [480, -60], time: 'dusk', rain: 0, timer: 360, traffic: 0.6 },
  { id: 'M2', title: 'Otteri Swim Club', area: 'Otteri Lake', brief: 'Raja is cooling off in Otteri. Bait him to the bank and dart him there.', player: [120, -120], tiger: [240, -200], time: 'dawn', rain: 0, timer: 360, swim: true, traffic: 0.5 },
  { id: 'M3', title: 'GST Road Rush Hour', area: 'GST Road + Station', brief: 'Raja is on GST Road at peak hour. Grab an auto, keep panic under 3 stars.', player: [-10, -120], tiger: [10, -300], time: 'noon', rain: 0, timer: 360, traffic: 2, train: true, startVehicle: 'auto' },
  { id: 'M4', title: 'Last Bus to KCBT', area: 'Kilambakkam Bus Terminus', brief: 'Raja is hiding between the bus bays. Huge crowd. Every miss is risky.', player: [-60, 330], tiger: [-250, 430], time: 'dusk', rain: 0, timer: 360, crowd: 2.2, maxCivHits: 3, traffic: 1.2 },
  { id: 'M5', title: 'Monsoon Night Hunt', area: 'Kelambakkam Rd + Forest', brief: 'Heavy rain, no drone. Follow pugmarks with your torch. Lightning helps.', player: [200, -440], tiger: [420, -320], time: 'night', rain: 1, timer: 420, noDrone: true, traffic: 0.4, startVehicle: 'jeep' },
  { id: 'M6', title: 'ORR Final Chase', area: 'ORR → Perungalathur', brief: 'Raja is heading for Perungalathur. Stop him before he crosses the city edge.', player: [-120, -380], tiger: [-300, -470], time: 'noon', rain: 0, timer: 360, escape: [20, -660], reporterStart: true, traffic: 1.2, startVehicle: 'bus' },
];
