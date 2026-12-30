# §1 The Game

What holds for the whole game.

1. I want a remake of the C64 classic *Rags to Riches* ([§2](02-original-manual.md) describes the
   original).
2. The game is played with the keyboard only.
3. The goal is to own $1,000,000 in as few days as possible. The amount is configurable; money in the
   bank ([§11](11-bank.md)) counts.
4. The game mechanics are configurable, among them the speed of the player and of the enemies, the
   duration of a pick-up, the lengths of an hour by day and at night, how fast hunger and tiredness
   grow, the opening hours of the stores, the prices of food and haircuts, the wages of jobs, the cost
   of an education, the steps to a diploma and the amount of money needed to win.
5. The configuration is a JSON file that is part of the game. An operator changes it, between games.
6. The values at the start of a game are in the configuration file ([§18](18-start.md)).
7. The game contains no graphics, sounds or texts of the original.
8. The game pauses while the player is in another browser tab.
9. Agreed for the architecture: the street is drawn on a 2D canvas in a low resolution like the C64,
   scaled up with sharp pixels; the status display is HTML below it; the rules of the game are
   separate from screen and keyboard; time advances in small fixed steps; the JSON file is loaded and
   checked at the start, and the game names a wrong value and does not start.
10. Every release has the game as a zip file with the README and the documentation, so that it is complete
    for the player. The README tells how to start the game.
