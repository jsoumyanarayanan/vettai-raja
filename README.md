# 🐯 Kutti Raja Escape: Vandalur Tiger Hunt

A GTA-style, low-poly 3D open-world browser game set in Vandalur, Chennai. Kutti Raja, a fictional tiger, slips out of the zoo after smelling biryani. You play rookie forest guard Vetri: track his pugmarks, borrow autos and buses, keep city panic down, put him to sleep with darts, net him and get him home safely.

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

## Develop
```bash
npm install
npm run dev      # local dev server
npm run build    # dist/index.html (single file)
```
Add `?debug=1` to expose `window.__game` for QA scripts.

## Credits
Three.js (MIT). Code conventions use the Ponytail skill (`AGENTS.md`). `graphify update src` rebuilds the code knowledge graph.
