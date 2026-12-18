# Windows acceptance evidence — issue #19, build at `c971e0610df1e858a4335c7808cf911926f453a4`

Evidence-only branch (no PR intended). Screenshots captured from the **actual packaged
portable EXE** built from `c971e06` (main at fetch/build time; Sol's Windows acceptance
script, issue #19 comment 7853363891), driven over CDP with a fresh offline profile.

- EXE: `nocturnals-desktop 0.1.0.exe` — 114,887,437 bytes,
  SHA-256 `90fc55bac887e5ea6bbde031185ab10a0fdb7fbddc04e406c9e75aefc969b2cf`
- Host: Windows 11 Home, build 26200, AMD64, Electron 39.2.7 / Chromium 142.0.7444.235
- `*-100.jpg` — OS scaling 100% (AppliedDPI 96), devicePixelRatio 1
- `*-150.jpg` — 150% scaling pass via `--force-device-scale-factor=1.5`, devicePixelRatio 1.5
  (OS-wide display scaling left untouched)
- Images are JPEG q92 copies of the lossless PNGs preserved on the build seat
  (`C:\Users\kyleb_ypppor6\octurnals-build-evidence\c971e06\`, 20 PNGs + full JSON evidence)

| file | shows |
|---|---|
| board-100 / board-150 | hotseat board: both gods (♰ Mother Mulch / ☽ Sanguina), crest + power labels, active halo, 5+5 slots, HP 30, Moonlight 1/1 |
| ascend-choice-100 / -150 | evolution UI: Ascend choice with paired portraits (Rotling → Corpsebloom), cost 1 ☾ on Full Moon, "Rotling enters the Mulch" |
| board-after-ascend-100 / -150 | evolution result: Corpsebloom 2⚔/4♥ in Rotling's slot (stable slot, same unit id) |
| codex-trainline-100 / -150 | Codex Train Line: all three paintings (Spawn/Stalker/Dreadform), no clipping |

Full DONE report with exit codes, hashes, and untested-case list: issue #19.