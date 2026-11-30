# The Golden Ticket — Phase 1 Technical Specification
> *"This time it's not a scam, it's a surprise."*

## 1. Project Overview & Phased Scope

We are building a real-time, multi-round treasure hunt platform for **"The Golden Ticket"** (*"This time it's not a scam, it's a surprise"*), themed around the sitcom ***The Office*** (US). The full system uses a **MERN + Socket.IO** backend serving two client surfaces: an **Admin & Live Leaderboard Web App** (React) and a **Player Mobile App** (React Native / Expo).

### Phase 1 Scope (Build Now)
Focus exclusively on building and verifying:
1. **Backend API & Real-Time Engine** (`server/`): Node.js, Express, MongoDB (Mongoose), JWT Auth, and Socket.IO.
2. **Admin Web App** (`admin-web/`): Organizer portal to log in, manage 3 rounds and their ordered challenges, author clues/answers, generate printable QR codes, manage teams, control game gates, and test the full gameplay loop via a built-in simulator.
3. **Main-Screen Live Leaderboard** (`admin-web/` route `/leaderboard`): Full-screen, read-only projector view updating in real time via Socket.IO.
4. **End-to-End Connectivity Verification**: Health checks, live WebSocket status telemetry, persistence checks, and a mock player simulator to verify strict progression before mobile development begins.

### Phase 2 Scope (Design For Now, Build Later)
- **Player Mobile App** (`mobile-app/` — React Native + Expo): Players log in, view only their active clue, scan/upload QR codes, submit text answers, and view the live leaderboard.
- **Finalized Round-Specific Mechanics**: There will be **exactly 3 rounds**, each with its own unique challenges and rules. The exact rule variations per round will be finalized later; therefore, the `Round` model and Admin UI **must remain modular and extensible** via a `rulesConfig` object so custom mechanics (e.g., time bonuses, top-N cutoffs, hint limits, penalty multipliers) can be plugged in without database migrations.

---

## 2. Theme, Branding & UX Guidelines (*The Office — The Golden Ticket*)

Apply a cohesive, legible *The Office* + Golden Ticket aesthetic without sacrificing usability or readability:

| Functional Concept | In-Theme Naming / Copy |
|---|---|
| Event Name | **The Golden Ticket** |
| Event Tagline | *"This time it's not a scam, it's a surprise."* |
| Admin Portal Header | **The Golden Ticket — Dunder Mifflin Regional Management** |
| Main-Screen Leaderboard | **THE GOLDEN TICKET — LIVE STANDINGS** *(Subtitle: "This time it's not a scam, it's a surprise.")* |
| Points / Score | **Schrute Bucks** |
| Milestone Notifications | **Dundie Awards** (e.g., *"Fine Work Award — First to clear Round 1"*) |
| Round 1 Default Title | **Round 1 — Orientation Day** |
| Round 2 Default Title | **Round 2 — Dwight's Security Drill** |
| Round 3 Default Title | **Round 3 — The Dundies Finale** |
| Locked Round Waiting State | **Break Room / Pretzel Day Lobby** |
| Hint Action | **Call Help Desk / Ask Michael** |

- **Color Palette & Admin UI Style**: Clean Dunder Mifflin corporate intranet feel—crisp white/off-white paper cards, corporate navy (`#1B365D`) primary surfaces, **Golden Ticket metallic gold (`#D4AF37` / `#F5C542`)** for highlights, badges, and top ranks, muted slate borders, monospace badges for tokens/order IDs, and subtle stamp badges (`LOCKED`, `ACTIVE`, `COMPLETED`, `CONFIDENTIAL`).
- **Projector Leaderboard Visual Style**: High-contrast dark navy (`#0F1E36`) with crisp gold (`#F5C542`) accents, extra-large typography (`text-2xl` to `text-5xl`), zero navigation chrome/sidebars, smooth rank-reorder animations, and bold progress indicators readable from the back of an auditorium.

---

## 3. Tech Stack & Repository Structure

### Stack Decisions
- **Runtime & Module System**: Node.js (LTS), ES Modules (`"type": "module"`).
- **Backend (`server/`)**:
  - `express`, `mongoose`, `socket.io`, `cors`, `dotenv`, `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit`
- **Admin & Leaderboard Web (`admin-web/`)**:
  - React + Vite (`@vitejs/plugin-react`)
  - Tailwind CSS
  - `react-router-dom`
  - `axios`
  - `socket.io-client`
  - `qrcode.react` (use `QRCodeSVG` with `level="M"` and `marginSize={4}`)
  - `@dnd-kit/core` + `@dnd-kit/sortable` (for drag-and-drop challenge ordering)
  - `lucide-react` (icons)

