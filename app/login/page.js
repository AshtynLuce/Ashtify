'use client';
import { useState } from 'react';

export default function Login() {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault();
    const r = await fetch('/api/login', { method: 'POST', body: JSON.stringify({ password: pw }) });
    if (r.ok) location.href = '/'; else setErr('Wrong password');
  }
  return (
    <main className="login">
      <h1>Private Player</h1>
      <form onSubmit={submit}>
        <input type="password" autoFocus placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} />
        <button>Sign in</button>
      </form>
      {err && <p className="err">{err}</p>}
    </main>
  );
}
