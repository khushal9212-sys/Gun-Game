# Assault Protocol media: integration notes

Instructions for the coding model. **Do not change game logic.** Only add media calls.

## 1. No code needed
Copy `assets/` into the project root, next to index.html. `game.js` already reads `assets/media-manifest.json`, which covers the intro, the 5 region clips and 4 cues (mission complete, boss phase, extraction complete, victory).
Serve over http(s); the loader is disabled on file://.

## 2. Optional hooks for the other sounds
Add `<script src="assets/asset-audio.js"></script>` before game.js, then:
- In `Sound.init()`, `setVolume()` and `toggle()` call `AssaultSFX.setLevel(volume, muted)`; also call it once at startup.
- One-shots: `AssaultSFX.play("reload-start")`; tower charge: `AssaultSFX.play("tower-charge", {rate: 1.2 / tower.chargeMax})`.
- Ambience: each frame, `AssaultSFX.ambient(G.state === "playing" && currentTerrain() ? currentTerrain().name : null)`. It only reacts to changes.
- Where a row says "replace", remove the old synth call so the two do not stack. Otherwise choose one by ear.

## 3. Things to check
- `cue-victory` plays on top of the existing `Sound.victory()` synth, and `cue-boss-phase` on top of `towerWarning("boss")`. If it sounds busy, remove the synth call or set `"enabled": false` on the slot.
- Do not also call `AssaultSFX.play()` for rows marked ALREADY WIRED.
- `styles.css` was not available, so confirm the region clip and intro are sized well (`object-fit: cover`; the important art is centred).
- Videos carry no gameplay information. The game already shows the region name over the clip.
- MP3 ambience has 1 s of wrap-around padding at each end: loop from 1.0 to 25.0 s. The helper does this.

## 4. Manifest
| Filename | Purpose | Duration (s) | Format | Loops | Suggested trigger |
|---|---|---|---|---|---|
| `assets/audio/menu-select` | Menu selection | 0.07 | OGG + MP3 | No | Region / bot / option buttons (selectRegion, selectBot) |
| `assets/audio/menu-confirm` | Menu confirmation | 0.26 | OGG + MP3 | No | Operation cards, Deploy again, Rematch (bindEvents) |
| `assets/audio/weapon-switch` | Weapon switching | 0.2 | OGG + MP3 | No | selectWeapon(), replaces Sound.click() there |
| `assets/audio/reload-start` | Reload start | 0.34 | OGG + MP3 | No | startReload(), with Sound.reload() |
| `assets/audio/reload-finish` | Reload finish | 0.26 | OGG + MP3 | No | finishReload(), with Sound.reloadDone() |
| `assets/audio/empty-magazine` | Dry fire | 0.11 | OGG + MP3 | No | handleEmptyMagazine(), with Sound.empty() |
| `assets/audio/ammo-pickup` | Ammo pickup | 0.3 | OGG + MP3 | No | collectPickup() when pickup.type is "ammo" |
| `assets/audio/shield-activate` | Shield on | 1.0 | OGG + MP3 | No | activateSandboxSpecial("shield") |
| `assets/audio/shield-deplete` | Shield gone | 0.95 | OGG + MP3 | No | When shieldPoints drops from >0 to 0 (damagePlayer or timer expiry) |
| `assets/audio/drone-arrive` | Support drones | 1.0 | OGG + MP3 | No | activateSandboxSpecial("support"), when drones are created |
| `assets/audio/laser-activate` | Laser power | 0.75 | OGG + MP3 | No | activateSandboxSpecial("laser") |
| `assets/audio/bomb-warning` | Bomb incoming (matches 1.25 s delay) | 1.2 | OGG + MP3 | No | activateSandboxSpecial("burst") |
| `assets/audio/bomb-impact` | Bomb blast | 1.55 | OGG + MP3 | No | updateSandboxPowers() when a burst effect delay reaches 0 |
| `assets/audio/tower-charge` | Tower charging | 1.2 | OGG + MP3 | No | Charge start in updateCampaignTowers / updateSandboxTowers; playbackRate = 1.2 / chargeMax |
| `assets/audio/tower-attack` | Tower fires | 0.8 | OGG + MP3 | No | Where Sound.towerShot() is called (replace it) |
| `assets/audio/boss-phase` | Boss phase change | 2.55 | OGG + MP3 | No | updateBossPhase(): ALREADY WIRED as cue-boss-phase |
| `assets/audio/mission-complete` | Mission done | 1.75 | OGG + MP3 | No | Campaign: ALREADY WIRED as cue-mission-complete. Sandbox: completeMission() |
| `assets/audio/extraction-available` | Extraction opens | 1.85 | OGG + MP3 | No | updateCampaignMission() when phase becomes "extract"; offerGear() when sandboxRun.extraction is set |
| `assets/audio/extraction-complete` | Successful extraction | 2.25 | OGG + MP3 | No | finishSandboxRun(true): ALREADY WIRED as cue-extraction |
| `assets/audio/rank-promotion` | Rank up | 1.65 | OGG + MP3 | No | killEnemy(): when currentRank().level rises after career.kills++ |
| `assets/audio/crate-open` | Reward crate | 1.3 | OGG + MP3 | No | "Open reward crate" action in finishSandboxRun() |
| `assets/audio/victory` | Victory | 3.5 | OGG + MP3 | No | triggerEnd("victory"): ALREADY WIRED as cue-victory; also arenaWin() |
| `assets/audio/defeat` | Defeat | 3.3 | OGG + MP3 | No | triggerEnd("defeat"), with or instead of Sound.defeat() |
| `assets/audio/ashfall-ambient` | Ambient bed, Ashfall | 24.0 | OGG + MP3 | Yes | While playing and currentTerrain().name is this region; crossfade; stop on menu/pause/end |
| `assets/audio/frostgrave-ambient` | Ambient bed, Frostgrave | 24.0 | OGG + MP3 | Yes | While playing and currentTerrain().name is this region; crossfade; stop on menu/pause/end |
| `assets/audio/dune-ambient` | Ambient bed, Dune | 24.0 | OGG + MP3 | Yes | While playing and currentTerrain().name is this region; crossfade; stop on menu/pause/end |
| `assets/audio/ironspine-ambient` | Ambient bed, Ironspine | 24.0 | OGG + MP3 | Yes | While playing and currentTerrain().name is this region; crossfade; stop on menu/pause/end |
| `assets/audio/ground-zero-ambient` | Ambient bed, Ground Zero | 24.0 | OGG + MP3 | Yes | While playing and currentTerrain().name is this region; crossfade; stop on menu/pause/end |
| `assets/video/intro` | Cinematic intro | 8.0 | MP4 (H.264/AAC) + WebM (VP9/Opus) | No | ALREADY WIRED: plays once after the boot screen (muted) |
| `assets/video/region-ashfall` | Region transition | 3.0 | MP4 (H.264) + WebM (VP9) | No | ALREADY WIRED: Media.regionCue() on region entry |
| `assets/video/region-frostgrave` | Region transition | 3.0 | MP4 (H.264) + WebM (VP9) | No | ALREADY WIRED: Media.regionCue() on region entry |
| `assets/video/region-dune` | Region transition | 3.0 | MP4 (H.264) + WebM (VP9) | No | ALREADY WIRED: Media.regionCue() on region entry |
| `assets/video/region-ironspine` | Region transition | 3.0 | MP4 (H.264) + WebM (VP9) | No | ALREADY WIRED: Media.regionCue() on region entry |
| `assets/video/region-ground-zero` | Region transition | 3.0 | MP4 (H.264) + WebM (VP9) | No | ALREADY WIRED: Media.regionCue() on region entry |
