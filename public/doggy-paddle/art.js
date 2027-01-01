// All the pictures: five pool tiles, five inflatables, the duck and the dog. Original drawings.
const wedge = (i, n, r, c = 20) => {
  const p = (k) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2 + Math.PI / n; return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`; };
  return `M${c} ${c}L${p(i)}L${p(i + 1)}z`;
};
const wedges = (n, r, pick, fill) => `<path fill="${fill}" d="${Array.from({ length: n }, (_, i) => i).filter(pick).map((i) => wedge(i, n, r)).join('')}"/>`;
const frond = [0, 1, 2, 3].map((i) => {
  const y = 31 - i * 6, w = 14 - i * 2.2;
  return `M20 ${y}C${20 - w * .5} ${y - 1} ${20 - w} ${y - 5} ${20 - w} ${y - 10}C${20 - w * .5} ${y - 9} 20 ${y - 6} 20 ${y - 3}M20 ${y}C${20 + w * .5} ${y - 1} ${20 + w} ${y - 5} ${20 + w} ${y - 10}C${20 + w * .5} ${y - 9} 20 ${y - 6} 20 ${y - 3}`;
}).join('');

const MOTIF = {
  parasol: ['#e8432f', `${wedges(8, 30, (i) => i % 2, '#fff4e4')}<circle cx="20" cy="20" r="3.6" fill="#fff4e4"/><circle cx="20" cy="20" r="2" fill="#e8432f"/>`],
  lemon: ['#ffc81f', `<circle cx="20" cy="20" r="15.5" fill="#fffbe0"/>${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 20 20)" d="M20 16.5L17.3 9.6Q20 7.6 22.7 9.6z" fill="#ffc81f" stroke="#ffc81f" stroke-width="1.8" stroke-linejoin="round"/>`).join('')}`],
  fish: ['#1d3f94', `<path d="M5 20C10 9 22 8 28 18L35 11.5Q33 20 35 28.5L28 22C22 32 10 31 5 20z" fill="#fff"/><path d="M17 12.6Q21 20 17 27.4M22 14.5Q25 20 22 25.5" stroke="#1d3f94" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="11" cy="18" r="1.9" fill="#1d3f94"/>`],
  palm: ['#12804f', `<path d="${frond}" fill="#b6ec8a"/><path d="M20 36V6" stroke="#b6ec8a" stroke-width="2.2" stroke-linecap="round"/>`],
  shell: ['#f47fb4', `<path d="M15 33L16 29Q4 24 5 15Q6 9 11 10Q13 5 18 7Q20 4.500 22 7Q27 5 29 10Q34 9 35 15Q36 24 24 29L25 33z" fill="#fff2f7"/><path d="M20 28V11M17.500 28L12.500 14M22.500 28L27.500 14M16 28.500L8.500 18M24 28.500L31.500 18" stroke="#f47fb4" stroke-width="1.9" stroke-linecap="round"/>`],
};
export const COLOURS = ['parasol', 'lemon', 'fish', 'palm', 'shell'];
export const PLURAL = { parasol: 'parasols', lemon: 'lemons', fish: 'fish', palm: 'palms', shell: 'shells' };
export const tile = (name) => `<svg class="tile" viewBox="0 0 40 40" aria-hidden="true"><defs><clipPath id="sq"><rect width="40" height="40" rx="6"/></clipPath></defs><g clip-path="url(#sq)"><rect width="40" height="40" fill="${MOTIF[name][0]}"/>${MOTIF[name][1]}<path d="M0 36.500H40V40H0z" fill="#0b2350" opacity=".2"/><path d="M0 0H40V2.200H0z" fill="#fff" opacity=".45"/></g></svg>`;

