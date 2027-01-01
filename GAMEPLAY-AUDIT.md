# Gameplay audit

## Shared party

Start a room from the home screen and invite friends before picking a game. The host controls the group’s destination. Guests can browse the hub privately. The room keeps the same invite, profiles and scores across games. Each title has its own settings. Returning to the hub clears the previous deal.

The hub test uses four independent browser sessions. It covers joining, chat, a complete Oddword round, private confirmations, scoring, role reveals, a guest reload, then visits to Werewolf and Starfall Crew with the original seats. The switch test covers all five titles, both languages, late joins and reconnection.

## Games reviewed

| Game | Changes and checks |
| --- | --- |
| Oddword | Speaker handoff, clue previews, hidden words after a turn, skip ballots, weighted vote totals, results, reactions and offline pass-and-play. |
| Midnight Manor | Private target selection, sleeping and waking, dawn reports, day votes, reveals and replay. |
| Werewolf | Team filters, wrapping role descriptions, private reports, interaction between powers, ties, disconnects and replay. |
| Double Trouble | Private signals, vote confirmations, reconnects, reports and rematches. Reopening a ballot after a departure keeps previously locked signals. |
| Starfall Crew | Crew selection, approval votes, secret cards, flight results, captain refresh and reset. Replacement crews favor connected players. |

## New Werewolf options

| Role | Effect |
| --- | --- |
| Alpha Wolf | Breaks a tied hunt when its choice is a leading target. |
| Wolf Cub | Death lets the pack bypass the Protector on the next hunt. |
| Witch | Has one dose of poison per game. |
| Elder | Survives the first otherwise lethal wolf attack. |
| Fool | Survives the first vote that would eliminate them. |
| Tracker | Learns whom a player visited. |
| Twins | Two villagers recognize each other at the start. |
| Ranger | Sees who visited one home. |
| Medium | Learns the true role of an eliminated player. |
| Drunk | Belongs to the village and appears as a wolf to the Seer. |
| Mayor | Casts a double ballot, including votes to skip. |
| Blacksmith | Forges one ward to stop one wolf attack on another player. |

## Reproduce the checks

Run `npm ci`, `npm run build`, `npm test` and `npm start`. With the server running, install Chromium using `npx playwright install chromium`, then run `npm run test:browser` and `npm run test:responsive`. Set `CHROMIUM` for an existing browser executable or `BASE` for a different test server.

The browser checks use Chromium with simulated phone, tablet and desktop viewports. The shared game gallery fits one screen at standard text size in the tested portrait layouts starting at 320 × 568, and on desktop. Long rosters, role guides and settings can scroll. Reduced motion and Vietnamese text are covered. Physical iPhones and Safari still need a device check.

Rooms live in one server process. A refresh can recover a seat while the room exists. A restart or deployment clears active rooms. Empty rooms expire after 30 minutes.
