# Guide for Sounds

All sounds of the game are files in this folder. Replace a file by your own one with the same name, and the game plays
it. How to hear your work in the game, with and without Node.js, is in the
[guide for pictures](../art/README.md#see-your-work-in-the-game); it is the same for sounds.

The present sounds are simple, computed tones. They wait for somebody who makes better ones.

## The Files

| File | Played | Heard |
|---|---|---|
| `music.mp3` | in a loop | from the start of a game to its end |
| `effects/steps.wav` | in a loop | while the character walks; two steps, one with each foot |
| `effects/go-in.wav` | once | at every door, also of the subway, when the character goes in |
| `effects/come-out.wav` | once | when it comes out again |
| `effects/no-money.wav` | once | instead of `come-out`, when the money was not enough |
| `effects/drunk.wav` | once | instead of `come-out`, when the character was sent away because it is drunk |
| `effects/unshaved.wav` | once | instead of `come-out`, when it was sent away because it is not shaved |
| `effects/dog-angry.wav` | in a loop | while the dog of the junkyard barks; its mouth opens twice a second |
| `effects/dog-happy.wav` | once | when the dog gets a bone |
| `effects/robber-chase.wav` | in a loop | in the background while the robber is after the character |
| `effects/robber-steps.wav` | in a loop | steps of the robber, from his appearance until he is out of the picture |
| `effects/robber-runs.wav` | once | when the robber gives up or has lost the character or has robbed it |
| `effects/robber-catches.wav` | once | when the robber takes the cash |
| `effects/police-chase.wav` | in a loop | in the background while the policeman is after the character |
| `effects/police-steps.wav` | in a loop | steps of a policeman who is after the character, from his appearance until he is out of the picture; one who wants nothing makes no sound |
| `effects/police-runs.wav` | once | when the policeman gives up or has lost the character |
| `effects/police-catches.wav` | once | when the policeman takes the character to jail |
| `effects/tax-collector-chase.wav` | in a loop | in the background while the tax collector is after the character |
| `effects/tax-collector-steps.wav` | in a loop | steps of the tax collector, from his appearance until he is out of the picture |
| `effects/tax-collector-runs.wav` | once | when the tax collector gives up or has lost the character or has robbed it |
| `effects/tax-collector-catches.wav` | once | when the tax collector takes the cash |
| `effects/murmur.wav` | in a loop | voices of the pedestrians in the picture; with four of them at full loudness, with one at a quarter |
| `effects/pedestrian-steps.wav` | in a loop | steps of the pedestrians, as loud as their voices |
| `effects/wind.wav` | in a loop | on the open land between two cities |
| `effects/subway.wav` | in a loop | during a ride, which takes one and a half seconds |
| `effects/bar.wav` | in a loop, optional | while the open bar is in the picture: voices and glasses |
| `effects/music-hall.wav` | in a loop, optional | while the house with the sign MUSIC is in the picture |
| `effects/game-over.wav` | once | when the game is lost |
| `effects/fanfare.wav` | once | when the game is won |

## Sound Effects

- **Optional** sounds may be missing: delete the file and its entry in `credits.json`, and the game leaves the sound out.
- **WAV**, uncompressed (PCM), with 16 or 24 bits, one or two channels and 44,100 or 48,000 samples a second. The game
  plays one channel: the build mixes two into one.
- **Once** means from the first to the last sample. Leave no silence at the beginning, or the sound comes too late.
- **In a loop** the end is followed by the beginning without a gap. Let the end fit to the beginning, or it clicks. Silence
  that belongs to the rhythm, such as between two steps, has to be in the file.
- The character walks 50 pixels a second and changes its position every 8 pixels, so a step with each foot takes about a
  third of a second.

## Music

The music is an **MP3** file. It begins again when it is over, with a short gap; a piece that fades out at its end and in
at its beginning hides it. The game loads it while it plays, so that a large file delays nothing, but 128 kbit a second
are enough.

## Loudness

Make all files about equally loud. How loud the game plays them is in `public/config.json`, in the group `sound`, in
percent: the music, the sounds of the character, of the surroundings and of the enemies.

## Credits

`credits.json` in this folder names who made each file, as the
[guide for pictures](../art/README.md#credits) describes. The build stops if an entry or a file is missing, if a file is
not in the table, has another format, is empty or completely silent.
