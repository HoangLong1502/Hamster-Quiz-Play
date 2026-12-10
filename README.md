# QuizPlay

Multiplayer whack-a-mole quiz. The NestJS server owns the timer, answer checks, and score. Players join a room from a public URL encoded in a QR code, enter a display name, and compete on a live leaderboard.

## Run it locally

1. Start PostgreSQL: `docker compose up -d` (host port 5434)
2. Install dependencies: `npm install` in the repo root, `backend`, and `frontend`
3. Start both apps from the repo root: `npm run dev`
4. Open http://127.0.0.1:3010/admin/login

Default admin: `admin@quizplay.local` / `admin123`

The sample quiz **Quantity and Quality Challenge** is created on first launch. Question 1 and question 4 use Double Points: a correct answer sets the score to `(current score + 5) × 2`.

## Public QR codes

Join links are built only from a public `http(s)` origin. Localhost, `.local`, and private IP addresses are rejected.

Set the origin in Admin → Settings, or with `PUBLIC_APP_URL` before the process starts. Example: `https://quiz.school.edu`. Players can then scan the code on Wi-Fi, 4G, or 5G.

For a local tunnel, point the tunnel at the web app and the API together (see the nginx service in `docker-compose.prod.yml`) and set `PUBLIC_APP_URL` to that public origin.

## Scoring

- Correct answer: +5, calculated on the server
- Incorrect answer or timeout: 0
- Double Points, correct only: `(current score + 5) × 2`
- A power-up change during a question does not rewrite answers that were already submitted

There is no API that lets a client set a score.

## Deployment

`docker-compose.prod.yml` runs Postgres, the API, the web app, and nginx on port 80. Set `PUBLIC_APP_URL` and `JWT_SECRET` in the environment first. Socket.IO and `/api` are proxied on the same origin as the site, which is the URL encoded in the QR code.
