# The Golden Ticket

> *"This time it's not a scam, it's a surprise."*

A real-time, multi-round treasure hunt platform themed around ***The Office*** (US), built on **MERN + Socket.IO**. Organizers manage 3 sequential rounds, author clues and QR challenges, print QR sheets, control live game gates, and broadcast standings in real time to a projector leaderboard.

---

## Project Status & Roadmap

### Phase 1 — Built & Verified
- **`server/`**: Express + Mongoose + JWT Auth + Socket.IO backend with idempotent seeding, strict sequential progression, zero-leak challenge sanitization, per-team answer rate limiting, and atomic anti-duplicate scoring.
- **`admin-web/`**:
  - **Organizer Portal** (`/admin/*`): Live connectivity telemetry (`ConnectivityBar`), 3-round drag-and-drop challenge builder (`RoundsPage`), printable QR sheets (`QRStudioPage`), team CRUD/CSV import/overrides (`TeamsPage`), master gates & Dundie broadcasts (`ControlRoomPage`), and an end-to-end **Player Simulator** (`SimulatorPage`).
  - **Main-Screen Projector Leaderboard** (`/leaderboard`): Public, high-contrast dark navy & gold live standings screen with smooth FLIP rank-reorder animations, announcement banners, and 6-second Dundie Award milestone overlays.

### Phase 2 — Next for the Team
- **`mobile-app/` (React Native / Expo)**: Build the player client on top of the already-implemented `POST /api/auth/team/login` and `/api/game/*` endpoints + Socket.IO `players` room.
- **Round-Specific Mechanics**: Extend round rules cleanly using each `Round` document's extensible `rulesConfig` JSON field (editable in `/admin/rounds` and returned in `GET /api/game/state`).
- See [plan.md](./plan.md) for the complete technical specification.

---

## Tech Stack

- **Backend (`server/`)**: Node.js (ES Modules), Express, MongoDB + Mongoose, Socket.IO (`websocket` + `polling`), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`
- **Admin & Leaderboard (`admin-web/`)**: React 18, Vite, Tailwind CSS, React Router, Axios, `socket.io-client`, `qrcode.react`, `@dnd-kit/core` + `@dnd-kit/sortable`, `lucide-react`

---

## Prerequisites

- **Node.js** (LTS recommended; tested with `v24.14.0`)
- **npm** (`v10+` / `v11+`)
- **MongoDB** running locally (`mongodb://localhost:27017`) or a MongoDB Atlas connection string

---

## Repository Structure

```text
Treasurehunt/
├── .gitignore
├── README.md
├── plan.md                        # Full technical specification
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── config/
│       │   ├── db.js              # Mongoose connection & health helper
│       │   └── env.js             # Explicit .env loader
│       ├── middleware/
│       │   ├── auth.js            # JWT verification + super_admin / volunteer / team guards
│       │   ├── errorHandler.js    # Centralized JSON { error, code } handler
│       │   └── rateLimiter.js     # Auth IP limiter & per-team answer cooldown
│       ├── models/                # AdminUser, GameState, Round, Challenge, Team, Submission
│       ├── routes/                # health, auth, admin, game, leaderboard
│       ├── services/              # progression.service.js, leaderboard.service.js, normalize.util.js
│       ├── sockets/
│       │   └── index.js           # Socket.IO server, rooms (admin, leaderboard, players)
│       ├── seed.js                # Idempotent startup bootstrapper
│       └── server.js              # Express + HTTP + Socket.IO entry point
└── admin-web/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── components/            # ConnectivityBar, Layout, SortableChallengeRow, ChallengeModal, QRCard, DundieToast
        ├── context/               # AuthContext, SocketContext
        ├── lib/                   # api.js, socket.js
        └── pages/                 # LoginPage, RoundsPage, QRStudioPage, TeamsPage, ControlRoomPage, SimulatorPage, LeaderboardPage
```

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
cd server
npm install

cd ../admin-web
npm install
```

### 2. Configure Environment Variables

**Backend (`server/.env`)**:
```bash
cp server/.env.example server/.env
```
*(In PowerShell: `Copy-Item server/.env.example server/.env`)*

Update `server/.env`:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/golden_ticket_hunt
JWT_SECRET=replace_with_long_random_secret
JWT_EXPIRES_IN=12h
ALLOWED_ORIGINS=http://localhost:5173
DEFAULT_ADMIN_EMAIL=admin@dundermifflin.local
DEFAULT_ADMIN_PASSWORD=change_me_now
```

**Frontend (`admin-web/.env`)**:
```bash
cp admin-web/.env.example admin-web/.env
```
*(In PowerShell: `Copy-Item admin-web/.env.example admin-web/.env`)*

```env
VITE_API_URL=http://localhost:5000
```

### 3. Start MongoDB & Run Both Apps

Start the backend (from `server/`):
```bash
npm run dev
```
On startup, `seed.js` idempotently creates:
- Singleton `GameState` (`eventName: "The Golden Ticket"`, `eventStatus: "waiting"`)
- Default `super_admin` (`DEFAULT_ADMIN_EMAIL` / `DEFAULT_ADMIN_PASSWORD`) when `admin_users` is empty
- 3 fixed rounds (`Round 1 — Orientation Day`, `Round 2 — Dwight's Security Drill`, `Round 3 — The Dundies Finale`, all `locked`)

