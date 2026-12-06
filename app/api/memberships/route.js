import { sql, init } from '@/lib/db';

export async function GET() {
  await init();
  return Response.json(await sql`select playlist_id, track_id, position from playlist_tracks order by position`);
}
