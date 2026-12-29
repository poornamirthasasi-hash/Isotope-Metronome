# Assets Directory

Store all static media resources for **G1367: Isotope Metronome** here.

## Folder Layout

- `audio/` — Sound effects, metronome clicks, isotope resonance samples, and ambient loops (`.wav`, `.ogg`, `.mp3`).
- `images/` — Sprites, textures, UI icons, and background artwork (`.png`, `.svg`, `.webp`).
- `fonts/` — Optional self-hosted font files (`.woff2`).

## Naming Conventions

- Use lowercase `kebab-case` filenames (e.g., `pulse-accent.ogg`, `isotope-ring.svg`).
- Keep audio normalized and prefer `.ogg` or `.mp3` for music/loops and short `.wav`/`.ogg` files for tight timing SFX.
- Note: The starter foundation synthesizes metronome cues via Web Audio API in `js/game/audio.js`, so no binary audio files are required to run immediately.
