<p align="center"><b>English</b> · <a href="README.vi.md">Tiếng Việt</a></p>

# Sky Guardian

<p align="center"><img src="docs/screenshots/su57-sunset.jpg" alt="Su-57 flying over the sea at sunset" width="100%"></p>

<p align="center"><a href="https://quangtqv.github.io/sky-guardian/"><b>▶ Play now in your browser</b></a></p>

A 3D air-combat game for mobile browsers. Tap **FLY** and you're in the fight straight away. Steer with the virtual stick, or turn on the gyroscope and tilt the phone. Pick one of 26 real aircraft, from the MiG-21 and F-5E to the F-22 and Su-57. Then defend the skies against waves of attacks from the **Steel Alliance**, a fictional faction not tied to any real country.

Nothing to install: plain HTML, CSS and JavaScript, with Three.js bundled in `vendor/`.

## Screenshots

| | |
|---|---|
| ![Su-57 over the Lam Hai islands](docs/screenshots/su57-islands.jpg) | ![Su-57 at dawn](docs/screenshots/su57-dawn.jpg) |
| ![Dogfight in chase view with the HUD](docs/screenshots/combat-hud.jpg) | ![Inside the Su-57 cockpit](docs/screenshots/cockpit.jpg) |

<p align="center"><img src="docs/screenshots/su57-closeup.jpg" alt="Su-57 close-up: digital camouflage, panel lines, pilot in the cockpit" width="75%"></p>

## Running it

```bash
npm run dev     # http://localhost:5190; also prints a LAN address to open on your phone
npm test        # logic tests with node --test
```

The tilt sensor only works over HTTPS (or on localhost). To try the game on a phone over your LAN, leave the gyroscope off (the virtual stick still works), or deploy to GitHub Pages (see below).

## How to play

### Campaign: "Skies of Lam Hai" and "Red Sand, White Ice"

There are 31 story missions across three chapters and an urban operations appendix, fighting the fictional Steel Alliance. Chapter 1 (11 missions) is set in the fictional Lam Hai Archipelago, with the ace "Steel Storm" as the recurring villain. Chapter 2 (9 missions) moves to the desert bay of Red Sands and the snowy peaks of Frost Reach, against two new aces: "Red Scorpion" in an Su-30 and "Snow Wolf" in an Su-47, then an Su-57. Chapter 3 (8 missions) breaks the ceasefire: a breakaway faction led by the recon pilot "Phantom" fights with six new kinds of mission that appear nowhere else in the game. The appendix adds three missions in Lam Hai's city: suppress radar, strike evacuated military depots, and dogfight between the high-rises. Start the campaign with the **🎖️ Campaign** button on the home screen. Every mission is unlocked. A gold border marks the one to play next.

| # | Mission | Type | Challenge stars |
|---|---|---|---|
| 1 | Uninvited Guests | Chase off recon UAVs (2 waves) | ≤ 150 s · ≥ 80% health left |
| 2 | The Probe | Probing fighters (2 waves) | ≥ 30% hit rate · dodge ≥ 1 missile |
| 3 | The Shield | Intercept bombers, then clear the fighters | base ≥ 80% · ≥ 2 gun kills |
| 4 | Eye in the Sky | Hunt an early-warning aircraft | ≤ 180 s · ≥ 60% health left |
| 5 | Opening the Door | Suppress air defences | ≥ 70% health left · ≥ 3 missile kills |
| 6 | Wingmen | Escort bombers | lose no bomber · ≥ 50% health left |
| 7 | Hold the Beachhead | Close air support | beachhead ≥ 60% · destroy ≥ 6 targets |
| 8 | Steel Storm | Duel with the enemy ace (2 waves) | dodge ≥ 3 missiles · ≥ 50% health left |
| 9 | Steel Fleet | Sink a carrier group | ≥ 2 kills below 200 m · ≤ 300 s |
| 10 | Second Sun | Escort 2 B-2 Spirits carrying a nuclear bomb to the enemy port city | lose no B-2 · ≥ 50% health left |
| 11 | Dawn over Lam Hai | Ground strike, interception, enemy ace (3 waves) | ≥ 40% health left · ≥ 35% hit rate |
| 12 | Sandwind | Red Sands: kamikaze drone swarm, then bombers | ≥ 5 gun kills · base ≥ 80% |
| 13 | Eye of the Sandstorm | Red Sands: early-warning aircraft with 3 escorts, then reinforcements | ≥ 4 missile kills · ≥ 60% health left |
| 14 | Red Canyon | Red Sands: 4 SAM sites hidden in canyons | ≥ 3 kills below 200 m · ≥ 60% health left |
| 15 | Desert Convoy | Red Sands: armored column, then retaliating fighters | beachhead ≥ 70% · destroy ≥ 9 targets |
| 16 | Red Scorpion | Red Sands, clouds: ace in an Su-30 | dodge ≥ 3 missiles · ≥ 35% hit rate |
| 17 | Ice Sea | Frost Reach: carrier with 3 destroyers | ≥ 3 kills below 200 m · ≤ 360 s |
| 18 | Northern Route | Frost Reach: escort B-1Bs through the mountains | lose no bomber · ≥ 3 gun kills |
| 19 | Snow Wolf | Frost Reach: ace in a forward-swept Su-47 | dodge ≥ 3 missiles · ≥ 50% health left |
| 20 | Ice Fortress | Frost Reach: strike, interception, final ace in an Su-57 (3 waves) | ≥ 40% health left · ≥ 6 missile kills |
| 21 | High-Altitude Phantom | Intercept 2 MiG-31 recon jets faster than any fighter: cut them off (1 may escape) | ≥ 2 missile kills · ≥ 90% health left |
| 22 | Steel Rain | Cruise missile salvos from every direction, skimming the waves (2 waves) | base ≥ 70% · ≥ 8 gun kills |
| 23 | Red Oil Road | Red Sands: stop a 7-vehicle convoy before it reaches the port (1 may get through) | destroy ≥ 8 targets · ≤ 210 s |
| 24 | One Hundred Seconds | Storm: hold the sky for 100 s against nonstop attackers and bombers | base ≥ 60% · ≥ 50% health left |
| 25 | Shadows in the Snow | Frost Reach: hunt 3 hidden mobile ballistic missile launchers | base ≥ 70% · ≥ 2 kills below 200 m |
| 26 | Knife Fight | Red Sands: guns-only duel with the ace "Black Kestrel" in a MiG-29 | ≥ 60% health left · ≥ 30% hit rate |
| 27 | Pincer | Launcher hunt, recon intercept, cruise missile rain (3 waves) | base ≥ 60% · ≤ 420 s |
| 28 | The Phantom's End | Hold out, last missile salvo, guns-only duel with "Phantom" in an Su-47 (3 waves) | base ≥ 50% · ≥ 40% health left |

