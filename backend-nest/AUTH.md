# Caela authentication

Courses use `GET /courses` and `POST /courses` with the same bearer token. Creation accepts `{ name, code }` and returns `{ id, name, code, createdAt }`. Lists contain only the signed-in user's courses, newest first. Names require 1–120 characters; codes require 1–30 characters and are uppercased with whitespace normalized. Duplicate codes within an account return 409. Apply new migrations with `bunx prisma migrate deploy`.

NestJS, Prisma and PostgreSQL. Passwords use salted scrypt hashes. NestJS `JwtService` signs HS256 access tokens with a 30-day expiration, subject, unique token ID, issuer, and audience. Only SHA-256 token hashes are stored in the session table. Verification checks the signature, claims, expiration, and active database session, so logout immediately revokes the token. The global `JwtAuthGuard` protects HTTP routes by default; `@Public()` explicitly allows registration, login, and the root health endpoint. Controllers receive the authenticated identity through `@CurrentUserId()` or `@CurrentSession()`. Lecture WebSockets verify their initial token through the same authentication service. Rate limits are per IP in this server process.

## Run

```sh
bun install
cp .env.example .env
docker compose up -d
bunx prisma generate
bunx prisma migrate deploy
bun run start:dev
```

Set `JWT_SECRET` to a persistent random secret of at least 32 bytes (generate one with `openssl rand -hex 32`). The backend refuses to start without it. Keep the same secret across backend instances and restarts. Existing random session tokens are no longer accepted; sign in again after deploying this change. Set `DATABASE_URL` for another PostgreSQL instance. HTTP requests and lecture WebSocket connections accept all origins. Use HTTPS for a remotely hosted API. Compose credentials are for local development.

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

The app's API boundary is `mobile-app/src/lib/auth.ts`. Switch URLs for a backend implementing this contract, or adapt this file if the team's contract differs. Native tokens use Expo SecureStore. Web tokens stay in memory and require sign-in after reload.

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

## Course chat

Set `GEMINI_API_KEY` on the backend. Chat uses `gemini-3.5-flash-lite`; the key stays on the server. Apply migrations before starting the backend.

- `GET /courses/:courseId/chat?before=<conversationId>` returns `{ conversations, hasMore }`, up to 30 conversations ordered by recent activity. Empty conversations do not appear in history.
- `POST /courses/:courseId/chat` creates a conversation with its own messages and memory. Its title comes from its first saved question.
- `GET /courses/:courseId/chat/:chatId/messages?before=<messageId>` returns `{ messages, hasMore }` in chronological order, up to 30 messages. Omit `before` for the latest messages.
- `POST /courses/:courseId/chat/:chatId/messages` accepts `{ text, pages?: number[] }`. Attach up to four distinct, one-based pages from the course document. Text is limited to 12,000 characters.
- The POST response is newline-delimited JSON: `delta` carries `text`, `pages` reports model page reads, `done` carries the two saved `messages`, and `error` carries `message`. Validation and configuration failures return normal HTTP errors before streaming begins.

All endpoints authenticate the course owner and check that the conversation belongs to the course. The model can call `read_course_pages` to inspect PDF excerpts, with at most four requested pages across all calls in one round and six tool rounds per response. Original page numbers accompany each excerpt. Each conversation's history is compacted into its own persistent memory after 40 messages, retaining recent turns separately. Only completed turns are saved atomically. A database lease prevents overlapping responses for the same conversation; disconnection or the response timeout cancels generation and releases the lease.

The mobile list virtualizes rendered rows and retains at most 120 saved messages in memory. Earlier messages remain available through pagination; Latest messages restores the recent end. Streaming updates are batched and use the Markdown renderer's native streaming animation.

Run `bun run build` then `node scripts/check-chat.mjs` for the integration check. It uses the configured database and Gemini API, creates temporary users and a six-page PDF, and deletes its fixtures afterward. It checks authorization, page bounds, streaming, page tool execution, persistence, pagination, conversation memory, concurrent sends, and cancellation.
