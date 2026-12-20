# HU Clubs API

The backend for **HU Clubs**, an Android app for Haigazian University clubs. Students browse clubs, request to join them and register for events. Club officers manage their own club's events and members.

This API stores users, clubs, events, memberships and registrations in a PostgreSQL database (hosted on Supabase). It handles registration and login, and checks on the server who is allowed to change what.

- Mobile app repo: https://github.com/andrewkeom/HUClubs
- This repo: https://github.com/andrewkeom/HUClubs-api

## Tech stack

| Part | Library |
|------|---------|
| Server | Node.js 24, Express 5 (ES modules) |
| Validation | Zod 4 |
| Database | PostgreSQL on Supabase, Prisma 7 (`@prisma/adapter-pg`) |
| Passwords | bcrypt (cost 10) |
| Login tokens | jsonwebtoken (JWT, valid for 7 days) |
| Environment variables | dotenv |

## Setup

You need Node.js 24 or newer and a Supabase project (or any PostgreSQL database).

### 1. Install dependencies

```bash
npm install
```

### 2. Environment variables

Copy `.env.example` to `.env` and fill in the values:

| Variable | What it is |
|----------|------------|
| `DATABASE_URL` | Supabase **Transaction pooler** connection string (port 6543), ending in `?pgbouncer=true`. The running server uses it. |
| `DIRECT_URL` | Supabase **Session pooler** connection string (port 5432). Prisma migrations use it. |
| `JWT_SECRET` | A long random string used to sign login tokens. |
| `PORT` | The port the server listens on (default `3000`). |

The connection strings are in Supabase under **Connect** (top of the project page). `.env` is git-ignored and must never be committed.

### 3. Prepare the database and generate the Prisma Client

```bash
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

- `migrate deploy` creates the tables by running the migrations in `prisma/migrations`.
- `generate` writes the Prisma Client into `generated/prisma/` (git-ignored, so it must be generated on every new machine).
- `db seed` runs `prisma/seed.js`, which adds the 5 clubs, the officer and student accounts, and sample events, memberships and registrations. **It deletes all existing data first**, so run it again whenever you want to reset the database to the demo state.

In Prisma 7, `migrate` no longer runs `generate` or the seed automatically, so all three commands are needed.

### 4. Start the server

```bash
npm run dev
```

The server runs on `http://localhost:3000`. Opening that address in a browser shows `{ "message": "HU Clubs API is running!" }`. Every request is logged in the terminal with its method, path and status code.

`npm start` runs the server without restarting on file changes.

### Connecting a phone

A phone can't use `localhost`, because that means the phone itself. Instead:

1. Connect the phone and the computer to the **same Wi-Fi**.
2. Find the computer's IP address: run `ipconfig` and look for **IPv4 Address** under **Wireless LAN adapter Wi-Fi** (for example `192.168.1.7`).
3. Check that the phone can reach the API: open `http://<that IP>:3000` in the phone's browser. If it doesn't load, allow Node.js through the Windows Firewall (Windows Security → Firewall & network protection → Allow an app through firewall → Node.js, for the network type you're on).
4. Put that address in the app's `.env` (see the app's README).

The Android emulator reaches the computer at `http://10.0.2.2:3000` instead.

## Test accounts

The seed script creates these accounts. All officers and clubs come from the seed; new accounts created through `POST /auth/register` are always students.

| Role | Club / position | Email | Password |
|------|-----------------|-------|----------|
| Officer | CS3, President | `cs3.president@students.haigazian.edu.lb` | `karim@123` |
| Officer | CS3, Vice President | `cs3.vp@students.haigazian.edu.lb` | `maya@123` |
| Officer | Heritage, President | `heritage.president@students.haigazian.edu.lb` | `aram@123` |
| Officer | MUN, President | `mun.president@students.haigazian.edu.lb` | `rami@123` |
| Officer | Bakehouse, President | `bakehouse.president@students.haigazian.edu.lb` | `lea@123` |
| Officer | Music Club, President | `music.president@students.haigazian.edu.lb` | `sevan@123` |
| Student | | `lara.hajjar@students.haigazian.edu.lb` | `lara@123` |
| Student | | `shant.avedissian@students.haigazian.edu.lb` | `shant@123` |

The full list is in `prisma/seed-data.js`. These are fictional demo accounts. Their passwords are only stored as bcrypt hashes in the database.

## API endpoints

There is no `/api` prefix. "Auth" means the request must send `Authorization: Bearer <token>`, using the token returned by register or login.

| Method | Path | Auth | Who can do it | Success |
|--------|------|------|---------------|---------|
| GET | `/` | no | anyone (health check) | 200 |
| POST | `/auth/register` | no | anyone; always creates a student | 201 `{ token, user }` |
| POST | `/auth/login` | no | anyone | 200 `{ token, user }` |
| GET | `/auth/me` | yes | the logged-in user | 200 user |
| GET | `/clubs` | yes | everyone; optional `?search=` and `?category=` | 200 list |
| GET | `/clubs/:id` | yes | everyone; officers of that club also get `pendingRequests` and `members` | 200 club |
| POST | `/clubs/:id/memberships` | yes | students (request to join) | 201, or 200 when re-requesting after a rejection |
| GET | `/events` | yes | everyone; optional `?search=` and `?clubId=` | 200 list |
| GET | `/events/:id` | yes | everyone; officers of that club also get the registered students | 200 event |
| POST | `/events` | yes | officers; the event is created for their own club | 201 event |
| PATCH | `/events/:id` | yes | officers of that event's club | 200 event |
| DELETE | `/events/:id` | yes | officers of that event's club | 204 |
| POST | `/events/:id/registration` | yes | students; upcoming events only | 201 |
| DELETE | `/events/:id/registration` | yes | the registered student | 204 |
| GET | `/memberships/me` | yes | the logged-in user's memberships | 200 list |
| PATCH | `/memberships/:id` | yes | officers of that club; body `{ "status": "approved" \| "rejected" }` | 200 |
| DELETE | `/memberships/:id` | yes | the member (cancel a request or leave) or an officer of that club (remove a member) | 204 |