- **Chapter 3 mission types** (src/ops.js):
  - *Missile rain:* cruise missile salvos of 4–6 launch every 15–20 s from a random bearing at the arena edge and fly about 35 m above the water toward the base. A toast gives the clock direction of each salvo. Every missile that gets through costs the base 12%.
  - *High-altitude phantom:* a MiG-31 recon jet (the real MiG-31 tops out around Mach 2.8) crosses the airspace at 3 km, straight over the base, faster than any aircraft you can fly. Chasing it is useless. Get in front of it and fire head-on; one missile is enough. The objectives panel counts down to its escape.
  - *Hold out:* survive a timer while fighters and drones keep coming, faster toward the end, with a bomber every 34 s. When time runs out the enemy withdraws.
  - *Knife fight:* nobody has missiles, you or the ace. Missile resupply is off and the HUD shows "Guns only". Aircraft with no gun (F-117, J-20) are allowed missiles.
  - *Stop the convoy:* trucks and tanks drive along a route across an enemy island to its port, with AA guns along the road and a SAM at the port. Each vehicle that reaches the port counts. Too many, and the mission fails.
  - *Launcher hunt:* mobile ballistic missile launchers hide under camouflage. You can't lock them or see them on radar until they raise their missile (7 s warning, then launch) or until you fly within 650 m below 600 m altitude. After launching they stay exposed briefly, then drive somewhere else and hide again. The missile can't be intercepted and hits the base 24 s later, with a visible rocket trail climbing into the sky.

- **The "Second Sun" mission:**
  - Once the escort reaches the port city, the lead B-2 releases its bomb. The camera follows the parachute-retarded bomb as it falls. (The B-2 can carry B61 and B83 free-fall nuclear bombs.)
  - The bomb bursts in the air:
    - a white flash floods the screen;
    - a fireball turns from white to orange to red;
    - a condensation shell forms;
    - a shock-wave ring races across the ground and sea.
  - Buildings collapse as the wave spreads, then smoulder. A dust skirt rolls along the ground. The mushroom cloud rises, its stem and cap glowing red underneath, and cools over about a minute and a half.
  - The camera sits far away and shakes when the shock wave arrives. The blast sound arrives late with distance and rumbles back. The music cuts out, then moves to a low chord.
  - Enemies within 4 km are wiped out. You still have to bring the B-2s home.
  - The city is fictional and sits on an island to the south. It appears in every mode.
- **Mission briefing:** setting, objectives, and the three star conditions.
- **Cinematic opening:** letterbox bars, a camera sweep from the nose to the tail, and a mission title card. The sky matches the mission's time of day.
- **Story radio chatter**, including taunts from Steel Storm.
- **Three stars:** one for completing the mission plus two challenges. The game keeps your best star count per mission. Failing an escort or losing the beachhead fails the mission.
- **Results screen:** the stars pop in one by one. It shows which conditions you met or missed, and has a "Next mission" button. An epilogue follows the last mission.
- The **FLY** button is still the endless mode, with upgrade cards and S–D ranks.

### Basics and controls

- **The home screen** has only:
  - the game title and your rank (with a progress bar);
  - the aircraft card and one big **FLY** button;
  - the daily challenge, landing practice and today's missions.

  All settings live behind the ⚙ button.
- **The gyroscope** (⚙ or the pause screen) works like it does in mobile shooters. When it's on, the phone's tilt is **added** to the virtual stick, and the stick and buttons still work as usual.
  - When the round starts, the game waits for your hands to settle and takes that pose as centre. There's no countdown.
  - Tilting forward and back sets the aircraft's **nose angle**. Return the phone to centre and you fly level; hold a tilt and the aircraft holds that angle for as long as you do. While banked, tilting the phone toward you works like pulling a real stick: the turn tightens, and back at centre you hold a steady turn. If your grip shifts, tap "Recenter tilt".
  - iPhones ask for sensor permission when you turn it on.
- **The first game has a step-by-step tutorial** built into wave 1:
  1. Try steering.
  2. Put an enemy in the reticle; the gun fires on its own.
  3. Hold until LOCK, then fire a missile.

  Each step appears only after you've done the one before. The flare step cuts in the first time an enemy missile tracks you. To see it again, use ⚙ → "Show the tutorial again next game".

| Action | Gyroscope (optional) | Virtual stick | Keyboard |
|---|---|---|---|
| Bank left / right | Turn the phone like a steering wheel | Drag the left half of the screen left / right | ← → or A D |
| Pitch up / down | Pull the top edge toward you / push it away | Drag up / down | ↑ ↓ or W S |
| Boost | Hold BOOST | Hold BOOST | Shift |
| Fire missile | MISSILE button | MISSILE button | Space |
| Drop flares | FLARE button | FLARE button | F |
| Pause | ❚❚ button | ❚❚ button | Esc or P |

### Combat and HUD

