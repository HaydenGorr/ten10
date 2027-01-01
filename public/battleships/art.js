'use strict';
// Every picture in Battleships: dazzle-painted ships, the signal dog and the backdrop.
// All of it is SVG drawn in code, on a scale of 100 units to one grid square.
window.BattleArt = (() => {
  const BONE = '#f6f0df', INK = '#12130f', BLUE = '#3f7fe0', ORANGE = '#ff5a2b', YELLOW = '#ffc91f', MIST = '#a9cdc9';
  const poly = (pts, fill) => `<polygon points="${pts}" fill="${fill}"/>`;
  let uid = 0;

  // a stripe that bends halfway up: the basic mark of dazzle paint
  const band = (x, w, d1, d2, fill, top = 0, mid = 50, bot = 100) =>
    poly(`${x},${top} ${x + w},${top} ${x + w + d1},${mid} ${x + w + d1 + d2},${bot} ${x + d1 + d2},${bot} ${x + d1},${mid}`, fill);
  const bands = (x, n, w, gap, d1, d2, fill, ...ys) =>
    Array.from({ length: n }, (_, i) => band(x + i * (w + gap), w, d1, d2, fill, ...ys)).join('');

  // One paint scheme per ship, so you can tell them apart at a glance.
  const PAINT = {
    carrier: () => `<rect x="-20" y="-60" width="560" height="220" fill="${BONE}"/>`
      + bands(-40, 5, 20, 18, 46, -46, INK, -60, 50, 160)
      + poly('190,-60 300,-60 236,160 150,160', BLUE)
      + bands(300, 3, 17, 17, -50, 50, INK, -60, 50, 160)
      + poly('405,-60 540,-60 540,160 440,160 380,50', ORANGE) + band(430, 22, -24, 54, INK, -60, 50, 160),
    battleship: () => `<rect x="-20" y="-60" width="460" height="220" fill="${BONE}"/>`
      + poly('-20,-60 90,-60 30,160 -20,160', INK)
      + bands(104, 4, 17, 16, -60, -20, INK, -60, 70, 160)
      + poly('236,-60 300,-60 340,160 196,160', YELLOW)
      + bands(292, 4, 15, 15, 44, -50, INK, -60, 40, 160),
    cruiser: () => `<rect x="-20" y="-60" width="360" height="220" fill="${BONE}"/>`
      + poly('-20,-60 60,-60 110,50 60,160 -20,160', BLUE)
      + bands(76, 4, 15, 15, 50, -50, INK, -60, 50, 160)
      + poly('214,-60 340,-60 340,160 214,160 264,50', INK) + bands(236, 2, 13, 15, 50, -50, BONE, -60, 50, 160),
    submarine: () => `<rect x="-20" y="-60" width="360" height="220" fill="${INK}"/>`
      + bands(-10, 3, 20, 20, 30, 30, BONE, -60, 50, 160)
      + poly('120,-60 196,-60 230,160 160,160', ORANGE)
      + bands(216, 4, 15, 15, 30, 30, BONE, -60, 50, 160),
    destroyer: () => `<rect x="-20" y="-60" width="260" height="220" fill="${BONE}"/>`
      + bands(0, 3, 15, 15, -34, 34, INK, -60, 50, 160)
      + poly('96,-60 140,-60 110,50 150,160 96,160 62,50', YELLOW)
      + bands(146, 3, 14, 13, -34, 34, INK, -60, 50, 160),
  };
  const LEN = { carrier: 5, battleship: 4, cruiser: 3, submarine: 3, destroyer: 2 };

  // ---- seen from above, bow to the right ----
  const HULL = {
    carrier: 'M8 28 L26 14 H440 L492 34 V66 L470 84 H150 L130 90 H26 L8 74Z',
    battleship: 'M7 50 Q8 24 40 19 L270 15 Q350 22 393 50 Q350 78 270 85 L40 81 Q8 76 7 50Z',
    cruiser: 'M7 50 Q8 27 36 23 L190 19 Q258 26 294 50 Q258 74 190 81 L36 77 Q8 73 7 50Z',
    submarine: 'M6 50 L24 36 Q60 26 150 26 Q262 28 293 50 Q262 72 150 74 Q60 74 24 64Z',
    destroyer: 'M7 50 Q8 29 30 26 L118 22 Q168 29 194 50 Q168 71 118 78 L30 74 Q8 71 7 50Z',
  };
  const gun = (x, y, flip, r = 15) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}"><path d="M0 -6H38M0 6H38" stroke="${INK}" stroke-width="5"/><circle r="${r}" fill="${BONE}" stroke="${INK}" stroke-width="5"/></g>`;
  const funnel = (x, r = 12) => `<circle cx="${x}" cy="50" r="${r}" fill="${INK}" stroke="${BONE}" stroke-width="5"/>`;
  const bridge = (x, w, hgt = 30) => `<path d="M${x} ${50 - hgt / 2}H${x + w - 9}L${x + w} 50L${x + w - 9} ${50 + hgt / 2}H${x}Z" fill="${BONE}" stroke="${INK}" stroke-width="5"/>`;
  const DECK = {
    carrier: () => `<path d="M34 50H470" stroke="${INK}" stroke-width="15"/><path d="M34 50H470" stroke="${BONE}" stroke-width="5" stroke-dasharray="26 15"/><path d="M256 70H330L340 77L330 86H256Z" fill="${BONE}" stroke="${INK}" stroke-width="5"/><circle cx="282" cy="78" r="5" fill="${INK}"/><circle cx="306" cy="78" r="5" fill="${INK}"/>`,
    battleship: () => gun(62, 50, true) + funnel(138) + funnel(174) + bridge(198, 44, 36) + gun(268, 50, false) + gun(318, 50, false, 12),
    cruiser: () => gun(58, 50, true, 13) + funnel(112, 11) + bridge(136, 42, 32) + gun(206, 50, false, 13),
    submarine: () => `<rect x="118" y="35" width="66" height="30" rx="15" fill="${BONE}" stroke="${INK}" stroke-width="5"/><circle cx="160" cy="50" r="6" fill="${INK}"/>`,
    destroyer: () => funnel(56, 10) + bridge(78, 30, 28) + gun(128, 50, false, 12),
  };

  function above(kind) {
    const id = 'hull' + ++uid;
    return `<clipPath id="${id}"><path d="${HULL[kind]}"/></clipPath><g clip-path="url(#${id})">${PAINT[kind]()}</g>`
      + `<path d="${HULL[kind]}" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>${DECK[kind]()}`;
  }
  // ships: [{x, y, h, kind, sunk}] in grid squares
  function fleet(ships) {
    return ships.map((s) => `<g class="vessel${s.sunk ? ' down' : ''}" transform="translate(${s.x * 100} ${s.y * 100})${s.h ? '' : ' translate(100 0) rotate(90)'}">${above(s.kind)}</g>`).join('');
  }

  // ---- seen from the side, like a page from a ship-spotter's book ----
  const SIDE = {
    carrier: 'M4 62 H496 L474 100 H30 L12 78Z M268 62 V34 H284 V10 H290 V34 H306 V22 H326 V34 H340 V62Z',
    battleship: 'M4 66 H396 L372 100 H16Z M40 66 V52 H78 V66Z M14 55H42V60H14Z M112 66 V28 H134 V66Z M148 66 V28 H170 V66Z M186 66 V34 H200 V4 H207 V34 H232 V50 H244 V66Z M262 66 V46 H296 V66Z M294 48H336V53H294Z M308 66 V55 H336 V66Z M334 57H368V62H334Z',
    cruiser: 'M4 66 H296 L276 100 H14Z M34 66 V53 H64 V66Z M10 56H36V61H10Z M88 66 V32 H108 V66Z M128 66 V40 H140 V8 H146 V40 H168 V54 H178 V66Z M196 66 V53 H226 V66Z M224 56H256V61H224Z',
    submarine: 'M4 84 Q40 70 90 70 H220 Q280 74 296 86 Q270 100 200 100 H60 Q20 98 4 84Z M118 72 L126 42 H146 V22 H151 V42 H176 L182 72Z',
    destroyer: 'M4 70 H150 L196 62 L180 100 H12Z M42 70 V40 H60 V70Z M78 70 V46 H88 V16 H93 V46 H112 V70Z M124 68 V56 H144 V68Z M142 58H166V62H142Z',
  };
  function profile(kind, sunk) {
    const id = 'side' + ++uid, w = LEN[kind] * 100;
    return `<svg class="profile${sunk ? ' down' : ''}" style="--len:${LEN[kind]}" viewBox="0 0 ${w} 110" role="img" aria-label="${kind}${sunk ? ', sunk' : ''}"><clipPath id="${id}"><path d="${SIDE[kind]}"/></clipPath>`
      + `<g class="boat"><g clip-path="url(#${id})">${PAINT[kind]()}</g><path d="${SIDE[kind]}" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></g>`
      + `<path class="waterline" d="M0 103H${w}" stroke="${INK}" stroke-width="7"/></svg>`;
  }

  // ---- the sea under each grid ----
  function sea() {
    let out = '<rect width="1000" height="1000" fill="#0d5561"/>';
    const dark = '#0a4752', light = '#14697a';
    out += `<polygon points="0,0 420,0 250,310 470,640 260,1000 0,1000" fill="${dark}"/><polygon points="1000,220 720,470 840,760 690,1000 1000,1000" fill="${light}" opacity=".55"/>`;
    for (let y = 50; y < 1000; y += 100) {
      let d = '';
      for (let x = 0; x < 1000; x += 100) d += `M${x + 30} ${y + 7}l20 -14l20 14`;
      out += `<path d="${d}" fill="none" stroke="${BONE}" stroke-opacity=".17" stroke-width="5"/>`;
    }
    return out;
  }

  // ---- the page behind everything: a hull seen far too close ----
  function backdrop() {
    return `<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="1600" height="1000" fill="${MIST}"/>`
      + bands(-420, 6, 74, 66, 330, -300, INK, 0, 470, 1000)
      + poly('420,0 760,0 1000,560 820,1000 560,1000 750,560', BONE)
      + bands(1010, 6, 64, 62, -260, 320, INK, 0, 600, 1000)
      + poly('1600,0 1600,420 1330,0', ORANGE) + poly('0,1000 0,640 250,1000', YELLOW)
      + '</svg>';
  }

  // ---- the signal dog ----
  // Real semaphore. Each arm points to one of eight places, counted clockwise
  // from straight down as you look at the dog. [arm on your left, arm on your right]
  const SEMAPHORE = {
    rest: [0, 0], cheer: [3, 5],
    A: [1, 0], B: [2, 0], C: [3, 0], D: [4, 0], E: [0, 5], F: [0, 6], G: [0, 7], H: [2, 1], I: [3, 1], J: [4, 6], K: [1, 4],
  };
  const numeral = (d) => (d === '0' ? 'K' : 'ABCDEFGHI'[d - 1]); // digits reuse the first letters
  const arm = (cls, x) => `<g transform="translate(${x} 150)"><g class="arm ${cls}"><path d="M0 52V140" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
    + `<path d="M0 88H${cls === 'left' ? '-' : ''}50V138H0Z" fill="${YELLOW}"/><path d="M0 88H${cls === 'left' ? '-' : ''}50L0 138Z" fill="${ORANGE}"/><path d="M0 88H${cls === 'left' ? '-' : ''}50V138H0Z" fill="none" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`
    + `<path d="M0 2V50" stroke="${INK}" stroke-width="28" stroke-linecap="round"/><path d="M0 2V50" stroke="#fff" stroke-width="16" stroke-linecap="round"/></g></g>`;
  function dog() {
    const el = document.createElement('div');
    el.className = 'dog';
    const id = 'tub' + ++uid;
    el.innerHTML = `<svg viewBox="-34 -14 368 304" role="img" aria-label="Signal dog"><g class="pup">`
      + `<g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><path d="M104 142 Q98 190 104 250 H196 Q202 190 196 142Z" fill="#fff"/></g>`
      + `<path d="M120 148 H180 L150 184Z" fill="${BLUE}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`
      + arm('left', 109) + arm('right', 191)
      + `<g class="head" transform="translate(19 24) scale(.87)"><path d="M150 62 C186 60 203 82 200 106 C198 122 192 128 190 134 C182 150 166 152 150 152 C134 152 114 152 106 138 C100 128 103 122 101 108 C97 82 116 62 150 62Z" fill="#fff" stroke="${INK}" stroke-width="7"/>`
      + `<path d="M183 76 C204 74 219 96 212 124 C200 126 190 108 183 76Z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`
      + `<circle cx="131" cy="110" r="5.5" fill="${INK}"/><circle cx="166" cy="110" r="5.5" fill="${INK}"/><ellipse cx="148" cy="120" rx="6" ry="4.5" fill="${INK}"/><path d="M140 129 Q148 136 156 129" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
      + `<path d="M108 74 L112 46 Q150 32 186 46 L190 74 Q150 62 108 74Z" fill="${BONE}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M107 76 Q150 60 191 76" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/></g></g>`
      + `<clipPath id="${id}"><path d="M44 226H256L248 300H52Z"/></clipPath><g clip-path="url(#${id})"><rect x="40" y="220" width="220" height="90" fill="${BONE}"/>${bands(-12, 10, 16, 16, 34, -34, INK, 220, 258, 296)}</g>`
      + `<path d="M44 226H256L248 300H52Z" fill="none" stroke="${INK}" stroke-width="7"/><path d="M38 226H262" stroke="${INK}" stroke-width="14" stroke-linecap="round"/></svg>`;
    const [l, r] = ['left', 'right'].map((c) => el.querySelector('.arm.' + c));
    const pose = (k) => {
      const [a, b] = SEMAPHORE[k];
      l.style.transform = `rotate(${a * 45}deg)`;
      r.style.transform = `rotate(${b > 4 ? (b - 8) * 45 : b * 45}deg)`; // swing the short way round
    };
    let timer, now = '';
    // what: a square like "D7", or 'rest', 'cheer', 'dance'
    function signal(what) {
      if (what === now) return;
      now = what;
      clearInterval(timer);
      el.classList.toggle('dancing', what === 'dance' || what === 'cheer');
      const steps = what === 'rest' ? ['rest'] : what === 'cheer' ? ['cheer', 'F', 'cheer', 'B']
        : what === 'dance' ? ['B', 'F', 'C', 'E'] : [what[0], ...[...what.slice(1)].map(numeral), 'rest'];
      let i = 0;
      const next = () => {
        if (i && !el.isConnected) return clearInterval(timer);
        pose(steps[i++ % steps.length]);
      };
      next();
      if (steps.length > 1) timer = setInterval(next, 1100);
    }
    signal('rest');
    return { el, signal };
  }

  return { fleet, profile, sea, backdrop, dog };
})();
