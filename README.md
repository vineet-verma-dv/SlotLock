# SlotLock

A full-stack developer collaboration platform built with **React (Vite)**, **Node.js / Express**, **MongoDB (Mongoose)**, and **Gemini**. I started from a tutorial skeleton, then designed and built the slot booking, approvals, locking and CI guard myself.

## Features

- **Authentication & Authorization**: JWT-based signup/login (`bcryptjs` password hashing) with server-side `authMiddleware` and repository ownership enforcement.
- **Repositories & File Uploads**: Create public/private repositories, upload/preview/download/delete files (owner-only), toggle visibility, and search across repositories.
- **SlotLock Time-Slot Booking**: Reserve timed slots (`Deploy Window`, `Code Review`, `Pair Programming`, `Focus Lock`) on a repository. Non-owners request a slot and the owner approves it. Slots expire automatically.
- **Slot Enforcement**: Only the owner can commit, merge, revert, or change files. While a contributor holds a slot, those actions return 423 Locked, so the repository stays frozen until the slot ends or the owner releases it.
- **Issues Kanban Board**: Create, close, reopen, and delete repository issues in an Open/Closed board.
- **Starred Repositories & Real Activity Heatmap**: Star/unstar repositories and track real repository activity (creations, updates, file uploads, and slot locks) on the profile heatmap.
- **Live AI News Feed**: Backend `/ai-news` endpoint fetching newest-first AI headlines from Google News RSS with a 10-minute cache and Gemini (`gemini-3.5-flash-lite`) 1-sentence summaries.
- **Command Palette (`Ctrl+K`)**: Quick navigation and repository search from any page.

## Local Setup

### 1. Backend (`backend-main`)

Create `backend-main/.env`:

```env
PORT=3002
MONGODB_URI=mongodb://127.0.0.1:27017/slotlock
JWT_SECRET_KEY=your_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
```

Install and start:

```bash
cd backend-main
npm install
npm start
```

### 2. Frontend (`frontend-main`)

Optionally set `VITE_API_URL` in `frontend-main/.env` (defaults to `http://localhost:3002`).

```bash
cd frontend-main
npm install
npm run dev
```

Open `http://localhost:5173/`.

## Blocking deploys from CI

`GET /repo/:id/slot-status` reports whether a repository is locked. `canDeploy` is `true` when no slot is active, or when the caller (identified by the optional `Authorization: Bearer <token>` header) holds the active slot.

Run the guard before a deploy step. It exits with code `1` when someone else holds the slot:

```bash
cd backend-main
SLOTLOCK_API=http://localhost:3002 SLOTLOCK_REPO_ID=<repository id> SLOTLOCK_TOKEN=<jwt> npm run slot-guard
```

GitHub Actions example:

```yaml
- name: Check SlotLock before deploying
  run: node backend-main/scripts/slot-guard.js
  env:
    SLOTLOCK_API: ${{ secrets.SLOTLOCK_API }}
    SLOTLOCK_REPO_ID: ${{ secrets.SLOTLOCK_REPO_ID }}
    SLOTLOCK_TOKEN: ${{ secrets.SLOTLOCK_TOKEN }}
```