### Monorepo Directory Structure
```text
golden-ticket-hunt/
├── SPEC.md
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/
│       │   └── db.js
│       ├── middleware/
│       │   ├── auth.js            # JWT verification + role guards
│       │   ├── errorHandler.js    # Centralized JSON error responses
│       │   └── rateLimiter.js     # Brute-force protection
│       ├── models/
│       │   ├── AdminUser.js
│       │   ├── GameState.js
│       │   ├── Round.js
│       │   ├── Challenge.js
│       │   ├── Team.js
│       │   └── Submission.js
│       ├── routes/
│       │   ├── health.routes.js
│       │   ├── auth.routes.js
│       │   ├── admin.routes.js
│       │   ├── game.routes.js     # Player progression engine (used by Simulator now & Mobile later)
│       │   └── leaderboard.routes.js
│       ├── services/
│       │   ├── progression.service.js   # Strict order, QR/answer validation, scoring
│       │   ├── leaderboard.service.js   # Ranking query & Socket.IO broadcaster
│       │   └── normalize.util.js        # Answer normalization helper
│       ├── sockets/
│       │   └── index.js           # Socket.IO initialization, rooms, telemetry
│       ├── seed.js                # Idempotent bootstrapper (Admin, GameState, 3 Rounds)
│       └── server.js              # Entry point binding Express + HTTP + Socket.IO
└── admin-web/
    ├── .env.example
    ├── package.json
    └── src/
        ├── lib/
        │   ├── api.js             # Axios instance with JWT interceptor
        │   └── socket.js          # Socket.IO client singleton + connection state hooks
        ├── context/
        │   ├── AuthContext.jsx
        │   └── SocketContext.jsx
        ├── components/
        │   ├── Layout.jsx         # Sidebar + Top Connectivity Status Bar
        │   ├── ConnectivityBar.jsx
        │   ├── ChallengeModal.jsx
        │   ├── SortableChallengeRow.jsx
        │   ├── QRCard.jsx
        │   └── DundieToast.jsx
        ├── pages/
        │   ├── LoginPage.jsx
        │   ├── RoundsPage.jsx     # 3-Round workspace + ordered challenges
        │   ├── QRStudioPage.jsx   # Printable QR sheet view
        │   ├── TeamsPage.jsx      # Team CRUD, live matrix, manual overrides
        │   ├── ControlRoomPage.jsx# Global game state, round gates, announcements, Dundies
        │   ├── SimulatorPage.jsx  # Mock player flow + connectivity verification tool
        │   └── LeaderboardPage.jsx# Dedicated full-screen /leaderboard projector route
        ├── App.jsx
        └── main.jsx
```

### Environment Variables

