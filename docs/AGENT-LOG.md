# Agent log

Short notes from the daily improvement agent. Each entry: what was done, and a good next task.

## 2026-12-12 — Mood journal page

- **Done:** new signed-in page `/journal` that puts the existing `/api/mood-logs` endpoints in the UI: a daily check-in form (mood, energy, focus, stress, sleep, sleep quality, water, activity, notes), 30-day averages from `/api/mood-logs/stats`, a 14-entry mood trend, and a history list with delete and "show older". Linked from the top nav ("Journal") and the dashboard header. `MoodLogDto` now returns `WaterIntakeLiters` (it was stored but never sent back), with new `MoodLogServiceTests`. The top nav switches to the burger menu below 1040px (was 920px) and tightens link padding up to 1240px, so ten signed-in links never wrap.
- **Next:** a notifications bell (`/api/notifications`, unread count + list + mark read) — the API is complete but the client never shows notifications. After that: an achievements page listing all achievements (`/api/achievements`) with earned/locked state.

## 2026-12-13 — Achievements page

- **Done:** new signed-in page `/achievements` listing every achievement with earned/locked state, tier, bonus points and a progress bar per requirement (points, exercises, day streak, quizzes passed, courses finished), plus a "closest to unlock" card, All / In progress / Earned filter, a "next step" link on locked cards, and a count of unearned secret achievements (they stay hidden). Backed by a new endpoint `GET /api/achievements/progress` (`AchievementService.GetProgressAsync`, which shares the stats query with `CheckAndAwardAsync`), with three new `AchievementServiceTests`. Linked from the dashboard ("See all" on Recent achievements) and the profile page.
- **Next:** a notifications bell (`/api/notifications`, unread count + list + mark read) — the API is complete and achievement unlocks already create notifications, but the client never shows them. Best done after PR #1 (mood journal) is merged, since both touch the top nav.

## 2026-12-14 — Notifications bell

- **Done:** a bell in the top bar for signed-in users, wired to the existing `/api/notifications` endpoints (no backend change). Unread badge (polled every 60 s while the tab is visible, and on tab focus), a dropdown with the newest notifications (icon per type, relative time, unread highlight), click to mark read and jump to the related page, "Mark all as read", delete per item, "Show older" paging, loading / empty / error states, Escape and outside-click to close, and a full-width panel on phones. New `NotificationsStore` (core) and `NotificationBell` (layout). Nav links are tightened slightly so the extra icon fits without wrapping; the `shell.scss` hunk is copied verbatim from PR #1 so the two merge cleanly.
- **Next:** friend requests and direct messages already create notifications, but the client has no Social page (`/api/friends`, `/api/messages`); a small "Friends" page (list, pending requests with accept/decline) would make those notifications actionable.

## 2026-12-16 — Brain-area pages filled in, exercises grouped by brain area

- **Done (asked by Nino):** every brain-area page was empty because the seeder never linked skills or neurotransmitters to areas and added no brain regions. New `BrainAreaContentSeed` + `EnsureBrainAreaContentAsync` add 12 brain regions, a "How it works" text for each of the 8 areas, and skill / neurotransmitter (with its role) / region links. Only missing content is added: existing text and links that admins edited are never overwritten, so it is safe on the live database (no migration). The brain-area detail now shows the exercises that train it (main focus first, impact meter), regions and neurotransmitter roles; "Train this area" opens `/exercises?area=<id>`. The Exercises page filters by brain area instead of category (later merged into Games, see below) (chips with counts, choice kept in the URL), and each card shows which areas it trains. API: `GET /api/exercises?brainAreaId=`, `exerciseCount` on brain areas, `regions` + neurotransmitter `role` on the detail. Tests: `BrainAreaServiceTests` and a new seeder test.
- **Next:** Creativity and Emotional Intelligence still have no exercises ("Exercises coming soon"). A game for each would complete the set, e.g. "Alternative Uses" or a word-association game for creativity and an "Emotion Match" (name the emotion in a short scenario) for emotional intelligence. After that, the Friends page from the 2026-12-14 note.

## 2026-12-16 — Exercises page merged into Games

- **Done (Nino chose this):** all 14 exercises are games, so "Games" and "Exercises" showed the same list twice. The Exercises menu item is gone; the games hub now has the brain-area filter chips (`/games?area=<id>`), each tile shows its main brain area, and exercises without a game (e.g. added by trainers) are listed under "More exercises" so they stay reachable. `/exercises` (with `?area=`) redirects to `/games`; exercise detail pages stay at `/exercises/:id`. Dashboard, notification and brain-area links point to Games, and brain-area counts say "games". Client only.
- **Next:** a game for Creativity and one for Emotional Intelligence (see the earlier note), then the Friends page.

