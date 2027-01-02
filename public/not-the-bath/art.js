'use strict';
// Not the Bath's drawings: a three-ink screenprint. Flat shapes with no outlines, dot tints,
// and inks that darken where they overlap. Each picture fills a 100 x 100 box.
(() => {
  const P = '#ff4f86', Y = '#ffe02e', B = '#2f55e6', K = '#21186f', W = '#fff';
  const over = 'style="mix-blend-mode:multiply"';
  const FLOOD = { pink: P, yellow: Y, sky: '#a9d3ff', rose: '#ffb9cf' };
  const dot = (id, c, r, s) => `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="${c}"/></pattern>`;
  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    ${dot('dp', P, 1, 3)}${dot('db', B, 0.85, 3)}${dot('dy', Y, 1.15, 3)}${dot('dw', W, 0.9, 3.4)}${dot('dB', B, 2.2, 7)}</defs></svg>`;
  const stroke = (d, c, w, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

  // A dog's face from the front, centred on 0,0 and about 60 wide.
  const face = (x, y, s, o = {}) => `<g transform="translate(${x} ${y}) rotate(${o.tilt || 0}) scale(${s})">
    <path d="M0-27C18-27 27-15 27 1 27 18 15 26 0 26S-27 18-27 1C-27-15-18-27 0-27z" fill="${W}"/>
    <path d="M6 25.500C18 24 27 16 27 1 27-8 24-16 18-21 22-4 18 14 6 25.500z" fill="url(#db)" opacity=".6"/>
    <path d="M-17-24C-33-27-40-12-37 6c1 9 10 11 13 3 3-9 2-19 7-33z" fill="${B}"/>
    <path d="M17-24C33-27 40-12 37 6c-1 9-10 11-13 3-3-9-2-19-7-33z" fill="${B}"/>
    <path d="M-17-24C-33-27-40-12-37 6c1 9 10 11 13 3 3-9 2-19 7-33z" fill="url(#dp)" ${over} transform="translate(-1.500 1)"/>
    ${o.eyes ?? `<circle cx="-10" cy="-2" r="3.400" fill="${K}"/><circle cx="10" cy="-2" r="3.400" fill="${K}"/>`}
    <ellipse cx="-15" cy="8" rx="5" ry="3.500" fill="${P}" opacity=".55"/><ellipse cx="15" cy="8" rx="5" ry="3.500" fill="${P}" opacity=".55"/>
    <path d="M-5.500 4.500h11c1.500 4-2.500 7-5.500 7s-7-3-5.500-7z" fill="${K}"/>
    ${o.mouth ?? stroke('M-7 14c2 4 6 4 7 0 1 4 5 4 7 0', K, 2)}</g>`;

  const bubbles = (list) => list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${W}"/><circle cx="${x + r * .15}" cy="${y + r * .2}" r="${r * .8}" fill="url(#db)" opacity=".55"/><circle cx="${x - r * .35}" cy="${y - r * .35}" r="${r * .22}" fill="${W}"/>`).join('');
  const tub = `
    ${stroke('M84 52V20c0-10-16-11-17-1', B, 5)}<path d="M57 19h20l4 8H53z" fill="${B}"/>
    ${[58, 64, 70, 76].map((x, i) => stroke(`M${x} 31l${-2 + i} 11`, W, 2.2, 'stroke-dasharray="3 4"')).join('')}
    <path d="M18 88c-7 1-9 8-3 9 6 0 9-5 10-11zM82 88c7 1 9 8 3 9-6 0-9-5-10-11z" fill="${Y}"/>
    <path d="M10 54h80c0 23-8 36-22 36H32C18 90 10 77 10 54z" fill="${W}"/>
    <path d="M52 90h16c14 0 22-13 22-36H74c0 18-7 30-22 36z" fill="url(#db)"/>
    <rect x="5" y="49" width="90" height="8" rx="4" fill="${B}"/>
    ${bubbles([[20, 44, 8], [33, 41, 10], [47, 45, 7], [58, 47, 5], [13, 32, 4], [27, 23, 5]])}
    <path d="M62 44c2-6 7-6 8-3 5-1 9 1 8 5-1 4-14 4-16-2z" fill="${Y}"/><circle cx="64" cy="38" r="5" fill="${Y}"/><path d="M59 38l-6 1 6 2z" fill="${K}"/><circle cx="63" cy="37" r="1.100" fill="${K}"/>`;
  const bone = (x, y, s, r, c) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M-16-6c-2-9-15-8-14 1-8 3-6 13 2 12 2 7 12 6 12-1h32c0 7 10 8 12 1 8 1 10-9 2-12 1-9-12-10-14-1z" fill="${c}"/>`;

  const PICTURES = {
    bath: tub,
    bed: `<path d="M0 0h100v78H0z" fill="url(#dp)" opacity=".35"/>
      <path d="M4 20c0-7 10-7 10 0v64H4zM86 30c0-7 10-7 10 0v54H86z" fill="${B}"/>
      <path d="M12 36c0-9 26-9 26 0v10H12z" fill="${W}"/><path d="M10 42c20-5 30 3 78-2v18H10z" fill="${P}"/>
      <path d="M40 41c16-1 30 2 48-1v18H40z" fill="url(#db)" ${over}/>
      <path d="M10 57h78v27H10z" fill="${K}"/>
      <ellipse cx="38" cy="71" rx="6" ry="7" fill="${W}"/><ellipse cx="56" cy="71" rx="6" ry="7" fill="${W}"/><circle cx="40" cy="72" r="3" fill="${K}"/><circle cx="58" cy="72" r="3" fill="${K}"/>
      <path d="M43 79h9c1 5-10 5-9 0z" fill="${P}"/>
      <path d="M0 84h100v16H0z" fill="${B}"/><path d="M10 57l6 8 7-8 7 8 7-8 7 8 7-8 7 8 7-8 7 8 7-8 7 8 4-8z" fill="${P}"/>
      ${stroke('M72 90c8 0 13-3 14-9', W, 6)}`,
    sniff: `${stroke('M12 84c10-10-6-18 4-28s-4-16 4-26', Y, 6)}${stroke('M88 84c-10-10 6-18-4-28s4-16-4-26', Y, 6)}${stroke('M14 86c10-10-6-18 4-28s-4-16 4-26', P, 2.5, over)}${stroke('M90 86c-10-10 6-18-4-28s4-16-4-26', P, 2.5, over)}
      <path d="M50 0c22 0 30 14 30 40 0 30-10 48-30 48S20 70 20 40C20 14 28 0 50 0z" fill="${W}"/>
      <path d="M58 87c15-4 22-20 22-47 0-22-6-36-20-39 12 30 10 66-2 86z" fill="url(#db)" opacity=".6"/>
      <circle cx="35" cy="17" r="4" fill="${K}"/><circle cx="65" cy="17" r="4" fill="${K}"/>
      <path d="M50 31c17 0 24 7 22 18-2 12-13 18-22 18s-20-6-22-18c-2-11 5-18 22-18z" fill="${B}"/>
      <path d="M50 31c17 0 24 7 22 18-2 12-13 18-22 18s-20-6-22-18c-2-11 5-18 22-18z" fill="url(#dp)" ${over} transform="translate(2 2)"/>
      <ellipse cx="40" cy="52" rx="5" ry="6" fill="${K}"/><ellipse cx="60" cy="52" rx="5" ry="6" fill="${K}"/><path d="M36 38c5-3 12-4 18-3" stroke="${W}" stroke-width="3.500" stroke-linecap="round" fill="none"/>
      ${stroke('M50 67v7M36 74c4 7 12 7 14 0 2 7 10 7 14 0', K, 3)}`,
    eyes: `<circle cx="50" cy="50" r="42" fill="url(#dp)"/>${face(50, 52, 1.32, {
      tilt: -6,
      eyes: `<circle cx="-11" cy="-4" r="9.500" fill="${K}"/><circle cx="11" cy="-4" r="9.500" fill="${K}"/><circle cx="-8" cy="-8" r="3.500" fill="${W}"/><circle cx="14" cy="-8" r="3.500" fill="${W}"/><circle cx="-14" cy="0" r="1.800" fill="${W}"/><circle cx="8" cy="0" r="1.800" fill="${W}"/>${stroke('M-20-17l9-3M20-17l-9-3', K, 2)}`,
      mouth: stroke('M-5 18c3-3 7-3 10 0', K, 2),
    })}<path d="M24 62c-5 7-4 11 0 11s5-4 0-11z" fill="${B}"/>`,
    stay: `<path d="M0 84h100v16H0z" fill="${P}"/><ellipse cx="52" cy="86" rx="34" ry="5" fill="${K}" opacity=".85"/>
      ${stroke('M70 80c10 2 16-3 15-11', W, 6)}
      <path d="M36 50c-8 16-10 28-8 36h44c2-8 0-20-8-36z" fill="${W}"/><path d="M56 86h16c2-8 0-20-8-36h-6c6 14 6 26-2 36z" fill="url(#db)" opacity=".7"/>
      ${stroke('M42 86V70M58 86V70', B, 2.5)}<path d="M33 53c10 6 24 6 34 0l1 6c-10 6-26 6-36 0z" fill="${P}"/><circle cx="50" cy="63" r="4" fill="${Y}"/><circle cx="50" cy="63" r="4" fill="url(#dp)" ${over}/>
      ${face(50, 35, .86, { eyes: stroke('M-14-2c2 3 6 3 8 0M6-2c2 3 6 3 8 0', K, 2.400) })}
      ${bone(50, 41, .4, 0, P)}`,
    zoomies: `<path d="M0 82h100v18H0z" fill="${B}"/><path d="M0 82h100v18H0z" fill="url(#dp)" ${over}/>
      ${stroke('M4 30h22M2 44h16M6 58h14', Y, 4)}${stroke('M14 76c-8-6 0-16 7-9s-4 17-14 13', W, 3)}
      ${stroke('M30 46c-8-2-13-9-9-17', W, 6)}
      ${stroke('M34 62l-15 12M42 64l-9 16M66 62l16 13M60 64l13 17', W, 7)}
      <path d="M26 54c0-14 14-17 28-16 16 0 24 4 24 14 0 12-12 17-27 17S26 66 26 54z" fill="${W}"/><path d="M28 60c6 8 38 10 49-3-2 9-12 12-26 12-12 0-21-3-23-9z" fill="url(#db)"/>
      ${face(74, 33, .74, { tilt: 10, mouth: `<path d="M-9 13h18c0 14-18 14-18 0z" fill="${P}"/>`, eyes: `<circle cx="-10" cy="-3" r="6" fill="${K}"/><circle cx="10" cy="-3" r="6" fill="${K}"/><circle cx="-10" cy="-3" r="2" fill="${W}"/><circle cx="10" cy="-3" r="2" fill="${W}"/>` })}`,
    sock: `<circle cx="50" cy="40" r="36" fill="url(#dw)"/>${face(50, 36, 1.12, { tilt: 5, mouth: '', eyes: `<path d="M-15-3a5 5 0 0110 0zM5-3a5 5 0 0110 0z" fill="${K}"/>${stroke('M-17-7l11 3M17-7l-11 3', K, 2.200)}` })}
      <g transform="translate(47 50) rotate(8)"><path id="s" d="M-9 0H9v24c0 5 4 7 12 9 9 2 9 14-2 14C2 47-9 42-9 28z" fill="${Y}"/>
      <path d="M-9 7H9v6H-9zM-9 19H9v5l.5 2H-9zM10 32c4 1 6 2 11 2 7 2 8 13-2 13-4 0-7 0-9-1 3-4 3-9 0-14z" fill="${P}"/><path d="M-9 0h5v28c0 10 8 16 18 19C2 47-9 42-9 28z" fill="url(#db)" ${over}/></g>
      ${stroke('M36 53c8 5 20 6 28 2', K, 3)}`,
    tug: `<path d="M0 86h100v14H0z" fill="${B}"/><path d="M0 86h100v14H0z" fill="url(#dp)" ${over}/>
      <path d="M0 100V62c6-10 20-10 26 4l4 34zM100 100V62c-6-10-20-10-26 4l-4 34z" fill="${W}"/><path d="M100 100V62c-4-7-12-9-18-4 8 12 6 28 2 42z" fill="url(#db)" opacity=".7"/>
      ${face(21, 46, .68, { tilt: 16, mouth: '', eyes: stroke('M-14-4l8 3-8 3M14-4l-8 3 8 3', K, 2.500) })}${face(79, 46, .68, { tilt: -16, mouth: '', eyes: stroke('M-14-4l8 3-8 3M14-4l-8 3 8 3', K, 2.500) })}
      ${stroke('M22 59c18 5 38 5 56 0', P, 7)}${stroke('M28 58l4 6M37 60l4 6M46 60.500l4 6M55 60.500l4 5M64 59.500l4 5', W, 2)}
      <circle cx="50" cy="63" r="6" fill="${P}"/>${stroke('M50 18v10M36 22l5 8M64 22l-5 8', P, 4)}`,
    bone: `<path d="M0 66h100v34H0z" fill="${K}"/><path d="M0 66h100v34H0z" fill="url(#dp)" opacity=".7"/>
      <path d="M10 70c8-16 30-16 36 0z" fill="${K}"/><ellipse cx="62" cy="74" rx="28" ry="9" fill="${B}"/>
      ${[[14, 40, 4], [26, 30, 3], [8, 24, 3], [22, 48, 5], [34, 42, 3], [32, 18, 2.5], [16, 12, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${K}"/>`).join('')}
      ${stroke('M64 30c-3-10 3-18 10-17', W, 6)}
      <path d="M40 74c-2-30 8-46 24-46s26 16 24 46c-14 8-34 8-48 0z" fill="${W}"/><path d="M70 79c8 0 13-2 18-5 2-26-6-41-16-45 8 14 8 36-2 50z" fill="url(#db)" opacity=".7"/>
      <path d="M44 62c0 9 14 9 14 0v-4H44zM70 62c0 9 14 9 14 0v-4H70z" fill="${W}"/>${stroke('M44 60c0 10 14 10 14 0M70 60c0 10 14 10 14 0', B, 2.500)}
      ${bone(40, 90, .55, -14, Y)}`,
    leave: `<path d="M50 4l10 12 15-6 3 16 16 2-5 15 11 11-13 9 3 16-16 1-6 15-14-8-13 10-8-14-16 2 0-16-14-7 9-13-8-14 15-5 1-16 16 4z" fill="${P}"/><path d="M50 4l10 12 15-6 3 16 16 2-5 15 11 11-13 9 3 16-16 1-6 15-14-8-13 10-8-14-16 2 0-16-14-7 9-13-8-14 15-5 1-16 16 4z" fill="url(#dy)" ${over} transform="translate(2 2)"/>
      <path d="M36 100V76c-8-8-10-22-4-32 8-14 28-14 36 0 6 10 4 24-4 32v24z" fill="${W}"/><path d="M52 100V82c12-4 16-20 10-34 10 8 11 20 2 28v24z" fill="url(#db)" opacity=".7"/>
      <path d="M50 54c7 0 12 6 10 11-2 4-6 3-10 3s-8 1-10-3c-2-5 3-11 10-11z" fill="${K}"/><ellipse cx="38.500" cy="53" rx="3.600" ry="4.800" transform="rotate(-25 38.500 53)" fill="${K}"/><ellipse cx="46" cy="45" rx="3.700" ry="5" fill="${K}"/><ellipse cx="54" cy="45" rx="3.700" ry="5" fill="${K}"/><ellipse cx="61.500" cy="53" rx="3.600" ry="4.800" transform="rotate(25 61.500 53)" fill="${K}"/>`,
    ball: `<ellipse cx="50" cy="87" rx="28" ry="4" fill="${B}"/><circle cx="50" cy="52" r="33" fill="${Y}"/><path d="M50 85c18 0 33-15 33-33 0-11-5-20-13-26 6 24-6 48-32 57 4 1 8 2 12 2z" fill="url(#dp)" ${over}/>
      ${stroke('M25 31c15 10 15 32 0 42M75 31c-15 10-15 32 0 42', W, 4.500)}${stroke('M10 20l7 6M6 34l8 2M90 20l-7 6M94 34l-8 2', P, 3.500)}`,
    duck: `<path d="M0 76h100v24H0z" fill="${B}"/>${stroke('M4 84c8-6 14 6 22 0s14 6 22 0 14 6 22 0 14 6 24 0', W, 3)}
      <path d="M24 52c-10-4-14-12-12-20 8 8 18 10 28 10 0 0 50-6 50 16 0 14-14 20-34 20S22 72 24 52z" fill="${Y}"/><path d="M88 52c6 18-10 26-32 26-16 0-28-4-31-13 20 10 52 8 63-13z" fill="url(#dp)" ${over}/>
      <circle cx="66" cy="32" r="18" fill="${Y}"/><path d="M82 28l15 3c0 7-9 9-16 6z" fill="${K}"/><circle cx="71" cy="27" r="3.200" fill="${K}"/><circle cx="72" cy="26" r="1" fill="${W}"/>${stroke('M36 56c4 9 18 9 24 0', K, 3)}${stroke('M44 12l4 8M32 18l7 6M28 30l8 1', W, 3.500)}`,
    biscuit: `<circle cx="50" cy="50" r="40" fill="${W}"/><circle cx="50" cy="50" r="40" fill="url(#dp)" opacity=".5"/>${bone(50, 50, 1.5, -24, Y)}${bone(52, 53, 1.5, -24, 'url(#dp)').replace('/>', ` ${over}/>`)}
      ${[[36, 56], [48, 51], [60, 45], [44, 58], [56, 53]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.800" fill="${K}"/>`).join('')}${stroke('M84 18l6-8M90 28l8-3M74 12l1-8', P, 3.500)}`,
  };
  const svg = (inner, flood, cls = '') => `<svg class="${cls}" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${flood ? `<rect width="100" height="100" fill="${flood}"/>` : ''}${inner}</svg>`;
  // A sun made only of dots that shrink as they leave the middle.
  const sun = () => {
    let out = '';
    for (let ring = 0; ring < 24; ring++) {
      const n = Math.max(1, ring * 6), r = 3.9 * (1 - ring / 24) ** 0.8;
      for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI + ring * .13; out += `<circle cx="${(100 + ring * 4.1 * Math.cos(a)).toFixed(1)}" cy="${(100 + ring * 4.1 * Math.sin(a)).toFixed(1)}" r="${r.toFixed(2)}"/>`; }
    }
    return `<svg class="sun" viewBox="0 0 200 200" aria-hidden="true"><g fill="${P}">${out}</g></svg>`;
  };
  const washed = `<svg viewBox="0 0 100 100" aria-hidden="true">${tub.replace(/<path d="M62 44[\s\S]*$/, '')}
    ${face(36, 33, .72, { eyes: stroke('M-15-3l9 2M15-3l-9 2', K, 2.600), mouth: stroke('M-6 18c3-4 9-4 12 0', K, 2.200) })}
    <path d="M10 54h80l-1 6H11z" fill="${B}"/>${bubbles([[14, 48, 7], [26, 50, 7], [47, 49, 8], [59, 50, 6], [32, 11, 7], [41, 9, 6], [37, 5, 4]])}</svg>`;
  const dancer = `<svg class="dancer" viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="94" rx="30" ry="4" fill="${K}"/>
    <g class="sway">${stroke('M40 84l-3 9M60 84l3 9', W, 8)}<g class="arm">${stroke('M33 58C22 56 15 48 14 38', W, 7)}</g><g class="arm r">${stroke('M67 58c11-2 18-10 19-20', W, 7)}</g>
    ${stroke('M68 80c9 1 14-3 15-11', W, 6)}<path d="M50 48c16 0 22 14 21 26-1 11-9 15-21 15s-20-4-21-15c-1-12 5-26 21-26z" fill="${W}"/><path d="M58 88c8-2 12-6 13-14 1-9-3-18-11-23 6 14 5 27-2 37z" fill="url(#db)" opacity=".7"/>
    <path d="M36 52c8 5 20 5 28 0l2 6c-9 6-23 6-32 0z" fill="${P}"/><g class="head">${face(50, 31, .84, { eyes: stroke('M-15-1c2-4 7-4 9 0M6-1c2-4 7-4 9 0', K, 2.800), mouth: `<path d="M-8 13h16c0 12-16 12-16 0z" fill="${P}"/>` })}</g></g></svg>`;
  window.ART = { DEFS, dancer, sun, washed, card: (id) => svg(PICTURES[id], FLOOD[CARDS[id].flood]), back: svg(`<rect width="100" height="100" fill="url(#dp)" ${over} opacity=".0"/>${bubbles([[50, 52, 20], [26, 30, 9], [76, 28, 12], [22, 74, 12], [78, 78, 8], [50, 14, 6], [50, 90, 6]])}<path d="M44 55c0-5 4-9 6-9s7 4 6 9c-1 4-11 4-12 0z" fill="${B}"/><circle cx="41.500" cy="48" r="2.400" fill="${B}"/><circle cx="47" cy="43" r="2.600" fill="${B}"/><circle cx="53.500" cy="43" r="2.600" fill="${B}"/><circle cx="58.500" cy="48" r="2.400" fill="${B}"/>`, B) };
})();
