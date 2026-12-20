// Dreams and the Psychodynamic: the presentation scene, as a mountable module.
// Copied from the dreams repo at commit f69678a; this package is now the canonical copy.
// The drawing code below is kept as close to the original as possible. What changed:
// - it mounts into a root element (markup injected from STAGE_HTML) instead of owning the page
// - timers and animation frames are tracked so destroy() can stop everything
// - the keyboard listener is opt-in, and presses are reported through onSlide
// - jumpTo() builds any slide's state instantly, so the player can go back or skip ahead

import { STAGE_HTML } from './markup.js';
import { SLIDES, slideOf } from './slides.js';

/**
 * @param {HTMLElement} root
 * @param {{ keyboard?: boolean, onSlide?: (slide: number) => void, onBack?: () => void }} [options]
 */
export function mount(root, options = {}) {
  root.innerHTML = STAGE_HTML;
  const $ = id => root.querySelector('#' + id);
  let alive = true, paused = false;
  const timers = new Set();
  const setTimeout = (fn, ms) => {
    const id = globalThis.setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms);
    timers.add(id); return id;
  };
  // While paused (off-screen), frame callbacks wait instead of running, so nothing paints.
  const waiting = new Set();
  const requestAnimationFrame = fn => {
    if (!alive) return 0;
    if (paused) { waiting.add(fn); return 0; }
    return globalThis.requestAnimationFrame(fn);
  };
  // The long-lived canvases made off the page (rider, scratch, sampler), so destroy() can release their
  // memory: Safari holds a canvas's pixels until it is collected. Shrub sprites are small and rebuilt per layout.
  const offscreen = [];
  const makeCanvas = () => { const c = document.createElement('canvas'); offscreen.push(c); return c; };
  let slide = 0, jumping = false;
  const onCue = (b, step) => { if (jumping) return; slide = slideOf(b, step); options.onSlide?.(slide); };

  const stage = root.querySelector('.stage');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  let ctx = null;      // the canvas every draw function paints into; switched per layer
  let geo = null;      // shared ground geometry (near/far road, perspective, crest)
  const seed = 48151;  // the locked mountain layout

  // ---- pen 2 stars (static)
  const tw = $('twinkle');
  for (let n = 0; n < 100; n++) {
    const s = document.createElement('div'); s.className = 's';
    const w = rand(1, 3);
    Object.assign(s.style, {
      width: w + 'px', height: w + 'px',
      left: rand(0, 200) / 2 + '%', top: rand(0, 120) / 2 + '%',
      animationDelay: (rand(1, 100) / 10 - 50) + 's',
      animationDuration: rand(50, 500) / 10 + 's',
      background: `rgba(${rand(200,255)},${rand(150,255)},${rand(100,255)},${rand(7,10)/10})`
    });
    tw.appendChild(s);
  }
  // ---- finale stars: the same pen-2 stars for the lower sky, revealed only when the land sinks away
  const tw2 = $('twinkle2');
  for (let n = 0; n < 90; n++) {
    const s = document.createElement('div'); s.className = 's';
    const w = rand(1, 3);
    Object.assign(s.style, {
      width: w + 'px', height: w + 'px', left: rand(0, 200) / 2 + '%', top: (45 + rand(0, 110) / 2) + '%',
      animationDelay: (rand(1, 100) / 10 - 50) + 's', animationDuration: rand(50, 500) / 10 + 's',
      background: `rgba(${rand(200,255)},${rand(150,255)},${rand(100,255)},${rand(7,10)/10})`
    });
    tw2.appendChild(s);
  }
  // ---- pen 6 tiny stars
  const tiny = $('tiny');
  for (let n = 0; n < 100; n++) {
    const s = document.createElement('div'); s.className = 's';
    Object.assign(s.style, {
      top: rand(0, 60) + '%', left: rand(0, 100) + '%',
      animationDuration: (rand(1, 30) + 30) / 10 + 's',
      animationDelay: -rand(0, 50) / 10 + 's'
    });
    tiny.appendChild(s);
  }
  // ---- single shooting star, new position before each pass
  const ss = $('ss');
  const placeStar = () => { ss.style.left = rand(8, 55) + '%'; ss.style.top = rand(3, 20) + '%'; };
  placeStar();
  $('ssStar').addEventListener('animationiteration', e => {
    if (e.animationName === 'shooting' && !e.pseudoElement) placeStar();
  });

  // ---- pen 4 dust
  const dust = $('dust'), dctx = dust.getContext('2d');
  let parts = [];
  function initDust() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    dust.width = stage.clientWidth * dpr; dust.height = stage.clientHeight * dpr;
    const n = Math.round(355 * (stage.clientWidth * stage.clientHeight / 1000) / 789.15);
    parts = Array.from({ length: n }, () => ({
      x: Math.random() * dust.width, y: Math.random() * dust.height * .62,
      r: Math.random() * 2 * dpr, rv: (Math.random() < .5 ? -1 : 1) * 0.333 / 60 * dpr,
      o: Math.random() * 0.49, ov: (Math.random() < .5 ? -1 : 1) * 0.25 / 60,
      vx: (Math.random() - .5) * 0.1 * dpr, vy: (Math.random() - .5) * 0.1 * dpr, rmax: 2 * dpr
    }));
  }
  function stepDust() {
    dctx.clearRect(0, 0, dust.width, dust.height);
    dctx.fillStyle = '#fff';
    for (const p of parts) {
      p.x = (p.x + p.vx + dust.width) % dust.width; p.y = (p.y + p.vy + dust.height) % dust.height;
      p.o += p.ov; if (p.o <= 0 || p.o >= 0.49) p.ov *= -1;
      p.r += p.rv; if (p.r <= 0.05 || p.r >= p.rmax) p.rv *= -1;
      dctx.globalAlpha = Math.max(0, p.o); dctx.beginPath(); dctx.arc(p.x, p.y, Math.max(0.05, p.r), 0, 7); dctx.fill();
    }
    if (!reduce) requestAnimationFrame(stepDust);
  }

  function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const COL = {
    back: '#272457', mid: '#1d1a40',
    farPlain: '#2a2142', nearPlain: '#1b152e',
    crest: 'rgba(170,150,210,.18)',
    roadNear: ['#3d2c44', '#5a3d48'], roadFar: ['#3a2b46', '#43304a'],
    deco: '#110d21', decoFar: '#1c1733',
    shadow: 'rgba(14,10,28,.5)'
  };

  function makeLayer(R, width, k, mHeight, disp) {
    let displacement = disp * k;
    const power = Math.pow(2, Math.ceil(Math.log(width) / Math.log(2)));
    const pts = []; pts[0] = mHeight; pts[power] = pts[0];
    for (let i = 1; i < power; i *= 2) {
      for (let j = (power / i) / 2; j < power; j += power / i) {
        pts[j] = ((pts[j - (power / i) / 2] + pts[j + (power / i) / 2]) / 2) + Math.floor(R() * -displacement + displacement);
      }
      displacement *= 0.6;
    }
    return pts;
  }
  function ptsPath(pts, W, H) {
    const p = new Path2D(); p.moveTo(0, pts[0]);
    for (let i = 1; i <= W; i++) if (pts[i] !== undefined) p.lineTo(i, pts[i]);
    p.lineTo(W, H); p.lineTo(0, H); p.closePath(); return p;
  }
  function ribbon(c, steps = 90) {
    const p = new Path2D();
    for (let i = 0; i <= steps; i++) { const [x, y, h] = c(i / steps); i ? p.lineTo(x - h, y) : p.moveTo(x - h, y); }
    for (let i = steps; i >= 0; i--) { const [x, y, h] = c(i / steps); p.lineTo(x + h, y); }
    p.closePath(); return p;
  }
  const grad = (x0, y0, x1, y1, a, b) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  function paintRoad(c, cols, n) {
    const [, y0] = c(0), [, y1] = c(1);
    ctx.fillStyle = grad(0, y0, 0, y1, cols[0], cols[1]); ctx.fill(ribbon(c));
    ctx.save(); ctx.strokeStyle = '#e2cfa6'; ctx.globalAlpha = .26; ctx.lineCap = 'round';
    for (let j = 0; j < n; j++) {
      const t0 = (j + .25) / n, t1 = t0 + .45 / n;
      const [x0, ya, h0] = c(t0), [x1, yb] = c(t1);
      ctx.lineWidth = Math.max(.6, h0 * .045); ctx.beginPath(); ctx.moveTo(x0, ya); ctx.lineTo(x1, yb); ctx.stroke();
    }
    ctx.restore();
  }
  function saguaro(x, y, h, far) {
    const w = h * .16;
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = far ? COL.decoFar : COL.deco; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h + w / 2); ctx.stroke();
    ctx.lineWidth = w * .72; ctx.beginPath();
    ctx.moveTo(0, -h * .38); ctx.lineTo(-h * .2, -h * .38); ctx.lineTo(-h * .2, -h * .68);
    ctx.moveTo(0, -h * .52); ctx.lineTo(h * .17, -h * .52); ctx.lineTo(h * .17, -h * .8);
    ctx.stroke();
    ctx.restore();
  }
  function shrub(x, y, s, far, R) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = far ? COL.decoFar : COL.deco;
    ctx.beginPath(); ctx.moveTo(-s, 0);
    const n = 18;
    for (let i = 1; i < n; i++) {
      const u = i / n * 2 - 1, top = -s * .5 * Math.sqrt(1 - u * u);
      const jag = i % 2 ? (.75 + R() * .5) : (.55 + R() * .2);
      ctx.lineTo(u * s, top * jag * 1.15);
    }
    ctx.lineTo(s, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function roadSign(x, y, h) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = COL.deco;
    const pw = Math.max(1.2, h * .035);
    ctx.fillRect(-pw / 2, -h * .78, pw, h * .78);
    const d = h * .17;
    ctx.translate(0, -h * .8); ctx.rotate(Math.PI / 4); ctx.fillRect(-d, -d, d * 2, d * 2);
    ctx.restore();
  }
  const lin = (x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };

  // ================= CANVASES =================
  const cv = id => { const c = $(id); return { c, x: c.getContext('2d') }; };
  const L = { mtnBack: cv('l-mtnBack'), mtnMid: cv('l-mtnMid'), plain: cv('l-plain'), shrubsFar: cv('l-shrubsFar'), roadFar: cv('l-roadFar'), rise: cv('l-rise'), roadNear: cv('l-roadNear'), props: cv('l-props'), shrubsNear: cv('l-shrubsNear') };
  const mkSlot = n => ({ n, br: cv('s' + n + '-br'), bp: cv('s' + n + '-bp'), fr: cv('s' + n + '-fr'), beat: -1,
                         els: ['br', 'bp', 'fr'].map(k => $('s' + n + '-' + k)) });
  const SLOTS = [mkSlot('a'), mkSlot('b')];
  const motes = cv('motes');
  let DPR = 1, W = 0, H = 0;
  function sizeAll() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = Math.round(stage.clientWidth * DPR); H = Math.round(stage.clientHeight * DPR);
    [...Object.values(L), ...SLOTS.flatMap(s => [s.br, s.bp, s.fr]), motes].forEach(o => { o.c.width = W; o.c.height = H; });
  }

  // ---- shrubs: each drawn once into its own little canvas (identical shapes), so they can pop in during the opening
  const SHRUBS = [];
  let shrubPopT0 = null, shrubsAll = false;
  function makeShrub(x, y, s, far, R) {
    const c = document.createElement('canvas'); c.width = Math.ceil(s * 2.4); c.height = Math.ceil(s * 1.05);
    const keep = ctx; ctx = c.getContext('2d'); shrub(s * 1.2, s * 1.0, s, far, R); ctx = keep;
    SHRUBS.push({ x, y, s, far, c, delay: SHRUBS.length < 5 ? (SHRUBS[SHRUBS.length - 1]?.delay ?? 0) : 0 });
  }
  function shrubScale(sh, now) {
    if (shrubsAll) return 1;
    if (shrubPopT0 === null) return 0;
    const u = (now - shrubPopT0 - sh.delay) / 700;
    if (u <= 0) return 0; if (u >= 1) return 1;
    return u < .6 ? 1.18 * (1 - Math.pow(1 - u / .6, 3)) : 1.18 - .18 * ((u - .6) / .4);        // pop with a small overshoot
  }
  let shrubsSettled = false;
  function drawShrubs(now) {
    for (const [layer, far] of [[L.shrubsFar, true], [L.shrubsNear, false]]) {
      const c = layer.x; c.clearRect(0, 0, W, H);
      for (const sh of SHRUBS) {
        if (sh.far !== far) continue;
        const k = shrubScale(sh, now); if (k <= 0) continue;
        c.save(); c.translate(sh.x, sh.y); c.scale(k, k); c.drawImage(sh.c, -sh.s * 1.2, -sh.s * 1.0); c.restore();
      }
    }
    shrubsSettled = shrubsAll || (shrubPopT0 !== null && now > shrubPopT0 + 4000);
  }

  // ================= LANDSCAPE (locked base scene, split into layers so beats can sit between them) =================
  function buildLandscape() {
    const k = H / 900, R = mulberry(seed);
    const yh = H * .6, f = y => (y - yh) / (H - yh);
    const back = makeLayer(R, W, k, H * .35, 150), mid = makeLayer(R, W, k, H * .44, 110);
    ctx = L.mtnBack.x; ctx.clearRect(0, 0, W, H); ctx.fillStyle = COL.back; ctx.fill(ptsPath(back, W, H));
    ctx = L.mtnMid.x; ctx.clearRect(0, 0, W, H); ctx.fillStyle = COL.mid; ctx.fill(ptsPath(mid, W, H));
    const plain = makeLayer(R, W, k, yh, 8);
    const crestY = x => H * (.705 + .012 * Math.sin(x / W * 5 + 1) + .006 * Math.sin(x / W * 13));
    const crest = new Path2D(); crest.moveTo(0, crestY(0));
    for (let x = 0; x <= W; x += 4) crest.lineTo(x, crestY(x));
    crest.lineTo(W, H); crest.lineTo(0, H); crest.closePath();
    const nx0 = W * .5, ny0 = crestY(nx0) - 6 * k;
    const near = t => {
      const y = ny0 + (H * 1.05 - ny0) * Math.pow(t, 1.25);
      const x = nx0 + (W * .42 - nx0) * t + W * .09 * Math.sin(t * Math.PI) * (1 - .3 * t);
      return [x, y, W * (.022 + .2 * Math.pow(t, 1.6))];
    };
    const fx0 = W * .565, fx1 = nx0 + W * .045, fy1 = crestY(fx1) + 10 * k;
    const far = t => {
      const y = plain[Math.round(fx0)] + 1 + (fy1 - plain[Math.round(fx0)]) * t;
      const x = fx0 + (fx1 - fx0) * t - W * .018 * Math.sin(t * Math.PI);
      return [x, y, W * (.0012 + .016 * Math.pow(t, 1.3))];
    };
    // far plain, far props, far road
    ctx = L.plain.x; ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = grad(0, yh, 0, H, COL.farPlain, COL.nearPlain); ctx.fill(ptsPath(plain, W, H));
    const Rp = mulberry(seed + 99);
    SHRUBS.length = 0;
    [[.4, .045], [.86, .05]].forEach(([px, dy]) => { const y = yh + H * dy; makeShrub(W * px, y, H * .06 * f(y), true, Rp); });
    { const y = yh + H * .045; saguaro(W * .23, y, H * .55 * f(y), true); }
    { const [cx, cy, ch] = far(.35); saguaro(cx - ch - W * .018, cy, H * .5 * f(cy), true); }
    ctx = L.roadFar.x; ctx.clearRect(0, 0, W, H);   // the distant road gets its own layer so it can fade in last
    paintRoad(far, COL.roadFar, 5);
    // the rise, then the near road on its own layer
    ctx = L.rise.x; ctx.clearRect(0, 0, W, H);
    { const g = ctx.createLinearGradient(0, H * .69, 0, H);
      g.addColorStop(0, '#272040'); g.addColorStop(.12, '#211b39'); g.addColorStop(.35, '#1b1630'); g.addColorStop(1, '#130f25');
      ctx.fillStyle = g; ctx.fill(crest); }
    ctx = L.roadNear.x; ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.clip(crest); paintRoad(near, COL.roadNear, 20); ctx.restore();
    // near decor
    ctx = L.props.x; ctx.clearRect(0, 0, W, H);
    [[.08, .88], [.755, .8], [.95, .74]].forEach(([px, py]) => { const y = H * py; makeShrub(W * px, y, H * .07 * f(y), false, Rp); });
    drawShrubs(performance.now());
    { const [sx, sy, sh] = near(.55); roadSign(sx + sh + W * .035, sy, H * .42 * f(sy)); }
    { const y = H * .735; saguaro(W * .8, y, H * .4 * f(y), false); }
    geo = { near, far, f, W, H, k, crestY, yh };
  }
  function eyes(pts, r, open = 1) {
    if (open < .04) return;                                   // fully shut: dark
    ctx.save(); ctx.fillStyle = '#ffe2a0'; ctx.shadowColor = 'rgba(255,214,130,.9)'; ctx.shadowBlur = r * 5 * open;
    pts.forEach(([x, y]) => { ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * .8 * open, 0, 0, 7); ctx.fill(); });
    ctx.restore();
  }
  function mist(x, y, h) {
    ctx.save(); ctx.translate(x, y);
    const R = mulberry(3);
    const puff = (px, py, rr, a) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, rr);
      g.addColorStop(0, `rgba(122,114,152,${a})`); g.addColorStop(1, 'rgba(122,114,152,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, rr, 0, 7); ctx.fill();
    };
    const t = mistNow / 1000;
    for (let i = 0; i < 70; i++) {           // dense body, spread to the earlier full width
      const px = (R() - .5) * h * 2.6, py = -R() * h * .95 * (1 - Math.abs(px) / (h * 1.5)), rr = h * (.12 + R() * .2);
      // slow, rolling drift: every puff wanders and breathes on its own rhythm
      puff(px + Math.sin(t * .32 + i * 1.7) * h * .045, py + Math.cos(t * .25 + i * 2.3) * h * .028,
           rr * (1 + .09 * Math.sin(t * .45 + i * .9)), .5);
    }
    eyes([[-.05 * h, -.6 * h], [.05 * h, -.6 * h]], h * .016, mistBlink(mistNow));
    ctx.restore();
  }
  function runner() {
    const { near, f, H, W } = geo;
    const [rx, y] = near(.66), x = rx - W * .13, h = H * .45 * f(y);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, 0, .15 * h, .022 * h, 0, 0, 7); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const limbNear = lin(-.2 * h, 0, .2 * h, 0, [[0, '#2a2548'], [1, '#463f6c']]);
    const limbFar = '#262143';
    const stroke = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px * h, py * h) : ctx.moveTo(px * h, py * h)); ctx.stroke(); };
    // far leg and arm
    stroke([[.0, -.46], [.09, -.27], [.22, -.2], [.25, -.23]], .042, limbFar);
    stroke([[-.05, -.73], [.06, -.62], [.1, -.53]], .034, limbFar);
    // tunic, leaning forward, same tones as the girl's dress
    ctx.beginPath();
    ctx.moveTo(-.105 * h, -.79 * h); ctx.lineTo(-.035 * h, -.78 * h);
    ctx.lineTo(.07 * h, -.45 * h);
    ctx.quadraticCurveTo(-.02 * h, -.41 * h, -.11 * h, -.46 * h);
    ctx.closePath();
    ctx.fillStyle = lin(-.12 * h, -.75 * h, .08 * h, -.45 * h, [[0, '#2e2a52'], [.6, '#4b4478'], [1, '#3a3462']]); ctx.fill();
    // near leg and arm
    stroke([[-.03, -.46], [-.17, -.33], [-.12, -.06], [-.18, -.02]], .042, limbNear);
    stroke([[-.08, -.74], [-.17, -.62], [-.26, -.67]], .034, limbNear);
    // neck + oval head, girl's colours
    stroke([[-.075, -.785], [-.09, -.83]], .034, '#332e56');
    const hx = -.105 * h, hy = -.885 * h;
    const head = ctx.createRadialGradient(hx + .02 * h, hy - .015 * h, .008 * h, hx, hy, .07 * h);
    head.addColorStop(0, '#5a5288'); head.addColorStop(1, '#312c54');
    ctx.fillStyle = head; ctx.beginPath(); ctx.ellipse(hx, hy, .056 * h, .066 * h, -.2, 0, 7); ctx.fill();
    ctx.restore();
  }
  function gardener() {
    const { near, f, H, W } = geo;
    const [lx, y, lh] = near(.72), x = lx - lh - W * .16, h = H * .45 * f(y);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(.15 * h, 0, .32 * h, .025 * h, 0, 0, 7); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const limbNear = lin(-.2 * h, 0, .2 * h, 0, [[0, '#2a2548'], [1, '#463f6c']]), limbFar = '#262143';
    const stroke = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px * h, py * h) : ctx.moveTo(px * h, py * h)); ctx.stroke(); };

    // --- water first, so it falls *behind* the cactus: pale droplets arcing from the can's rose.
    //     It aims at a fixed point (the cactus top before it grew), so the arc keeps its shape as the cactus grows up in front of it.
    const cx = .5 * h, ch = .3 * h * cactusGrow();   // grows slowly through the scene
    { const a = .4, rx = (.27 + .18 * Math.cos(a) + .04 * Math.sin(a)) * h, ry = (-.6 + .18 * Math.sin(a) - .04 * Math.cos(a)) * h;   // the rose, in figure space
      const tx = cx - .01 * h, ty = -.3 * h * .7 - .01 * h;
      ctx.fillStyle = 'rgba(205,198,236,.6)';
      for (let i = 1; i <= 9; i++) {
        const u = i / 10, px = rx + (tx - rx) * u, py = ry + (ty - ry) * u * u + (u * (1 - u)) * -.02 * h;
        ctx.beginPath(); ctx.ellipse(px + (i % 2 ? .006 : -.006) * h, py, .006 * h, .011 * h, 0, 0, 7); ctx.fill();
      } }
    // --- young cactus being watered (story-shaded, lit from the right)
    ctx.save(); ctx.translate(cx, 0);
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, 0, .07 * h, .012 * h, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = lin(-.05 * h, 0, .05 * h, 0, [[0, '#2c3150'], [1, '#4a5578']]);
    ctx.lineWidth = .075 * h; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -ch); ctx.stroke();
    ctx.lineWidth = .05 * h; ctx.beginPath(); ctx.moveTo(0, -.42 * ch); ctx.lineTo(-.09 * h, -.42 * ch); ctx.lineTo(-.09 * h, -.72 * ch); ctx.stroke();
    // right arm: a little higher and shorter than the left
    ctx.beginPath(); ctx.moveTo(0, -.58 * ch); ctx.lineTo(.08 * h, -.58 * ch); ctx.lineTo(.08 * h, -.84 * ch); ctx.stroke();
    // a new branch pops out low on the right while it's being watered
    const bk = cactusBranch();
    if (bk > 0) {                         // same space, gradient and thickness as the other arms; it grows in length, rooted in the trunk
      const by = -.27 * ch, reach = .075 * h * bk, up = .17 * ch * Math.max(0, (bk - .35) / .65);
      ctx.lineWidth = .05 * h; ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(reach, by); if (up > 0) ctx.lineTo(reach, by - up); ctx.stroke();
    }
    ctx.restore();

    // far arm + far leg
    stroke([[-.02, -.74], [-.045, -.6], [-.035, -.5]], .034, limbFar);
    stroke([[.015, -.46], [.03, -.02]], .042, limbFar);
    // tunic
    ctx.beginPath(); ctx.moveTo(-.07 * h, -.79 * h); ctx.lineTo(.03 * h, -.79 * h); ctx.lineTo(.075 * h, -.45 * h);
    ctx.quadraticCurveTo(-.01 * h, -.42 * h, -.095 * h, -.45 * h); ctx.closePath();
    ctx.fillStyle = lin(-.1 * h, -.75 * h, .08 * h, -.45 * h, [[0, '#2e2a52'], [.6, '#4b4478'], [1, '#3a3462']]); ctx.fill();
    // near leg
    stroke([[-.025, -.46], [-.035, -.02]], .042, limbNear);

    // --- watering can, tipped forward
    ctx.save(); ctx.translate(.27 * h, -.6 * h); ctx.rotate(.4);
    const tin = lin(-.06 * h, -.06 * h, .06 * h, .06 * h, [[0, '#57517e'], [1, '#332d55']]);
    ctx.fillStyle = tin; ctx.beginPath(); ctx.roundRect(-.065 * h, -.05 * h, .13 * h, .1 * h, .015 * h); ctx.fill();
    ctx.strokeStyle = tin; ctx.lineWidth = .014 * h;
    ctx.beginPath(); ctx.moveTo(.05 * h, .03 * h); ctx.lineTo(.17 * h, -.04 * h); ctx.stroke();              // spout
    ctx.beginPath(); ctx.arc(-.005 * h, -.05 * h, .045 * h, Math.PI, 0); ctx.stroke();                         // handle
    ctx.fillStyle = '#4a4470'; ctx.beginPath(); ctx.ellipse(.175 * h, -.045 * h, .012 * h, .02 * h, .4, 0, 7); ctx.fill(); // rose
    ctx.restore();

    // near arm reaching to the handle
    stroke([[.0, -.74], [.1, -.66], [.24, -.66]], .034, limbNear);
    // neck + head, tilted down towards the plant
    stroke([[.0, -.785], [.01, -.83]], .034, '#332e56');
    const hx = .02 * h, hy = -.885 * h;
    const head = ctx.createRadialGradient(hx + .02 * h, hy - .015 * h, .008 * h, hx, hy, .07 * h);
    head.addColorStop(0, '#5a5288'); head.addColorStop(1, '#312c54');
    ctx.fillStyle = head; ctx.beginPath(); ctx.ellipse(hx, hy, .056 * h, .066 * h, .25, 0, 7); ctx.fill();

    ctx.restore();
  }
  function examDesk() {
    const { near, f, H } = geo;
    const { W } = geo;
    const [lx, y, lh] = near(.7), x = lx - lh - W * .17, h = H * .45 * f(y);   // left of the road, foreground
    ctx.save(); ctx.translate(x, y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const stroke = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px * h, py * h) : ctx.moveTo(px * h, py * h)); ctx.stroke(); };
    // dark suit against a pale, moonlit desk: more contrast between person and furniture
    const sleeve = lin(-.2 * h, 0, .2 * h, 0, [[0, '#39335f'], [1, '#544d84']]);
    const wood = '#5d5686', woodTop = lin(-.25 * h, 0, .25 * h, 0, [[0, '#7d74a6'], [1, '#a198c8']]);

    // ground shadow
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, 0, .34 * h, .035 * h, 0, 0, 7); ctx.fill();

    // body: jacket, shirt V, tie
    ctx.beginPath();
    ctx.moveTo(-.1 * h, -.585 * h); ctx.quadraticCurveTo(-.125 * h, -.58 * h, -.13 * h, -.55 * h);
    ctx.lineTo(-.14 * h, -.4 * h); ctx.lineTo(.14 * h, -.4 * h); ctx.lineTo(.13 * h, -.55 * h);
    ctx.quadraticCurveTo(.125 * h, -.58 * h, .1 * h, -.585 * h); ctx.closePath();
    ctx.fillStyle = lin(-.14 * h, -.58 * h, .14 * h, -.42 * h, [[0, '#38325e'], [.6, '#504981'], [1, '#433d70']]); ctx.fill();
    // neck + head, tilted and dropped towards the resting hand
    stroke([[-.01, -.585], [-.02, -.62]], .034, '#332e56');
    const hx = -.035 * h, hy = -.665 * h;
    const head = ctx.createRadialGradient(hx + .02 * h, hy - .015 * h, .008 * h, hx, hy, .07 * h);
    head.addColorStop(0, '#5a5288'); head.addColorStop(1, '#312c54');
    ctx.fillStyle = head; ctx.beginPath(); ctx.ellipse(hx, hy, .056 * h, .066 * h, -.3, 0, 7); ctx.fill();

    // desk: top slab in slight perspective, apron, legs
    ctx.fillStyle = woodTop; ctx.beginPath();
    ctx.moveTo(-.24 * h, -.44 * h); ctx.lineTo(.24 * h, -.44 * h); ctx.lineTo(.27 * h, -.405 * h); ctx.lineTo(-.27 * h, -.405 * h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = wood; ctx.fillRect(-.27 * h, -.405 * h, .54 * h, .022 * h);
    ctx.fillRect(-.25 * h, -.383 * h, .5 * h, .07 * h);                       // book-box under the top
    stroke([[-.25, -.38], [-.25, 0]], .018, wood); stroke([[.25, -.38], [.25, 0]], .018, wood);

    // the person's lower legs and shoes under the desk, in suit trousers
    const tap = deskTap ? footTap(performance.now()) : 0;      // right foot taps (heel down, toe up and down)
    stroke([[-.065, -.31], [-.075, -.02]], .04, '#3a3462'); stroke([[.065, -.31], [.08, -.02 - tap * .4]], .04, '#463f70');
    ctx.fillStyle = '#2a2548'; ctx.beginPath(); ctx.ellipse(-.085 * h, -.012 * h, .03 * h, .013 * h, 0, 0, 7); ctx.ellipse(.09 * h, (-.012 - tap) * h, .03 * h, .013 * h, -tap * 8, 0, 7); ctx.fill();

    if (deskAlt) deskClutter(h);
    // paper: the palest thing in the scene, a little skewed
    const quad = (dx, dy, col) => { ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo((-.02 + dx) * h, (-.437 + dy) * h); ctx.lineTo((.12 + dx) * h, (-.44 + dy) * h); ctx.lineTo((.14 + dx) * h, (-.41 + dy) * h); ctx.lineTo((-.01 + dx) * h, (-.408 + dy) * h); ctx.closePath(); ctx.fill(); };
    quad(.007, .003, 'rgba(190,184,214,.9)'); quad(-.005, .0015, 'rgba(205,199,229,.92)');   // sheets underneath
    const lift = examShuffle ? paperFiddle(paperNow) : 0;     // corner lifted now and then, like the mist's blink
    const P = [.129, -.4265], C = [.14, -.41], Q = [.1025, -.4095], Cl = [.14 - .016 * lift, -.41 - .05 * lift];
    ctx.fillStyle = 'rgba(226,220,244,.92)'; ctx.beginPath();                                 // top sheet, corner cut away
    ctx.moveTo(-.02 * h, -.437 * h); ctx.lineTo(.12 * h, -.44 * h); ctx.lineTo(P[0] * h, P[1] * h); ctx.lineTo(Q[0] * h, Q[1] * h); ctx.lineTo(-.01 * h, -.408 * h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(60,52,96,${.35 * lift})`; ctx.beginPath(); ctx.moveTo(P[0] * h, P[1] * h); ctx.lineTo(C[0] * h, C[1] * h); ctx.lineTo(Q[0] * h, Q[1] * h); ctx.closePath(); ctx.fill(); // its shadow
    ctx.fillStyle = 'rgba(206,199,232,.95)'; ctx.beginPath(); ctx.moveTo(P[0] * h, P[1] * h); ctx.lineTo(Cl[0] * h, Cl[1] * h); ctx.lineTo(Q[0] * h, Q[1] * h); ctx.closePath(); ctx.fill(); // the lifted corner
    // pencil
    stroke([[.15, -.415], [.2, -.43]], .006, '#8a6a4a');
    if (examCup) hotChocolate(-.205, -.422, paperNow);

    if (deskAlt) bankersLamp(h);
    // arms in front: right forearm flat on the desk by the paper, left elbow on desk with hand to cheek
    const hl = examShuffle ? lift : 0, handX = .128 - .009 * (hl - .5) * 2 * (examShuffle ? 1 : 0), handY = -.425;   // small side-to-side fidget at the corner
    stroke([[.12, -.555], [.17, -.47], [handX + .002, handY]], .036, sleeve);
    stroke([[-.12, -.555], [-.15, -.45], [-.08, -.62]], .036, sleeve);
    ctx.fillStyle = '#5a5288'; ctx.beginPath(); ctx.arc(handX * h, handY * h, .018 * h, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a5288'; ctx.beginPath(); ctx.arc(-.075 * h, -.625 * h, .022 * h, 0, 7); ctx.fill();
    ctx.restore();
  }
  // clock scene only: a different desk — a pile of papers at the left, a loose sheet behind the exam paper
  function deskClutter(h) {
    const sheet = (x0, x1, dy, sk, col) => { ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(x0 * h, (-.437 + dy + sk) * h); ctx.lineTo(x1 * h, (-.44 + dy - sk) * h);
      ctx.lineTo((x1 + .018) * h, (-.411 + dy - sk) * h); ctx.lineTo((x0 + .01) * h, (-.408 + dy + sk) * h); ctx.closePath(); ctx.fill(); };
    // loose sheet, turned a little, half under the exam paper
    sheet(-.07, .05, .002, .004, 'rgba(184,177,210,.88)');
    // the pile: sheets slightly out of line, each edge catching the light
    const pile = [[-.232, -.112, 0], [-.226, -.104, .003], [-.236, -.115, .002], [-.229, -.108, -.002], [-.233, -.11, .004], [-.227, -.105, -.001]];
    pile.forEach(([a, b, sk], k) => {
      const dy = -k * .0055;
      ctx.fillStyle = 'rgba(120,112,156,.9)'; ctx.fillRect((a + .01) * h, (-.408 + dy) * h, (b - a + .008) * h, .0045 * h);   // edge thickness
      sheet(a, b, dy, sk * .5, k % 2 ? 'rgba(214,208,236,.93)' : 'rgba(198,191,226,.93)');
    });
  }
  // clock scene only: a banker's lamp at the far right end of the desk, clear of the arm, in the scene's own tones
  //   (pale bone metal like the mask, a muted slate shade like the young cactus) with a soft warm pool on the desk
  function bankersLamp(h) {
    const X = v => v * h, bx = .238, by = -.424;
    const sx = .22, sy = -.512, sw = .05;                    // shade centre and half-width: spans .17 – .27, right of the arm
    // soft warm pool of light on the desk top
    ctx.save(); ctx.beginPath(); ctx.moveTo(X(-.24), X(-.44)); ctx.lineTo(X(.24), X(-.44)); ctx.lineTo(X(.27), X(-.405)); ctx.lineTo(X(-.27), X(-.405)); ctx.closePath(); ctx.clip();
    const pool = ctx.createRadialGradient(X(sx), X(-.425), 0, X(sx), X(-.425), X(.1));
    pool.addColorStop(0, 'rgba(255,226,170,.16)'); pool.addColorStop(1, 'rgba(255,226,170,0)');
    ctx.fillStyle = pool; ctx.fillRect(X(.08), X(-.45), X(.2), X(.05)); ctx.restore();
    const metal = lin(X(bx - .03), 0, X(bx + .03), 0, [[0, '#6f6787'], [.6, '#b0a7ae'], [1, '#8d84a4']]);
    // oval base and a slim stem
    ctx.fillStyle = metal; ctx.beginPath(); ctx.ellipse(X(bx), X(by), X(.026), X(.008), 0, 0, 7); ctx.fill();
    ctx.fillRect(X(bx - .017), X(by - .007), X(.034), X(.007));
    ctx.strokeStyle = metal; ctx.lineWidth = X(.006); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(bx), X(by - .005)); ctx.lineTo(X(bx), X(sy + .004)); ctx.stroke();
    // pull chain
    ctx.strokeStyle = 'rgba(176,167,174,.7)'; ctx.lineWidth = X(.002);
    ctx.beginPath(); ctx.moveTo(X(sx - sw * .55), X(sy)); ctx.lineTo(X(sx - sw * .55), X(sy + .026)); ctx.stroke();
    ctx.fillStyle = '#b0a7ae'; ctx.beginPath(); ctx.arc(X(sx - sw * .55), X(sy + .028), X(.0028), 0, 7); ctx.fill();
    // faint light spilling from under the shade
    const glow = ctx.createLinearGradient(0, X(sy), 0, X(-.44));
    glow.addColorStop(0, 'rgba(255,226,170,.14)'); glow.addColorStop(1, 'rgba(255,226,170,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.moveTo(X(sx - sw * .9), X(sy)); ctx.lineTo(X(sx + sw * .9), X(sy));
    ctx.lineTo(X(sx + sw * 1.2), X(-.44)); ctx.lineTo(X(sx - sw * 1.2), X(-.44)); ctx.closePath(); ctx.fill();
    // long half-cylinder shade, muted slate, lit from the right
    ctx.fillStyle = lin(X(sx - sw), 0, X(sx + sw), 0, [[0, '#2c3150'], [.6, '#4a5578'], [1, '#5d6a8c']]);
    ctx.beginPath(); ctx.moveTo(X(sx - sw), X(sy)); ctx.bezierCurveTo(X(sx - sw * .9), X(sy - .034), X(sx + sw * .9), X(sy - .034), X(sx + sw), X(sy)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(170,180,215,.25)'; ctx.lineWidth = X(.0022);
    ctx.beginPath(); ctx.moveTo(X(sx - sw * .4), X(sy - .021)); ctx.quadraticCurveTo(X(sx + sw * .2), X(sy - .027), X(sx + sw * .75), X(sy - .014)); ctx.stroke();
    ctx.fillStyle = 'rgba(255,228,175,.55)'; ctx.beginPath(); ctx.ellipse(X(sx), X(sy), X(sw * .9), X(.003), 0, 0, 7); ctx.fill();   // lit lower lip
    ctx.fillStyle = '#8d84a4'; ctx.fillRect(X(sx - sw - .002), X(sy - .003), X(.004), X(.006)); ctx.fillRect(X(sx + sw - .002), X(sy - .003), X(.004), X(.006));   // end caps
  }
  // a mug of hot chocolate on the desk (exam scene only): pale glazed mug lit from the right, steam curling up
  function hotChocolate(cx, by, now) {            // cx, by in the desk's h units (by = the mug's base on the desk top)
    const h = geo.H * .45 * geo.f(geo.near(.7)[1]), X = v => v * h;
    const w = .044, mh = .05, top = by - mh;
    // steam first, so the mug sits in front of its base
    const t = now / 1000;
    ctx.save(); ctx.lineCap = 'round'; ctx.filter = `blur(${Math.max(1, h * .006)}px)`;
    for (let i = 0; i < 3; i++) {
      const x0 = cx + (i - 1) * .01, L = .05 + .012 * ((i + 1) % 3), ph = i * 2.1, breathe = .7 + .3 * Math.sin(t * .55 + ph);
      const N = 14;
      for (let k = 0; k < N; k++) {
        const s0 = k / N, s1 = (k + 1) / N;
        const px = s => x0 + Math.sin(s * 3.6 - t * 1.1 + ph) * .007 * (.4 + s) + s * .006;   // short, soft curls
        const py = s => top - .004 - s * L;
        ctx.strokeStyle = `rgba(226,220,244,${.26 * breathe * Math.sin(Math.PI * s0)})`;
        ctx.lineWidth = X(.011 * (1 + .3 * s0));
        ctx.beginPath(); ctx.moveTo(X(px(s0)), X(py(s0))); ctx.lineTo(X(px(s1)), X(py(s1))); ctx.stroke();
      }
    }
    ctx.restore();
    // handle on the left, away from the moon
    ctx.strokeStyle = '#7d74a6'; ctx.lineWidth = X(.008);
    ctx.beginPath(); ctx.ellipse(X(cx - w / 2), X(top + mh * .45), X(.013), X(.015), 0, Math.PI * .5, Math.PI * 1.5); ctx.stroke();
    // body: slightly tapered, lit from the right
    ctx.fillStyle = lin(X(cx - w / 2), 0, X(cx + w / 2), 0, [[0, '#7d74a6'], [.65, '#c7bfdd'], [1, '#a198c8']]);
    ctx.beginPath(); ctx.moveTo(X(cx - w / 2), X(top)); ctx.lineTo(X(cx + w / 2), X(top));
    ctx.lineTo(X(cx + w * .44), X(by)); ctx.quadraticCurveTo(X(cx), X(by + .006), X(cx - w * .44), X(by)); ctx.closePath(); ctx.fill();
    // rim and the chocolate inside
    ctx.fillStyle = '#d9d0e6'; ctx.beginPath(); ctx.ellipse(X(cx), X(top), X(w / 2), X(.007), 0, 0, 7); ctx.fill();
    ctx.fillStyle = lin(X(cx - w / 2), 0, X(cx + w / 2), 0, [[0, '#3e2632'], [1, '#6a4238']]);
    ctx.beginPath(); ctx.ellipse(X(cx), X(top + .001), X(w / 2 - .004), X(.005), 0, 0, 7); ctx.fill();
  }
  let reveal = 0;    // 0 = mask up, 1 = mask lowered
  function maskedStranger() {
    const { near, f, H, W } = geo;
    // close-up: framed from the waist up, the bottom of the screen cuts them at the waist
    const h = H * 1.3, x = W * .37, y = H * .63 + .79 * h;
    const r = reveal, e = r;
    ctx.save(); ctx.translate(x, y);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const stroke = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(px * h, py * h) : ctx.moveTo(px * h, py * h)); ctx.stroke(); };
    const limb = lin(-.2 * h, 0, .2 * h, 0, [[0, '#2a2548'], [1, '#463f6c']]);

    // coat, left arm at side
    ctx.beginPath(); ctx.moveTo(-.1 * h, -.79 * h); ctx.lineTo(.1 * h, -.79 * h); ctx.lineTo(.15 * h, -.3 * h);
    ctx.quadraticCurveTo(0, -.27 * h, -.15 * h, -.3 * h); ctx.closePath();
    ctx.fillStyle = lin(-.15 * h, -.7 * h, .15 * h, -.3 * h, [[0, '#38325e'], [.6, '#504981'], [1, '#433d70']]); ctx.fill();
    stroke([[-.1, -.76], [-.135, -.46]], .034, limb);

    // neck, shirt collar, and a stern, shaded face behind the mask (the boss)
    stroke([[0, -.78], [0, -.83]], .04, '#4a4276');
    ctx.fillStyle = '#9d95bf'; ctx.beginPath();                                     // crisp collar points
    ctx.moveTo(-.03 * h, -.795 * h); ctx.lineTo(0, -.775 * h); ctx.lineTo(-.012 * h, -.755 * h); ctx.closePath();
    ctx.moveTo(.03 * h, -.795 * h); ctx.lineTo(0, -.775 * h); ctx.lineTo(.012 * h, -.755 * h); ctx.closePath(); ctx.fill();
    const hy = -.885;
    ctx.fillStyle = '#5a5288'; ctx.beginPath();                                     // ears
    ctx.ellipse(-.055 * h, (hy + .005) * h, .009 * h, .016 * h, 0, 0, 7); ctx.ellipse(.055 * h, (hy + .005) * h, .009 * h, .016 * h, 0, 0, 7); ctx.fill();
    const head = ctx.createRadialGradient(.02 * h, (hy - .02) * h, .006 * h, 0, hy * h, .075 * h);
    head.addColorStop(0, '#9a90c6'); head.addColorStop(.6, '#6e659e'); head.addColorStop(1, '#4a4276');
    ctx.fillStyle = head; ctx.beginPath();                                          // squarer jaw
    ctx.moveTo(0, (hy - .066) * h);
    ctx.bezierCurveTo(.04 * h, (hy - .066) * h, .056 * h, (hy - .035) * h, .054 * h, hy * h);
    ctx.bezierCurveTo(.052 * h, (hy + .045) * h, .03 * h, (hy + .068) * h, 0, (hy + .07) * h);
    ctx.bezierCurveTo(-.03 * h, (hy + .068) * h, -.052 * h, (hy + .045) * h, -.054 * h, hy * h);
    ctx.bezierCurveTo(-.056 * h, (hy - .035) * h, -.04 * h, (hy - .066) * h, 0, (hy - .066) * h);
    ctx.fill();
    // shadow on the side away from the moon, and under the jaw
    ctx.save(); ctx.clip();
    ctx.fillStyle = lin(-.06 * h, 0, .02 * h, 0, [[0, 'rgba(20,15,40,.45)'], [1, 'rgba(20,15,40,0)']]); ctx.fillRect(-.06 * h, (hy - .07) * h, .08 * h, .14 * h);
    ctx.restore();
    // slicked-back hair with a side parting
    ctx.fillStyle = lin(-.05 * h, 0, .05 * h, 0, [[0, '#1d1838'], [1, '#2f2952']]); ctx.beginPath();
    ctx.moveTo(-.055 * h, (hy - .005) * h);
    ctx.bezierCurveTo(-.06 * h, (hy - .06) * h, -.03 * h, (hy - .078) * h, .005 * h, (hy - .076) * h);
    ctx.bezierCurveTo(.04 * h, (hy - .076) * h, .06 * h, (hy - .05) * h, .055 * h, (hy - .008) * h);
    ctx.quadraticCurveTo(.05 * h, (hy - .04) * h, .02 * h, (hy - .05) * h);
    ctx.lineTo(-.018 * h, (hy - .056) * h);
    ctx.quadraticCurveTo(-.045 * h, (hy - .045) * h, -.055 * h, (hy - .005) * h); ctx.fill();
    stroke([[-.018, hy - .056], [-.012, hy - .074]], .003, 'rgba(120,110,170,.5)');       // parting
    // deep-set eyes: shadowed sockets, small pale eyes fixed on us, a glint each
    for (const sx of [-1, 1]) {
      const ex = sx * .022, ey = hy - .008;
      const sock = ctx.createRadialGradient(ex * h, ey * h, 0, ex * h, ey * h, .02 * h);
      sock.addColorStop(0, 'rgba(18,14,36,.75)'); sock.addColorStop(1, 'rgba(18,14,36,0)');
      ctx.fillStyle = sock; ctx.beginPath(); ctx.arc(ex * h, ey * h, .02 * h, 0, 7); ctx.fill();
      ctx.fillStyle = '#b9b0d6'; ctx.beginPath(); ctx.ellipse(ex * h, ey * h, .009 * h, .0045 * h, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#120e24'; ctx.beginPath(); ctx.arc(ex * h, ey * h, .0038 * h, 0, 7); ctx.fill();
      ctx.fillStyle = '#efe9ff'; ctx.beginPath(); ctx.arc((ex + .0015) * h, (ey - .0015) * h, .0012 * h, 0, 7); ctx.fill();
      // heavy brow, drawn down towards the nose
      ctx.fillStyle = '#141029'; ctx.beginPath();
      ctx.moveTo(sx * .006 * h, (hy - .014) * h); ctx.lineTo(sx * .036 * h, (hy - .03) * h);
      ctx.lineTo(sx * .036 * h, (hy - .024) * h); ctx.lineTo(sx * .008 * h, (hy - .009) * h); ctx.closePath(); ctx.fill();
    }
    // nose: soft shadow on its far side, small lit tip
    ctx.strokeStyle = 'rgba(20,15,40,.5)'; ctx.lineWidth = .005 * h;
    ctx.beginPath(); ctx.moveTo(-.004 * h, (hy - .004) * h); ctx.quadraticCurveTo(-.01 * h, (hy + .02) * h, -.002 * h, (hy + .026) * h); ctx.stroke();
    ctx.fillStyle = 'rgba(150,140,200,.35)'; ctx.beginPath(); ctx.arc(.004 * h, (hy + .022) * h, .004 * h, 0, 7); ctx.fill();
    // thin, pressed lips, corners pulled down; shadow under the lower lip
    ctx.strokeStyle = '#15112a'; ctx.lineWidth = .004 * h;
    ctx.beginPath(); ctx.moveTo(-.018 * h, (hy + .043) * h); ctx.quadraticCurveTo(0, (hy + .038) * h, .018 * h, (hy + .043) * h); ctx.stroke();
    ctx.fillStyle = 'rgba(20,15,40,.35)'; ctx.beginPath(); ctx.ellipse(0, (hy + .05) * h, .012 * h, .003 * h, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(30,24,56,.45)'; ctx.beginPath(); ctx.ellipse(0, (hy + .068) * h, .03 * h, .006 * h, 0, 0, 7); ctx.fill(); // jaw shadow on the neck

    // mask on a stick, held by the right hand; lowers and tilts away as `reveal` goes to 1
    // lowering: the hand moves the mask aside to shoulder height and keeps hold of it
    const mx = .19 * e, my = hy + .11 * e, rot = .35 * e;        // mask centre (h units)
    const MS = .9;
    const hand = [mx + MS * (.03 * Math.cos(rot) - .2 * Math.sin(rot)), my + MS * (.03 * Math.sin(rot) + .2 * Math.cos(rot))];   // grip on the stick, follows the mask's tilt
    stroke([[.1, -.76], [.17 + .05 * e, -.6 + .02 * e], hand], .034, limb);
    ctx.save(); ctx.translate(mx * h, my * h); ctx.rotate(rot); ctx.scale(MS, MS);   // mask 10% smaller, closer to face size
    stroke([[.03, .1], [.03, .22]], .008, '#6b5a4a');            // stick
    // classic hockey goalie mask: off-white shell, heavy eye holes, rows of breathing holes
    const mg = ctx.createRadialGradient(.03 * h, -.04 * h, .01 * h, 0, 0, .12 * h);
    mg.addColorStop(0, '#d9d0c2'); mg.addColorStop(.55, '#b0a7ae'); mg.addColorStop(1, '#6f6787');
    ctx.fillStyle = mg; ctx.beginPath();
    ctx.moveTo(0, -.112 * h);
    ctx.bezierCurveTo(.062 * h, -.112 * h, .082 * h, -.062 * h, .08 * h, -.01 * h);
    ctx.bezierCurveTo(.078 * h, .05 * h, .052 * h, .102 * h, 0, .112 * h);
    ctx.bezierCurveTo(-.052 * h, .102 * h, -.078 * h, .05 * h, -.08 * h, -.01 * h);
    ctx.bezierCurveTo(-.082 * h, -.062 * h, -.062 * h, -.112 * h, 0, -.112 * h);
    ctx.fill();
    ctx.fillStyle = '#16122a';
    for (const sx of [-1, 1]) {            // eye holes: wide, angled, heavy-browed
      ctx.beginPath();
      ctx.moveTo(sx * .012 * h, -.03 * h); ctx.quadraticCurveTo(sx * .03 * h, -.045 * h, sx * .056 * h, -.034 * h);
      ctx.quadraticCurveTo(sx * .05 * h, -.008 * h, sx * .03 * h, -.006 * h); ctx.quadraticCurveTo(sx * .014 * h, -.01 * h, sx * .012 * h, -.03 * h);
      ctx.fill();
    }
    const holes = [];
    [-.03, -.01, .01, .03].forEach(hx => holes.push([hx, -.078]));                         // forehead
    [[.058, -.002], [.05, .022], [.064, .024], [.042, .046]].forEach(([hx, hy]) => { holes.push([hx, hy]); holes.push([-hx, hy]); }); // cheeks
    [[-.02, .04], [-.007, .04], [.007, .04], [.02, .04], [-.014, .057], [0, .057], [.014, .057], [-.007, .074], [.007, .074], [0, .09]].forEach(q => holes.push(q)); // mouth
    holes.forEach(([hx, hy]) => { ctx.beginPath(); ctx.arc(hx * h, hy * h, .0048 * h, 0, 7); ctx.fill(); });
    // soft shading: a shadow falling across the side away from the moon
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, .08 * h, .112 * h, 0, 0, 7); ctx.clip();
    ctx.fillStyle = lin(-.085 * h, 0, .02 * h, 0, [[0, 'rgba(30,24,56,.45)'], [1, 'rgba(30,24,56,0)']]); ctx.fillRect(-.09 * h, -.12 * h, .11 * h, .24 * h);
    ctx.restore();
    ctx.strokeStyle = 'rgba(80,70,95,.45)'; ctx.lineWidth = .004 * h;     // faint nose ridge
    ctx.beginPath(); ctx.moveTo(0, -.06 * h); ctx.lineTo(0, .025 * h); ctx.stroke();
    ctx.restore();
    // the hand, gripping the stick (drawn over it)
    ctx.fillStyle = '#5a5288'; ctx.beginPath(); ctx.ellipse(hand[0] * h, hand[1] * h, .016 * h, .02 * h, rot, 0, 7); ctx.fill();
    ctx.restore();
  }
  function snakeScene() {
    const { near, f, H } = geo;
    const cy = H * .9, cx = geo.W * .31, u = H * f(cy) * 1.15;   // left of the road, lower and larger, close to the shed skin
    const FLAT = .38;                                         // ground foreshortening

    // ---------- shed skin: a long, translucent sleeve trailing away up the road ----------
    ctx.save(); ctx.globalAlpha = snakeSkinAlpha();            // fades in on its own while the snake rises
    {
      // beside the near-left shrub: the open end tucked against the bush, trailing out to the right
      const { W } = geo, shy = H * .88, shx = W * .08, su = H * f(shy), sz = H * .07 * f(shy);
      const sx0 = shx;   // used by the fill gradient
      const P = s => {
        if (s < .4) {                              // curls around the front of the shrub, left to right
          const th = Math.PI - (s / .4) * Math.PI;
          return [shx + Math.cos(th) * sz * 1.15, shy - .004 * su + Math.sin(th) * sz * .4];
        }
        const v = (s - .4) / .6;                   // then trails out towards the snake in a lazy wave
        return [shx + sz * 1.15 + v * .26 * su + .02 * su * Math.sin(v * Math.PI * 1.6), shy - .004 * su - .03 * su * v + .015 * su * Math.sin(v * Math.PI * 2.4 + .5)];
      };
      const Wd = s => su * (.022 * (1 - s) + .004) * (1 + .1 * Math.sin(s * 47) + .06 * Math.sin(s * 91));
      const N = 120, A = [], B = [], C = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, [x0, y0] = P(t), [x1, y1] = P(Math.min(1, t + .005));
        let nx = -(y1 - y0), ny = x1 - x0; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const w = Wd(t); A.push([x0 + nx * w, y0 + ny * w * .6]); B.push([x0 - nx * w, y0 - ny * w * .6]); C.push([x0, y0, nx, ny, w]);
      }
      const sk = new Path2D(); A.forEach(([x, y], i) => i ? sk.lineTo(x, y) : sk.moveTo(x, y));
      [...B].reverse().forEach(([x, y]) => sk.lineTo(x, y)); sk.closePath();
      ctx.save();
      ctx.fillStyle = lin(sx0 - sz, 0, sx0 + .4 * su, 0, [[0, 'rgba(222,214,244,.42)'], [1, 'rgba(206,198,232,.22)']]); ctx.fill(sk);
      ctx.clip(sk);
      // ring scales across the sleeve, and a faint diamond net
      ctx.strokeStyle = 'rgba(240,234,255,.28)'; ctx.lineWidth = Math.max(.5, su * .0016);
      for (let i = 2; i < N; i += 2) { const [x, y, nx, ny, w] = C[i]; ctx.beginPath(); ctx.moveTo(x + nx * w, y + ny * w * .6); ctx.quadraticCurveTo(x - ny * w * .3, y + nx * w * .3, x - nx * w, y - ny * w * .6); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(240,234,255,.14)';
      for (let i = 0; i < N; i += 6) { const [x, y, nx, ny, w] = C[i], [x2, y2] = C[Math.min(N, i + 6)]; ctx.beginPath(); ctx.moveTo(x + nx * w, y + ny * w * .6); ctx.lineTo(x2, y2); ctx.lineTo(x - nx * w, y - ny * w * .6); ctx.stroke(); }
      ctx.restore();
      // soft bright edges, like thin dry paper catching the moon
      ctx.strokeStyle = 'rgba(236,230,252,.55)'; ctx.lineWidth = Math.max(.6, su * .0022);
      ctx.beginPath(); A.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      ctx.strokeStyle = 'rgba(236,230,252,.3)';
      ctx.beginPath(); B.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    }
    ctx.restore();

    ctx.save(); ctx.translate(snakeDX() * geo.W, snakeDY() * geo.H);   // rise in from below / slide out to the left (the shed skin stays put)
    // ---------- the snake, built as a swept tube of shaded beads, sorted by depth ----------
    const beads = [];
    const turns = 2.1, thMax = turns * Math.PI * 2, R0 = .15 * u;
    const thick = s => u * .03 * Math.min(1, s * 6 + .25) ;          // tapers towards the tail end (s=0)
    // tail end + rattle, rising out of the outer coil
    for (let i = 0; i < 8; i++) {
      const th = 0, r = R0 + .01 * u, gx = r * Math.cos(th) + .01 * u * i * .3, gz = r * Math.sin(th) - .004 * u * i;
      beads.push({ x: cx + gx + snakeRattle(i) * u, y: cy + gz * FLAT - (.012 * u + i * .011 * u), r: u * (.011 - i * .0007), z: gz + 1e-3 * i, rattle: true });
    }
    // coils: outer to inner, inner coils resting slightly higher
    const Nc = 420;
    for (let i = 0; i <= Nc; i++) {
      const t = i / Nc, th = t * thMax, r = R0 * (1 - .58 * t);
      const gx = r * Math.cos(th), gz = r * Math.sin(th), lift = .045 * u * t;
      beads.push({ x: cx + gx, y: cy + gz * FLAT - lift, r: thick(t) * (1 - .25 * t), z: gz - t * .02 * u, s: t * .75 });
    }
    // neck: rises out of the centre in an S, head poised towards us and to the left
    const end = beads[beads.length - 1], Nn = 90;
    for (let i = 1; i <= Nn; i++) {
      const v = i / Nn, e = 1 - Math.pow(1 - v, 2);
      beads.push({ x: end.x - .07 * u * v + .035 * u * Math.sin(Math.PI * 2 * v), y: end.y - .25 * u * e, r: u * (.022 - .006 * v), z: 1e9 + i, s: .75 + .25 * v });
    }
    beads.sort((a, b) => a.z - b.z);
    // ground shadow under the coil
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(cx, cy + .01 * u, R0 * 1.25, R0 * FLAT * 1.3, 0, 0, 7); ctx.fill();
    for (const b of beads) {
      let light, dark;
      if (b.rattle) { light = '#cdc6ea'; dark = '#7d74a6'; }
      else {
        const band = Math.sin(b.s * Math.PI * 2 * 18) > .35;    // rattlesnake blotches
        light = band ? '#6a6198' : '#aaa1d4'; dark = band ? '#2a2450' : '#4d4579';
      }
      const g = ctx.createRadialGradient(b.x + b.r * .35, b.y - b.r * .4, b.r * .1, b.x, b.y, b.r);
      g.addColorStop(0, light); g.addColorStop(1, dark);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
    }

    // head: broad spade, angled down towards the viewer
    const hb = beads[beads.length - 1], hx = hb.x - .02 * u, hy = hb.y + .006 * u;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(.18);
    const hg = ctx.createRadialGradient(.01 * u, -.012 * u, .002 * u, 0, 0, .06 * u);
    hg.addColorStop(0, '#b4abdc'); hg.addColorStop(1, '#4d4579');
    ctx.fillStyle = hg; ctx.beginPath();
    ctx.moveTo(.028 * u, -.02 * u);
    ctx.bezierCurveTo(.0, -.036 * u, -.05 * u, -.03 * u, -.072 * u, -.004 * u);
    ctx.quadraticCurveTo(-.078 * u, .006 * u, -.07 * u, .012 * u);
    ctx.bezierCurveTo(-.045 * u, .026 * u, 0, .03 * u, .028 * u, .018 * u);
    ctx.closePath(); ctx.fill();
    // neutral, watchful face: amber eye with a dark vertical pupil, small glint; straight mouth; tongue out
    const SL = snakeLife(performance.now());
    if (SL.open > .05) {
      ctx.fillStyle = '#c9b980'; ctx.beginPath(); ctx.ellipse(-.03 * u, -.011 * u, .0068 * u, .0058 * u * SL.open, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a1530'; ctx.beginPath(); ctx.ellipse(-.03 * u, -.011 * u, .002 * u, .0052 * u * SL.open, 0, 0, 7); ctx.fill();
      if (SL.open > .7) { ctx.fillStyle = '#f2ecff'; ctx.beginPath(); ctx.arc(-.0285 * u, -.0128 * u, .001 * u, 0, 7); ctx.fill(); }
    } else { ctx.strokeStyle = '#2c2650'; ctx.lineWidth = Math.max(.6, u * .0016); ctx.beginPath(); ctx.moveTo(-.037 * u, -.011 * u); ctx.lineTo(-.023 * u, -.011 * u); ctx.stroke(); }
    ctx.fillStyle = '#2c2650'; ctx.beginPath(); ctx.arc(-.062 * u, -.004 * u, .0016 * u, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(30,24,56,.55)'; ctx.lineWidth = Math.max(.6, u * .0018); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-.068 * u, .009 * u); ctx.lineTo(-.014 * u, .011 * u); ctx.stroke();
    ctx.strokeStyle = '#9a6a86'; ctx.lineWidth = Math.max(.7, u * .0028);
    { const k = SL.tongue, tx = -.074 - .026 * k, ty = .008 + .006 * k + SL.wig * .003, fk = .012 * Math.min(1, k), fa = SL.wig * .004;
      ctx.beginPath(); ctx.moveTo(-.074 * u, .008 * u); ctx.quadraticCurveTo(((-.074 + tx) / 2) * u, ((.008 + ty) / 2 + SL.wig * .004) * u, tx * u, ty * u);   // a supple, slightly curving tongue
      ctx.lineTo((tx - fk) * u, (ty - .008 * Math.min(1, k) + fa) * u); ctx.moveTo(tx * u, ty * u); ctx.lineTo((tx - fk) * u, (ty + .006 * Math.min(1, k) + fa) * u); ctx.stroke(); }
    ctx.restore();
    ctx.restore();
  }
  function drawCar(t = .2, scale = 1, flip = false, cxAt = null) {
    const { near, f, H } = geo;
    const [rx, y] = near(t), x = cxAt === null ? rx : geo.W * cxAt;
    const s = H * .28 * f(y) / 1.05 * scale;
    ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, .2 * s, 1.95 * s, .2 * s, 0, 0, 7); ctx.fill();
    const red = lin(0, -1.05 * s, 0, 0, [[0, '#b04050'], [.4, '#7a2236'], [1, '#3a1226']]);
    const side = lin(-1.7 * s, 0, 1.7 * s, 0, [[0, 'rgba(20,10,40,.45)'], [.6, 'rgba(20,10,40,0)'], [1, 'rgba(255,220,200,.08)']]);
    ctx.beginPath(); ctx.moveTo(-1.0 * s, -.6 * s); ctx.lineTo(-.62 * s, -1.02 * s); ctx.lineTo(.5 * s, -1.02 * s); ctx.lineTo(.95 * s, -.6 * s); ctx.closePath();
    ctx.fillStyle = red; ctx.fill(); ctx.fillStyle = side; ctx.fill();
    ctx.fillStyle = lin(-.8 * s, -1 * s, .8 * s, -.6 * s, [[0, '#2a2a4e'], [1, '#55577e']]);
    ctx.beginPath(); ctx.moveTo(-.86 * s, -.62 * s); ctx.lineTo(-.56 * s, -.95 * s); ctx.lineTo(-.08 * s, -.95 * s); ctx.lineTo(-.08 * s, -.62 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -.62 * s); ctx.lineTo(0, -.95 * s); ctx.lineTo(.45 * s, -.95 * s); ctx.lineTo(.8 * s, -.62 * s); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-1.7 * s, -.62 * s, 3.4 * s, .5 * s, .2 * s);
    ctx.fillStyle = red; ctx.fill(); ctx.fillStyle = side; ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,190,.25)'; ctx.lineWidth = Math.max(1, s * .03);
    ctx.beginPath(); ctx.moveTo(-1.55 * s, -.5 * s); ctx.lineTo(1.6 * s, -.5 * s); ctx.stroke();
    for (const wx of [-1.02, 1.02]) {
      ctx.fillStyle = '#1b1530'; ctx.beginPath(); ctx.arc(wx * s, -.12 * s, .3 * s, 0, 7); ctx.fill();
      // spokes: five faint ones, rolling without slipping: angle = distance travelled ÷ tyre radius.
      // Driving left (the car is drawn mirrored), the wheels turn anticlockwise on screen; they speed up, slow down
      // and stop exactly as the car does, because the angle comes straight from its position.
      const roll = (x / (.3 * s)) * (flip ? -1 : 1);
      ctx.strokeStyle = 'rgba(90,80,130,.75)'; ctx.lineWidth = Math.max(1, s * .025); ctx.beginPath();
      for (let k = 0; k < 5; k++) { const a = roll + k * Math.PI * 2 / 5; ctx.moveTo(wx * s, -.12 * s); ctx.lineTo(wx * s + Math.cos(a) * .24 * s, -.12 * s + Math.sin(a) * .24 * s); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,80,130,.5)'; ctx.beginPath(); ctx.arc(wx * s, -.12 * s, .25 * s, 0, 7); ctx.stroke();   // rim
      ctx.fillStyle = '#3a3358'; ctx.beginPath(); ctx.arc(wx * s, -.12 * s, .11 * s, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffe9a8'; ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = s * .3;
    ctx.beginPath(); ctx.arc(1.62 * s, -.42 * s, .06 * s, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
    // two soft, warm headlight beams reaching ahead down the road
    for (const [spread, alpha] of [[.16, .16], [.09, .2]]) {
      const len = 5.2 * s, g = ctx.createLinearGradient(1.62 * s, 0, 1.62 * s + len, 0);
      g.addColorStop(0, `rgba(255,232,170,${alpha})`); g.addColorStop(1, 'rgba(255,232,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(1.62 * s, -.44 * s);
      ctx.lineTo(1.62 * s + len, -.44 * s - len * spread * .5); ctx.lineTo(1.62 * s + len, -.44 * s + len * spread * 1.3);
      ctx.lineTo(1.62 * s, -.38 * s); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function drawGirl() {
    const { near, f, W, H } = geo;
    const [lx, gy0, lh] = near(.8);
    const gy = Math.min(gy0, H * .96), h = H * .36 * 1.1 * f(gy), x = lx - lh - W * .015;   // 10% bigger for her own beat; nudged right, clear of the distant cactus
    ctx.save(); ctx.translate(x, gy);
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, 0, .15 * h, .022 * h, 0, 0, 7); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const HAIR = '#0f0b1f';   // darkest navy: hair must stand out from the ground

    // back hair: falls behind the head to the shoulders, ragged ends
    ctx.fillStyle = HAIR; ctx.beginPath();
    ctx.moveTo(-.085 * h, -.8 * h);
    ctx.quadraticCurveTo(-.11 * h, -.7 * h, -.105 * h, -.6 * h);
    ctx.lineTo(-.085 * h, -.625 * h); ctx.lineTo(-.075 * h, -.585 * h); ctx.lineTo(-.055 * h, -.62 * h);
    ctx.lineTo(.055 * h, -.62 * h); ctx.lineTo(.07 * h, -.59 * h); ctx.lineTo(.085 * h, -.63 * h); ctx.lineTo(.11 * h, -.605 * h);
    ctx.quadraticCurveTo(.115 * h, -.71 * h, .085 * h, -.8 * h);
    ctx.closePath(); ctx.fill();

    // legs
    ctx.strokeStyle = lin(-.1 * h, 0, .1 * h, 0, [[0, '#2a2548'], [1, '#463f6c']]); ctx.lineWidth = .042 * h;
    ctx.beginPath(); ctx.moveTo(-.06 * h, -.3 * h); ctx.lineTo(-.065 * h, -.01 * h); ctx.moveTo(.06 * h, -.3 * h); ctx.lineTo(.07 * h, -.01 * h); ctx.stroke();
    // arms
    ctx.strokeStyle = lin(-.2 * h, 0, .2 * h, 0, [[0, '#2a2548'], [1, '#4a436f']]); ctx.lineWidth = .034 * h;
    ctx.beginPath(); ctx.moveTo(-.08 * h, -.64 * h); ctx.lineTo(-.17 * h, -.42 * h); ctx.moveTo(.08 * h, -.64 * h); ctx.lineTo(.18 * h, -.44 * h); ctx.stroke();
    // dress
    ctx.beginPath(); ctx.moveTo(-.08 * h, -.68 * h); ctx.lineTo(.08 * h, -.68 * h); ctx.lineTo(.19 * h, -.28 * h); ctx.quadraticCurveTo(0, -.25 * h, -.19 * h, -.28 * h); ctx.closePath();
    ctx.fillStyle = lin(-.19 * h, -.6 * h, .19 * h, -.3 * h, [[0, '#2e2a52'], [.6, '#4b4478'], [1, '#3a3462']]); ctx.fill();
    // stains
    ctx.save(); ctx.filter = `blur(${Math.max(.5, h * .004)}px)`; ctx.fillStyle = 'rgba(22,16,40,.85)';
    [[-.07, -.42, .03, .022, .4], [.08, -.35, .024, .017, -.3], [.01, -.55, .02, .015, .2], [-.03, -.33, .014, .011, 0], [-.045, -.47, .008, .016, 0]]
      .forEach(([sx, sy, a, b, r], k) => { const t = girlNow / 1000, d = 1 + .12 * Math.sin(t * .5 + k * 1.9);
        ctx.beginPath(); ctx.ellipse((sx + .004 * Math.sin(t * .23 + k * 2.1)) * h, (sy + .004 * Math.cos(t * .19 + k * 1.3)) * h, a * h * d, b * h * d, r, 0, 7); ctx.fill(); });
    for (const st of newStains(girlNow)) {                       // stains that have appeared since the scene began
      const t = girlNow / 1000, d = 1 + .1 * Math.sin(t * .45 + st.ph);
      ctx.globalAlpha = st.a; ctx.beginPath();
      ctx.ellipse((st.x + .003 * Math.sin(t * .21 + st.ph)) * h, (st.y + .003 * Math.cos(t * .17 + st.ph)) * h, st.ra * h * d, st.rb * h * d, st.rot, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // neck + head (slightly oval, lit from the right)
    ctx.fillStyle = '#332e56'; ctx.fillRect(-.018 * h, -.72 * h, .036 * h, .05 * h);
    const head = ctx.createRadialGradient(.025 * h, -.8 * h, .01 * h, 0, -.785 * h, .085 * h);
    head.addColorStop(0, '#5a5288'); head.addColorStop(1, '#312c54');
    ctx.fillStyle = head; ctx.beginPath(); ctx.ellipse(0, -.785 * h, .068 * h, .078 * h, 0, 0, 7); ctx.fill();

    // crown + ragged fringe on top of the head
    ctx.fillStyle = HAIR; ctx.beginPath();
    ctx.moveTo(-.078 * h, -.77 * h);
    ctx.bezierCurveTo(-.085 * h, -.88 * h, .085 * h, -.885 * h, .08 * h, -.77 * h);
    ctx.lineTo(.06 * h, -.8 * h); ctx.lineTo(.045 * h, -.79 * h); ctx.lineTo(.03 * h, -.81 * h); ctx.lineTo(.01 * h, -.795 * h);
    ctx.lineTo(-.012 * h, -.812 * h); ctx.lineTo(-.03 * h, -.796 * h); ctx.lineTo(-.05 * h, -.808 * h); ctx.lineTo(-.065 * h, -.79 * h);
    ctx.closePath(); ctx.fill();
    // a few flyaway strands
    ctx.strokeStyle = HAIR; ctx.lineWidth = Math.max(.8, .013 * h); ctx.beginPath();
    // a few messy bits on top only, plus a lopsided tuft
    // each strand is rooted just inside the crown outline, so none floats free when she grows on her way out
    [[-.05, -.826, -.08, -.92, -.11, -.91], [-.02, -.84, -.04, -.94, .0, -.96], [.03, -.838, .06, -.93, .09, -.93],
     [.0, -.843, -.02, -.95, -.05, -.98], [.05, -.828, .08, -.94, .06, -.98]]
      .forEach(([a, b, c, d, e, g], k) => { const t = girlNow / 1000, w1 = .007 * Math.sin(t * 1.6 + k * 1.7), w2 = .006 * Math.sin(t * 1.25 + k * 2.4 + 1);
        ctx.moveTo(a * h, b * h); ctx.quadraticCurveTo((c + w1) * h, (d - w1 * .5) * h, (e + w2) * h, (g + w2 * .6) * h); });
    ctx.stroke();
    // lopsided tuft
    ctx.fillStyle = HAIR; ctx.beginPath(); ctx.ellipse(.035 * h, -.865 * h, .045 * h, .02 * h, -.5, 0, 7); ctx.fill();
    ctx.restore();
  }
  // a tumbleweed in the first exam scene: a gust rolls it in from off the left edge, across the road and out on the right,
  // tumbling and taking irregular hops. It passes behind the desk and the road sign.
  let tumbleT0 = 0;
  const TUMBLE_MS = 12500, TW_STOP = 5600, TW_GO = 8000;   // rolls in and slows to a stop on the road (0–5.6 s), rests, then a gust takes it (8 s →)
  // the plant: an airy ball of branching twigs, grown once in 3D from a dense core (unit radius, slightly squat and lumpy)
  const TUMBLE = (() => {
    const R = mulberry(77), segs = [];
    const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
    const turn = (d, ang) => {                 // tilt direction d by ang towards a random perpendicular
      let q = norm([R() - .5, R() - .5, R() - .5]); const k = q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
      q = norm([q[0] - k * d[0], q[1] - k * d[1], q[2] - k * d[2]]);
      return norm([d[0] * Math.cos(ang) + q[0] * Math.sin(ang), d[1] * Math.cos(ang) + q[1] * Math.sin(ang), d[2] * Math.cos(ang) + q[2] * Math.sin(ang)]);
    };
    const SHELL = .62;                        // twigs curl round a shell at about this radius instead of radiating outwards
    const grow = (p, d, L, depth) => {
      for (let i = 0; i < 3; i++) {           // each stem is a crooked run of three short pieces
        d = turn(d, .15 + R() * .35);
        const rl = Math.hypot(...p);
        if (depth > 0 && rl > .05) {          // bend along the surface of the ball: strip some of the outward pull, more the further out
          const n = p.map(c => c / rl), k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
          const pull = rl > SHELL * 1.35 ? 1.6 : rl > SHELL ? .9 : .35;
          if (k > 0 || rl > SHELL * 1.35) d = norm([d[0] - n[0] * k * pull, d[1] - n[1] * k * pull, d[2] - n[2] * k * pull]);
        }
        const q = [p[0] + d[0] * L / 3, p[1] + d[1] * L / 3, p[2] + d[2] * L / 3];
        segs.push({ a: p, b: q, depth }); p = q;
      }
      if (depth >= 5) return;
      const kids = depth === 0 ? 3 : 2 + (R() < .22 ? 1 : 0);
      for (let k = 0; k < kids; k++) grow(p, turn(d, .55 + R() * .6), L * (.6 + R() * .12), depth + 1);
    };
    const N = 16;
    for (let i = 0; i < N; i++) {             // main stems spread evenly over a sphere, then jittered
      const y = 1 - 2 * (i + .5) / N, rr = Math.sqrt(1 - y * y), th = i * 2.399963;
      const d = turn([Math.cos(th) * rr, y, Math.sin(th) * rr], R() * .3);
      grow([d[0] * .04, d[1] * .04, d[2] * .04], d, .3 + R() * .1, 0);
    }
    let m = 0; segs.forEach(sg => { m = Math.max(m, Math.hypot(...sg.b)); });
    segs.forEach(sg => { for (const k of ['a', 'b']) { sg[k] = [sg[k][0] / m, sg[k][1] / m * .88, sg[k][2] / m]; } });   // unit size, a little squat
    // hops: irregular — mostly small skips, the odd big bounce (heights in radii, lengths follow the height)
    const hops = []; for (let i = 0; i < 40; i++) { const h = R() < .22 ? .9 + R() * .7 : .12 + R() * .4; hops.push({ h, len: 2.2 + h * 3.2 }); }
    return { segs, hops };
  })();
  const TW_COL = ['#120e24', '#1a1530', '#241e3c', '#302848'];   // night: a dark silhouette like the scrub, the moon-facing twigs only a touch lighter
  function drawTumbleweed(now) {
    const t = now - tumbleT0; if (t < 0 || t > TUMBLE_MS) return;
    const { W, H, f } = geo;
    // where the road's centre line crosses its path: the one place it comes to rest
    const GY = .8; let tr = .5; for (let lo = 0, hi = 1, i = 0; i < 30; i++) { tr = (lo + hi) / 2; if (geo.near(tr)[1] < GY * H) lo = tr; else hi = tr; }
    const xs = -.07, xm = geo.near(tr)[0] / W, xe = 1.07;
    // position (W units) and speed (0–1): in, easing to a dead stop; still; then a gust picks it up and carries it off
    let xu, spd;
    if (t < TW_STOP) { const v = t / TW_STOP; xu = xs + (xm - xs) * (1 - (1 - v) * (1 - v)); spd = 1 - v; }
    else if (t < TW_GO) { xu = xm; spd = 0; }
    else { const v = (t - TW_GO) / (TUMBLE_MS - TW_GO); xu = xm + (xe - xm) * v * v; spd = Math.min(1, v * 1.6); }
    const x = xu * W;
    const gy = H * (GY + .006 * Math.sin(x / W * 3.1));                   // its line across the land, behind the desk
    const r = H * .075 * f(gy);
    // hop: walk the precomputed hops along the distance travelled; each is a parabola, scaled by speed so it settles as it stops
    const dist = (x + .07 * W) / r; let acc = 0, hop = 0, land = 1;
    const lift = Math.min(1, spd * 1.4);
    for (const hp of TUMBLE.hops) { if (dist < acc + hp.len) { const fr = (dist - acc) / hp.len; hop = 4 * fr * (1 - fr) * hp.h * r * lift; land = Math.min(fr, 1 - fr); break; } acc += hp.len; }
    const squash = 1 - .07 * lift * Math.exp(-land * 18);                  // springy: a slight squash at each touchdown
    // rolling right: turns clockwise by distance ÷ radius; the sideways wobble also follows distance, so at rest it is completely still
    const roll = dist, yaw = .5 * Math.sin(dist * .16) + .3 * Math.sin(dist * .067 + 1), tilt = .25 * Math.sin(dist * .11 + 2);
    const cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    const tf = ([px, py, pz]) => {
      let X = px * cy + pz * sy, Z = -px * sy + pz * cy, Y = py;           // wobble about the vertical
      let Y2 = Y * ct - Z * st; Z = Y * st + Z * ct; Y = Y2;               // and a little about the horizontal
      return [X * cr - Y * sr, X * sr + Y * cr, Z];                       // roll in the screen plane
    };
    ctx.save();
    // soft shadow on the ground, smaller and fainter while it's in the air
    const air = Math.min(1, hop / (r * 1.5));
    ctx.fillStyle = `rgba(14,10,28,${.42 * (1 - .65 * air)})`;
    ctx.beginPath(); ctx.ellipse(x, gy, r * (1 - .3 * air), r * .14 * (1 - .3 * air), 0, 0, 7); ctx.fill();
    ctx.translate(x, gy - r * squash - hop); ctx.scale(1 + (1 - squash) * .6, squash);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const paths = TW_COL.map(() => [new Path2D(), new Path2D(), new Path2D()]);   // [shade][thickness]
    for (const sg of TUMBLE.segs) {
      const A = tf(sg.a), B = tf(sg.b), z = (A[2] + B[2]) / 2;
      const lit = z * .7 + ((A[0] + B[0]) / 2 - (A[1] + B[1]) / 2) * .22;   // nearer, and towards the moon (upper right) → paler
      const shade = lit < -.3 ? 0 : lit < .05 ? 1 : lit < .4 ? 2 : 3;
      const w = sg.depth <= 1 ? 0 : sg.depth <= 3 ? 1 : 2;
      const pth = paths[shade][w]; pth.moveTo(A[0] * r, A[1] * r); pth.lineTo(B[0] * r, B[1] * r);
    }
    const widths = [.026, .016, .01];   // fine twigs; the core stems only a little thicker
    paths.forEach((byW, k) => byW.forEach((pth, w) => { ctx.strokeStyle = TW_COL[k]; ctx.lineWidth = Math.max(.5, r * widths[w]); ctx.stroke(pth); }));
    ctx.restore();
  }
  // a bat in the girl scene: it fades in beside the moon, flits in an arc round it, then flies off into the distance
  let batT0 = 0;
  const BAT_MS = 11000, BAT_ARC = .36;         // ~4 s around the moon, then ~7 s receding
  function batPath(u) {                        // → [x, y, scale, tilt]
    const { W, H } = geo;
    const mx = W - .33 * W - .085 * H, my = .14 * H + .085 * H, R = .15 * H;     // the moon's centre (same as the CSS)
    const a0 = Math.PI * .9, a1 = Math.PI * 1.75;                                 // from left of the moon, over the top, to its upper right
    const arcAt = a => [mx + R * Math.cos(a), my + R * .8 * Math.sin(a)];
    if (u < BAT_ARC) { const a = a0 + (a1 - a0) * eInOut(u / BAT_ARC); return [...arcAt(a), 1, .15 * Math.sin(a)]; }
    // then a gentle curve down and away into the distance, above the far ridge, shrinking as it goes
    const v = eInOut((u - BAT_ARC) / (1 - BAT_ARC)), q = 1 - v, [x0, y0] = arcAt(a1);
    const cx = x0 + .12 * H, cy = y0 + .12 * H, x1 = W * .47, y1 = H * .29;   // ends in open sky above the far ridge
    return [q * q * x0 + 2 * q * v * cx + v * v * x1, q * q * y0 + 2 * q * v * cy + v * v * y1, 1 - .88 * v, -.1];
  }
  function drawBat(now) {
    const u = (now - batT0) / BAT_MS; if (u < 0 || u > 1) return;
    const [x, y0, sc, tilt] = batPath(u), H = geo.H;
    const y = y0 + .006 * H * sc * Math.sin(now / 160);                              // a little flutter
    const t = now / 1000, fl = Math.sin(t * Math.PI * 2 * 3.2), s = H * .032 * sc;   // wingspan scale; quick wingbeats
    ctx.save(); ctx.globalAlpha = Math.min(1, u / .08) * Math.min(1, (1 - u) / .15);   // fades in by the moon, out in the distance
    ctx.translate(x, y); ctx.rotate(tilt);
    // subtle: only just lighter than the night sky, no glow; the moon behind it gives the contrast
    ctx.fillStyle = lin(-s, -.3 * s, s, .2 * s, [[0, '#1f1b3c'], [.6, '#2c2850'], [1, '#3a3462']]);
    for (const sd of [-1, 1]) {
      const tipY = -fl * .5, wrY = -.18 - fl * .32;
      ctx.beginPath();
      ctx.moveTo(sd * .06 * s, -.06 * s);
      ctx.quadraticCurveTo(sd * .3 * s, (wrY - .05) * s, sd * .5 * s, wrY * s);          // leading edge to the wrist
      ctx.quadraticCurveTo(sd * .8 * s, (tipY - .05) * s, sd * 1.0 * s, tipY * s);         // out to the wing tip
      // scalloped trailing edge back to the body
      const pts = [[.78, tipY * .55 + .14], [.52, wrY * .35 + .2], [.28, .16], [.07, .1]];
      let px = 1.0, py = tipY;
      for (const [qx, qy] of pts) { ctx.quadraticCurveTo(sd * (px + qx) / 2 * s, ((py + qy) / 2 - .09) * s, sd * qx * s, qy * s); px = qx; py = qy; }
      ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(0, 0, .07 * s, .13 * s, 0, 0, 7); ctx.fill();                     // body
    ctx.beginPath(); ctx.moveTo(-.05 * s, -.1 * s); ctx.lineTo(-.04 * s, -.22 * s); ctx.lineTo(-.01 * s, -.13 * s);   // ears
    ctx.lineTo(.01 * s, -.13 * s); ctx.lineTo(.04 * s, -.22 * s); ctx.lineTo(.05 * s, -.1 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  let dir = 0, speed = 0, minute = Math.PI * 2 * (10 / 60), last = performance.now(), clockSteps = 0, clockDropT0 = 0;
  const CLOCK_DROP_MS = 3600;
  function clockHang(now) {            // 1 = hanging in place, 0 = pulled up out of the sky
    if (MOVE.clock.mode === 'out') return 1 - eInOut(MOVE.clock.p);
    const u = Math.max(0, Math.min(1, (now - clockDropT0) / (reduce ? 1 : CLOCK_DROP_MS)));
    return 1 - Math.pow(1 - u, 3) + .035 * Math.sin(u * Math.PI) * u;     // lowered on its string, a slight settle at the end
  }
  function clockFrame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    speed += (dir * Math.PI * 2 * .9 - speed) * Math.min(1, dt * 2.5);     // ease towards ~0.9 turns per second
    minute += speed * dt;
    const W = geo.W, H = geo.H, c = ctx;
    // long string: the clock hangs just above and beside the manager's head
    const ax = W * CLOCK_X, ay = 0, len = H * .55, r = H * .075;
    const sway = reduce ? 0 : .025 * Math.sin(now / 1000 * Math.PI * 2 / 7);   // slow, subtle sway
    c.save(); c.translate(ax, ay - (len + r * 1.6) * (1 - clockHang(now))); c.rotate(sway);
    // string
    c.strokeStyle = 'rgba(200,190,225,.55)'; c.lineWidth = Math.max(1, H * .0018);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, len - r); c.stroke();
    // small ring at the top of the clock
    c.lineWidth = Math.max(1, H * .003); c.strokeStyle = '#8d84b4';
    c.beginPath(); c.arc(0, len - r - H * .008, H * .008, 0, 7); c.stroke();
    c.translate(0, len);
    // rim and face (moonlit, the mask's bone-to-lilac palette)
    const rim = c.createLinearGradient(-r, -r, r, r); rim.addColorStop(0, '#5d5686'); rim.addColorStop(1, '#2c2650');
    c.fillStyle = rim; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    const face = c.createRadialGradient(r * .3, -r * .35, r * .05, 0, 0, r * .9);
    face.addColorStop(0, '#e2d9c8'); face.addColorStop(.6, '#b9b0b6'); face.addColorStop(1, '#7d7594');
    c.fillStyle = face; c.beginPath(); c.arc(0, 0, r * .86, 0, 7); c.fill();
    // ticks
    c.strokeStyle = '#2a2450'; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, r0 = r * (i % 3 ? .7 : .64), r1 = r * .78;
      c.lineWidth = r * (i % 3 ? .03 : .05);
      c.beginPath(); c.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0); c.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); c.stroke();
    }
    // motion-blur fan behind the minute hand
    const blur = Math.min(1, Math.abs(speed) / (Math.PI * 2 * .9));
    if (blur > .02) {
      const back = -Math.sign(speed) * 1.2 * blur;
      const g = c.createConicGradient ? null : null;
      c.fillStyle = `rgba(42,36,80,${.22 * blur})`;
      c.beginPath(); c.moveTo(0, 0);
      const a0 = minute - Math.PI / 2, a1 = a0 + back;
      c.arc(0, 0, r * .66, Math.min(a0, a1), Math.max(a0, a1)); c.closePath(); c.fill();
    }
    // hands
    const hand = (ang, l, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(-Math.sin(ang) * l * .15, Math.cos(ang) * l * .15); c.lineTo(Math.sin(ang) * l, -Math.cos(ang) * l); c.stroke(); };
    c.strokeStyle = '#1d1838'; hand(minute / 12 + Math.PI * 2 * (4 / 12), r * .45, r * .07);
    c.strokeStyle = '#231e40'; hand(minute, r * .66, r * .045);
    c.fillStyle = '#1d1838'; c.beginPath(); c.arc(0, 0, r * .06, 0, 7); c.fill();
    c.restore();
  }
  let _rc = null;
  const riderCanvas = (w, h) => { if (!_rc) _rc = makeCanvas(); if (_rc.width !== w || _rc.height !== h) { _rc.width = w; _rc.height = h; } return _rc; };
  const RUNNER_X = .875;   // between the near cactus and the far-right shrub
  const T = { x: null, wait: 0, runX: RUNNER_X, runA: 1, runStop: false, rider: 0 };
  function drawTrainScene() {
    const { W, H, f } = geo;
    const ty = H * .68, u = H * f(ty);                     // track line and perspective unit there
    const px = W * .3;                                     // platform centre

    // --- platform: a small raised wooden halt on stilts, with plank deck, steps and a bench
    const pw = u * 1.0, pl = px - pw / 2, yb = ty - u * .03, yd = yb - u * .075, depth = u * .022;   // beyond the track
    // stilts and cross-brace under the deck
    ctx.fillStyle = '#1d1838';
    for (let i = 0; i <= 6; i++) ctx.fillRect(pl + u * .02 + i * (pw - u * .05) / 6, yd + u * .02, u * .018, yb - yd - u * .02);
    ctx.strokeStyle = '#1d1838'; ctx.lineWidth = Math.max(1, u * .008);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const x0 = pl + u * .03 + i * (pw - u * .05) / 6, x1 = x0 + (pw - u * .05) / 6; ctx.moveTo(x0, yd + u * .025); ctx.lineTo(x1, yb - u * .005); }
    ctx.stroke();
    // deck top (seen slightly from above) and front fascia
    ctx.fillStyle = lin(0, yd - depth, 0, yd, [[0, '#6b628f'], [1, '#544c80']]);
    ctx.beginPath(); ctx.moveTo(pl + u * .015, yd - depth); ctx.lineTo(pl + pw - u * .015, yd - depth); ctx.lineTo(pl + pw, yd); ctx.lineTo(pl, yd); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,24,56,.45)'; ctx.lineWidth = Math.max(.6, u * .003);
    ctx.beginPath(); for (let i = 1; i < 14; i++) { const x = pl + i * pw / 14; ctx.moveTo(x + u * .006, yd - depth); ctx.lineTo(x, yd); } ctx.stroke();
    ctx.fillStyle = '#2c2650'; ctx.fillRect(pl, yd, pw, u * .022);
    // steps down at the right-hand end
    ctx.fillStyle = '#3a3462';
    for (let i = 0; i < 3; i++) { const sx = pl + pw + i * u * .035, sy = yd + i * (yb - yd) / 3; ctx.fillRect(sx, sy, u * .04, u * .012); }
    ctx.fillStyle = '#1d1838'; ctx.beginPath(); ctx.moveTo(pl + pw, yd); ctx.lineTo(pl + pw + u * .11, yb); ctx.lineTo(pl + pw + u * .1, yb); ctx.lineTo(pl + pw - u * .005, yd + u * .01); ctx.closePath(); ctx.fill();
    // bench at the left end
    const bx0 = pl + u * .1;
    ctx.fillStyle = '#231e3e';
    ctx.fillRect(bx0, yd - depth * .5 - u * .07, u * .2, u * .014);                       // seat
    ctx.fillRect(bx0, yd - depth * .5 - u * .13, u * .2, u * .012);                       // backrest
    ctx.fillRect(bx0 + u * .01, yd - depth * .5 - u * .13, u * .01, u * .13);             // legs / uprights
    ctx.fillRect(bx0 + u * .18, yd - depth * .5 - u * .13, u * .01, u * .13);

    // --- lamp: upside-down L, warm cone of light onto the figure
    const lx = px + u * .2, top = yd - depth * .5 - u * .95, armL = u * .2;
    ctx.fillStyle = '#17132c';
    ctx.fillRect(lx - u * .008, top, u * .016, u * .95);   // post stands on the deck
    ctx.fillRect(lx - armL, top, armL, u * .014);
    ctx.beginPath(); ctx.moveTo(lx - armL - u * .03, top + u * .04); ctx.lineTo(lx - armL + u * .03, top + u * .04); ctx.lineTo(lx - armL + u * .015, top); ctx.lineTo(lx - armL - u * .015, top); ctx.closePath(); ctx.fill();
    const bx = lx - armL, by = top + u * .04;
    const cone = ctx.createLinearGradient(0, by, 0, yd);
    cone.addColorStop(0, 'rgba(255,220,150,.32)'); cone.addColorStop(1, 'rgba(255,220,150,.04)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(bx - u * .025, by); ctx.lineTo(bx + u * .025, by); ctx.lineTo(bx + u * .2, yd); ctx.lineTo(bx - u * .2, yd); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.fillStyle = '#ffe2a0'; ctx.shadowColor = 'rgba(255,214,130,.9)'; ctx.shadowBlur = u * .06;
    ctx.beginPath(); ctx.ellipse(bx, by, u * .022, u * .008, 0, 0, 7); ctx.fill(); ctx.restore();

    // --- people
    const h = u * .45;
    const st = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a * h, b * h) : ctx.moveTo(a * h, b * h)); ctx.stroke(); };
    const standing = (x0, y0, alpha, warm) => {
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x0, y0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const limb = warm ? lin(-.2 * h, 0, .2 * h, 0, [[0, '#4a4276'], [1, '#6e659e']]) : lin(-.2 * h, 0, .2 * h, 0, [[0, '#2a2548'], [1, '#463f6c']]);
      st([[-.05, -.3], [-.055, -.01]], .045, limb); st([[.05, -.3], [.055, -.01]], .045, limb);
      ctx.beginPath(); ctx.moveTo(-.1 * h, -.79 * h); ctx.lineTo(.1 * h, -.79 * h); ctx.lineTo(.15 * h, -.3 * h);
      ctx.quadraticCurveTo(0, -.27 * h, -.15 * h, -.3 * h); ctx.closePath();
      ctx.fillStyle = warm ? lin(-.15 * h, -.8 * h, .15 * h, -.3 * h, [[0, '#7a70a8'], [.6, '#5d5590'], [1, '#463f70']])
                           : lin(-.15 * h, -.7 * h, .15 * h, -.3 * h, [[0, '#38325e'], [.6, '#504981'], [1, '#433d70']]); ctx.fill();
      st([[-.1, -.76], [-.135, -.46]], .036, limb); st([[.1, -.76], [.135, -.46]], .036, limb);
      st([[0, -.785], [0, -.83]], .036, warm ? '#5a5288' : '#332e56');
      const hd = ctx.createRadialGradient(0, -.91 * h, .008 * h, 0, -.885 * h, .07 * h);
      hd.addColorStop(0, warm ? '#a198c8' : '#5a5288'); hd.addColorStop(1, warm ? '#5a5288' : '#312c54');
      ctx.fillStyle = hd; ctx.beginPath(); ctx.ellipse(0, -.885 * h, .058 * h, .068 * h, 0, 0, 7); ctx.fill();
      ctx.restore();
    };
    if (T.wait > .01) standing(bx, yd - depth * .5, T.wait, true);
    // --- track: two rails and sleepers, the full width
    ctx.fillStyle = '#231e3e';
    for (let x = 0; x < W; x += u * .07) ctx.fillRect(x, ty - u * .004, u * .025, u * .012);
    ctx.strokeStyle = '#4a4372'; ctx.lineWidth = Math.max(1, u * .006);
    ctx.beginPath(); ctx.moveTo(0, ty - u * .004); ctx.lineTo(W, ty - u * .004); ctx.moveTo(0, ty + u * .004); ctx.lineTo(W, ty + u * .004); ctx.stroke();

    // --- the train: locomotive + 3 carriages, moving left; front at T.x (W units)
    if (T.x !== null) {
    const th = u * 1.0, carL = th * 4.2, gap = th * .12, base = ty - u * .004 - th * .02;
    const fx = T.x * W;
    // running gear: bogies with wheels on the rail, spokes turning as the train moves
    const railY = ty - u * .004, wr = th * .075, spin = fx / wr;
    const wheel = (cx) => {
      const cy = railY - wr;
      ctx.fillStyle = '#120e24'; ctx.beginPath(); ctx.arc(cx, cy, wr, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3a3462'; ctx.lineWidth = Math.max(.8, wr * .16); ctx.beginPath(); ctx.arc(cx, cy, wr * .78, 0, 7); ctx.stroke();
      ctx.lineWidth = Math.max(.6, wr * .1); ctx.beginPath();
      for (let k = 0; k < 3; k++) { const a = spin + k * Math.PI / 3; ctx.moveTo(cx - Math.cos(a) * wr * .75, cy - Math.sin(a) * wr * .75); ctx.lineTo(cx + Math.cos(a) * wr * .75, cy + Math.sin(a) * wr * .75); }
      ctx.stroke();
    };
    const bogie = (cx) => {
      ctx.fillStyle = '#15112a'; ctx.fillRect(cx - th * .3, railY - wr * 1.6, th * .6, wr * .7);   // frame
      wheel(cx - th * .17); wheel(cx + th * .17);
    };
    // locomotive
    ctx.fillStyle = '#1a1632';
    ctx.beginPath();
    ctx.moveTo(fx + th * .5, base - th); ctx.lineTo(fx + carL, base - th); ctx.lineTo(fx + carL, base - th * .1);
    ctx.lineTo(fx, base - th * .1); ctx.quadraticCurveTo(fx - th * .05, base - th * .55, fx + th * .5, base - th); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c2650'; ctx.fillRect(fx + th * .5, base - th, carL - th * .5, th * .05);       // roof highlight
    bogie(fx + carL * .25); bogie(fx + carL * .75);
    ctx.save(); ctx.fillStyle = 'rgba(255,226,160,.85)'; ctx.shadowColor = 'rgba(255,210,130,.9)'; ctx.shadowBlur = th * .2;
    ctx.beginPath(); ctx.moveTo(fx + th * .32, base - th * .82); ctx.lineTo(fx + th * .9, base - th * .82); ctx.lineTo(fx + th * .9, base - th * .55); ctx.lineTo(fx + th * .12, base - th * .55); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(fx + th * .06, base - th * .3, th * .05, 0, 7); ctx.fill(); ctx.restore();
    const beam = ctx.createLinearGradient(fx, 0, fx - th * 3, 0);
    const beamIn = Math.max(0, Math.min(1, (W - fx) / (th * 1.2)));        // the headlight beam grows in as the nose comes on screen, never ahead of it
    beam.addColorStop(0, `rgba(255,232,170,${.22 * beamIn})`); beam.addColorStop(1, 'rgba(255,232,170,0)');
    ctx.fillStyle = beam; ctx.beginPath(); ctx.moveTo(fx + th * .06, base - th * .34); ctx.lineTo(fx - th * 3, base - th * .5); ctx.lineTo(fx - th * 3, base - th * .05); ctx.lineTo(fx + th * .06, base - th * .26); ctx.closePath(); ctx.fill();
    // carriages with lit windows
    const winW = th * .34, winH = th * .3, step = th * .52;
    let riderWin = null;
    for (let c = 0; c < 3; c++) {
      const cx0 = fx + carL + gap + c * (carL + gap);
      ctx.fillStyle = '#1a1632'; ctx.beginPath(); ctx.roundRect(cx0, base - th, carL, th * .9, th * .1); ctx.fill();
      ctx.fillStyle = '#2c2650'; ctx.fillRect(cx0 + th * .1, base - th, carL - th * .2, th * .05);
      ctx.fillStyle = '#120e24'; ctx.fillRect(cx0 - gap, base - th * .7, gap, th * .5);             // coupling
      bogie(cx0 + carL * .18); bogie(cx0 + carL * .82);
      ctx.save(); ctx.shadowColor = 'rgba(255,210,130,.8)'; ctx.shadowBlur = th * .15;
      for (let k = 0; k < 7; k++) {
        const wx = cx0 + th * .32 + k * step, dim = (c * 7 + k) % 5 === 3;
        ctx.fillStyle = dim ? 'rgba(255,214,140,.35)' : 'rgba(255,224,160,.9)';
        ctx.beginPath(); ctx.roundRect(wx, base - th * .72, winW, winH, th * .04); ctx.fill();
        if (c === 1 && k === 3) riderWin = [wx, base - th * .72];
      }
      ctx.restore();
    }
    // the rider's silhouette, inside the lit window. It's drawn fully opaque on its own small canvas first,
    // then that one image fades in, so it fades as a single shape (no darker overlaps showing the parts).
    if (T.rider > .01 && riderWin) {
      const [wx, wy] = riderWin, pad = 2;
      const off = riderCanvas(Math.ceil(winW) + pad * 2, Math.ceil(winH) + pad * 2), o = off.getContext('2d');
      o.clearRect(0, 0, off.width, off.height);
      o.save(); o.translate(pad, pad);
      o.beginPath(); o.roundRect(0, 0, winW, winH, th * .04); o.clip();
      o.fillStyle = '#1d1838';
      const X = a => winW * a, Y = b => winH * b;
      // design A turned 90°: side-on, against the right of the window, ~1/4 of its width
      o.beginPath(); o.ellipse(X(.84), Y(.5), winW * .105, winH * .16, 0, 0, Math.PI * 2); o.fill();      // head
      o.fillRect(X(.8), Y(.58), winW * .1, winH * .3);                                                   // neck
      o.beginPath(); o.moveTo(X(.7), Y(1.02)); o.quadraticCurveTo(X(.7), Y(.8), X(.82), Y(.74));
      o.lineTo(X(.92), Y(.74)); o.quadraticCurveTo(X(1.01), Y(.76), X(1.01), Y(1.02)); o.closePath(); o.fill(); // upper body
      // the lit window warms the profile: a yellow wash from the glass side, only on the figure
      o.globalCompositeOperation = 'source-atop';
      const warm = o.createLinearGradient(X(.66), 0, X(.95), 0);
      warm.addColorStop(0, 'rgba(255,205,130,.55)'); warm.addColorStop(.45, 'rgba(255,205,130,.18)'); warm.addColorStop(1, 'rgba(255,205,130,0)');
      o.fillStyle = warm; o.fillRect(0, 0, winW, winH);
      o.globalCompositeOperation = 'source-over';
      o.restore();
      ctx.save(); ctx.globalAlpha = T.rider; ctx.drawImage(off, wx - pad, wy - pad); ctx.restore();
    }
    T.riderWinOffset = (riderWin ? riderWin[0] + winW / 2 - fx : 0) / W;
    T.px = px / W;
    }

  }
  function drawLateRunner() {
    if (T.runX === null) return;
    const { W, H, f } = geo, y = H * .79, h = H * .45 * f(y), x = T.runX * W;
    const st = (pts, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w * h; ctx.beginPath(); pts.forEach(([a, b], i) => i ? ctx.lineTo(a * h, b * h) : ctx.moveTo(a * h, b * h)); ctx.stroke(); };
    ctx.save(); ctx.globalAlpha = T.runA; ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = COL.shadow; ctx.beginPath(); ctx.ellipse(0, 0, .15 * h, .022 * h, 0, 0, 7); ctx.fill();
    const nearC = lin(-.2 * h, 0, .2 * h, 0, [[0, '#4d4579'], [1, '#7a71a8']]), farC = '#3e3868';   // lifted off the dark ground
    // frozen mid-stride, exactly like the example-1 runner: no animation
    st([[.0, -.46], [.09, -.27], [.22, -.2], [.25, -.23]], .042, farC);
    st([[-.05, -.73], [.06, -.62], [.1, -.53]], .034, farC);
    ctx.beginPath(); ctx.moveTo(-.105 * h, -.79 * h); ctx.lineTo(-.035 * h, -.78 * h); ctx.lineTo(.07 * h, -.45 * h);
    ctx.quadraticCurveTo(-.02 * h, -.41 * h, -.11 * h, -.46 * h); ctx.closePath();
    ctx.fillStyle = lin(-.12 * h, -.75 * h, .08 * h, -.45 * h, [[0, '#544c80'], [.6, '#7d74ac'], [1, '#655c94']]); ctx.fill();
    st([[-.03, -.46], [-.17, -.35], [-.12, -.07], [-.19, -.02]], .042, nearC);
    st([[-.08, -.74], [-.17, -.62], [-.26, -.67]], .034, nearC);
    st([[-.075, -.785], [-.09, -.83]], .034, '#5a5288');
    const hd = ctx.createRadialGradient(-.085 * h, -.9 * h, .008 * h, -.105 * h, -.885 * h, .07 * h);
    hd.addColorStop(0, '#9a90c6'); hd.addColorStop(1, '#5a5288');
    ctx.fillStyle = hd; ctx.beginPath(); ctx.ellipse(-.105 * h, -.885 * h, .056 * h, .066 * h, -.2, 0, 7); ctx.fill();
    ctx.restore();
  }
  let busy = false, stage2 = 0, trainUntil = 0;   // trainUntil: when the current or scheduled run ends   // 0 = ready for "missed", 1 = ready for "caught", 2 = done
  const easeOut = u => 1 - Math.pow(1 - u, 3), easeIn = u => u * u * u;
  const arrive = u => 1 - Math.pow(1 - u, 2);   // the train glides in at a gentler speed and brakes smoothly to its stop
  function run(caught) {
    if (busy) return; busy = true;
    T.rider = 0;
    T.x = 1.05; measureTrain();                                   // measures the window offset
    const stopX = T.px - T.riderWinOffset, startX = 1.05, endX = -2.4;
    let seq;
    if (!caught) {
      T.x = startX; T.runX = RUNNER_X; T.runA = 1; T.wait = 0;
      seq = [[4800, u => { T.x = startX + (stopX - startX) * arrive(u); }],
             [3000, () => {}],
             [4600, u => { T.x = stopX + (endX - stopX) * easeIn(u); }]];
    } else {
      T.x = null;
      seq = [[1600, u => { T.runA = 1 - u; T.wait = u; }],
             [4800, u => { T.runA = 0; T.x = startX + (stopX - startX) * arrive(u); }],
             [3000, u => { T.wait = Math.max(0, 1 - u * 2); T.rider = Math.max(0, Math.min(1, (u - .45) * 2.2)); }],
             [4600, u => { T.x = stopX + (endX - stopX) * easeIn(u); }]];
    }
    let k = 0, t0 = performance.now();
    trainUntil = t0 + (reduce ? 0 : seq.reduce((n, [d]) => n + d, 0));
    const step = now => {
      const [dur, fn] = seq[k], u = Math.min(1, (now - t0) / (reduce ? 1 : dur));
      fn(u);
      if (u >= 1) { k++; t0 = now; if (k >= seq.length) { T.x = null; busy = false; return; } }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- the mist's slow motion and its blink (roughly every 15 s: shut to dark, then open again)
  let mistNow = 0, nextBlink = performance.now() + 15000, blinkAt = -1;
  function mistBlink(now) {
    if (blinkAt < 0 && now >= nextBlink) { blinkAt = now; nextBlink = now + 13000 + Math.random() * 4000; }
    if (blinkAt < 0) return 1;
    const u = now - blinkAt;                                  // close 220ms, stay dark 380ms, open 320ms
    if (u < 220) return 1 - u / 220;
    if (u < 600) return 0;
    if (u < 920) return (u - 600) / 320;
    blinkAt = -1; return 1;
  }

  const eOut = u => 1 - Math.pow(1 - u, 3), eIn = u => u * u * u, eInOut = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  const CLOCK_X = .41;   // the hanging clock's string, as a fraction of the width
  let gardenT0 = 0, paperNow = 0, examShuffle = false, examCup = false, deskAlt = false, girlNow = 0, deskTap = false, tapNext = 0, tapAt = -1;
  const cactusGrow = () => .7 + .9 * eOut(Math.min(1, Math.max(0, (performance.now() - gardenT0 - 3000) / 50000)));   // the watered cactus grows: 0.7× → 1.6× over ~50 s
  function cactusBranch() {             // pops out ~14 s after the scene settles, with a small overshoot (like the shrubs)
    const u = (performance.now() - gardenT0 - 17000) / 900;
    if (u <= 0) return 0; if (u >= 1) return 1;
    return u < .6 ? 1.2 * (1 - Math.pow(1 - u / .6, 3)) : 1.2 - .2 * ((u - .6) / .4);
  }
  function footTap(now) {                       // three gentle taps, every 13–17 s
    if (tapAt < 0 && tapNext > 0 && now >= tapNext) tapAt = now;
    if (tapAt < 0) return 0;
    const u = now - tapAt; if (u > 1500) { tapAt = -1; tapNext = now + 13000 + Math.random() * 4000; return 0; }
    return .012 * Math.abs(Math.sin(u / 1500 * Math.PI * 3));
  }
  // the exam paper: rests, then about every 15 s the corner is lifted twice, slowly (~4 s), then rests again
  let fiddleNext = 0, fiddleAt = -1;
  function paperFiddle(now) {
    if (fiddleAt < 0 && fiddleNext > 0 && now >= fiddleNext) fiddleAt = now;
    if (fiddleAt < 0) return 0;
    const u = now - fiddleAt;
    if (u > 4000) { fiddleAt = -1; fiddleNext = now + 13000 + Math.random() * 4000; return 0; }
    return .5 - .5 * Math.cos(u / 4000 * Math.PI * 2 * 2);
  }
  // the girl's dress slowly collects more stains: one every 15–30 s, of differing sizes, each fading in over ~4 s
  const STAINS = { list: [], next: 0 };
  function newStains(now) {
    if (STAINS.next > 0 && now >= STAINS.next && STAINS.list.length < 14) {
      const y = -.64 + Math.random() * .33, half = .08 + .11 * ((y + .68) / .4), ra = .007 + Math.random() * .02;
      STAINS.list.push({ x: (Math.random() * 2 - 1) * half * .8, y, ra, rb: ra * (.6 + Math.random() * .5), rot: Math.random() * 3, ph: Math.random() * 6.28, t0: now, a: 0 });
      STAINS.next = now + 15000 + Math.random() * 15000;
    }
    for (const st of STAINS.list) st.a = Math.min(1, (now - st.t0) / 4000);
    return STAINS.list;
  }
  // ---- snake idle life: one thing at a time — a tongue flick OR a tail rattle (chosen at random), 14–22 s apart,
  //      so you're left waiting to see which comes next. Blinks are separate and never land on top of either.
  const SN = { evNext: 0, evAt: -1, ev: null, amp: 1, blinkNext: 0, blinkAt: -1, tailAt: -1 };
  function snakeLife(now) {
    let open = 1, tongue = 1, wig = Math.sin(now / 240) * .3;
    if (SN.evAt < 0 && SN.evNext > 0 && now >= SN.evNext && SN.blinkAt < 0) {
      SN.ev = Math.random() < .5 ? 'tongue' : 'tail'; SN.evAt = now; SN.amp = .7 + Math.random() * .6;
    }
    SN.tailAt = SN.ev === 'tail' ? SN.evAt : -1;
    if (SN.evAt >= 0) {
      const u = now - SN.evAt;
      if (SN.ev === 'tongue') { const env = Math.pow(Math.sin(Math.PI * Math.min(1, u / 1200)), .7);
        tongue = 1 + .5 * env * Math.sin(u / 1200 * Math.PI * 2 * 3 - Math.PI / 2) + .25 * env; wig = env * Math.sin(u / 70); }
      if (u >= 1200) { SN.evAt = -1; SN.tailAt = -1; SN.evNext = now + 14000 + Math.random() * 8000; }
    }
    if (SN.blinkNext > 0 && SN.blinkAt < 0 && SN.evAt < 0 && now >= SN.blinkNext) SN.blinkAt = now;
    if (SN.blinkAt >= 0) {
      const u = now - SN.blinkAt;
      open = u < 180 ? 1 - u / 180 : u < 430 ? 0 : u < 690 ? (u - 430) / 260 : 1;
      if (u >= 690) { SN.blinkAt = -1; SN.blinkNext = now + 15000 + Math.random() * 6000; }
    }
    return { open, tongue, wig };
  }
  function snakeRattle(i) {
    if (SN.tailAt < 0) return 0;
    const u = performance.now() - SN.tailAt; if (u > 1200) return 0;
    return .006 * SN.amp * (i / 8) * Math.sin(u / 28 + i) * Math.sin(Math.PI * u / 1200);
  }

  // ================= BEATS =================
  // per-beat motion: 'in' plays on entry, 'out' on exit; p goes 0 → 1
  const MOVE = { car: { mode: null, p: 1 }, snake: { mode: null, p: 1 }, girl: { mode: null, p: 1 }, clock: { mode: null, p: 1 } };
  function startMove(key, mode, ms, delay = 0) { Object.assign(MOVE[key], { mode, ms: reduce ? 1 : ms, t0: performance.now() + delay, p: 0 }); }
  function moveTick(now) { for (const m of Object.values(MOVE)) if (m.mode) { m.p = Math.max(0, Math.min(1, (now - m.t0) / m.ms)); if (m.p >= 1 && m.mode === 'in') m.mode = null; } }
  function carX() {                    // car centre in W units
    const base = geo.near(.3)[0] / geo.W, m = MOVE.car;
    if (m.mode === 'in') return 1.5 + (base - 1.5) * eOut(m.p);
    if (m.mode === 'out') return base + (-.45 - base) * eIn(m.p);
    return base;
  }
  // arrival from below the bottom edge (times in ms of the 'in' move):
  //   hidden → the head pokes up quickly (with a small overshoot) → a short pause, looking → the whole snake rises into place
  const SNAKE_IN = 6800, SN_POP = [300, 750], SN_RISE = [1900, 6800];
  const SN_HIDDEN = .4, SN_PEEK = .28;         // vertical offsets in H units: head just below the edge / head and a little neck showing
  function snakeRiseY() {
    const m = MOVE.snake, t = m.p * SNAKE_IN;
    if (t < SN_POP[0]) return SN_HIDDEN;
    if (t < SN_POP[1]) { const v = (t - SN_POP[0]) / (SN_POP[1] - SN_POP[0]), c = 1.9;   // ease-out-back: a quick pop
      return SN_HIDDEN + (SN_PEEK - SN_HIDDEN) * (1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2)); }
    if (t < SN_RISE[0]) return SN_PEEK;
    return SN_PEEK * (1 - eInOut(Math.min(1, (t - SN_RISE[0]) / (SN_RISE[1] - SN_RISE[0]))));
  }
  function snakeSkinAlpha() {          // the shed skin fades in during the rise (it has no blur-in of its own any more)
    const m = MOVE.snake; if (m.mode !== 'in') return 1;
    return Math.max(0, Math.min(1, (m.p * SNAKE_IN - SN_RISE[0]) / 2500));
  }
  function snakeDX() {                 // snake offset in W units: a slight side-to-side sway while it rises; leaves to the left
    const m = MOVE.snake;
    if (m.mode === 'in') { const t = m.p * SNAKE_IN; return t < SN_RISE[0] ? 0 : .006 * Math.sin((t - SN_RISE[0]) / 520) * (1 - m.p) * 3; }
    if (m.mode === 'out') return -.6 * (m.p * m.p);
    return 0;
  }
  function snakeDY() {                 // in: rise from below; out: gentle waves as it slides away
    const m = MOVE.snake;
    if (m.mode === 'in') return snakeRiseY();
    if (m.mode === 'out') return .008 * Math.min(1, m.p * 4) * Math.sin(m.p * Math.PI * 2 * 3);
    return 0;
  }
  // girl: on the way out she walks towards you, growing and drifting right, like a horror-film approach
  function girlApproach() {
    const m = MOVE.girl; if (m.mode !== 'out') return;
    const { near, W, H } = geo, [lx, gy0, lh] = near(.8), gy = Math.min(gy0, H * .96), fx0 = lx - lh - W * .015;
    const e = eIn(m.p), fx = fx0 + (W * 1.45 - fx0) * e, fy = gy + (H * 2.1 - gy) * e, sc = 1 + 5.8 * e;   // head sweeps through the top-right; all of her leaves
    ctx.translate(fx, fy); ctx.scale(sc, sc); ctx.translate(-fx0, -gy);
  }

  // each beat may paint into three slot layers: br = behind the rise, bp = behind the near decor, fr = in front
  let maskTarget = 0, maskFrom = 0, maskT0 = 0, maskAnimating = false, maskSteps = 0;
  function maskTick(now) {
    if (!maskAnimating) return;
    const u = Math.min(1, (now - maskT0) / (reduce ? 1 : 3200)), e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    reveal = maskFrom + (maskTarget - maskFrom) * e;
    if (u >= 1) maskAnimating = false;
  }
  function maskHitUnused(px, py) {           // CSS px → is it on the mask?
    const h = H * 1.3, x = W * .37, y = H * .63 + .79 * h, e = reveal;
    const cx = x + .19 * e * h, cy = y + (-.885 + .11 * e) * h, r = .112 * .9 * h;
    const dx = px * DPR - cx, dy = py * DPR - cy; return dx * dx + dy * dy < r * r;
  }
  function measureTrain() { const keep = ctx; ctx = scratch.x; drawTrainScene(); ctx = keep; }
  const scratch = { c: makeCanvas() }; scratch.c.width = scratch.c.height = 4; scratch.x = scratch.c.getContext('2d');
  function resetTrain() { T.x = null; T.wait = 0; T.runX = RUNNER_X; T.runA = 1; T.rider = 0; busy = false; trainUntil = 0; }
  let trainJungDone = false;

  const BEATS = [
    { name: 'night' },
    { name: 'chase', eyes: true, live: () => true,
      enter() { nextBlink = performance.now() + 15000; blinkAt = -1; },
      br: now => { mistNow = now || performance.now(); const x = geo.W * .515, base = geo.crestY(x) + geo.H * .04; mist(x, base, geo.H * .3); },
      fr: () => runner(), exitStyle: 'mist' },
    { name: 'garden', fr: () => gardener(), live: () => true, enter() { gardenT0 = performance.now(); } },
    { name: 'exam', bp: now => drawTumbleweed(now || performance.now()), fr: now => { paperNow = now || performance.now(); examShuffle = examCup = true; examDesk(); examShuffle = examCup = false; }, live: () => true,
      enter() { fiddleAt = -1; fiddleNext = performance.now() + 2800 + 15000; tumbleT0 = performance.now() + 2800 + 3200 + 6000; } },
    { name: 'mask', eyes: true, fr: () => maskedStranger(), live: () => maskAnimating, exitStyle: 'maskdots',
      enter() { reveal = 0; maskTarget = 0; maskAnimating = false; maskSteps = 0; },
      // forward only: → lowers the mask (boss), → puts it back on, → lowers it again, → next scene
      step() { if (maskAnimating) return true; if (maskSteps >= 3) return false;
        maskSteps++; maskFrom = reveal; maskTarget = 1 - maskTarget; maskT0 = performance.now(); maskAnimating = true; return true; } },
    { name: 'snake', fr: () => snakeScene(), live: () => true,
      move: { key: 'snake', inMs: SNAKE_IN, outMs: 5000, fadeIn: false, outFadeDelay: 3000 }, delayIn: 2800,   // arrives by rising, fully visible
      enter() { const settled = performance.now() + 2800 + SNAKE_IN; SN.evNext = settled + 12000 + Math.random() * 4000; SN.blinkNext = settled + 6000; SN.evAt = SN.tailAt = SN.blinkAt = -1; } },
    { name: 'car', fr: () => { drawCar(.3, 1.15, true, carX());   // in front of the cactus and shrubs behind it as it drives in;
        const [sx, sy, sh] = geo.near(.55); roadSign(sx + sh + geo.W * .035, sy, geo.H * .42 * geo.f(sy));   // the sign is nearer: it stays in front
        const front = geo.near(.3)[1] + geo.H * .012, now = performance.now();   // so are the shrubs standing nearer than the car's wheels
        for (const s of SHRUBS) { const k = s.far || s.y <= front ? 0 : shrubScale(s, now); if (k <= 0) continue;
          ctx.save(); ctx.translate(s.x, s.y); ctx.scale(k, k); ctx.drawImage(s.c, -s.s * 1.2, -s.s * 1.0); ctx.restore(); } },
      live: () => !!MOVE.car.mode,
      move: { key: 'car', inMs: 3400, outMs: 2800, fadeIn: false, outFadeDelay: null }, delayIn: 5600 },
    { name: 'girl', br: now => drawBat(now || performance.now()), fr: now => { girlNow = now || performance.now(); ctx.save(); girlApproach(); drawGirl(); ctx.restore(); }, live: () => true,
      enter() { STAINS.list = []; STAINS.next = performance.now() + 3200 + 15000 + Math.random() * 10000; batT0 = performance.now() + 3200 + 3200 + 9000; },
      move: { key: 'girl', noIn: true, outMs: 4600, fadeIn: true, outFadeDelay: null }, delayIn: 3200 },   // car has driven off (2.8 s) + the usual short gap
    { name: 'clock', fr: now => { deskTap = deskAlt = true; examDesk(); deskTap = deskAlt = false; clockFrame(now); }, live: () => true, delayIn: 5000,   // girl has gone (4.6 s) + the usual short gap
      move: { key: 'clock', noIn: true, outMs: 2200, fadeIn: true, outFadeDelay: 1800 },   // leaving: the clock is hauled back up, then the desk dissolves
      enter() { dir = 0; speed = 0; clockSteps = 0; last = performance.now(); tapNext = performance.now() + 5200 + 12000; tapAt = -1;
        MOVE.clock.mode = null; clockDropT0 = performance.now() + 5000 + 3200;               // the clock lowers once the desk has settled
        lockFor(5000 + 3200 + CLOCK_DROP_MS + 200); },
      // forward only: → spins the hands backwards (Freud), → spins them forwards (Jung), → next scene
      step() { if (clockSteps >= 2) return false; clockSteps++; dir = clockSteps === 1 ? -1 : 1; return true; } },
    { name: 'train', bp: () => drawTrainScene(), fr: () => drawLateRunner(), live: () => true, exitStyle: 'fade', delayIn: 4800,   // clock hauled up (2.2 s), desk dissolved
      enter(back) {
        resetTrain();
        if (back) { T.runX = null; T.runA = 0; trainJungDone = true; return; }   // coming back from the finale: stay on Jung's ending (empty platform)
        trainJungDone = false; trainUntil = performance.now() + 4800 + 3000 + 300 + 4800 + 3000 + 4600; setTimeout(() => { if (SLOTS[cur].beat === 9 && !busy) run(false); }, 4800 + 3000 + 300);   // once the platform has fully blurred in and settled, so the train arrives sharp
      },
      step() { if (busy) return true; if (!trainJungDone) { trainJungDone = true; run(true); return true; } return false; } },
    // finale: the land sinks away, nearest first, leaving only the sky, the moon and the stars
    { name: 'sky', enter() { stage.classList.remove('return'); stage.classList.add('ascend'); lockFor(9000); },
      // coming back: the land returns in the reverse order it left (farthest first, road last), then the train scene
      exit() { stage.classList.add('return'); stage.classList.remove('ascend'); setTimeout(() => stage.classList.remove('return'), 9000); } }
  ];

  function paintSlot(slot, now) {
    const b = BEATS[slot.beat];
    for (const key of ['br', 'bp', 'fr']) {
      ctx = slot[key].x; ctx.clearRect(0, 0, W, H);
      if (b && b[key]) b[key](now);
    }
  }

  // ================= PARTICLE DISPERSAL =================
  const flecks = [];
  const sampler = makeCanvas(), sctx = sampler.getContext('2d', { willReadFrequently: true });
  function disperse(slot) {
    if (reduce) return;
    const S = 5, sw = Math.max(1, Math.round(W / S)), sh = Math.max(1, Math.round(H / S));
    sampler.width = sw; sampler.height = sh; sctx.clearRect(0, 0, sw, sh);
    for (const key of ['br', 'bp', 'fr']) sctx.drawImage(slot[key].c, 0, 0, sw, sh);
    const d = sctx.getImageData(0, 0, sw, sh).data, cand = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 60) cand.push(i);
    const p = Math.min(1, 1800 / (cand.length || 1)), now = performance.now();
    for (const i of cand) {
      if (Math.random() > p) continue;
      const px = (i / 4) % sw, py = Math.floor(i / 4 / sw);
      flecks.push({
        x: (px + Math.random()) * S, y: (py + Math.random()) * S,
        vx: (Math.random() - .5) * 26 * DPR, vy: -(8 + Math.random() * 34) * DPR,
        r: (.8 + Math.random() * 1.6) * DPR, t0: now + Math.random() * 500, life: 1800 + Math.random() * 1700,
        c: [Math.min(255, d[i] + 40), Math.min(255, d[i + 1] + 36), Math.min(255, d[i + 2] + 48)], ph: Math.random() * 6.28
      });
    }
  }
  // chase exit: the scene dissolves into rolling mist
  const clouds = [];
  function mistOut() {
    if (reduce) return;
    const now = performance.now();
    for (let i = 0; i < 46; i++) {
      const cx = W * (.12 + Math.random() * .8), cy = H * (.42 + Math.random() * .5);
      clouds.push({ x: cx, y: cy, r: H * (.07 + Math.random() * .1), t0: now + Math.random() * 900, life: 3200 + Math.random() * 1600,
                    vx: (Math.random() - .5) * 14 * DPR, vy: -(4 + Math.random() * 10) * DPR });
    }
  }
  // mask exit: the breathing-hole dots come loose and drift away, with pale flecks of the mask
  function maskDots() {
    if (reduce) return;
    const h = H * 1.3, x = W * .37, y = H * .63 + .79 * h, e = reveal, MS = .9;
    const C = [x + .19 * e * h, y + (-.885 + .11 * e) * h], rot = .35 * e, co = Math.cos(rot), si = Math.sin(rot);
    const toW = (lx, ly) => [C[0] + (lx * co - ly * si) * h * MS, C[1] + (lx * si + ly * co) * h * MS];
    const holes = [];
    [-.03, -.01, .01, .03].forEach(hx => holes.push([hx, -.078]));
    [[.058, -.002], [.05, .022], [.064, .024], [.042, .046]].forEach(([hx, hy]) => { holes.push([hx, hy]); holes.push([-hx, hy]); });
    [[-.02, .04], [-.007, .04], [.007, .04], [.02, .04], [-.014, .057], [0, .057], [.014, .057], [-.007, .074], [.007, .074], [0, .09]].forEach(q => holes.push(q));
    const now = performance.now();
    holes.forEach(([lx, ly], k) => {
      const [wx, wy] = toW(lx, ly), ang = Math.atan2(ly, lx) || -Math.PI / 2;
      flecks.push({ x: wx, y: wy, vx: Math.cos(ang) * (18 + Math.random() * 30) * DPR, vy: (Math.sin(ang) * 20 - 22 - Math.random() * 20) * DPR,
                    r: .0048 * h * MS * 1.15, t0: now + k * 45, life: 2600 + Math.random() * 1400, c: [22, 18, 42], ph: Math.random() * 6.28 });
    });
    for (let k = 0; k < 260; k++) {                       // pale flecks washing off the mask itself
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random());
      const [wx, wy] = toW(Math.cos(a) * .078 * rr, Math.sin(a) * .11 * rr);
      flecks.push({ x: wx, y: wy, vx: Math.cos(a) * (10 + Math.random() * 28) * DPR, vy: -(10 + Math.random() * 30) * DPR,
                    r: (.8 + Math.random() * 1.8) * DPR, t0: now + 300 + Math.random() * 900, life: 2200 + Math.random() * 1800,
                    c: [214 + rand(-12, 12), 206 + rand(-12, 12), 196 + rand(-10, 20)], ph: Math.random() * 6.28 });
    }
  }
  function drawMotes(now, dt) {
    const c = motes.x; c.clearRect(0, 0, W, H);
    for (let i = clouds.length - 1; i >= 0; i--) {
      const q = clouds[i], age = now - q.t0;
      if (age < 0) continue;
      if (age > q.life) { clouds.splice(i, 1); continue; }
      const u = age / q.life, a = Math.sin(Math.PI * u) * .42, r = q.r * (1 + .9 * u);
      q.x += q.vx * dt; q.y += q.vy * dt;
      const g = c.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, `rgba(122,114,152,${a})`); g.addColorStop(1, 'rgba(122,114,152,0)');
      c.fillStyle = g; c.beginPath(); c.arc(q.x, q.y, r, 0, 7); c.fill();
    }
    for (let i = flecks.length - 1; i >= 0; i--) {
      const q = flecks[i], age = now - q.t0;
      if (age < 0) continue;
      if (age > q.life) { flecks.splice(i, 1); continue; }
      q.x += (q.vx + Math.sin(now / 600 + q.ph) * 8 * DPR) * dt; q.y += q.vy * dt;
      const a = Math.pow(1 - age / q.life, 1.5) * .85;
      c.fillStyle = `rgba(${q.c[0]},${q.c[1]},${q.c[2]},${a})`;
      c.beginPath(); c.arc(q.x, q.y, q.r * (1 - .4 * age / q.life), 0, 7); c.fill();
    }
  }

  // ================= NAVIGATION =================
  let cur = 0, beat = -1, started = false, busyNav = false;
  let navUntil = 0, settleUntil = 0;   // settleUntil: animation still running that doesn't hold navigation                       // presses before this time are ignored, so animations always finish
  const locked = () => performance.now() < navUntil;
  const lockFor = ms => { navUntil = Math.max(navUntil, performance.now() + (reduce ? 300 : ms)); };
  const lids = $('lids');
  function setSlotClass(slot, cls) { slot.els.forEach(e => { e.classList.remove('on', 'out'); if (cls) e.classList.add(cls); }); }
  function snapReset(slot) {
    slot.els.forEach(e => { e.style.transition = 'none'; e.classList.remove('on', 'out'); });
    void stage.offsetWidth; slot.els.forEach(e => { e.style.transition = ''; });
  }
  function goTo(i) {
    if (i < 0 || i >= BEATS.length || i === beat || busyNav) return;
    const prev = BEATS[beat], next = BEATS[i], back = i < beat;
    cue(i, back && next.name === 'train' ? 1 : 0);
    const outSlot = SLOTS[cur], inSlot = SLOTS[1 - cur];
    const swap = () => {
      if (prev && prev.exit) prev.exit();
      snapReset(inSlot);
      inSlot.beat = i; beat = i;
      if (next.enter) next.enter(back);
      paintSlot(inSlot, performance.now());
      const pm = prev && prev.move;
      let clearAfter = 3000;
      if (outSlot.beat >= 0) {
        if (pm) {                                   // drive / slide away instead of dissolving
          startMove(pm.key, 'out', pm.outMs);
          if (pm.outFadeDelay !== null) setTimeout(() => { if (outSlot.beat === beatOf(prev)) setSlotClass(outSlot, 'out'); }, pm.outFadeDelay);
          clearAfter = pm.outMs + 2400;
        } else {
          const st = prev && prev.exitStyle;
          if (!next.eyes) { if (st === 'mist') mistOut(); else if (st === 'maskdots') maskDots(); else if (st !== 'fade') disperse(outSlot); }
          setSlotClass(outSlot, 'out');
        }
      }
      const old = outSlot; setTimeout(() => { if (SLOTS[cur] !== old) { old.beat = -1; paintSlot(old); if (pm) MOVE[pm.key].mode = null; } }, clearAfter);
      cur = 1 - cur;
      // some beats wait until the previous one has completely cleared (no crossing over)
      const delay = !prev || prev.name === 'night' ? 0 : prev.name === 'sky' ? 6800 : (next.delayIn ?? 2800);   // the previous scene clears first, every time (after the finale: once the land is back)
      if (next.move && !next.move.noIn) startMove(next.move.key, 'in', next.move.inMs, delay);
      const showIn = () => {
        if (inSlot.beat !== i) return;
        if (next.move && !next.move.fadeIn) {       // arrives fully visible, by moving in
          inSlot.els.forEach(e => { e.style.transition = 'none'; e.classList.add('on'); }); void stage.offsetWidth; inSlot.els.forEach(e => { e.style.transition = ''; });
        } else { void stage.offsetWidth; setSlotClass(inSlot, 'on'); }
      };
      if (delay) setTimeout(showIn, delay); else showIn();
      // hold navigation until the new scene has fully arrived (its fade, or its whole drive/slither in)
      lockFor(delay + (next.move && !next.move.noIn ? next.move.inMs : 3000) + 200);
    };
    if (next.eyes && !reduce) {          // eyes-closed: lids close, swap in the dark, lids open
      busyNav = true; lids.classList.add('closed'); lockFor(3800);
      setTimeout(() => {
        const o = SLOTS[cur]; snapReset(o); o.beat = -1; paintSlot(o);
        if (prev && prev.exit) prev.exit();
        const s = SLOTS[1 - cur]; snapReset(s); s.beat = i; beat = i;
        if (next.enter) next.enter(back); paintSlot(s, performance.now());
        s.els.forEach(e => { e.style.transition = 'none'; e.classList.add('on'); }); void stage.offsetWidth; s.els.forEach(e => { e.style.transition = ''; });
        cur = 1 - cur;
        setTimeout(() => { lids.classList.remove('closed'); busyNav = false; }, 700);
      }, 1500);
    } else swap();
  }
  const beatOf = b => BEATS.indexOf(b);
  const cue = (b, step) => onCue(b, step);   // every press that moves things on: beat b, step within it
  function nextBeat() {
    if (locked()) return;
    if (!started) { startIntro(); lockFor(13500); return; }   // let the night finish layering in (road included)
    const b = BEATS[beat];
    if (b && b.step && b.step()) { lockFor(b.name === 'mask' ? 3300 : 400); if (b.name === 'clock') settleUntil = performance.now() + (reduce ? 0 : 1600); cue(beat, b.name === 'mask' ? maskSteps : b.name === 'clock' ? clockSteps : +trainJungDone); return; }
    goTo(beat + 1);
  }
  function prevBeat() {
    if (!started || locked()) return; const b = BEATS[beat];
    if (b && b.name === 'sky') lockFor(7000);              // the land rising back
    goTo(beat - 1);
  }

  // ================= OPENING: the night layers in =================
  // before the start: only the moon (centre screen) and the odd shooting star on black.
  // on start the moon glides up into its place while the night layers in around it.
  const introSeq = [['veil', 0], ['i-twinkle', 900], ['i-tiny', 1500], ['dust', 2000],
                    ['l-mtnBack', 3800], ['l-mtnMid', 4800], ['l-plain', 5800], ['l-rise', 6800], ['l-props', 7800],
                    ['l-roadNear', 8900], ['l-roadFar', 10000]];   // the road comes last: near stretch, then the distance
  // the moon waits in the centre of the dark until the start
  const moonEl = $('i-moon');
  function placeMoonCentre() {
    if (started) return;
    const r = stage.getBoundingClientRect(), h = r.height, w = r.width;
    const mx = w - .33 * w - .085 * h, my = .14 * h + .085 * h;       // the moon's resting centre
    moonEl.style.transform = `translate(${w / 2 - mx}px, ${h / 2 - my}px) scale(1.12)`;
  }
  function startIntro(instant = false) {
    started = true; beat = 0; SLOTS[cur].beat = 0; cue(0, 0);
    if (instant) { stage.style.setProperty('--moon-dur', '0s'); }
    stage.classList.add('started'); moonEl.style.transform = '';     // moon glides to its place
    if (instant) shrubsAll = true;
    else { shrubPopT0 = performance.now() + 19500; const order = SHRUBS.map((_, k) => k).sort(() => Math.random() - .5);
           order.forEach((k, n) => { SHRUBS[k].delay = n * (450 + Math.random() * 500); }); }
    setTimeout(() => stage.classList.add('begun'), instant ? 0 : 3600); // then drops back behind the land layers
    introSeq.forEach(([id, t]) => {
      const el = $(id);
      if (instant) { el.style.transition = 'none'; el.classList.add('shown'); void el.offsetWidth; el.style.transition = ''; }
      else setTimeout(() => el.classList.add('shown'), reduce ? 0 : t);
    });
  }

  // ================= KEYS =================
  // opt-in: the standalone page drives the scene from the keyboard, the inline card does not
  const onKey = e => {
    if (e.repeat) { e.preventDefault(); return; }
    if (e.code === 'ArrowRight' || e.code === 'Space') { e.preventDefault(); nextBeat(); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); options.onBack?.(); }
  };
  if (options.keyboard) addEventListener('keydown', onKey);

  // ================= LOOP =================
  let lastT = performance.now();
  function loop(now) {
    const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
    maskTick(now); moveTick(now);
    if (!shrubsSettled) drawShrubs(now);
    for (const s of SLOTS) { const b = BEATS[s.beat]; if (b && b.live && b.live()) paintSlot(s, now); }
    drawMotes(now, dt);
    requestAnimationFrame(loop);
  }

  function layout() {
    sizeAll(); buildLandscape(); initDust();
    for (const s of SLOTS) paintSlot(s, performance.now());
  }
  layout();
  moonEl.style.transition = 'none'; placeMoonCentre(); void moonEl.offsetWidth; moonEl.style.transition = '';
  const resizeObserver = new ResizeObserver(() => { layout(); if (!started) { moonEl.style.transition = 'none'; placeMoonCentre(); void moonEl.offsetWidth; moonEl.style.transition = ''; } });
  resizeObserver.observe(stage);
  if (!reduce) requestAnimationFrame(stepDust); else stepDust();
  requestAnimationFrame(loop);


  // ================= API =================
  // Builds a slide's state instantly on a freshly mounted scene: the night already in place,
  // then the slide's scene (and the steps inside it) with every transition switched off.
  function jumpTo(n) {
    if (n <= 0) return;
    const { beat: i, step } = SLIDES[n];
    stage.classList.add('still');
    jumping = true;
    startIntro(true);
    if (i > 0) {
      const next = BEATS[i];
      const o = SLOTS[cur]; snapReset(o); o.beat = -1; paintSlot(o);
      const s = SLOTS[1 - cur]; snapReset(s); s.beat = i; beat = i;
      if (next.name === 'sky') { stage.classList.add('ascend'); }
      else if (next.enter) next.enter(next.name === 'train' && step > 0);
      if (next.name === 'mask') { maskSteps = step; maskTarget = step % 2; reveal = maskTarget; maskAnimating = false; }
      if (next.name === 'clock') { clockSteps = step; dir = step === 0 ? 0 : step === 1 ? -1 : 1; clockDropT0 = performance.now(); }
      if (next.name === 'train' && step > 0) trainJungDone = true;
      paintSlot(s, performance.now());
      s.els.forEach(e => e.classList.add('on'));
      cur = 1 - cur;
    }
    navUntil = 0; settleUntil = 0;
    jumping = false;
    slide = n;
    void stage.offsetWidth;
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('still')));
  }

  return {
    get slide() { return slide; },
    /** Plays the next press, as the right arrow key does. False while an animation still has to finish. */
    next() { if (locked() || busyNav || slide >= SLIDES.length - 1) return false; nextBeat(); return true; },
    /** Milliseconds until the scene will accept the next press. */
    // how long the current slide's animation still runs: the navigation lock (which already spans the
    // eyes-closed swap), the train's run while it is on stage, and the clock's hands easing to speed
    busyFor() {
      const onTrain = beat === 9 ? trainUntil : 0;
      return Math.max(0, Math.max(navUntil, onTrain, settleUntil) - performance.now());
    },
    jumpTo,
    setPaused(p) {
      if (p === paused) return;
      paused = p;
      stage.classList.toggle('paused', p);
      if (!p) { const fns = [...waiting]; waiting.clear(); fns.forEach(fn => globalThis.requestAnimationFrame(fn)); }
    },
    destroy() {
      alive = false;
      timers.forEach(id => globalThis.clearTimeout(id)); timers.clear();
      resizeObserver.disconnect();
      if (options.keyboard) removeEventListener('keydown', onKey);
      waiting.clear();
      // Shrinking a canvas to nothing frees its pixels now, rather than whenever the browser collects it.
      for (const c of [...root.querySelectorAll('canvas'), ...offscreen]) { c.width = 0; c.height = 0; }
      offscreen.length = 0;
      root.replaceChildren();
    },
  };
}
