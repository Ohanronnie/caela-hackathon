# Caela authentication

Courses use `GET /courses` and `POST /courses` with the same bearer token. Creation accepts `{ name, code }` and returns `{ id, name, code, createdAt }`. Lists contain only the signed-in user's courses, newest first. Names require 1–120 characters; codes require 1–30 characters and are uppercased with whitespace normalized. Duplicate codes within an account return 409. Apply new migrations with `bunx prisma migrate deploy`.

NestJS, Prisma and PostgreSQL. Passwords use salted scrypt hashes. Random bearer tokens expire after 30 days; only SHA-256 token hashes are stored. Logout revokes the current session. Rate limits are per IP in this server process.

## Run

```sh
bun install
cp .env.example .env
docker compose up -d
bunx prisma generate
bunx prisma migrate deploy
bun run start:dev
```

Set `DATABASE_URL` for another PostgreSQL instance and `CORS_ORIGINS` for comma-separated web app origins. Use HTTPS for a remotely hosted API. Compose credentials are for local development.

## API contract

| Method | Path             | Input                 | Response                                |
| ------ | ---------------- | --------------------- | --------------------------------------- |
| POST   | `/auth/register` | `{ email, password }` | 201: `{ user, accessToken, expiresAt }` |
| POST   | `/auth/login`    | `{ email, password }` | 200: `{ user, accessToken, expiresAt }` |
| GET    | `/auth/me`       | Bearer token          | 200: `{ id, email, createdAt }`         |
| POST   | `/auth/logout`   | Bearer token          | 204                                     |

Send tokens as `Authorization: Bearer <accessToken>`. Emails are trimmed and lowercased. New passwords require 8–128 characters. Errors use Nest's `{ statusCode, message, error }` shape; validation messages can be arrays. Status codes: 400 validation, 401 credentials/session, 409 duplicate account, 429 throttling.

## Mobile connection

Copy `mobile-app/.env.example` to `mobile-app/.env`. Set `EXPO_PUBLIC_API_URL` to your computer's LAN IP for a physical phone, `http://10.0.2.2:3000` for Android emulator, or `http://localhost:3000` for iOS Simulator/web. Restart Expo after changing it.

The app's API boundary is `mobile-app/src/lib/auth.ts`. Switch URLs for a backend implementing this contract, or adapt this file if the team's contract differs. Native tokens use Expo SecureStore. Web tokens stay in memory and require sign-in after reload. Guest exploration remains available.

## Verification

Run:

```sh
bun check
bun lint
bun run build
```

## Course PDFs

Install Poppler on the backend host (`brew install poppler` on macOS or `apt-get install poppler-utils` on Debian/Ubuntu). The API uses `pdftoppm` to render page previews.

Preview and select pages locally before uploading. `POST /courses` accepts multipart fields `name`, `code`, `schemePages` (a JSON array of 1-based page numbers, up to 20), and `file` (an unencrypted PDF up to 20 MB and 500 pages). The backend extracts the selected pages and stores the course, original PDF, and separate scheme PDF atomically. A failed save can be retried with the locally selected file. Courses without documents accept JSON `{ name, code }`.

Authenticated endpoints:

- `GET /documents/:id/pages/:page` returns a PNG thumbnail; `?large=true` returns a larger preview.
- `GET /documents/:id/pdf` returns the full uploaded PDF.
- `GET /documents/:id/scheme` returns the separate scheme-of-work PDF.

PDF bytes and extracted scheme bytes are stored separately in PostgreSQL, alongside document metadata and selected page numbers. All document endpoints enforce ownership. Restart Expo after installing the document-picker dependency; custom development builds need to be rebuilt if that native module is absent.
