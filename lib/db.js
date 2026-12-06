import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);
let ready;

// Creates tables on first request, so there is no migration step.
export function init() {
  ready ??= (async () => {
    await sql`create table if not exists tracks (
      id serial primary key, title text not null, artist text, album text,
      duration real, url text not null, cover text, created_at timestamptz default now())`;
    await sql`create table if not exists playlists (id serial primary key, name text not null)`;
    await sql`create table if not exists playlist_tracks (
      playlist_id int references playlists(id) on delete cascade,
      track_id int references tracks(id) on delete cascade,
      position int not null, primary key (playlist_id, track_id))`;
  })();
  return ready;
}
