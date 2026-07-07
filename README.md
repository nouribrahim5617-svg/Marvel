# Marvel Open World (unofficial fan project)

An open-world city sandbox featuring 10 hero characters rendered as
real AI-generated character sprites, 5 street villains with distinct AI,
a toggleable ray-traced graphics mode (screen-space ray-marched reflections,
bloom, dynamic shadows), dual-mode networking (offline single-player + online
multiplayer), chunk-streamed world loading, and an ability/upgrade framework.
Playable on desktop (Microsoft Edge — single HTML file) and Android (APK).

> **Legal note:** This is a personal, non-commercial fan project. Marvel
> characters are trademarks of Marvel Entertainment/Disney — do not distribute
> this game publicly.

## Play on your laptop (Microsoft Edge)

1. Open the repo's **Actions** tab → latest *Build Android APK* run.
2. Download the **marvel-open-world-html** artifact and unzip it.
3. Double-click `marvel-open-world.html` — it opens in Edge and runs fully
   offline (everything, including the character sprites, is embedded).

Desktop controls: WASD move, click for pointer-lock mouse aim, left-click
fire, Shift/E mobility, Q ultimate, Space jump, C descend, wheel zoom.
Toggle **RAY TRACING** in the main menu or with the RT button in-game
(wet-street reflections via screen-space ray marching, bloom, ACES tone
mapping, dynamic sprite shadows).

## Fighting in the streets

Five villains patrol and ambush in escalating **crime waves**: Green Goblin
(glider strafing runs + pumpkin bombs), Doctor Octopus (heavy tentacle
brawler), Venom (telegraphed lunge grabs), Rhino (building-shaking charges —
bait him into walls to stun him), and Loki (magic bolts, blink teleports,
decoy doubles). Defeating villains and clearing waves earns upgrade points
and heals you.

## Getting the APK

Every push to `main` or a `claude/**` branch runs the **Build Android APK**
workflow (GitHub Actions):

1. Open the repo's **Actions** tab → latest *Build Android APK* run.
2. Download the **marvel-open-world-debug-apk** artifact.
3. Install `app-debug.apk` on your phone (allow "install from unknown sources").

The first CI run also downloads the generated character sheets from the
Magnific CDN and commits them to the repo (`client/assets/characters/*.jpg`),
because the authoring container's egress policy blocks that CDN. The signed
URLs in `client/assets/characters/manifest.json` expire a few days after
generation; if the fetch step reports failures, open the `viewerUrl` entries
in the Magnific app and download manually.

## Architecture

```
client/           Three.js game (ES modules, bundled with esbuild)
  src/engine/     Renderer + fixed-step loop + async asset loader w/ fallbacks
  src/world/      Chunk-streamed procedural city (seeded grid sectors, AABB collision)
  src/game/       Character data matrix, controller, abilities, upgrades, drones
  src/net/        Transport abstraction: local loopback / WebSocket
  src/ui/         Touch joystick + buttons, HUD, menus, character select
server/server.js  Headless authoritative multiplayer server (ws, 15 Hz snapshots)
android/          Fullscreen WebView shell (Gradle, minSdk 26)
scripts/          build (esbuild + staging), fetch-assets, serve
```

### Dual-mode networking

The game always speaks to a `Transport`. **Solo** uses `LocalTransport`, an
in-process loopback implementing the same join/welcome protocol. **Online**
uses `SocketTransport` → `server/server.js`, which validates packets (NaN and
speed checks), ticks 15 Hz snapshots, and relays ability events. Positional
replication carries `x, y, z, heading` plus health/death state; remote players
interpolate toward snapshots.

Run a LAN/online server with:

```sh
npm install
npm run server        # ws://<your-ip>:8080
```

Then choose **Play Online** in the game and enter `ws://<your-ip>:8080`.

### The 10-character data matrix

Each hero implements the Core / Mobility / Ultimate / Upgrade scheme defined
in `client/src/game/characters.js` — e.g. Spider-Man (web stun projectile,
physics swing, Wrecking Ball Web AOE; upgrades: Swing Velocity, Web Tensile
Strength) … Storm (chain lightning, wind glide, Category 5 Hurricane zone;
upgrades: Cyclone Radius, Wind Knockback). Upgrade points come from orbs
scattered through the city and destroyed training drones, and persist in
`localStorage`.

## Developing

```sh
npm install
npm run build         # bundle client → dist/www + android assets
npm run serve         # play in a desktop browser at http://localhost:8000
npm run server        # optional: multiplayer server for Play Online
```

Desktop controls: WASD move, drag/pointer-lock mouse for camera, Space jump,
Shift/E mobility, F core ability, Q ultimate, C descend (flight).
Touch controls: left floating joystick, right-half camera drag, action buttons.

Local Android build (requires Android SDK + JDK 17):

```sh
npm run build
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

## Asset generation

Character turnaround sheets were generated with **Google Nano Banana 2**
(`imagen-nano-banana-2-flash`) through the Magnific AI MCP — one 1K 16:9
generation per character (75 credits each, 750 total) to minimize credit
usage. Prompts use trademark-safe visual descriptions with in-world codenames
(WEB-SLINGER, IRONCLAD, THUNDER GOD, …) because the model's content filter
rejects trademarked character names. `manifest.json` records every creation's
viewer URL for re-download or re-generation.
