# Third-party assets

## Interface font: Chiron GoRound TC (昭源環方)
- File: `client/src/ui/assets/fonts/cat-goround.woff2`, a subset with only the characters the project uses (915 characters, 402 KB), weights 500–900. Served from our own build, no CDN.
- Source: <https://github.com/google/fonts/tree/main/ofl/chirongoroundtc>
- Licence: SIL Open Font License 1.1, full text in `client/src/ui/assets/fonts/OFL.txt`.
- The letters of the logo (`client/src/ui/components/logoLetters.ts`) are outlines of the same font; the cat face, icons and layout are original.
- After adding Chinese text, regenerate with `python tools/ui/fonts.py "ChironGoRoundTC[wght].ttf"`. Until then a missing character shows in the system font.

## Character portraits
- `client/src/ui/assets/portraits/*.webp` are renders of our own models, made with `node tools/ui/portraits.mjs`.
