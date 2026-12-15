# Agent log

Short notes from the daily improvement agent. Each entry: what was done, and a good next task.

## 2026-12-12 — Mood journal page

- **Done:** new signed-in page `/journal` that puts the existing `/api/mood-logs` endpoints in the UI: a daily check-in form (mood, energy, focus, stress, sleep, sleep quality, water, activity, notes), 30-day averages from `/api/mood-logs/stats`, a 14-entry mood trend, and a history list with delete and "show older". Linked from the top nav ("Journal") and the dashboard header. `MoodLogDto` now returns `WaterIntakeLiters` (it was stored but never sent back), with new `MoodLogServiceTests`. The top nav switches to the burger menu below 1040px (was 920px) and tightens link padding up to 1240px, so ten signed-in links never wrap.
- **Next:** a notifications bell (`/api/notifications`, unread count + list + mark read) — the API is complete but the client never shows notifications. After that: an achievements page listing all achievements (`/api/achievements`) with earned/locked state.

## 2026-12-14 — Notifications bell

- **Done:** a bell in the top bar for signed-in users, wired to the existing `/api/notifications` endpoints (no backend change). Unread badge (polled every 60 s while the tab is visible, and on tab focus), a dropdown with the newest notifications (icon per type, relative time, unread highlight), click to mark read and jump to the related page, "Mark all as read", delete per item, "Show older" paging, loading / empty / error states, Escape and outside-click to close, and a full-width panel on phones. New `NotificationsStore` (core) and `NotificationBell` (layout). Nav links are tightened slightly so the extra icon fits without wrapping; the `shell.scss` hunk is copied verbatim from PR #1 so the two merge cleanly.
- **Next:** friend requests and direct messages already create notifications, but the client has no Social page (`/api/friends`, `/api/messages`); a small "Friends" page (list, pending requests with accept/decline) would make those notifications actionable.
