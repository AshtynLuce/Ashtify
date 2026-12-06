export async function POST(req) {
  const { password } = await req.json();
  if (password !== process.env.APP_PASSWORD) return new Response('Wrong password', { status: 401 });
  const res = Response.json({ ok: true });
  res.headers.append('Set-Cookie',
    `session=${process.env.SESSION_SECRET}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`);
  return res;
}
