'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { upload } from '@vercel/blob/client';

const j = (u, o) => fetch(u, o).then(r => r.json());
const fmt = s => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');
const AUDIO = /\.(mp3|flac|m4a|aac|ogg|opus|wav)$/i;

export default function Home() {
  const [tracks, setTracks] = useState([]);
  const [lists, setLists] = useState([]);
  const [view, setView] = useState('all');
  const [shown, setShown] = useState([]);
  const [tick, setTick] = useState(0);
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(-1);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [status, setStatus] = useState('');
  const [drag, setDrag] = useState(false);
  const audio = useRef(null);
  const cur = queue[idx];

  const load = useCallback(async () => {
    setTracks(await j('/api/tracks'));
    setLists(await j('/api/playlists'));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    (async () => setShown(view === 'all' ? tracks : await j(`/api/playlists/${view}`)))();
  }, [view, tracks, tick]);

  // Load and play whenever the current track changes; wire up lock-screen controls.
  useEffect(() => {
    const a = audio.current;
    if (!cur) return;
    a.src = cur.url; a.play().catch(() => {});
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: cur.title, artist: cur.artist || '', album: cur.album || '',
        artwork: cur.cover ? [{ src: cur.cover }] : [],
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    }
  }, [cur?.id]); // eslint-disable-line

  function play(list, i) { setQueue(list); setIdx(i); }
  function step(dir, auto) {
    if (!queue.length) return;
    let n = shuffle ? Math.floor(Math.random() * queue.length) : idx + dir;
    if (n >= queue.length) { if (!repeat && auto) return setPlaying(false); n = 0; }
    if (n < 0) n = queue.length - 1;
    if (n === idx) { audio.current.currentTime = 0; audio.current.play(); } else setIdx(n);
  }

  async function importFiles(files) {
    const { parseBlob } = await import('music-metadata');
    const list = [...files].filter(f => f.type.startsWith('audio/') || AUDIO.test(f.name));
    if (!list.length) return setStatus('No audio files found. Supported: MP3, FLAC, M4A, AAC, OGG, OPUS, WAV.');
    for (const [n, f] of list.entries()) {
      setStatus(`Importing ${n + 1} of ${list.length}: ${f.name}`);
      try {
        let common = {}, duration = null;
        try { const m = await parseBlob(f); common = m.common; duration = m.format.duration; } catch {}
        const up = { access: 'public', handleUploadUrl: '/api/upload' };
        const a = await upload(`music/${f.name}`, f, { ...up, contentType: f.type || 'audio/mpeg' });
        let cover = null;
        const pic = common.picture?.[0];
        if (pic) cover = (await upload(`covers/${f.name}.jpg`, new Blob([pic.data], { type: pic.format }), up)).url;
        await j('/api/tracks', { method: 'POST', body: JSON.stringify({
          title: common.title || f.name.replace(/\.[^.]+$/, ''),
          artist: common.artist || null, album: common.album || null, duration, url: a.url, cover,
        }) });
        await load();
      } catch (e) { setStatus(`Failed on ${f.name}: ${e.message}`); return; }
    }
    setStatus(`Imported ${list.length} track${list.length > 1 ? 's' : ''}.`);
  }

  async function newList() {
    const name = prompt('Playlist name');
    if (name) { await j('/api/playlists', { method: 'POST', body: JSON.stringify({ name }) }); load(); }
  }
  async function addTo(plId, trackId) {
    await j(`/api/playlists/${plId}`, { method: 'POST', body: JSON.stringify({ trackId }) });
    setTick(t => t + 1); load();
  }
  async function remove(t) {
    if (view === 'all') { if (!confirm(`Delete "${t.title}" from your library?`)) return; await fetch(`/api/tracks?id=${t.id}`, { method: 'DELETE' }); load(); }
    else { await fetch(`/api/playlists/${view}?trackId=${t.id}`, { method: 'DELETE' }); setTick(x => x + 1); load(); }
  }
  async function delList() {
    if (!confirm('Delete this playlist? Tracks stay in your library.')) return;
    await fetch(`/api/playlists/${view}`, { method: 'DELETE' }); setView('all'); load();
  }

  const title = view === 'all' ? 'Library' : lists.find(l => String(l.id) === String(view))?.name;
  return (
    <>
      <div className="app">
        <aside>
          <h1>Private Player</h1>
          <button className={`nav ${view === 'all' ? 'on' : ''}`} onClick={() => setView('all')}>Library <span className="dim">{tracks.length}</span></button>
          {lists.map(l => (
            <button key={l.id} className={`nav ${String(view) === String(l.id) ? 'on' : ''}`} onClick={() => setView(l.id)}>
              <span className="t">{l.name}</span><span className="dim">{l.count}</span>
            </button>
          ))}
          <button onClick={newList}>New playlist</button>
        </aside>

        <main className="list"
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); importFiles(e.dataTransfer.files); }}>
          <h2>{title} {view !== 'all' && <button onClick={delList}>Delete playlist</button>}</h2>
          <label className={`drop ${drag ? 'on' : ''}`} style={{ display: 'block', cursor: 'pointer' }}>
            {status || 'Drop audio files here, or click to choose'}
            <input type="file" accept="audio/*" multiple hidden onChange={e => importFiles(e.target.files)} />
          </label>
          {!shown.length && <p className="dim">{view === 'all' ? 'Your library is empty. Drop some music above.' : 'This playlist is empty. Add tracks from the Library.'}</p>}
          {shown.map((t, i) => (
            <div key={t.id} className={`row ${cur?.id === t.id ? 'cur' : ''}`}>
              <button style={{ padding: 0, border: 0, background: 'none' }} aria-label={`Play ${t.title}`} onClick={() => play(shown, i)}>
                {t.cover ? <img src={t.cover} alt="" /> : <div className="ph" />}
              </button>
              <div className="t">{t.title}</div>
              <div className="dim">{[t.artist, t.album].filter(Boolean).join(' – ')}</div>
              <div className="dim">{fmt(t.duration)}</div>
              <div className="acts">
                {view === 'all' && lists.length > 0 && (
                  <select value="" onChange={e => e.target.value && addTo(e.target.value, t.id)} aria-label="Add to playlist">
                    <option value="">Add to…</option>
                    {lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                )}
                <button onClick={() => remove(t)}>{view === 'all' ? 'Delete' : 'Remove'}</button>
              </div>
            </div>
          ))}
        </main>
      </div>

      <footer>
        <div className="t">{cur ? <><strong>{cur.title}</strong><div className="dim">{cur.artist}</div></> : <span className="dim">Nothing playing</span>}</div>
        <div>
          <div className="ctl">
            <button className={shuffle ? 'on' : ''} onClick={() => setShuffle(s => !s)}>Shuffle</button>
            <button onClick={() => step(-1)}>Prev</button>
            <button onClick={() => (audio.current.paused ? audio.current.play() : audio.current.pause())}>{playing ? 'Pause' : 'Play'}</button>
            <button onClick={() => step(1)}>Next</button>
            <button className={repeat ? 'on' : ''} onClick={() => setRepeat(r => !r)}>Repeat</button>
          </div>
          <div className="bar">
            <span>{fmt(pos)}</span>
            <input type="range" min="0" max={cur?.duration || 0} step="1" value={pos} aria-label="Seek"
              onChange={e => { audio.current.currentTime = e.target.value; }} />
            <span>{fmt(cur?.duration)}</span>
          </div>
        </div>
        <div />
      </footer>
      <audio ref={audio} onEnded={() => step(1, true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={e => setPos(e.target.currentTime)} />
    </>
  );
}
