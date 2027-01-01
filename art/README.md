# Guide for Artists

For sounds and music there is a [guide of its own](../sound/README.md).

All pictures of the game are PNG files in this folder. Change a file, and the game shows your picture. You need a program
that draws single pixels, such as GIMP, Krita, Aseprite, Photopea or Photoshop, and no knowledge of programming.

1. [See your work in the game](#see-your-work-in-the-game)
2. [Rules for all files](#rules-for-all-files)
3. [Templates](#templates)
4. [Character and enemies](#character-and-enemies)
5. [People](#people)
6. [Street](#street)
7. [Fronts](#fronts)
8. [Colours](#colours)
9. [Night](#night)
10. [Credits](#credits)
11. [Title picture](#title-picture)

## See Your Work in the Game

### On Your Own Computer

Once: install [Node.js](https://nodejs.org/), download the
[source of the game](https://github.com/thst71/game-rags-to-riches) (_Code_, then _Download ZIP_, or with git), open a
terminal in its folder and enter `npm ci`.

Then enter `npm run dev` and open the address that it prints. The game shows a file as soon as you save it. If something
does not fit, the page names the file and the problem. Ctrl+C in the terminal stops it.

To see a place without a long walk, change `public/config.json` while you try things out, for example the speed of the
character. Do not hand in this change.

### Without Node.js, Through a Pull Request

You need an account at GitHub.

1. Open the folder of your file [on GitHub](https://github.com/thst71/game-rags-to-riches/tree/main/art), choose _Add
   file_, then _Upload files_, and drop your files there. They need the same names as before. If you may not change the
   project itself, GitHub first offers you a copy of your own (a fork): accept it.
2. Choose _Propose changes_ and then _Create pull request_.
3. The game is built now, which takes some minutes. If you are new to the project, somebody has to allow it first.
4. If the check fails, open it: it names each file with its problem. Upload a better file to the same pull request.
5. If it succeeds, open its summary with _Details_ and _Summary_, download `dist` below _Artifacts_ and unpack it. This is
   the game with your pictures. Start a small web server in the unpacked folder, as the
   [README](https://github.com/thst71/game-rags-to-riches#play-offline) describes under "Play Offline"; its folder `game`
   is the unpacked folder here.

## Rules for All Files

- **PNG** with 8 bits for each of red, green and blue, or with a palette; not interlaced.
- **Every pixel is opaque or fully transparent.** Draw with a pencil, not with a soft brush, and turn smooth edges off.
  Files in `colours/` have no transparent pixels.
- **No colour profile**, because other programs would show other colours than the game. Turn off "save colour profile" or
  "embed colour profile" when you export. If your program cannot do that, [ImageMagick](https://imagemagick.org/) removes
  it: `magick mine.png -strip street/items.png`.
- **Name and size** as in the tables. Save in the original size, never enlarged.

The build stops and names the file if one is missing, does not fit or is not in the tables. Keep your own working files
somewhere else, or in `templates/`, which the build ignores.

Sizes in the tables are width × height in pixels:

| Size | Meaning |
|---|---|
| `36` | exactly this |
| `24 each` | 24 for every position of a step (side by side) or every variant (one below the other), as many as you like |
| `84 to 124` | your choice between these two |
| `any` | your choice |

## Templates

The files with layers are in the format PSD, which GIMP, Krita, Photopea and Photoshop open. Draw on the layers, then
export each one as a PNG file, without those named "only for orientation".

| Template | Content |
|---|---|
| `templates/person.psd` | the parts of a pedestrian as they lie over each other: outfit, head, beard, hair, hat; and the rows that are repeated |
| `templates/character.psd` | the character in its four positions, with both haircuts. In `character/hair.png` the long hair is the upper row |
| `templates/front.psd` | a front with the door and the places of the boards |
| `templates/boards.png` | these places as a picture, see [Fronts](#fronts) |

## Character and Enemies

All figures face right and stand on the lower edge of their cell of 24 × 40 pixels, in the middle; the game mirrors them.
A step may have any number of positions side by side; the game changes to the next one every 8 pixels.

| File | Size | Content |
|---|---|---|
| `character/body.png` | 96 × 40 | without hair and beard, but with the eyes, side by side: standing, half bent, bent, from behind. Skin where hair can lie |
| `character/hair.png` | 96 × 80 | the hair for it, in the same four cells: upper row long hair and beard, lower row after a visit to the barber |
| `character/walk.png` | 24 each × 40 | walking, without hair |
| `character/walk-hair.png` | 24 each × 80 | the hair for it, in two rows as above: as many positions as `walk.png`, or one for all |
| `enemies/robber.png` | 24 each × 40 | the robber walking |
| `enemies/police.png` | 24 each × 40 | the police walking |
| `enemies/tax-collector.png` | 24 each × 40 | the tax collector walking. The board TAX covers the uppermost three rows |

## People

The game puts each pedestrian together from five parts that lie over each other: outfit, head, beard, hair and hat, in
this order. `templates/person.psd` shows it.

To add a beard, a hairstyle, a hat or an outfit, make the file 40 pixels higher and draw it there. The game finds it by
itself. All files with more than one position of a step need the same number of positions; a file with a single one is used
for all of them.

| File | Size | Content |
|---|---|---|
| `people/heads.png` | 24 each × 80 | faces without hair, skin where hair can lie: upper row woman, lower row man |
| `people/hair.png` | 24 each × 40 each | hairstyles, for women and men |
| `people/beards.png` | 24 each × 40 each | beards |
| `people/punk-hair.png` | 24 each × 40 each | hairstyles of punks |
| `people/woollen-hats.png` | 24 each × 40 each | hats of homeless people |
| `people/helmets.png` | 24 each × 40 each | helmets of workers |

An outfit is body and legs. Its first and second colour come from files in `colours/`:

| File | Size | First colour | Second colour |
|---|---|---|---|
| `people/outfits/homeless-woman.png` | 24 each × 40 each | `worn-clothes` | `worn-trousers` |
| `people/outfits/homeless-man.png` | 24 each × 40 each | `worn-clothes` | `worn-trousers` |
| `people/outfits/blue-collar-woman.png` | 24 each × 40 each | `clothes` | `dungarees` |
| `people/outfits/blue-collar-man.png` | 24 each × 40 each | `clothes` | `dungarees` |
| `people/outfits/casual-woman.png` | 24 each × 40 each | `clothes` | `clothes` |
| `people/outfits/casual-man.png` | 24 each × 40 each | `clothes` | `clothes` |
| `people/outfits/business-woman.png` | 24 each × 40 each | `clothes` | `clothes` |
| `people/outfits/business-man.png` | 24 each × 40 each | `clothes`, also for the trousers | none |
| `people/outfits/punk-woman.png` | 24 each × 40 each | `punk-clothes` | `loud-clothes` |
| `people/outfits/punk-man.png` | 24 each × 40 each | `punk-clothes` | `loud-clothes` |
| `people/outfits/nightlife-bold-woman.png` | 24 each × 40 each | `loud-clothes` | `loud-clothes` |
| `people/outfits/nightlife-bold-man.png` | 24 each × 40 each | `loud-clothes` | `loud-clothes` |
| `people/outfits/nightlife-party-woman.png` | 24 each × 40 each | `loud-clothes` | none |
| `people/outfits/nightlife-party-man.png` | 24 each × 40 each | `clothes`, also for the trousers | `loud-clothes`, for the shirt |
| `people/outfits/nightlife-elegant-woman.png` | 24 each × 40 each | `evening-clothes` | none |
| `people/outfits/nightlife-elegant-man.png` | 24 each × 40 each | `dinner-jackets` | none, the trousers have a fixed colour |

Night life is bold in South City, party in West and East City and elegant in North City.

### Key Colours

Parts that change their colour are drawn in key colours, each with a shade. The game replaces them in the files of
`people/`:

| Key colour | Value | Shade | Replaced by | Used in |
|---|---|---|---|---|
| skin | `#00ff00` | `#008000` | `skins.png` | heads, outfits |
| hair | `#ffff00` | `#808000` | `hairs.png`, for punks `loud-clothes.png` | hair, beards, hair of punks |
| top, the first colour of an outfit | `#ff0000` | `#800000` | see the table of the outfits | outfits |
| bottom, the second colour of an outfit | `#0000ff` | `#000080` | see the table of the outfits | outfits with a second colour |
| erase | `#ff00ff` | | nothing: what lies below disappears | all parts, e.g. beside a hat, where hair would stick out |

All other colours stay as they are. The build stops if a colour is nearly a key colour (at most 8 away in red, green and
blue) or if a key colour is not replaced in the file.

### Repeated Rows

People have different heights. To make one taller, the game repeats two rows, counted from the top of the cell, which is
row 1: row 21 in the body and row 35 in the legs, up to twice each. To make one shorter, it leaves out rows 21 and 22
and rows 35 and 36. Draw nothing there that must not be repeated or missing, such as a belt or a button. The template has
orange marks beside these rows.

## Street

Everything stands on the upper edge of the pavement. What has any width is repeated side by side.

| File | Size | Content |
|---|---|---|
| `street/sky.png` | any × 124 | the sky; it does not move |
| `street/hills.png` | any × 1 to 124 | the hills of the open land |
| `street/meadow.png` | any × 1 to 124 | the meadow with its fence, over the hills |
| `street/yard.png` | any × 1 to 124 | what is seen between the buildings |
| `street/pavement.png` | any × 21 | the pavement; a width that divides 21,600, such as 32, has no jump at the end of the line |
| `street/road.png` | any × 7 | the road with the kerb; it does not move |
| `street/items.png` | 36 × 5 | coin, banknote and bottle side by side, each in a cell of 12 × 5, standing on the lower edge in the middle |
| `street/doors.png` | 48 × 44 | closed and open door side by side |
| `street/station.png` | 264 × 94 to 124 | the station with ticket window and counter, without doors and boards |
| `street/stairs.png` | 24 × 44 | the open doors of the station |
| `street/cell-bars.png` | 100 × 42 | the bars of the cell, over the character in jail |
| `street/heap.png` | 124 × 1 to 74 | the heap behind the fence of the junkyard |
| `street/dog.png` | 102 × 20 | the dog behind this fence, side by side: mouth shut, open, with the bone |
| `street/junkyard-post.png` | 4 × 80 | a post for the boards of the junkyard |
| `street/sign-post.png` | 4 × 38 | a post for the signs of the open land |
| `street/board.png` | 6 × 6 | a board in nine cells of 2 × 2: the corners are used once, the others repeated between them |
| `letters.png` | 258 × 10 | A to Z, 0 to 9, $, -, %, ., ←, → and the space, each in a cell of 6 × 10 |

Some pictures have to stand out from each other, by day and at night. The build compares their most frequent colours and
stops below a contrast of 3:1 (WCAG): items and road, open door and closed door, open door and each front that can be
entered, letters and the middle of the board, dog and heap.

## Fronts

A front is a whole building with wall, roof and windows. The game adds the door, the name and the boards. The width is that
of the building; the height is up to you, from a smallest one that leaves room for the boards.

![A front with the places of conditions, hours, name, offers and door](templates/boards.png)

The numbers are the rows, counted from the lower edge upwards. The boards begin 12 pixels from the left end, on wide
buildings 150 pixels left of the door, and are as wide as their text, but never reach the door. What you paint there can
be covered. The door is 24 pixels wide, ends 14 pixels before the right end and covers the lowest 44 rows.

`fronts/jail.png` contains the cell, and `fronts/junkyard.png` is the fence, with its boards on posts.

| File | Size | City | Name on the sign | Boards |
|---|---|---|---|---|
| `fronts/junkyard.png` | 320 × 1 to 80 | South City | JUNKYARD | on posts |
| `fronts/butcher.png` | 200 × 84 to 124 | South City | BUTCHER | hours, name, offers |
| `fronts/bakery.png` | 220 × 84 to 124 | South City | BREAD | hours, name, offers |
| `fronts/nightStore.png` | 200 × 84 to 124 | South City | NIGHT STORE | hours, name, offers |
| `fronts/blueFlats.png` | 220 × 84 to 124 | South City | HOSTEL | hours, name, offers |
| `fronts/jail.png` | 240 × 64 to 124 | South City | CITY JAIL | name |
| `fronts/pharmacy.png` | 180 × 64 to 124 | South City | PHARMACY | name |
| `fronts/cafe.png` | 200 × 84 to 124 | South City | DINER | hours, name, offers |
| `fronts/garage.png` | 300 × 64 to 124 | South City | REPAIRS | name |
| `fronts/pawnShop.png` | 200 × 84 to 124 | South City | PAWN SHOP | hours, name, offers |
| `fronts/books.png` | 180 × 64 to 124 | South City | BOOKS | name |
| `fronts/wines.png` | 200 × 84 to 124 | South City | WINES | hours, name, offers |
| `fronts/clinic.png` | 240 × 64 to 124 | South City | CLINIC | name |
| `fronts/soupKitchen.png` | 200 × 84 to 124 | South City | SOUP KITCHEN | hours, name, offers |
| `fronts/florist.png` | 160 × 64 to 124 | South City | FLOWERS | name |
| `fronts/redFlats.png` | 260 × 84 to 124 | South City | NIGHT REST | hours, name, offers |
| `fronts/depot.png` | 320 × 64 to 124 | South City | BUS DEPOT | name |
| `fronts/greyFlats.png` | 260 × 44 to 124 | South City |  | none |
| `fronts/cornerStore.png` | 200 × 84 to 124 | South City | CORNER STORE | hours, name, offers |
| `fronts/hardware.png` | 220 × 64 to 124 | South City | TOOLS | name |
| `fronts/petrol.png` | 320 × 84 to 124 | West City | GAS | hours, name, offers |
| `fronts/burgers.png` | 200 × 84 to 124 | West City | BURGERS | hours, name, offers |
| `fronts/brownFlats.png` | 240 × 44 to 124 | West City |  | none |
| `fronts/barber.png` | 200 × 84 to 124 | West City | BARBER | hours, name, offers |
| `fronts/cinema.png` | 320 × 64 to 124 | West City | CINEMA | name |
| `fronts/liquor.png` | 200 × 84 to 124 | West City | LIQUOR | hours, name, offers |
| `fronts/noodles.png` | 200 × 84 to 124 | West City | NOODLES | hours, name, offers |
| `fronts/highSchool.png` | 200 × 116 to 124 | West City | HIGH SCHOOL | hours, name, offers |
| `fronts/motel.png` | 340 × 84 to 124 | West City | MOTEL | hours, name, offers |
| `fronts/gym.png` | 240 × 64 to 124 | West City | GYM | name |
| `fronts/pawnbroker.png` | 200 × 84 to 124 | West City | PAWNBROKER | hours, name, offers |
| `fronts/dryCleaner.png` | 240 × 64 to 124 | West City | DRY CLEANER | name |
| `fronts/whiteFlats.png` | 240 × 84 to 124 | West City | WHITE HOUSE | hours, name, offers |
| `fronts/carpets.png` | 220 × 84 to 124 | West City | CARPETS | hours, name, offers |
| `fronts/hotDogs.png` | 200 × 84 to 124 | West City | HOT DOGS | hours, name, offers |
| `fronts/danceHall.png` | 320 × 84 to 124 | West City | DANCE HALL | hours, name, offers |
| `fronts/owlBar.png` | 240 × 84 to 124 | West City | OWL BAR | hours, name, offers |
| `fronts/sandFlats.png` | 260 × 44 to 124 | West City |  | none |
| `fronts/keys.png` | 180 × 64 to 124 | West City | KEYS | name |
| `fronts/college.png` | 400 × 116 to 124 | East City | COLLEGE | conditions, hours, name, offers |
| `fronts/grill.png` | 200 × 84 to 124 | East City | GRILL | hours, name, offers |
| `fronts/library.png` | 320 × 84 to 124 | East City | LIBRARY | hours, name, offers |
| `fronts/copies.png` | 180 × 64 to 124 | East City | COPIES | name |
| `fronts/dorms.png` | 300 × 84 to 124 | East City | DORM BEDS | hours, name, offers |
| `fronts/laboratory.png` | 300 × 64 to 124 | East City | LABORATORY | name |
| `fronts/museum.png` | 320 × 64 to 124 | East City | MUSEUM | name |
| `fronts/paper.png` | 180 × 64 to 124 | East City | PAPER | name |
| `fronts/bikes.png` | 180 × 64 to 124 | East City | BIKES | name |
| `fronts/snacks.png` | 200 × 84 to 124 | East City | SNACKS | hours, name, offers |
| `fronts/theatre.png` | 320 × 84 to 124 | East City | THEATRE | hours, name, offers |
| `fronts/glasses.png` | 180 × 64 to 124 | East City | GLASSES | name |
| `fronts/music.png` | 200 × 64 to 124 | East City | MUSIC | name |
| `fronts/brickFlats.png` | 260 × 84 to 124 | East City | ROOMS | hours, name, offers |
| `fronts/sportsHall.png` | 340 × 64 to 124 | East City | SPORTS HALL | name |
| `fronts/teaRoom.png` | 200 × 64 to 124 | East City | TEA ROOM | name |
| `fronts/yellowFlats.png` | 260 × 44 to 124 | East City |  | none |
| `fronts/tower.png` | 200 × 44 to 124 | North City |  | none |
| `fronts/shipping.png` | 210 × 116 to 124 | North City | SHIPPING | conditions, hours, name, offers |
| `fronts/insurance.png` | 210 × 116 to 124 | North City | INSURANCE | conditions, hours, name, offers |
| `fronts/bank.png` | 200 × 84 to 124 | North City | BANK | hours, name, offers |
| `fronts/glassTower.png` | 200 × 116 to 124 | North City | GLASS TOWER | conditions, hours, name, offers |
| `fronts/tradeHall.png` | 200 × 116 to 124 | North City | TRADE HALL | conditions, hours, name, offers |
| `fronts/canteen.png` | 200 × 84 to 124 | North City | CANTEEN | hours, name, offers |
| `fronts/watches.png` | 150 × 64 to 124 | North City | WATCHES | name |
| `fronts/stoneFlats.png` | 280 × 84 to 124 | North City | LOFTS | hours, name, offers |
| `fronts/furs.png` | 180 × 64 to 124 | North City | FURS | name |
| `fronts/nightDiner.png` | 200 × 84 to 124 | North City | NIGHT DINER | hours, name, offers |
| `fronts/steel.png` | 320 × 64 to 124 | North City | STEEL | name |
| `fronts/printers.png` | 220 × 64 to 124 | North City | PRINTERS | name |
| `fronts/cityHall.png` | 380 × 64 to 124 | North City | CITY HALL | name |
| `fronts/steakHouse.png` | 200 × 84 to 124 | North City | STEAKS | hours, name, offers |
| `fronts/gallery.png` | 220 × 64 to 124 | North City | GALLERY | name |
| `fronts/tobacco.png` | 160 × 64 to 124 | North City | TOBACCO | name |
| `fronts/news.png` | 280 × 64 to 124 | North City | DAILY NEWS | name |
| `fronts/dentist.png` | 180 × 64 to 124 | North City | DENTIST | name |
| `fronts/lawyers.png` | 220 × 64 to 124 | North City | LAWYERS | name |

## Colours

Each colour is one pixel, with its shade to the right of it. To add a colour, make the file one pixel higher.

| File | Size | Used for |
|---|---|---|
| `colours/skins.png` | 2 × 1 each | skin |
| `colours/hairs.png` | 2 × 1 each | hair and beards |
| `colours/clothes.png` | 2 × 1 each | most clothes |
| `colours/loud-clothes.png` | 2 × 1 each | night life, punks and their hair |
| `colours/evening-clothes.png` | 2 × 1 each | evening dresses |
| `colours/dinner-jackets.png` | 2 × 1 each | dinner jackets |
| `colours/punk-clothes.png` | 2 × 1 each | jackets of punks |
| `colours/worn-clothes.png` | 2 × 1 each | homeless people |
| `colours/worn-trousers.png` | 2 × 1 each | homeless people |
| `colours/dungarees.png` | 2 × 1 each | workers |
| `colours/keys.png` | 9 × 1 | the key colours from left to right: erase, skin and its shade, hair and its shade, top and its shade, bottom and its shade |
| `colours/night.png` | 1 each × 2 | the light at night, at least two columns, see [Night](#night) |

Clothes never look like those of the robber or the police: the build stops if a colour of clothes is nearly black or a
strong blue.

## Night

There are no pictures for the night: from 8 pm to 7 am the game darkens those of the day with the colours of
`colours/night.png`. Its upper row is the day, its lower row the night:

- The first column is the light of the moon, which falls on fronts and street. The second one is the light of the lantern,
  which is brighter and falls on figures, items, letters and the heap. Both are white by day.
- Each further column is an exception: exactly the colour in the upper row becomes the one below it, e.g. the sky or the
  light in an open door. An exception holds for all pictures that have this colour.

No colour may be lighter at night than by day.

## Credits

`credits.json` names who made each file; the build stops if an entry is missing. Put your name there when you change a
file:

```json
"street/items.png": { "author": "Your name", "origin": "project" }
```

If you take a picture from somebody else, its licence has to allow it, and the entry names both:

```json
"street/items.png": {
  "author": "Their name",
  "origin": "third-party",
  "source": "https://example.org/picture",
  "licence": "CC-BY-4.0"
}
```

Never use pictures of the original game: they are protected by copyright.

## Title Picture

| File | Size | Content |
|---|---|---|
| `title.png` | 320 × 208 | the picture of the title screen |

`splash-screen.jpeg` is the picture of the title screen. It was made for this game in December 2026 with
Google's image generator Nano Banana, from a prompt written by Gemini and Claude; the file says so in its
C2PA data. It contains nothing of the original game.

The game shows `title.png`: 320 × 208 pixels in at most 32 of the 4,096 colours of an Amiga 1000.
It is made with ImageMagick:

```sh
small="-filter Lanczos -resize 320x208^ -gravity center -extent 320x208 -dither None"
magick art/splash-screen.jpeg -strip ${=small} -colors 32 -unique-colors -posterize 16 -depth 8 palette.png
magick art/splash-screen.jpeg -strip ${=small} -remap palette.png PNG8:art/title.png
rm palette.png
```

(`${=small}` is for zsh; in bash write `$small`.)
