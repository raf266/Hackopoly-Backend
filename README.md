# Hackopoly — Backend API

## Overview

Hackopoly is a cybersecurity-themed multiplayer board game that combines territory ownership, strategic decisions and Capture the Flag (CTF) challenges. Players roll dice, solve cybersecurity challenges, earn coins, capture and defend territories, and compete for the highest final score.

This repository contains the Node.js, Express and MongoDB backend. It provides REST APIs for accounts, rooms, challenges and statistics, and uses Socket.IO to manage live multiplayer gameplay. A separate Practice Arena allows users to develop cybersecurity skills without competing in a match.

## Related Links

- **Backend repository:** [Hackopoly-Backend](https://github.com/raf266/Hackopoly-Backend)
- **Frontend repository:** [Hackopoly-Frontend](https://github.com/raf266/Hackopoly-Frontend)
- **Backend API (local):** http://localhost:3000
- **Frontend application (local):** http://localhost:5173

## Technologies Used

Node.js, Express, MongoDB, Mongoose, Socket.IO, JWT, bcrypt, crypto, express-rate-limit, dotenv, Morgan, CORS, Cloudinary, Multer, Jest and Supertest.

## Features

- JWT authentication, password hashing, role-based access and request validation.
- Multiplayer rooms, dice rolls, turns, timers and reconnection.
- Territory capture, defense upgrades, Pay or Hack, and security event cards.
- CTF selection by category and difficulty, with repetition prevention.
- Static and dynamic flags, case-insensitive verification, rate limiting and submission records.
- Practice Arena with a separate challenge pool.
- Scoring, XP-based ranks, leaderboard, match history and Sudden Death tie-breakers.
- Administrator dashboard and challenge creation.

The challenge pool contains **102 challenges (66 multiplayer and 36 practice)** across 12 cybersecurity categories.

## Project Structure

```text
Hackopoly-Backend/
├── config/       # Database and service configuration
├── constants/    # Game rules and events
├── middleware/   # Authentication, authorization and validation
├── models/       # Mongoose schemas
├── routes/       # REST API endpoints
├── seed/         # Challenge and territory seed data
├── services/
│   └── territoryService.js
├── socket/       # Multiplayer game events and timers
├── utils/        # Flags, challenge selection, scoring and ranking
├── package.json
└── server.js
```

## Getting Started

**Prerequisites:** Node.js (v24 used during development), npm, MongoDB or MongoDB Atlas, and Cloudinary credentials for evidence uploads.

1. Clone the repository and install dependencies:

```bash
git clone https://github.com/raf266/Hackopoly-Backend.git
cd Hackopoly-Backend
npm install
```

2. Create a `.env` file:

```dotenv
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/hackopoly
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace-with-a-secure-random-secret
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

Never commit real credentials.

3. Seed the development database and start the server:

```bash
node seed/seedTerritories.js
node seed/seedChallenges.js
npm start
```

API: http://localhost:3000. Use `npm run dev` if Nodemon is installed.

## Database Models

### User

| Field | Type | Purpose |
| --- | --- | --- |
| username | String | Required, unique, lowercase |
| hashedPassword | String | Password hash |
| xp | Number | Experience points |
| stats | Object | Wins, games and solves |
| isAdmin | Boolean | Administrator permissions |
| Profile/avatar fields | Profile data | Account customization |
| createdAt, updatedAt | Date | Timestamps |

Rank is calculated from XP and is not stored in the database.

### Challenge

| Field | Type | Purpose |
| --- | --- | --- |
| title, description | String | Challenge information |
| category | String | Cybersecurity category |
| difficulty | Number | Level 1–5 |
| mode | String | game or practice |
| flagHash | String | Hashed static flag; hidden from normal queries |
| dynamicFlag | Boolean | Per-player flag support |
| hints, files | String[] | Hints and evidence URLs |

### Submission

| Field | Type | Purpose |
| --- | --- | --- |
| userId | ObjectId | User reference |
| challengeId | ObjectId | Challenge reference |
| gameId | ObjectId | GameRoom reference; null for practice |
| correct | Boolean | Submission result |
| submittedAt | Date | Submission timestamp |

### Territory

| Field | Type | Purpose |
| --- | --- | --- |
| name, category | String | Territory and category |
| value, boardIndex | Number | Coin value and territory index |

### GameRoom

| Field | Type | Purpose |
| --- | --- | --- |
| host | ObjectId | Host user |
| code, name, description | String | Room information |
| status | String | waiting, active, suddenDeath or finished |
| players, territories | Array | Player and territory states |
| currentTurn, round, maxRounds, lastRoll | Number | Game progression |
| turnRolled | Boolean | Dice-roll state |
| turnEndsAt | Date | Turn deadline |
| pendingChallenge, suddenDeath | Object | Challenge and tie-breaker state |
| assignedChallengeIds | Array | Challenge repetition tracking |
| flagSeed | String | Private dynamic flag seed |
| winners | ObjectId[] | Winning users |
| decidedBy | String | Win or draw reason |
| eventLog | Array | Game events |
| emptySince, startedAt, endedAt, createdAt, updatedAt | Date | Room lifecycle timestamps |

## ERD
![Hackopoly Entity Relationship Diagram](./diagrams/Hackopoly-ERD.jpeg)
The ERD illustrates the relationships between User, GameRoom, Challenge, Submission and Territory collections, including the embedded documents within GameRoom.


A practice submission has no associated game room. Player and territory states are embedded in GameRoom; the underlying users, challenge documents and territory definitions are referenced by ObjectId.

## API Base URL

- Local development: `http://localhost:3000`
- Production: configure the deployed backend URL when available.

Protected HTTP routes require an Authorization header:

```http
Authorization: Bearer YOUR_JWT
```

## Endpoints

### User authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | /auth/sign-up | Public | Register an account |
| POST | /auth/sign-in | Public | Authenticate and receive a JWT |

Logout is handled by the frontend removing the stored token and disconnecting the socket.

### User profiles and statistics

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | /dashboard | Authenticated | Retrieve dashboard statistics |
| GET | /leaderboard | Authenticated | Retrieve player rankings |
| GET | /users/:id/matches | Authenticated | Retrieve match history |
| GET | /profile/:id | Authenticated | Retrieve a user profile |
| PUT | /profile | Authenticated | Update the signed-in user's profile |
| PUT | /profile/password | Authenticated | Change the signed-in user's password |
| GET | /api/admin/dashboard | Administrator | Retrieve administrator dashboard data |

### GameRoom

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | /gameRoom | Public | List available game rooms |
| POST | /gameRoom | Authenticated | Create a game room |
| GET | /gameRoom/:code | Public | Retrieve a room by code |
| PUT | /gameRoom/:code | Host | Update waiting-room settings |
| DELETE | /gameRoom/:code | Host | Delete a room |

### Territory

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | /territories | Public | Retrieve territory definitions |

### Challenge and Submission

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | /challenges | Authenticated | List practice challenges |
| GET | /challenges/random | Authenticated | Select a practice challenge by category and difficulty |
| GET | /challenges/:challengeId | Authenticated | Retrieve a practice challenge |
| POST | /challenges/:challengeId/submit | Authenticated, rate-limited | Verify a practice flag and create a submission |
| POST | /api/admin/challenges | Administrator | Create a new CTF challenge |

The random endpoint accepts category and difficulty query parameters and an optional comma-separated exclude list of challenge IDs. Multiplayer submissions use Socket.IO instead of the practice REST API. Correct flag hashes are not returned to clients.

## Socket.IO Events

- **Room:** `room:join`, `room:token`, `room:leave`, `game:join`, `game:leave`
- **Turns:** `game:start`, `turn:roll`, `turn:end`, `turn:changed`, `turn:timeout`
- **Challenges:** `challenge:open`, `challenge:submit`, `challenge:result`, `challenge:giveUp`
- **Territories:** `territory:payToll`, `territory:hack`
- **Game state:** `game:state`, `suddenDeath:start`, `game:over`

Multiplayer actions are authenticated and validated on the server.

## Status Codes

| Status | Meaning |
| --- | --- |
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid input or game state |
| 401 | Authentication failed or missing |
| 403 | User lacks permission or eligibility |
| 404 | Resource not found |
| 409 | Conflicting or already completed action |
| 410 | Challenge expired (including socket validation responses) |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |

Socket acknowledgements may also include an ok flag, correctness, message and status.


Use a separate test database. Manual development checks covered flag validation, rate limiting, separate challenge pools, repetition prevention, and Sudden Death. Repeat final multiplayer and admin authorization tests before release.

## Future Enhancements

- Expand interactive challenges and player analytics.
- Extend automated API and multiplayer tests.
- Add administrator challenge editing, deletion and moderation.

## Team Members

| Name | GitHub | Backend responsibilities |
| --- | --- | --- |
| Raghad Alfudhala | [raf266](https://github.com/raf266) | Challenge and Submission models and APIs, flag security, timers, evidence uploads, question banks, practice/game separation, repetition prevention and Sudden Death integration |
| Fatima | [FatimaAlsakin](https://github.com/FatimaAlsakin) | Game rooms, socket authentication, turn flow, timers, reconnects, Sudden Death lifecycle, XP and ranks, profiles, board events and Pay or Hack |
| Sarah | [SarahRedha23](https://github.com/SarahRedha23) | Territory model, API and seed data; territory logic, scoring and defense upgrades; challenge event alignment; Sudden Death game mode and integrated gameplay logic |
| Rayan | [RayanJB](https://github.com/RayanJB) | Backend integration, match history route, administrator dashboard API and administrator-only challenge creation endpoint |

