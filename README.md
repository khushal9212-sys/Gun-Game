# ASSAULT PROTOCOL — Tower Assault



A small top-down action game built with plain HTML, CSS, and JavaScript. No build step, no packages, and no external assets.



Three modes ship in the same build:



- **Tower Assault (campaign, 1 player):** Three turreted watchtowers are locking down a walled industrial yard. Fight through escalating hostile waves, use cover, and destroy all three towers to clear the sector.

- **Sandbox (free play):** Survive escalating rounds against role-based bots and six active watchtowers across four regions. Select Easy, Normal, Hard, or Extreme before starting. You have three lives per run.

- **Moving Guns (local 2-player arena):** Two players share one keyboard and drive mobile gun-fighters around a duel grid. Move to aim, shoot your rival, and grab power crates (Big Cannon, More Guns, Laser, Speed, Shield, Extra Life), first to 5 kills wins.



## Play



Open `index.html` in Chrome, Edge, or Firefox.



Phones and tablets automatically show touch controls. Landscape is recommended. Use the left stick to move and the right stick to aim and fire. The Fire button also fires in the last aim direction. Use the on-screen buttons for weapons, reload, dash, map and pause. Local duel supports two touch sticks and separate fire buttons.

Desktop browsers support a keyboard and mouse.



From the main menu, choose **Tower Assault** for the campaign, **Sandbox** for free play, or **Moving Guns** to start a local duel. The regional preview and difficulty selector are available in the menu.


## Tower Assault controls

Move the mouse to aim freely. Hold the left mouse button to fire and use the wheel to switch weapons.



| Input | Action |

| --- | --- |

| `W A S D` or arrow keys | Move |

| Mouse movement | Aim |

| Left mouse button (hold) | Fire |

| Mouse wheel or `1`–`6` | Switch weapon |

| `R` | Reload |

| `Shift` | Dash (brief invulnerability) |

| `Esc` or `P` | Pause |

| `M` | Toggle audio |



## Moving Guns controls (2 players, one keyboard)



| Input | Player 1 (teal) | Player 2 (amber) |

| --- | --- | --- |

| Move + aim | `W` `A` `S` `D` | Arrow keys |

| Fire | `Space` or `F` | `Enter`, `/` or `Numpad 0` |

| Pause / resume | `Esc` or `P` (shared) | |

| Rematch on result screen | `Enter` or click **REMATCH** | |



### Moving Guns field notes



- Each gun-fighter is a mobile tank with a turret. You have no separate aim control: the barrel swings toward the direction you drive, so where you move is where you shoot.

- Concrete blocks stop bullets and block movement. The arena is rotationally symmetric, so both spawns have the same cover.

- A hit deals 20 damage. Gun-fighters have 100 HP, so five hits eliminate a rival.

- Eliminated fighters reboot on their spawn pad after 1.6 seconds with a short spawn shield. Bullets bounce harmlessly off a shielded fighter.

- Shots are on a 0.34-second cooldown. Downed players cannot be hit again until they respawn.

- First player to reach 5 kills wins the match. The result screen offers a rematch or a return to the main menu.

- Both players can reposition and fire at the same time; the game keeps separate key maps per player.



### Moving Guns power crates



- Glowing power crates drop onto the grid about 2.6 seconds after **FIGHT**, then roughly every 5 seconds while fewer than 3 are on the floor. Drive over a crate to collect it. A ring on the floor shows how long the crate has left, and it blinks before timing out.

- **Big Cannon** (orange, 8s): slow single shells that deal 50 damage with heavy knockback and a slow 0.92-second cycle.

- **More Guns** (yellow, 8s): each trigger pull fans out three pellets at 13 damage each.

- **Laser** (magenta, 6.5s): hold fire for a continuous beam that burns the target for 7 damage every 0.09 seconds. Concrete blocks the beam.

- **Speed** (blue, 8s): +50% movement speed with speed streaks behind the gun.

- **Shield** (violet, 8s): incoming damage is cut to 40%.

- **Extra Life** (green): absorbs one lethal hit, restores 35 HP and grants a brief grace period. Tokens stack up to 2; picking up another at the cap repairs 25 HP instead.

- Only one weapon crate can be active at a time — a new weapon overrides the previous one. Speed, Shield and Extra Life stack alongside it.

