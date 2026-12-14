# Project Overdrive: LAN Room (combo update)

This adds a full **LAN room** on top of your LAN multiplayer: a 3D hangout plus chat plus a game lobby.
Everyone on the same Wi-Fi or hotspot walks around one neon room, chats, sends emotes and readies up.
Then the host starts the race for everyone at once.

## What's in the folder

| File | Status | What it does |
|---|---|---|
| `server.cjs` | **upgraded** | Same server, with new room features (list below). Your old messages still work. |
| `lanServer.ts` | **new** (was empty) | `useLanRoom()` hook. It owns the WebSocket and gives every screen the same live room state and actions. |
| `LANMenu.tsx` | **rewritten** | Now only switches between Menu → LAN Room → Race. Props are unchanged (`onBack`, `onHost`, `onJoin`). |
| `LANHost.tsx` | **new** (was empty) | Host card: time of day, track, room size, OPEN LAN ROOM. |
| `LANJoin.tsx` | **new** (was empty) | Join card: room code, plus a live **"Rooms on this network"** browser (click a room to join). |
| `LANLobby.tsx` | **new** (was empty) | The 3D LAN room, plus the Chat / Drivers / Race / Invite side panel. |
| `lanStyles.ts` | **new** | Your original CSS, moved out of LANMenu unchanged, plus the new room styles. |
| `LANRaceScene.tsx` | **rewritten** | The LAN race on a real circuit: start lights, 3 laps, positions, minimap, results, touch controls. |
| `lanTrack.ts` | **new** | The circuit layout and track geometry, built the same on every device. |
| `LANRaceGround.tsx` | unchanged | |

Drop the files into the same folder they came from. No new npm packages are needed. It uses what you already have:
`react`, `three`, `@react-three/fiber`, `@react-three/drei`, `qrcode.react`, `ws`.

## Running it (same as before)

```bash
node server.cjs        # on the host machine (port 3002)
npm run dev            # your Vite app (5173)
```

Friends open the invite link or scan the QR code from the **Invite** tab. They can also open the LAN menu and pick the room from **Rooms on this network**.

## The LAN room

- **3D room**: neon walls, 8 gaming desks with glowing monitors, a big screen showing the room code, ready count and countdown, and a podium with a spinning car in *your* color.
- **Walk around**: WASD or arrow keys, or **tap the floor** on a phone. Everyone sees everyone move in real time.
- **Name tags** above each avatar (★ marks the host). **Chat bubbles** pop above whoever is talking, with "…" while someone types.
- **Emotes**: 👋 🔥 😂 🏁 😎 🤝 (or keys 1–6).
- **Ready up**: press the button or **R**. Ready players get a glowing ring, and the Race tab shows a ready bar.
- **Countdown**: "Start now" gives a 5-second F1 start-light sequence on screen for everyone. Delays of 10 s, 1, 3 or 5 min are also available.
- **Camera**: FOLLOW ME / OVERVIEW toggle. It pulls back automatically on portrait phones.

### Side panel tabs
- **Chat**: room chat with history, system messages (joins, leaves, countdown), a typing indicator and an unread badge. Press **Enter** to jump to chat.
- **Drivers**: everyone's status (READY / NOT READY / OFFLINE) and your car color picker (10 colors, no duplicates).
  The host gets ★ (make host) and ✕ (remove player).
- **Race**: host changes time of day and track, picks the start time, starts or cancels.
  During a race: OPEN RACE VIEW, and for the host, **END RACE FOR EVERYONE**, which brings the whole room back to the lobby.
- **Invite**: room code (tap to copy), QR code, share and copy-link buttons.

## Server changes (`server.cjs`)

New client → server messages:
`lobby-move {x,z,yaw}` · `set-ready {ready}` · `set-color {color}` · `emote {emote}` · `typing {typing}` ·
`kick-player {playerId}` · `transfer-host {playerId}` · `end-race`

New server → client messages:
`lobby-move` · `emote` · `typing` · `kicked` · `race-ended`. Chat messages can now be `system: true`.

