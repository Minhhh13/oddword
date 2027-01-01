# Gameplay audit

## Shared party

Start a room from the home screen and invite friends before picking a game. The host controls the group’s destination. Guests can browse the hub privately. The room keeps the same invite, profiles and scores across games. Each title has its own settings. Returning to the hub clears the previous deal.

The hub test uses four independent browser sessions. It covers joining, chat, a complete Oddword round, private confirmations, scoring, role reveals, a guest reload, then visits to Werewolf and Starfall Crew with the original seats. The switch test covers all five titles, both languages, late joins and reconnection.

## Party identity, guides and screen fit

- `checks/party-name.mjs` creates named and unnamed rooms, verifies text escaping, checks host permissions and follows a seat through game changes and reconnection.
- `checks/guides.mjs` opens every guide from the public shelf and from both sides of a shared party. It checks English, Vietnamese, landscape layout, the bot quantity picker and the last available seat.
- `checks/quick-chat.mjs` checks the two chat shortcuts in each lobby and tests translated replies, text safety, draft retention, rapid messages, on-screen previews and night restrictions across independent browser seats.
- `checks/pack.mjs` deals six independent browser seats and exercises two wolves in English and Vietnamese. It checks draft picks, ties, passing, locking and review, then verifies that private taps produce no tones or village state updates. The public dawn cue and chat return together. Server tests cover the deadline, Alpha tie breaks and departures.
- During play the desktop sidebar contains the roster and history. On narrow screens the players button switches views. The next phase or a new turn for the viewer restores the board. In large groups the list of eligible players can scroll independently.
- `checks/solo.mjs` checks the table, Spoken button and text clue input against the phone viewport. `checks/night.mjs` checks board height at each stage of a five-seat game. The remaining browser checks include table reactions, mini games and reduced motion.

## Games reviewed

| Game | Changes and checks |
| --- | --- |
| Oddword | Speaker handoff, clue previews, hidden words after a turn, skip ballots, weighted vote totals, results, reactions and offline pass-and-play. |
| Midnight Manor | Private target selection, sleeping and waking, dawn reports, day votes, reveals and replay. |
| Werewolf | Team filters, wrapping role descriptions, private reports, interaction between powers, ties, disconnects and replay. |
| Double Trouble | Private signals, vote confirmations, reconnects, reports and rematches. Reopening a ballot after a departure keeps previously locked signals. |
| Starfall Crew | Crew selection, approval votes, secret cards, flight results, captain refresh and reset. Replacement crews favor connected players. |

## Role expansion and replay audit

Two rounds of additions introduced 26 optional roles across four titles. No Oddword roles changed. Each of these four lobbies offers five **Role mixes**, including **Classic**. The host can change the mix, edit individual roles and save the result as a default. Night games set the attacker count to Auto when applying a mix. Other preferences such as timers, category selections and end reveals stay in place.

| Game | New role | Once per game unless otherwise stated |
| --- | --- | --- |
| Midnight Manor | Forger | The Detective’s first check reads innocent. A later check exposes the Forger. |
| Midnight Manor | Prowler | Each night they join the attack, they see which guests visited the target. |
| Midnight Manor | Locksmith | Blocks one person’s night action. Other murderers can still act. |
| Midnight Manor | Coroner | Each night, checks an eliminated player’s true role and last visit. |
| Midnight Manor | Barrister | Gives another player an alibi for the coming vote, including a runoff. |
| Midnight Manor | Valet | Each night, can take another guest’s place if an attack gets past the Doctor. |
| Double Trouble | Relay | A spy sends a backup signal to a second person. Either can reach their partner. |
| Double Trouble | Scout | A spy privately learns the name of one living civilian. |
| Double Trouble | Analyst | A civilian learns whether two other players are on the same side. |
| Double Trouble | Jammer | A civilian blocks a suspect’s outgoing spy signals for one round. |
| Starfall Crew | Navigator | Flies and privately learns how many Raiders were aboard after landing. |
| Starfall Crew | Envoy | Adds an extra approval when voting for a proposed crew. |
| Starfall Crew | Jammer | Rejects a crew and cancels one approval if there is one. |
| Starfall Crew | Corsair | Deals two hits as the only Raider on a flight of at least three. |
| Werewolf | Mist Wolf | Hunts without leaving tracks every night. The Seer can still identify them. |
| Werewolf | Oracle | Each night, checks whether either of a target’s two living neighbors is a wolf. |
| Midnight Manor | Mastermind | Each night, breaks a tie when their choice is one of the leading targets. |
| Midnight Manor | Concierge | Tracks one person’s night visit each round. |
| Midnight Manor | Courier | Sends a signed letter confirming the Courier’s role to one recipient. |
| Midnight Manor | Inspector | From night two, learns one guest’s final ballot from the previous day. |
| Werewolf | Dire Wolf | Learns the victim’s true role on each successful hunt they join. |
| Werewolf | Bard | Listens at a home each night to hear if its occupant went out. Mist Wolves are silent. |
| Double Trouble | Tracker | Counts the unblocked spy signals that reached one player. |
| Double Trouble | Warden | Protects another player from the ballot if they are a civilian. |
| Starfall Crew | Analyst | Votes no and privately counts the Raiders who voted yes. |
| Starfall Crew | Hijacker | Can take the next captaincy if a crew they reject fails to pass. |

### Playing solo and managing the party

- In the hub, tap the robot by Invite. In any game lobby, use **Add bots** beside **Switch game**. Fill to the suggested size or specify a number. The server counts bots toward the 20 seats and marks them with a robot. Their turns use the regular game actions. They cannot lead, occupy a disconnected human’s seat or keep an empty room open.
- Bots use their own private information and publicly visible choices. They can follow a hunt, compare clues, send signals, join votes, make flight proposals and choose mission cards. Their clue bank covers all 104 categories in both languages. They have no access to microphones or speech. They cannot interpret free-form conversation.
- The live roster shows portraits and connection status. Open a portrait to see profile actions. Host edits to another person’s name are local to the party. Only connected people can receive the crown. Tests cover the 15-second grace period on disconnect, reconnects, permission checks, score carryover and private bot actions.
- The party browser check listens for the actual animation events on a new seat, profile, bot picker, removal and host transfer. A second browser using reduced motion verifies these effects stay off.
- The toolbar, roster, team filters, game settings, word cards, role guides and dialogs were checked on narrow screens. The browser checks include portrait and landscape viewports, both languages, custom avatars, long nicknames and reduced motion. Scroll the member row to reach everyone or open the player count for a full list.

### Findings and regression coverage

- Two quick taps could drop the first role selection. The host now sees each tap immediately, and the server merges only changed settings. Tests exercise rapid input, simultaneous host tabs, host-only editing and reloads.
- The Starfall Scout used to sample the first Raider every time. Scans now draw from the whole Raider team. Submitting in one tab closes stale private controls in the other.
- Double Trouble keeps specialist results private, refunds a pending targeted ability if its target leaves and keeps the vote lock across a runoff.
- Night guides filter by team. The settings check seat limits before starting. The Oracle confirmation names the two neighbors the player will check.
- `test/mixes.test.js` plays through scoring, reveals, reset and a second deal for all 318 supported mix and player-count combinations. These are game engine checks. Separate browser checks exercise representative live interactions. These checks do not measure win rates or prove competitive balance.

## Earlier Werewolf options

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
