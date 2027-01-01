# §21 Artwork and Sound

How the graphics, the music and the sound effects get into the game. The main goal is to cooperate with
artists and content creators.

1. Artwork and music of the game can always be edited outside of it. They are never part of the code.
2. Artists are enabled to work on the game: what they deliver is processed beforehand into files that the
   game can digest.
3. The movements of a sprite come as raster images in PNG files, from which the game clips its pictures.
4. Sprites are constructed from such clips as well: all kinds of parts, e.g. beards and haircuts, are
   listed there, and the game engine composes them.
5. Music and sound effects are WAV files. A map ("mod map") with predefined file names finds the right
   file for each sound.
6. The build combines all WAV files into one large file with an index, so that the browser does not have to
   load many very small files at the start. The game plays clips of it, in a loop or on demand.
7. Artwork is tested by comparing what the game shows with the PNG files that it has loaded.
8. Sound is tested with very specific, identifiable sound patterns: the sound is recorded again while it
   plays, and the recording shows missed indexes and overlaps. If this is not possible in the pipeline, it
   may be a test that runs on the own computer only.
9. Artwork and sounds cannot be replaced in a released game without building it anew.
10. Colours, e.g. of clothes and at night, and the letters on signs count as artwork.
11. The "mod map" is a list that leads from the name of a sound to its WAV file.
12. The background music is an exception from 5 and 6, because WAV is large: it is a small file of its own, like
    an MP3. Two requests are fine for that. Later the music may even be streamed. All other sounds, e.g. those of a
    chase, stay in the WAV file.
13. Until an artist delivers sounds, simple tones take their place.