Fixes and improvements:
- **Seat resume**: if someone refreshes, their phone sleeps or the Wi-Fi drops, they keep their seat for 20 s and come back as the same player (shown as OFFLINE meanwhile). Before, every reconnect created a duplicate player.
- **Races can end**: before, a room stayed in `racing` forever. Now the host ends the race and everyone returns to the room with ready flags reset.
- **Errors no longer kick you**: the old client closed the socket on *any* error, so the chat rate limit kicked you out. Now only join errors disconnect.
- **Heartbeat**: dead sockets (phone locked) are detected within about 30 s.
- **Clock sync** for the countdown, so a device with a wrong clock still counts down correctly.
- Rooms nobody joins are cleaned up after 60 s. The port can be overridden with `OVERDRIVE_LAN_PORT`.
- Fixed a CSS bug where `.pw` was 64 px wider than the screen (missing `box-sizing`).

## Tested

- TypeScript strict type check and Vite production build.
- 36 server protocol checks with simulated players: chat, rate limit, typing, emotes, movement clamping, colors, ready-up, host-only actions, kick, transfer host, seat resume, countdown, race start, vehicle relay, mid-race join, end race, leave, cancel. Also the 20 s seat-expiry and host-handover path.
- Two real browser players plus one phone-sized player walking, chatting, readying, counting down, racing and returning to the room.

## Update 2: LAN track + auto-start

**Everyone presses READY, and the race starts.** As soon as every connected driver is ready, a 3-second countdown runs in the LAN room and everyone is pulled onto the grid together. If someone presses **✕ NOT READY** during that countdown, it stops. The host can still start manually with a delay. A single player who readies up also starts, which is handy for testing.

**The circuit (`lanTrack.ts`)**: Lagos LAN Circuit, an 832 m lap with a long start straight, an S-section and fast sweepers.
- **F1 TRACK**: red/white curbs, gravel runoff, red/white barriers, grandstands on the main straight.
- **NORMAL ROAD**: narrower street circuit with a yellow centre line, concrete walls, city blocks and street lamps.
- Day / sunset / night lighting comes from the room settings.

**The race (`LANRaceScene.tsx`)**
- Grid slots for up to 32 cars, 2 by 2 behind the start line. A gantry with 5 red lights comes on one by one, then **GO!**
- **3 laps**, with live **POS**, **LAP**, current / last / best lap times, **minimap** with every car, and a standings list.
- Driving: W/↑ gas, S/↓ brake, A/D steer, SHIFT nitro (tank drains and refills), SPACE handbrake.
- Grass slows you down, walls bump you, cars push each other apart, and there's a WRONG WAY warning.
- **Phones get on-screen buttons** (◀ ▶ GAS BRAKE NITRO).
- Physics runs at a fixed 120 Hz, so slow and fast devices drive the same.

**Finishing**
- Cross the line after lap 3 and you see the results table. The server times the race, so clocks can't cheat.
- Once everyone has finished, results stay up for 9 seconds, then everyone returns to the LAN room automatically.
- If someone is still out there, they get 45 seconds after the winner.
- The LAN room then shows a **LAST RACE** results card. Ready flags reset, so READY again for a rematch.

New messages: client → `race-finish {bestLapMs}` · server → `race-results {results}`. `race-ended` now carries `results`. `vehicle-state` also carries `lap` and `progress`.

## Update 3: tyres, hydration, pit stops, F1 flags, race length

**Server is now v4.** Restart `node server.cjs` and check the banner says `HYBRID LAN SERVER v4`.

**Race length**: the host picks **3, 5, 6, 8 or 10 laps**, on the host card or in the room's Race tab. The default is 5.

**Tyre checker** (bottom-right): wear on all 4 tyres (FL FR RL RR), compound, temperature and grip.
- **S Soft** (red): most grip, wears fastest (about 3–4 laps). **M Medium** (yellow): balanced, you start on these. **H Hard** (white): least grip, lasts longest.
- Corners wear the outside tyres, throttle wears the rears, and handbrake or running off track wear them all faster.
- Tyres have a temperature window. Cold or overheated tyres lose grip. Worn tyres fall off a cliff after 60%, and at 0% you get a **puncture**.
- Your race engineer radios "Box, box!" when the tyres are going off.

**Driver hydration** (bottom-left): drains while you race, faster in the day heat.
- Below 40% the driver gets sloppy (steering wobble, a bit slower). Below 15% the screen pulses red.
- **Hold H** (📱 tap 💧) to sip from your drinks bottle. A pit stop refills the bottle.

**Pit lane**: entry is at the end of the last corner, on the right of the main straight. The exit rejoins after the start line.
- 80 km/h **pit limiter** in the lane (automatic).
- Pick your next tyres with **1 / 2 / 3** (or tap S / M / H). Stop in the **yellow box**, and a 3-second stop fits new tyres, refills the bottle and gives hydration back. GO GO GO!