// --- inflatables: a fat rounded-square ring with a hole you can see the water through
const sq = (a, r) => `M${50 - a + r} ${50 - a}H${50 + a - r}Q${50 + a} ${50 - a} ${50 + a} ${50 - a + r}V${50 + a - r}Q${50 + a} ${50 + a} ${50 + a - r} ${50 + a}H${50 - a + r}Q${50 - a} ${50 + a} ${50 - a} ${50 + a - r}V${50 - a + r}Q${50 - a} ${50 - a} ${50 - a + r} ${50 - a}z`;
const spread = (n, r, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + .3; const k = r * (1 + .17 * Math.abs(Math.sin(2 * a))); return f(50 + k * Math.cos(a), 50 + k * Math.sin(a), i, a * 180 / Math.PI); }).join('');
const rays = (n, w, fill) => Array.from({ length: n }, (_, i) => `<path d="M50 50L${50 - w} -20H${50 + w}z" transform="rotate(${i * 360 / n} 50 50)" fill="${fill}"/>`).join('');
const FLOAT = {
  doughnut: `<rect width="100" height="100" fill="#e9a55c"/><path d="${sq(43, 32)}" fill="#ff9cc4"/>${spread(20, 39, (x, y, i) => `<rect x="${x - 2.600}" y="${y - 1}" width="5.200" height="2" rx="1" transform="rotate(${i * 67} ${x} ${y})" fill="${['#fff', '#ffd23f', '#22b8d6', '#e8432f'][i % 4]}"/>`)}`,
  melon: `<rect width="100" height="100" fill="#2c9b57"/><path d="${sq(43, 32)}" fill="#e9f8cf"/><path d="${sq(40.500, 30)}" fill="#ff6f6b"/>${spread(14, 36.500, (x, y, i, a) => `<ellipse cx="${x}" cy="${y}" rx="2.300" ry="1.300" transform="rotate(${a} ${x} ${y})" fill="#402030"/>`)}`,
  buoy: `<rect width="100" height="100" fill="#fffaf0"/>${rays(4, 22, '#ff6a3d')}`,
  candy: `<rect width="100" height="100" fill="#fffaf0"/>${rays(12, 9.400, '#37c6a4')}`,
  sunny: `<rect width="100" height="100" fill="#ffd23f"/>${rays(8, 7, '#fff3b8')}`,
};
export const FLOATS = Object.keys(FLOAT);
export const float = (k) => `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="ring-${k}"><path clip-rule="evenodd" d="${sq(48, 36)}${sq(26, 15)}"/></clipPath></defs><g clip-path="url(#ring-${k})">${FLOAT[k]}<path d="${sq(48, 36)}" fill="none" stroke="#0b2350" stroke-opacity=".17" stroke-width="7"/><path d="${sq(26, 15)}" fill="none" stroke="#0b2350" stroke-opacity=".2" stroke-width="6"/></g><path d="M9 40Q9 12 36 8.500" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.400" stroke-linecap="round"/></svg>`;

export const DUCK = `<svg class="tile duck" viewBox="0 0 40 40" role="img" aria-label="Rubber duck"><path d="M4 21Q9 24 14 21Q9 17 11 11Q14 4 21 5Q29 7 27 15Q26 18 27 19Q36 19 36 26Q35 36 21 36Q5 36 4 21z" fill="#ffd23f" stroke="#12295f" stroke-width="2" stroke-linejoin="round"/><path d="M26 10L35 12Q34 16 26.500 15.500z" fill="#ff7a2f" stroke="#12295f" stroke-width="2" stroke-linejoin="round"/><circle cx="20.500" cy="11.500" r="1.900" fill="#12295f"/><path d="M14 26Q20 32 27 26" fill="none" stroke="#12295f" stroke-width="2" stroke-linecap="round"/></svg>`;

// the site's dancing dog, doing the paddle
export const DOG = `<svg class="dog" viewBox="0 0 120 110" aria-hidden="true">
  <ellipse cx="60" cy="86" rx="56" ry="18" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/>
  <ellipse cx="60" cy="86" rx="44" ry="13" fill="#0b86b4" opacity=".35"/>
  <g stroke="#12295f" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">
    <g class="paw l"><path d="M34 84Q14 78 13 62Q14 54 22 56Q29 60 44 72z" fill="#fff"/><path d="M17 62l4 3" fill="none"/></g>
    <g class="paw r"><path d="M86 84Q106 78 107 62Q106 54 98 56Q91 60 76 72z" fill="#fff"/><path d="M103 62l-4 3" fill="none"/></g>
    <path d="M36 86Q34 60 60 60Q86 60 84 86Q60 96 36 86z" fill="#fff"/>
    <path d="M30 40Q30 10 60 10Q90 10 90 40Q90 68 60 68Q30 68 30 40z" fill="#fff"/>
    <path d="M36 20Q20 14 15 32Q11 52 22 57Q32 56 34 38z" fill="#2c2740"/>
    <path d="M84 20Q100 14 105 32Q109 52 98 57Q88 56 86 38z" fill="#2c2740"/>
    <path d="M33 24Q60 4 87 24L86 31Q60 15 34 31z" fill="#e8432f"/>
    <path d="M52 54Q60 62 68 54" fill="none"/><path d="M56 57Q57 65 61 65Q65 64 64 57z" fill="#ff8fa8" stroke-width="2.500"/>
  </g>
  <rect x="37" y="31" width="20" height="15" rx="7" fill="#12295f"/><rect x="63" y="31" width="20" height="15" rx="7" fill="#12295f"/><path d="M56 37H64M37 37L31 34M83 37L89 34" stroke="#12295f" stroke-width="3.500"/>
  <path d="M42 41L48 34M68 41L74 34" stroke="#7fe3f5" stroke-width="3" stroke-linecap="round"/>
  <path d="M54 48Q60 45 66 48Q64 54 60 54Q56 54 54 48z" fill="#12295f"/>
</svg>`;
