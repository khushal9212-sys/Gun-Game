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

Weapon caches pause play for a quick choice of one of three run-long, weapon-specific mods. A new cache replaces the previous mod; ammo crates remain direct ammo pickups. The SMG Overdrive trades shot damage for firing speed, the shotgun Breacher trades reserve ammo for pellet damage, and the Stabilizer trades damage for tighter spread on the selected other weapon.

The arsenal includes spread, automatic, heavy and special weapons. Havoc uses splash damage, Lance Rail pierces targets, and Ricochet Rifle bounces off walls.

Towers include burst, field, pulse, sentinel, cinder, skyfall and hive variants. Their warnings and recovery windows make attacks readable. The Citadel Overlord cycles through fire, airstrike and swarm attacks and accelerates at roughly 66% and 33% health.

## Moving Guns

A local two-player duel on a shared keyboard or touch screen. Player 1 moves and aims with WASD and fires with Space or F. Player 2 uses the arrow keys and fires with Enter, slash or Numpad 0. Movement sets the turret direction. Concrete blocks provide cover, power crates change abilities, and eliminated players respawn after a short delay. First to five eliminations wins.

## Audio and video assets

The assets supplied with the project are installed in `assets/audio/` and `assets/video/`. The intro uses the separately supplied `intro.mp4`. The manifest at [assets/media-manifest.json](assets/media-manifest.json) connects the intro, five region clips and four one-shot cues. [assets/asset-manifest.json](assets/asset-manifest.json) lists all generated sounds, both audio formats and their intended game events.

The intro starts from the opening screen’s Continue click, so the browser treats it as a user action and plays the video with its original audio instead of muted autoplay. It can play for up to eight seconds and can be skipped. Region clips appear as short, non-blocking cues when entering a region. The game checks for reduced motion before starting the intro. Sound effects include menu selection and confirmation, weapon switching, reloads, empty magazines, ammo, shield, support drones, laser, bomb warning and impact, tower charge and attack, rank promotion, crate opening and defeat. Procedural game sounds remain as fallbacks. The victory and boss phase use the supplied sound with the synth as a fallback, avoiding doubled audio. Five ambient files loop during play and fade when pausing, returning to the menu or changing regions. Volume and mute settings apply to the supplied sounds.

The media loader uses HTTP or HTTPS. When opening the game directly from `file://`, external clips and sounds are skipped while the built-in game audio remains available. Run a local server to try the supplied media.

## Verification

The Node.js tests use headless Chrome through the DevTools protocol. They expect Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` on Windows.

Run the tests sequentially from the repository root.

```sh
node Test/smoke-test.mjs
node Test/test-game.mjs
node Test/campaign-test.mjs
node Test/sandbox-test.mjs
node Test/powers-test.mjs
node Test/mobile-test.mjs
node Test/regression-test.mjs
```

The suite covers menu and gameplay screenshots, all campaign missions, Sandbox missions and regions, weapon and power-up behavior, touch controls, loaded video overlays, audio decoding and JavaScript errors. It measures all five 26-second ambient files at their 1–25 second loop points. Smoke and gameplay screenshots are saved in the folder selected by `IV_OUT`.