**F1 flags** (banner at the top, plus marshal posts around the track that light up):
- 🟩 **Green**: race start, sector cleared, racing resumed.
- 🟨 **Yellow**: a big crash into a wall, or a car stopped on track, waves yellow in that sector for 8 s. Overtaking under yellow = **+5 s penalty**.
- ⬜ **White**: final lap.
- 🟥 **Red**: the host's **RED FLAG** button suspends the race. Everyone is capped to 80 km/h and the finish doesn't count. **GREEN FLAG · RESUME** restarts it.
- 🏁 **Chequered**: you've finished.

Results now show penalties and pit stops. Open the game with `?lan-debug` to get `window.__lanLocal` in the console for testing.

## Update 4: neon gauge HUD (`lanHud.tsx`, new file)

- **Bottom-left: RPM gauge.** Orange/red arc with a needle, a redline that flickers near the limiter, and the gear in the centre (previous · **current** · next) plus RPM. The **N₂O** arc on its right shows the nitro tank (glows brighter while boosting).
- **Bottom-right: speedometer.** Thick red arc, big digital KM/H, and a **D / N / R / PIT** drive box. The **💧 hydration** arc wraps its left side and turns amber and flickers when you're low.
- **Top-right: objective list.** Red title ("Win the race!", "Hold the lead!", "Race suspended!") with ✓ done items struck through and ▲ live tasks: current lap and position, yellow/red flags, "Box, box", "Drink water", pit-stop progress, penalties.
- Tyre checker sits under the objectives. Minimap and standings moved to the left column. Controls are shown on the grid before the lights.
- Gauges animate every frame straight from the car (no React re-render), so the needles stay smooth.

## Update 5: realistic look, sound and handling

New files: `lanCar.tsx`, `lanWorld.tsx`, `lanAudio.ts`. Changed: `LANRaceScene.tsx`, `lanHud.tsx`, `lanStyles.ts`.
No new npm packages; it only uses `three`, `@react-three/fiber` and `@react-three/drei`, which you already have.

### Your own car model
Put your model at **`public/models/car.glb`** (so it loads from `/models/car.glb`). Every car in the race uses it automatically:
it's scaled to 4.6 m, centred and put on the ground. Materials named like `paint` / `body` / `carpaint` get each player's colour.
If the car drives backwards, set `CAR_MODEL_FLIP = true` at the top of `lanCar.tsx`. No file = the built-in supercar.

### Cars
Built-in GT supercar: shaped body with wheel arches and tumblehome, glass cabin, clearcoat paint with reflections,
spoked rims, brake discs and red calipers, splitter, diffuser, rear wing, exhausts, LED tail lights that **brighten when braking**.
Wheels **spin with speed** and the fronts **steer**. The body **rolls** in corners. There's a headlight beam at night.

### Track & world
Physical sky with a real sun (day/sunset) or stars (night). Reflections. Soft sun shadows that follow your car.
Textured asphalt with a **rubbered-in racing line and skid marks** in the corners, gravel traps, mowed-stripe grass.
Grandstands **full of fans**, trackside **sponsor boards**, palms and trees, **floodlight towers** (lit at night),
and a **city skyline** with lit windows at night.

### Driving feel
- Real **weight and slide**: the car's travel lags its heading, so it can drift (more on worn tyres, the handbrake or grass).
  Sliding scrubs speed and wears tyres.
- **Gearbox feel**: a short torque cut on every upshift. The shift lights and gauge follow it.
- **Cameras**: press **C** for chase, far chase or bumper cam. The camera swings out in a drift, leans into corners,
  shakes on kerbs/grass and on crashes, and the FOV widens with speed and nitro.
- **Sound** (press **M** to mute): engine note following RPM and throttle, tyre screech when sliding, wind roar,
  grass rumble, nitro hiss and crash thuds. Sound starts on your first key press or tap (browser rule).
- **Speed streaks** and vignette at high speed, and a red flash when you hit something.

### HUD
Same layout as your reference. The gauges now have **metal bezels and carbon faces**, a red needle, and **F1 shift lights**
(green → red → blue, all flash blue at the limiter). The speedo has 0–240 numerals. Panels are dark glass.

