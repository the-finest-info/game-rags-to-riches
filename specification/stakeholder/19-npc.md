# §19 Pedestrians

In the original pedestrians walk through the street (§4.14). They distract from the enemies, are
otherwise untouchable, and nobody can interact with them.

1. Pedestrians walk to the left and to the right along the street.
2. Pedestrians are not enemies. They do not attack the player, and the player cannot interact with them.
3. Pedestrians are not affected by the player or by any enemy: nobody hits them, not the robber, the
   police or the tax collector either.
4. The foot-line of a pedestrian gives the street depth; it is the z-axis. Pedestrians walk on a line
   higher or lower than the player, never on the same one. The player covers those on a higher line, and
   those on a lower line cover the player. There are two lines above and two below; the enemies stay on
   the line of the player.
5. Nobody changes the foot-line. There is no key or function for it. The foot-line of a pedestrian is set
   when it appears and kept until it leaves the screen.
6. Pedestrians are randomly faster or slower than the player: 25 to 75 pixels a second, configurable.
7. Pedestrians are randomly taller or shorter than the player: up to 4 pixels, configurable. Height does
   not decide who covers whom; a taller figure can be seen behind a shorter one.
8. The clothes of pedestrians have random colours, but never the black of the robber or the blue of the
   police, so that an enemy can still be recognised.
9. Clothes and appearance match the city in which a pedestrian appears. The shares are configurable:

   | Appearance  | South | West | East | North |
   |-------------|-------|------|------|-------|
   | Homeless    | 5%    | 5%   | 5%   | 2%    |
   | Blue-collar | 30%   | 55%  | 10%  | 15%   |
   | Casual      | 40%   | 20%  | 60%  | 20%   |
   | Business    | 10%   | 10%  | 10%  | 58%   |
   | Nightlife   | 10%   | 7%   | 10%  | 4%    |
   | Punk        | 5%    | 3%   | 5%   | 1%    |

10. Nightlife are women and men alike, dressed to be noticed. The higher the level of the city, the more
    elegant they are; the lower, the bolder: from short skirts, high boots and open shirts in loud colours
    in South City to evening dress in North City. All of them are dressed, and nothing is explicit.
11. Sex, skin, colour and length of the hair, and beard are random.
12. Everything about a pedestrian is set when it appears and kept until it leaves the screen.
13. The number of pedestrians depends on the hour and the city. It comes from a configurable table with a
    value for each hour; there are never more than 4 on the screen:

    | Hours           | South | West | East | North |
    |-----------------|-------|------|------|-------|
    | 7 am – 9 am     | 2     | 3    | 2    | 4     |
    | 9 am – 4 pm     | 2     | 2    | 3    | 3     |
    | 4 pm – 8 pm     | 3     | 3    | 4    | 4     |
    | 8 pm – midnight | 2     | 3    | 3    | 1     |
    | midnight – 7 am | 1     | 1    | 1    | 0     |

14. Pedestrians come in at the edge of the picture and walk out of it. When the number falls, nobody
    vanishes; they walk on until they are out of the picture.
15. Nobody new appears on the open land between the cities. Whoever is already there walks on.
16. Pedestrians are not saved with the game. After it is continued, new ones appear.