**`server/.env.example`**
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/golden_ticket_hunt
JWT_SECRET=replace_with_long_random_secret
JWT_EXPIRES_IN=12h
ALLOWED_ORIGINS=http://localhost:5173
DEFAULT_ADMIN_EMAIL=admin@dundermifflin.local
DEFAULT_ADMIN_PASSWORD=change_me_now
```

**`admin-web/.env.example`**
```env
VITE_API_URL=http://localhost:5000
```

---

## 4. Database Schema Design (MongoDB + Mongoose)

Use `{ timestamps: true }` on all collections.

### 4.1 `AdminUser` (`admin_users`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `name` | String | Required |
| `email` | String | Required, unique, lowercase, trimmed |
| `passwordHash` | String | Required (`bcryptjs` hashed, cost >= 10) |
| `role` | String | Enum: `['super_admin', 'volunteer']`, default `'super_admin'` |

*Role Permissions*:
- `super_admin`: Full CRUD on rounds, challenges, teams, game state, QR regeneration, and score overrides.
- `volunteer`: Read-only access to rounds, QR print sheet, and live team matrix (cannot delete/edit challenges or change global round gates).

### 4.2 `GameState` (`game_states` — Singleton Document)
| Field | Type | Constraints / Notes |
|---|---|---|
| `key` | String | Unique, fixed value `'global'` |
| `eventName` | String | Default `'The Golden Ticket'` |
| `eventTagline` | String | Default `"This time it's not a scam, it's a surprise."` |
| `eventStatus` | String | Enum: `['waiting', 'live', 'paused', 'ended']`, default `'waiting'` |
| `activeAnnouncement` | Object | `{ message: String, sentAt: Date, active: Boolean }` |

### 4.3 `Round` (`rounds` — Strictly 3 Documents)
| Field | Type | Constraints / Notes |
|---|---|---|
| `roundNumber` | Number | Required, unique, enum `[1, 2, 3]` |
| `title` | String | Required |
| `description` | String | Optional theme briefing shown to players |
| `status` | String | Enum: `['locked', 'active', 'completed']`, default `'locked'` |
| `qualificationLimit` | Number | Nullable (`null` = all teams allowed; integer `N` = top N teams qualify) |
| `rulesConfig` | Mixed (`Object`) | Default `{}`. Extensible key-value configuration for future round-specific rules (e.g., `{ timeLimitMinutes: 45, maxHintsPerChallenge: 1, wrongAnswerCooldownSec: 5 }`) |

### 4.4 `Challenge` (`challenges`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `roundId` | ObjectId | Ref `'Round'`, required, indexed |
| `order` | Number | Required, integer >= 1 (1-based strict sequence within the round) |
| `title` | String | Required (short internal/player heading) |
| `clueText` | String | Required (clue displayed to player to find QR or solve riddle) |
| `puzzleText` | String | Optional (for `qr_then_text`: the puzzle revealed **only after** scanning the QR) |
| `mediaUrl` | String | Optional (image/audio URL for media clues) |
| `type` | String | Enum: `['qr_only', 'text_puzzle', 'qr_then_text']`, default `'qr_then_text'` |
| `qrToken` | String | Unique, auto-generated `crypto.randomBytes(16).toString('hex')` (32-char opaque hex) |
| `acceptedAnswers` | [String] | Array of normalized lowercase strings (used by `text_puzzle` and `qr_then_text`) |
| `points` | Number | Default `100` (Schrute Bucks awarded on solve) |
| `hintText` | String | Optional hint text |
| `hintCost` | Number | Default `25` (Schrute Bucks deducted if hint requested) |
| `locationNote` | String | Admin-only physical hiding location printed on QR sheets. **NEVER returned to players.** |
| `isActive` | Boolean | Default `true` (allows hot-disabling a broken challenge mid-event) |

*Indexes*:
- `{ roundId: 1, order: 1 }` for fast ordered retrieval.
- `{ qrToken: 1 }` unique.

### 4.5 `Team` (`teams`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `teamName` | String | Required, unique, trimmed |
| `teamCode` | String | Required, unique, uppercase (short login ID, e.g., `SCRANTON01`) |
| `passwordHash` | String | Required (`bcryptjs` hashed) |
| `currentRoundNumber` | Number | Default `1` (1, 2, 3, or `4` when all 3 rounds completed) |
| `currentChallengeOrder` | Number | Default `1` |
| `qrUnlockedChallenges` | [ObjectId] | Ref `'Challenge'`; stores challenges where `qr_then_text` QR step is already verified |
| `hintsUnlockedChallenges` | [ObjectId] | Ref `'Challenge'`; prevents charging hint cost twice for the same challenge |
| `schruteBucks` | Number | Default `0` |
| `hintsUsed` | Number | Default `0` |
| `lastSolvedAt` | Date | Nullable; updated on every valid challenge completion (tie-breaker: earlier wins) |
| `lastActiveAt` | Date | Updated on API interactions (used by Admin to flag stuck/idle teams) |
| `status` | String | Enum: `['active', 'eliminated', 'disqualified']`, default `'active'` |
| `isTestTeam` | Boolean | Default `false` (allows one-click cleanup of simulator test teams before event start) |

### 4.6 `Submission` (`submissions`)
| Field | Type | Constraints / Notes |
|---|---|---|
| `teamId` | ObjectId | Ref `'Team'`, required, indexed |
| `roundId` | ObjectId | Ref `'Round'`, required |
| `challengeId` | ObjectId | Ref `'Challenge'`, required |
| `actionType` | String | Enum: `['qr_scan', 'text_answer']`, required |
| `submittedPayload` | String | Raw submitted text or QR token (for audit trail) |
| `isCorrect` | Boolean | Required |
| `completedChallenge` | Boolean | `true` only when this submission finishes the challenge (differentiates QR unlock from final solve in `qr_then_text`) |
| `pointsAwarded` | Number | Default `0` |
| `submittedAt` | Date | Default `Date.now` |

*Critical Anti-Duplicate Index*:
- Create a **unique partial index** on `{ teamId: 1, challengeId: 1 }` with `partialFilterExpression: { completedChallenge: true }`. This guarantees a team can never earn points twice for the same challenge under double-taps or concurrent requests.

---

## 5. Core Progression Rules, Security & Anti-Cheat

1. **Zero-Leak Enforcement**:
   - Player endpoints (`GET /api/game/state`) must project/strip sensitive fields. **Never** expose `qrToken`, `acceptedAnswers`, `locationNote`, `hintText` (unless unlocked by that team), `puzzleText` (for `qr_then_text`, until the QR is verified), or any future challenges.
2. **Strict Sequential Order**:
   - A team may only interact with the single active challenge matching `round.roundNumber === team.currentRoundNumber` AND `challenge.order === team.currentChallengeOrder` (skipping any `isActive: false` challenges cleanly).
   - If a team submits a valid `qrToken` belonging to Round 2 Challenge 3 while they are on Round 2 Challenge 1, reject it with HTTP `400` and message `"This QR code does not match your current active challenge."` (Do not confirm which challenge it belongs to.)
3. **Round Gate & Event Status Checks**:
   - If `GameState.eventStatus !== 'live'`, block player submissions with HTTP `423` (Locked) and return the current `eventStatus`.
   - If the team's `currentRoundNumber` round has `status !== 'active'`, return a `waiting_for_round` state so the client renders the Break Room lobby until Admin activates the next round.
   - If the team's `status` is `'eliminated'` or `'disqualified'`, block submissions with HTTP `403`.
4. **Answer Normalization (`normalize.util.js`)**:
   - Normalize both stored `acceptedAnswers` and player submissions via: `.trim().toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ')`.