- **The mission panel** (top left) always shows:
  - what to do (⚔);
  - what to protect (🛡);
  - a tip for the current wave (💡);
  - the main target with a clock bearing and distance. For example, "➤ 9 o'clock · 3.9 km" means it is on your left.
- **The main target** has a blinking gold ring and a "▼ TARGET" label. When it's off screen, a large gold arrow at the edge shows its distance, and it blinks as a gold dot on the radar.
- **Friendly assets** you must protect (the base, escorted aircraft, AWACS, the beachhead) show a green diamond with a health bar.
- **The gun fires on its own** when an enemy aircraft enters the reticle. On a phone you don't have enough fingers to steer and hold a trigger at the same time.
- **Missiles** only guide once you have a **LOCK**: keep the enemy in your forward view for about 1 second. A missile fired without a lock flies straight.
- **Missile resupply:** when you're down to 1 missile or none, the objectives panel counts down and about 6 s later command drops a supply crate about 900 m ahead on your flight path. Fly through it for +4 missiles; it is pulled toward you within about 300 m. Drops repeat whenever you run low, at most one every 20 s, and a crate stays for 60 s.
  - The crate hangs under a 30 m orange cargo chute, with a column of orange marker smoke and a yellow light beam from the ground to high above it, so it's visible from kilometres away.
  - The HUD frames it with yellow corner brackets labelled with the distance. When it's off screen, a large yellow arrow at the screen edge (with distance) shows which way to turn, the objectives panel gives its clock direction and distance, and the radar shows a large blinking dot.
- **Flares** are unlimited, with 0.8 s between drops. They decoy enemy missiles that are tracking you: a rapid warning tone sounds and "MISSILE TRACKING" appears on screen. Hard turns help you evade too.
- Let go of the stick and the nose returns to level on its own. Fly out of the combat zone and the aircraft turns back automatically.
- **Flight model with inertia and energy:** roll and pitch build up gradually, as if the aircraft had real mass. Pulling the stick rotates the nose toward the pilot's belly: with wings level that raises the nose, while banked it tightens the turn, just like a real fighter (bank, then pull). You turn tightest around corner speed (about 1.1× cruise speed): slower and the wing lacks lift, faster and the turn widens because of the G limit. Holding a hard turn bleeds speed (about 15%), so use boost to keep your energy. Climbing trades speed for altitude, and diving gets it back.

### Waves

**Waves** repeat in a 9-stage cycle, and each cycle is bigger and harder:

1. **Dogfight** (waves 1, 2): UAVs and enemy fighters.
2. **Intercept the strike package** (waves 3, 12, …): fictional Steel Alliance bombers fly in formation, with fighter escorts on the flanks and above.
   - The escorts hold formation until you get close (about 2.6 km) or open fire, then break off and come at you.
   - Each bomber that reaches the base costs it 34% of its health. If the base runs out of health, you lose.
   - The bombers have tail gunners.
3. **Bomber escort** (waves 4, 13, …): two friendly bombers fly from your side to the enemy island, drop their bombs and return to base. The first cycle uses B-1B Lancers; later cycles use stealthy B-2 Spirits.
   - Enemy fighters wait for them, and a new group dives on the bombers about every 24 s. The enemy prefers the bombers over you.
   - The bombers drop flares on their own when a missile tracks them. The HUD shows each bomber's health bar and a direction arrow.
   - The more bombers make it home, the more points you score. Losing both fails the mission, with no end-of-wave bonus.
4. **Air-defence suppression** (waves 5, 14, …): an enemy island holds a search radar, SAM launchers and AA guns.
   - A launcher only fires after the radar has seen you for 2.6 s. Fly below 70 m or hide behind a mountain and the radar loses you; missiles already in flight go blind.
   - While the search radar is alive, SAMs fire from further out and lock faster, so destroy the radar first.
   - SAMs are faster than air-to-air missiles but turn worse, and flares work less well against them.
   - AA guns are the opposite: they are accurate when you fly low and close.
   - You have to trade altitude between the two threats.
5. **Hunt the early-warning aircraft** (waves 6, 15, …): a fictional radar aircraft with a rotodome orbits far from the base with fighter escorts.
   - While it lives, it guides the enemy (enemy missiles fire from 35% further out) and calls in more fighters every 22 s.
   - Once it spots you within 3.6 km it runs at full speed. If it leaves the combat zone, it escapes.
6. **Ground strike** (waves 7, 25, … on even cycles) or **close air support** (waves 16, 34, … on odd cycles).
   - **Close air support:** friendly troops hold a beachhead on the enemy island, shown as a green "FRIENDLIES" diamond with a hold bar.
     - An enemy tank column advances and fires on the position once in range, while self-propelled artillery shells it from afar. The infantry pop red smoke on the lead tank.
     - About 40 s later the enemy sends another group of tanks.
     - Destroy all the armour to hold the beachhead; your bonus depends on how much hold remains. If the friendlies' hold runs out, you fail.
   - **Ground strike:** destroy the command post (the main target, with a health bar), the fuel depot and the hardened hangars on the enemy island. AA guns and SAMs protect them.
     - Lock a ground target ("LOCK · AIR-TO-GROUND" appears) and fire: your missile acts as an air-to-ground missile.
     - The gun still works but does only 60% damage against concrete.
     - Destroyed targets leave burning wrecks and columns of black smoke.
7. **Enemy ace** (waves 8, 17, …): a boss pilot with a call sign (Steel Storm, Black Hawk, Grey Wolf, Green Viper, Thunderbolt). The ace has 2.5× the health, evades hard and is good with flares.
8. **Carrier hunt** (waves 9, 18, …): a fictional naval group with a carrier and two destroyers at sea.
   - The carrier launches fighters from its deck.
   - The destroyers have AA guns and SAMs. They also launch terrain-following cruise missiles at your base, which you can shoot down.
   - The gun barely gets through the hull (40% damage), while missiles do triple damage.
   - Skim the sea below 120 m and the AA fire scatters and the ships can't fire missiles.
   - A ship that takes enough hits catches fire, explodes in a chain and sinks.

