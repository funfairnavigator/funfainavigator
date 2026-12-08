/*
 * explore.html - the interactive funfair map for visitors and administrators.
 *
 * Navigation flow (matches the project brief):
 *  1. current vertex  2. destination vertex  3. access check (server uses the session role)
 *  4. Dijkstra on the server (same Graph class)  5. shortest vertex sequence  6. highlight the route
 *  7. convert to map waypoints (FFNav.buildRoute)  8. animate the character edge by edge
 *  9. update the current location at every vertex  10. arrival notification
 * While walking, the page polls the graph version. If a path on the route closes, Dijkstra runs
 * again and the character re-routes without teleporting (it finishes or reverses its current edge).
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = FF.esc, I = (n, s) => FFIcons.ui(n, s);
  const params = new URLSearchParams(location.search);

  const CATS = [
    ['All', 'All', null], ['Attractions', 'Attraction', ['Attraction']], ['Food and Beverage', 'Food', ['Food']],
    ['Shops', 'Shop', ['Shop']], ['Facilities', 'Facility', ['Facility']], ['Safety', 'Safety', ['Safety']],
    ['Entrance and Exit', 'Gates', ['Entrance', 'Exit']], ['Staff-only', 'Staff', 'staff'],
  ];

  const state = {
    me: null, privileged: false, graph: null, vById: new Map(), scene: null,
    current: null, dest: null, route: null, nav: 'idle', // idle | walking | paused
    originalRoute: null, version: null, cat: 'All', half: false,
  };

  // ───────────────────────── helpers ─────────────────────────
  const vname = (id) => (state.vById.get(id) ? state.vById.get(id).name : id);
  const routeChips = (ids, cls = '', doneUpTo = -1, nextIdx = -1) => ids.map((id, i) =>
    `${i ? '<span class="arrow">→</span>' : ''}<span class="stop ${i <= doneUpTo ? 'done' : ''} ${i === nextIdx ? 'next' : ''} ${cls}" title="${esc(vname(id))}">${esc(id)} · ${esc(vname(id))}</span>`).join('');
  const reasonText = (r) => (r === 'RESTRICTED' ? 'That location is for authorised staff only.' : 'No walking route is available right now (a path may be closed).');
  async function shortest(from, to) {
    return FF.api(`/api/graph/shortest-path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  }
  function metresFor(path) { return FFNav.buildRoute(path, state.graph.vertices, state.graph.edges).metres; }
  function setLoading(msg) { $('ldMsg').textContent = msg; }
  function saveCurrent() { FF.store.set('ff_current_loc', state.current); }
  const edgeWeight = (a, b) => { const e = state.graph.edges.find((x) => [x.source, x.destination].sort().join('|') === [a, b].sort().join('|')); return e ? e.weight : null; };

  // ───────────────────────── character dialogue ─────────────────────────
  // Lines depend on the graph: edge length, route length, progress and closures.
  // Higher priority lines are not interrupted by lower ones while they are on screen.
  const LONG_ROUTE = 100; // metres
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  let bubbleUntil = 0, bubblePrio = 0;
  function sayLine(text, prio = 1, ms = 2600) {
    if (!state.scene) return false;
    const now = performance.now();
    if (now < bubbleUntil && prio < bubblePrio) return false;
    bubbleUntil = now + ms; bubblePrio = prio;
    state.scene.say(text, ms);
    return true;
  }
  /** What the character says after walking one edge of `metres`. */
  function edgeLine(metres) {
    if (metres <= 20) return 'Nice, that was quick!';
    if (metres >= 40) return pick(['Wow, this path is so long...', 'My legs are tired already!']);
    return 'Just a short stroll.';
  }
  const myRole = () => (state.privileged ? 'admin' : 'visitor');
  const isClosedPlace = (id) => { const v = state.vById.get(id); return !!(v && v.status && v.status !== 'open'); };

  // ───────────────────────── boot ─────────────────────────
  async function boot() {
    paintStaticIcons();
    try {
      state.me = await FF.me();
      state.privileged = !!(state.me && state.me.role === 'admin');
      setLoading('Loading the graph from the database');
      await loadGraph();
      const pref = await resolveAvatar();
      renderBarRight(pref);
      setLoading('Drawing buildings, paths and visitors');
      state.scene = await window.createFunfairMap('game', {
        mode: 'explore', role: state.me ? state.me.role : 'visitor', avatar: pref.key, staff: state.privileged, name: pref.name,
        callbacks: {
          onSelect: (id) => showInfo(id),
          onDeselect: () => hideInfo(),
          onEdgeClick: (e) => FF.toast(`Path ${e.source}–${e.destination}: ${e.weight} m${e.status === 'closed' ? ' (closed)' : ''}${e.accessLevel === 'staff' ? ' · staff only' : ''}`),
          onZoom: (z) => { $('zPct').textContent = Math.round(z * 100) + '%'; },
          onFollowChange: (on) => $('follow').setAttribute('aria-pressed', String(on)),
        },
      });
      state.scene.setGraph(state.graph);
      state.scene.setNight(FF.settings.theme === 'night', false);
      const saved = FF.store.get('ff_current_loc', null);
      state.current = saved && state.vById.has(saved) ? saved : (state.vById.has('A') ? 'A' : state.graph.vertices[0].id);
      state.scene.placePlayerAt(state.current);
      state.scene.setFollow(false);
      state.scene.resetCamera();
      setTimeout(() => state.scene.focusOn(state.current, 1), 900);
    } catch (err) {
      console.error(err);
      setLoading(err.message);
      $('loading').querySelector('h2').textContent = 'The map could not start';
      $('loading').insertAdjacentHTML('beforeend', '<p style="position:absolute;bottom:2rem"><button class="btn" onclick="document.getElementById(\'loading\').classList.add(\'fade\')">Continue without the map</button></p>');
      if (!state.graph) return;
      if (!state.current) state.current = state.vById.has('A') ? 'A' : state.graph.vertices[0].id;
    }
    fillSelects();
    renderChips();
    updateHere();
    $('loading').classList.add('fade');
    if (!FF.avatarPref.get(myRole()).name) openAvatarPicker(true); // visitors and admins both choose a character and type a name
    const to = params.get('to');
    if (to && state.vById.has(to)) { $('to').value = to; showInfo(to); if (state.scene) { state.scene.select(to); state.scene.focusOn(to, 1); } }
    FF.music.startOnFirstInteraction(); // browsers only allow sound after the first click or key press
    setInterval(pollGraph, 3000);
    setInterval(updateLive, 200);
  }

  async function loadGraph() {
    state.graph = await FF.api('/api/graph');
    state.version = state.graph.version;
    state.vById = new Map(state.graph.vertices.map((v) => [v.id, v]));
  }

  function paintStaticIcons() {
    $('sIco').innerHTML = I('search', 18);
    $('collapseNav').innerHTML = I('minus', 18);
    $('startBtn').innerHTML = `${I('route')} Start navigation`;
    $('pauseBtn').innerHTML = `${I('pause', 16)} Pause`;
    $('cancelBtn').innerHTML = `${I('x', 16)} Cancel`;
    $('skipBtn').innerHTML = `${I('skip', 16)} Skip walking`;
    $('recalcBtn').innerHTML = `${I('reset', 16)} Recalculate`;
    $('restartBtn').innerHTML = `${I('play', 16)} Restart`;
    $('demoClose').innerHTML = `${I('alert', 16)} Demo: close the next path`;
    $('zIn').innerHTML = I('zoomIn'); $('zOut').innerHTML = I('zoomOut'); $('zReset').innerHTML = I('reset');
    $('follow').innerHTML = I('camera'); $('findMe').innerHTML = I('target'); $('miniBtn').innerHTML = I('map');
    $('fullBtn').innerHTML = I('full'); $('muteBtn').innerHTML = I(FF.settings.muted ? 'x' : 'speed');
    $('muteBtn').setAttribute('aria-pressed', String(FF.settings.muted));
    $('musicBtn').innerHTML = I(FF.settings.music && !FF.settings.muted ? 'music' : 'musicOff');
    $('musicBtn').setAttribute('aria-pressed', String(FF.settings.music && !FF.settings.muted));
    const night = FF.settings.theme === 'night';
    $('nightBtn').innerHTML = I(night ? 'sun' : 'moon');
    $('nightBtn').setAttribute('data-tip', night ? 'Day mode' : 'Night mode');
    $('nightBtn').setAttribute('aria-label', night ? 'Switch to day mode' : 'Switch to night mode');
  }

  function renderBarRight(pref) {
    const box = $('barRight');
    box.innerHTML = `${state.me ? `<a class="btn small" href="dashboard.html">${I('grid', 16)} Dashboard</a>` : '<a class="btn ghost small" href="login.html">Admin login</a>'}
      <button class="user-pill" id="avatarBtn" title="Change character"><canvas width="60" height="60"></canvas><span>${esc(pref.name || 'Choose a name')}${state.me ? ' · Admin' : ' · Visitor'}</span></button>`;
    FFArt.drawAvatarFrame(box.querySelector('canvas'), FFArt.avatarByKey(pref.key), 'down', 'idle0', { staff: state.privileged });
    $('avatarBtn').addEventListener('click', () => openAvatarPicker(false));
  }

  /** The character's name is always typed by the user (no default name). */
  async function resolveAvatar() {
    const local = FF.avatarPref.get(myRole());
    let key = local.key;
    if (state.me) { try { const s = await FF.api('/api/settings'); key = s.selected_avatar || key; } catch { /* keep local */ } }
    return { key: FFArt.avatarByKey(key || 'avatar_1').key, name: local.name || '' };
  }

  // ───────────────────────── selects, chips, search ─────────────────────────
  function fillSelects() {
    const opts = state.graph.vertices.map((v) => `<option value="${esc(v.id)}">${esc(v.id)} · ${esc(v.name)}${v.accessLevel === 'staff' ? ' (staff)' : ''}</option>`).join('');
    const keepTo = $('to').value;
    $('from').innerHTML = opts; $('to').innerHTML = opts;
    $('from').value = state.current;
    if (keepTo && state.vById.has(keepTo)) $('to').value = keepTo;
    else { const other = state.graph.vertices.find((v) => v.id !== state.current && v.category === 'Attraction') || state.graph.vertices[0]; $('to').value = other.id; }
  }

  function renderChips() {
    const cats = CATS.filter((c) => c[2] !== 'staff' || state.privileged);
    $('chips').innerHTML = cats.map(([label, key]) => `<button class="chip" data-cat="${key}" aria-pressed="${state.cat === key}">${label}</button>`).join('');
    $('chips').onclick = (e) => {
      const b = e.target.closest('.chip'); if (!b) return;
      state.cat = b.dataset.cat;
      $('chips').querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      const match = matchingIds();
      if (state.scene) state.scene.setHighlight(state.cat === 'All' ? null : new Set(match));
      FF.sound.select();
      if (state.cat !== 'All') showResults(match);
      else $('results').classList.add('hidden');
    };
  }
  function matchingIds(text = '') {
    const def = CATS.find((c) => c[1] === state.cat);
    const t = text.trim().toLowerCase();
    return state.graph.vertices.filter((v) => {
      if (def && def[2] === 'staff' && v.accessLevel !== 'staff') return false;
      if (def && Array.isArray(def[2]) && !def[2].includes(v.category)) return false;
      return !t || v.name.toLowerCase().includes(t) || v.id.toLowerCase() === t || v.category.toLowerCase().includes(t);
    }).map((v) => v.id);
  }
  function showResults(ids) {
    const box = $('results');
    box.innerHTML = ids.length ? ids.map((id) => { const v = state.vById.get(id);
      return `<button role="option" data-id="${esc(id)}"><span class="rid">${esc(id)}</span><span><b>${esc(v.name)}</b><small>${esc(v.category)}${v.status !== 'open' ? ' · ' + esc(v.status) : ''}${v.accessLevel === 'staff' ? ' · staff only' : ''}</small></span></button>`; }).join('')
      : '<p class="empty">No places match. Try another word or choose All.</p>';
    box.classList.remove('hidden');
  }
  $('search').addEventListener('input', () => { const t = $('search').value; if (!t && state.cat === 'All') { $('results').classList.add('hidden'); return; } showResults(matchingIds(t)); });
  $('search').addEventListener('focus', () => { if ($('search').value || state.cat !== 'All') showResults(matchingIds($('search').value)); });
  $('search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const first = $('results').querySelector('button[data-id]'); if (first) first.click(); } if (e.key === 'Escape') $('results').classList.add('hidden'); });
  $('results').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    $('results').classList.add('hidden');
    pickLocation(b.dataset.id);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.searchbox') && !e.target.closest('#chips')) $('results').classList.add('hidden'); });

  function pickLocation(id) {
    $('to').value = id;
    showInfo(id);
    if (state.scene) { state.scene.select(id); state.scene.focusOn(id, Math.max(1, state.scene.getZoom())); }
  }

  // ───────────────────────── attraction card ─────────────────────────
  async function showInfo(id) {
    const v = state.vById.get(id); if (!v) return;
    FF.sound.select();
    const card = $('infoCard');
    let img = '';
    try { img = FFArt.buildingThumb(v); } catch { /* ignore */ }
    card.innerHTML = `<div class="thumb">${img ? `<img src="${img}" alt="Illustration of ${esc(v.name)}">` : ''}<button class="icon-btn small-ib close" aria-label="Close">${I('x', 16)}</button></div>
      <div class="body"><h2>${esc(v.name)}</h2>
      <div class="meta"><span class="badge cat">ID ${esc(v.id)}</span><span class="badge cat">${esc(v.category)}</span><span class="badge ${esc(v.status)}">${esc(v.status)}</span>${v.accessLevel === 'staff' ? '<span class="badge staff">Staff only</span>' : ''}</div>
      <p style="margin:.2rem 0">${esc(v.description || 'No description yet.')}</p>
      <div class="facts"><div><small>Distance</small><b id="icDist">…</b></div><div><small>Walking time</small><b id="icTime">…</b></div></div>
      <div class="acts"><button class="btn pink" id="icGo">${I('walk')} Navigate here</button>
      <button class="btn ghost small" id="icHere">${I('pin', 16)} I am here</button></div>
      </div>`;
    card.classList.remove('hidden');
    card.querySelector('.close').onclick = () => { hideInfo(); if (state.scene) state.scene.clearSelection(); };
    $('icGo').onclick = () => { $('to').value = id; startNavigation(); };
    $('icHere').onclick = () => setCurrent(id);
    $('icHere').disabled = state.nav !== 'idle';
    try {
      const r = await shortest(state.current, id);
      $('icDist').textContent = r.found ? `${r.distance} m` : '–';
      $('icTime').textContent = r.found ? FF.fmtWalk(r.distance) : (r.reason === 'RESTRICTED' ? 'Staff only' : 'No route');
    } catch { $('icDist').textContent = '–'; $('icTime').textContent = '–'; }
  }
  function hideInfo() { $('infoCard').classList.add('hidden'); }

  function setCurrent(id) {
    if (state.nav !== 'idle') { FF.toast('Finish or cancel the current navigation first.', 'error'); return; }
    state.current = id; saveCurrent(); updateHere();
    $('from').value = id;
    if (state.scene) { state.scene.placePlayerAt(id); state.scene.focusOn(id); }
    FF.toast(`You are now at ${vname(id)}.`);
  }
  $('from').addEventListener('change', () => setCurrent($('from').value));
  function updateHere() { $('hereName').textContent = state.current ? `${state.current} · ${vname(state.current)}` : '…'; if (state.nav === 'idle') $('from').value = state.current; }

  // ───────────────────────── navigation ─────────────────────────
  $('startBtn').addEventListener('click', () => startNavigation());

  async function startNavigation(opts = {}) {
    if (state.nav !== 'idle') { FF.toast('Already navigating. Cancel first to choose a new destination.'); return null; }
    const from = state.current, to = opts.to || $('to').value;
    $('closureBox').classList.add('hidden');
    let r;
    try { r = await shortest(from, to); } catch (e) { FF.toast(e.message, 'error'); return null; }
    if (!r.found) { showRouteBox(null, reasonText(r.reason)); FF.sound.error(); sayLine("Hmm, I can't reach there from here.", 4, 3000); return null; }
    if (r.path.length === 1) { showRouteBox(r, 'You are already here.'); sayLine("I'm already here!", 2); FF.toast(`You are already at ${vname(to)}.`); if (opts.onArrive) opts.onArrive(to); return r; }
    state.dest = to; state.route = r; state.originalRoute = r.path.slice();
    showRouteBox(r);
    hideInfo();
    FF.sound.start();
    state.half = false;
    sayLine(r.distance >= LONG_ROUTE ? "Whoa, that's a long way to go!" : "Let's go!", 2, 2400);
    state.nav = 'walking';
    state.arriveHandler = opts.onArrive || null;
    if (state.scene) {
      state.scene.setFollow(true);
      state.scene.walk(r.path, metresFor(r.path), walkHandlers());
    } else { // no map available: jump straight to the destination
      arrive(to);
    }
    syncNavButtons();
    return r;
  }

  function walkHandlers() {
    return {
      onArrive: (id) => {
        const prev = state.current;
        state.current = id; saveCurrent(); updateHere();
        if (id === state.dest) return; // arrive() handles the destination
        const w = state.scene && state.scene.walker;
        const left = w ? w.remainingVertices().length : 0;
        if (isClosedPlace(id)) sayLine('This attraction is closed today.', 2);
        else if (left === 1 && state.route && state.route.path.length > 2) sayLine('Almost there!', 2);
        else { const m = edgeWeight(prev, id); if (m) sayLine(edgeLine(m), 1); }
      },
      onDone: (id) => arrive(id),
      onStep: () => FF.sound.step(),
    };
  }

  function arrive(id) {
    state.current = id; saveCurrent();
    state.nav = 'idle'; updateHere(); syncNavButtons();
    $('navStatus').textContent = 'Arrived';
    $('progBar').style.width = '100%';
    FF.sound.arrive();
    FF.toast(`You have arrived at ${vname(id)}!`, 'ok');
    sayLine('I made it! YEAY !', 3, 2600);
    if (isClosedPlace(id)) setTimeout(() => sayLine('This attraction is closed today.', 3, 3000), 2700);
    if (state.scene) { state.scene.clearRoute(); state.scene.select(id); }
    renderRouteChips();
    const h = state.arriveHandler; state.arriveHandler = null;
    if (h) h(id); else showInfo(id);
  }

  function showRouteBox(r, note) {
    const box = $('routeBox');
    if (!r) { box.innerHTML = `<div class="msg error" style="margin:0">${esc(note)}</div>`; box.classList.remove('hidden'); return; }
    box.innerHTML = `<small class="muted" style="font-weight:800">Shortest route (Dijkstra)</small><div class="route" id="routeChips">${routeChips(r.path)}</div>
      <div class="route-stats"><div><small>Total distance</small><b>${r.distance} m</b></div><div><small>Est. walking time</small><b>${FF.fmtWalk(r.distance)}</b></div></div>
      ${note ? `<p class="muted" style="margin:.5rem 0 0">${esc(note)}</p>` : ''}`;
    box.classList.remove('hidden');
  }
  function renderRouteChips() {
    const el = $('routeChips'); if (!el || !state.route) return;
    const path = state.route.path;
    const idx = path.lastIndexOf(state.current);
    el.innerHTML = routeChips(path, '', state.nav === 'idle' ? path.length - 1 : idx, state.nav === 'idle' ? -1 : idx + 1);
  }

  function syncNavButtons() {
    const active = state.nav !== 'idle';
    $('liveBox').classList.toggle('hidden', !active && !state.route);
    $('startBtn').disabled = active;
    $('from').disabled = active; $('to').disabled = active;
    $('pauseBtn').innerHTML = state.nav === 'paused' ? `${I('play', 16)} Resume` : `${I('pause', 16)} Pause`;
    ['pauseBtn', 'cancelBtn', 'skipBtn', 'recalcBtn'].forEach((b) => { $(b).disabled = !active; });
    $('restartBtn').disabled = active || !state.dest;
    $('demoClose').classList.toggle('hidden', !(state.me && state.me.role === 'admin' && active));
    $('navStatus').textContent = state.nav === 'walking' ? 'Walking' : state.nav === 'paused' ? 'Paused' : ($('navStatus').textContent === 'Arrived' ? 'Arrived' : 'Ready');
  }

  function updateLive() {
    if (!state.scene || state.nav === 'idle') return;
    const w = state.scene.walker;
    if (!w) return;
    $('progBar').style.width = (w.progress() * 100).toFixed(1) + '%';
    $('remain').textContent = `${Math.round(w.remainingMetres())} m`;
    const next = w.nextVertex();
    $('nextStop').textContent = next ? `${next} · ${vname(next)}` : '–';
    renderRouteChips();
    // "Halfway there!" once per walk; retried next tick if another line is showing
    if (!state.half && !w.done && !w.paused && w.progress() >= 0.5 && w.remainingVertices().length > 1) state.half = sayLine('Halfway there!', 1);
  }

  $('pauseBtn').addEventListener('click', () => {
    if (!state.scene) return;
    if (state.nav === 'walking') { state.scene.pauseWalk(); state.nav = 'paused'; }
    else if (state.nav === 'paused') { state.scene.resumeWalk(); state.nav = 'walking'; }
    syncNavButtons();
  });
  $('cancelBtn').addEventListener('click', () => {
    if (state.nav === 'idle') return;
    state.nav = 'stopping';
    state.arriveHandler = null;
    $('navStatus').textContent = 'Stopping';
    state.scene.cancelWalk((id) => {
      if (id) { state.current = id; saveCurrent(); }
      state.nav = 'idle'; $('navStatus').textContent = 'Cancelled'; updateHere(); syncNavButtons();
      FF.toast(`Navigation cancelled. You are at ${vname(state.current)}.`);
    });
  });
  $('skipBtn').addEventListener('click', () => { if (state.scene && state.nav !== 'idle') { state.scene.resumeWalk(); state.scene.skipWalk(); } });
  $('speed').addEventListener('change', () => { if (state.scene) state.scene.setSpeed(Number($('speed').value)); });
  $('restartBtn').addEventListener('click', () => { if (state.dest) startNavigation({ to: state.dest }); });
  $('recalcBtn').addEventListener('click', () => recalculate('manual'));

  // ───────────────────────── dynamic re-routing ─────────────────────────
  async function pollGraph() {
    try {
      const { version } = await FF.api('/api/graph/version');
      if (version === state.version) return;
      await loadGraph();
      if (state.scene) state.scene.setGraph(state.graph);
      if (state.nav === 'idle') fillSelects();
      if (state.nav !== 'idle') await recalculate('auto');
    } catch { /* server temporarily unreachable: try again next tick */ }
  }

  const edgeOpen = (a, b) => state.graph.edges.some((e) => [e.source, e.destination].sort().join('|') === [a, b].sort().join('|') && e.status === 'open');

  /**
   * Re-run Dijkstra while walking.
   *  - current edge closed  -> walk BACK to the vertex we came from, then follow the new route
   *  - a later edge closed  -> finish the current edge, then follow the new route from the next vertex
   *  - manual               -> same as "later edge" (fresh Dijkstra from the next vertex)
   */
  async function recalculate(trigger) {
    const sc = state.scene, w = sc && sc.walker;
    if (!w || w.done || state.nav === 'idle' || state.nav === 'stopping') return;
    const cur = w.currentEdge();
    const curClosed = !!(cur && cur[0] && w.t > 0 && !edgeOpen(cur[0], cur[1]));
    const aheadClosed = w.upcomingEdges().some(([a, b]) => !edgeOpen(a, b)) || (w.t === 0 && cur && cur[0] && !edgeOpen(cur[0], cur[1]));
    if (trigger === 'auto' && !curClosed && !aheadClosed) return;
    const before = { path: state.route.path.slice(), distance: state.route.distance };
    // pivot = the vertex the new route starts from
    const pivot = curClosed ? cur[0] : (w.t === 0 ? w.points[w.seg].id : w.nextVertex());
    if (trigger === 'auto') sayLine('Oh no, the path is closed! Finding another way...', 4, 2400);
    let r;
    try { r = await shortest(pivot, state.dest); } catch (e) { FF.toast(e.message, 'error'); return; }
    FF.sound.warn();

    if (!r.found) { // no alternative: stop safely at a vertex, never crossing the closed path
      showClosure(before, null, trigger);
      setTimeout(() => sayLine("Hmm, I can't reach there from here.", 4, 3200), trigger === 'auto' ? 2400 : 0);
      const stopHere = (id) => { state.current = id; saveCurrent(); state.nav = 'idle'; updateHere(); syncNavButtons(); sc.clearRoute(); $('navStatus').textContent = 'No route'; };
      if (curClosed) sc.walker.turnBack(sc.routePoints([pivot]), []);
      else if (w.t === 0) { sc.cancelWalk(stopHere); return; }
      else sc.walker.rerouteFromNext(sc.routePoints([pivot]), []);
      sc.walkHandlers = { ...walkHandlers(), onDone: stopHere };
      sc.clearRoute();
      return;
    }
    if (curClosed) sc.walker.turnBack(sc.routePoints(r.path), metresFor(r.path));
    else sc.walker.rerouteFromNext(sc.routePoints(r.path), metresFor(r.path));
    // route shown = vertices already passed + the new Dijkstra route from the pivot
    const i = before.path.indexOf(pivot);
    const fullPath = i >= 0 ? [...before.path.slice(0, i), ...r.path] : r.path;
    state.route = { path: fullPath, distance: Math.round(sc.walker.totalMetres()) };
    sc.highlightRoute(r.path);
    if (trigger === 'manual' && before.path.join() === fullPath.join()) FF.toast('Route checked: this is still the shortest path.');
    else showClosure(before, state.route, trigger, curClosed);
    showRouteBox(state.route, curClosed ? 'Turning back: the path you were on has just closed.' : null);
    const extra = state.route.distance - before.distance;
    if (extra > 0) setTimeout(() => sayLine(`Ugh, detour. That's ${extra} m longer.`, 4, 3000), trigger === 'auto' ? 2400 : 0);
    else if (trigger === 'auto') setTimeout(() => sayLine('Found another way. Same distance!', 3, 2600), 2400);
  }

  function showClosure(before, after, trigger, turnedBack) {
    const box = $('closureBox');
    box.innerHTML = `<h3>${I('alert', 18)} ${trigger === 'manual' ? 'Route recalculated' : 'Path closed on your route'}</h3>
      <small><b>Original route</b> (${before.distance} m)</small><div class="route old">${routeChips(state.originalRoute || before.path)}</div>
      ${after ? `<small><b>Updated route</b> (${after.distance} m${turnedBack ? ', turning back first' : ''})</small><div class="route">${routeChips(after.path)}</div>`
    : '<div class="msg error" style="margin:.3rem 0 0">No other route is available. Your character will stop at the nearest location.</div>'}`;
    box.classList.remove('hidden');
  }

  // Admin demo: close the next path on the current route (then the normal re-route logic runs)
  $('demoClose').addEventListener('click', async () => {
    const w = state.scene && state.scene.walker; if (!w) return;
    const target = w.upcomingEdges()[0] || w.currentEdge();
    if (!target || !target[0]) { FF.toast('No path left to close on this route.'); return; }
    const edge = state.graph.edges.find((e) => [e.source, e.destination].sort().join('|') === [target[0], target[1]].sort().join('|'));
    if (!edge) return;
    try {
      await FF.api(`/api/paths/${edge.pathId}`, { method: 'PATCH', body: { status: 'closed' } });
      FF.toast(`Path ${edge.source}–${edge.destination} closed for maintenance. Reopen it in the Map Builder.`, 'error');
      await pollGraph();
    } catch (e) { FF.toast(e.message, 'error'); }
  });

  // ───────────────────────── map controls ─────────────────────────
  $('zIn').onclick = () => { state.scene && state.scene.zoomBy(1.25); FF.sound.zoom(); };
  $('zOut').onclick = () => { state.scene && state.scene.zoomBy(0.8); FF.sound.zoom(); };
  $('zReset').onclick = () => state.scene && state.scene.resetCamera();
  $('follow').onclick = () => { if (!state.scene) return; state.scene.setFollow(!state.scene.follow); };
  $('findMe').onclick = () => { if (state.scene) { state.scene.setFollow(true); state.scene.cameras.main.zoomTo(Math.max(1.2, state.scene.getZoom()), 400); } };
  $('miniBtn').onclick = () => { const on = $('miniBtn').getAttribute('aria-pressed') !== 'true'; $('miniBtn').setAttribute('aria-pressed', String(on)); $('miniLabel').classList.toggle('hidden', !on); state.scene && state.scene.setMinimapVisible(on); };
  $('fullBtn').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => FF.toast('Full screen is not available here.')); };
  $('muteBtn').onclick = () => { FF.settings.muted = !FF.settings.muted; FF.saveSettings(); if (!FF.settings.muted) { FF.sound.click(); FF.music.start(); } paintStaticIcons(); };
  $('musicBtn').onclick = () => {
    if (FF.settings.muted) { FF.settings.muted = false; FF.saveSettings(); }
    FF.music.setEnabled(!(FF.settings.music && FF.music.isOn()));
    FF.toast(FF.music.isOn() ? 'Background music on' : 'Background music off');
    paintStaticIcons();
  };
  $('nightBtn').onclick = () => {
    FF.settings.theme = FF.settings.theme === 'night' ? 'day' : 'night';
    FF.saveSettings(); paintStaticIcons(); FF.sound.select();
    if (state.scene) state.scene.setNight(FF.settings.theme === 'night');
    if (state.me) FF.api('/api/settings', { method: 'PUT', body: { theme: FF.settings.theme } }).catch(() => {});
  };
  $('collapseNav').onclick = () => { const p = $('navPanel'); const c = p.classList.toggle('collapsed'); $('collapseNav').innerHTML = I(c ? 'plus' : 'minus', 18); $('collapseNav').setAttribute('aria-expanded', String(!c)); };

  // ───────────────────────── avatar picker ─────────────────────────
  let avAnim = null, avChoice = null;
  function openAvatarPicker(first) {
    const cur = FF.avatarPref.get(myRole());
    avChoice = cur.key || 'avatar_1';
    $('avName').value = cur.name || '';
    $('avErr').classList.add('hidden');
    $('avOk').textContent = first ? 'Enter the funfair' : 'Save character';
    $('avGrid').innerHTML = FFArt.AVATARS.map((a) => `<button class="av" data-key="${a.key}" aria-label="Character ${FFArt.AVATARS.indexOf(a) + 1}" aria-pressed="${a.key === avChoice}"><canvas width="192" height="240"></canvas><small class="muted">${state.privileged ? 'Admin outfit' : 'Visitor'}</small></button>`).join('');
    const cards = [...$('avGrid').querySelectorAll('.av')];
    cards.forEach((c) => {
      c.addEventListener('mouseenter', () => { c.hover = true; }); c.addEventListener('mouseleave', () => { c.hover = false; });
      c.addEventListener('focus', () => { c.hover = true; }); c.addEventListener('blur', () => { c.hover = false; });
      c.addEventListener('click', () => {
        avChoice = c.dataset.key;
        cards.forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
        FF.sound.select();
      });
    });
    $('avatarPicker').classList.remove('hidden');
    const dirs = ['down', 'right', 'up', 'left'];
    let t0 = performance.now();
    cancelAnimationFrame(avAnim);
    (function loop(now) {
      const k = Math.floor((now - t0) / 140);
      cards.forEach((c) => {
        const a = FFArt.avatarByKey(c.dataset.key);
        const walking = c.hover || c.getAttribute('aria-pressed') === 'true';
        const dir = walking ? dirs[Math.floor(k / 8) % 4] : 'down';
        const frame = walking ? 'walk' + (k % 4) : (Math.floor(k / 4) % 2 ? 'idle1' : 'idle0');
        FFArt.drawAvatarFrame(c.querySelector('canvas'), a, dir, frame, { staff: state.privileged });
      });
      if (!$('avatarPicker').classList.contains('hidden')) avAnim = requestAnimationFrame(loop);
    })(t0);
  }
  $('avOk').addEventListener('click', async () => {
    const name = $('avName').value.trim().slice(0, 16);
    if (!name) { $('avErr').textContent = 'Please type a name for your character.'; $('avErr').classList.remove('hidden'); $('avName').focus(); FF.sound.error(); return; }
    const other = FF.avatarPref.otherName(myRole());
    if (other && other.toLowerCase() === name.toLowerCase()) {
      $('avErr').textContent = state.privileged ? 'That name is already used by the visitor character. Please choose a different admin name.'
        : 'That name is already used by the admin character. Please choose a different visitor name.';
      $('avErr').classList.remove('hidden'); $('avName').focus(); FF.sound.error(); return;
    }
    await FF.avatarPref.save(avChoice, name, myRole());
    $('avatarPicker').classList.add('hidden');
    cancelAnimationFrame(avAnim);
    if (state.scene) state.scene.setAvatar(avChoice, state.privileged, name);
    renderBarRight({ key: avChoice, name });
    FF.sound.success();
    if (state.scene) setTimeout(() => sayLine(`Hi, I'm ${name}! Where shall we go?`, 1, 3200), 400);
  });

  function confetti() {
    if (FF.settings.reducedMotion) return;
    const cols = ['#f08cb0', '#ffd66b', '#b9ecd6', '#a8d3f6', '#c9b6ee', '#6f4fb8'];
    for (let i = 0; i < 80; i++) {
      const c = document.createElement('i'); c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
      c.style.animationDuration = 1.6 + Math.random() * 1.8 + 's'; c.style.animationDelay = Math.random() * 0.5 + 's';
      document.body.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }

  boot();
})();