5. **Progression Advancement Logic (`progression.service.js`)**:
   - When a challenge is completed:
     1. Record `Submission` with `isCorrect: true`, `completedChallenge: true`, `pointsAwarded: challenge.points`.
     2. Atomically increment `team.schruteBucks` by `challenge.points`, update `team.lastSolvedAt = new Date()`.
     3. Find the next active challenge in the same round with `order > currentChallengeOrder`.
     4. If found, set `team.currentChallengeOrder = nextChallenge.order`.
     5. If none left in this round, increment `team.currentRoundNumber += 1` and reset `team.currentChallengeOrder = 1` (if `currentRoundNumber` becomes `4`, team has finished the entire hunt). Also check if this team is the **first team to complete that round**—if so, emit an `event:milestone` Dundie toast!
     6. Broadcast updated leaderboard via Socket.IO (`leaderboard:update`).
6. **Challenge Re-indexing on Delete**:
   - Deleting a challenge must automatically re-sequence remaining challenges in that round (`1..M`) in a bulk write so there are no gaps in `order`.
7. **Rate Limiting & Hardening**:
   - Use `helmet()`.
   - Strict CORS using `ALLOWED_ORIGINS` (comma-separated list parsed into an array, supporting both local Vite dev and future cloud domains).
   - Rate limit `/api/auth/*` (e.g., 20 req / 15 min per IP) and `/api/game/submit-answer` (e.g., 1 request per 3–5 seconds per team/IP to block brute-force guessing).

---

## 6. REST API Specification

All responses use JSON. Errors follow `{ error: string, code?: string }`.

### 6.1 Health & Connectivity
- `GET /api/health` *(Public)*
  - Returns `{ ok: boolean, eventName: string, eventTagline: string, dbState: number, dbStatus: 'connected' | 'disconnected', connectedSockets: number, eventStatus: string, serverTime: string, uptimeSec: number }`.

### 6.2 Authentication
- `POST /api/auth/admin/login` — Body: `{ email, password }`. Returns `{ token, user: { id, name, email, role } }`.
- `POST /api/auth/team/login` — Body: `{ teamCode, password }`. Returns `{ token, team: { id, teamName, teamCode, currentRoundNumber, currentChallengeOrder, schruteBucks } }`. *(Used by Simulator now and React Native in Phase 2.)*
- `GET /api/auth/me` *(Requires valid JWT)* — Returns current decoded user/team profile.

### 6.3 Admin Routes *(Requires `Bearer <JWT>` with role `super_admin` or `volunteer`; write routes require `super_admin`)*

