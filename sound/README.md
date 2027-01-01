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
| `effects/game-over.wav` | once | when the game is lost |
| `effects/fanfare.wav` | once | when the game is won |

## Sound Effects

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
