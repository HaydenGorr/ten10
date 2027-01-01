// Our own sixteen dances. Each spot is [sideways, forwards] from the dancer, as its owner sees it.
// Lopsided dances come in mirrored pairs, so neither side of the floor is favoured.
export const DANCES = {
  foxtrot: { name: 'Foxtrot', spots: [[0, 2], [-1, 0], [1, 0]] },
  conga: { name: 'Conga', spots: [[0, 1], [0, 2], [0, -1]] },
  moonwalk: { name: 'Moonwalk', spots: [[-1, 1], [1, 1], [0, -2]] },
  cancan: { name: 'Can-can', spots: [[0, 2], [-1, -1], [1, -1]] },
  limbo: { name: 'Limbo', spots: [[0, 1], [-2, -1], [2, -1]] },
  charleston: { name: 'Charleston', spots: [[-2, 1], [2, 1], [0, -1]] },
  tango: { name: 'Tango', spots: [[0, 1], [0, 2], [-1, -1]] },
  rumba: { name: 'Rumba', spots: [[0, 1], [0, 2], [1, -1]] },
  waltz: { name: 'Waltz', spots: [[-1, 1], [1, 0], [0, -1]] },
  twostep: { name: 'Two-step', spots: [[1, 1], [-1, 0], [0, -1]] },
  polka: { name: 'Polka', spots: [[-1, 2], [1, 0], [-1, -1]] },
  jig: { name: 'Jig', spots: [[1, 2], [-1, 0], [1, -1]] },
  twist: { name: 'Twist', spots: [[-2, 0], [1, 1], [0, -1]] },
  shimmy: { name: 'Shimmy', spots: [[2, 0], [-1, 1], [0, -1]] },
  chacha: { name: 'Cha-cha', spots: [[-1, 0], [-2, 0], [1, 1]] },
  mambo: { name: 'Mambo', spots: [[1, 0], [2, 0], [-1, 1]] },
};

const G = '#0d3b34', R = '#e2492f', Y = '#f2b632', T = '#1f8a75', W = '#fffaf0';
// pictures, drawn in a 160 x 84 window; the other eleven come with the full build
const PICS = {
  foxtrot: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round"><path fill="${R}" d="M52 10 72 26h16l20-16 4 34-32 34-32-34z"/><path fill="${W}" d="M49 45 72 47l8 14 8-14 23-2-31 33z"/></g><circle cx="67" cy="40" r="4" fill="${G}"/><circle cx="93" cy="40" r="4" fill="${G}"/><circle cx="80" cy="73" r="6" fill="${G}"/>`,
  moonwalk: `<path fill="${Y}" stroke="${G}" stroke-width="4" stroke-linejoin="round" d="M88 6a36 36 0 1 0 22 58A32 32 0 0 1 88 6z"/><g fill="${T}"><path d="m124 14 4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/><path d="m30 50 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></g><path d="M62 46q6 6 12 0" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round"/>`,
  limbo: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path fill="${T}" d="M28 10h9v68h-9zM123 10h9v68h-9z"/><path fill="${R}" d="M18 32h124v10H18z"/><path fill="none" d="M50 33 42 41M76 33l-8 8M102 33l-8 8"/><path fill="${Y}" d="M62 78q0-22 18-22t18 22z"/></g>`,
  cancan: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round"><path fill="${R}" d="M68 8h24l10 24H58z"/><path fill="${W}" d="M58 32h44l14 16H44z"/><path fill="${R}" d="M44 48h72l16 18H28z"/><path fill="${Y}" d="M28 66q6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0l13 0z"/></g>`,
  waltz: `<g stroke="${G}" stroke-width="5" fill="none"><path d="M56 62V16l46-8v46"/><path d="M56 28l46-8"/></g><g stroke="${G}" stroke-width="4"><ellipse cx="46" cy="64" rx="13" ry="10" fill="${T}"/><ellipse cx="92" cy="56" rx="13" ry="10" fill="${R}"/></g>`,
};

/** rival: turn the spots round, so they show how the dance comes at you. small: no picture. */
export function cardSVG(id, { rival = false, small = false, lit = false } = {}) {
  const dance = DANCES[id], top = small ? 50 : 146, H = top + 172, f = rival ? -1 : 1;
  const marked = new Set(dance.spots.map(([x, y]) => `${x * f},${y * f}`));
  let dots = '';
  for (let y = 2; y >= -2; y--) for (let x = -2; x <= 2; x++) {
    const cx = 100 + x * 28, cy = top + 75 - y * 28;
    if (!x && !y) dots += `<g fill="${G}" transform="translate(${cx} ${cy}) scale(.8) translate(${-cx} ${-cy})"><ellipse cx="${cx}" cy="${cy + 4}" rx="7.5" ry="6"/><circle cx="${cx - 9}" cy="${cy - 2}" r="3.4"/><circle cx="${cx - 3.4}" cy="${cy - 8}" r="3.4"/><circle cx="${cx + 3.4}" cy="${cy - 8}" r="3.4"/><circle cx="${cx + 9}" cy="${cy - 2}" r="3.4"/></g>`;
    else if (marked.has(`${x},${y}`)) dots += `<circle cx="${cx}" cy="${cy}" r="12" fill="${lit ? '#ff9d00' : T}"/>`;
    else dots += `<circle cx="${cx}" cy="${cy}" r="3" fill="#cdb98f"/>`;
  }
  let cloth = ''; // a gingham strip along the bottom, like the blanket's hem
  for (let x = 0; x < 200; x += 20) cloth += `M${x} ${H - 20}h10v20h-10z`;
  const clip = `hem-${id}-${small}`;
  return `<svg viewBox="0 0 200 ${H}" role="img" aria-label="${dance.name}"><clipPath id="${clip}"><rect width="200" height="${H}" rx="14"/></clipPath>
    <g clip-path="url(#${clip})"><path fill="#fff6e4" d="M0 0h200v${H}H0z"/><g fill="#d9342b" fill-opacity=".62"><path d="${cloth}"/><path d="M0 ${H - 20}h200v10H0z"/></g></g>
    ${small ? '' : `<g transform="translate(20 16)">${PICS[id]}</g>`}
    <text x="100" y="${top - 12}" text-anchor="middle">${dance.name}</text>${dots}</svg>`;
}