### Request bodies

| Endpoint | Body |
|----------|------|
| `POST /auth/register` | `name` (2–100 characters), `email`, `password` (8–72 characters) |
| `POST /auth/login` | `email`, `password` |
| `POST /events` | `title` (3–100), `description` (10–1000), `location` (1–100), `date` (ISO date-time in the future, e.g. `2027-01-15T18:00:00.000Z`) |
| `PATCH /events/:id` | any of the `POST /events` fields, at least one |
| `PATCH /memberships/:id` | `status`: `"approved"` or `"rejected"` |

Bodies are checked with Zod on the server. Unknown fields are rejected, and strings are trimmed.

### Responses and errors

A success returns the object or list itself. A delete returns `204` with an empty body. Every error returns JSON in the same shape:

```json
{ "error": "Short sentence explaining the problem." }
```

| Status | When |
|--------|------|
| 400 | Invalid body (the first Zod message), invalid JSON, invalid id, or registering for a past event |
| 401 | No token, an invalid or expired token, a deleted account, or a wrong email or password |
| 403 | The user isn't allowed to do this (e.g. an officer of another club, or a student trying to create an event) |
| 404 | The record or route doesn't exist |
| 409 | A duplicate: an email already registered, a second join request, or a second registration for the same event |
| 500 | An unexpected error (the details are only logged on the server) |

### Permissions

The server never trusts a `clubId` or `userId` sent by the app. It takes the user from the verified token and the club from the database record. For example, `PATCH /events/:id`:

1. `requireAuth` verifies the token (401 if missing or invalid) and loads the user.
2. Zod validates the body (400).
3. The event is loaded from the database (404 if it doesn't exist).
4. The user must be an officer whose `clubId` equals the event's `clubId` (403 otherwise).
5. Only then is the event updated.

So an officer of one club can't edit or delete another club's events by changing the id in the URL.

`passwordHash` is never included in a response (Prisma `omit`), and the JWT secret and database URLs only live in `.env`.

## Database

The schema is in `prisma/schema.prisma`.

| Model | Main fields | Constraints and relations |
|-------|-------------|---------------------------|
| User | name, email, passwordHash, role (`student` / `officer`), position, clubId | `email` is unique; an officer belongs to one club |
| Club | name, category, description, meetingPlace | `name` is unique; has many officers, events and memberships |
| Event | title, description, location, date, clubId, createdById | belongs to a club (deleted with the club) and to the officer who created it |
| Membership | userId, clubId, status (`pending` / `approved` / `rejected`), requestedAt | one per user and club (`@@unique([userId, clubId])`) |
| Registration | userId, eventId, registeredAt | one per user and event (`@@unique([userId, eventId])`); deleted with the event |

Main relationships:

- **Club 1 — many Event:** each event has a `clubId`; a club has many events.
- **User many — many Event through Registration:** a student registers for many events, and an event has many registered students.
- **User many — many Club through Membership**, with a status for the join request.

![Database relationship diagram](./docs/database-diagram.png)

## Project structure

```
server.js            Express app: JSON parsing, request log, routers, 404 and error handlers
routes/
  auth.js            register, login, me
  clubs.js           list, details, join requests
  events.js          event CRUD and event registration
  memberships.js     my memberships, approve/reject, cancel/leave/remove
middleware/
  auth.js            requireAuth: checks the Bearer token and loads the user
  validation.js      validate(schema): checks the body with Zod
lib/
  prisma.js          the shared Prisma Client
  helpers.js         readId (id from the URL) and isOfficerOf
prisma/
  schema.prisma      the database models
  migrations/        the SQL migrations
  seed.js            fills the database with demo data
  seed-data.js       the demo clubs, users, events, memberships and registrations
prisma.config.js     Prisma 7 config (schema, migrations, seed command, DIRECT_URL)
```

## Known limitations

- Officers and clubs can only be created by the seed script, not through the API.
- There is no "forgot password" and no way to change an account's details.
- Tokens can't be revoked before they expire (7 days). Logging out only removes the token from the phone.
- The API isn't deployed; it runs on the local computer, so the phone must be on the same Wi-Fi.

## AI use statement

**AI use (backend):** only as a learning and review tool. It explained concepts (Express routes, middleware, Prisma models and migrations, password hashing and tokens, request validation) and error messages, and reviewed my code by describing problems in words. The seeder was made with AI help: `prisma/seed.js` was written by AI, and the demo data in `prisma/seed-data.js` is the AI-generated mock data from Project 1. Apart from these two files, I wrote all backend code myself, including the Prisma schema, the middleware in `middleware/`, the helpers in `lib/`, and the routes in `routes/`. I tested every route and made every commit myself.

## Final commit

Submitted commit: **TODO: commit hash**