## Update 6: garage with your 7 car models (**server v5**, restart the server!)

New file: `lanCars.ts` (the garage list). Changed: `lanCar.tsx`, `LANLobby.tsx`, `LANRaceScene.tsx`, `lanServer.ts`, `lanStyles.ts`, `server.cjs`.

### Where the models go
Copy the `public/models/cars/` folder from this zip into your project's **`public`** folder, so you have:
```
overdrive-ts/public/models/cars/hypercar.glb
overdrive-ts/public/models/cars/track-day-coupe.glb
overdrive-ts/public/models/cars/drag-coupe.glb
overdrive-ts/public/models/cars/electric-sports-saloon.glb
overdrive-ts/public/models/cars/executive-sedan.glb
overdrive-ts/public/models/cars/minibus.glb
overdrive-ts/public/models/cars/auto-rickshaw.glb
```
If a model is missing, that car shows as the built-in GT instead (and the console says which file it couldn't find).

### The garage
New **GARAGE** tab in the LAN room. Pick your car and it spins on the podium in the middle of the room.
Everyone sees each other's car in the race. Your pick is remembered for next time. Cars lock once a race starts.

| Car | Speed | Accel | Handling | Notes |
|---|---|---|---|---|
| Hypercar | ★★★★★ | ★★★★ | ★★★★ | top-speed king |
| Track-Day Coupe | ★★★★ | ★★★★ | ★★★★★ | best in corners |
| Drag Coupe | ★★★★★ | ★★★★★ | ★★ | rockets off the line, slides in corners |
| Electric Saloon | ★★★ | ★★★★★ | ★★★ | instant torque |
| Executive Sedan | ★★★ | ★★ | ★★★ | heavy and steady |
| Overdrive GT | ★★★★ | ★★★ | ★★★★ | the built-in car |
| Danfo Bus | ★ | ★ | ★ | painted danfo yellow, for laughs |
| Keke Napep | ★ | ★★ | ★★ | for the bravest |

- Each player's colour goes on the car's paint (the livery stripes on the Track-Day Coupe). Glass, trim, lights and rims keep their real look. The danfo is always yellow, and the keke keeps its green/yellow.
- The wheels on the 5 cars and the danfo **spin and steer**. The keke model is one solid piece, so its wheels don't move.
- The chase camera sits higher and further back for the bus, the bumper cam sits at the right height for each car, and the name tags and nitro flames fit each car's size.
- To add another car: drop the `.glb` in `public/models/cars/`, add an entry in `lanCars.ts`, and add its id to `CAR_IDS` in `server.cjs`.

## Update 7: 14 cars + fixed garage screen

- `lanCars.ts` now has all **14 of your models** (plus the built-in GT): added V12 Grand Coupe, Mid-Engine Coupe,
  Super Saloon, Targa Sports, Classic V8 Fastback, Widebody Drift and Pocket Rocket. `server.cjs` knows them too, so **restart the server**.
- `ModelErrorBoundary.tsx`: wrap any `useGLTF` model with it so a missing file can't crash a screen.
- `lanCar.tsx` looks for models in `public/models/cars/` and then `public/models/`.

### Your garage screen (`src/OverdriveGarage.tsx`)
Fixed version of the garage file you sent:
- **Crash fixed**: models load from `/models/cars/…` (the old code asked for `/models/hypercar.glb`, which didn't exist).
- **Works offline**: `<Environment preset="city">` downloaded lighting from the internet and crashed without it.
  It's replaced with studio lights built in code.
- If a model is missing, it shows **"MODEL NOT FOUND: put the file at public/models/cars/…"** instead of crashing.
- **Paint actually works now**: it paints each car's real `Paint_…` material. The old code looked for "body", which these models don't have.
  New **Factory Finish** option shows the car's original colour. Every screen gets its own copy, so paint never leaks into the race.
- **All 14 cars** in the carousel, with tiers, prices, top speeds and stats. Starters are owned (Hypercar, Track-Day Coupe, Pocket Rocket,
  Executive Sedan, Danfo, Keke); the rest are unlockable.
- The camera buttons now glide smoothly to Front, Wheels and Rear. Neighbouring cars preload, so the arrows switch faster.
- **Pressing "SELECT RIDE" also sets your car in the LAN room.**
- Same props as before (`onBackToLobby`, `cash`, `setCash`, `equippedCarId`, …). Old ids `c1/c2/c3` still work.
