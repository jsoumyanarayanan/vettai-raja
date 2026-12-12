# 🐯 Kumar Escape: Vandalur Tiger Hunt

A GTA-style, low-poly 3D open-world browser game set in Vandalur, Chennai. Kumar, a fictional tiger, slips out of the zoo after smelling biryani. You play rookie forest guard Vetri: track his pugmarks, borrow autos and buses, keep city panic down, put him to sleep with darts, net him and get him home safely.

**A fictional game.** All characters are made up and no tiger is ever harmed. If you ever see a real wild animal, keep away and follow forest department advice.

## Play
- Mobile: left thumb joystick, DART / BAIT·NET / ENTER / DRONE buttons. Landscape works best.
- Desktop: WASD, Shift sprint, drag or double-click to look, Space dart, F net/bait, E vehicle, Q drone, H horn, R reload, M map, P pause.

## What's in it
- A compressed (~1.4 km) map of Vandalur with the real layout: GST Road, the zoo gate, Otteri Lake, the rail line and Vandalur station, Vandalur junction with the ORR and Kelambakkam Road, Kilambakkam bus terminus, Crescent campus, Perungalathur and Mudichur.
- A tiger AI with 7 states (roam, stalk, hide, flee, fake-charge, drowsy, captured). It reacts to sight, noise, horns, torches and bait, and it swims in Otteri.
- An inverted wanted level: city PANIC stars bring WhatsApp forwards, the Breaking Bala TV van, police roadblocks, traffic jams, then a 20-second fail countdown.
- Left-hand traffic AI, borrowable autos, bikes, taxis, a forest jeep and buses, with arcade driving. Buses smash roadblocks.
- A prologue, 6 missions (dusk forest, lake, rush hour with trains, a KCBT crowd, a monsoon night with lightning, the ORR chase) and a **Daily Tiger Hunt** with a shared IST seed and 2 random modifiers.
- Viral loop: a "PULI TIMES" capture card (1080×1350) with an auto-generated headline and a GAME · FICTION watermark, Web Share to WhatsApp/Instagram, a challenge link (`?seed=…&t=…&n=…`), a daily streak and a local leaderboard.
- Everything is procedural: no asset files, and all audio is synthesised with WebAudio. It ships as one self-contained `index.html`.