Clearing a wave gives bonus points, restores 30% health and reloads your missiles.

**Continue after a loss:** on the game-over screen, tap **▶ Continue** to respawn over the base with full health and missiles and replay the wave you lost. Your score goes back to what it was when that wave started, and a destroyed base is repaired to 50%. In campaign missions this replays the failed wave instead of the whole mission.

**Zoom:** in flight, the **＋ / −** buttons next to 👁 move the chase camera closer or farther. In the aircraft selection screen, use the ＋ / − buttons at the bottom left, pinch with two fingers, or scroll the mouse wheel. Both settings are remembered.

### The living battlefield

- **The background front:** in every wave, distant islands are at war. Black smoke columns rise, artillery flashes (the boom arrives late with distance), and radio calls from other squadrons and units come in now and then.
- **Dogfights with manoeuvres:**
  - Enemy fighters barrel-roll or Split-S to dodge missiles.
  - They do the "falling leaf" (lose speed and wobble like a leaf) to make a pursuer overshoot, and an Immelmann to turn back into the attack.
  - Aces also pull a "Cobra" (the nose pitches past vertical).
  - The manoeuvre's name appears on the target box, and a wingman or command calls it out over the radio.
- **Radar lock warnings:** an enemy has to keep you in its reticle for 1.6 s (an ace needs 1.1 s) before it can fire. Meanwhile you get a "RADAR LOCK" warning and a double beep. Turn hard out of its reticle to break the lock.
- **Your evasive manoeuvres:** drop flares while an enemy missile is close and your aircraft barrel-rolls on its own. The Su-35 and Su-57 have thrust vectoring, so they do a Cobra instead. Close missiles easily lose track. On a computer, press Q. There's a 5 s cooldown.
- **Cinematic moments:** the game cuts to a special camera and briefly slows time, with letterbox bars like a film:
  - a near-miss: a side camera watches the missile streak past;
  - your missile about to hit a fighter: the camera rides behind the missile;
  - a close head-on pass: a side view as the two aircraft flash past each other.
