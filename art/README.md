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
| `people/heads.png` | 24 × 80 | faces without hair, skin where hair can lie: upper row woman, lower row man |
| `people/hair.png` | 24 × 40 for each hairstyle | lies over the head, for women and men |
| `people/beards.png` | 24 × 40 for each beard | lies over the head, below the hair |
| `people/punk-hair.png` | 24 × 40 for each hairstyle | the hair of punks |
| `people/woollen-hats.png`, `people/helmets.png` | 24 × 40 for each hat | lie over the hair, for homeless people and workers |
| `people/outfits/homeless-woman.png`, `homeless-man.png`, `blue-collar-woman.png`, `blue-collar-man.png`, `casual-woman.png`, `casual-man.png`, `business-woman.png`, `business-man.png`, `punk-woman.png`, `punk-man.png` | 24 × 40 for each position of a step (across) and each outfit (down) | body and legs |
| `people/outfits/nightlife-bold-woman.png`, `nightlife-bold-man.png`, `nightlife-party-woman.png`, `nightlife-party-man.png`, `nightlife-elegant-woman.png`, `nightlife-elegant-man.png` | the same | night life in South City (bold), West and East City (party) and North City (elegant) |
| `street/items.png` | 36 × 5 | coin, banknote and bottle side by side, each in a cell of 12 × 5 pixels, standing on the lower edge in the middle |
| `colours/night.png` | at least 2 × 2 | upper row: colours by day, lower row: at night. First column the light of the moon, second that of the lantern (white by day); each further column is a colour that gets the one below it instead |
| `colours/keys.png` | 9 × 1 | the key colours, see below |
| `colours/skins.png`, `hairs.png`, `clothes.png`, `loud-clothes.png`, `evening-clothes.png`, `dinner-jackets.png`, `punk-clothes.png`, `worn-clothes.png`, `worn-trousers.png`, `dungarees.png` | 2 × 1 for each colour | what replaces the key colours: the colour and beside it its shade |

Every pixel is opaque or fully transparent, and the files have no colour profile. `credits.json` names who made each
file. `npm run dev` shows a changed file at once.

All figures face right and stand on the lower edge of their cell, in the middle; the game mirrors them. A step may have
any number of positions, and the game changes to the next one every 8 pixels.

## People

A person is put together from an outfit, a head, a beard, hair and a hat, in this order. To add a beard, a hairstyle, a
hat, an outfit or a colour, make the file higher by one row and draw it there; the game finds it by itself. The files of
the people may have any number of positions of a step side by side, all files the same number. A file with a single one
is used for all positions.

Parts that change their colour are drawn in key colours, each with a shade. The game replaces them in the files of
`people/`:

| Key colour | | Shade | Replaced by | Used in |
|---|---|---|---|---|
| skin | `#00ff00` | `#008000` | `skins.png` | heads, outfits |
| hair | `#ffff00` | `#808000` | `hairs.png`, for punks `loud-clothes.png` | hair, beards, hair of punks |
| top, the first colour of an outfit | `#ff0000` | `#800000` | one of the files of clothes | outfits |
| bottom, the second colour of an outfit | `#0000ff` | `#000080` | one of the files of clothes | outfits but those of `business-man`, `nightlife-party-woman`, `nightlife-elegant-woman` and `nightlife-elegant-man` |
| erase | `#ff00ff` | | nothing: what lies below disappears | all, e.g. beside a hat, where hair would stick out |

All other colours stay as they are. The build stops if a colour is nearly a key colour (at most 8 away in red, green and
blue) or if a key colour is not replaced in the file.

People have different heights. To make one taller, the game repeats two rows, counted from the top of the cell, which is
row 1: row 21 in the body and row 35 in the legs, up to twice each. To make one shorter, it leaves out rows 21 and 22
and rows 35 and 36. Draw nothing there that must not be repeated or missing, such as a belt or a button.

Clothes never look like those of the robber or the police: the build stops if a colour of clothes is nearly black or a
strong blue.
