# NeuroPath API reference

Every route is under `/api`. "Signed in" means any valid access token; roles are `Admin`, `Trainer` and `User`. Errors are returned as RFC 7807 problem details with a `traceId`.

Interactive documentation is served at `/swagger` in the Development environment.

## Health

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Anyone | Liveness: the process is running |
| GET | `/health/ready` | Anyone | Readiness: the database is reachable |

## `/api/feedback`

| Method | Route | Access |
|---|---|---|
| GET | `/api/feedback/mine` | Signed in |
| POST | `/api/feedback` | Signed in |
| GET | `/api/feedback?reviewed=false` | Admin |
| GET | `/api/feedback/counts` | Admin |
| POST | `/api/feedback/{id}/respond` | Admin |

## `/api/reports`

| Method | Route | Access |
|---|---|---|
| POST | `/api/reports` | Signed in |
| GET | `/api/reports?status=Pending` | Admin |
| GET | `/api/reports/counts` | Admin |
| PUT | `/api/reports/{id}/review` | Admin |

`ReportDto` includes `targetName` (team name, exercise/article title or a comment excerpt; null if the item is gone) and `reviewedByUserName`. A review can't set the status back to `Pending`. The first time a report is closed (`Resolved` or `Dismissed`) the reporter gets a "Thanks for your report" notification (`SupportReply`, `referenceType: "Report"`); review notes stay internal.

## `/api/support-tickets`

| Method | Route | Access |
|---|---|---|
| GET | `/api/support-tickets/mine` | Signed in |
| POST | `/api/support-tickets` | Signed in |
| GET | `/api/support-tickets?status=Open` | Admin |
| GET | `/api/support-tickets/counts` | Admin |
| PUT | `/api/support-tickets/{id}/assign` | Admin |
| PUT | `/api/support-tickets/{id}/resolve` | Admin |

Resolving a ticket or responding to feedback sends the author a `SupportReply` notification.

## `/api/activity-logs`

| Method | Route | Access |
|---|---|---|
| GET | `/api/activity-logs` | Admin |

