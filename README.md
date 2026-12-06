# Private Player

Single-user music library: drag-and-drop import, playlists, queue/shuffle/repeat, lock-screen controls.

## Deploy
1. Push to GitHub, import the repo in Vercel.
2. In the Vercel project: Storage → add **Blob**, and add **Neon** (Marketplace). This sets `BLOB_READ_WRITE_TOKEN` and `DATABASE_URL`.
3. Add env vars `APP_PASSWORD` and `SESSION_SECRET` (long random string).
4. Deploy. Tables are created automatically on first request.

Local: `npm install`, copy `.env.example` to `.env.local`, fill it in (`vercel env pull` helps), `npm run dev`.

## Notes
- Files upload straight from the browser to Blob; tags and cover art are read in-browser by `music-metadata`.
- The API and pages sit behind a password cookie. Blob URLs are public but unguessable (random suffix).
- Only import music you own or are licensed to use.
