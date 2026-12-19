# Institute Management System

A web app for running a small coaching or computer institute: students, batches, attendance, fees and study material in one place. I'm building it for Rama Computer Institute, where I work day to day, so the first people to use it will be the ones I already sit next to.

It's multi-tenant, which just means one deployment can serve many institutes without any of them seeing each other's data. Further down the line I want to add a few AI features (quizzes generated from uploaded notes, a chatbot that answers from the institute's own material). The boring parts come first, though, and security is part of the boring parts.

## Where things stand

Early days. Right now there's only a backend, and I'm building it one piece at a time: I write each file myself, test it, and only then move on.

Working so far:

- Server setup with TypeScript, environment checks at startup, MongoDB connection
- Institute and user models
- Registering an institute (which creates its admin account) and logging in
- Rate limiting and account lockout on the auth routes

Still to come, roughly in this order:

- Token refresh, logout, change password
- Admin tools to add, disable and reset users
- Batches, attendance, fees
- The React frontend
- File uploads and the AI features
- Docker, CI and deployment

There's no frontend yet, so for now you test it with curl or Postman.

## Stack

- Node.js and Express 5, in TypeScript
- MongoDB (I use Atlas) with Mongoose
- Zod for validating input and environment variables
- JWT for sessions, bcryptjs for passwords
- helmet, cors and express-rate-limit for the basic hardening

The frontend will be React with TypeScript.

## Running it locally

You need Node 20 or newer and a MongoDB database. The free Atlas tier is fine.

```bash
cd server
npm install
```

Create a `.env` file in `server/` (the table below explains each value), then:

```bash
npm run dev
```

If everything is set up right you'll see the database connect and the server start on port 5000. If an environment variable is missing or wrong, the server refuses to start and tells you which one. That's on purpose.

Other scripts:

| Command             | What it does                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev`       | Runs the server and restarts it when files change                                        |
| `npm run typecheck` | Type-checks without building. `npm run dev` doesn't do this, so run it before committing |
| `npm run build`     | Compiles to `dist/`                                                                      |
| `npm start`         | Runs the compiled build                                                                  |

## Environment variables

| Name                     | Notes                                                                      |
| ------------------------ | -------------------------------------------------------------------------- |
| `PORT`                   | Defaults to 5000                                                           |
| `NODE_ENV`               | `development`, `production` or `test`                                      |
| `MONGO_URI`              | Your MongoDB connection string, with the database name on the end          |
| `JWT_ACCESS_SECRET`      | At least 32 characters                                                     |
| `JWT_REFRESH_SECRET`     | At least 32 characters, and not the same as the one above                  |
| `ACCESS_TOKEN_TTL_SEC`   | Defaults to 900 (15 minutes)                                               |
| `REFRESH_TOKEN_TTL_DAYS` | Defaults to 7                                                              |
| `CLIENT_URL`             | The frontend's address, used for CORS. Defaults to `http://localhost:5173` |

To generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Run it twice, since the two secrets should be different. Never commit the `.env` file.

## Project layout

```
server/src/
  config/        env validation, database connection
  models/        Institute and User
  middlewares/   error handler, request validation, rate limiting
  modules/
    auth/        register, login (more coming)
  utils/         ApiError, token helpers, the public user shape
  app.ts         middleware chain and routes
  server.ts      connects to the database, then starts listening
```

Each feature gets its own folder under `modules/` with a schema, a controller and routes. I'd rather add a folder per feature than end up with one giant controllers directory.

## API so far

| Method | Path                           | Notes                                                 |
| ------ | ------------------------------ | ----------------------------------------------------- |
| GET    | `/api/health`                  | Returns `{ "status": "ok" }`                          |
| POST   | `/api/auth/register-institute` | Creates an institute and its admin, logs the admin in |
| POST   | `/api/auth/login`              | Email and password                                    |

Registering:

```bash
curl -i -X POST http://localhost:5000/api/auth/register-institute \
  -H "Content-Type: application/json" \
  -d '{
    "instituteName": "Demo Institute",
    "slug": "demo-institute",
    "name": "Your Name",
    "email": "you@example.com",
    "password": "Admin@123"
  }'
```

You get back an access token, the user, and the institute. The refresh token isn't in the body: it comes as an httpOnly cookie. Passwords need 8 characters or more, with upper and lower case, a number and a symbol.

Errors always look the same:

```json
{ "success": false, "message": "Validation failed", "details": [ ... ] }
```

## Decisions I made, and why

**Short-lived access token, longer refresh token in a cookie.** The access token lasts 15 minutes and the frontend will keep it in memory. The refresh token lives in an httpOnly cookie, so page scripts can't read it, and I only store a hash of it in the database.

**Five wrong passwords locks the account for 15 minutes.** On top of that, each IP gets 10 failed attempts per 15 minutes. These cover different attacks: the lock stops someone hammering one account from many IPs, and the IP limit stops someone trying many accounts from one.

**Wrong email and wrong password give the same error.** Login also does a throwaway bcrypt check when the email doesn't exist, so the response time doesn't give it away either.

**The institute always comes from the token, never from the request.** Every query will be filtered by it. If it came from the request body, anyone could just ask for another institute's data.

**Email is unique across the whole system.** That keeps login to just email and password, with no "which institute?" step. The catch is that one person can't belong to two institutes with the same address. I might revisit that.

**Configuration is checked before the server starts.** I'd rather it crash on startup than fail halfway through someone's first login.

## Known gaps

I'd rather list these than have someone find them later.

- Rate limit counters live in memory. They reset on restart and won't be shared if I run more than one server. Redis will fix that.
- Registering an institute writes to two collections without a transaction. If the second write fails, the first gets cleaned up, but a crash in between could leave an orphan institute behind.
- Anyone can register an institute right now. Before real use it needs email verification at the least.
- There are no proper automated tests yet, only throwaway check scripts I run by hand. That needs to change before this goes anywhere near production.
- Each user can only have one active session for now.

## License

None yet, so all rights reserved. This is a personal project for now.
