import { neon } from '@neondatabase/serverless';

let client;
// Created on first use so the build doesn't need the variable; accepts either name.
export function sql(strings, ...values) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('Set DATABASE_URL (or connect a Neon database) in Vercel env vars');
  client ??= neon(url);
  return client(strings, ...values);
}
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
