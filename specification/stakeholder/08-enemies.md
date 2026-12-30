# §8 Enemies

1. Enemies chase the player, e.g. the tax collector (IRS) and the police.
2. An open store (§13.9) is a place to hide from a chasing enemy: the figure vanishes into it in a small animation
   that shows its back, and comes out seconds later. The move is comparable to jumping over an enemy
   in a classic 2D platform game.
3. The robber and the tax collector take all the cash the player carries and walk away. Money in the
   bank is safe.
4. The tax collector is found in North City.
5. The robber appears in every city, by day and at night; at night there are more robbers.
6. The police chase a player without a haircut, in every city. Whoever is caught is behind bars for a
   short time and then stands at the jail in South City.
7. A haircut wears off after some days; the number is configurable. The figure shows whether it has one.
8. The police appear as in the original, also when the player has a haircut; they do nothing then.
9. Enemies are a bit faster than the player, by about 5 pixels a second. Nobody can run away from police,
   robber or tax collector: running helps only to reach a shelter, an open door.
10. Jail is a real source of food and rest, but it costs time: 4 hours. The player comes out at night or
    with the shops closed, but fed and slept. Where 8 hours of sleep fill the rest, jail brings half of
    it, and food worth 4 snacks, 80%.
11. Enemies chase for a configurable time, one for each kind of enemy. It is 40 seconds for each by
    default, long enough to catch a player who only runs.
12. When the police appear, the robber runs away. This is another escape, as long as the player has a
    haircut; otherwise the police put the player in jail.
13. The bank is a safe place: no enemy is left when the player comes out.
14. Enemies appear by chance when an hour begins, at most one of each kind at a time.
15. The chances for an hour are, by default:

    | Enemy | By day | At night |
    |---|---|---|
    | Robber | 5% | 20% |
    | Police | 10% | 10% |
    | Tax collector | 10% | none |
