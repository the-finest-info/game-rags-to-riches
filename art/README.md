# Art

`splash-screen.jpeg` is the picture of the title screen. It was made for this game in December 2026 with
Google's image generator Nano Banana, from a prompt written by Gemini and Claude; the file says so in its
C2PA data. It contains nothing of the original game.

The game shows `art/title.png`: 320 × 208 pixels in at most 32 of the 4,096 colours of an Amiga 1000.
It is made with ImageMagick:

```sh
small="-filter Lanczos -resize 320x208^ -gravity center -extent 320x208 -dither None"
magick art/splash-screen.jpeg -strip ${=small} -colors 32 -unique-colors -posterize 16 -depth 8 palette.png
magick art/splash-screen.jpeg -strip ${=small} -remap palette.png PNG8:art/title.png
rm palette.png
```

(`${=small}` is for zsh; in bash write `$small`.)

The build makes the pictures of the game from the PNG files in this folder. It stops and names the problem if one is
missing or does not fit:

| File | Size | Content |
|---|---|---|
| `title.png` | 320 × 208 | the picture of the title screen |
| `character/body.png` | 96 × 40 | the character without hair and beard, but with its eyes: standing, half bent, bent, from behind. Skin where hair can lie |
| `character/hair.png` | 96 × 80 | the hair for it, in the same four cells: upper row long hair and beard, lower row after a visit to the barber |
| `character/walk.png` | 24 × 40 for each position of a step | the character walking, without hair |
| `character/walk-hair.png` | as wide as `walk.png`, or 24, × 80 | the hair for it, in two rows as above |
| `enemies/robber.png`, `enemies/police.png`, `enemies/tax-collector.png` | 24 × 40 for each position of a step | the enemies walking. The board TAX covers the uppermost three rows of the tax collector |
| `street/items.png` | 36 × 5 | coin, banknote and bottle side by side, each in a cell of 12 × 5 pixels, standing on the lower edge in the middle |
| `colours/night.png` | at least 2 × 2 | upper row: colours by day, lower row: at night. First column the light of the moon, second that of the lantern (white by day); each further column is a colour that gets the one below it instead |

Every pixel is opaque or fully transparent, and the files have no colour profile. `credits.json` names who made each
file. `npm run dev` shows a changed file at once.

All figures face right and stand on the lower edge of their cell, in the middle; the game mirrors them. A step may have
any number of positions, and the game changes to the next one every 8 pixels.