- **Mission target reveal:** when a wave starts, a 6-second slow-motion shot introduces its objective, AAA-style: a telephoto head-on view of the bomber formation, early-warning aircraft or ace, then a tracking shot alongside; ships get a sea-skimming dolly, and ground targets a descending drone shot then a crane orbit (the camera picks an angle that hills don't block). Depth of field blurs the background, red brackets mark an enemy target (green for an ally you escort, like the B-2 Spirit), and the title types itself in. Tap to skip.
- **Kill cams:** downing an ace, an early-warning aircraft or a ship gets a slow orbit around the explosion. It is skipped if a missile is tracking you.
- **Keyboard help on desktop:** shown at the bottom right while flying (press H to show or hide it) and on the pause screen.

### Cockpit and instruments

- **Views:** the 👁 button (V key) switches between chase and cockpit view.
  - The cockpit has:
    - an instrument panel;
    - two working displays (radar sweep, artificial horizon, health, missiles, G);
    - the canopy frame;
    - a HUD glass with a pitch ladder.
  - The pilot's head turns into the bank and is pushed down under G.
- **G-force:** from about 5 G the airframe buffets from vortices over the wing, with an audible rumble.
- **An aircraft-specific HUD:**
  - Aircraft from the US, NATO Europe, South Korea and Pakistan show speed in knots and altitude in feet, in boxes. Russian and Chinese aircraft and the Gripen (Sweden) show km/h and metres.
  - The HUD has a Mach number, and the cockpit view adds a heading tape.
  - The F-5E and MiG-21 use an old-style optical gunsight: an amber dotted ring.
- **Radar warning receiver (RWR):** the radar rim shows a symbol for each enemy radar aimed at you, at its real bearing. It uses the aircraft's number, such as "35" for the Su-35, or "S" for a SAM.
  - A lock gets a blinking red diamond, and an incoming missile gets an "M".
  - A new radar painting you makes a "tick-tick", and an incoming missile sounds a two-tone siren.
- **Voice warnings in English**, as in real fighters, using the browser's speech synthesis:
  - "Pull up" when you're about to hit the ground or sea;
  - "Missile" when a new missile is inbound;
  - "Warning" when the aircraft is badly damaged.

### Weather and time of day

- **Weather:** free play randomly gives clear skies, broken cloud, rain or a thunderstorm, at dawn, noon or sunset. There is no night, because aircraft are hard to see in the dark.
- **Overcast:** thick cloud greys out the sky and sea, and aircraft lights grow bigger and flash brighter.
- **Rain:** water streaks rush at you, and drops splash across the canopy.
- **Thunderstorms:** lightning strikes the sea, and thunder arrives late with distance.
- **Gusts** push the wings and toss the nose, so you have to work the stick.
- The campaign has rain, storm and overcast missions.

### Progression and scoring

- **Side challenges:** from wave 2, each wave has one challenge: gun kills, a combo, low-altitude kills, no hits taken, no missiles, or clearing the wave within a time limit. Completing it gives points and an extra upgrade card (pick 1 of 4).
- **Daily challenge:** turn it on in the hangar. Everyone plays the same match that day with one twist (Glass Jet, Swarm, Elite), and the day has its own high score.
- **Upgrades after every wave:** the match pauses and you pick 1 of 3 random cards (number keys). There are 11 types, and many have several levels:
  - extended missile bay;
  - fast-lock radar;
  - armour-piercing rounds;
  - reinforced armour;
  - improved flares (decoy more reliably, drop faster);
  - double shot (a free extra missile at a second target);
  - wingman support;
  - self-repair;
  - improved engine;
  - spoils (kills restore health);
  - long-range pickup.

  Every run deals a different set.
- **Wingmen:** friendly fighters fly on your wing when no enemies are around. They pick their own targets and fire guns and missiles. Enemies sometimes turn on them. Wingmen who are shot down are replaced in the next wave.
- **Pickups:** downed enemies may drop a glowing orb:
  - green repairs you;
  - gold gives +2 missiles;
  - blue overcharges the gun for 10 s (faster fire, double damage).

  Fly through an orb to collect it; it pulls toward you when you get close.
- **Radio:** command assigns missions, praises combos and warns about damage. Wingmen and aces speak too, with subtitles at the bottom left.
- **After-action rank S / A / B / C / D**, from waves cleared, accuracy, missiles dodged, combos and side challenges. The game remembers your best rank and tells you how many points you need for the next one.
- **Pilot rank:** points from every run add up as experience, promoting you from Cadet to Colonel. Your rank shows in the hangar and on the game-over screen, with a progress bar to the next rank. All 26 aircraft are available from the start.
- **Today's missions:** 3 missions a day (easy, medium, hard), the same for everyone. Examples: down 12 targets, dodge 6 missiles, down an ace, reach a x5 combo. Progress adds up across the day's runs. Completing them gives 1,000 / 2,000 / 3,500 XP.
- **Combos:** keep scoring kills within 7 s of each other to multiply points x2, x3 … up to x5.
- **Missile dodges:** every enemy missile that tracks you and misses is worth 150 points.

### Terrain, landing and game feel

- **Real terrain:** fly into a mountain and you crash. A "PULL UP" warning comes 2.5 s ahead. Missiles also explode on mountains, so hugging a ridge is one way to shake one off.
- **Landing like a real pilot:** every 3 waves (3, 6, 9, …) you have to fly home and land to rearm and fully repair.
  - You're placed on the approach about 4.2 km from touchdown, gear still up and slightly off heading.
  - A failed landing ends the run. See *Landing* below.
- **Combat feel:**
  - an X on the reticle when your rounds hit;
  - a "KILL" stamp with the combo multiplier;
  - **feats** slide in under the stamp with bonus points and a chime each: HEAD-ON (gun kill nose to nose, +250), POINT BLANK (gun kill inside 160 m, +150), LONG SHOT (missile kill beyond 2.6 km, +200), LOW LEVEL (under 120 m above ground or sea, +150), CLUTCH (below 25% health, +200), FIRST BLOOD (first kill of the match, +100);
  - a beat of slow motion for missile kills, ace kills or the last kill of a wave;
  - screen shake when you're hit or something explodes nearby.

### Sound and music

- **Sound:** synthesised entirely in code.
  - The engine is layered (roar, turbine whine, afterburner crackle), and its spool has inertia.
  - Wind and airframe rumble follow speed and G.
  - In the cockpit, outside sound is muffled and you hear steady breathing through the mask.
  - Explosions are louder or quieter and left or right depending on where they are. They arrive late at the speed of sound and echo outdoors.
  - Aircraft fly-bys and incoming missiles have a Doppler shift.
- **Adaptive music:** an original score in D minor at 132 BPM, generated entirely in code.
  - Four layers switch on and off with the tension of the fight:
    - the pad is always on;
    - bass joins when enemies are in the sky;
    - drums (with taiko hits at the start of a cycle) join in combat;
    - an echoing arpeggio plays at the most intense moments (a missile tracking you, an ace).
  - Brass stingers play when a wave starts, when you clear one (moving from minor to major), when you down an ace and at the end of a run.
  - In the hangar the music is calm and half speed. Music has its own on/off switch in ⚙.

### Settings

You can change sensitivity, invert up/down, sound, graphics quality and **language (Tiếng Việt / English)** on the home screen or the pause screen. On first launch the game picks the language from your browser: Vietnamese for a Vietnamese browser, English otherwise.

## Landing

Landing comes up in the campaign (every 3 waves) and in **🛬 Landing practice** (a button on the home screen). Practice has 4 stages that get harder:

1. A runway in clear weather.
2. A runway with a gusty crosswind and turbulence.
3. A moving aircraft carrier.
4. A carrier at sunset in rough seas (the deck pitches), with stronger wind.

Finish a stage to move on to the next. Practice scores are kept separately and don't count toward campaign records.

| Action | Phone | Keyboard |
|---|---|---|
| Throttle up | Hold THR + (where BOOST is) | Hold Shift |
| Throttle down | Hold THR − (where FLARE is) | Hold F or Ctrl |
| Lower / raise gear (and hook) | GEAR button (where MISSILE is) | G or Space |

The flight model on landing differs from combat:

- Release the stick and the aircraft **holds its pitch**; it does not return to level.
- Bank is limited to 35°, and turns follow a standard coordinated turn (turn rate = g·tan(bank)/speed).
- Throttle sets speed, and pitch sets altitude.
- Approach speed is about 42% of each aircraft's cruise speed (roughly 250–270 km/h). Below 78% of that you stall, sink fast and drop the nose.
- Lowering the gear slows you down.

The landing HUD shows:

- the flight-path marker and the aim point;
- ILS-style glide-slope (vertical) and centreline (horizontal) deviation scales;
- speed (green at the right approach speed), height above the landing surface and sink rate;
- throttle, gear state, distance and approach count.

- **Runway:**
  - 3° glide slope, with the touchdown point 300 m past the threshold.
  - Four **PAPI** lights, both beside the runway and on the HUD: 2 white and 2 red means on slope, more white means high, more red means low.
  - Just before touchdown, raise the nose slightly (the flare) to get the sink rate under about 2.5 m/s.
  - After touchdown, pull the throttle to idle to brake and keep the aircraft on the centreline.
- **Carrier:**
  - Only naval aircraft can land on the carrier, because they need reinforced gear and airframe and a hook built to catch the wire. The roster's naval aircraft is the F/A-18E.
  - Many land-based fighters (F-16, F-15, F-35A, …) also have tailhooks, but only for emergency stops on a runway. The naval Rafale M and MiG-29K aren't in the game.
  - If you pick another aircraft, the carrier stages switch to the F/A-18E automatically.
  - 3.5° glide slope onto the angled deck.
  - The optical "meatball" is on the HUD: the orange ball level with the two green datum bars means on slope. Well below, it turns red.
  - No flare: hold the glide slope all the way to the deck so the hook catches one of four wires (aim for wire 3). The aircraft stops dead in about 2 s.
  - Touching down past the last wire is a **bolter**: go to full throttle. If you run out of deck before you have flying speed, you go into the sea.
- **You crash if:**
  - your gear isn't down;
  - you hit too hard (over 5 m/s on a runway, over 7 m/s on a carrier);
  - you bank more than 12° or are more than 15° off heading;
  - you're too fast;
  - you touch down short of the runway or hit the carrier's stern;
  - you run off the side or the end of the runway before you've stopped.

  A hard landing over 3.5 m/s that doesn't break the gear costs 25% health.
- **Go-around:** if you fly past the whole runway without touching down, stray far from the approach, or bolter, you're put back on the approach with a point penalty. You only have fuel for 3 approaches. After that, the pilot has to eject.
- **Grading** is done like a landing signal officer would: OUTSTANDING, GOOD, FAIR or DANGEROUS. It is based on where you touched down (or which wire you caught), sink rate, centreline error, bank and approach-speed error.

## Aircraft

| Aircraft | Country | First flight | In the game |
|---|---|---|---|
| F-5E Tiger II | USA | 1972 | Light, turns hard, few missiles |
| MiG-21bis | Soviet Union | 1955 | Fast, moderately agile |
| JF-17 Thunder | Pakistan, China | 2003 | Light, cheap, moderately agile |
| F-16C Fighting Falcon | USA | 1974 | Balanced, turns very hard |
| JAS 39C Gripen | Sweden | 1988 | Small, rolls fast, turns hard |
| J-10C | China | 1998 (J-10 family) | Balanced, turns hard |
| MiG-29 | Soviet Union | 1977 | Fast, turns hard |
| Mirage 2000-5 | France | 1978 | Tailless delta wing, rolls fast, turns hard |
| F/A-18E Super Hornet | USA | 1995 | Tough, many missiles |
| F-14D Tomcat | USA | 1970 | **Variable-sweep wings** that adjust with speed, tough, 8 missiles, slow to turn |
| F-15C Eagle | USA | 1972 | Very fast, tough, many missiles, turns less well |
| Su-27 | Soviet Union | 1977 | Fast, tough, evades with the Cobra |
| Su-30MK2 | Russia | 1989 | Toughest, many missiles |
| MiG-31BM Foxhound | Soviet Union | 1975 | Fastest in the game, tough, turns very poorly |
| Su-34 | Russia | 1990 | Side-by-side two-seater, armoured so the toughest, 10 missiles, slow |
| Eurofighter Typhoon | UK, Germany, Italy, Spain | 1994 | Tightest turn among the non-stealth fighters, many missiles |
| Rafale | France | 1986 | Versatile, many missiles |
| KF-21 Boramae | South Korea | 2022 | Shaped for a lower radar return (limited stealth) |
| Su-35S | Russia | 2008 | Fast, tough, turns hard |
| F-117A Nighthawk | USA | 1981 | Very stealthy, slow (subsonic), **no gun** |
| F-35A Lightning II | USA | 2006 | Very stealthy |
| F-35B Lightning II | USA | 2008 | Very stealthy, vertical take-off and landing |
| J-20 | China | 2011 | Fairly stealthy, **no gun** (as in reality), 8 missiles |
| Su-57 | Russia | 2010 | Limited stealth, fast, turns hard |
| Su-47 Berkut | Russia | 1997 | Forward-swept-wing prototype, tightest turn |
| F-22A Raptor | USA | 1997 | Extremely stealthy, fastest |

**J-20:**

- It has no gun, so the gun never fires on its own.
- Instead it carries 10 missiles, and the gun-overcharge pickup becomes missiles.
- There are no gun upgrades or gun side challenges.
- Enemy aces flying a J-20 only fire missiles too.

**F-35B:** the run opens with a vertical take-off from the base island's apron.

- The lift-fan door behind the cockpit and two belly doors open.
- The three-bearing swivel nozzle swings down about 95°, and the aircraft rises straight up and hovers. Then it accelerates into forward flight, raises its gear and closes the doors.
- After every intercept mission or ace kill, the F-35B returns to base for a vertical landing to rearm and fully repair, then takes off again.
- Tap the screen to skip the scene.

**Tiered stealth.** Aircraft are ranked by publicly estimated radar cross-section (RCS); the official figures are classified:

- F-22: about 0.0001 m²;
- F-35: about 0.001–0.005 m²;
- Su-57: about 0.1–1 m².

Radar detection range scales with the fourth root of RCS, so the real differences are huge. The game compresses them so the game stays playable:

| Flying | Enemy fires missiles from | Enemy needs to lock for | Early-warning aircraft sees you from |
|---|---|---|---|
| Conventional aircraft | 2.6 km | 1.6 s | 3.6 km |
| Su-57 | 2.05 km | 2.3 s | 2.9 km |
| F-35A/B | 1.43 km | 3 s | 2.1 km |
| F-22 | 1.04 km | 3.5 s | 1.6 km |

Firing a missile means opening the weapons bay, so a stealth aircraft shows up on enemy radar for 1.5 s; the HUD shows "BAY OPEN · RADAR EXPOSED".

Enemy stealth fighters, likewise, only appear on radar and can only be locked up close:

| Enemy aircraft | Appears on radar at | Lockable within | Lock takes |
|---|---|---|---|
| F-22 | 2.25 km | 1.44 km | 2 s |
| Conventional | 5 km | 3.2 km | 1 s |

The enemy flies the same types, painted charcoal grey with red tail edges.

## Graphics

- **Paint schemes**
  - Each aircraft wears its real-world scheme, approximating the published colour standards:
    - the F-16 in grey with a darker spine;
    - the Su-30/Su-35 in large blue-grey camouflage patches;
    - the Su-57 in digital block camouflage;
    - the F-35 in a single dark grey;
    - the MiG-21 in bare aluminium.
  - The belly is lighter than the back.
  - Surfaces show panel lines, rivets, airflow-streaked grime and soot around the nozzles.
  - The paint is matte and weathered panel by panel: touched-up panels, airflow streaks, patchy roughness. Stealth aircraft have a mottled radar-absorbent coating.
  - Wing roots, intakes and the area around the cockpit are darkened by precomputed ambient occlusion.
- **Aircraft models** are built in code to real dimensions:
  - **Airframe:** cross-section-based fuselages; profiled wings and tails; dark intake ducts.
  - **Nozzles:** adjustable petals, heat colouring, flame holders and turbine cones inside.
  - **Control surfaces:** split into panels (aileron, flap and rudder hinge lines), with static wicks on the wingtips; canopy frame rails.
  - **Sensors in the right place for each type:**
    - the IRST ahead of the canopy on the Su-35/Su-57/J-10C/MiG-29;
    - PIRATE on the Typhoon's left side;
    - the chin electro-optical window on the F-35/J-20;
    - the Rafale's fixed refuelling probe.
  - **Cockpit and weapons:** a clear canopy with the pilot visible; missiles on pylons (stealth aircraft carry them in internal bays).
  - **Lights and antennas:** wingtip navigation lights; glowing formation strips on the fuselage sides and tail; blade antennas on the spine and belly.
  - **Standard airframe markings:** the rescue arrow by the cockpit, the danger triangle at the intakes, walkway outlines on the wings and stencilled instructions. There are no real national insignia or serial numbers.
  - **Effects:** a HUD glass in the cockpit; afterburner flames with shock diamonds; wingtip vapour trails in hard turns.
- **Sky and sea** use custom shaders.
  - The sea has four moving wave layers, each fading with distance so no stripes show when you look far away or at a grazing angle.
  - On top of that runs a real swell: four long Gerstner waves (39–180 m) that physically raise and lower the surface by up to about 2 m, at deep-water speed (a 180 m swell travels about 17 m/s). The mesh is a radial grid around the camera, dense near you and coarse far away; waves too short for the local grid stay as shading only, so nothing jitters. Crests catch turquoise light and break into whitecaps where the wind is strong, and the swell calms near the shore.
  - Ships ride the same swell: heave, pitch and roll come from the water height at bow, stern and both sides, so a destroyer pitches visibly while a carrier barely moves. Sinking wrecks keep rocking too.
  - It reflects the sky by view angle and has a sun glitter path.
  - Shallow water around the islands is turquoise, and surf leaves white foam and wet sand along the actual shoreline.
- **Time of day:** each run gets dawn, noon or sunset at random, with high cirrus. The aircraft skin reflects that sky. Looking toward the sun gives lens flare, which turns off when clouds or islands cover the sun.
- **Islands** are noise-generated terrain: hills, beaches, cliffs on steep slopes, and about 6,000 trees.
  - The forest is split into 700 m tiles. Tiles outside the view aren't drawn, and tiles beyond 1.1 km use a low-poly tree and are thinned out.
  - That cuts triangles per frame about 6×, from 1.37 million to about 0.2 million.
  - The base island has a marked runway, taxiways, an apron, hangars and a control tower.
- **Surface detail:**
  - cloud shadows drift over the sea and islands, projected along the sun direction;
  - the sea has calm and gusty patches and a multi-directional wave spectrum, so it doesn't show repeating stripes;
  - grass has three layers of detail and small bumps;
  - the concrete apron is laid in slabs, and the hangars have corrugated roofs.
- **Clouds and effects:**
  - Cumulus clouds have flat bases at the condensation level, cauliflower tops and wispy, eroded edges. Their bases are grey and their tops white, and they get a silver lining when backlit.
  - Smoke, fire, explosions and debris are instanced particle systems. Damaged aircraft trail smoke.
  - Downed aircraft don't vanish: the wreck keeps its momentum, loses lift and falls under gravity while airframe drag bleeds off its speed (falling at up to about 70 m/s). It rolls into a spiral (fighters fast, bombers slowly), engines out, trailing fire and thick black smoke. It sends up a white spray column and a foam ring when it hits the sea, and explodes when it hits land.
- **Heat haze behind the nozzles:** the scene behind the hot exhaust shimmers, more strongly on boost.
- **Post-processing:**
  - bloom and god rays through the clouds;
  - ACES tone mapping and filmic colour grading by time of day;
  - adaptive sharpening;
  - speed blur at the screen edges on boost;
  - very slight chromatic aberration in the corners and a vignette;
  - anti-aliasing: multisampling on desktop, FXAA on phones.

  All textures use maximum anisotropic filtering.
- **Graphics presets:**
  - *Auto*: desktops start at Ultra and step down if they're slow; phones start at a light level.
  - *Ultra*: renders at 1.5× screen resolution and downsamples, with 4096 shadows and god rays.
  - *High*.
  - *Battery saver*.
- **Maps** are chosen in the hangar and apply to free play and landing practice. The campaign is set in Lam Hai, and the daily challenge rotates the map by day.
  - 🏝️ **Lam Hai Archipelago**: tropical hilly islands, coconut forests, turquoise water.
  - 🏜️ **Red Sands Gulf**: red sandstone mesas with sheer, layered cliffs and scree slopes at their feet; sparse scrub and date palms; bright turquoise water and a dusty horizon. Skies are almost always clear.
  - ❄️ **Frost Reach**: a snowy massif with many ridges (snow on gentle slopes, bare rock on steep faces). Snow-laden pine forest covers the coastal plain, and the sea is cold blue-grey. Skies are clear or cloudy, with no rain.
- **The 🖥️ Graphics section in ⚙ Settings** has:
  - **Level**: Auto / Battery saver / High / Ultra, each with a description.
  - **Resolution**: Auto or a fixed 60–150%. With a fixed value, the game keeps it and only lowers effects when it's far too slow.
  - **FPS**.
  - **Show FPS**: a small box at the bottom left with FPS, the current level and the resolution.

  The pause screen also has quick toggles for graphics level and FPS.
- **The FPS setting:**
  - *Auto*: desktops run at the display's refresh rate and only lower graphics below 60 FPS. Phones and tablets hold 60 FPS to stay cool, with stable graphics.
  - *60 / 90 / 120 / 144 / 165 / 185*: the game caps at that rate. With Graphics on Auto, the game lowers graphics until it reaches the chosen rate.
  - Browsers don't draw faster than the display's refresh rate, so 185 FPS needs a 185 Hz display or better. On iPhone, Safari holds 60 FPS by default.
  - Add `?fps` to the URL to see the real FPS and the measured refresh rate.
- **Install as an app and play offline:** open the page once and the game is saved for offline play.
  - Chrome and Edge (Android, Windows, macOS) show a **📲 Install** button in the hangar. Once installed, the game has an icon in your app list and opens full screen.
  - On iPhone and iPad, the button explains how to add it to the home screen in Safari.
  - When you're online, the game always loads the latest version.
- **Full screen and icons:**
  - On Android phones and iPads, tapping FLY goes full screen and locks to landscape.
  - On iPhone, add it to the home screen (Share → Add to Home Screen) to play full screen.
  - The icon, a blue-grey camouflaged Flanker-style fighter against a sunset sky, is drawn as SVG in `icon.svg`. The PNG versions are rendered from it:
    - `icon-180.png`: full-bleed square for iPhone;
    - `icon-192.png` and `icon-512.png`;
    - `icon-maskable-512.png`: the aircraft kept inside the safe zone for Android's circular crop.
- **If the browser reclaims the GPU** (a phone short on memory, or switching apps for a long time), the match pauses on its own and the graphics rebuild when the GPU comes back. If it hasn't come back after 5 s, a reload button appears.
- **Auto mode targets about 60 FPS.** On a slow device, it reduces supersampling and resolution first, and only then turns off effects. Add `?fps` to the URL to see FPS, or `?quality=0` to `3` to lock the quality level.

## About the real aircraft

Names, countries of origin, manufacturers, first-flight years and top speeds come from public data, rounded ([src/aircraft.js](src/aircraft.js)). The 3D models are built in code. They keep each type's identifying features but are simplified. In-game stats (speed, agility, toughness) are compressed for arcade play; this is not a simulator.

The game uses no logos, national insignia or manufacturer trademarks. Real aircraft names and shapes are fine for a free, educational project. **If you sell the game or run significant advertising, ask the manufacturers for permission or switch to fictional names**, because some manufacturers have sued game studios over this.

## Project structure

```
index.html, style.css   Page shell and screens (hangar, calibration, pause, game over)
src/game.js             Logic: flight model, gun, target lock, missiles, flares, enemy AI, wave missions, combos (no DOM)
src/maps.js             Maps: island shapes, ground / tree / sky / water colours, weather
src/islands.js          Terrain height function shared by collisions and graphics; map switching (setMap)
src/career.js           Pilot rank from accumulated score (pure functions)
src/contracts.js        Daily missions: pick by date, add progress, XP rewards (pure functions)
src/vtol.js             F-35B vertical take-off / landing flight path (pure function of time)
src/war.js              Bomber escort, air-defence suppression, ground strike and close air support, background front: ground targets, tanks, SAMs and AA guns (pure logic)
src/landing.js          Landing: approach flight model, touchdown, wire catch, bolter, grading (pure logic)
src/math.js             3D vectors, angles, seeded random numbers
src/aircraft.js         Aircraft info and stats, enemy faction names
src/models.js           3D models built in code to real dimensions: cross-section fuselages, profiled wings, cockpit with pilot
src/world.js            Builds the 3D scene from game state, chase camera, effects, adaptive quality
src/gfx/                Sky, sea, clouds, particles, bloom post-processing, procedural textures, geometry helpers (shapes.js)
src/hud.js              Reticle, enemy markers, radar, warnings (2D canvas)
src/input.js            Virtual stick, keyboard, optional gyroscope
src/tutorial.js         First-game step-by-step tutorial
src/campaign.js         11-mission campaign: story, waves, star conditions
src/gfx/city.js         Enemy port city that collapses with the shock wave
src/gfx/nuke.js         Nuclear explosion: fireball, mushroom cloud, shock wave
src/gfx/rain.js         Rain around the camera (streaks follow relative velocity)
src/weather.js          Time of day, weather, gusts, lightning schedule (pure logic)
src/hudstyle.js         Per-aircraft HUD style: knots/feet or km/h/metres, gunsight, Mach number
src/callouts.js         "Pull up", "Missile", "Warning" voice callouts: what to say and when
src/pacing.js           Refresh-rate measurement, FPS cap
src/audio.js            Synthesised sound with WebAudio
src/music.js            Adaptive music that follows the tension of the fight
src/main.js             Main loop, screens, high scores
src/i18n.js             t() for translating on-screen text; English strings in src/lang/en.js
test/                   Logic tests and tilt maths tests
docs/screenshots/       Screenshots for this README (captured in-game)
```

## Deployment

On every push to `main`, GitHub Actions runs the tests and publishes the game to GitHub Pages. Turn it on once: **Settings → Pages → Source: GitHub Actions**.

## Roadmap

- More missions: escort transport aircraft, destroy a missile site on an island.
- Add the Tejas and KAAN.
- Achievement medals, and custom paint unlocked by hours flown on each aircraft.
- More training: fly through rings, catapult launches from the carrier.
