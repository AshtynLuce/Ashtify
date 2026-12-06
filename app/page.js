'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { upload } from '@vercel/blob/client';

const j = (u, o) => fetch(u, o).then(r => r.json());
const fmt = s => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const AUDIO = /\.(mp3|flac|m4a|aac|ogg|opus|wav)$/i;
const hue = s => ([...s].reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;

function Cover({ t }) {
  return t.cover
    ? <img src={t.cover} alt="" loading="lazy" />
    : <div className="ph" style={{ background: `hsl(${hue(t.title)} 35% 28%)` }}>{t.title[0]}</div>;
}

export default function Home() {
  const [tracks, setTracks] = useState([]);
  const [lists, setLists] = useState([]);
  const [member, setMember] = useState([]); // [{playlist_id, track_id, position}]
  const [view, setView] = useState('all');
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(-1);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [status, setStatus] = useState('');
  const [drag, setDrag] = useState(false);
  const [pick, setPick] = useState(null); // track being added to playlists
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false); // "Add songs" search panel for a playlist
  const [aq, setAq] = useState('');
  const [vol, setVol] = useState(1);
  const [muted, setMuted] = useState(false);
  const audio = useRef(null);
  const cur = queue[idx];

  const load = useCallback(async () => {
    const [t, l, m] = await Promise.all([j('/api/tracks'), j('/api/playlists'), j('/api/memberships')]);
    setTracks(t); setLists(l); setMember(m);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && (setPick(null), setAdding(false));
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  }, []);

  const match = (t, s) => {
    s = s.trim().toLowerCase();
    return !s || [t.title, t.artist, t.album].some(v => v && v.toLowerCase().includes(s));
  };
  const base = view === 'all'
    ? tracks
    : member.filter(m => String(m.playlist_id) === String(view)).map(m => tracks.find(t => t.id === m.track_id)).filter(Boolean);
  const shown = base.filter(t => match(t, q));
  const inList = (pl, tid) => member.some(m => m.playlist_id === pl && m.track_id === tid);

  useEffect(() => { try { const v = localStorage.getItem('vol'); if (v !== null) setVol(+v); } catch {} }, []);
  useEffect(() => {
    audio.current.volume = muted ? 0 : vol;
    try { localStorage.setItem('vol', vol); } catch {}
  }, [vol, muted]);

  useEffect(() => {
    if (!cur || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cur.title, artist: cur.artist || '', album: cur.album || '',
      artwork: cur.cover ? [{ src: cur.cover }] : [],
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
  }, [cur?.id]); // eslint-disable-line

  // Start playback directly inside the click so browsers always allow it.
  function start(list, i) {
    const a = audio.current;
    setQueue(list); setIdx(i);
    a.src = list[i].url;
    a.play().catch(e => setStatus(`Can't play this file: ${e.message}`));
  }
  function play(list, i) {
    if (cur && cur.id === list[i].id) { const a = audio.current; return a.paused ? a.play() : a.pause(); }
    start(list, i);
  }
  function step(dir, auto) {
    if (!queue.length) return;
    let n = shuffle ? Math.floor(Math.random() * queue.length) : idx + dir;
    if (n >= queue.length) { if (!repeat && auto) return; n = 0; }
    if (n < 0) n = queue.length - 1;
    start(queue, n);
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

  async function toggle(pl, t) {
    if (inList(pl, t.id)) {
      setMember(m => m.filter(x => !(x.playlist_id === pl && x.track_id === t.id)));
      await fetch(`/api/playlists/${pl}?trackId=${t.id}`, { method: 'DELETE' });
    } else {
      setMember(m => [...m, { playlist_id: pl, track_id: t.id, position: 1e9 }]);
      await j(`/api/playlists/${pl}`, { method: 'POST', body: JSON.stringify({ trackId: t.id }) });
    }
    load();
  }
  async function newList(forTrack) {
    const name = prompt('Playlist name');
    if (!name) return;
    const pl = await j('/api/playlists', { method: 'POST', body: JSON.stringify({ name }) });
    if (forTrack) await j(`/api/playlists/${pl.id}`, { method: 'POST', body: JSON.stringify({ trackId: forTrack.id }) });
    load();
  }
  async function delList() {
    if (!confirm('Delete this playlist? Tracks stay in your library.')) return;
    await fetch(`/api/playlists/${view}`, { method: 'DELETE' }); setView('all'); load();
  }
  async function delTrack(t) {
    if (!confirm(`Delete "${t.title}" from your music?`)) return;
    await fetch(`/api/tracks?id=${t.id}`, { method: 'DELETE' }); setPick(null); load();
  }

  const title = view === 'all' ? 'Home' : lists.find(l => String(l.id) === String(view))?.name;
  return (
    <>
      <div className="app">
        <aside>
          <h1>Private Player</h1>
          <button className={`nav ${view === 'all' ? 'on' : ''}`} onClick={() => setView('all')}>Home <span className="dim">{tracks.length}</span></button>
          {lists.map(l => (
            <button key={l.id} className={`nav ${String(view) === String(l.id) ? 'on' : ''}`} onClick={() => setView(l.id)}>
              <span className="t">{l.name}</span><span className="dim">{l.count}</span>
            </button>
          ))}
          <button onClick={() => newList()}>+ New playlist</button>
        </aside>

        <main className="main"
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={e => e.currentTarget === e.target && setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); importFiles(e.dataTransfer.files); }}>
          {drag && <div className="dropveil">Drop to add to your library</div>}
          <header className="head">
            <h2>{title}</h2>
            <div className="acts">
              {shown.length > 0 && <button className="primary" onClick={() => start(shown, 0)}>Play all</button>}
              <label className="btn">Add music
                <input type="file" accept="audio/*" multiple hidden onChange={e => importFiles(e.target.files)} />
              </label>
              {view !== 'all' && <button onClick={() => { setAq(''); setAdding(true); }}>Add songs</button>}
              {view !== 'all' && <button onClick={delList}>Delete playlist</button>}
            </div>
          </header>
          <input className="search" type="search" placeholder="Search songs, artists, albums" aria-label="Search"
            value={q} onChange={e => setQ(e.target.value)} />
          <p className="dim status">{status || 'Drag audio files anywhere on this page to add them.'}</p>

          {!shown.length && <p className="empty">{q ? `No matches for "${q}".` : view === 'all' ? 'No music yet. Drop some audio files here to get started.' : 'This playlist is empty. Use Add songs, or hit + on any song on Home.'}</p>}
          <div className="grid">
            {shown.map((t, i) => {
              const isCur = cur?.id === t.id;
              return (
                <div key={t.id} className={`card ${isCur ? 'cur' : ''}`}>
                  <button className="art" onClick={() => play(shown, i)} aria-label={`${isCur && playing ? 'Pause' : 'Play'} ${t.title}`}>
                    <Cover t={t} />
                    <span className="pb">{isCur && playing ? '❚❚' : '▶'}</span>
                  </button>
                  <button className="plus" onClick={() => setPick(t)} aria-label={`Add ${t.title} to a playlist`}>+</button>
                  <div className="t name">{t.title}</div>
                  <div className="t dim">{t.artist || 'Unknown artist'}</div>
                </div>
              );
            })}
          </div>
        </main>
      </div>

      {pick && (
        <div className="modal" onClick={() => setPick(null)}>
          <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Add to playlist">
            <div className="sheethead"><Cover t={pick} /><div><strong>{pick.title}</strong><div className="dim">{pick.artist}</div></div></div>
            <div className="pl">
              {lists.map(l => (
                <button key={l.id} className={`plrow ${inList(l.id, pick.id) ? 'on' : ''}`} onClick={() => toggle(l.id, pick)}>
                  <span className="check">{inList(l.id, pick.id) ? '✓' : ''}</span>{l.name}
                </button>
              ))}
              {!lists.length && <p className="dim">No playlists yet.</p>}
            </div>
            <div className="sheetfoot">
              <button onClick={() => newList(pick)}>+ New playlist</button>
              <button onClick={() => delTrack(pick)}>Delete song</button>
              <button className="primary" onClick={() => setPick(null)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {adding && view !== 'all' && (
        <div className="modal" onClick={() => setAdding(false)}>
          <div className="sheet wide" onClick={e => e.stopPropagation()} role="dialog" aria-label="Add songs">
            <strong>Add songs to {title}</strong>
            <input type="search" autoFocus placeholder="Search songs, artists, albums" value={aq} onChange={e => setAq(e.target.value)} />
            <div className="pl tall">
              {tracks.filter(t => match(t, aq)).map(t => (
                <div key={t.id} className="addrow">
                  <div className="mini"><Cover t={t} /></div>
                  <div className="t grow"><strong>{t.title}</strong><div className="dim t">{[t.artist, t.album].filter(Boolean).join(' – ')}</div></div>
                  <button className={inList(view, t.id) ? 'on' : ''} onClick={() => toggle(view, t)}>{inList(view, t.id) ? 'Added ✓' : 'Add'}</button>
                </div>
              ))}
              {!tracks.some(t => match(t, aq)) && <p className="dim">No matches.</p>}
            </div>
            <div className="sheetfoot"><span /><button className="primary" onClick={() => setAdding(false)}>Done</button></div>
          </div>
        </div>
      )}

      <footer>
        <div className="now">
          {cur && <div className="mini"><Cover t={cur} /></div>}
          <div className="t">{cur ? <><strong>{cur.title}</strong><div className="dim">{cur.artist}</div></> : <span className="dim">Pick a song to play</span>}</div>
        </div>
        <div>
          <div className="ctl">
            <button className={shuffle ? 'on' : ''} onClick={() => setShuffle(s => !s)}>Shuffle</button>
            <button onClick={() => step(-1)} aria-label="Previous">⏮</button>
            <button className="big" aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => cur ? (audio.current.paused ? audio.current.play() : audio.current.pause()) : shown.length && start(shown, 0)}>
              {playing ? '❚❚' : '▶'}
            </button>
            <button onClick={() => step(1)} aria-label="Next">⏭</button>
            <button className={repeat ? 'on' : ''} onClick={() => setRepeat(r => !r)}>Repeat</button>
          </div>
          <div className="bar">
            <span>{fmt(pos)}</span>
            <input type="range" min="0" max={cur?.duration || 0} step="1" value={Math.min(pos, cur?.duration || 0)} aria-label="Seek"
              onChange={e => { audio.current.currentTime = e.target.value; }} />
            <span>{fmt(cur?.duration)}</span>
          </div>
        </div>
        <div className="vol">
          <button onClick={() => setMuted(m => !m)} aria-label={muted || vol === 0 ? 'Unmute' : 'Mute'}>{muted || vol === 0 ? 'Muted' : 'Vol'}</button>
          <input type="range" min="0" max="1" step="0.01" value={muted ? 0 : vol} aria-label="Volume"
            onChange={e => { setMuted(false); setVol(+e.target.value); }} />
        </div>
      </footer>
      <audio ref={audio} onEnded={() => step(1, true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={e => setPos(e.target.currentTime)} />
    </>
  );
}
