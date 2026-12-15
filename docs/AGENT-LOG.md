# Agent log

Short notes from the daily improvement agent. Each entry: what was done, and a good next task.

## 2026-12-14 — Notifications bell

- **Done:** a bell in the top bar for signed-in users, wired to the existing `/api/notifications` endpoints (no backend change). Unread badge (polled every 60 s while the tab is visible, and on tab focus), a dropdown with the newest notifications (icon per type, relative time, unread highlight), click to mark read and jump to the related page, "Mark all as read", delete per item, "Show older" paging, loading / empty / error states, Escape and outside-click to close, and a full-width panel on phones. New `NotificationsStore` (core) and `NotificationBell` (layout). Nav links are tightened slightly so the extra icon fits without wrapping; the `shell.scss` hunk is copied verbatim from PR #1 so the two merge cleanly.
- **Next:** friend requests and direct messages already create notifications, but the client has no Social page (`/api/friends`, `/api/messages`); a small "Friends" page (list, pending requests with accept/decline) would make those notifications actionable.
