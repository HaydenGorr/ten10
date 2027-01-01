'use strict';
// Pink City's drawings: our own take on Jaipur's bazaars (cusped sandstone windows, rooftop
// domes, marigolds) in the thick ink outline of the dancing dog on the front door, who rides
// the camels here. Each drawing is the inside of a 100 x 100 svg unless BOXES says otherwise.
(() => {
  const INK = '#35102e';
  const GOLD = '#ffcf4a';
  const line = `stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
  const mid = line.replace('"4"', '"3"');
  const thin = mid + ' fill="none"';
  const dots = (points, r, fill) => points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
  // marigolds along a hanging curve from (x0, y0) to (x1, y0), dipping by `sag`
  const swag = (x0, x1, y0, sag, n, r) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return `<circle cx="${(x0 + (x1 - x0) * t).toFixed(1)}" cy="${(y0 + sag * 4 * t * (1 - t)).toFixed(1)}" r="${r}" fill="${i % 2 ? '#ffb52e' : '#ff8a1f'}"/>`;
  }).join('');
  const ring = Array.from({ length: 12 }, (_, i) => [50 + 27 * Math.cos((i * Math.PI) / 6), 42 + 29 * Math.sin((i * Math.PI) / 6)]);

  const DOG = `<g class="camel-body">
      <path d="M71 72c8 1 13-2 15-9" fill="none" ${line} stroke-width="5"/>
      <path d="M38 84l-3 10h10l2-8M60 84l3 10H53l-2-8" fill="#fff" ${line}/>
      <path d="M33 54c-5 12-6 24 1 31 7 6 26 6 33 0 7-7 6-19 1-31z" fill="#fff" ${line}/>
      <path class="arm l" d="M35 62c-9-1-15-7-17-15" fill="none" ${line} stroke-width="5"/>
      <path class="arm r" d="M66 62c9-1 15-7 17-15" fill="none" ${line} stroke-width="5"/>
      <path d="M50 12c-18 0-26 11-26 24s9 22 26 22 26-9 26-22-8-24-26-24z" fill="#fff" ${line}/>
      <path d="M35 15c-13 1-20 11-20 23 0 7 6 9 10 5 5-6 5-19 10-28zM65 15c13 1 20 11 20 23 0 7-6 9-10 5-5-6-5-19-10-28z" fill="${INK}" ${line}/>
      <circle cx="41" cy="35" r="3.2" fill="${INK}"/><circle cx="59" cy="35" r="3.2" fill="${INK}"/>
      <ellipse cx="50" cy="41" rx="4" ry="3" fill="${INK}"/><path d="M50 44c0 4-5 5-7 3M50 44c0 4 5 5 7 3" ${thin} stroke-width="2.5"/>
      <g fill="#ffb3cf"><circle cx="34" cy="43" r="3.5"/><circle cx="66" cy="43" r="3.5"/></g></g>`;

  const DRAW = {
    // a cut ruby in a gold setting
    ruby: `<path d="M50 6l8 9 12-3 3 12 12 3-3 12 9 11-9 11 3 12-12 3-3 12-12-3-8 9-8-9-12 3-3-12-12-3 3-12-9-11 9-11-3-12 12-3 3-12 12 3z" fill="${GOLD}" ${line}/>
      <path d="M37 27h26l13 13v20L63 73H37L24 60V40z" fill="#e0234e" ${line}/>
      <path d="M42 38h16l7 7v10l-7 7H42l-7-7V45z" fill="#ff6d8b" ${mid}/>
      <path d="M37 27l5 11M63 27l-5 11M76 40l-11 5M76 60l-11-5M63 73l-5-11M37 73l5-11M24 60l11-5M24 40l11 5" ${thin}/>
      <path d="M42 46l5-4" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
    // a brimming pot of coins
    gold: `<g fill="${GOLD}" ${mid}><circle cx="36" cy="26" r="10"/><circle cx="63" cy="25" r="10"/><circle cx="50" cy="17" r="10"/><circle cx="29" cy="35" r="8"/><circle cx="71" cy="35" r="8"/><circle cx="50" cy="33" r="10"/></g>
      <path d="M34 50c-14 6-20 14-20 23 0 14 15 21 36 21s36-7 36-21c0-9-6-17-20-23z" fill="#e8892b" ${line}/>
      <path d="M26 40h48c4 0 5 3 4 6s-5 6-9 6H31c-4 0-8-3-9-6s0-6 4-6z" fill="#ffb13d" ${line}/>
      <path d="M17 68c20 8 46 8 66 0M18 80c20 8 44 8 64 0" ${thin}/>
      ${dots([[30, 78.5], [43, 80.5], [57, 80.5], [70, 78.5]], 2.6, INK)}
      <path d="M47 14l5-2" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    // a jhumka: a silver bell earring
    silver: `<path d="M50 5c-8 0-10 7-4 10" ${line} fill="none"/>
      <circle cx="50" cy="25" r="11" fill="#f4f8fc" ${line}/><circle cx="50" cy="25" r="4" fill="#e0234e" ${mid}/>
      <path d="M50 42c-17 0-28 11-30 28h60c-2-17-13-28-30-28z" fill="#dfe8f0" ${line}/><path d="M50 36v6" ${line}/>
      <path d="M27 57c14 5 32 5 46 0" ${thin}/>
      <rect x="16" y="68" width="68" height="9" rx="4.5" fill="#f4f8fc" ${line}/>
      <g fill="#fff" ${mid}><circle cx="23" cy="84" r="5"/><circle cx="36.5" cy="86" r="5"/><circle cx="50" cy="87" r="5"/><circle cx="63.5" cy="86" r="5"/><circle cx="77" cy="84" r="5"/></g>`,
    // a bolt of block-printed cloth, unrolling
    silk: `<path d="M24 26h56v56c-5 5-9 5-14 0s-9-5-14 0-9 5-14 0-9-5-14 0z" fill="#ff5fa2" ${line}/>
      <path d="M26 71h52" stroke="${GOLD}" stroke-width="7"/><path d="M26 66h52M26 76h52" ${thin}/>
      ${[[38, 46], [66, 46], [52, 56]].map(([x, y]) => `<g transform="translate(${x} ${y})"><g fill="#fff"><circle cy="-5" r="3.6"/><circle cx="5" r="3.6"/><circle cy="5" r="3.6"/><circle cx="-5" r="3.6"/></g><circle r="2.8" fill="${GOLD}"/></g>`).join('')}
      <path d="M18 14h64c6 0 9 4 9 9.5s-3 9.5-9 9.5H18c-6 0-9-4-9-9.5s3-9.5 9-9.5z" fill="#ff86bb" ${line}/>
      <circle cx="18" cy="23.5" r="9" fill="#fff0d8" ${line}/><path d="M18 23.5c0-3 4-2 4 1s-6 4-7 0" ${thin}/>
      ${dots([[38, 23.5], [52, 23.5], [66, 23.5], [79, 23.5]], 2.6, '#fff')}`,
    // a heap of ground spice in a brass bowl, with a chilli
    spice: `<path d="M50 10c5 10 12 15 18 25 5 8 10 14 14 20H18c4-6 9-12 14-20 6-10 13-15 18-25z" fill="#d8321f" ${line}/>
      <path d="M50 24c3 7 8 11 12 17M40 42c-3 4-5 6-7 9M56 46l4 5" stroke="#ff8b5e" stroke-width="3.5" stroke-linecap="round" fill="none"/>
      <path d="M10 54h80c0 18-12 30-28 32v4c4 1 6 2 6 5H32c0-3 2-4 6-5v-4C22 84 10 72 10 54z" fill="${GOLD}" ${line}/>
      <path d="M13 64c22 6 52 6 74 0" ${thin}/>
      ${dots([[28, 74], [39, 76.5], [50, 77.5], [61, 76.5], [72, 74]], 2.6, INK)}
      <path d="M71 21c10-4 18 2 20 14-9 1-17-4-20-14z" fill="#3f9d3c" ${mid}/><path d="M71 21c-2-3-4-4-7-4" ${thin}/>`,
    // a mojari, the curled-toe leather shoe
    leather: `<path d="M8 66c-1-12 2-24 6-26 5 7 14 11 25 11 13 0 24 8 33 7 6-1 9-6 8-12-1-5-7-5-8-1-5-9 5-17 13-12 10 6 8 24-1 34-5 6-9 9-16 11H20c-8 0-11-4-12-12z" fill="#e0894a" ${line}/>
      <path d="M14 40c6 9 15 12 25 12 2 5 0 10-5 12-11 3-20-3-24-14z" fill="#8c2f4e" ${mid}/>
      <path d="M9 74c12 5 48 6 66 0" ${thin}/>
      <path d="M44 63c4-6 12-7 20 0-8 6-16 6-20 0z" fill="${GOLD}" ${mid}/>
      <circle cx="88" cy="30" r="6" fill="#ff5fa2" ${mid}/>`,
    dog: DOG,
    // a camel dressed for a procession, with the dancing dog up top
    camel: `<g fill="#d99a52" ${mid}><path d="M21 66l-2 28h8l3-26zM33 68v26h8l1-26zM54 68l1 26h8l1-28zM65 64l4 30h7l-1-34z"/></g>
      <g transform="translate(19 0) scale(.46)">${DOG}</g>
      <path d="M14 62c-1-10 6-16 14-18 4-9 24-9 28 0 6 2 12 4 15 1 4-5 2-15 5-22 2-7 9-9 14-6 6 3 7 9 2 11l-8 2c-1 12-1 29-12 38-7 5-48 5-54 0-3-2-4-4-4-6z" fill="#efb56c" ${line}/>
      <path d="M14 60c-5 2-6 7-5 12" ${thin}/><path d="M77 17l-1-6 6 3" fill="#efb56c" ${mid}/>
      <circle cx="84" cy="21.5" r="2.3" fill="${INK}"/>
      <path d="M27 44c5-7 25-7 30 0l4 21c-12 4-26 4-38 0z" fill="#e0234e" ${line}/>
      <path d="M25 56c11 3 23 3 34 0" stroke="${GOLD}" stroke-width="4" fill="none"/>
      ${dots([[34, 48], [42, 49], [50, 48]], 2.4, GOLD)}
      ${dots([[25, 69], [36, 71], [48, 71], [59, 69]], 3, GOLD)}
      <path d="M71 45l14 2" stroke="${INK}" stroke-width="9"/><path d="M71 45l14 2" stroke="#ff8a1f" stroke-width="4"/>`,
    // what each round is worth: a marigold garland
    garland: `<g ${mid}>${dots(ring.filter((_, i) => i % 2), 10, '#ffc23d')}${dots(ring.filter((_, i) => !(i % 2)), 10, '#ff8a1f')}
      <circle cx="50" cy="80" r="8" fill="#e0234e"/><path d="M44 88l-2 8M50 89v8M56 88l2 8"/></g>`,
    // the cusped window behind every card's picture
    window: `<path d="M9 106V48c0-7 3-9 7-10-1-8 3-13 10-14 0-7 5-11 11-10 2-6 8-7 13-12 5 5 11 6 13 12 6-1 11 3 11 10 7 1 11 6 10 14 4 1 7 3 7 10v58z" fill="#fff6e3" fill-opacity=".5" stroke="#fff6e3" stroke-width="2.5"/>`,
    // one bay of the bazaar's roof: a dome, a painted cornice and a marigold swag
    bay: `<path d="M50 2v9" stroke="${GOLD}" stroke-width="3.5" stroke-linecap="round"/><circle cx="50" cy="8" r="3.2" fill="${GOLD}"/>
      <path d="M26 34c-4-10 8-17 24-23 16 6 28 13 24 23z" fill="#f39a86" ${mid}/>
      <path d="M38 32c-2-7 4-13 12-19M62 32c2-7-4-13-12-19M50 14v18" stroke="#fff0d8" stroke-width="2" fill="none"/>
      <path d="M-1 34h102v15H-1z" fill="#dd6f61"/><path d="M-1 34h102M-1 49h102" stroke="${INK}" stroke-width="2.5"/>
      <path d="M-1 37.5h102" stroke="#fff0d8" stroke-width="1.8"/>
      ${[10, 30, 50, 70, 90].map((x) => `<path d="M${x - 5} 47v-3c0-2 3-3 5-5 2 2 5 3 5 5v3z" fill="#fff0d8"/>`).join('')}
      ${swag(0, 100, 52, 11, 17, 4)}`,
  };
  const BOXES = { window: '0 0 100 106', bay: '0 0 100 70' };

  const svg = (name, cls = '') => `<svg class="art ${cls}" viewBox="${BOXES[name] || '0 0 100 100'}" aria-hidden="true">${DRAW[name]}</svg>`;
  window.PinkCityArt = { svg };
})();