**Game State & Announcements**
- `GET /api/admin/game-state` — Returns `GameState` singleton.
- `PATCH /api/admin/game-state` *(super_admin)* — Body: `{ eventStatus, eventName?, eventTagline? }`. Emits `game:statusChanged`.
- `POST /api/admin/announcements` *(super_admin)* — Body: `{ message, active }`. Saves to `GameState` and emits `game:announcement`.
- `POST /api/admin/milestones/trigger` *(super_admin)* — Body: `{ title, subtitle, teamName? }`. Emits a manual `event:milestone` Dundie toast to the leaderboard screen.

**Rounds (3 Fixed Rounds)**
- `GET /api/admin/rounds` — Returns all 3 rounds sorted by `roundNumber` with nested ordered `challenges` arrays and team count currently in each round.
- `PATCH /api/admin/rounds/:id` *(super_admin)* — Updates `title`, `description`, `status` (`locked | active | completed`), `qualificationLimit`, or `rulesConfig`. Emits `round:statusChanged` and `rounds:updated`.
- `POST /api/admin/rounds/:id/apply-qualification` *(super_admin)* — Optional action when transitioning to Round 3: if `qualificationLimit` is set to `N`, marks active teams outside the top `N` (by leaderboard rank) as `status: 'eliminated'` and emits `leaderboard:update`.

**Challenges**
- `POST /api/admin/rounds/:roundId/challenges` *(super_admin)* — Creates a new challenge appended to the round's sequence (`order = max + 1`), auto-generating a 32-char hex `qrToken`. Emits `rounds:updated`.
- `PATCH /api/admin/challenges/:id` *(super_admin)* — Edits challenge fields (normalizes `acceptedAnswers`). Emits `rounds:updated`.
- `DELETE /api/admin/challenges/:id` *(super_admin)* — Deletes challenge and re-sequences remaining challenges in that round (`1..M`). Emits `rounds:updated`.
- `PATCH /api/admin/rounds/:roundId/reorder` *(super_admin)* — Body: `{ orderedIds: string[] }`. Validates all IDs belong to `roundId` and performs `bulkWrite` updating `order: index + 1`. Emits `rounds:updated`.
- `POST /api/admin/challenges/:id/regenerate-qr` *(super_admin)* — Replaces `qrToken` with fresh random 32-char hex. Emits `rounds:updated`.

**Teams**
- `GET /api/admin/teams` — Returns all teams with progress, `schruteBucks`, `lastSolvedAt`, `lastActiveAt`, `status`, and `isTestTeam`.
- `POST /api/admin/teams` *(super_admin)* — Creates a single team (`{ teamName, teamCode, password, isTestTeam }`).
- `POST /api/admin/teams/bulk` *(super_admin)* — Accepts array of `{ teamName, teamCode, password }` to batch-register event teams quickly.
- `PATCH /api/admin/teams/:id` *(super_admin)* — Manual admin override for `schruteBucks` (delta or absolute), `currentRoundNumber`, `currentChallengeOrder`, or `status`. Emits `leaderboard:update`.
- `DELETE /api/admin/teams/:id` *(super_admin)* — Deletes team and its submissions. Emits `leaderboard:update`.
- `DELETE /api/admin/teams/test-cleanup` *(super_admin)* — Purges all teams with `isTestTeam: true` and their submissions, then emits `leaderboard:update`.

### 6.4 Public Leaderboard Route
- `GET /api/leaderboard` *(Public — for Main Screen Projector)*
  - Returns `{ eventName, eventTagline, eventStatus, activeAnnouncement, rankings }`.
  - `rankings` includes teams with `status !== 'disqualified'` (optionally filterable with `?includeTest=true`), sorted by:
    1. `schruteBucks` descending (`-1`)
    2. `lastSolvedAt` ascending (`1`, nulls last)
    3. `teamName` ascending (`1`)
  - Each ranking entry includes rank, `teamName`, `schruteBucks`, `currentRoundNumber`, `currentChallengeOrder`, total active challenges in current round, `status`, and `lastSolvedAt`.

### 6.5 Player Game Engine Routes *(Requires Team JWT — Used by Admin Simulator in Phase 1 & React Native in Phase 2)*
- `GET /api/game/state` — Returns `eventName`, `eventTagline`, `eventStatus`, active announcement, team summary, current round gate status (`active | waiting_for_round | completed_all`), and—if active—the **single sanitized active challenge** (no `qrToken`, no `acceptedAnswers`, no `locationNote`; `puzzleText` included only if `type === 'text_puzzle'` or challenge ID is in `qrUnlockedChallenges`; `hintText` included only if challenge ID is in `hintsUnlockedChallenges`).
- `POST /api/game/verify-qr` — Body: `{ qrToken }`.
  - Validates event is `live`, round is `active`, and token matches the team's exact active challenge.
  - If `type === 'qr_only'`: completes challenge, awards Schrute Bucks, advances team, broadcasts leaderboard, returns `{ status: 'completed', pointsAwarded, nextState }`.
  - If `type === 'qr_then_text'`: appends `challenge._id` to `team.qrUnlockedChallenges`, returns `{ status: 'unlocked', puzzleText }`.
