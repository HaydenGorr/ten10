const { DANCES } = window.PawDeDeuxRules;

const G = '#0d3b34', R = '#e2492f', Y = '#f2b632', T = '#1f8a75', W = '#fffaf0';
const line = `stroke="${G}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
// one picture for each dance, drawn in a 160 x 84 window
const PICS = {
  foxtrot: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round"><path fill="${R}" d="M52 10 72 26h16l20-16 4 34-32 34-32-34z"/><path fill="${W}" d="M49 45 72 47l8 14 8-14 23-2-31 33z"/></g><circle cx="67" cy="40" r="4" fill="${G}"/><circle cx="93" cy="40" r="4" fill="${G}"/><circle cx="80" cy="73" r="6" fill="${G}"/>`,
  moonwalk: `<path fill="${Y}" stroke="${G}" stroke-width="4" stroke-linejoin="round" d="M88 6a36 36 0 1 0 22 58A32 32 0 0 1 88 6z"/><g fill="${T}"><path d="m124 14 4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/><path d="m30 50 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></g><path d="M62 46q6 6 12 0" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round"/>`,
  limbo: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path fill="${T}" d="M28 10h9v68h-9zM123 10h9v68h-9z"/><path fill="${R}" d="M18 32h124v10H18z"/><path fill="none" d="M50 33 42 41M76 33l-8 8M102 33l-8 8"/><path fill="${Y}" d="M62 78q0-22 18-22t18 22z"/></g>`,
  cancan: `<g stroke="${G}" stroke-width="4" stroke-linejoin="round"><path fill="${R}" d="M68 8h24l10 24H58z"/><path fill="${W}" d="M58 32h44l14 16H44z"/><path fill="${R}" d="M44 48h72l16 18H28z"/><path fill="${Y}" d="M28 66q6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0 6 14 13 0z"/></g>`,
  waltz: `<g stroke="${G}" stroke-width="5" fill="none"><path d="M56 62V16l46-8v46"/><path d="M56 28l46-8"/></g><g stroke="${G}" stroke-width="4"><ellipse cx="46" cy="64" rx="13" ry="10" fill="${T}"/><ellipse cx="92" cy="56" rx="13" ry="10" fill="${R}"/></g>`,
  conga: `<g ${line}><path fill="${R}" d="M56 20q-6 26 8 58h32q14-32 8-58z"/><path fill="none" d="M56 24 72 50 80 26 88 50 104 24M62 56h36"/><ellipse cx="80" cy="18" rx="25" ry="10" fill="${W}"/></g>`,
  charleston: `<path d="M78 40q-4-28 26-34 12 20-6 34-10 8-20 0z" fill="${T}" ${line}/><path d="M78 40 98 16" ${line}/><path d="M26 54q54-26 108 0v12q-54-26-108 0z" fill="${Y}" ${line}/><circle cx="80" cy="46" r="9" fill="${R}" ${line}/>`,
  tango: `<g ${line}><path fill="none" d="M80 48v30"/><path fill="${T}" d="M80 68q6-16 26-14-4 16-26 14zM80 74q-6-16-26-14 4 16 26 14z"/><path fill="${R}" d="M56 18q0 34 24 34t24-34l-13 6L80 8 69 24z"/><path fill="none" d="M69 24q0 16 11 18 11-2 11-18"/></g>`,
  rumba: `<g ${line} transform="rotate(-38 80 42)"><path fill="${Y}" d="M30 42c0-22 24-24 32-12 8 6 26 0 26 12s-18 6-26 12c-8 12-32 10-32-12z"/><path fill="${R}" d="M86 37h44v10H86z"/><path fill="${G}" d="M130 34h14v16h-14z"/><circle cx="62" cy="42" r="8" fill="${G}"/></g>`,
  twostep: `<g ${line}><path fill="${Y}" d="M52 54q2-44 16-44 7 0 12 6 5-6 12-6 14 0 16 44z"/><path fill="${R}" d="M52 44h56v12H52z"/><path fill="${Y}" d="M14 44q20 14 66 14t66-14q-10 32-66 32T14 44z"/></g>`,
  polka: `<g ${line}><path fill="${W}" d="M58 18 64 12l6 6 6-6 6 6 6-6 6 6 6-6 4 6v50l-4 6-6-6-6 6-6-6-6 6-6-6-6 6-6-6z"/><path fill="none" d="M70 18v50M82 18v50M94 18v50"/><path fill="${R}" d="M30 12h28v60H30z"/><path fill="${T}" d="M104 12h28v60h-28z"/></g><g fill="${W}"><circle cx="44" cy="27" r="4"/><circle cx="44" cy="42" r="4"/><circle cx="44" cy="57" r="4"/><path d="M114 22h8v8h-8zM114 38h8v8h-8zM114 54h8v8h-8z"/></g>`,
  jig: `<g fill="${T}" ${line}><path fill="none" d="M82 46q2 20 14 32"/><path d="M80 44C58 42 62 10 80 20 98 10 102 42 80 44z"/><path d="M78 46C62 62 36 48 50 38 40 22 66 24 78 46z"/><path d="M82 46c16 16 42 2 28-8 10-16-16-14-28 8z"/></g>`,
  twist: `<path d="M80 52v28" ${line}/><circle cx="80" cy="34" r="29" fill="${W}" ${line}/><path d="M80 34c0-10 14-10 15 1 1 14-20 19-28 7-9-16 8-31 24-27" fill="none" stroke="${R}" stroke-width="8" stroke-linecap="round"/>`,
  shimmy: `<g ${line}><ellipse cx="80" cy="70" rx="54" ry="9" fill="${W}"/><path fill="${R}" d="M44 68q2-12 6-22 4-8 12-8 0-20 18-22 18 2 18 22 8 0 12 8 4 10 6 22-36 8-72 0z"/><path fill="none" d="M62 38q18 6 36 0M28 34q-8 8 0 16M132 34q8 8 0 16"/><circle cx="80" cy="12" r="7" fill="${Y}"/></g>`,
  chacha: `<g ${line}><path fill="none" stroke-width="7" d="M62 42 46 78M98 42l16 36"/><ellipse cx="66" cy="26" rx="17" ry="22" fill="${R}" transform="rotate(20 66 26)"/><ellipse cx="94" cy="26" rx="17" ry="22" fill="${Y}" transform="rotate(-20 94 26)"/><path fill="none" stroke="${W}" d="M54 22l28 10M78 32l28-10"/></g>`,
  mambo: `<g ${line}><path fill="none" d="M44 40v22q0 10 12 10h28q12 0 12-10V40"/><path fill="${Y}" d="M22 35h84l28-21v52l-28-21H22z"/><path fill="${R}" d="M14 32h10v16H14z"/><path fill="${W}" d="M56 20h8v16h-8zM70 20h8v16h-8zM84 20h8v16h-8z"/></g>`,
};

/** rival: the whole card faces the other player, so its spots show how the dance comes at you. small: no picture. */
export function cardSVG(id, { rival = false, small = false, lit = false } = {}) {
  const dance = DANCES[id], top = small ? 50 : 146, H = top + 172;
  const marked = new Set(dance.spots.map(([x, y]) => `${x},${y}`));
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
  return `<svg class="${rival ? 'turned' : ''}" viewBox="0 0 200 ${H}" role="img" aria-label="${dance.name}"><clipPath id="${clip}"><rect width="200" height="${H}" rx="14"/></clipPath>
    <g clip-path="url(#${clip})"><path fill="#fff6e4" d="M0 0h200v${H}H0z"/><g fill="#d9342b" fill-opacity=".62"><path d="${cloth}"/><path d="M0 ${H - 20}h200v10H0z"/></g></g>
    ${small ? '' : `<g transform="translate(20 16)">${PICS[id]}</g>`}
    <text x="100" y="${top - 12}" text-anchor="middle">${dance.name}</text>${dots}</svg>`;
}
