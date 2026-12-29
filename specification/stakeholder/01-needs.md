# §1 Needs

1. I want a remake of the C64 classic *Rags to Riches* ([§2](02-original-manual.md) describes the original).
2. The game is played with the keyboard only.
3. Picking up an item is an action of the player and takes time, as in the original: the figure bends
   down in a short animation and stands still meanwhile, and a chasing enemy (tax collector (IRS),
   police, ...) can catch up. The player has to decide between ignoring the item and losing distance.
   There is no other penalty: no slow-down before and no acceleration after it.
4. The clock continues inside buildings (from memory of the original).
5. A store is a place to hide from a chasing enemy: the figure vanishes into it in a small animation
   that shows its back, and comes out seconds later. The move is comparable to jumping over an enemy
   in a classic 2D platform game.
6. The streets are long, about 16 screens per city if nothing else is stated; crossing a city on
   foot takes very long. The cities join in a loop.
7. the game mechanics should be configurable. the speed of the player, the delay of a pick up, the speed of the enemies, the duration of a day. the opening hours of the stores, the prices of food and haircuts, the wages of jobs, the cost of an
   education, the steps to get a diploma, the amount of money needed to win. The configuration is
   not part of the game and can be changed between games. The increment of hunger, thirst and tiredness are configurable. The amount of days to attend school for the diploma is configurable. Defaults to 5 days.
8. the high school diploma is not a one-time item but it is like school, you need to attend daily and you gain a step towards the diploma each day.
9. you need to be on time to be able to attend school. If you are late, you miss the day and have to wait until the next day to attend school.
10. irregular jobs in the city are not available until you are shaved and not drunk. Irregular jobs are available at certain times and take certain amounts of time. After each irregular job, you are paid but also tired and hungry. The amount of money the tiredness and hunger are proportional. The more money, the more time, tired and hungry you are. You can do multiple easy, short irregular jobs in a day but you can only do one hard irregular job in a day. Irregular jobs should be configurable in terms of time, money, tiredness and hunger. Each job must have a name in the configuration.
11. Irregular jobs are bound to certain locations in the city. You have to be at the location to do the job. The location is configurable. The link to the job-profile is the jobs name in the configuration.
12. before you take the irregular job, the player can check the job-profile to see how much time it takes, how much money you get, how tired and hungry you will be after the job.
13. after a diploma you can get regular jobs in the city. Regular jobs are available at fixed times and take fixed amounts of time. After each regular job, you are paid at friday. You are also tired, hungry and thirsty.
14. The jobs amount of money the tiredness and hunger are proportional. The more money, the more time, tired and hungry you are. You can do multiple easy, short regular jobs in a day but you can only do one hard regular job in a day. Regular jobs should be configurable in terms of time, money, tiredness and hunger. Each job must have a name in the configuration.
15. If you are late for a regular job, you miss the day and have to wait until the next day to attend the job. If you are late for a regular job, you will not be paid for that day.
16. If you miss two days in a week for a regular job, you will be fired and have to find a new job.
17. You get your salary at friday. If you are fired, you get the salary for the days you worked that week on the day you are fired. If you are fired, you have to find a new job.
18. also for regular jobs you need a haircut and not be drunk.
19. Showing up drunk on a regular job will get you fired and you miss the day.
20. after high-school you can apply for a college degree. They work the same as school but you need to attend 3 weeks. Each week you get one degree step. If you miss more than one day in a week, you will have to repeat the week and get no diploma step. You can only attend college if you have a high-school diploma. College degrees are configurable in terms of time, money, tiredness and hunger. Each degree must have a name in the configuration.
21. high school and college are locations in the city. high-school is in WEST, college is in EAST. You have to be at the location to attend school or college.
22. irregular jobs are offered in WEST and EAST.
23. regular jobs are offered in NORTH.
24. The NORTH city offers high salary jobs. The jobs are cascaded. You need to start with a low salary job and work your way up to the high salary jobs. The jobs are configurable in terms of time, money, tiredness and hunger. Each job must have a name in the configuration.
25. The NORTH city offers a bank. You can invest your money in the bank and get interest on your money. The interest rate is configurable. The bank is a location in the city. You have to be at the location to invest your money.
26. The NORTH city offers a tax collector. You have to pay taxes on your income. The tax rate is configurable. The tax collector is a location in the city. You have to be at the location to pay your taxes. The Tax collector will only take your money in the pocket, no money in the bank.

Decisions on open points; where they differ from a need above, the decision counts:

27. There is no thirst (replaces it in 7 and 13). The game has an alcohol meter like the original.
28. Food and rest are separate values, not one meter as in the original.
29. The game is over when alcohol has run down and food or rest has run down as well.
30. The goal is to own $1,000,000 in as few days as possible. The amount is configurable; money in the
    bank counts.
31. The tax collector chases the player. There is no office and no paying at a location (replaces
    that part of 26).
32. The player has at most one regular job at a time (replaces the several jobs a day in 14).
33. The high school diploma opens the regular jobs; a college degree opens the better paid ones in
    NORTH.
34. Alcohol keeps the player alive but makes them drunk. Food and rest keep the player alive even
    without alcohol. The life in South City can only be escaped by staying sober.
35. The status display has counters for the high school diploma and the college degree; the small
    purple rectangle of the original (§3) can serve as their symbol.
36. An operator changes the configuration. It is a JSON file that is part of the game (replaces "not
    part of the game" in 7).
37. The picture stays on the street while the player is in a building for a quick visit.
38. The cities join in the order South, West, East, North, and all of them are open from the start.
39. Agreed for the architecture: the street is drawn on a 2D canvas in a low resolution like the C64,
    scaled up with sharp pixels; the status display is HTML below it; the rules of the game are
    separate from screen and keyboard; time advances in small fixed steps; the JSON file is loaded and
    checked at the start, and the game names a wrong value and does not start.
40. Time might be a problem later, but the first version goes with the fixed steps. The concern is
    that they make the game engine inflexible.
41. The game pauses while the player is in another browser tab.
42. The game contains no graphics, sounds or texts of the original.

Decisions after the longplay ([§4](04-longplay.md)):

43. An hour has two lengths, one by day and one at night, as in the original; a new day starts at 7 am
    (replaces "the duration of a day" in 7).
44. The way between the cities is short, so that walking is a real choice.
45. The subway becomes a chapter of its own; the status display shows the tickets
    (they are the purple rectangles of 35).
46. No food lies on the street, only money and bottles (replaces the food in §2.6).
47. The player can carry at most five bottles; the number is configurable.
48. The robber and the tax collector take all the cash the player carries and walk away. Money in the
    bank is safe. There is no tax on income and no tax rate (replaces both in 26).
49. School, college and salary stay as in 8, 17 and 20, not as in the original.
50. There is no key to come out of a building. The character comes out by itself after a short time;
    the time is configurable.
51. The open land between two cities is one to two screens long.
52. Items not collected are replaced by new ones at 7 am.
53. A bottle beyond the limit cannot be picked up, and the character does not bend down for it.
54. Walking to the right leads from South to West, East and North City.
55. The values at the start of a game are in the configuration file until the chapter about starting a
    game is written.

Decisions about the subway:

56. Without enough money at the ticket window, or without a ticket at a door, nothing happens and the
    character does not stop.
57. Holding the key at the ticket window buys one ticket only; the next one needs a new press.
58. The player can own any number of tickets. They never expire and are valid everywhere.
59. The door of the city the character is in stays closed and costs nothing.
60. A ride ends at the door with the name of the city it leads to, not next to the West door as in the
    original.
61. The status display stays visible during a ride, unlike in the original.
