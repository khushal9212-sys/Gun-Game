# Assault Protocol

A top-down browser action game built with HTML, CSS and JavaScript. The game runs locally without a build step. Optional media can be served alongside it.

## Play

Open `index.html` in a modern browser, or serve the repository over HTTP:

```sh
python -m http.server 8000
```

Open `http://localhost:8000`. HTTP or HTTPS is needed for the optional media manifest and clips. The game remains playable without them.

The operations console offers Tower Assault, Sandbox and Moving Guns. Customize three weapon slots before deployment. Campaign difficulty has Easy, Normal and Hard settings. Sandbox also offers Extreme. The field atlas and bot guide provide regional and enemy descriptions.

## Controls

| Input | Tower Assault and Sandbox |
| --- | --- |
| WASD or arrow keys | Move |
| Mouse | Aim freely |
| Hold left mouse | Fire |
| Mouse wheel or 1–3 | Select an equipped weapon |
| R | Reload |
| Shift | Dash |
| Tab | Open or close the map |
| Q | Change Sandbox objective tracking |
| H | Toggle the controls guide |
| Esc or P | Pause |
| M | Toggle audio |

Objectives and nearby pickups activate automatically. Weapon switching can be locked in Ashfall. The audio toggle and volume sliders are available in the interface.

Touch controls appear automatically on touch devices. Use the left stick to move, the right stick to aim and fire, or hold Fire to shoot in the last aim direction. Next, Reload, Dash, Map, Track and Pause are available as appropriate. Landscape gives the controls more room. Moving Guns uses separate sticks and fire buttons for both players.

## Tower Assault

Complete five finite missions. Towers and enemy pressure vary by stage, and campaign difficulty adjusts the challenge.

| Mission | Region | Objective |
| --- | --- | --- |
| Frost Relay | Frostgrave | Reach and defend the relay for 8 seconds, survive the marked airstrike, disable the towers, then hold the extraction beacon for 4 seconds. |
| Sand Relay | Dune | Disable the towers, then activate two relays. A marked airstrike can interrupt the encounter. |
| Ember Relay | Ashfall | Disable the towers and hold the relay for 5 seconds. Heat can lock manual weapon switching. |
| Summit Relay | Ironspine | Break the garrison and activate two relays. The second relay triggers an alarm encounter. |
| Citadel Relay | Ground Zero | Defeat the Overlord and remaining towers, then hold the relay for 8 seconds under marked hazards. |

The next stage retains your score, elapsed time, weapon state and remaining health, with a small health recovery. The final mission leads to victory. Concrete provides cover and destructible crates can drop supplies.

## Sandbox

Survive escalating rounds with three lives. Difficulty changes bot and tower pressure. Squads deploy visibly and use role-based goals, shared sightings, searching and local separation.

- Defense requires holding a marked area. Retrieval carries data between beacons. Escort leads a survey unit to its destination.
- Complete three missions to unlock extraction, then hold its zone for eight seconds. Use Q or the touch Track button to change the tracked objective.
- Terminals, equipment caches, regional events and tower override panels offer optional opportunities. Override panels temporarily expose a tower core. Sandbox towers can rebuild after destruction.
- Equipment uses weapon, armor and utility slots. Matching sets provide bonuses. Pickups range from Common to Legendary.
- Shields, support drones, lasers, bombs and other power-ups provide temporary effects. After a run, open a reward crate for a supply bonus on the next Sandbox run.
- Lifetime kills determine rank, from Recruit through Protocol Zero. Rank and crate rewards are stored in the browser when storage is available.

### Regions

| Region | Effect |
| --- | --- |
| Ashfall | Heat builds while inside. After 4 seconds, manual switching locks. Firing and reloading remain available. When a magazine empties during the lock, the game returns to the default first slot. Leave to cool down. |
| Frostgrave | Snow slows movement. |
| Dune | Fog reduces visibility and sand increases shot spread. |
| Ironspine | Dense rocks and obstacles shape routes. |
| Ground Zero | The shield-shaped central region has higher enemy pressure and no outer-region terrain penalty. |

The atlas uses a shield outline for Ground Zero and symbols for the four surrounding regions.

## Weapons and towers

Carry three configured weapons. The standard first slot is the M9, which has unlimited reserve ammo. Outside the Ashfall lock, an empty magazine reloads if reserve remains. When total ammo is depleted, the game selects another available carried weapon.

Sandbox can drop temporary weapons. A temporary gun has one magazine and is discarded when switched away or emptied. A pickup matching a carried weapon instead restocks it. Temporary weapon status and ammo appear in the weapon HUD.

The arsenal includes spread, automatic, heavy and special weapons. Havoc uses splash damage, Lance Rail pierces targets, and Ricochet Rifle bounces off walls.

Towers include burst, field, pulse, sentinel, cinder, skyfall and hive variants. Their warnings and recovery windows make attacks readable. The Citadel Overlord cycles through fire, airstrike and swarm attacks and accelerates at roughly 66% and 33% health.

## Moving Guns

A local two-player duel on a shared keyboard or touch screen. Player 1 moves and aims with WASD and fires with Space or F. Player 2 uses the arrow keys and fires with Enter, slash or Numpad 0. Movement sets the turret direction. Concrete blocks provide cover, power crates change abilities, and eliminated players respawn after a short delay. First to five eliminations wins.

## Optional media

The slot definitions are in [assets/media-manifest.json](assets/media-manifest.json). The repository currently provides the manifest and SVG marks, with no audio or video clips required.

| Slots | Expected files under `assets/media/` |
| --- | --- |
| Intro | `intro.webm` |
| Region clips | `region-ashfall.webm`, `region-frostgrave.webm`, `region-dune.webm`, `region-ironspine.webm`, `region-ground-zero.webm` |
| Audio cues | `cue-mission-complete.ogg`, `cue-boss-phase.ogg`, `cue-victory.ogg`, `cue-extraction.ogg` |

Place optional original media at those paths and serve over HTTP or HTTPS. The game probes for files and skips missing ones. Intro video is muted and skippable. Region clips appear as short, non-blocking cues. Reduced-motion preferences skip the intro. Audio cues respect mute and volume settings, and the built-in synthesized sounds remain available.

## Verification

The test scripts use Node.js and headless Chrome via the DevTools protocol. They expect Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` on Windows. Update the executable path in the scripts if your installation differs.

Run the suite sequentially from the repository root:

```sh
node smoke-test.mjs
node test-game.mjs
node campaign-test.mjs
node sandbox-test.mjs
node powers-test.mjs
node mobile-test.mjs
node regression-test.mjs
```

The checks cover menu and gameplay rendering, campaign progression, Sandbox missions and regions, weapon behavior, power-ups, touch input, media fallbacks and JavaScript exceptions. The regression suite also serves a local HTTP page to check manifest loading.

`smoke-test.mjs` and `test-game.mjs` write screenshots. Set `IV_OUT` to an existing directory to redirect their output. `mobile-test.mjs` writes a portrait screenshot when `IV_OUT` is set.

## Project layout

- `index.html` contains the console, HUD and touch controls.
- `styles.css` contains responsive UI and HUD styling.
- `game.js` contains game simulation, rendering, input and audio integration.
- `terrain.js` renders the procedural atlas and defines shield geometry.
- `assets/` contains SVG marks and the optional media manifest.