## `/api/auth`

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/register` | Anyone |
| POST | `/api/auth/login` | Anyone |
| POST | `/api/auth/refresh` | Anyone |
| POST | `/api/auth/verify-email` | Anyone |
| POST | `/api/auth/resend-verification` | Anyone |
| POST | `/api/auth/forgot-password` | Anyone |
| POST | `/api/auth/reset-password` | Anyone |
| POST | `/api/auth/change-password` | Signed in |
| POST | `/api/auth/logout` | Signed in |

## `/api/brain-areas`

| Method | Route | Access |
|---|---|---|
| GET | `/api/brain-areas` | Anyone |
| GET | `/api/brain-areas/{id}` | Anyone |
| POST | `/api/brain-areas` | Admin |
| PUT | `/api/brain-areas/{id}` | Admin |
| DELETE | `/api/brain-areas/{id}` | Admin |

The list includes `exerciseCount` for each area. The detail adds the scientific description, brain regions (strongest first), cognitive skills and neurotransmitters with their role in that area.

## `/api/brain-regions`

| Method | Route | Access |
|---|---|---|
| GET | `/api/brain-regions` | Anyone |
| GET | `/api/brain-regions/{id}` | Anyone |
| POST | `/api/brain-regions` | Admin |

## `/api/neurotransmitters`

| Method | Route | Access |
|---|---|---|
| GET | `/api/neurotransmitters` | Anyone |
| GET | `/api/neurotransmitters/{id}` | Anyone |

## `/api/cognitive-skills`

| Method | Route | Access |
|---|---|---|
| GET | `/api/cognitive-skills` | Anyone |
| GET | `/api/cognitive-skills/{id}` | Anyone |

## `/api/articles`

| Method | Route | Access |
|---|---|---|
| GET | `/api/articles` | Anyone |
| GET | `/api/articles/featured` | Anyone |
| GET | `/api/articles/categories` | Anyone |
| GET | `/api/articles/categories/{categoryId}` | Anyone |
| GET | `/api/articles/{id}` | Anyone |
| POST | `/api/articles` | Admin, Trainer |
| PUT | `/api/articles/{id}` | Admin, Trainer |
| POST | `/api/articles/{id}/publish` | Admin, Trainer |
| DELETE | `/api/articles/{id}` | Admin, Trainer |
| GET | `/api/articles/{id}/comments` | Anyone |

## `/api/comments`

| Method | Route | Access |
|---|---|---|
| POST | `/api/comments` | Signed in |
| PUT | `/api/comments/{id}` | Signed in |
| DELETE | `/api/comments/{id}` | Signed in |
| POST | `/api/comments/{id}/like` | Signed in |
| DELETE | `/api/comments/{id}/like` | Signed in |

## `/api/bookmarks`

| Method | Route | Access |
|---|---|---|
| GET | `/api/bookmarks` | Signed in |
| POST | `/api/bookmarks` | Signed in |
| DELETE | `/api/bookmarks/{id}` | Signed in |

## `/api/daily-tips`

| Method | Route | Access |
|---|---|---|
| GET | `/api/daily-tips/today` | Anyone |
| GET | `/api/daily-tips` | Admin |
| POST | `/api/daily-tips` | Admin |
| PUT | `/api/daily-tips/{id}` | Admin |
| DELETE | `/api/daily-tips/{id}` | Admin |

## `/api/tags`

| Method | Route | Access |
|---|---|---|
| GET | `/api/tags` | Anyone |
| POST | `/api/tags` | Admin, Trainer |

## `/api/faq`

| Method | Route | Access |
|---|---|---|
| GET | `/api/faq` | Anyone |
| GET | `/api/faq/categories` | Anyone |
| GET | `/api/faq/admin` (every category and question, hidden ones included) | Admin |
| POST | `/api/faq` (`isPublished: false` hides it from the Help page) | Admin |
| PUT | `/api/faq/{id}` (can also move it to another category) | Admin |
| DELETE | `/api/faq/{id}` | Admin |
| POST | `/api/faq/categories` | Admin |
| PUT | `/api/faq/categories/{id}` | Admin |

## `/api/exercises`

| Method | Route | Access |
|---|---|---|
| GET | `/api/exercises` (optional `?brainAreaId=` to list only the exercises that train that area, main focus first) | Anyone |
| GET | `/api/exercises/{id}` | Anyone |
| GET | `/api/exercises/categories` | Anyone |
| GET | `/api/exercises/difficulty-levels` | Anyone |
| POST | `/api/exercises` | Admin, Trainer |
| PUT | `/api/exercises/{id}` | Admin, Trainer |
| DELETE | `/api/exercises/{id}` | Admin, Trainer |
| GET | `/api/exercises/{id}/hints` | Signed in |
| POST | `/api/exercises/{id}/hints` | Admin, Trainer |
| PUT | `/api/exercises/{id}/hints/{hintId}` | Admin, Trainer |
| DELETE | `/api/exercises/{id}/hints/{hintId}` | Admin, Trainer |
| GET | `/api/exercises/{id}/reviews` | Anyone |
| POST | `/api/exercises/{id}/reviews` | Signed in |
| PUT | `/api/exercises/reviews/{reviewId}/approve` | Admin |

## `/api/files`

| Method | Route | Access |
|---|---|---|
| GET | `/api/files` | Signed in |
| POST | `/api/files/avatar` | Signed in |
| POST | `/api/files/exercise-image` | Admin, Trainer |
| POST | `/api/files/article-image` | Admin, Trainer |
| POST | `/api/files/certificate-pdf` | Admin |
| DELETE | `/api/files/{id}` | Signed in |

## `/api/achievements`

| Method | Route | Access |
|---|---|---|
| GET | `/api/achievements` | Anyone |
| GET | `/api/achievements/mine` | Signed in |
| GET | `/api/achievements/progress` | Signed in |
| POST | `/api/achievements` | Admin |
| PUT | `/api/achievements/{id}` | Admin |
| DELETE | `/api/achievements/{id}` | Admin |

## `/api/leaderboard`

| Method | Route | Access |
|---|---|---|
| GET | `/api/leaderboard` | Anyone |
| GET | `/api/leaderboard/champions` | Anyone |
| GET | `/api/leaderboard/games/{exerciseId}` | Anyone |
| GET | `/api/leaderboard/quizzes/{quizId}` | Anyone |
| GET | `/api/leaderboard/streaks` | Anyone |
| POST | `/api/leaderboard/refresh` | Admin |

Boards take `?period=weekly|monthly|alltime`. When the caller is signed in, game and quiz boards also return their own row and rank.

## `/api/bonus`

| Method | Route | Access |
|---|---|---|
| GET | `/api/bonus` | Signed in |
| POST | `/api/bonus/spin` | Signed in |
| POST | `/api/bonus/daily` | Signed in |

## `/api/shop`

| Method | Route | Access |
|---|---|---|
| GET | `/api/shop/items` | Anyone |
| GET | `/api/shop/items/all` | Admin |
| POST | `/api/shop/items` | Admin |
| PUT | `/api/shop/items/{itemId}` | Admin |
| POST | `/api/shop/items/{itemId}/purchase` | Signed in |
| GET | `/api/shop/inventory` | Signed in |
| PUT | `/api/shop/inventory/{inventoryId}/equipped` | Signed in |
| GET | `/api/shop/streak` | Signed in |

## `/api/progress`

| Method | Route | Access |
|---|---|---|
| GET | `/api/progress/summary` | Signed in |
| GET | `/api/progress/brain-areas` | Signed in |
| GET | `/api/progress/snapshots` | Signed in |
| POST | `/api/progress/snapshots` | Signed in |

## `/api/challenges`

| Method | Route | Access |
|---|---|---|
| GET | `/api/challenges` | Anyone |
| GET | `/api/challenges/all?filter=current` | Admin |
| GET | `/api/challenges/mine` | Signed in |
| GET | `/api/challenges/mine/teams` | Signed in |
| GET | `/api/challenges/{id}` | Anyone |
| GET | `/api/challenges/{id}/leaderboard` | Anyone |
| GET | `/api/challenges/{id}/teams` | Anyone |
| POST | `/api/challenges` | Admin |
| PUT | `/api/challenges/{id}` | Admin |
| PUT | `/api/challenges/{id}/active` | Admin |
| POST | `/api/challenges/{id}/join` | Signed in |
| POST | `/api/challenges/{id}/teams/{teamId}/join` | Signed in |

An individual challenge and a team challenge are created automatically for every week (Monday 00:00 – Sunday 23:59:59 UTC) by the maintenance job, each only when no challenge of the same kind (individual or team, even a switched-off one) overlaps that week, so admin-made challenges take their place. The weekly team challenge has only a points target (2,000–3,000 team points, rotating between three templates). The leaderboard hides players who turned off *Show on leaderboard*.

`GET /api/challenges/all` lists every challenge for the admin screen (`filter`: `current` = active and not ended, `ended`, `inactive`, `all`; paged). Challenge DTOs include `completedCount`, and create/update accept an optional `maxParticipants`. Finishing a challenge sends the player a `ChallengeCompleted` notification with the bonus.

Team challenges: a team leader or co-leader enters the team with `POST /api/challenges/{id}/teams/{teamId}/join`; from then on every point a member earns counts toward the challenge's `targetPoints` (the other targets are not used for teams). `GET /api/challenges/{id}/teams` ranks the entered teams (top 50, archived teams hidden), and `GET /api/challenges/mine/teams` lists the entries of the caller's active teams with the challenge title/dates and the caller's `myRole`. When a team reaches the target, the challenge's bonus is added to the team's points (not to each player) and every member gets a `ChallengeCompleted` notification.

## `/api/courses`

| Method | Route | Access |
|---|---|---|
| GET | `/api/courses` | Anyone |
| GET | `/api/courses/{id}` | Anyone |
| POST | `/api/courses` | Admin, Trainer |
| PUT | `/api/courses/{id}` | Admin, Trainer |
| DELETE | `/api/courses/{id}` | Admin, Trainer |
| POST | `/api/courses/{id}/publish` | Admin, Trainer |
| POST | `/api/courses/{id}/lessons` | Admin, Trainer |
| PUT | `/api/courses/{id}/lessons/{lessonId}` | Admin, Trainer |
| DELETE | `/api/courses/{id}/lessons/{lessonId}` | Admin, Trainer |
| POST | `/api/courses/{id}/enroll` | Signed in |
| POST | `/api/courses/{id}/lessons/{lessonId}/complete` | Signed in |
| GET | `/api/courses/progress` | Signed in |

## `/api/assessments`

| Method | Route | Access |
|---|---|---|
| GET | `/api/assessments` | Anyone |
| GET | `/api/assessments/{id}` | Signed in |
| POST | `/api/assessments` | Admin |
| PUT | `/api/assessments/{id}` | Admin |
| DELETE | `/api/assessments/{id}` | Admin |
| POST | `/api/assessments/{id}/questions` | Admin |
| POST | `/api/assessments/{id}/submit` | Signed in |
| GET | `/api/assessments/results` | Signed in |

## `/api/certificates`

| Method | Route | Access |
|---|---|---|
| GET | `/api/certificates` | Anyone |
| GET | `/api/certificates/mine` | Signed in |
| POST | `/api/certificates` | Admin |
| PUT | `/api/certificates/{id}` | Admin |

## `/api/quizzes`

| Method | Route | Access |
|---|---|---|
| GET | `/api/quizzes` | Anyone |
| GET | `/api/quizzes/{id}` | Signed in |
| POST | `/api/quizzes` | Admin, Trainer |
| POST | `/api/quizzes/{id}/questions` | Admin, Trainer |
| PUT | `/api/quizzes/{id}` | Admin, Trainer |
| PUT | `/api/quizzes/{id}/questions/{questionId}` | Admin, Trainer |
| DELETE | `/api/quizzes/{id}/questions/{questionId}` | Admin, Trainer |
| POST | `/api/quizzes/{id}/unpublish` | Admin, Trainer |
| POST | `/api/quizzes/{id}/publish` | Admin, Trainer |
| DELETE | `/api/quizzes/{id}` | Admin, Trainer |
| POST | `/api/quizzes/{id}/start` | Signed in |
| POST | `/api/quizzes/submit` | Signed in |
| GET | `/api/quizzes/history` | Signed in |

## `/api/friends`

| Method | Route | Access |
|---|---|---|
| GET | `/api/friends` | Signed in |
| GET | `/api/friends/requests` | Signed in |
| GET | `/api/friends/requests/sent` | Signed in |
| GET | `/api/friends/search?q=&limit=` | Signed in |
| POST | `/api/friends/requests` | Signed in |
| POST | `/api/friends/requests/{requestId}/accept` | Signed in |
| POST | `/api/friends/requests/{requestId}/reject` | Signed in |
| DELETE | `/api/friends/requests/{requestId}` | Signed in |
| DELETE | `/api/friends/{friendId}` | Signed in |

## `/api/messages`

| Method | Route | Access |
|---|---|---|
| GET | `/api/messages/conversations` | Signed in |
| GET | `/api/messages/conversations/{otherUserId}` | Signed in |
| GET | `/api/messages/unread-count` | Signed in |
| POST | `/api/messages` | Signed in |
| POST | `/api/messages/{id}/read` | Signed in |
| POST | `/api/messages/conversations/{otherUserId}/read` | Signed in |

`GET /api/messages/conversations` returns one row per person you have messaged: their name and avatar, the latest message, whether you wrote it, how many of their messages you haven't read, and whether you are still friends (only friends can be messaged). `POST …/conversations/{otherUserId}/read` marks all of that person's messages to you as read and returns how many changed.

## `/api/teams`

| Method | Route | Access |
|---|---|---|
| GET | `/api/teams` | Anyone |
| GET | `/api/teams/mine` | Signed in |
| GET | `/api/teams/{id}` | Anyone |
| GET | `/api/teams/{id}/members` | Anyone |
| GET | `/api/teams/{id}/challenges` | Anyone |
| POST | `/api/teams` | Signed in |
| PUT | `/api/teams/{id}` | Signed in |
| DELETE | `/api/teams/{id}` | Signed in |
| DELETE | `/api/teams/{id}/members/{userId}` | Signed in |
| POST | `/api/teams/{id}/join` | Signed in |
| POST | `/api/teams/{id}/leave` | Signed in |
| PUT | `/api/teams/{id}/members/{userId}/role` | Signed in |

`GET /api/teams/{id}/challenges` lists the team's challenge entries (last 30, newest challenge first) with the challenge's title, dates, `targetPoints` and `bonusPoints`, the team's `totalPoints` and `status`, and its `rank` among the `teamCount` active teams in that challenge (tied teams share a place).

`GET /api/teams?search=` filters active teams by name or description (case ignored). Every team returned by `/api/teams`, `/api/teams/mine` and `/api/teams/{id}` carries `myRole` (`Leader`, `CoLeader`, `Member`, or `null` for guests and non-members). Leaders edit and archive the team and change roles (making someone `Leader` hands over leadership and makes you a co-leader); leaders and co-leaders remove members below their own role; when the leader leaves, the longest-serving co-leader (else member) takes over, and the last member leaving archives the team.

## `/api/training-plans`

| Method | Route | Access |
|---|---|---|
| GET | `/api/training-plans` | Signed in |
| GET | `/api/training-plans/{id}` | Signed in |
| POST | `/api/training-plans` | Signed in |
| PUT | `/api/training-plans/{id}` | Signed in |
| DELETE | `/api/training-plans/{id}` | Signed in |
| POST | `/api/training-plans/{id}/exercises` | Signed in |
| DELETE | `/api/training-plans/exercises/{planExerciseId}` | Signed in |

## `/api/sessions`

| Method | Route | Access |
|---|---|---|
| GET | `/api/sessions` | Signed in |
| POST | `/api/sessions` | Signed in |
| POST | `/api/sessions/{id}/complete` | Signed in |
| POST | `/api/sessions/{id}/exercises` | Signed in |
| GET | `/api/sessions/logs` | Signed in |
| GET | `/api/sessions/stats` | Signed in |

## `/api/users`

| Method | Route | Access |
|---|---|---|
| GET | `/api/users/me` | Signed in |
| GET | `/api/users/me/profile` | Signed in |
| PUT | `/api/users/me/profile` | Signed in |
| GET | `/api/users/me/settings` | Signed in |
| PUT | `/api/users/me/settings` | Signed in |
| DELETE | `/api/users/me` | Signed in |
| GET | `/api/users` | Admin |
| GET | `/api/users/{id}` | Admin |
| PUT | `/api/users/{id}/blocked` | Admin |
| PUT | `/api/users/{id}/role` | Admin |

## `/api/mood-logs`

| Method | Route | Access |
|---|---|---|
| GET | `/api/mood-logs` | Signed in |
| POST | `/api/mood-logs` | Signed in |
| DELETE | `/api/mood-logs/{id}` | Signed in |
| GET | `/api/mood-logs/stats` | Signed in |

## `/api/notifications`

| Method | Route | Access |
|---|---|---|
| GET | `/api/notifications` | Signed in |
| GET | `/api/notifications/unread-count` | Signed in |
| POST | `/api/notifications/{id}/read` | Signed in |
| POST | `/api/notifications/read-all` | Signed in |
| DELETE | `/api/notifications/{id}` | Signed in |
