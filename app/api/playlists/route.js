import { sql, init } from '@/lib/db';

export async function GET() {
  await init();
  return Response.json(await sql`select p.*, count(pt.track_id)::int as count
    from playlists p left join playlist_tracks pt on pt.playlist_id = p.id
    group by p.id order by p.id`);
}

export async function POST(req) {
  await init();
  const { name } = await req.json();
  const [row] = await sql`insert into playlists (name) values (${name}) returning *`;
  return Response.json(row);
}