Start the frontend (from `admin-web/` in a second terminal):
```bash
npm run dev
```

Open:
- **Admin Portal**: `http://localhost:5173/login`
- **Projector Leaderboard**: `http://localhost:5173/leaderboard`
- **API Health Check**: `http://localhost:5000/api/health`

---

## Admin Web Routes & Roles

| Route | Purpose | Access |
|---|---|---|
| `/login` | Dunder Mifflin Regional Management sign-in | Public |
| `/leaderboard` | Full-screen projector standings & Dundie overlays | Public |
| `/admin/rounds` | 3-round tabs, `@dnd-kit` challenge ordering, clue/answer modal, `rulesConfig` JSON | `super_admin` (RW), `volunteer` (RO) |
| `/admin/qr-studio` | Printable Golden Ticket QR cards (`@media print` layout) | `super_admin` / `volunteer` |
| `/admin/teams` | Team CRUD, CSV bulk import, stuck alerts (`>10m`), score/round overrides, test cleanup | `super_admin` (RW), `volunteer` (RO) |
| `/admin/control` | Global `waiting`/`live`/`paused`/`ended` gates, round gates, Top-N cutoff, announcements, Dundies | `super_admin` (RW), `volunteer` (RO) |
| `/admin/simulator` | Phase 1 player progression simulator, zero-leak payload inspector, HTTP & Socket.IO log | Authenticated Admin |

---

## API & Socket.IO Reference (For Mobile App & Integrations)

### REST Endpoints
- **Health**: `GET /api/health`
- **Auth**:
  - `POST /api/auth/admin/login` — `{ email, password }`
  - `POST /api/auth/team/login` — `{ teamCode, password }`
  - `GET /api/auth/me` — Bearer JWT profile
- **Public Leaderboard**: `GET /api/leaderboard` (append `?includeTest=true` to include `isTestTeam: true`)
- **Player Game Engine** *(Requires Team Bearer JWT)*:
  - `GET /api/game/state` — Sanitized state (`activeChallenge` omits `qrToken`, `acceptedAnswers`, `locationNote`, locked `hintText`, and pre-QR `puzzleText`)
  - `POST /api/game/verify-qr` — `{ qrToken }` (completes `qr_only`, or unlocks `puzzleText` for `qr_then_text`)
  - `POST /api/game/submit-answer` — `{ answer }` (normalized case/punctuation-insensitive check; 3s per-team cooldown)
  - `POST /api/game/hint` — Unlocks hint and deducts `hintCost` Schrute Bucks once (floored at `0`)
- **Admin Management** *(Requires Admin JWT; write routes require `super_admin`)*:
  - `GET/PATCH /api/admin/game-state`, `POST /api/admin/announcements`, `POST /api/admin/milestones/trigger`
  - `GET /api/admin/rounds`, `PATCH /api/admin/rounds/:id`, `POST /api/admin/rounds/:id/apply-qualification`
  - `POST /api/admin/rounds/:roundId/challenges`, `PATCH /api/admin/challenges/:id`, `DELETE /api/admin/challenges/:id`, `PATCH /api/admin/rounds/:roundId/reorder`, `POST /api/admin/challenges/:id/regenerate-qr`
  - `GET/POST /api/admin/teams`, `POST /api/admin/teams/bulk`, `PATCH/DELETE /api/admin/teams/:id`, `DELETE /api/admin/teams/test-cleanup`

### Socket.IO Rooms & Events
Connect with `transports: ['websocket', 'polling']`, then emit `room:join` with `{ room: 'admin' | 'leaderboard' | 'players' }`.

| Event | Target Rooms | Purpose |
|---|---|---|
| `system:connected` | Connecting socket | Initial handshake `{ socketId, serverTime, connectedSockets }` |
| `system:clientsCount` | `admin` | Live connected client count update |
| `leaderboard:update` | All | Updated rankings (`rankings` & `allRankings`) |
| `round:statusChanged` | All | Round gate transition (`locked` / `active` / `completed`) |
| `rounds:updated` | `admin` | Challenge CRUD, reorder, or QR token rotation |
| `game:statusChanged` | All | Global event state change (`waiting` / `live` / `paused` / `ended`) |
| `game:announcement` | All | Live announcement banner broadcast or clear |
| `event:milestone` | `leaderboard`, `admin` | Automatic first-clear round milestone or manual Dundie Award toast |

---

## Pre-Event Checklist

1. Replace `JWT_SECRET` and `DEFAULT_ADMIN_PASSWORD` in `server/.env` with strong production secrets before deploying or running live.
2. Set `ALLOWED_ORIGINS` in `server/.env` (comma-separated) and `VITE_API_URL` in `admin-web/.env` to match your deployed/LAN URLs.
3. Verify the full loop in `/admin/simulator` + `/leaderboard` (two tabs), then click **Clean Up Test Teams** in `/admin/teams` so zero test records remain before players log in.
4. Print QR sheets from `/admin/qr-studio` and double-check `locationNote` placements before flipping the event **Live**.
