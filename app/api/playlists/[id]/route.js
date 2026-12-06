import { sql, init } from '@/lib/db';

export async function GET(_req, { params }) {
  await init();
  const { id } = await params;
  return Response.json(await sql`select t.* from tracks t
    join playlist_tracks pt on pt.track_id = t.id
    where pt.playlist_id = ${id} order by pt.position`);
}

export async function POST(req, { params }) {
  await init();
  const { id } = await params;
  const { trackId } = await req.json();
  await sql`insert into playlist_tracks (playlist_id, track_id, position)
    values (${id}, ${trackId}, coalesce((select max(position) + 1 from playlist_tracks where playlist_id = ${id}), 0))
    on conflict do nothing`;
  return Response.json({ ok: true });
}

// ?trackId=… removes one track from the playlist; otherwise deletes the playlist.
export async function DELETE(req, { params }) {
  await init();
  const { id } = await params;
  const trackId = new URL(req.url).searchParams.get('trackId');
  if (trackId) await sql`delete from playlist_tracks where playlist_id = ${id} and track_id = ${trackId}`;
  else await sql`delete from playlists where id = ${id}`;
  return Response.json({ ok: true });
}