- `POST /api/game/submit-answer` — Body: `{ answer }`.
  - Validates event is `live`, round is `active`, challenge accepts text, and (if `qr_then_text`) QR was already unlocked.
  - Compares normalized answer against `acceptedAnswers`. Logs submission regardless of correctness.
  - On match: completes challenge, awards Schrute Bucks, advances team, broadcasts leaderboard, returns `{ status: 'completed', pointsAwarded, nextState }`.
  - On mismatch: returns HTTP `400` `{ error: 'Incorrect answer. Try again.', isCorrect: false }`.
- `POST /api/game/hint` — Unlocks `hintText` for the active challenge, deducts `hintCost` Schrute Bucks once (floor at 0 by default), broadcasts leaderboard update, returns `{ hintText, newBalance }`.

---

## 7. Real-Time Socket.IO Event Contract

Attach Socket.IO to the same Node `http.Server` instance as Express. Configure `transports: ['websocket', 'polling']` so restrictive venue Wi-Fi networks automatically fall back to HTTP long-polling.

### Rooms
Clients emit `room:join` on connect with `{ room: 'admin' | 'leaderboard' | 'players' }`:
- `admin`: Admin dashboard tabs (receives full state & telemetry updates).
- `leaderboard`: Projector screen (receives ranking updates, game status, announcements, Dundie milestones).
- `players`: Future mobile clients & simulator view.

### Server-to-Client Events
| Event Name | Target Rooms | Payload Shape | Trigger |
|---|---|---|---|
| `system:connected` | Connecting socket | `{ socketId, serverTime, connectedSockets }` | Immediate handshake on connect |
| `system:clientsCount` | `admin` | `{ connectedSockets }` | Any socket connects/disconnects |
| `leaderboard:update` | All | `{ rankings: [...], updatedAt }` | Any valid solve, hint cost, team create/delete, or manual override |
| `round:statusChanged` | All | `{ roundId, roundNumber, status, title }` | Admin flips round gate (`locked` / `active` / `completed`) |
| `rounds:updated` | `admin` | `{ roundId, updatedAt }` | Admin adds, edits, deletes, reorders, or regenerates QR for a challenge |
| `game:statusChanged` | All | `{ eventStatus, updatedAt }` | Admin switches `waiting` / `live` / `paused` / `ended` |
| `game:announcement` | All | `{ message, active, sentAt }` | Admin broadcasts or clears announcement |
| `event:milestone` | `leaderboard`, `admin` | `{ id, title, subtitle, teamName, timestamp }` | First team clears a round, or Admin triggers manual Dundie |

---

## 8. Admin Web App & Projector UI Specification (`admin-web/`)

### 8.1 Global Navigation & Connectivity Status Bar (`Layout.jsx` + `ConnectivityBar.jsx`)
Always visible at the top of every `/admin/*` page:
- **Brand Header**: Golden Ticket badge + **"The Golden Ticket"** (subtitle: *Dunder Mifflin Regional Management*).
- **Live Health Indicators** (polled via `/api/health` on load + updated live via Socket.IO):
  - API Server: Green/Red pill
  - MongoDB: Green/Red pill (`dbStatus`)
  - Socket.IO: Green/Amber/Red pill (`Connected` / `Reconnecting` / `Disconnected`) + active connected clients count
- **Global Event Status Badge**: Shows `WAITING`, `LIVE`, `PAUSED`, or `ENDED`.
- **Quick Action**: Button to open `/leaderboard` in a new browser tab for easy projector setup or two-tab real-time testing.

### 8.2 Pages & Capabilities

1. **`/login` (`LoginPage.jsx`)**
   - Styled like a Dunder Mifflin Golden Ticket memo card displaying **"The Golden Ticket"** and the tagline *"This time it's not a scam, it's a surprise."*. Stores JWT in `localStorage` and validates via `/api/auth/me` on app reload.

