# Rags to Riches

A remake of the C64 game *Rags to Riches* (1985) for the browser. You start on the street with $2 and an
empty stomach. Own $1,000,000 in as few days as possible.

## Play Online

Open <https://thst71.github.io/game-rags-to-riches/> and choose a version. There is nothing to install; a
keyboard is needed.

## Play Offline

1. Download `rags-to-riches-<version>.zip` from the
   [releases](https://github.com/thst71/game-rags-to-riches/releases) and unpack it.
2. Open a terminal in the unpacked folder, the one with this file, and start a small web server. Opening
   `index.html` with a double click does not work: browsers do not let a page load its files that way.

   With [Python](https://www.python.org/) on macOS or Linux:

   ```sh
   python3 -m http.server 8000 --bind 127.0.0.1 --directory game
   ```

   With Python on Windows (if `py` is not found, write `python` instead):

   ```sh
   py -m http.server 8000 --bind 127.0.0.1 --directory game
   ```

   Or with [Node.js](https://nodejs.org/), which loads the server from the internet the first time:

   ```sh
   npx http-server game -p 8000 -a 127.0.0.1
   ```

3. Open <http://127.0.0.1:8000> in the browser and press N. Ctrl+C in the terminal stops the server.

To offer the game to others, copy the content of the folder `game` to any web server, also into a subfolder.

## How to Play

| Key     | What it does                                                    |
| ------- | --------------------------------------------------------------- |
| ← →     | walk                                                            |
| ↑       | go into a building or the subway, buy a ticket at its window    |
| Space   | pick up money and bottles                                       |
| ↓       | leave the profile of a job or the counter of the bank           |
| N       | start a new game, on the title screen or when the game has ended |
| C       | continue the saved game, on the title screen                    |
| M       | turn the music off and on                                       |
| S       | turn all sound off and on                                       |

The profile of a job and the counter of the bank show which keys work there.

- Collect money and bottles; some shops buy bottles.
- Eat and sleep. Food brings a bit of rest as well. Alcohol keeps you alive when food or rest run
  out, but neither work nor school accepts a drunk. When the alcohol is empty as well, the game is
  over.
- Get a haircut: without one there is no work, and the police bring you to jail.
- Beware of robbers and, in North City, of the tax collector: they take all your cash. Go into an open
  building to escape. All other people on the street are harmless.
- Go to school, find better jobs and bring your money to the bank in North City.

The browser saves the game every morning at 7 am. The saved game belongs to the address of the page, so use the
same address, port, folder and browser to continue it. Online, every version has its own saved game.

## Change the Values of the Game

Prices, wages, opening hours, speeds and all other values are in `config.json` in the folder `game`. Change it with
a text editor and load the page again. If a value is wrong, the game names it and does not start.

## What Is in the Zip File

| Path                        | Content                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| `README.md`                 | this file                                                          |
| `game/`                     | the game                                                           |
| `documentation/`            | release notes, requirements, architecture, design and user stories |
| `COPYING`, `COPYING.LESSER` | the licence texts                                                  |

## Development

The source is at <https://github.com/thst71/game-rags-to-riches>. With Node.js, `npm ci` and `npm run dev`
start the game from it.

Artists can change every picture of the game without programming: see the
[guide for artists](https://github.com/thst71/game-rags-to-riches/blob/main/art/README.md). The same holds for music
and sounds: see the [guide for sounds](https://github.com/thst71/game-rags-to-riches/blob/main/sound/README.md).

Development follows
[AGENTS.md](https://github.com/thst71/game-rags-to-riches/blob/main/AGENTS.md) and the vendored
[agent-skills](https://github.com/thst71/agent-skills) library in `.agents/skills/`. The specification starts
at [SPEC.md](https://github.com/thst71/game-rags-to-riches/blob/main/SPEC.md) and the masters
`specification-web.adoc`, `architecture-web.adoc`, `tech-specification-web.adoc` and `backlog-web.adoc`; releases
publish them rendered.