- Active power-ups appear as colored chips under each player's HUD card. Downed players lose all power-ups when they respawn, and all timers freeze while the game is paused.



## Campaign field notes



- The M9 pistol has unlimited reserve ammo, so you can always finish the fight.

- The VX-9 is fast and accurate, and the BR-12 spreads shots at close range. The Prism Array fires a three-shot spread, the Nova Pulse delivers a slow high-impact shot, and the Arc Stream offers tight, rapid shots.

- Mouse aim eases toward the cursor using frame-rate-independent smoothing.

### Sandbox survival



- Missions rotate between defense, retrieval and escort. Defense requires holding the marked area for 12 seconds. Retrieval automatically collects and delivers data at the beacons. Escort automatically activates the survey unit when you approach it, then requires leading it to the exit.

- Complete three missions to unlock extraction. Approach the extraction beacon automatically, then remain within its zone for eight seconds. Press Q to switch tracking between the current mission and extraction, or continue playing.

- Tab opens the world map and shows equipped items and active set bonuses. Choose equipment after missions or when collecting equipment caches. Weapon, armor and utility slots offer tradeoffs. Two matching items activate a set bonus.

- Ashfall builds weapon heat and jams switching until you cool down outside. Frostgrave reduces movement speed, Dune adds fog and increases shot spread, and Ironspine contains dense rock obstacles. Ground Zero attracts more enemies. Effects apply throughout each region. Landmarks and terminals activate automatically when approached.

- Bots deploy in visible groups, share recent sightings, patrol mission areas and choose different positions by role. They replan when stuck and adjust their approach when they detect repeated player routes. Heavy bots have marked weak points.

- Watchtower patterns have charge and exposed phases. Approach a tower override panel to expose its core temporarily. Towers rebuild 12 seconds after destruction.

- Loot ranges from Common through Uncommon, Rare, Epic and Legendary. Events include supply drops, elite arrivals, tower surges and temporary outages.



### Sandbox power-ups

Random pickups include shields, support drones, lasers and bomb drops. Shields absorb damage, drones assist against nearby enemies, lasers replace normal firing briefly, and bomb drops create a delayed area burst. Open the power guide in the main menu for details.

### Campaign combat notes



- Concrete barriers stop bullets. Wooden crates can be destroyed.

- Red lasers mean a watchtower is about to fire.

- Yellow crates drop ammo; teal crates heal. Watchtowers always drop both.

- Destroy all three towers to win. You do not have to eliminate every hostile.



## Technical



- Canvas 2D rendering with procedural industrial floors and effects; the Moving Guns arena is drawn on the same canvas via its own fixed-size (1600 × 1000) world scaled to fit the window.

- Circle/rectangle collision, segment-traced bullets, and local steering.

- Grid-based A* navigation for campaign enemies behind walls.

- Synthesized WebAudio sound effects (`M` toggles audio).

- Best campaign score saved in `localStorage`.

- Mode state lives behind `G.mode` (`"campaign"`, `"sandbox"` or `"arena"`). The arena keeps its own player, wall, bullet, and power-crate lists. Power-up crates are data-driven through `ARENA_POWERUPS` (label, kind, color, duration, spawn weight), and the arena reads input through a per-player key map in `arenaInput(player)`, so it can later be driven by bots or networked players instead of a local keyboard.

- Headless Chrome checks ship in the repo: `node smoke-test.mjs` and `node test-game.mjs` (the latter uses `?debug=1` and the `window.__IRON_VEIL__` debug API). Set `IV_OUT` to redirect their screenshots to another folder. Run `node sandbox-test.mjs` to check sandbox spawning, difficulty, loot, redeployment and pause behavior. With `?debug=1`, the arena debug API also exposes `spawnPickup(type, x, y, ttl)`, `clearPickups()`, `setNextPickup(seconds)` and `setArenaBuffs(index, patch)` for power-up testing.


Run `node powers-test.mjs` to verify the sandbox power pickups.

Run `node mobile-test.mjs` to check phone touch controls with Chrome emulation.

## Tower Assault campaign

Complete five finite missions across changing regions. Disable the towers, then activate or hold the marked relays. Choose campaign difficulty and customize three carried weapons from the main menu. Destructible crates drop ammo for the equipped loadout.
