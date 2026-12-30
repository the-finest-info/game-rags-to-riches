# §10 Work

1. Work makes tired and hungry. Among the irregular jobs, and among the regular ones, the better paid
   job takes longer and makes more tired and hungry.
2. Every job has a name in the configuration, with its time, pay, tiredness and hunger.
3. Every job needs a shave and haircut and a player who is not drunk.

## Irregular Jobs

4. Irregular jobs are offered in West City and East City. They need no diploma.
5. Each is bound to a location, and the player has to be there to do it. The location is configurable
   and refers to the job by its name in the configuration.
6. They are available at certain times and take a certain time. The pay comes after each job.
7. The player can do several easy, short ones in a day, but only one hard one.
8. Before taking a job the player can look at its profile: how long it takes, what it pays, and how
   tired and hungry it makes.

## Regular Jobs

Regular jobs and their salary work as described here, not as in the original.

9. Regular jobs are offered in North City. They need the high school diploma; the better paid ones need
   the college degree as well.
10. They are a career: the player starts with a low salary and works their way up to the high ones. The
    next job opens after a configurable number of days worked in the one before.
11. The player has at most one regular job at a time.
12. They have fixed times and a fixed duration. A job continues on the next working day at the same time.
13. Whoever is late misses the day, is not paid for it and can work again on the next working day.
14. Whoever misses two days in a week is fired.
15. Whoever shows up drunk is fired and misses the day.
16. There is no action to quit. The player takes a regular job by entering the building where it is
    offered, at the time the work starts, and the first working day begins at once. This ends the job
    they had before, without a question. The job left this way is not blocked.
17. Whoever does not meet the conditions of the new job (§10.3, §10.9, §10.10), comes at another time,
    has already worked in a regular job on that day or is blocked there (§10.18) does not get it and
    keeps the old one.
18. Whoever is fired cannot have this job again before the next Monday, has to find a new job and keeps
    the steps of the career already reached.
19. The salary is paid in cash on Friday, also for the days worked in a job that was replaced in that
    week. Whoever is fired gets the salary for the days worked in that week on the day of the dismissal.

## Decisions

20. Every job has a building of its own, because one door cannot offer both a trade and a job.
21. The irregular jobs are, by default:

    | Job | City | Can be begun | Takes | Pay | Kind |
    |---|---|---|---|---|---|
    | Sweep the dance hall | West | 9:00-12:00 | 2 h | $6 | easy |
    | Wash cars at the petrol station | West | 12:00-17:00 | 3 h | $9 | easy |
    | Deliver carpets | West | 8:00-11:00 | 6 h | $20 | hard |
    | Sort books in the library | East | 10:00-16:00 | 2 h | $6 | easy |
    | Build the stage of the theatre | East | 12:00-15:00 | 5 h | $16 | hard |

22. On one day the player can do each easy job once and one hard job. A regular job does not count as the hard one.
23. The regular jobs are, by default, each after five days worked in the one before:

    | Job | Hours | Pay for a day | Education |
    |---|---|---|---|
    | Packer | 8:00-15:00 | $50 | high school diploma |
    | Clerk | 8:00-16:00 | $100 | high school diploma |
    | Manager | 8:00-17:00 | $1,000 | college degree |
    | Director | 8:00-18:00 | $20,000 | college degree |

24. Whoever comes between 8:00 and 9:00 is on time and gets the pay for the full day.
25. Work can end the game when the player is too hungry or too tired, unlike sleep.
26. Whoever misses the Friday still gets the salary of the week on that afternoon, wherever they are.
27. The days worked in a job still count after a dismissal. Missed days start at zero in a new job.
28. A day as director brings $20,000, more than in the original, so that the time as director takes about
    as long as the career before it.
29. The order of the implementation: irregular jobs, then school and college, then regular jobs.
