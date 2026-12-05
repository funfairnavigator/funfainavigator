/*
 * FunFair Navigator - original procedural game art.
 * Every building, character and decoration is drawn with the Canvas 2D API, so the project
 * needs no third-party image assets (nothing to license). Phaser turns these canvases into textures.
 * Everything is drawn at 2x resolution (R) so it stays sharp when the camera zooms in.
 */
(function () {
  const R = 2;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * R); c.height = Math.ceil(h * R);
    const ctx = c.getContext('2d');
    ctx.scale(R, R);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    return { c, ctx };
  }
  function rr(ctx, x, y, w, h, r) { // rounded rectangle path
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function poly(ctx, pts, fill, stroke, lw = 1.5) {
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }
  function shade(hex, amt) { // lighten (amt>0) or darken (amt<0) a #rrggbb colour
    let h = hex.slice(1); if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const n = parseInt(h, 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
    return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  const OUT = '#4b3a6e'; // soft outline colour used everywhere

  /**
   * Isometric helper. World point (u, v, z) -> screen (X, Y) with a 2:1 projection.
   * u grows to the lower-right, v to the lower-left, z is height.
   */
  function isoAt(cx, cy) {
    const P = (u, v, z = 0) => [cx + (u - v), cy + (u + v) * 0.5 - z];
    return {
      P,
      /** Box u∈[-a,a], v∈[-b,b], z∈[z0,z0+h]. Draws the two visible walls and the top. */
      box(ctx, a, b, h, col, z0 = 0, opts = {}) {
        const top = opts.top || shade(col, 0.25), left = opts.left || col, right = opts.right || shade(col, -0.18);
        poly(ctx, [P(-a, b, z0), P(a, b, z0), P(a, b, z0 + h), P(-a, b, z0 + h)], left, OUT);      // front-left wall (v=b)
        poly(ctx, [P(a, -b, z0), P(a, b, z0), P(a, b, z0 + h), P(a, -b, z0 + h)], right, OUT);     // front-right wall (u=a)
        poly(ctx, [P(-a, -b, z0 + h), P(a, -b, z0 + h), P(a, b, z0 + h), P(-a, b, z0 + h)], top, OUT); // roof/top
      },
      /** Quad on the front-left wall (v = b) */
      wallL(ctx, b, u0, u1, z0, z1, fill, stroke = OUT) { poly(ctx, [P(u0, b, z0), P(u1, b, z0), P(u1, b, z1), P(u0, b, z1)], fill, stroke, 1.2); },
      /** Quad on the front-right wall (u = a) */
      wallR(ctx, a, v0, v1, z0, z1, fill, stroke = OUT) { poly(ctx, [P(a, v0, z0), P(a, v1, z0), P(a, v1, z1), P(a, v0, z1)], fill, stroke, 1.2); },
      /** Pyramid roof over u∈[-a,a] v∈[-b,b] starting at height z0 */
      pyramid(ctx, a, b, z0, rh, col) {
        const apex = P(0, 0, z0 + rh);
        poly(ctx, [P(-a, b, z0), P(a, b, z0), apex], col, OUT);
        poly(ctx, [P(a, -b, z0), P(a, b, z0), apex], shade(col, -0.2), OUT);
      },
      /** Gable roof whose ridge runs along u */
      gable(ctx, a, b, z0, rh, col) {
        poly(ctx, [P(-a, b, z0), P(a, b, z0), P(a, 0, z0 + rh), P(-a, 0, z0 + rh)], col, OUT);
        poly(ctx, [P(a, -b, z0), P(a, b, z0), P(a, 0, z0 + rh)], shade(col, -0.25), OUT);
      },
    };
  }

  function shadowEllipse(ctx, x, y, rx, ry, a = 0.18) {
    ctx.save(); ctx.fillStyle = `rgba(43,35,71,${a})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  function stripedAwningL(ctx, I, b, u0, u1, z, drop, cols) { // scalloped awning on the front-left wall
    const n = 6, step = (u1 - u0) / n;
    for (let i = 0; i < n; i++) {
      const a0 = u0 + i * step, a1 = a0 + step;
      poly(ctx, [I.P(a0, b, z), I.P(a1, b, z), I.P(a1, b + drop, z - 10), I.P(a0, b + drop, z - 10)], cols[i % 2], OUT, 1);
      const m = I.P((a0 + a1) / 2, b + drop, z - 10);
      ctx.beginPath(); ctx.fillStyle = cols[i % 2]; ctx.strokeStyle = OUT; ctx.lineWidth = 1;
      const p0 = I.P(a0, b + drop, z - 10), p1 = I.P(a1, b + drop, z - 10);
      ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(m[0], m[1] + 8, p1[0], p1[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  function flag(ctx, x, y, col, h = 22) {
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    poly(ctx, [[x, y - h], [x + 14, y - h + 4], [x, y - h + 9]], col, OUT, 1);
  }
  function signBoard(ctx, x, y, text, bg = '#fff7e8', fg = '#4b3489', w) {
    ctx.font = '700 11px Fredoka, "Trebuchet MS", sans-serif';
    const tw = w || Math.max(70, ctx.measureText(text).width + 18);
    rr(ctx, x - tw / 2, y - 10, tw, 20, 8); ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 1);
  }
  function bulbs(ctx, pts, col = '#ffd66b') {
    for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }
  }

  // ═════════════════════════════ BUILDINGS ═════════════════════════════
  // Each returns { canvas, ax, ay } where (ax, ay) is the door point (in logical px) that sits on the graph vertex.

  function building(w, h, ax, ay, draw) {
    const { c, ctx } = makeCanvas(w, h);
    draw(ctx);
    return { canvas: c, ax, ay, w, h };
  }

  const B = {};

  B.entrance = (cols = { a: '#f08cb0', b: '#6f4fb8', text: 'WELCOME' }) => building(220, 190, 110, 172, (ctx) => {
    shadowEllipse(ctx, 110, 168, 96, 16);
    for (const side of [-1, 1]) {
      const I = isoAt(110 + side * 66, 160);
      I.box(ctx, 12, 12, 104, '#fff7e8');
      for (let z = 8; z < 100; z += 24) I.wallL(ctx, 12, -12, 12, z, z + 12, cols.a);
      I.pyramid(ctx, 13, 13, 104, 22, cols.b);
      const top = I.P(0, 0, 126); flag(ctx, top[0], top[1], side < 0 ? '#ffd66b' : '#b9ecd6');
    }
    // arch sign
    ctx.save(); ctx.lineWidth = 12; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.arc(110, 92, 64, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.lineWidth = 8; ctx.strokeStyle = cols.b; ctx.stroke(); ctx.restore();
    bulbs(ctx, Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.12 + i * 0.095); return [110 + Math.cos(a) * 64, 92 + Math.sin(a) * 64]; }));
    signBoard(ctx, 110, 44, cols.text, '#fff7e8', '#4b3489');
    // ground strip
    poly(ctx, [[60, 164], [160, 164], [170, 172], [50, 172]], '#e9dff5', OUT, 1);
  });
  B.exit = () => B.entrance({ a: '#a8d3f6', b: '#2f6fa8', text: 'EXIT \u00b7 THANK YOU' });

  B.ticket = () => building(170, 170, 85, 156, (ctx) => {
    shadowEllipse(ctx, 85, 150, 66, 14);
    const I = isoAt(85, 132);
    I.box(ctx, 34, 26, 56, '#fde1ec');
    I.wallL(ctx, 26, -22, 18, 22, 46, '#a8d3f6');       // ticket window
    I.wallL(ctx, 26, -22, 18, 22, 26, '#fff7e8');
    I.wallR(ctx, 34, -14, 14, 0, 40, '#b9a3e6');        // side door
    stripedAwningL(ctx, I, 26, -34, 34, 56, 10, ['#f08cb0', '#fff']);
    I.pyramid(ctx, 38, 30, 58, 34, '#6f4fb8');
    const top = I.P(0, 0, 92); flag(ctx, top[0], top[1], '#ffd66b');
    signBoard(ctx, 64, 96, 'TICKETS');
  });

  B.ferrisBase = () => building(260, 140, 130, 128, (ctx) => {
    shadowEllipse(ctx, 130, 118, 112, 18);
    const I = isoAt(130, 104);
    I.box(ctx, 70, 34, 14, '#e9dff5');
    I.box(ctx, 26, 20, 26, '#fde1ec', 14);
    I.wallL(ctx, 20, -12, 12, 14, 34, '#a8d3f6');
    signBoard(ctx, 92, 112, 'FERRIS WHEEL');
  });
  /** The rotating wheel (rim + spokes). Drawn separately so Phaser can spin it. */
  function ferrisWheel() {
    const S = 240, { c, ctx } = makeCanvas(S, S), m = S / 2, r = 104;
    ctx.strokeStyle = '#8b6fd1'; ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; ctx.beginPath(); ctx.moveTo(m, m); ctx.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); ctx.stroke(); }
    ctx.lineWidth = 7; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.arc(m, m, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 4.5; ctx.strokeStyle = '#6f4fb8'; ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#c9b6ee'; ctx.beginPath(); ctx.arc(m, m, r * 0.7, 0, Math.PI * 2); ctx.stroke();
    bulbs(ctx, Array.from({ length: 24 }, (_, i) => [m + Math.cos(i * Math.PI / 12) * r, m + Math.sin(i * Math.PI / 12) * r]));
    ctx.beginPath(); ctx.arc(m, m, 12, 0, Math.PI * 2); ctx.fillStyle = '#f08cb0'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
    return { canvas: c, w: S, h: S };
  }
  function ferrisSupport() { // the A-frame legs in front of the base
    const { c, ctx } = makeCanvas(240, 150);
    ctx.lineWidth = 9; ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(120, 12); ctx.lineTo(62, 146); ctx.moveTo(120, 12); ctx.lineTo(178, 146); ctx.stroke();
    ctx.lineWidth = 6; ctx.strokeStyle = '#b9a3e6'; ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = '#b9a3e6'; ctx.beginPath(); ctx.moveTo(84, 96); ctx.lineTo(156, 96); ctx.stroke();
    return { canvas: c, w: 240, h: 150 };
  }
  function ferrisCabin(col) {
    const { c, ctx } = makeCanvas(26, 30);
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(13, 1); ctx.lineTo(13, 8); ctx.stroke();
    rr(ctx, 2, 7, 22, 20, 7); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
    rr(ctx, 6, 11, 14, 7, 3); ctx.fillStyle = '#fff7e8'; ctx.fill();
    return { canvas: c, w: 26, h: 30 };
  }

  /** Carousel: several frames with the horses moving round and bobbing. */
  function carouselFrames(n = 12) {
    const W = 200, H = 200, { c, ctx } = makeCanvas(W * n, H);
    const horseCols = ['#fff', '#b9ecd6', '#a8d3f6', '#ffd66b', '#fde1ec', '#c9b6ee'];
    for (let f = 0; f < n; f++) {
      ctx.save(); ctx.translate(f * W, 0);
      const cx = 100, by = 160;
      shadowEllipse(ctx, cx, by + 14, 90, 22);
      // platform (cylinder)
      ctx.fillStyle = '#f08cb0'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(cx, by + 6, 80, 26, 0, 0, Math.PI); ctx.lineTo(cx - 80, by - 4); ctx.ellipse(cx, by - 4, 80, 26, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx, by - 4, 80, 26, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff7e8'; ctx.fill(); ctx.stroke();
      // horses + poles sorted back to front
      const items = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6 + f / n) * Math.PI * 2;
        items.push({ a, x: cx + Math.cos(a) * 58, y: by - 4 + Math.sin(a) * 18, col: horseCols[i], bob: Math.sin(a * 2 + f) * 5 });
      }
      items.sort((p, q) => p.y - q.y);
      ctx.fillStyle = '#c9b6ee'; ctx.beginPath(); ctx.rect(cx - 6, by - 92, 12, 88); ctx.fill(); ctx.stroke(); // centre column
      for (const it of items) {
        ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(it.x, it.y); ctx.lineTo(it.x, by - 88); ctx.stroke();
        const hy = it.y - 26 + it.bob, dir = Math.sin(it.a) > 0 ? -1 : 1;
        ctx.save(); ctx.translate(it.x, hy); ctx.scale(dir, 1);
        rr(ctx, -11, -5, 22, 11, 5); ctx.fillStyle = it.col; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.3; ctx.stroke();
        poly(ctx, [[8, -3], [15, -12], [18, -10], [13, 0]], it.col, OUT, 1.3); // neck + head
        ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(-7, 5); ctx.lineTo(-9, 12); ctx.moveTo(6, 5); ctx.lineTo(8, 12); ctx.stroke();
        ctx.restore();
      }
      // conical striped roof
      const ry = by - 92;
      for (let i = 0; i < 12; i++) {
        const a0 = i / 12 * Math.PI, a1 = (i + 1) / 12 * Math.PI;
        poly(ctx, [[cx, ry - 52], [cx + Math.cos(a0) * 88, ry + Math.sin(a0) * 22], [cx + Math.cos(a1) * 88, ry + Math.sin(a1) * 22]], i % 2 ? '#fff' : '#6f4fb8', OUT, 1);
      }
      for (let i = 0; i < 12; i++) { // scallops
        const a = (i + 0.5) / 12 * Math.PI;
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 86, ry + Math.sin(a) * 22 + 3, 7.5, 0, Math.PI); ctx.fillStyle = i % 2 ? '#c9b6ee' : '#f08cb0'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
      }
      bulbs(ctx, Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * Math.PI; return [cx + Math.cos(a) * 86, ry + Math.sin(a) * 22 + 12]; }), f % 2 ? '#ffd66b' : '#fff1b0');
      ctx.beginPath(); ctx.arc(cx, ry - 56, 6, 0, Math.PI * 2); ctx.fillStyle = '#ffd66b'; ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke();
      flag(ctx, cx, ry - 60, '#f08cb0', 16);
      ctx.restore();
    }
    return { canvas: c, w: W, h: H, frames: n, ax: 100, ay: 192 };
  }

  B.gameBooth = () => building(190, 180, 95, 166, (ctx) => {
    shadowEllipse(ctx, 95, 160, 78, 15);
    const I = isoAt(95, 140);
    I.box(ctx, 42, 24, 58, '#fff7e8');
    I.wallL(ctx, 24, -38, 38, 6, 26, '#f08cb0');           // counter front
    I.wallL(ctx, 24, -38, 38, 26, 52, '#3d3560');          // open booth (dark interior)
    // prizes on the shelf
    const prize = (u, col) => { const p = I.P(u, 24, 34); ctx.beginPath(); ctx.arc(p[0], p[1] - 4, 5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); ctx.beginPath(); ctx.arc(p[0] - 4, p[1] - 9, 2.4, 0, 7); ctx.arc(p[0] + 4, p[1] - 9, 2.4, 0, 7); ctx.fill(); };
    [-28, -14, 0, 14, 28].forEach((u, i) => prize(u, ['#d9a066', '#f08cb0', '#a8d3f6', '#ffd66b', '#b9ecd6'][i]));
    I.wallR(ctx, 42, -24, 24, 0, 58, '#c9b6ee');
    for (let v = -18; v < 24; v += 12) I.wallR(ctx, 42, v, v + 6, 0, 58, '#e4d9fa');
    stripedAwningL(ctx, I, 24, -46, 46, 64, 12, ['#6f4fb8', '#fff']);
    I.gable(ctx, 44, 26, 66, 26, '#f08cb0');
    signBoard(ctx, 70, 98, '\u2605 GAMES \u2605', '#ffd66b', '#4b3489');
  });

  B.food = () => building(250, 200, 125, 184, (ctx) => {
    shadowEllipse(ctx, 125, 176, 110, 20);
    const I = isoAt(125, 150);
    I.box(ctx, 60, 34, 62, '#b9ecd6');
    I.wallL(ctx, 34, -50, 50, 0, 10, '#7fcbab');
    I.wallL(ctx, 34, -46, -6, 20, 46, '#fff7e8'); I.wallL(ctx, 34, 6, 46, 20, 46, '#fff7e8');
    I.wallL(ctx, 34, -46, -6, 30, 34, '#ffd66b', null); I.wallL(ctx, 34, 6, 46, 30, 34, '#ffd66b', null);
    I.wallR(ctx, 60, -26, 26, 14, 44, '#a8d3f6');
    stripedAwningL(ctx, I, 34, -60, 60, 62, 14, ['#ffd66b', '#fff']);
    I.box(ctx, 62, 36, 8, '#fff7e8', 62);
    signBoard(ctx, 100, 70, 'FOOD COURT', '#f08cb0', '#4a1631');
    // popcorn tub on the roof
    const t = I.P(20, 0, 70); rr(ctx, t[0] - 9, t[1] - 22, 18, 22, 3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke();
    ctx.fillStyle = '#f08cb0'; ctx.fillRect(t[0] - 3, t[1] - 22, 6, 22);
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(t[0] - 8 + i * 4, t[1] - 24 - (i % 2) * 3, 4, 0, 7); ctx.fillStyle = '#fff1b0'; ctx.fill(); ctx.stroke(); }
    // outdoor table with umbrella
    const tb = (x, y, col) => { shadowEllipse(ctx, x, y + 3, 14, 5); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y - 8, 11, 5, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 34); ctx.stroke(); poly(ctx, [[x - 18, y - 30], [x, y - 42], [x + 18, y - 30]], col, OUT); };
    tb(30, 186, '#f08cb0'); tb(222, 160, '#a8d3f6');
  });

  B.shop = () => building(190, 190, 95, 176, (ctx) => {
    shadowEllipse(ctx, 95, 170, 80, 16);
    const I = isoAt(95, 146);
    I.box(ctx, 40, 28, 60, '#fde1ec');
    I.wallL(ctx, 28, -34, -4, 10, 44, '#a8d3f6');             // display window
    I.wallL(ctx, 28, 6, 26, 0, 40, '#6f4fb8');                // door
    I.wallR(ctx, 40, -20, 20, 18, 42, '#a8d3f6');
    stripedAwningL(ctx, I, 28, -40, 40, 56, 10, ['#b9ecd6', '#fff']);
    I.gable(ctx, 44, 32, 60, 34, '#a8d3f6');
    const p = I.P(-18, 28, 24); ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fillStyle = '#ffd66b'; ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke(); // souvenir in window
    signBoard(ctx, 70, 92, 'SOUVENIRS', '#fff7e8', '#2f6fa8');
  });

  B.warehouse = () => building(270, 210, 135, 196, (ctx) => {
    shadowEllipse(ctx, 135, 188, 122, 22);
    const I = isoAt(135, 160);
    I.box(ctx, 70, 40, 74, '#c9cfe0', 0, { top: '#e7eaf3', right: '#aab2c8' });
    for (let u = -66; u < 70; u += 9) I.wallL(ctx, 40, u, u + 1.5, 2, 72, '#aab2c8', null);   // corrugated lines
    I.wallL(ctx, 40, -34, 30, 0, 50, '#8a93ad'); for (let z = 6; z < 50; z += 7) I.wallL(ctx, 40, -34, 30, z, z + 1.2, '#6e7794', null); // roll-up door
    I.wallR(ctx, 70, -28, -6, 0, 38, '#6f4fb8');
    I.gable(ctx, 74, 44, 74, 30, '#7d86a3');
    signBoard(ctx, 100, 112, 'STAFF ONLY', '#ffe9d6', '#c2410c');
    // crates outside
    const crate = (x, y) => { const C = isoAt(x, y); C.box(ctx, 9, 9, 16, '#d9a066'); C.wallL(ctx, 9, -9, 9, 7, 9, '#b07d44', null); };
    crate(222, 182); crate(240, 172); crate(231, 168 - 2); crate(36, 190);
  });

  B.firstAid = () => building(180, 180, 90, 166, (ctx) => {
    shadowEllipse(ctx, 90, 160, 72, 15);
    const I = isoAt(90, 138);
    I.box(ctx, 38, 28, 56, '#ffffff');
    I.wallL(ctx, 28, -32, 32, 0, 8, '#b9ecd6');
    I.wallL(ctx, 28, -4, 18, 0, 38, '#a8d3f6');               // door
    I.wallL(ctx, 28, -28, -12, 20, 36, '#e3f1ff');
    I.wallR(ctx, 38, -18, 18, 18, 38, '#e3f1ff');
    I.pyramid(ctx, 40, 30, 56, 22, '#2f8f6b');
    // green first-aid cross sign (ISO 7010 style: white cross on green)
    const s = I.P(-4, 28, 48); rr(ctx, s[0] - 13, s[1] - 13, 26, 26, 6); ctx.fillStyle = '#2f8f6b'; ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(s[0] - 3.5, s[1] - 9, 7, 18); ctx.fillRect(s[0] - 9, s[1] - 3.5, 18, 7);
  });

  B.haunted = () => building(190, 230, 95, 216, (ctx) => {
    shadowEllipse(ctx, 95, 210, 78, 16);
    const I = isoAt(95, 190);
    I.box(ctx, 38, 28, 80, '#5b4a86', 0, { top: '#6f5d9c', right: '#463870' });
    I.wallL(ctx, 28, -6, 18, 0, 36, '#2b2347');
    for (const [u, z] of [[-28, 50], [-12, 50], [8, 56], [24, 56]]) I.wallL(ctx, 28, u, u + 8, z, z + 14, '#ffd66b');
    I.wallR(ctx, 38, -10, 6, 48, 62, '#b9ecd6');
    I.pyramid(ctx, 42, 32, 80, 64, '#2b2347');
    const t = I.P(0, 0, 144); flag(ctx, t[0], t[1], '#b9ecd6', 18);
    // little ghost
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.arc(160, 120, 11, Math.PI, 0); ctx.lineTo(171, 140); ctx.lineTo(166, 136); ctx.lineTo(160, 140); ctx.lineTo(154, 136); ctx.lineTo(149, 140); ctx.closePath(); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(156, 120, 1.8, 0, 7); ctx.arc(164, 120, 1.8, 0, 7); ctx.fill();
    signBoard(ctx, 66, 150, 'BOO!', '#2b2347', '#b9ecd6');
  });

  B.circusTent = (col = '#f08cb0') => building(190, 190, 95, 176, (ctx) => {
    shadowEllipse(ctx, 95, 170, 80, 18);
    const cx = 95, by = 160;
    ctx.fillStyle = '#fff7e8'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(cx, by, 70, 20, 0, 0, Math.PI); ctx.lineTo(cx - 70, by - 40); ctx.ellipse(cx, by - 40, 70, 20, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 7; i++) { const x0 = cx - 70 + i * 20; if (i % 2) poly(ctx, [[x0, by - 40 + Math.abs(x0 - cx) * 0], [x0 + 20, by - 40], [x0 + 20, by - 2], [x0, by - 2]], col, null); }
    poly(ctx, [[cx - 14, by + 19], [cx, by - 26], [cx + 14, by + 19]], '#3d3560', OUT); // door flap
    for (let i = 0; i < 10; i++) { const a0 = i / 10 * Math.PI, a1 = (i + 1) / 10 * Math.PI;
      poly(ctx, [[cx, by - 120], [cx + Math.cos(a0) * 76, by - 40 + Math.sin(a0) * 20], [cx + Math.cos(a1) * 76, by - 40 + Math.sin(a1) * 20]], i % 2 ? '#fff' : col, OUT, 1); }
    flag(ctx, cx, by - 120, '#ffd66b');
  });

  B.foodCart = () => building(150, 150, 75, 136, (ctx) => {
    shadowEllipse(ctx, 75, 130, 58, 12);
    const I = isoAt(75, 112);
    I.box(ctx, 30, 18, 34, '#ffd66b', 6);
    for (const [x, y] of [I.P(-24, 18, 0), I.P(24, 18, 0)]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = '#6f4fb8'; ctx.fill(); ctx.strokeStyle = OUT; ctx.stroke(); }
    ctx.strokeStyle = OUT; ctx.lineWidth = 2; const p1 = I.P(-26, 18, 40), p2 = I.P(-26, 18, 74); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
    const q1 = I.P(26, -14, 40), q2 = I.P(26, -14, 74); ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.stroke();
    stripedAwningL(ctx, I, 18, -34, 34, 78, 8, ['#f08cb0', '#fff']);
    I.box(ctx, 34, 22, 4, '#f08cb0', 76);
  });

  B.kiosk = () => building(150, 160, 75, 146, (ctx) => {
    shadowEllipse(ctx, 75, 140, 58, 12);
    const I = isoAt(75, 124);
    I.box(ctx, 26, 22, 46, '#e4d9fa');
    I.wallL(ctx, 22, -20, 20, 16, 38, '#a8d3f6');
    I.wallL(ctx, 22, -22, 22, 0, 16, '#b9ecd6');
    I.pyramid(ctx, 30, 26, 46, 28, '#f08cb0');
  });

  B.facility = () => building(160, 160, 80, 146, (ctx) => {
    shadowEllipse(ctx, 80, 140, 62, 13);
    const I = isoAt(80, 122);
    I.box(ctx, 32, 24, 46, '#fff7e8');
    I.wallL(ctx, 24, -6, 14, 0, 32, '#6f4fb8');
    I.wallL(ctx, 24, -26, -12, 18, 32, '#a8d3f6');
    I.wallR(ctx, 32, -12, 8, 18, 32, '#a8d3f6');
    I.gable(ctx, 36, 28, 46, 24, '#b9a3e6');
  });

  B.shed = () => building(170, 160, 85, 146, (ctx) => {
    shadowEllipse(ctx, 85, 140, 68, 13);
    const I = isoAt(85, 122);
    I.box(ctx, 36, 24, 44, '#c9cfe0', 0, { right: '#aab2c8' });
    I.wallL(ctx, 24, -20, 16, 0, 34, '#8a93ad');
    I.gable(ctx, 40, 28, 44, 20, '#7d86a3');
  });

  B.aidTent = () => building(160, 150, 80, 136, (ctx) => {
    shadowEllipse(ctx, 80, 130, 62, 12);
    const I = isoAt(80, 116);
    I.box(ctx, 34, 24, 24, '#fff');
    I.gable(ctx, 36, 26, 24, 34, '#b9ecd6');
    const s = I.P(0, 26, 30); ctx.fillStyle = '#2f8f6b'; ctx.fillRect(s[0] - 3, s[1] - 8, 6, 16); ctx.fillRect(s[0] - 8, s[1] - 3, 16, 6);
  });

  /** Picks the right building art from the location name first, then the category. */
  function buildingKind(v) {
    const n = (v.name || '').toLowerCase();
    if (/ferris/.test(n)) return 'ferris';
    if (/carou?sel|merry/.test(n)) return 'carousel';
    if (/haunt|ghost|horror|spook/.test(n)) return 'haunted';
    if (/game|arcade|prize/.test(n)) return 'gameBooth';
    if (/food|cafe|café|snack|restaurant|court/.test(n)) return 'food';
    if (/souvenir|gift/.test(n)) return 'shop';
    if (/warehouse|storage|store ?room|depot/.test(n)) return 'warehouse';
    if (/first aid|medical|clinic/.test(n)) return 'firstAid';
    if (/ticket/.test(n)) return 'ticket';
    if (/exit/.test(n)) return 'exit';
    if (/entrance|gate|welcome/.test(n)) return 'entrance';
    return { Attraction: 'circusTent', Food: 'foodCart', Shop: 'kiosk', Facility: 'facility', Storage: 'shed',
      Safety: 'aidTent', Entrance: 'entrance', Exit: 'exit' }[v.category] || 'facility';
  }

  // ═════════════════════════════ CHARACTERS ═════════════════════════════
  const AVATARS = [
    { key: 'avatar_1', name: 'Mia',   skin: '#f6c9a0', hair: '#4a2c1d', style: 'long',  shirt: '#f08cb0', pants: '#4b3489', shoes: '#2b2347', extra: 'bow',      extraCol: '#ffd66b' },
    { key: 'avatar_2', name: 'Leo',   skin: '#e8b48a', hair: '#1f1a2e', style: 'short', shirt: '#a8d3f6', pants: '#3d3560', shoes: '#6f4fb8', extra: 'cap',      extraCol: '#f08cb0' },
    { key: 'avatar_3', name: 'Aina',  skin: '#c98d5e', hair: '#2b1b14', style: 'hijab', shirt: '#b9ecd6', pants: '#6f4fb8', shoes: '#2b2347', extra: 'hijab',    extraCol: '#c9b6ee' },
    { key: 'avatar_4', name: 'Kai',   skin: '#8d5a3b', hair: '#120e18', style: 'curly', shirt: '#ffd66b', pants: '#2f6fa8', shoes: '#f08cb0', extra: 'backpack', extraCol: '#2f8f6b' },
    { key: 'avatar_5', name: 'Sofia', skin: '#f3d3b8', hair: '#c26a35', style: 'bun',   shirt: '#c9b6ee', pants: '#2b2347', shoes: '#b4233f', extra: 'glasses',  extraCol: '#2b2347' },
    { key: 'avatar_6', name: 'Arjun', skin: '#b07850', hair: '#1a1424', style: 'spiky', shirt: '#7fcbab', pants: '#4b3a6e', shoes: '#ffd66b', extra: 'none',     extraCol: '#fff' },
  ];
  const FW = 64, FH = 96; // one frame (logical px)
  const FRAMES = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3'];
  const DIRS = ['down', 'up', 'side'];

  /** Draws one frame of a person. dir: down|up|side (side faces LEFT; Phaser flips it for right). */
  function drawPerson(ctx, a, dir, frame, opts = {}) {
    const cx = FW / 2, foot = FH - 6;
    const walking = frame.startsWith('walk');
    const ph = walking ? Number(frame.slice(4)) / 4 * Math.PI * 2 : 0;
    const swing = walking ? Math.sin(ph) : 0;
    const bob = walking ? Math.abs(Math.cos(ph)) * 2.2 : (frame === 'idle1' ? 1 : 0);
    const staff = opts.staff, carry = opts.carry;
    const shirt = staff ? '#6f4fb8' : a.shirt;
    shadowEllipse(ctx, cx, foot, 15, 5, 0.22);
    ctx.lineWidth = 1.6; ctx.strokeStyle = OUT;
    const top = foot - 62 - bob; // top of head area

    // legs
    const legW = 7, legH = 20, hipY = foot - legH - 2 - bob * 0.3;
    const leg = (x, lift, col) => { rr(ctx, x - legW / 2, hipY - lift, legW, legH, 3.5); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
      rr(ctx, x - legW / 2 - 1, hipY - lift + legH - 5, legW + 3, 6, 3); ctx.fillStyle = a.shoes; ctx.fill(); ctx.stroke(); };
    if (dir === 'side') { leg(cx + swing * 6, Math.max(0, -swing) * 2, shade(a.pants, -0.15)); leg(cx - swing * 6, Math.max(0, swing) * 2, a.pants); }
    else { leg(cx - 5, Math.max(0, swing) * 3, a.pants); leg(cx + 5, Math.max(0, -swing) * 3, a.pants); }

    // backpack behind body (down view hides it)
    if (a.extra === 'backpack' && dir !== 'down' && !staff) {
      rr(ctx, dir === 'side' ? cx + 4 : cx - 10, top + 30, dir === 'side' ? 9 : 20, 20, 5); ctx.fillStyle = a.extraCol; ctx.fill(); ctx.stroke();
    }
    // body
    const bodyY = top + 27, bodyH = 24, bodyW = dir === 'side' ? 18 : 24;
    rr(ctx, cx - bodyW / 2, bodyY, bodyW, bodyH, 8); ctx.fillStyle = shirt; ctx.fill(); ctx.stroke();
    if (staff) { // staff vest with name badge
      ctx.fillStyle = '#b9ecd6'; rr(ctx, cx - bodyW / 2 + 2, bodyY + 3, bodyW - 4, 6, 3); ctx.fill();
      if (dir === 'down') { rr(ctx, cx + 2, bodyY + 12, 7, 5, 1.5); ctx.fillStyle = '#ffd66b'; ctx.fill(); }
    }
    // arms
    const arm = (x, sw, col) => { ctx.save(); ctx.translate(x, bodyY + 4); ctx.rotate(sw); rr(ctx, -3, 0, 6, 18, 3); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 18, 3.2, 0, 7); ctx.fillStyle = a.skin; ctx.fill(); ctx.stroke(); ctx.restore(); };
    if (carry) {
      // holding a box in front
      if (dir !== 'up') {
        const bx = dir === 'side' ? cx - 18 : cx - 12, by = bodyY + 6;
        const C = isoAt(bx + 12, by + 14);
        C.box(ctx, 9, 9, 13, '#d9a066'); C.wallL(ctx, 9, -9, 9, 5, 7, '#b07d44', null);
        ctx.beginPath(); ctx.arc(bx + 2, by + 12, 3, 0, 7); ctx.arc(bx + 22, by + 12, 3, 0, 7); ctx.fillStyle = a.skin; ctx.fill();
      } else { arm(cx - 13, 0.6, shirt); arm(cx + 13, -0.6, shirt); }
    } else if (dir === 'side') arm(cx - swing * 2, swing * 0.6, shade(shirt, -0.1));
    else { arm(cx - 13, 0.12 + swing * 0.45, shirt); arm(cx + 13, -0.12 - swing * 0.45, shirt); }

    // head
    const hx = cx, hy = top + 15;
    if (a.style === 'hijab' && !(staff && false)) {
      ctx.beginPath(); ctx.ellipse(hx, hy + 2, 15, 16, 0, 0, Math.PI * 2); ctx.fillStyle = a.extraCol; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx - 14, hy + 8); ctx.quadraticCurveTo(hx, hy + 26, hx + 14, hy + 8); ctx.fill();
      if (dir !== 'up') { ctx.beginPath(); ctx.ellipse(dir === 'side' ? hx - 4 : hx, hy + 3, dir === 'side' ? 8 : 10, 10, 0, 0, Math.PI * 2); ctx.fillStyle = a.skin; ctx.fill(); ctx.stroke(); }
    } else {
      // hair behind the head (long styles)
      if (a.style === 'long') { rr(ctx, hx - 14, hy - 8, 28, 30, 10); ctx.fillStyle = a.hair; ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(hx, hy + 2, 13, 0, Math.PI * 2); ctx.fillStyle = a.skin; ctx.fill(); ctx.stroke();
      ctx.fillStyle = a.hair;
      if (dir === 'up') { ctx.beginPath(); ctx.arc(hx, hy + 1, 13.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      else {
        ctx.beginPath();
        if (a.style === 'curly') { for (let i = -2; i <= 2; i++) { ctx.moveTo(hx + i * 5 + 5, hy - 8); ctx.arc(hx + i * 5, hy - 8 + Math.abs(i), 5.5, 0, Math.PI * 2); } }
        else if (a.style === 'spiky') { ctx.moveTo(hx - 13, hy - 1); for (let i = 0; i <= 6; i++) ctx.lineTo(hx - 13 + i * 4.4, hy - (i % 2 ? 16 : 9)); ctx.lineTo(hx + 13, hy - 1); }
        else { ctx.arc(hx, hy + 1, 13.5, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(hx + 12, hy - 1); ctx.quadraticCurveTo(hx, hy - 6, hx - 12, hy - 1); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        if (a.style === 'bun') { ctx.beginPath(); ctx.arc(hx, hy - 14, 6, 0, 7); ctx.fill(); ctx.stroke(); }
      }
      if (a.style === 'bun' && dir === 'up') { ctx.beginPath(); ctx.arc(hx, hy - 12, 6, 0, 7); ctx.fill(); ctx.stroke(); }
    }
    // face
    if (dir === 'down') {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(hx - 4.5, hy + 4, 1.7, 0, 7); ctx.arc(hx + 4.5, hy + 4, 1.7, 0, 7); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(hx, hy + 7, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.fillStyle = 'rgba(240,140,176,.55)'; ctx.beginPath(); ctx.arc(hx - 8, hy + 8, 2.3, 0, 7); ctx.arc(hx + 8, hy + 8, 2.3, 0, 7); ctx.fill();
      if (a.extra === 'glasses') { ctx.strokeStyle = a.extraCol; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(hx - 4.5, hy + 4, 3.6, 0, 7); ctx.moveTo(hx + 8.1, hy + 4); ctx.arc(hx + 4.5, hy + 4, 3.6, 0, 7); ctx.moveTo(hx - 1, hy + 4); ctx.lineTo(hx + 1, hy + 4); ctx.stroke(); }
    } else if (dir === 'side') {
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(hx - 7, hy + 3, 1.7, 0, 7); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(hx - 8, hy + 8, 2, 0.3, 1.7); ctx.stroke();
      if (a.extra === 'glasses') { ctx.strokeStyle = a.extraCol; ctx.beginPath(); ctx.arc(hx - 7, hy + 3, 3.4, 0, 7); ctx.moveTo(hx - 3.6, hy + 3); ctx.lineTo(hx + 6, hy + 2); ctx.stroke(); }
    }
    ctx.lineWidth = 1.6; ctx.strokeStyle = OUT;
    // hats and accessories
    const cap = (col) => { if (dir === 'up') { ctx.beginPath(); ctx.arc(hx, hy - 3, 13, Math.PI, 0); ctx.fillStyle = col; ctx.fill(); ctx.stroke(); return; }
      ctx.beginPath(); ctx.arc(hx, hy - 2, 13.5, Math.PI, 0); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
      if (dir === 'down') { ctx.beginPath(); ctx.ellipse(hx, hy - 1, 15, 4, 0, 0, Math.PI); ctx.fill(); ctx.stroke(); }
      else { rr(ctx, hx - 22, hy - 4, 14, 5, 2.5); ctx.fill(); ctx.stroke(); } };
    if (staff) cap('#6f4fb8');
    else if (a.extra === 'cap') cap(a.extraCol);
    else if (a.extra === 'bow' && dir !== 'up') { const bx = dir === 'side' ? hx + 6 : hx + 9; poly(ctx, [[bx, hy - 9], [bx - 7, hy - 14], [bx - 7, hy - 4]], a.extraCol, OUT, 1.2); poly(ctx, [[bx, hy - 9], [bx + 7, hy - 14], [bx + 7, hy - 4]], a.extraCol, OUT, 1.2); }
  }

  /** Builds a sprite sheet canvas: rows = down, up, side; columns = idle0, idle1, walk0..walk3. */
  function characterSheet(avatar, opts = {}) {
    const { c, ctx } = makeCanvas(FW * FRAMES.length, FH * DIRS.length);
    DIRS.forEach((dir, r) => FRAMES.forEach((fr, col) => {
      ctx.save(); ctx.translate(col * FW, r * FH); drawPerson(ctx, avatar, dir, fr, opts); ctx.restore();
    }));
    return { canvas: c, fw: FW, fh: FH, frames: FRAMES, dirs: DIRS };
  }
  /** A single preview frame (used by the avatar picker without Phaser). */
  function drawAvatarFrame(canvas, avatar, dir, frame, opts = {}) {
    const ctx = canvas.getContext('2d');
    const s = canvas.width / FW;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(s, 0, 0, s, 0, (canvas.height - FH * s) / 2);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (dir === 'right') { ctx.translate(FW, 0); ctx.scale(-1, 1); dir = 'side'; }
    drawPerson(ctx, avatar, dir, frame, opts);
  }

  // ═════════════════════════════ DECORATIONS ═════════════════════════════
  function tree(kind = 0) {
    const { c, ctx } = makeCanvas(70, 96);
    shadowEllipse(ctx, 35, 90, 22, 6);
    rr(ctx, 31, 60, 8, 30, 3); ctx.fillStyle = '#a8794e'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
    if (kind === 2) { // pine
      for (let i = 0; i < 3; i++) poly(ctx, [[35, 8 + i * 16], [12 - i * 2, 46 + i * 14], [58 + i * 2, 46 + i * 14]], ['#7fcbab', '#5fb894', '#4aa582'][i], OUT, 1.4);
    } else {
      const g = kind ? ['#9ddcb7', '#7fcbab'] : ['#b9ecd6', '#8fd6b4'];
      ctx.fillStyle = g[1]; ctx.beginPath(); ctx.arc(35, 42, 24, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = g[0]; ctx.beginPath(); ctx.arc(28, 34, 15, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(26, 30, 6, 0, 7); ctx.fill();
      if (kind === 1) { ctx.fillStyle = '#f08cb0'; [[22, 46], [44, 34], [40, 54], [30, 24]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); }); }
    }
    return { canvas: c, w: 70, h: 96, ax: 35, ay: 90 };
  }
  function bench() {
    const { c, ctx } = makeCanvas(56, 40);
    shadowEllipse(ctx, 28, 34, 22, 5);
    const I = isoAt(28, 26);
    I.box(ctx, 18, 5, 3, '#d9a066', 10); I.box(ctx, 18, 2, 10, '#d9a066', 13, { top: '#e8b47a' });
    ctx.strokeStyle = OUT; ctx.lineWidth = 2; [I.P(-15, 5, 0), I.P(15, 5, 0)].forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 10); ctx.stroke(); });
    return { canvas: c, w: 56, h: 40, ax: 28, ay: 34 };
  }
  function lamp() {
    const { c, ctx } = makeCanvas(30, 80);
    shadowEllipse(ctx, 15, 76, 8, 3);
    ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(15, 76); ctx.lineTo(15, 18); ctx.stroke();
    ctx.strokeStyle = '#6f4fb8'; ctx.lineWidth = 2.4; ctx.stroke();
    rr(ctx, 7, 6, 16, 14, 5); ctx.fillStyle = '#fff1b0'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.stroke();
    poly(ctx, [[5, 7], [15, 0], [25, 7]], '#6f4fb8', OUT);
    return { canvas: c, w: 30, h: 80, ax: 15, ay: 76 };
  }
  function flowerBed() {
    const { c, ctx } = makeCanvas(70, 40);
    ctx.fillStyle = '#a8794e'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(35, 26, 30, 11, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7fcbab'; ctx.beginPath(); ctx.ellipse(35, 23, 27, 9, 0, 0, 7); ctx.fill();
    const cols = ['#f08cb0', '#ffd66b', '#c9b6ee', '#fff', '#a8d3f6'];
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = (i % 4) * 6; const x = 35 + Math.cos(a) * r * 1.9, y = 22 + Math.sin(a) * r * 0.6;
      ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.arc(x, y - 3, 3.2, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd66b'; ctx.beginPath(); ctx.arc(x, y - 3, 1, 0, 7); ctx.fill(); }
    return { canvas: c, w: 70, h: 40, ax: 35, ay: 30 };
  }
  function signpost() {
    const { c, ctx } = makeCanvas(50, 70);
    shadowEllipse(ctx, 25, 66, 9, 3);
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(25, 66); ctx.lineTo(25, 12); ctx.stroke();
    poly(ctx, [[8, 14], [38, 14], [46, 21], [38, 28], [8, 28]], '#f08cb0', OUT);
    poly(ctx, [[42, 32], [12, 32], [4, 39], [12, 46], [42, 46]], '#a8d3f6', OUT);
    return { canvas: c, w: 50, h: 70, ax: 25, ay: 66 };
  }
  function smallTent(col) {
    const { c, ctx } = makeCanvas(70, 64);
    shadowEllipse(ctx, 35, 58, 28, 6);
    poly(ctx, [[35, 6], [6, 56], [64, 56]], col, OUT);
    poly(ctx, [[35, 6], [26, 56], [44, 56]], '#fff', OUT, 1.2);
    poly(ctx, [[35, 30], [30, 56], [40, 56]], '#3d3560', null);
    flag(ctx, 35, 8, '#ffd66b', 12);
    return { canvas: c, w: 70, h: 64, ax: 35, ay: 58 };
  }
  function balloon(col) {
    const { c, ctx } = makeCanvas(26, 64);
    ctx.strokeStyle = 'rgba(75,58,110,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(13, 28); ctx.quadraticCurveTo(8, 44, 13, 62); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(13, 15, 10, 13, 0, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(9, 10, 3, 5, -0.4, 0, 7); ctx.fill();
    poly(ctx, [[11, 28], [15, 28], [13, 31]], col, OUT, 1);
    return { canvas: c, w: 26, h: 64 };
  }
  function cloud() {
    const { c, ctx } = makeCanvas(220, 90);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    [[60, 55, 32], [100, 40, 40], [145, 52, 30], [178, 60, 22], [30, 64, 20]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); });
    ctx.fillRect(30, 60, 160, 22); ctx.beginPath(); ctx.arc(30, 70, 12, 0, 7); ctx.arc(190, 70, 12, 0, 7); ctx.fill();
    return { canvas: c, w: 220, h: 90 };
  }
  function bunting() { // a short row of pennant flags for paths
    const { c, ctx } = makeCanvas(90, 30);
    ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(2, 6); ctx.quadraticCurveTo(45, 18, 88, 6); ctx.stroke();
    const cols = ['#f08cb0', '#ffd66b', '#b9ecd6', '#a8d3f6', '#c9b6ee'];
    for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7, x = 2 + t * 86, y = 6 + Math.sin(t * Math.PI) * 6; poly(ctx, [[x - 5, y], [x + 5, y], [x, y + 11]], cols[i % 5], OUT, 0.8); }
    return { canvas: c, w: 90, h: 30 };
  }
  function grassTile() {
    const { c, ctx } = makeCanvas(64, 32);
    ctx.fillStyle = '#bfeccf'; ctx.fillRect(0, 0, 64, 32);
    poly(ctx, [[32, 0], [64, 16], [32, 32], [0, 16]], '#b3e6c5', null);
    ctx.fillStyle = 'rgba(127,203,171,.5)'; [[10, 6], [44, 22], [52, 8], [20, 26]].forEach(([x, y]) => { ctx.fillRect(x, y, 1.5, 3); ctx.fillRect(x + 2, y + 1, 1.5, 2.5); });
    return { canvas: c, w: 64, h: 32 };
  }
  function barrier() { // drawn on closed paths
    const { c, ctx } = makeCanvas(44, 34);
    shadowEllipse(ctx, 22, 30, 18, 4);
    rr(ctx, 3, 8, 38, 10, 3); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save(); rr(ctx, 3, 8, 38, 10, 3); ctx.clip(); ctx.fillStyle = '#b4233f'; for (let x = -6; x < 44; x += 10) poly(ctx, [[x, 18], [x + 5, 8], [x + 10, 8], [x + 5, 18]], '#b4233f', null); ctx.restore();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(6, 30); ctx.moveTo(36, 18); ctx.lineTo(38, 30); ctx.stroke();
    return { canvas: c, w: 44, h: 34, ax: 22, ay: 30 };
  }
  function crate() {
    const { c, ctx } = makeCanvas(40, 40);
    const C = isoAt(20, 30); C.box(ctx, 11, 11, 18, '#d9a066'); C.wallL(ctx, 11, -11, 11, 8, 10, '#b07d44', null); C.wallR(ctx, 11, -11, 11, 8, 10, '#a06d34', null);
    return { canvas: c, w: 40, h: 40 };
  }

  /** Makes a small data-URL picture of a building for HTML cards. */
  function buildingThumb(v) {
    const kind = buildingKind(v);
    let art;
    if (kind === 'ferris') {
      const base = B.ferrisBase(), wheel = ferrisWheel(), sup = ferrisSupport();
      const { c, ctx } = makeCanvas(260, 300);
      ctx.drawImage(wheel.canvas, 10, 0, 240, 240); ctx.drawImage(sup.canvas, 10, 118, 240, 150); ctx.drawImage(base.canvas, 0, 168, 260, 140);
      return c.toDataURL();
    }
    if (kind === 'carousel') {
      const f = carouselFrames(1); return f.canvas.toDataURL();
    }
    art = B[kind]();
    return art.canvas.toDataURL();
  }

  window.FFArt = {
    R, AVATARS, FW, FH, FRAMES, DIRS, OUT, shade,
    buildings: B, buildingKind, buildingThumb, ferrisWheel, ferrisSupport, ferrisCabin, carouselFrames,
    characterSheet, drawAvatarFrame, drawPerson,
    tree, bench, lamp, flowerBed, signpost, smallTent, balloon, cloud, bunting, grassTile, barrier, crate,
    avatarByKey: (k) => AVATARS.find((a) => a.key === k) || AVATARS[0],
  };
})();
