/* Shared helpers: API wrapper, toasts, modal, sound, settings. */
(function () {
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  };

  // ── Settings (kept in localStorage on this browser) ──
  const settings = { muted: store.get('ff_muted', false), reducedMotion: store.get('ff_reduced', false),
    music: store.get('ff_music', true), musicVolume: store.get('ff_music_vol', 0.5), theme: store.get('ff_theme', 'day') };
  function applySettings() { document.body.classList.toggle('reduced-motion', settings.reducedMotion); document.body.classList.toggle('night', settings.theme === 'night'); }

  // ── Sound (tiny Web Audio beeps; starts only after a user click, as browsers require) ──
  let audioCtx = null;
  function beep(freq = 660, ms = 90, type = 'sine', vol = 0.05) {
    if (settings.muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type; osc.frequency.value = freq; gain.gain.value = vol;
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + ms / 1000);
      osc.stop(audioCtx.currentTime + ms / 1000);
    } catch { /* audio not available */ }
  }
  function ctx() { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); return audioCtx; }

  /*
   * Background music: an ORIGINAL carnival waltz (3/4 "oom-pah-pah") generated live with the Web Audio API,
   * plus a very soft crowd murmur. No audio files, so nothing to license.
   * Browsers only allow sound after the user clicks or presses a key, so start() is called from a user action.
   */
  const music = (() => {
    const BPM = 150, BEAT = 60 / BPM;
    const C = { bass: 48, chord: [64, 67, 72] }, G7 = { bass: 43, chord: [65, 71, 74] }, F = { bass: 41, chord: [65, 69, 72] };
    const CHORDS = [C, C, G7, G7, G7, G7, C, C, C, C, F, F, C, G7, C, C];
    const MELODY = [[76, 1], [79, 1], [84, 1], [83, 2], [79, 1], [77, 1], [79, 1], [81, 1], [79, 3], [74, 1], [77, 1], [83, 1], [81, 2], [79, 1],
      [76, 1], [77, 1], [79, 1], [72, 3], [76, 1], [79, 1], [84, 1], [86, 2], [84, 1], [81, 1], [84, 1], [81, 1], [77, 3],
      [76, 1], [79, 1], [84, 1], [83, 1], [81, 1], [79, 1], [76, 2], [74, 1], [72, 3]];
    const LOOP_BEATS = CHORDS.length * 3;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    let master = null, crowd = null, timer = null, nextBeat = 0, beatTime = 0, on = false;

    function note(midi, t, dur, type, vol) {
      const a = ctx(), o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.value = hz(midi);
      if (type === 'triangle') { // gentle vibrato like a fairground organ
        const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 5.5; lg.gain.value = hz(midi) * 0.006;
        lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
      }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    }
    // melody start beats inside the loop
    const melodyAt = []; { let b = 0; for (const [m, len] of MELODY) { melodyAt.push({ beat: b, m, len }); b += len; } }
    function schedule() {
      const a = ctx();
      while (beatTime < a.currentTime + 0.25) {
        const b = nextBeat % LOOP_BEATS, bar = Math.floor(b / 3), inBar = b % 3, ch = CHORDS[bar];
        if (inBar === 0) note(ch.bass, beatTime, BEAT * 0.9, 'sine', 0.09);
        else ch.chord.forEach((m) => note(m, beatTime, BEAT * 0.45, 'triangle', 0.018));
        for (const n of melodyAt) if (n.beat === b) note(n.m, beatTime, BEAT * n.len * 0.92, 'triangle', 0.05);
        nextBeat++; beatTime += BEAT;
      }
    }
    function startCrowd() {
      const a = ctx(), len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
      const g = a.createGain(); g.gain.value = 0.05;
      src.connect(bp); bp.connect(g); g.connect(master); src.start();
      crowd = src;
    }
    function applyVolume() { if (master) master.gain.setTargetAtTime(settings.musicVolume * 0.9, ctx().currentTime, 0.2); }
    return {
      start() {
        if (on || settings.muted || !settings.music) return;
        try {
          const a = ctx();
          master = a.createGain(); master.gain.value = 0.0001; master.connect(a.destination);
          applyVolume(); startCrowd();
          nextBeat = 0; beatTime = a.currentTime + 0.1; on = true;
          timer = setInterval(schedule, 60); schedule();
        } catch { on = false; }
      },
      stop() {
        if (!on) return;
        on = false; clearInterval(timer);
        try { const m = master; m.gain.setTargetAtTime(0.0001, ctx().currentTime, 0.15); setTimeout(() => { try { crowd.stop(); m.disconnect(); } catch { /* already stopped */ } }, 600); } catch { /* ignore */ }
      },
      isOn: () => on,
      setVolume(v) { settings.musicVolume = Math.max(0, Math.min(1, v)); store.set('ff_music_vol', settings.musicVolume); applyVolume(); },
      setEnabled(enabled) { settings.music = enabled; store.set('ff_music', enabled); if (enabled) this.start(); else this.stop(); },
      /** Start on the first click / key press (browser autoplay rule). */
      startOnFirstInteraction() {
        const go = (e) => {
          if (e && e.target && e.target.closest && e.target.closest('[data-sound-toggle]')) return; // that button decides by itself
          window.removeEventListener('pointerdown', go, true); window.removeEventListener('keydown', go, true); this.start();
        };
        window.addEventListener('pointerdown', go, true); window.addEventListener('keydown', go, true);
      },
    };
  })();

  const seq = (notes, gap = 110, type = 'sine', vol = 0.05) => notes.forEach((f, i) => setTimeout(() => beep(f, 120, type, vol), i * gap));
  const sound = {
    click: () => beep(620, 80), success: () => { beep(660, 90); setTimeout(() => beep(880, 140), 90); },
    error: () => beep(180, 220, 'square', 0.04), open: () => beep(520, 70), close: () => beep(400, 70),
    select: () => beep(760, 70, 'triangle', 0.05),
    step: () => beep(140 + Math.random() * 40, 45, 'triangle', 0.025),
    start: () => seq([523, 659, 784], 90),
    arrive: () => seq([784, 988, 1175], 100, 'triangle'),
    warn: () => seq([440, 330], 160, 'sawtooth', 0.03),
    collect: () => seq([660, 880], 70, 'square', 0.03),
    stock: () => seq([587, 784], 80, 'triangle'),
    mission: () => seq([523, 659, 784, 1047, 784, 1047], 120, 'triangle', 0.05),
    zoom: () => beep(900, 40, 'sine', 0.02),
    remove: () => seq([500, 300], 90, 'triangle', 0.04),
  };
  document.addEventListener('click', (e) => { if (e.target.closest('.btn, button')) sound.click(); });

  // ── API ──
  async function api(url, options = {}) {
    const opts = { credentials: 'same-origin', headers: {}, ...options };
    if (opts.body && typeof opts.body !== 'string') { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.body); }
    let res;
    try { res = await fetch(url, opts); } catch { throw new Error('Cannot reach the server. Is it running?'); }
    let json = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    if (!res.ok || !json || json.success === false) {
      const err = new Error((json && json.message) || `Request failed (${res.status})`); err.status = res.status; throw err;
    }
    return json.data;
  }

  // ── Toasts ──
  function toast(message, kind = '') {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = message; box.appendChild(t);
    if (kind === 'error') sound.error(); else if (kind === 'ok') sound.success();
    setTimeout(() => t.remove(), 3800);
  }

  // ── Modal ──
  function openModal(html) {
    sound.open();
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true">' + html + '</div>';
    const close = () => { back.remove(); sound.close(); };
    back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); } });
    document.body.appendChild(back);
    const first = back.querySelector('button, input'); if (first) first.focus();
    return { el: back.firstElementChild, close };
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ── Walking maths: real walking pace for estimates (the on-screen character is sped up) ──
  const WALK_SPEED = 1.2; // metres per second
  function fmtWalk(metres) {
    const secs = Math.round(metres / WALK_SPEED);
    return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)} min ${secs % 60}s`;
  }

  // ── Current user (cached) ──
  let mePromise = null;
  const me = () => (mePromise = mePromise || api('/api/auth/me').catch(() => null));

  // ── Avatar preference: localStorage, plus the database (user_settings) for the logged-in admin ──
  // Visitor and admin keep SEPARATE characters and names, so a name typed as a visitor
  // never carries over to the admin pages (and the other way round).
  const roleKey = (role) => (role === 'admin' ? 'admin' : 'visitor');
  const avatarPref = {
    get(role) { const r = roleKey(role); return { key: store.get(`ff_avatar_${r}`, null), name: store.get(`ff_avatar_name_${r}`, null) }; },
    /** The name saved for the OTHER role (used to stop both roles having the same name). */
    otherName(role) { return store.get(`ff_avatar_name_${roleKey(role) === 'admin' ? 'visitor' : 'admin'}`, null); },
    async save(key, name, role) {
      const r = roleKey(role);
      store.set(`ff_avatar_${r}`, key); store.set(`ff_avatar_name_${r}`, name);
      if (r === 'admin') { try { await api('/api/settings', { method: 'PUT', body: { selected_avatar: key } }); } catch { /* keep local copy */ } }
    },
  };
  // Old builds stored one shared name for both roles: drop it so it cannot leak into either role.
  try { localStorage.removeItem('ff_avatar'); localStorage.removeItem('ff_avatar_name'); } catch { /* ignore */ }

  /** Shared top navigation for admin pages. */
  async function staffNav(active) {
    const user = await me();
    if (!user) { location.href = 'login.html'; return null; }
    const I = (n) => (window.FFIcons ? FFIcons.ui(n, 18) : '');
    const links = [['dashboard.html', 'Dashboard', 'grid'], ['explore.html', 'Map', 'map'],
      ['map-builder.html', 'Map Builder', 'build'], ['graph-lab.html', 'Graph Lab', 'graph']];
    const bar = document.createElement('header');
    bar.className = 'staffbar';
    bar.innerHTML = `<a class="brand" href="dashboard.html">FunFair Navigator</a>
      <nav aria-label="Staff navigation">${links.map(([href, label, ic]) =>
        `<a href="${href}" class="${active === href ? 'on' : ''}" ${active === href ? 'aria-current="page"' : ''}>${I(ic)}<span>${label}</span></a>`).join('')}</nav>
      <div class="who"><span>${esc(user.fullName)} · Admin</span>
      <button class="btn ghost small" id="navLogout">${I('logout')} Log out</button></div>`;
    document.body.prepend(bar);
    bar.querySelector('#navLogout').addEventListener('click', () => {
      const m = openModal('<h2>Log out?</h2><p>You will return to the welcome page.</p><p><button class="btn" id="yes">Log out</button> <button class="btn ghost" data-close>Stay</button></p>');
      m.el.querySelector('#yes').addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); location.href = 'index.html'; });
    });
    return user;
  }

  /** Read a form field value inside a modal. */
  const val = (root, sel) => { const el = root.querySelector(sel); return el ? el.value : ''; };
  function modalError(m, message) { const e = m.el.querySelector('.mErr'); if (e) { e.textContent = message; e.classList.remove('hidden'); } sound.error(); }

  window.FF = { api, toast, openModal, sound, music, settings, store, esc, applySettings, WALK_SPEED, fmtWalk, me, avatarPref, staffNav, adminNav: staffNav, val, modalError,
    saveSettings() {
      store.set('ff_muted', settings.muted); store.set('ff_reduced', settings.reducedMotion); store.set('ff_theme', settings.theme);
      applySettings();
      if (settings.muted) music.stop();
    } };
  document.addEventListener('DOMContentLoaded', applySettings);
})();
