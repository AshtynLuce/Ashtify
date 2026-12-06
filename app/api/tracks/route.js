import { sql, init } from '@/lib/db';

export async function GET() {
  await init();
  return Response.json(await sql`select * from tracks order by created_at desc`);
}

export async function POST(req) {
  await init();
  const t = await req.json();
  const [row] = await sql`insert into tracks (title, artist, album, duration, url, cover)
    values (${t.title}, ${t.artist}, ${t.album}, ${t.duration}, ${t.url}, ${t.cover}) returning *`;
  return Response.json(row);
}

export async function DELETE(req) {
  await init();
  const id = new URL(req.url).searchParams.get('id');
  await sql`delete from tracks where id = ${id}`;
  return Response.json({ ok: true });
}
