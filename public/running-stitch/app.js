(async () => {
  const $ = (id) => document.getElementById(id);
  await Promise.all([document.fonts.load('700 20px "Averia Serif Libre"'), document.fonts.load('60px Pacifico')]).catch(() => {});
  const key = (t) => `${t.a}-${t.b}`, byKey = Object.fromEntries(TRACKS.map((t) => [key(t), t])), name = (id) => PLACES[id][0];
  const owner = {}; for (const [who, list] of Object.entries(SAMPLE.claimed)) for (const k of list) owner[k] = who;
  let selected = SAMPLE.selected, journey = null;

  function lay(t) { // where each space of a track sits
    const [, ax, ay] = PLACES[t.a], [, bx, by] = PLACES[t.b], d = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / d, ny = (bx - ax) / d, pts = [];
    const mx = (ax + bx) / 2 + nx * t.bend * 2, my = (ay + by) / 2 + ny * t.bend * 2;
    for (let i = 0; i <= 60; i++) { const s = i / 60, q = 1 - s; pts.push([q * q * ax + 2 * q * s * mx + s * s * bx, q * q * ay + 2 * q * s * my + s * s * by]); }
    const ends = 19, fine = resample(pts, 1, false), step = (fine.length - ends * 2) / t.n;
    const at = (off) => Array.from({ length: t.n }, (_, i) => { const [x, y, a] = fine[Math.min(fine.length - 1, Math.round(ends + step * (i + .5)))]; return [x - Math.sin(a) * off, y + Math.cos(a) * off, a]; });
    return { pts, len: step - 4, rows: t.c.length > 1 ? [at(-12.5), at(12.5)] : [at(0)] };
  }
  TRACKS.forEach((t) => (t.lay = lay(t)));

  function drawBoard() {
    const cv = $('board'), w = cv.clientWidth, px = (w / 1000) * Math.min(3, devicePixelRatio || 1); cv.width = 1000 * px; cv.height = 1300 * px;
    const c = cv.getContext('2d'); c.scale(px, px); c.px = px; seed = 7;
    const hoop = disc(500, 650, 482, 632);
    c.save(); c.clip(hoop); linen(c, 1000, 1300, '#a9d8d6', .06, 3);
    for (let y = 60; y < 1280; y += 46) for (let x = 20 + (y % 92 ? 45 : 0); x < 1000; x += 92) { const j = rnd() * 12; running(c, [[x, y + j], [x + 10, y - 6 + j], [x + 20, y + j], [x + 30, y - 6 + j], [x + 40, y + j]], rnd() < .5 ? '#e9f7f3' : '#6fb5ba', 8, 3, 2.4); }
    const coast = spline(COAST), isles = ISLES.map((i) => spline(i));
    for (const o of [coast, ...isles]) { c.save(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(233,247,243,.75)'; c.lineWidth = 40; c.stroke(poly(o)); c.restore(); }
    for (const o of [coast, ...isles]) { const p = poly(o); felt(c, p, '#fbefd3', 7); fluff(c, p, [70, 120, 870, 1140], o === coast ? 9000 : 2500); }
    const land = poly(coast); c.save(); c.clip(land); // the dog's own markings
    const patch = (p, box, col, a) => { satin(c, p, box, col, a, 3); };
    patch(disc(118, 430, 98, 128, .2), [30, 300, 180, 260], '#a97c55', 1.2); patch(disc(842, 262, 100, 112, -.3), [740, 150, 200, 220], '#a97c55', -.9);
    for (const [x, y] of [[300, 478], [705, 455]]) patch(disc(x, y, 42, 27), [x - 45, y - 30, 90, 60], '#f4b9ae', .3);
    const col = []; for (let x = 285; x <= 712; x += 15) col.push([x, 622 + Math.sin((x - 285) / 450 * Math.PI) * 26]); c.lineWidth = 20; c.strokeStyle = '#c9323f'; c.stroke(poly(col, false)); running(c, col, '#ffe7c9', 8, 6, 2.4);
    c.restore();
    for (const o of [coast, ...isles]) border(c, o, '#7b5137', 11, 2.4);
    running(c, resample(coast, 12, true).map(([x, y, a]) => [x - Math.sin(a) * 15, y + Math.cos(a) * 15]), '#d9a566', 9, 7, 2.2, true);
    for (const [x, y] of [[420, 235], [575, 225], [705, 330], [215, 360], [430, 325], [575, 330], [345, 690], [545, 745], [400, 745], [600, 830], [640, 790], [395, 860], [610, 905], [455, 905], [335, 990], [640, 1030], [440, 965], [700, 980]]) { // pines
      for (let i = 0; i < 4; i++) { oneStitch(c, x - 4 - i, y - 9 + i * 6, 2.5, 7 + i * 2.4, 2.8, '#5a9a62'); oneStitch(c, x + 4 + i, y - 9 + i * 6, .64, 7 + i * 2.4, 2.8, '#3f7f4d'); } oneStitch(c, x, y + 18, 1.57, 7, 3, '#8a5636');
    }
    for (const t of TRACKS) { const who = owner[key(t)], { rows, len } = t.lay; rows.forEach((row, r) => row.forEach(([x, y, a], i) => (who && !r ? carriage(c, x, y, a, len + 2, PLAYER[who], i === row.length - 1) : who ? null : space(c, x, y, a, len, t.c[r])))); }
    for (const [id, [, x, y]] of Object.entries(PLACES)) { const face = id === 'blink' || id === 'peep' || id === 'snout'; button(c, x, y, face ? 22 : 16, face ? '#2d2429' : '#f6e3b4', face ? '#fff' : '#a81f33'); }
    for (const [n, x, y, dx, dy] of Object.values(PLACES)) tape(c, x + dx, y + dy, n, w < 500 ? 25 : 21);
    c.restore();
    c.save(); c.shadowColor = 'rgba(10,15,35,.55)'; c.shadowBlur = 22 * px; c.shadowOffsetY = 10 * px; c.lineWidth = 26; c.strokeStyle = '#c98d4f'; c.stroke(hoop); c.restore(); // wooden hoop
    for (let i = 0; i < 9; i++) { c.lineWidth = .8 + rnd(); c.strokeStyle = i % 2 ? 'rgba(110,62,25,.35)' : 'rgba(255,225,170,.45)'; c.stroke(disc(500, 650, 471 + i * 2.6, 621 + i * 2.6)); }
    c.fillStyle = '#b9bec9'; c.fill(round(462, 2, 76, 28, 5)); c.fillStyle = '#8b91a0'; c.fill(round(491, 0, 18, 32, 3)); c.fillStyle = '#eef0f5'; c.fill(round(466, 5, 68, 5, 2));
  }

  function drawHits() {
    const p = (t) => 'M' + t.lay.pts.map((q) => q.map(Math.round).join(' ')).join('L');
    let s = '';
    if (selected) s += `<path class="glow" d="${p(byKey[selected])}"/>`;
    if (journey != null) SAMPLE.journeys[journey].forEach((id) => (s += `<circle class="ring" cx="${PLACES[id][1]}" cy="${PLACES[id][2]}" r="34"/>`));
    $('hits').innerHTML = s + TRACKS.map((t) => `<path class="hit" data-t="${key(t)}" d="${p(t)}"><title>${name(t.a)} to ${name(t.b)}</title></path>`).join('');
  }

  const near = (who) => { const g = {}; for (const k of SAMPLE.claimed[who]) { const t = byKey[k]; (g[t.a] ||= []).push(t.b); (g[t.b] ||= []).push(t.a); } return g; };
  const joined = (who, a, b) => { const g = near(who), seen = new Set([a]), q = [a]; while (q.length) for (const n of g[q.pop()] || []) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen.has(b); };
  function worth(a, b) { const d = { [a]: 0 }, open = new Set([a]); while (open.size) { const u = [...open].sort((x, y) => d[x] - d[y])[0]; open.delete(u); if (u === b) return d[u]; for (const t of TRACKS) if (t.a === u || t.b === u) { const v = t.a === u ? t.b : t.a; if (!(d[v] <= d[u] + t.n)) { d[v] = d[u] + t.n; open.add(v); } } } }
  const used = (who) => SAMPLE.claimed[who].reduce((n, k) => n + byKey[k].n, 0), score = (who) => SAMPLE.claimed[who].reduce((n, k) => n + TRACK_POINTS[byKey[k].n], 0);

  const art = {}; const face = (k, cls = '') => { const src = (art[k] ||= card(k)), cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); cv.className = 'card ' + cls; return cv; };
  const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

  function drawPanels() {
    $('players').replaceChildren(...[SAMPLE.you, SAMPLE.them].map((who) => {
      const me = who === SAMPLE.you, e = el('div', 'label' + (me ? ' on' : ''), `<b>${who}</b><strong>${score(who)}<small> points</small></strong><span>${SAMPLE.trains - used(who)} trains left${me ? '' : `<i>, ${SAMPLE.theirs.cards} cards</i>`}</span>`); e.style.setProperty('--c', PLAYER[who]); return e;
    }));
    $('market').replaceChildren(...SAMPLE.market.map((k) => { const b = el('button', 'pick'); b.type = 'button'; b.setAttribute('aria-label', `Take ${COLOURS[k]}`); b.append(face(k)); return b; }), (() => { const b = el('button', 'pick deck', `<em>${SAMPLE.deck} left</em>`); b.type = 'button'; b.setAttribute('aria-label', 'Take from the deck'); b.prepend(face('back')); return b; })());
    $('journeys').replaceChildren(el('h2', '', 'Your journeys'), ...SAMPLE.journeys.map(([a, b], i) => {
      const done = joined(SAMPLE.you, a, b), e = el('button', 'tag' + (done ? ' done' : '') + (journey === i ? ' on' : ''), `<span>${name(a)} to ${name(b)}</span><b>${done ? '✓ ' : ''}${worth(a, b)}</b>`); e.type = 'button'; e.onclick = () => { journey = journey === i ? null : i; drawHits(); drawPanels(); }; return e;
    }));
    $('tab').innerHTML = `<b>${SAMPLE.journeys.length}</b> journeys`; $('tab').onclick = () => $('journeys').classList.toggle('open');
    $('points').innerHTML = '<h2>Track points</h2><div>' + [1, 2, 3, 4, 5, 6, 7].map((n) => `<span><b>${TRACK_POINTS[n]}</b>${n} long</span>`).join('') + '</div><p>10 extra for the longest line.</p>';
    const hand = Object.entries(SAMPLE.hand), t = selected && byKey[selected], uses = t && hand.find(([k, n]) => k !== '*' && (t.c === 'x' || t.c.includes(k)) && n >= t.n);
    $('hand').replaceChildren(...hand.map(([k, n], i) => { const b = el('button', 'stack' + (uses && uses[0] === k ? ' up' : ''), `<em>${n}</em>`); b.type = 'button'; b.setAttribute('aria-label', `${n} ${COLOURS[k]}`); b.style.setProperty('--r', `${(i - (hand.length - 1) / 2) * 1.2}deg`); b.prepend(face(k)); return b; }), el('div', 'pocket'));
    const taken = t && owner[selected];
    $('status').innerHTML = !t ? 'Your turn. Take cards, or tap a track to claim it.' : taken ? `${name(t.a)} to ${name(t.b)} belongs to ${taken}.` : uses ? `<button type="button" class="go">Claim ${name(t.a)} to ${name(t.b)}<small>${t.n} ${COLOURS[uses[0]]} cards, ${TRACK_POINTS[t.n]} points</small></button>` : `${name(t.a)} to ${name(t.b)} needs ${t.n} ${t.c === 'x' ? 'of any one colour' : [...t.c].map((k) => COLOURS[k]).join(' or ')}.`;
  }
  function drawTitle() {
    const cv = $('title'), c = cv.getContext('2d'), W = 400, H = 96; cv.width = W * 2; cv.height = H * 2; c.scale(2, 2); c.font = '54px Pacifico'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.strokeStyle = 'rgba(8,14,34,.5)'; c.lineWidth = 9; c.strokeText('Running Stitch', W / 2, H / 2 + 3); c.strokeStyle = '#c9323f'; c.lineWidth = 8; c.strokeText('Running Stitch', W / 2, H / 2);
    const o = document.createElement('canvas'); o.width = W * 2; o.height = H * 2; const q = o.getContext('2d'); q.scale(2, 2); q.font = c.font; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('Running Stitch', W / 2, H / 2); q.globalCompositeOperation = 'source-atop'; satin(q, round(0, 0, W, H, 0), [0, 0, W, H], '#fff0cf', -1.1, 1.8); c.drawImage(o, 0, 0, W, H);
  }
  $('hits').onclick = (e) => { const k = e.target.dataset && e.target.dataset.t; selected = k && k !== selected ? k : null; drawHits(); drawPanels(); };
  const denim = document.createElement('canvas'); denim.width = denim.height = 256; const d = denim.getContext('2d'); d.fillStyle = '#2f4775'; d.fillRect(0, 0, 256, 256); d.lineWidth = 1.1;
  for (let i = -256; i < 256; i += 4) for (let j = 0; j < 256; j += 8) { d.strokeStyle = `rgba(${rnd() < .6 ? '170,195,235' : '12,20,48'},${.08 + rnd() * .2})`; line(d, i + j, j, i + j + 8, j + 8); }
  document.documentElement.style.setProperty('--denim', `url(${denim.toDataURL()})`);
  drawTitle(); drawPanels(); drawBoard(); drawHits(); let was = innerWidth; addEventListener('resize', () => { if (innerWidth !== was) { was = innerWidth; drawBoard(); } }); window.ready = true;
})();
