/*
 * FunfairScene - the interactive Phaser 3 funfair map.
 *
 * Every building sits on a graph VERTEX (location x/y from SQLite) and every walking path is drawn
 * from a graph EDGE, so the picture and the data structure always match. When the graph changes,
 * setGraph() rebuilds the world from the new vertices and edges.
 *
 * Used by explore.html (visitors / staff navigation) and map-builder.html (mode: 'builder').
 * The page talks to the scene through the public methods near the bottom (setGraph, walk, select ...).
 */
(function () {
  const A = window.FFArt;
  const S = 1 / A.R;                       // art is drawn at 2x, displayed at 1x
  const MIN_ZOOM = 0.3, MAX_ZOOM = 3;
  const PATH_W = 34;
  /*
   * Night mode tuning (one place to adjust it).
   * The grass is darkened a lot, the paths only a little, so the walking paths stand out clearly.
   * Buildings and characters get a soft moonlight tint. Glows are kept small: [scaleX, scaleY, alpha].
   */
  const NIGHT = {
    groundColor: 0x0b0f52, groundAlpha: 0.68,   // dark layer over the grass (below paths and buildings)
    pathShade: 0.3,                             // how much the paths are darkened
    objectTint: 0x8f8bc9, closedTint: 0x66618f, playerTint: 0xe6e4f7,
    lampHead: [0.26, 0.26, 0.8], lampPool: [0.55, 0.24, 0.3],
    door: [0.7, 0.4, 0.45], sign: [0.55, 0.35, 0.32], post: [0.24, 0.24, 0.4],
    ferris: [1.4, 1.4, 0.25], ferrisCabin: [0.18, 0.18, 0.8], carousel: [1.0, 0.75, 0.35],
    playerGlow: [0.5, 0.3, 0.3],
  };
  const lerpColor = (c1, c2, t) => {
    const r = ((c1 >> 16) & 255) + ((((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * t);
    const g = ((c1 >> 8) & 255) + ((((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * t);
    const b = (c1 & 255) + (((c2 & 255) - (c1 & 255)) * t);
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  };
  const hex = (s) => parseInt(s.replace('#', ''), 16);

  function mulberry32(seed) { // small seeded random generator: same decorations on every load
    return function () { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function distToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  const edgeKey = (a, b) => [a, b].sort().join('|');

  class FunfairScene extends Phaser.Scene {
    constructor() { super('funfair'); }

    init(data) {
      this.opts = Object.assign({ mode: 'explore', role: 'visitor', avatar: 'avatar_1', staff: false, name: 'You',
        npcs: true, callbacks: {} }, data || {});
      this.cb = this.opts.callbacks;
      this.graph = { vertices: [], edges: [] };
      this.locs = new Map();       // vertexId -> { v, main, parts, label, statusBadge }
      this.worldObjs = [];         // decorations etc. rebuilt with the world
      this.pathObjs = [];          // barriers + distance labels, rebuilt with the paths
      this.npcs = [];
      this.walker = null;
      this.route = null;           // vertex ids being highlighted
      this.selectedId = null;
      this.follow = true;
      this.speedMult = 1;
      this.carry = false;
      this.dragState = null;
      this.builderTool = 'select';
      this.connectFrom = null;
      this.selectedEdge = null;
      this.ringPulse = 0;
      this.nightT = 0;             // 0 = day, 1 = night (animated in between)
      this.glows = [];             // { img, base, twinkle } night lights rebuilt with the world
    }

    // ───────────────────────── setup ─────────────────────────
    create() {
      this.makeTextures();
      const cam = this.cameras.main;
      cam.setBackgroundColor('#bfeccf');
      this.input.mouse && this.input.mouse.disableContextMenu();
      this.input.addPointer(2);
      this.input.dragDistanceThreshold = 5;

      this.ground = null;
      this.fence = this.add.graphics().setDepth(-950);
      this.pathG = this.add.graphics().setDepth(-800);
      this.routeG = this.add.graphics().setDepth(-790);
      this.markG = this.add.graphics().setDepth(-780);  // selection glow, connect line (builder)

      this.nightLayer = null;      // dark overlay, created at world size in computeBounds()
      this.glowLayer = this.add.container(0, 0).setDepth(15001).setAlpha(0);
      this.pathShadeG = this.add.graphics().setDepth(-795).setAlpha(0); // darkens the paths a little at night (below the route)

      this.makePlayer();
      this.makeSkyLife();
      this.makeBubble();
      this.setupCameraInput();
      this.setupMinimap();
      this.setupBuilderInput();

      this.scale.on('resize', this.onResize, this);
      this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));
      this.onResize();
      if (this.cb.onReady) this.cb.onReady(this);
    }

    makeTextures() {
      const add = (key, art) => { if (!this.textures.exists(key)) this.textures.addCanvas(key, art.canvas); return art; };
      add('grass', A.grassTile());
      this.artInfo = {};
      for (const kind of Object.keys(A.buildings)) this.artInfo[kind] = add('b_' + kind, A.buildings[kind]());
      this.artInfo.ferrisWheel = add('ferrisWheel', A.ferrisWheel());
      this.artInfo.ferrisSupport = add('ferrisSupport', A.ferrisSupport());
      ['#f08cb0', '#b9ecd6', '#a8d3f6', '#ffd66b'].forEach((c, i) => add('cabin' + i, A.ferrisCabin(c)));
      const car = A.carouselFrames(12);
      if (!this.textures.exists('carousel')) {
        const t = this.textures.addCanvas('carousel', car.canvas);
        for (let i = 0; i < car.frames; i++) t.add('f' + i, 0, i * car.w * A.R, 0, car.w * A.R, car.h * A.R);
        this.anims.create({ key: 'carousel_spin', frames: Array.from({ length: car.frames }, (_, i) => ({ key: 'carousel', frame: 'f' + i })), frameRate: 6, repeat: -1 });
      }
      this.artInfo.carousel = car;
      this.decorArt = {
        tree0: add('tree0', A.tree(0)), tree1: add('tree1', A.tree(1)), tree2: add('tree2', A.tree(2)),
        bench: add('bench', A.bench()), lamp: add('lamp', A.lamp()), flowers: add('flowers', A.flowerBed()),
        sign: add('sign', A.signpost()), tentP: add('tentP', A.smallTent('#f08cb0')), tentB: add('tentB', A.smallTent('#a8d3f6')),
        barrier: add('barrier', A.barrier()), crate: add('crate', A.crate()),
      };
      add('cloud', A.cloud()); add('bunting', A.bunting());
      ['#f08cb0', '#a8d3f6', '#ffd66b', '#b9ecd6', '#c9b6ee'].forEach((c, i) => add('balloon' + i, A.balloon(c)));
      // destination pin + selection arrow (simple generated textures)
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0x4b3a6e).fillCircle(16, 16, 15).fillTriangle(5, 24, 27, 24, 16, 44);
      g.fillStyle(0xf08cb0).fillCircle(16, 16, 12).fillTriangle(8, 23, 24, 23, 16, 40);
      g.fillStyle(0xffffff).fillCircle(16, 16, 5);
      g.generateTexture('pin', 32, 46); g.destroy();
      if (!this.textures.exists('glow')) { // soft round light used for every night glow
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        this.textures.addCanvas('glow', c);
      }
    }

    /** Character sprite sheets + walk/idle animations for an avatar (visitor or staff outfit). */
    ensureCharacter(avatarKey, staff, carry) {
      const key = `ch_${avatarKey}_${staff ? 's' : 'v'}${carry ? 'c' : ''}`;
      if (this.textures.exists(key)) return key;
      const sheet = A.characterSheet(A.avatarByKey(avatarKey), { staff, carry });
      const t = this.textures.addCanvas(key, sheet.canvas);
      sheet.dirs.forEach((dir, r) => sheet.frames.forEach((fr, c) =>
        t.add(`${dir}_${fr}`, 0, c * sheet.fw * A.R, r * sheet.fh * A.R, sheet.fw * A.R, sheet.fh * A.R)));
      for (const dir of sheet.dirs) {
        this.anims.create({ key: `${key}_walk_${dir}`, frames: ['walk0', 'walk1', 'walk2', 'walk3'].map((f) => ({ key, frame: `${dir}_${f}` })), frameRate: 8, repeat: -1 });
        this.anims.create({ key: `${key}_idle_${dir}`, frames: ['idle0', 'idle1'].map((f) => ({ key, frame: `${dir}_${f}` })), frameRate: 2, repeat: -1 });
      }
      return key;
    }

    /** Plays the right animation for a direction (right = side view flipped). */
    animate(sprite, key, moving, dir) {
      const d = dir === 'left' || dir === 'right' ? 'side' : dir;
      sprite.setFlipX(dir === 'right');
      sprite.play(`${key}_${moving ? 'walk' : 'idle'}_${d}`, true);
    }

    makePlayer() {
      this.playerKey = this.ensureCharacter(this.opts.avatar, this.opts.staff, false);
      this.player = this.add.sprite(0, 0, this.playerKey, 'down_idle0').setOrigin(0.5, 0.94).setScale(S * 0.95);
      this.playerRing = this.add.graphics();
      this.playerLabel = this.add.text(0, 0, this.opts.name, {
        fontFamily: 'Fredoka, "Trebuchet MS", sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#ffffff',
        backgroundColor: '#6f4fb8', padding: { x: 7, y: 2 }, resolution: 2 }).setOrigin(0.5, 1);
      this.playerDir = 'down';
      this.animate(this.player, this.playerKey, false, 'down');
      this.player.setVisible(false); this.playerLabel.setVisible(false);
      if (this.opts.mode === 'builder') this.player.setActive(false);
    }

    makeSkyLife() {
      this.clouds = [];
      for (let i = 0; i < 5; i++) {
        this.clouds.push(this.add.image(0, 0, 'cloud').setScale(S * (0.9 + i * 0.15)).setAlpha(0.55).setDepth(9000));
      }
      this.balloons = [];
      for (let i = 0; i < 6; i++) this.balloons.push(this.add.image(0, 0, 'balloon' + (i % 5)).setScale(S).setDepth(8900));
      this.skyPlaced = false;
    }

    // ───────────────────────── world building ─────────────────────────
    /** graph: { vertices: [{id,name,category,x,y,status,accessLevel}], edges: [{source,destination,weight,status,accessLevel,pathId}] } */
    setGraph(graph) {
      this.graph = { vertices: graph.vertices.map((v) => ({ ...v })), edges: graph.edges.map((e) => ({ ...e })) };
      this.vById = new Map(this.graph.vertices.map((v) => [v.id, v]));
      this.computeBounds();
      this.buildBuildings();
      this.buildDecorations();
      this.drawPaths();
      this.buildGlows();
      this.drawRoute();
      if (!this.skyPlaced) { this.placeSky(); this.skyPlaced = true; }
      if (this.opts.npcs && this.opts.mode !== 'builder') this.spawnNpcs();
      if (this.selectedId && !this.vById.has(this.selectedId)) this.selectedId = null;
      this.drawMarks();
      this.applyNightTint(); // also gives closed locations their grey tint
      this.updateMinimapView();
    }

    computeBounds() {
      const vs = this.graph.vertices;
      const xs = vs.map((v) => v.x), ys = vs.map((v) => v.y);
      const minX = Math.min(0, ...xs) - 380, maxX = Math.max(1500, ...xs) + 380;
      const minY = Math.min(0, ...ys) - 420, maxY = Math.max(1000, ...ys) + 320;
      this.bounds = new Phaser.Geom.Rectangle(minX, minY, maxX - minX, maxY - minY);
      const b = this.bounds;
      this.cameras.main.setBounds(b.x, b.y, b.width, b.height);
      // recreate the grass at the new world size (safe on every Phaser 3 version)
      if (this.ground) this.ground.destroy();
      this.ground = this.add.tileSprite(b.x, b.y, b.width, b.height, 'grass').setOrigin(0).setTileScale(S).setDepth(-1000);
      // night overlay covers the whole world (recreated at the new size)
      if (this.nightLayer) this.nightLayer.destroy();
      // depth -900: above the grass and fence, BELOW paths and buildings, so it only darkens the ground
      this.nightLayer = this.add.rectangle(b.x - 400, b.y - 400, b.width + 800, b.height + 800, NIGHT.groundColor, 1).setOrigin(0).setDepth(-900)
        .setAlpha(this.nightT * NIGHT.groundAlpha).setVisible(this.nightT > 0);
      // decorative picket fence around the park
      const f = this.fence.clear(), m = 70;
      f.lineStyle(4, 0xffffff, 0.95).strokeRoundedRect(b.x + m, b.y + m, b.width - 2 * m, b.height - 2 * m, 40);
      f.lineStyle(2, hex(A.OUT), 0.35).strokeRoundedRect(b.x + m - 3, b.y + m - 3, b.width - 2 * m + 6, b.height - 2 * m + 6, 42);
      f.fillStyle(0xffffff, 1);
      for (let x = b.x + m + 30; x < b.right - m - 20; x += 34) { f.fillRect(x, b.y + m - 9, 5, 14); f.fillRect(x, b.bottom - m - 5, 5, 14); }
      for (let y = b.y + m + 30; y < b.bottom - m - 20; y += 34) { f.fillRect(b.x + m - 2, y, 5, 14); f.fillRect(b.right - m - 3, y, 5, 14); }
      if (this.minimap) this.fitMinimap();
    }

    clearLocations() {
      for (const L of this.locs.values()) { L.parts.forEach((p) => p.obj.destroy()); L.label.destroy(); }
      this.locs.clear();
    }

    buildBuildings() {
      this.clearLocations();
      const builder = this.opts.mode === 'builder';
      for (const v of this.graph.vertices) {
        const kind = A.buildingKind(v);
        const parts = [];
        let main, topY;
        const add = (obj, dx, dy, depthOff = 0) => { parts.push({ obj, dx, dy, depthOff }); return obj; };
        if (kind === 'ferris') {
          const base = this.artInfo.ferrisBase;
          add(this.add.image(0, 0, 'ferrisWheel').setScale(S), 0, -150, -3);
          const cabins = [];
          for (let i = 0; i < 8; i++) cabins.push(add(this.add.image(0, 0, 'cabin' + (i % 4)).setScale(S).setOrigin(0.5, 0.05), 0, 0, -2));
          add(this.add.image(0, 0, 'ferrisSupport').setScale(S).setOrigin(0.5, 12 / 150), 0, -150, -1);
          main = add(this.add.image(0, 0, 'b_ferrisBase').setScale(S).setOrigin(base.ax / base.w, base.ay / base.h), 0, 0, 0);
          parts.ferris = { wheel: parts[0].obj, cabins };
          topY = -262;
        } else if (kind === 'carousel') {
          const c = this.artInfo.carousel;
          main = add(this.add.sprite(0, 0, 'carousel', 'f0').setScale(S).setOrigin(c.ax / c.w, c.ay / c.h), 0, 0, 0);
          main.play('carousel_spin');
          topY = -c.ay + 20;
        } else {
          const art = this.artInfo[kind];
          main = add(this.add.image(0, 0, 'b_' + kind).setScale(S).setOrigin(art.ax / art.w, art.ay / art.h), 0, 0, 0);
          topY = -art.ay + 8;
        }
        main.setInteractive({ useHandCursor: true });
        main.vertexId = v.id;
        if (builder) this.input.setDraggable(main);

        const restricted = v.accessLevel === 'staff';
        const statusText = v.status && v.status !== 'open' ? ` · ${v.status === 'maintenance' ? 'Maintenance' : 'Closed'}` : '';
        const label = this.add.text(0, 0, `${v.id}  ${v.name}${restricted ? ' · Staff only' : ''}${statusText}`, {
          fontFamily: 'Fredoka, "Trebuchet MS", sans-serif', fontSize: '13px', fontStyle: 'bold',
          color: restricted ? '#12385c' : '#4b3489', backgroundColor: restricted ? '#d6ebfc' : '#fff7e8',
          padding: { x: 8, y: 3 }, resolution: 2 }).setOrigin(0.5, 1);
        const L = { v, kind, main, parts, label, topY };
        this.locs.set(v.id, L);
        this.placeLocation(v.id, v.x, v.y);
        main.on('pointerover', () => { if (!this.dragState) main.setScale(S * 1.04); label.setScale(1.08); });
        main.on('pointerout', () => { main.setScale(S); label.setScale(1); });
      }
    }

    placeLocation(id, x, y) {
      const L = this.locs.get(id);
      if (!L) return;
      for (const p of L.parts) p.obj.setPosition(x + p.dx, y + p.dy).setDepth(y + p.depthOff);
      L.label.setPosition(x, y + L.topY).setDepth(20000 + y);
      L.x = x; L.y = y;
    }

    buildDecorations() {
      this.worldObjs.forEach((o) => o.destroy());
      this.worldObjs = [];
      const rnd = mulberry32(508);
      const vs = this.graph.vertices, es = this.graph.edges;
      const seg = es.map((e) => [this.vById.get(e.source), this.vById.get(e.destination)]).filter((s) => s[0] && s[1]);
      const placed = [];
      const clear = (x, y, edgeGap, vertexGap, selfGap) =>
        seg.every(([a, b]) => distToSegment(x, y, a.x, a.y, b.x, b.y) > edgeGap)
        && vs.every((v) => Math.hypot(x - v.x, (y - v.y) * 1.3) > vertexGap && !(Math.abs(x - v.x) < 110 && y < v.y + 20 && y > v.y - 230))
        && placed.every((p) => Math.hypot(x - p.x, y - p.y) > selfGap);
      const put = (key, x, y, extra = {}) => {
        const art = this.decorArt[key];
        const img = this.add.image(x, y, key).setScale(S).setOrigin(art.ax / art.w, art.ay / art.h).setDepth(y);
        this.worldObjs.push(img); placed.push({ x, y });
        if (extra.sway && !this.reducedMotion()) {
          this.tweens.add({ targets: img, angle: { from: -1.6, to: 1.6 }, duration: 2200 + rnd() * 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: rnd() * 1500 });
        }
        return img;
      };
      // lamps and benches along the paths
      for (const [a, b] of seg) {
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 150) continue;
        const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
        for (const [t, side, key] of [[0.33, 1, 'lamp'], [0.66, -1, 'lamp'], [0.5, 1, 'bench']]) {
          const x = a.x + (b.x - a.x) * t + nx * side * (key === 'bench' ? 44 : 32), y = a.y + (b.y - a.y) * t + ny * side * (key === 'bench' ? 44 : 32);
          if (clear(x, y, 26, 100, 34)) put(key, x, y);
        }
      }
      // signposts next to each junction
      for (const v of vs) {
        if (this.graph.edges.filter((e) => e.source === v.id || e.destination === v.id).length < 3) continue;
        const x = v.x + 62, y = v.y + 40;
        if (clear(x, y, 24, 60, 30)) put('sign', x, y);
      }
      // trees, flowerbeds and little tents scattered over the grass
      const b = this.bounds;
      const keys = ['tree0', 'tree0', 'tree1', 'tree2', 'tree0', 'flowers', 'tree2', 'tree1', 'flowers', 'tentP', 'tree0', 'tentB'];
      for (let i = 0, tries = 0; i < 95 && tries < 1400; tries++) {
        const x = b.x + 110 + rnd() * (b.width - 220), y = b.y + 150 + rnd() * (b.height - 240);
        const key = keys[i % keys.length];
        if (!clear(x, y, key.startsWith('tree') ? 44 : 50, 130, key.startsWith('tent') ? 80 : 46)) continue;
        put(key, x, y, { sway: key.startsWith('tree') });
        i++;
      }
      // crates outside storage locations
      for (const v of vs.filter((q) => q.category === 'Storage')) {
        for (const [dx, dy] of [[-120, 10], [-104, 22]]) { const x = v.x + dx, y = v.y + dy; if (clear(x, y, 22, 0, 10)) { const im = this.add.image(x, y, 'crate').setScale(S).setDepth(y); this.worldObjs.push(im); } }
      }
      if (this.minimap) this.minimap.ignore(this.worldObjs.filter((o) => o.texture && /lamp|sign|bench|flowers/.test(o.texture.key)));
    }

    /** Paths are drawn from the EDGES of the graph. Closed paths get barriers; staff-only paths are tinted blue. */
    drawPaths() {
      const g = this.pathG.clear();
      this.pathObjs.forEach((o) => o.destroy());
      this.pathObjs = [];
      const showDistances = this.opts.mode === 'builder' || this.opts.showDistances !== false;
      const pos = (id) => { const L = this.locs.get(id); return L ? { x: L.x, y: L.y } : this.vById.get(id); };
      const segs = [];
      for (const e of this.graph.edges) {
        const a = pos(e.source), b = pos(e.destination);
        if (!a || !b) continue;
        segs.push({ e, a, b });
      }
      const line = (a, b, w, col, alpha = 1) => { g.lineStyle(w, col, alpha).lineBetween(a.x, a.y, b.x, b.y); g.fillStyle(col, alpha).fillCircle(a.x, a.y, w / 2).fillCircle(b.x, b.y, w / 2); };
      const sh = this.pathShadeG.clear(); // same shape as the paths, used to darken them slightly at night
      for (const { a, b } of segs) { sh.lineStyle(PATH_W + 8, NIGHT.groundColor, 1).lineBetween(a.x, a.y, b.x, b.y); sh.fillStyle(NIGHT.groundColor, 1).fillCircle(a.x, a.y, (PATH_W + 8) / 2).fillCircle(b.x, b.y, (PATH_W + 8) / 2); }
      for (const v of this.graph.vertices) { const p = pos(v.id); if (p) sh.fillStyle(NIGHT.groundColor, 1).fillEllipse(p.x, p.y + 4, 92, 52); }
      for (const { a, b } of segs) line(a, b, PATH_W + 8, 0xd8c3a0);           // borders first
      for (const v of this.graph.vertices) { const p = pos(v.id); g.fillStyle(0xd8c3a0).fillEllipse(p.x, p.y + 4, 92, 52); }
      for (const { e, a, b } of segs) line(a, b, PATH_W, e.accessLevel === 'staff' ? 0xdfe3f3 : 0xf6ead3);
      for (const v of this.graph.vertices) { const p = pos(v.id); g.fillStyle(0xf6ead3).fillEllipse(p.x, p.y + 4, 84, 44); }
      // cobblestone texture + centre dashes
      for (const { e, a, b } of segs) {
        const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
        g.fillStyle(e.accessLevel === 'staff' ? 0xc7cce6 : 0xe6d3b2, 0.9);
        for (let d = 28; d < len - 28; d += 26) {
          g.fillEllipse(a.x + ux * d - uy * 9, a.y + uy * d + ux * 9, 9, 5);
          g.fillEllipse(a.x + ux * (d + 13) + uy * 9, a.y + uy * (d + 13) - ux * 9, 9, 5);
        }
        if (e.status === 'closed') {
          g.lineStyle(PATH_W - 6, 0xb4233f, 0.28).lineBetween(a.x, a.y, b.x, b.y);
          for (let d = 20; d < len - 20; d += 30) g.lineStyle(4, 0xb4233f, 0.8).lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * (d + 14), a.y + uy * (d + 14));
          for (const t of [0.35, 0.65]) {
            const im = this.add.image(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 'barrier').setScale(S).setOrigin(0.5, 0.88);
            im.setDepth(im.y); this.pathObjs.push(im);
          }
        }
        if (showDistances) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const t = this.add.text(mx, my, `${e.weight} m`, {
            fontFamily: 'Nunito, "Segoe UI", sans-serif', fontSize: '11px', fontStyle: 'bold',
            color: e.status === 'closed' ? '#b4233f' : (e.accessLevel === 'staff' ? '#2f6fa8' : '#7a6150'),
            backgroundColor: '#ffffffd9', padding: { x: 5, y: 1 }, resolution: 2 }).setOrigin(0.5).setDepth(-700);
          t.edge = e; this.pathObjs.push(t);
          if (this.minimap) this.minimap.ignore(t);
        }
      }
    }

    /** Glowing route with moving dots (redrawn every frame by update()). */
    drawRoute(time = 0) {
      const g = this.routeG.clear();
      if (!this.route || this.route.length < 2) return;
      const pts = this.route.map((id) => this.locs.get(id)).filter(Boolean).map((L) => ({ x: L.x, y: L.y }));
      if (pts.length < 2) return;
      g.lineStyle(26, 0xf08cb0, 0.32);
      for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      g.lineStyle(8, 0xf08cb0, 0.85);
      for (let i = 0; i < pts.length - 1; i++) g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      g.fillStyle(0xf08cb0, 0.85); pts.forEach((p) => g.fillCircle(p.x, p.y, 7));
      // marching dots show the walking direction
      const offset = this.reducedMotion() ? 0 : (time / 25) % 24;
      g.fillStyle(0xffffff, 1);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
        for (let d = offset; d < len; d += 24) g.fillCircle(a.x + (b.x - a.x) * d / len, a.y + (b.y - a.y) * d / len, 2.6);
      }
    }

    drawMarks() {
      const g = this.markG.clear();
      if (this.selectedId && this.locs.has(this.selectedId)) {
        const L = this.locs.get(this.selectedId);
        g.lineStyle(4, 0x6f4fb8, 0.85).strokeEllipse(L.x, L.y + 4, 110, 56);
        g.fillStyle(0x6f4fb8, 0.12).fillEllipse(L.x, L.y + 4, 110, 56);
      }
      if (this.connectFrom && this.locs.has(this.connectFrom)) {
        const L = this.locs.get(this.connectFrom);
        g.lineStyle(4, 0x2f8f6b, 0.9).strokeEllipse(L.x, L.y + 4, 116, 60);
        if (this.pointerWorld) g.lineStyle(5, 0x2f8f6b, 0.7).lineBetween(L.x, L.y, this.pointerWorld.x, this.pointerWorld.y);
      }
      if (this.selectedEdge) {
        const e = this.selectedEdge, a = this.locs.get(e.source), b = this.locs.get(e.destination);
        if (a && b) g.lineStyle(PATH_W + 14, 0x6f4fb8, 0.35).lineBetween(a.x, a.y, b.x, b.y);
      }
      if (this.destPin) { this.tweens.killTweensOf(this.destPin); this.destPin.destroy(); this.destPin = null; }
      if (this.route && this.route.length > 1) {
        const L = this.locs.get(this.route[this.route.length - 1]);
        if (L) {
          this.destPin = this.add.image(L.x, L.y + L.topY - 30, 'pin').setOrigin(0.5, 1).setDepth(30000);
          if (!this.reducedMotion()) this.tweens.add({ targets: this.destPin, y: '-=10', duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
      }
    }

    placeSky() {
      const b = this.bounds;
      this.clouds.forEach((c, i) => c.setPosition(b.x + (i / this.clouds.length) * b.width, b.y + 90 + (i % 3) * 120 + i * 30));
      this.balloons.forEach((bl) => this.resetBalloon(bl, true));
    }
    resetBalloon(bl, anywhere) {
      const b = this.bounds;
      bl.setPosition(b.x + 150 + Math.random() * (b.width - 300), anywhere ? b.y + Math.random() * b.height : b.bottom + 40);
      bl.speed = 14 + Math.random() * 16; bl.phase = Math.random() * 6;
    }

    // ───────────────────────── NPC visitors ─────────────────────────
    usableEdgesFrom(id, staffNpc) {
      return this.graph.edges.filter((e) => (e.source === id || e.destination === id) && e.status === 'open'
        && (staffNpc || e.accessLevel === 'public')).map((e) => ({ to: e.source === id ? e.destination : e.source, e }))
        .filter(({ to }) => { const v = this.vById.get(to); return v && (staffNpc || v.accessLevel === 'public'); });
    }

    spawnNpcs() {
      const wanted = this.opts.npcs ? Math.min(14, 4 + this.graph.vertices.length) : 0;
      const publicVs = this.graph.vertices.filter((v) => v.accessLevel === 'public');
      if (!publicVs.length) return;
      // keep existing NPCs (no popping) but drop those standing on deleted vertices
      this.npcs = this.npcs.filter((n) => { const ok = this.vById.has(n.from) && this.vById.has(n.to); if (!ok) { n.sprite.destroy(); } return ok; });
      const rnd = mulberry32(this.npcs.length + 77);
      while (this.npcs.length < wanted) {
        const i = this.npcs.length;
        const staffNpc = i % 6 === 5;
        const av = A.AVATARS[(i * 5 + 1) % A.AVATARS.length].key;
        const key = this.ensureCharacter(av, staffNpc, false);
        const start = publicVs[Math.floor(rnd() * publicVs.length)];
        const sprite = this.add.sprite(start.x, start.y, key, 'down_idle0').setOrigin(0.5, 0.94).setScale(S * (0.82 + rnd() * 0.12));
        this.npcs.push({ sprite, key, staff: staffNpc, from: start.id, to: start.id, t: 1, len: 1, wait: rnd() * 3,
          speed: 26 + rnd() * 20, offset: (rnd() - 0.5) * 22, prev: null });
      }
      if (this.minimap) this.minimap.ignore(this.npcs.map((n) => n.sprite));
      this.applyNightTint();
    }

    updateNpcs(dt) {
      if (this.reducedMotion() || !this.opts.npcs) return;
      for (const n of this.npcs) {
        if (n.wait > 0) { n.wait -= dt; if (n.wait <= 0) this.pickNpcTarget(n); continue; }
        const a = this.locs.get(n.from), b = this.locs.get(n.to);
        if (!a || !b) { n.wait = 1; continue; }
        n.t += (n.speed * dt) / n.len;
        if (n.t >= 1) {
          n.t = 1; n.prev = n.from; n.from = n.to;
          this.animate(n.sprite, n.key, false, n.dir || 'down');
          n.wait = Math.random() < 0.35 ? 1 + Math.random() * 3 : 0.05;
        }
        const len = Math.max(1, n.len), nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
        const x = a.x + (b.x - a.x) * n.t + nx * n.offset, y = a.y + (b.y - a.y) * n.t + ny * n.offset + 6;
        n.sprite.setPosition(x, y).setDepth(y);
      }
    }

    pickNpcTarget(n) {
      const opts = this.usableEdgesFrom(n.from, n.staff);
      if (!opts.length) { n.wait = 2; return; }
      let choice = opts.filter((o) => o.to !== n.prev);
      if (!choice.length) choice = opts;
      const pick = choice[Math.floor(Math.random() * choice.length)];
      const a = this.locs.get(n.from), b = this.locs.get(pick.to);
      if (!a || !b) { n.wait = 2; return; }
      n.to = pick.to; n.t = 0; n.len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const dx = b.x - a.x, dy = b.y - a.y;
      n.dir = Math.abs(dx) > Math.abs(dy) * 1.1 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      this.animate(n.sprite, n.key, true, n.dir);
    }

    // ───────────────────────── camera ─────────────────────────
    setupCameraInput() {
      const cam = this.cameras.main;
      this.input.on('wheel', (pointer, over, dx, dy) => {
        if (this.inMinimap(pointer)) return;
        this.zoomAt(cam.zoom * (dy > 0 ? 0.88 : 1.14), pointer.x, pointer.y);
      });
      this.input.on('pointerdown', (pointer) => {
        if (this.inMinimap(pointer)) { const p = this.minimap.getWorldPoint(pointer.x, pointer.y); this.setFollow(false); cam.pan(p.x, p.y, 350, 'Sine.easeInOut'); return; }
        this.panStart = { x: pointer.x, y: pointer.y, sx: cam.scrollX, sy: cam.scrollY, moved: false };
      });
      this.input.on('pointermove', (pointer) => {
        this.pointerWorld = pointer.positionToCamera(cam);
        if (this.connectFrom) this.drawMarks();
        const p1 = this.input.pointer1, p2 = this.input.pointer2;
        if (p1 && p2 && p1.isDown && p2.isDown) { // pinch zoom (touch)
          const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          if (this.pinchDist) this.zoomAt(cam.zoom * (d / this.pinchDist), (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
          this.pinchDist = d; if (this.panStart) this.panStart.moved = true;
          return;
        }
        this.pinchDist = null;
        if (!pointer.isDown || !this.panStart || this.dragState) return;
        const dx = pointer.x - this.panStart.x, dy = pointer.y - this.panStart.y;
        if (!this.panStart.moved && Math.hypot(dx, dy) < 6) return;
        if (!this.panStart.moved) { this.panStart.moved = true; this.setFollow(false); }
        cam.setScroll(this.panStart.sx - dx / cam.zoom, this.panStart.sy - dy / cam.zoom);
      });
      this.input.on('pointerup', (pointer, over) => {
        const moved = this.panStart && this.panStart.moved;
        this.panStart = null; this.pinchDist = null;
        if (moved || this.inMinimap(pointer)) return;
        const hit = over.find((o) => o.vertexId);
        const wp = pointer.positionToCamera(cam);
        if (hit) this.onVertexClick(hit.vertexId);
        else this.onEmptyClick(wp.x, wp.y);
      });
      this.input.keyboard && this.input.keyboard.on('keydown', (ev) => {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(tag)) return;
        const step = 60 / cam.zoom;
        if (ev.key === '+' || ev.key === '=') this.zoomBy(1.2);
        else if (ev.key === '-') this.zoomBy(1 / 1.2);
        else if (ev.key === 'ArrowLeft') { this.setFollow(false); cam.scrollX -= step; }
        else if (ev.key === 'ArrowRight') { this.setFollow(false); cam.scrollX += step; }
        else if (ev.key === 'ArrowUp') { this.setFollow(false); cam.scrollY -= step; }
        else if (ev.key === 'ArrowDown') { this.setFollow(false); cam.scrollY += step; }
      });
    }

    /** Zoom so the world point under the screen point (sx, sy) stays still. */
    zoomAt(z, sx, sy) {
      const cam = this.cameras.main;
      const nz = Phaser.Math.Clamp(z, MIN_ZOOM, MAX_ZOOM);
      if (nz === cam.zoom) return;
      const wx = (sx - cam.width / 2) / cam.zoom + cam.scrollX + cam.width / 2;
      const wy = (sy - cam.height / 2) / cam.zoom + cam.scrollY + cam.height / 2;
      cam.setZoom(nz);
      if (!this.follow || !this.player.visible) cam.setScroll(wx - (sx - cam.width / 2) / nz - cam.width / 2, wy - (sy - cam.height / 2) / nz - cam.height / 2);
      if (this.cb.onZoom) this.cb.onZoom(nz);
    }
    zoomBy(f) { const cam = this.cameras.main; this.zoomAt(cam.zoom * f, cam.width / 2, cam.height / 2); }
    getZoom() { return this.cameras.main.zoom; }

    resetCamera() {
      const cam = this.cameras.main, b = this.bounds;
      const vs = this.graph.vertices;
      const cx = vs.length ? (Math.min(...vs.map((v) => v.x)) + Math.max(...vs.map((v) => v.x))) / 2 : b.centerX;
      const cy = vs.length ? (Math.min(...vs.map((v) => v.y)) + Math.max(...vs.map((v) => v.y))) / 2 - 60 : b.centerY;
      const spanX = vs.length ? Math.max(...vs.map((v) => v.x)) - Math.min(...vs.map((v) => v.x)) + 420 : b.width;
      const spanY = vs.length ? Math.max(...vs.map((v) => v.y)) - Math.min(...vs.map((v) => v.y)) + 520 : b.height;
      const z = Phaser.Math.Clamp(Math.min(cam.width / spanX, cam.height / spanY), MIN_ZOOM, 1.2);
      this.setFollow(false);
      cam.zoomTo(z, 400, 'Sine.easeInOut');
      cam.pan(cx, cy, 400, 'Sine.easeInOut');
      if (this.cb.onZoom) this.time.delayedCall(420, () => this.cb.onZoom(cam.zoom));
    }

    setFollow(on) {
      const cam = this.cameras.main;
      const changed = this.follow !== on;
      this.follow = on;
      if (on && this.player.visible) cam.startFollow(this.player, false, 0.09, 0.09, 0, 40);
      else cam.stopFollow();
      if (changed && this.cb.onFollowChange) this.cb.onFollowChange(on);
    }

    focusOn(id, zoom) {
      const L = this.locs.get(id);
      if (!L) return;
      this.setFollow(false);
      const cam = this.cameras.main;
      cam.pan(L.x, L.y - 70, 500, 'Sine.easeInOut');
      if (zoom) cam.zoomTo(zoom, 500, 'Sine.easeInOut');
      if (this.cb.onZoom) this.time.delayedCall(520, () => this.cb.onZoom(cam.zoom));
    }

    // ───────────────────────── mini map ─────────────────────────
    setupMinimap() {
      if (this.opts.minimap === false) return;
      this.minimap = this.cameras.add(0, 0, 210, 140, false, 'mini').setBackgroundColor(0xbfeccf);
      this.miniFrame = this.add.graphics().setDepth(40000);
      this.cameras.main.ignore(this.miniFrame);
      this.minimap.ignore([this.playerLabel, ...this.clouds, ...this.balloons]);
    }
    fitMinimap() {
      if (!this.minimap || !this.bounds) return;
      const b = this.bounds;
      const w = this.miniW || 210, h = Math.round(w * b.height / b.width);
      this.miniH = h;
      this.minimap.setSize(w, h).setZoom(w / b.width);
      this.minimap.centerOn(b.centerX, b.centerY);
      this.positionMinimap();
    }
    positionMinimap() {
      if (!this.minimap) return;
      const pad = 14, w = this.scale.width;
      const top = this.opts.minimapTop || 80;
      this.minimap.setPosition(w - (this.miniW || 210) - pad, top);
      this.minimap.setVisible(this.scale.width > 640 && this.miniVisible !== false);
    }
    inMinimap(pointer) {
      const m = this.minimap;
      return m && m.visible && pointer.x >= m.x && pointer.x <= m.x + m.width && pointer.y >= m.y && pointer.y <= m.y + m.height;
    }
    updateMinimapView() {
      if (!this.minimap) return;
      const g = this.miniFrame.clear(), v = this.cameras.main.worldView;
      g.lineStyle(10, 0x6f4fb8, 1).strokeRect(v.x, v.y, v.width, v.height);
      g.fillStyle(0x6f4fb8, 0.08).fillRect(v.x, v.y, v.width, v.height);
      if (this.player.visible) g.fillStyle(0xf08cb0, 1).fillCircle(this.player.x, this.player.y, 26);
    }
    setMinimapVisible(on) { this.miniVisible = on; this.positionMinimap(); }

    onResize() {
      this.positionMinimap();
      if (this.cb.onZoom) this.cb.onZoom(this.cameras.main.zoom);
    }

    // ───────────────────────── clicks ─────────────────────────
    onVertexClick(id) {
      if (this.opts.mode === 'builder' && this.builderTool === 'remove') { this.select(id); if (this.cb.onRemove) this.cb.onRemove({ type: 'vertex', id }); return; }
      if (this.opts.mode === 'builder' && this.builderTool === 'connect') {
        if (!this.connectFrom) { this.connectFrom = id; this.drawMarks(); if (this.cb.onConnectStart) this.cb.onConnectStart(id); return; }
        const from = this.connectFrom; this.connectFrom = null; this.drawMarks();
        if (from !== id && this.cb.onConnect) this.cb.onConnect(from, id);
        return;
      }
      this.select(id);
      if (this.cb.onSelect) this.cb.onSelect(id);
    }

    onEmptyClick(x, y) {
      if (this.opts.mode === 'builder') {
        if (this.builderTool === 'add') { if (this.cb.onPlace) this.cb.onPlace(Math.round(x), Math.round(y)); return; }
        if (this.builderTool === 'connect') { this.connectFrom = null; this.drawMarks(); return; }
      }
      // clicking near a path selects that edge (builder) or shows its info
      let best = null, bestD = 22;
      for (const e of this.graph.edges) {
        const a = this.locs.get(e.source), b = this.locs.get(e.destination);
        if (!a || !b) continue;
        const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
        if (d < bestD) { bestD = d; best = e; }
      }
      if (best && this.opts.mode === 'builder' && this.builderTool === 'remove') { this.selectEdge(best); if (this.cb.onRemove) this.cb.onRemove({ type: 'edge', edge: best }); return; }
      if (best && this.cb.onEdgeClick) { this.selectEdge(best); this.cb.onEdgeClick(best); return; }
      if (this.selectedId || this.selectedEdge) { this.selectedId = null; this.selectedEdge = null; this.drawMarks(); if (this.cb.onDeselect) this.cb.onDeselect(); }
    }

    select(id) { this.selectedId = id; this.selectedEdge = null; this.drawMarks(); }
    selectEdge(e) { this.selectedEdge = e; this.selectedId = null; this.drawMarks(); }
    clearSelection() { this.selectedId = null; this.selectedEdge = null; this.connectFrom = null; this.drawMarks(); }

    // ───────────────────────── builder (admin) ─────────────────────────
    setupBuilderInput() {
      if (this.opts.mode !== 'builder') return;
      this.input.on('dragstart', (pointer, obj) => {
        if (this.builderTool !== 'select' || !obj.vertexId) return;
        this.dragState = { id: obj.vertexId, ox: this.locs.get(obj.vertexId).x, oy: this.locs.get(obj.vertexId).y };
        this.setFollow(false);
      });
      this.input.on('drag', (pointer, obj, dragX, dragY) => {
        if (!this.dragState || obj.vertexId !== this.dragState.id) return;
        const b = this.bounds, x = Phaser.Math.Clamp(Math.round(dragX), b.x + 120, b.right - 120), y = Phaser.Math.Clamp(Math.round(dragY), b.y + 260, b.bottom - 90);
        this.placeLocation(obj.vertexId, x, y);
        this.drawPaths(); this.drawMarks();
      });
      this.input.on('dragend', (pointer, obj) => {
        if (!this.dragState || obj.vertexId !== this.dragState.id) return;
        const L = this.locs.get(obj.vertexId), st = this.dragState;
        this.dragState = null;
        if (L && (L.x !== st.ox || L.y !== st.oy) && this.cb.onMove) this.cb.onMove(obj.vertexId, L.x, L.y, () => this.placeLocation(obj.vertexId, st.ox, st.oy));
      });
    }
    setTool(tool) { this.builderTool = tool; this.connectFrom = null; this.drawMarks(); }

    // ───────────────────────── player + navigation ─────────────────────────
    setAvatar(avatarKey, staff, name) {
      this.opts.avatar = avatarKey; this.opts.staff = staff;
      if (name !== undefined) { this.opts.name = name; this.playerLabel.setText(name).setVisible(!!name && this.player.visible); }
      this.playerKey = this.ensureCharacter(avatarKey, staff, this.carry);
      this.animate(this.player, this.playerKey, !!(this.walker && !this.walker.done && !this.walker.paused), this.playerDir);
    }
    setCarry(on) {
      this.carry = on;
      this.playerKey = this.ensureCharacter(this.opts.avatar, this.opts.staff, on);
      this.animate(this.player, this.playerKey, !!(this.walker && !this.walker.done && !this.walker.paused), this.playerDir);
    }

    placePlayerAt(id) {
      const L = this.locs.get(id);
      if (!L) return;
      this.player.setVisible(true).setPosition(L.x, L.y + 8);
      this.playerLabel.setVisible(!!this.opts.name);
      this.walker = null;
      this.animate(this.player, this.playerKey, false, 'down');
      this.syncPlayerExtras();
      if (this.follow) this.setFollow(true);
    }

    syncPlayerExtras() {
      const p = this.player;
      p.setDepth(p.y + 1);
      this.playerLabel.setPosition(p.x, p.y - 46).setDepth(31000);
      const r = this.playerRing.clear();
      r.lineStyle(3, 0xf08cb0, 0.9).strokeEllipse(p.x, p.y, 34 + this.ringPulse * 8, 14 + this.ringPulse * 3);
      r.setDepth(p.y - 0.5);
    }

    highlightRoute(ids) { this.route = ids && ids.length > 1 ? [...ids] : null; this.drawRoute(this.time.now); this.drawMarks(); }
    clearRoute() { this.route = null; this.drawRoute(); this.drawMarks(); }

    /**
     * Walk the character along a Dijkstra route.
     * ids: vertex ids in order; metres: edge weights; handlers: { onArrive(id), onDone(id), onStep() }
     */
    walk(ids, metres, handlers = {}) {
      const points = ids.map((id) => { const L = this.locs.get(id); return { id, x: L.x, y: L.y + 8 }; });
      this.walker = new window.FFNav.RouteWalker(points, metres, { speed: this.baseSpeed() });
      this.walkHandlers = handlers;
      this.highlightRoute(ids);
      this.player.setVisible(true); this.playerLabel.setVisible(!!this.opts.name);
      if (this.follow) this.setFollow(true);
      return this.walker;
    }
    baseSpeed() { return 7 * this.speedMult; } // metres per second on screen (sped up for demos)
    setSpeed(mult) { this.speedMult = mult; if (this.walker) this.walker.setSpeed(this.baseSpeed()); }
    pauseWalk() { if (this.walker) { this.walker.pause(); this.animate(this.player, this.playerKey, false, this.playerDir); } }
    resumeWalk() { if (this.walker) this.walker.resume(); }
    /**
     * Cancel navigation. If the character is in the middle of a path, it steps to the nearer end of
     * that path (a real vertex) instead of freezing between two locations. onStop(id) reports that vertex.
     */
    cancelWalk(onStop) {
      const w = this.walker;
      this.clearRoute();
      if (!w || w.done) { this.walker = null; this.animate(this.player, this.playerKey, false, this.playerDir); if (onStop) onStop(w ? w.lastVertex() : null); return; }
      const a = w.points[w.seg], b = w.points[w.seg + 1];
      const back = w.metres[w.seg] * w.t, ahead = w.metres[w.seg] - back;
      const target = (!a.id || ahead <= back) ? b : a;
      const metres = Math.max(0.001, target === b ? ahead : back);
      if (w.t === 0 && a.id) { this.walker = null; this.animate(this.player, this.playerKey, false, this.playerDir); if (onStop) onStop(a.id); return; }
      const here = w.position();
      this.walker = new window.FFNav.RouteWalker([{ id: null, x: here.x, y: here.y }, { ...target }], [metres], { speed: this.baseSpeed() });
      this.walkHandlers = { onDone: (id) => { if (onStop) onStop(id); } };
    }

    /** Dim every building except the given ids (category filter). null = show all. */
    setHighlight(ids) {
      for (const [id, L] of this.locs) {
        const on = !ids || ids.has(id);
        L.parts.forEach((p) => p.obj.setAlpha(on ? 1 : 0.35));
        L.label.setAlpha(on ? 1 : 0.4);
      }
    }
    skipWalk() { if (this.walker) this.handleWalkEvents(this.walker.skip()); }

    /** Map positions for a route continuation (used when re-routing). */
    routePoints(ids) { return ids.map((id) => { const L = this.locs.get(id); return { id, x: L.x, y: L.y + 8 }; }); }

    handleWalkEvents(events) {
      const h = this.walkHandlers || {};
      for (const ev of events) {
        if (ev.type === 'arrive' && h.onArrive) h.onArrive(ev.id);
        if (ev.type === 'done') {
          const p = this.walker.position(); this.player.setPosition(p.x, p.y);
          this.animate(this.player, this.playerKey, false, 'down');
          this.syncPlayerExtras();
          const done = h.onDone; this.walker = null;
          if (done) done(ev.id);
        }
      }
    }

    reducedMotion() { return !!(window.FF && FF.settings && FF.settings.reducedMotion); }

    // ───────────────────────── night mode ─────────────────────────
    /** Night lights: lamps, building doors and signs, Ferris wheel, carousel, stars. Rebuilt with the world. */
    buildGlows() {
      this.glows.forEach((g) => g.img.destroy());
      this.glows = [];
      const add = (x, y, tint, sx, sy, base, twinkle = 0) => {
        const img = this.add.image(x, y, 'glow').setTint(tint).setScale(sx, sy).setBlendMode(Phaser.BlendModes.ADD).setAlpha(base);
        this.glowLayer.add(img); const g = { img, base, twinkle, phase: Math.random() * 6 }; this.glows.push(g); return g;
      };
      for (const o of this.worldObjs) {
        if (!o.texture) continue;
        if (o.texture.key === 'lamp') { add(o.x, o.y - 66, 0xffe9a8, ...NIGHT.lampHead); add(o.x, o.y, 0xffd27a, ...NIGHT.lampPool); }
        if (o.texture.key === 'sign') add(o.x, o.y - 30, 0xf08cb0, ...NIGHT.post);
      }
      for (const L of this.locs.values()) {
        const closed = L.v.status && L.v.status !== 'open';
        const [dx, dy, da] = NIGHT.door, [sx, sy, sa] = NIGHT.sign;
        add(L.x, L.y - 24, closed ? 0x8a83a3 : 0xffd9a0, dx, dy, closed ? da * 0.4 : da);                       // light from the door
        add(L.x, L.y + L.topY + 34, closed ? 0x8a83a3 : 0xf6a6c8, sx, sy, closed ? sa * 0.4 : sa, closed ? 0 : 0.25); // sign / roof lights
        if (L.kind === 'ferris') { const g = add(L.x, L.y - 150, 0xc9b6ee, ...NIGHT.ferris); g.follow = L.parts.ferris.wheel; L.ferrisLights = []; for (let i = 0; i < 8; i++) L.ferrisLights.push(add(L.x, L.y, [0xffd66b, 0xf08cb0, 0xb9ecd6, 0xa8d3f6][i % 4], ...NIGHT.ferrisCabin, 0.4)); }
        if (L.kind === 'carousel') add(L.x, L.y - 70, 0xffd66b, ...NIGHT.carousel, 0.3);
      }
      const b = this.bounds, rnd = mulberry32(42);
      for (let i = 0; i < 40; i++) add(b.x + rnd() * b.width, b.y + 20 + rnd() * 260, 0xffffff, 0.06 + rnd() * 0.06, 0.06 + rnd() * 0.06, 0.9, 0.8); // stars
      this.playerGlow = add(0, 0, 0xfff1d0, ...NIGHT.playerGlow);
    }

    /** Smoothly switch between day (false) and night (true). */
    setNight(on, animate = true) {
      const target = on ? 1 : 0;
      this.tweens.killTweensOf(this);
      const apply = () => {
        if (this.nightLayer) this.nightLayer.setVisible(this.nightT > 0).setAlpha(this.nightT * NIGHT.groundAlpha);
        this.pathShadeG.setAlpha(this.nightT * NIGHT.pathShade);
        this.applyNightTint();
        this.glowLayer.setAlpha(this.nightT);
        this.cameras.main.setBackgroundColor(this.nightT > 0.5 ? '#2a2358' : '#bfeccf');
      };
      if (!animate || this.reducedMotion()) { this.nightT = target; apply(); return; }
      this.tweens.add({ targets: this, nightT: target, duration: 1400, ease: 'Sine.easeInOut', onUpdate: apply, onComplete: apply });
    }
    isNight() { return this.nightT > 0.5; }

    /** Moonlight tint for buildings, decorations, visitors and the player (labels, route and glows stay bright). */
    applyNightTint() {
      const t = this.nightT || 0;
      const obj = lerpColor(0xffffff, NIGHT.objectTint, t);
      const tint = (o, c) => { if (o && o.setTint) { if (c === 0xffffff) o.clearTint(); else o.setTint(c); } };
      for (const L of this.locs.values()) {
        const closed = L.v.status && L.v.status !== 'open';
        const c = closed ? lerpColor(0xb8b2c8, NIGHT.closedTint, t) : obj;
        L.parts.forEach((p) => tint(p.obj, c));
      }
      this.worldObjs.forEach((o) => tint(o, obj));
      this.pathObjs.forEach((o) => { if (o.type === 'Image') tint(o, obj); });
      this.npcs.forEach((n) => tint(n.sprite, obj));
      (this.clouds || []).forEach((o) => tint(o, obj));
      (this.balloons || []).forEach((o) => tint(o, obj));
      tint(this.player, lerpColor(0xffffff, NIGHT.playerTint, t));
    }

    updateGlows(time) {
      if (this.nightT <= 0) return;
      for (const g of this.glows) {
        if (g.follow) g.img.setPosition(g.follow.x, g.follow.y);
        if (g.twinkle) g.img.setAlpha(g.base * (1 - g.twinkle * 0.5 * (1 + Math.sin(time / 380 + g.phase))));
      }
      for (const L of this.locs.values()) {
        if (!L.ferrisLights || !L.parts.ferris) continue;
        L.parts.ferris.cabins.forEach((c, i) => { if (L.ferrisLights[i]) L.ferrisLights[i].img.setPosition(c.x, c.y + 8); });
      }
      if (this.playerGlow) this.playerGlow.img.setPosition(this.player.x, this.player.y - 18).setVisible(this.player.visible);
    }

    // ───────────────────────── speech bubble ─────────────────────────
    makeBubble() {
      this.bubble = this.add.container(0, 0).setDepth(32000).setVisible(false);
      this.bubbleG = this.add.graphics();
      this.bubbleT = this.add.text(0, 0, '', { fontFamily: 'Nunito, "Segoe UI", sans-serif', fontSize: '15px', fontStyle: 'bold',
        color: '#2b2347', align: 'center', wordWrap: { width: 210 }, resolution: 2 }).setOrigin(0.5, 1);
      this.bubble.add([this.bubbleG, this.bubbleT]);
      if (this.minimap) this.minimap.ignore(this.bubble);
    }

    /** Show a speech bubble above the player's character for `ms` milliseconds. */
    say(text, ms = 2800) {
      if (!this.bubble || !this.player.visible) return;
      const t = this.bubbleT.setText(text);
      const w = Math.max(70, t.width + 26), h = t.height + 16;
      t.setPosition(0, -14 - 8);
      const g = this.bubbleG.clear();
      g.fillStyle(0x4b3a6e, 0.25).fillRoundedRect(-w / 2 + 3, -h - 14 + 4, w, h, 14);
      g.fillStyle(0xffffff, 1).fillRoundedRect(-w / 2, -h - 14, w, h, 14);
      g.lineStyle(2.5, 0x4b3a6e, 1).strokeRoundedRect(-w / 2, -h - 14, w, h, 14);
      g.fillStyle(0xffffff, 1).fillTriangle(-9, -15.5, 9, -15.5, 0, -2);
      g.lineStyle(2.5, 0x4b3a6e, 1).lineBetween(-9, -14, 0, -2).lineBetween(9, -14, 0, -2);
      this.tweens.killTweensOf(this.bubble);
      this.bubble.setVisible(true).setAlpha(1).setScale(this.reducedMotion() ? 1 : 0.4);
      if (!this.reducedMotion()) this.tweens.add({ targets: this.bubble, scale: 1, duration: 260, ease: 'Back.easeOut' });
      clearTimeout(this.bubbleTimer);
      this.bubbleTimer = setTimeout(() => {
        if (!this.bubble) return;
        this.tweens.add({ targets: this.bubble, alpha: 0, duration: 300, onComplete: () => this.bubble.setVisible(false) });
      }, ms);
    }

    // ───────────────────────── frame loop ─────────────────────────
    update(time, delta) {
      const dt = Math.min(delta, 100) / 1000;
      this.ringPulse = (Math.sin(time / 300) + 1) / 2;
      // ferris wheel + cabins
      for (const L of this.locs.values()) {
        if (!L.parts.ferris) continue;
        const f = L.parts.ferris;
        if (!this.reducedMotion()) f.wheel.rotation += dt * 0.18;
        const cx = f.wheel.x, cy = f.wheel.y, r = 104;
        f.cabins.forEach((c, i) => { const a = f.wheel.rotation + i * Math.PI / 4; c.setPosition(cx + Math.cos(a) * r, cy + Math.sin(a) * r); });
      }
      // player
      if (this.walker && !this.walker.done) {
        const w = this.walker;
        if (!w.paused) {
          const dir = w.direction();
          const cur = this.player.anims.currentAnim;
          if (dir !== this.playerDir || !cur || cur.key !== `${this.playerKey}_walk_${dir === 'left' || dir === 'right' ? 'side' : dir}`) { this.playerDir = dir; this.animate(this.player, this.playerKey, true, dir); }
          const events = w.update(dt);
          const p = w.position(); this.player.setPosition(p.x, p.y);
          this.stepTimer = (this.stepTimer || 0) + dt;
          if (this.stepTimer > 0.34 / Math.sqrt(this.speedMult)) { this.stepTimer = 0; if (this.walkHandlers && this.walkHandlers.onStep) this.walkHandlers.onStep(); }
          if (events.length) this.handleWalkEvents(events);
        }
      }
      if (this.player.visible) this.syncPlayerExtras();
      if (this.bubble && this.bubble.visible) this.bubble.setPosition(this.player.x, this.player.y - 70);
      this.updateGlows(time);
      if (this.route) this.drawRoute(time);
      this.updateNpcs(dt);
      // clouds drift, balloons float up
      if (this.bounds && !this.reducedMotion()) {
        const b = this.bounds;
        for (const c of this.clouds) { c.x += dt * 9; if (c.x > b.right + 150) c.x = b.x - 150; }
        for (const bl of this.balloons) { bl.y -= dt * bl.speed; bl.x += Math.sin(time / 900 + bl.phase) * 0.25; if (bl.y < b.y - 80) this.resetBalloon(bl, false); }
      }
      this.updateMinimapView();
    }
  }

  /** Creates the Phaser game inside `parent` and resolves with the scene once it is ready. */
  function createFunfairMap(parent, data) {
    return new Promise((resolve, reject) => {
      if (!window.Phaser) { reject(new Error('Phaser did not load. Run "npm install" (or connect to the internet) and refresh.')); return; }
      const callbacks = Object.assign({}, data.callbacks);
      const userReady = callbacks.onReady;
      callbacks.onReady = (scene) => { if (userReady) userReady(scene); resolve(scene); };
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent, backgroundColor: '#bfeccf',
        scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
        render: { antialias: true, roundPixels: false },
        input: { activePointers: 3 },
        banner: false,
      });
      game.scene.add('funfair', FunfairScene, true, Object.assign({}, data, { callbacks }));
      window.addEventListener('beforeunload', () => game.destroy(true));
    });
  }

  window.FunfairScene = FunfairScene;
  window.createFunfairMap = createFunfairMap;
})();