2. **`/admin/rounds` (`RoundsPage.jsx`)**
   - Top horizontal tab bar for **Round 1**, **Round 2**, and **Round 3**.
   - **Round Header Panel**: Edit title/description, quick status segmented switch (`Locked` / `Active` / `Completed`), `qualificationLimit` input, and an expandable **Round Rules Config (Extensible JSON)** editor so future round rules can be attached cleanly.
   - **Ordered Challenge List**: Drag-and-drop sortable list (`@dnd-kit`) displaying Order `#`, Title, Type badge (`QR Only`, `Text Puzzle`, `QR -> Text`), Schrute Bucks value, Active toggle, and inline QR thumbnail preview. Reordering immediately persists via `PATCH /api/admin/rounds/:roundId/reorder`.
   - **Create / Edit Challenge Modal (`ChallengeModal.jsx`)**:
     - Fields: Title, Type selector, Clue Text, Puzzle Text (shown when `qr_then_text`), Optional Media URL, Accepted Answers (tag/chip input supporting multiple variations), Points (Schrute Bucks), Hint Text, Hint Cost, Admin-only Hiding Location Note, Active toggle.
     - Displays the live generated `QRCodeSVG` and a **Regenerate QR Token** button (with confirmation dialog).

3. **`/admin/qr-studio` (`QRStudioPage.jsx`)**
   - Filter by All Rounds or individual Round (1, 2, or 3).
   - Displays a grid of crisp printable cards for all challenges requiring QR (`qr_only` and `qr_then_text`).
   - Each card prints:
     - Top gold-bordered event label: **THE GOLDEN TICKET**
     - `QRCodeSVG` (`size={180}`, `level="M"`, `marginSize={4}`) encoding **only** the raw 32-char `qrToken`.
     - Below the QR (outside the quiet zone): **Round # • Challenge #**, **Challenge Title**, and **Hiding Spot (`locationNote`)** so volunteers don't mix up posters.
   - Includes a **"Print QR Sheet"** button (`window.print()`) backed by clean `@media print` CSS that hides navigation/chrome and avoids breaking cards across page boundaries (`break-inside: avoid`).

4. **`/admin/teams` (`TeamsPage.jsx`)**
   - Create single team or bulk-paste teams (`TeamName, TeamCode, Password` CSV-style textarea).
   - Live Team Progress Table showing: Rank, Team Name, Team Code, Current Position (`R1 • C2` or `Finished`), Schrute Bucks, Hints Used, Status badge, and **Stuck Alert** badge (highlighted amber if `eventStatus === 'live'` and `lastActiveAt` or `lastSolvedAt` is > 10 minutes ago).
   - Action modal per team: Manually adjust Schrute Bucks (+/- bonus or penalty), jump team to a specific Round/Challenge, toggle Disqualified/Active, or delete.
   - **"Clean Up Test Teams"** button to wipe `isTestTeam: true` records before the live event.

5. **`/admin/control` (`ControlRoomPage.jsx`)**
   - Global Game State controls (`Waiting`, `Live`, `Paused`, `Ended`) with clear visual confirmation.
   - Quick overview switches for all 3 Round Gates (`Locked` / `Active` / `Completed`) + Top-N qualification trigger.
   - Broadcast Announcement form (send/clear live banner to all clients & leaderboard).
   - Manual **Send Dundie Milestone Toast** form (Title + Subtitle + Team) to test or celebrate live moments on the projector screen.

6. **`/admin/simulator` (`SimulatorPage.jsx`) — Phase 1 Connectivity & Progression Tester**
   - Built specifically so organizers can verify the entire game loop before React Native exists:
     - One-click **"Spawn Test Team"** (creates an `isTestTeam: true` team and logs in as that team via `/api/auth/team/login`).
     - Displays the **exact sanitized payload** returned by `GET /api/game/state` (proving zero clue/answer leakage).
     - Interactive controls to:
       1. Paste or quick-select **Correct QR**, **Wrong QR**, or **Out-of-Order Future QR** and hit `POST /api/game/verify-qr`.
       2. Submit a text answer via `POST /api/game/submit-answer`.
       3. Request a hint via `POST /api/game/hint`.
     - Live Event Log pane displaying raw HTTP status codes and incoming Socket.IO events (`leaderboard:update`, `round:statusChanged`, `event:milestone`) with timestamps.

