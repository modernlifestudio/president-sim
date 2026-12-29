# President Sim 1.4.0 (18): Debate Night

Three free limited-time crisis sets are bundled with the app. Each contains three fictional crises in English, German, Japanese and Korean. Full Game purchases and entitlements are unchanged.

## Event data

Events are defined in `src/content/debateNight.json`. `startUtc` is inclusive and `endUtc` is exclusive. Add translations for every new event to `src/i18n/debateNight-*.json`. Each set must have a maximum score of 100, and events sharing the daily leaderboard must not overlap.

All bundled dates are provisional because the official dates had not been announced when this version was prepared.

| Event | Start (UTC) | End (UTC, exclusive) |
| --- | --- | --- |
| state-of-the-union-2027 | 2027-02-02 00:00 | 2027-02-09 00:00 |
| primary-debate-2028 | 2028-03-06 00:00 | 2028-03-13 00:00 |
| presidential-debate-2028 | 2028-10-09 00:00 | 2028-10-16 00:00 |

The banner appears three days before an event starts and remains until it ends.

## Deep links

- `presidentsim://event/<id>`
- `com.modernlifestudio.presidentsim://event/<id>`

President Sim has no associated universal-link domain.

## Leaderboard

All events use `presidentsim_debate_night_daily`, which resets every 24 hours at 00:00 UTC. Game Center keeps the best score for each day. Future events can reuse this leaderboard.