## v2 (10 Dec 2026)
- **Characters:** Officer Vetri is a smooth skinned human with a real skeleton (procedural walk, run, aim, idle and stumble) and a carried dart rifle. Kumar is a sculpted skinned tiger with a procedural Bengal stripe atlas, layered shell fur, whiskers, amber eyes and a quadruped gait engine (walk, trot, rotary gallop, stalk crouch, roar, drowsy stagger, lying down). Both are built in code (`src/rig.js`, `src/ranger.js`, `src/tigermodel.js`), so there are no third-party asset licences.
- **Never out of energy:** unlimited sprint, and charges only cause a short stumble.
- **Vehicles on call:** the 🚙 button (or V) drops a ranger jeep or bike beside you every 20 s. You can borrow any vehicle from 7 m away.
- **Lots of kit:** 34 🧰 Forest Dept supply crates (darts, nets, bait, tools), and a backup drone supply drop the moment you first spot Kumar. Tools: 📷 camera traps, 🪤 cage traps (bait inside: if he eats it, he's caught), 🎆 flares, 🌡️ thermal goggles, 📢 megaphone (keys 1–5).
- **Search-week atmosphere** drawn from the verified scene around Vandalur in early December 2026 and kept fictional: thermal drones overhead, field teams with torches, camera traps on trees, baited cages, the closed zoo gate, a vet unit, TV vans, police barricades on forest-edge roads, a KCBT diversion board, public safety boards (call 112), quieter roads after dark, and Sabarimala pilgrims in the crowd.
- **Live map (done):** `src/osm-map.js` holds real OpenStreetMap data fetched on 10 Dec 2026 through the OSM API (9 tiles around the zoo): 504 roads, the rail line, 106 mapped buildings plus road-aligned infill, 11 water bodies including Otteri Lake, the real zoo boundary, and real anchors (Vandalur station, KCBT, BS Abdur Rahman University, the Bengal tiger enclosure, Vandalur Flyover).
- **Live map pipeline:** `bash tools/fetch-osm.sh` downloads real OpenStreetMap data for about 3 km around the zoo (roads, rail, building footprints, lakes, forest, zoo boundary, station, bus terminus). It writes `src/osm-map.js`, and the next build uses it automatically. Missions are anchored to landmarks, so they work on the real map. It needs network access to overpass-api.de. Map data © OpenStreetMap contributors, ODbL.

## v3: Cordon Breaker and the real operation (10 Dec 2026)
- **Mission 7, Cordon Breaker:** police and CRPF seal the real zoo boundary with patrolling guards, searchlight towers, CCTV and thermal drones, plus a heavy checkpoint at the gate. Sneak (C / 🤫) through scrub cover and darkness, and lob 🧨 firecrackers (key 6) to pull guards away. Red view cones on the minimap and a stealth meter show who can see you. If you're spotted up close you're escorted out (nobody is hurt). Get inside tiger territory, then find and net Kumar. In-game note: never cross a real cordon.
- **The real operation, from this week's verified news (kept fictional):** CRPF posts behind sandbags, a Nilgiris capture team, a university drone team, five vet darting units, kumki elephants with mahouts, sniffer-dog units, trap cages with tethered goats (empty for days), an armed patrol jeep on the forest-edge road, the evening no-travel advisory, loudspeaker announcements, 112, and a court order to capture alive, all in the radio chatter.
- **Real escaped-tiger behaviour:** Kumar limps on an injured foreleg (no full gallop, uneven gait, quicker to bluff-charge when cornered). Thirst sends him to the nearest real water body, where you'll see him drinking, especially in the midday heat. He rests in dense shade at noon, steers clear of searchlights and guard posts, and gets hungrier over time, which widens the bait lure radius. The HUD shows limping, thirsty, hungry and drinking states when he's in sight.

## v4: air and recon gear
- 🪂 **Parachute drop** (key 7): a heli lift to ~90 m, then a steerable glide. Pull back to float. It flies over the cordon, but thermal drones and searchlight beams can still catch the canopy.
- 🚁 **Personal recon drone** (key 8): fly it with the stick from its own camera. It spots Kumar within 45 m (thermal at night sees through canopy) and drops bait with DART. 60 s battery, 450 m range.
- 📡 **GPS tracker dart** (key 9): tag Kumar and he stays live on the map.
- 💨 **Smoke grenade** (key 0): guards and cameras can't see into it for about 14 s.
- Nets now reach 12 m. Supply crates carry the new gear. Cordon Breaker gives an extra parachute and smoke.

## v5: momentum, relevant chatter, lockdown streets
- **Momentum running:** Vetri starts at a walk and builds to a run over about 2 s. Holding sprint takes him to a full 9 m/s after about 3.5 s. Hard turns and stops bleed the momentum, and braking is quicker than speeding up.
- **Chatter that fits:** no ambient line repeats in a run, and categories cycle through shuffled bags (also across restarts). Tips come from the control room, residents on terraces, camera traps, CRPF posts and watchmen, and they name where Kumar actually is. Tea-stall talk plays only at the stall, auto talk only in an auto, and fake forwards only once panic rises. Field hints explain his real behaviour. Loudspeaker and radio calls are spaced 45–75 s apart.
- **Lockdown streets:** no civilian traffic. Only police cars, forest jeeps, vet units and CRPF trucks patrol. Residents stay indoors near the zoo and forest, with a few in town. M3 becomes "GST Road Lockdown" and M4 "Empty Terminus".

## v6: Maps-style controls and the viral UI pass
- **Controls fixed.** The stick direction is locked to the camera angle from when you start pushing, so the camera easing in behind Vetri can no longer spin him in circles. Turning is smoothed: tight at a walk, wider arcs at a sprint. The camera only swings in behind while you push forward.
- **Route guidance like Google Maps.** A* over a walkability grid (8 m cells) picks a path around buildings and water to the objective, Kumar's freshest trace, or the nearest supply crate. It shows as a blue lane with flowing chevrons, a green turn banner (arrow, distance, label) and a heading-up minimap with the route. Route assist (menu, 🧭) bends you gently along the lane when you are roughly on it.
- **The 10 UI upgrades:**
  1. An auto-recorded 9:16 capture clip to share.
  2. One-tap PLAY with a skippable intro swoop.
  3. A 🧰 radial tool wheel that slows time (X on desktop).
  4. Brighter moonlight, a glowing tiger at night, and a white-hot thermal view.
  5. KUMAR-CAM picture-in-picture.
  6. Comic speech bubbles over nearby speakers, with voice blips.
  7. A ghost rival replaying the challenger's route from the link.
  8. A Tamil/English toggle for menus and HUD.
  9. Slow-mo on a full dose, a drone cutaway at capture, and shake on a charge.
  10. 12 collectable badges on the result screen and share card.

## v8: Operation Kumar (endless campaign)
- **PLAY = endless episodes.** Each episode gets a real Vandalur place (a shuffled deck of 12), a time of day and 1–3 twists that escalate: monsoon, night, drone grounded, adrenaline Kumar, TV van, convoy traffic, onlookers, only 8 darts, one net, city-edge breakout, race against time, lake swimmer. Every 5th episode is a boss night; every 7th is a Cordon Breaker stealth episode.
- **Drama before every episode** (`src/cinema.js`): a newspaper recap with your own capture photo, PULI TV breaking news, a press meet with reporter Q&A, a CCTV clip, the residents' WhatsApp group, and the superior's order (URGENT stamp) that briefs the rules. The text remembers the last episode.
- **Escape in front of you:** some episodes open in 3D with Kumar breaking out of his transport cage right in front of the ranger.
- **Never ends:** a win counts down into the next episode; a fail retries the same episode. Rank rises every 3 episodes. The daily rescue moved to its own menu button.
- **Your name:** first launch asks for the player's name; it replaces "Vetri" in every line, order and headline.

## v9: parkour, real tiger aggression, awards
- **Parkour (inspired by Vector's moves):** run into a low obstacle for a speed, kong, lazy, dash, monkey, kash, reverse or double-kong vault. At a sprint you may get a front flip, side flip or screwdriver. Run into a compound wall for a wall climb › cat leap › roll. JUMP (or J) hops or flips on open ground. Trick names, style points and combos show on screen, and you can't be hit mid-trick, so a vault dodges a charge.
- **Water:** rangers can wade and swim (slowly). Darts work on a swimming tiger at reduced effect. Kumar leaves the water after cooling off, and a sedated Kumar swims to the bank and lies down there.
- **Tiger realism:** a lower-carried smaller head, a shoulder hump and deep chest, thick forelegs and heavy paws, a Bengal palette with narrow, broken, double-looped stripes, a short coat with rim light, ears that pin back, and fangs.
- **Behaviour:** an agitation level (hunger, injury, closeness, darts, traffic) drives a snarl warning, then a pre-charge crouch and rump wiggle, then a bluff charge (stops short, roar, air swipe) or a real charge (paw strike). The tail lashes when he is angry.
- **Award ceremony** after every successful hunt: a medal (Valour Medal, Forest Star, Night Hunter Shield, Ghost of Vandalur, Traceur Pin, Marksman Badge) with a press note. In the campaign it also gives a reward for the next episode (+6 darts, a jeep, +60 s, thermals, a drone).
- Drama intros are about a third shorter, and the next episode starts after 6 s.

## v10: ranger body animation
- **Firing positions:** stand and shoot on the move. When standing still with Kumar more than 12 m away, the ranger kneels on the right knee. When sneaking, he goes prone with elbows planted. Every shot kicks the shoulders back, then the left hand works the bolt. Reloading dips the rifle, reaches to the belt pouch, loads and slaps it home.
- **Parkour bodies:** hand-over-hand wall climbs, a mantle over the top, a cat-leap drop with a roll, kong dives with tucked legs, side vaults with one hand down, feet-first dash vaults, and tucked flips.
- **Parachute:** hands on the steering toggles, pulling the turning side. He flares and bends his knees for the landing, then does a landing roll.
- **Vehicles:** the forest jeep now has an open cab. He grabs the frame, steps up and swings into the right-hand driver's seat, sits with hands on the wheel and leans into turns, then swings out and steps down. He rides the bike astride. In closed vehicles you see him climb in.
- **Also:** a one-armed swim stroke with the rifle held clear of the water, a drone-pilot stance holding the controller, kneeling to set bait, and a fall that ends with him getting back up.
- Fix: the ranger was drawn at ground level during parachute glides and parkour arcs, and at full height while swimming.

## v11: tour, smart tips, living world
- **Fix:** tapping "Episode N in Xs" no longer lets the countdown start a second intro on top (the "previous newspaper after the flash news" bug).
- **Rewards you can see:** a green "Reward credited" banner at episode start shows the change, e.g. thermal goggles 2 → 4, and the kit button pulses.
- **How-to-play tour** on first launch: it highlights each control and says what it does and when to use it, including all ten kit tools. Replay it from Pause → How to play.
- **Smart tips:** one suggestion at the right moment, for example a firecracker when a guard blocks you, smoke when the alert bar climbs, thermals when you've lost Kumar, a flare when he nears people, or calling a jeep when the route is long. Each has a one-tap Use button. Tips are spaced at least 40 s apart and stop once you've used that tool twice.
- **Living world:** detailed ground, grass that sways around you (thick in the zoo and forest, sparse in town), a sky with sun glow, stars at night, dust in daylight, fireflies after dark.
- **Map:** the minimap now draws every real lake and pond plus the same houses that stand in the world. The route chip sits below the minimap on phones instead of covering it.

## v12: real-world look, first-sighting cinematic
- **Matched to the satellite view** of Vandalur: the zoo and reserve forest are now woodland, with round dark tree crowns (about 40 to 60% cover, as the satellite shows) over tan laterite earth with shaded patches. Crowns near the camera dissolve so the forest never blocks your view. The town west of GST Road has packed rooftops instead of scattered houses.
- **First sighting:** a beat of slow motion, letterbox bars, the camera swings onto Kumar with a tighter lens, and a title card shows his distance and a tip.
- Low-end phones get simpler tree crowns and a smaller forest ring.

## v13: Kumar (T37), full darts, point-to-drive, clean controls, tactical net
- The tiger is now **Kumar (T37)**, his social-media nickname, instead of the old cartoon name. The disclaimer says the game is inspired by the Dec 2026 search and that everything in it is fiction. Old saves move to the new name automatically.
- **Full darts every episode** (36). The random "only 8 darts" twist is gone.
- **Jeep on phones:** point the stick where you want to go and the jeep turns that way and holds it. Pull straight back to brake and reverse. The jeep can also turn while pulling away.
- **Controls:** actions in one cluster on the right (DART, JUMP, BAIT/NET, ENTER), utilities in one labelled bar at the bottom (Reload, Sneak/Horn, Scan, Jeep, Tools), subtitles above the bar. Tapping the minimap opens the big map and no longer starts the joystick.
- **Tactical net:** within 12 m, NET tangles an awake Kumar for 4–5 s, and darts hit 1.5× harder while he's caught. It's wasted on a charging tiger. A smart tip teaches it.

## v14: upright phone layout
- **Portrait play:** the controls rearrange so nothing overlaps. Map and pause sit at the top, the action cluster bottom-right, the labelled bar along the bottom, and subtitles and hints in their own space. The "rotate to landscape" note shows at the top and fades after a few seconds.
- **Tips never block the screen:** a tip is a slim strip that closes itself after 6–8 seconds of real time, even if the game is paused or the run ends. Taps pass through it to the game, and only its Use and ✕ buttons catch touches.

## Develop
```bash
npm install
npm run dev      # local dev server
npm run build    # dist/index.html (single file)
```
Add `?debug=1` to expose `window.__game` for QA scripts.

## Credits
Three.js (MIT). Code conventions use the Ponytail skill (`AGENTS.md`). `graphify update src` rebuilds the code knowledge graph.