7. **`/leaderboard` (`LeaderboardPage.jsx`) — Dedicated Main-Screen Projector View**
   - Public route (no login required, no admin sidebar).
   - Header: **THE GOLDEN TICKET** (bold gold typography) with subtitle *"This time it's not a scam, it's a surprise."* + live Event Status pill + subtle WebSocket live dot.
   - Active Announcement ticker/banner if an announcement is active.
   - Live ranked table/cards with smooth layout transitions when ranks flip:
     - Rank badge (`#1` highlighted in Golden Ticket gold, `#2` silver, `#3` bronze)
     - Team Name
     - Current Round badge + Challenge Progress Bar (`R2 • 3/5`)
     - Total **Schrute Bucks** (large bold tabular numbers)
   - Full-screen **Dundie Milestone Toast** overlay (`DundieToast.jsx`) that animates in for 6 seconds whenever `event:milestone` fires.

---

## 9. Seeding & Bootstrap (`server/src/seed.js`)

Run automatically on server startup (idempotent — safe to run repeatedly without duplicating data):
1. Ensure singleton `GameState` (`key: 'global'`) exists with `eventName: 'The Golden Ticket'`, `eventTagline: "This time it's not a scam, it's a surprise."`, and `eventStatus: 'waiting'`.
2. Ensure default `super_admin` exists using `DEFAULT_ADMIN_EMAIL` and `DEFAULT_ADMIN_PASSWORD` if `AdminUser.countDocuments() === 0`.
3. Ensure all 3 rounds exist (`roundNumber` 1, 2, 3) with default Office-themed titles and `status: 'locked'` if missing.

---

## 10. Build Order & Verification Checklist (Definition of Done)

Build in this strict order, testing each layer before moving to the next:

### Step 1 — Backend Core & Connectivity
- Initialize `server/`, connect MongoDB, run idempotent seed, attach Socket.IO to Node `http.Server`, implement `/api/health` and Admin JWT auth.
- **Check**: `GET /api/health` returns `ok: true`, `eventName: "The Golden Ticket"`, `dbState: 1`, and 3 seeded rounds exist in MongoDB.

### Step 2 — Full Backend Routes & Progression Engine
- Implement Admin CRUD (rounds, challenges, reorder, QR regeneration, teams, game state), Leaderboard endpoint, and Player Game Engine routes with anti-cheat enforcement and Socket.IO broadcasts.
- **Check**: Unauthenticated calls to `/api/admin/*` return `401`. Volunteer role calls to write routes return `403`.

### Step 3 — Admin Web Shell & Real-Time Connectivity Bar
- Initialize `admin-web/`, set up Axios JWT interceptor, Socket.IO context, Login page, and top `ConnectivityBar`.
- **Check**: Admin logs in; top bar displays green API, MongoDB, and Socket.IO indicators with accurate client count.

### Step 4 — Rounds, Challenges, QR Studio & Teams UI
- Implement `/admin/rounds` (3 tabs + drag-and-drop reorder + Challenge modal), `/admin/qr-studio` (print CSS with "The Golden Ticket" header cards), `/admin/teams`, and `/admin/control`.
- **Check**: Creating, editing, reordering, and regenerating QR codes persists across hard browser reloads and server restarts. Scanning a printed/on-screen QR with a phone camera decodes the exact 32-char hex `qrToken`.

### Step 5 — Main-Screen Leaderboard & End-to-End Simulator Verification
- Implement `/leaderboard` and `/admin/simulator`.
- **Final Smoke Test (Must All Pass)**:
  1. **Two-Tab Live Sync**: Open `/admin/control` in Tab A and `/leaderboard` in Tab B. Verify Tab B renders **"The Golden Ticket"** + *"This time it's not a scam, it's a surprise."*. Trigger an announcement, change event status to `live`, unlock Round 1, and trigger a Dundie toast in Tab A — Tab B updates instantaneously without refresh.
  2. **Strict Order Enforcement**: In `/admin/simulator`, spawn a test team. Submit Round 1 Challenge 2's QR while on Challenge 1 — verify server rejects with `400`.
  3. **`qr_then_text` Flow**: Verify `puzzleText` is hidden before QR scan, unlocks immediately upon scanning Challenge 1's valid QR, and awards Schrute Bucks + advances to Challenge 2 upon submitting a case/punctuation-varied accepted answer.
  4. **Duplicate Submission Guard**: Verify submitting the same challenge twice cannot award double Schrute Bucks.
  5. **Round Gate Transition**: Complete all challenges in Round 1 while Round 2 is `locked` — verify team enters `waiting_for_round` state, and immediately unlocks Round 2 Challenge 1 once Admin flips Round 2 to `active`.
  6. **Test Cleanup**: Click "Clean Up Test Teams" and verify test records disappear from both `/admin/teams` and `/leaderboard` in real time.