## 2026-12-16 — Friends page

- **Done:** new signed-in page `/friends` (top nav "Friends"): search people by user name (debounced, term kept in `?q=`), with Add friend / Requested + Cancel / Accept + Decline / Friend per result; incoming requests with the sender's note and Accept / Decline; your friends with "Friends since" and a two-step Remove; sent requests with Cancel. Loading, empty and error states, phone layout and dark theme. "New friend request" notifications now open `/friends`. API: `GET /api/friends/search?q=` (case-insensitive, names that start with the term first, skips yourself, blocked/inactive users and private profiles, returns your relation + pending request id), `GET /api/friends/requests/sent`, `DELETE /api/friends/requests/{id}` (sender withdraws; status `Cancelled`). No migration. Four new `FriendshipServiceTests`.
- **Next:** direct messages (`/api/messages` is complete): a "Message" button on each friend opening a small conversation view, and `MessageReceived` notifications linking to it. An "Add friend" button on leaderboard rows would also help people find each other.

## 2026-12-16 — Odd One Out on phones

- **Done (asked by Nino):** Odd One Out is easier to play on a phone. The board now keeps every tile at least 44 px wide, which is the size a finger can hit reliably. On a narrow screen it stops growing at 5×5 or 6×6 instead of 7×7 (tiles were 31–37 px before, so taps often hit the wrong tile). Difficulty still rises through the shade difference. The board is never taller than the space under the score bar, so it fits a phone held sideways without scrolling during the timed run. If the phone is rotated mid-game, a new round is dealt. Long-press doesn't select text or open the iOS menu. Tiles have a visible keyboard focus ring. The instruction is shortened so it fits on one line. Client only.
- **Next:** check the other grid games (Grid Recall, N-Back, Number Hunt, Mini Sudoku) for the same small-tile problem on narrow phones.

## 2026-12-16 — All games checked on phones

- **Done (asked by Nino):** all 14 games were checked in phone emulation (iPhone SE 320 px, iPhone 13, Galaxy S8, iPhone held sideways) for page width, game height against the screen, tap target size and the system keyboard.
  - **Math Sprint and Digit Span:** on phones they show their own number keys (1–9, delete, 0, enter) instead of the system keyboard. On iPhone the system keyboard doesn't open by itself when the game focuses the input, and when it does open it covers half the board.
  - **Word Scramble:** the letter tiles are buttons. Tap them in order (a full word is checked automatically, a wrong one gives the letters back), with a delete key. Typing still works on a computer.
  - **Layout:** N-Back no longer runs below the screen on small phones. The grid games (Number Hunt, Grid Recall, Memory Match, Mini Sudoku, Go/No-Go) shrink to fit short screens. The score bar is tighter below 380 px. On sideways phones the board loses its fixed minimum height.
  - **Touch details:** Enter/Skip buttons are 46 px tall. "Space" and "←/→" keyboard hints are hidden on touch screens. All game buttons get `touch-action: manipulation`, so fast taps never zoom. Arrow Focus rows can't overflow.
  - Client only.
- **Still open:** on a phone held sideways (≈340 px tall), most games still need a little scrolling, because the top bar and score bar take half the height. Playing in portrait is recommended. A fullscreen "focus" mode that hides the top bar while a game runs would fix this.

## 2026-12-18 — Direct messages

- **Done:** new signed-in page `/messages` (and `/messages/:userId`) built on the existing `/api/messages` endpoints. Inbox with each person's name, avatar, latest message ("You: …" when you wrote it), time and an unread badge; a "Start a chat" list of friends you haven't written to yet; and a chat thread with day separators, "Seen" on your read messages, "Show older messages" paging, Enter to send (Shift+Enter for a new line), a character counter near the 2000 limit, and a note instead of the composer when you're no longer friends. The open thread and inbox refresh every 15 s while the tab is visible and the thread is marked read when opened. On phones one pane shows at a time, with a back button, and the thread fills the screen. Friends page: a "Message" button on every friend and a "Messages" button with the unread count; the top-nav "Friends" link shows an unread-message badge (refreshed when the notification count changes, so no extra polling). "New message" notifications open `/messages`. API: `GET /api/messages/conversations` now returns `ConversationDto` (other user, latest message, `lastFromMe`, `unreadCount`, `isFriend`) instead of a bare message the client couldn't tell the other person from; new `GET /api/messages/unread-count` and `POST /api/messages/conversations/{otherUserId}/read`. No migration. New `DirectMessageServiceTests` (5 tests).
- **Next:** a fullscreen "focus" mode for games on sideways phones (see the 2026-12-16 note), or games for Creativity and Emotional Intelligence. For messages, a small follow-up: an "Add friend" / "Message" button on leaderboard rows.
