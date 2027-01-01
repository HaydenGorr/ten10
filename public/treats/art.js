'use strict';
// Treat Street's drawings: thick ink outlines and flat colour, after the dancing dog on the
// front door. Each is the inside of a 100 x 100 svg.
(() => {
  const INK = '#1d1a33';
  const line = `stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;
  const thin = `stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"`;

  const DRAW = {
    // a studded collar with a heart tag
    collar: `<ellipse cx="50" cy="38" rx="36" ry="20" fill="#7d1f4f" ${line}/>
      <path d="M14 38v10c0 13 16 22 36 22s36-9 36-22V38c0 11-16 20-36 20S14 49 14 38z" fill="#ff86b5" ${line}/>
      <g fill="#fff3b8" ${line} stroke-width="3"><circle cx="25" cy="57" r="4.5"/><circle cx="75" cy="57" r="4.5"/></g>
      <circle cx="50" cy="68" r="5" fill="none" ${line}/>
      <path d="M50 95c-9-6-15-11-15-17 0-8 11-10 15-3 4-7 15-5 15 3 0 6-6 11-15 17z" fill="#ffd84d" ${line}/>
      <path d="M43 78c0-2 2-3 3-3" ${thin}/>`,
    steak: `<path d="M20 30c12-16 42-18 58-4 14 12 12 32-2 38-12 5-16 4-22 14-6 11-24 12-32 0C12 62 9 44 20 30z" fill="#fff1e2" ${line}/>
      <path d="M28 36c10-11 32-12 44-2 10 8 8 20-2 24-12 4-18 6-24 15-4 6-12 6-16-1-7-11-9-26-2-36z" fill="#c9302c" ${line} stroke-width="3"/>
      <path d="M47 27v20m0 0c-8 0-16 2-20 6m20-6c7-1 14 0 20 4" stroke="#fff1e2" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M36 66c2-4 5-7 8-9M62 41c3 0 5 1 7 3" stroke="#ffb3a1" stroke-width="3.5" stroke-linecap="round" fill="none"/>`,
    duck: `<path d="M14 58c0-6 4-9 8-6 6 5 12 6 20 3-7-5-10-11-10-18 0-13 10-22 22-22s21 9 21 21c0 8-3 12-3 15 9 4 14 11 14 19 0 13-13 19-34 19S14 79 14 58z" fill="#fff07a" ${line}/>
      <path d="M73 30c8-3 15-2 18 2-2 6-8 9-16 8z" fill="#ff8a3d" ${line}/>
      <circle cx="60" cy="31" r="4" fill="${INK}"/>
      <path d="M38 65c4 9 20 12 30 2" ${thin} stroke-width="4"/>
      <path d="M18 20l5 5M12 32h7M28 12l2 7" ${thin}/>`,
    ball: `<circle cx="50" cy="52" r="35" fill="#e6ff6b" ${line}/>
      <path d="M25 28c14 12 15 34 1 49M75 28c-14 12-15 34-1 49" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M44 27l2 3M53 24l1 3M47 78l2 3M57 74l2 3M43 52l3 1M55 48l2 2" ${thin} stroke-width="2.5"/>
      <circle cx="50" cy="52" r="35" fill="none" ${line}/>
      <path d="M8 86c4-3 8-4 12-3M4 74c3-2 5-2 8-2" ${thin}/>`,
    slipper: `<path d="M8 70c-2-12 6-20 20-22 8-20 26-28 42-20 18 9 24 28 22 42-1 8-8 10-18 10H24C14 80 9 78 8 70z" fill="#ffe3c2" ${line}/>
      <path d="M44 31c9-8 19-8 27-3 18 9 23 27 21 41-16-4-32-4-46 1-4-14-5-27-2-39z" fill="#e0463c" ${line}/>
      <path d="M58 26c-3 14-3 28 0 41M75 31c0 12 1 24 4 35M44 45c14-5 28-5 43-1M45 59c16-5 32-5 47-1" stroke="#ffd84d" stroke-width="3" fill="none"/>
      <path d="M8 70c-1 8 5 11 16 11h50c11 0 18-3 18-11" fill="none" ${line}/>
      <circle cx="47" cy="32" r="8" fill="#fff" ${line}/>
      <path d="M18 61c4-3 9-4 14-4" ${thin}/>`,
    stick: `<path d="M12 80c-4-6-1-10 4-12l22-16-9-13c-2-5 4-8 7-4l10 12 32-25c6-4 13 3 8 9L62 56l9 2c6 2 4 9-1 9l-17-3-28 20c-5 3-10 2-13-4z" fill="#c98a4b" ${line}/>
      <path d="M26 73l10-7M55 52l11-9M45 60l3-2" ${thin}/>
      <path d="M33 36c-10 0-15-6-15-16 10 0 16 6 15 16z" fill="#8fd14f" ${line}/>
      <path d="M33 36c-4-5-7-8-10-11" ${thin}/>`,
    // the dancing dog himself
    dog: `<g class="dog-body">
      <path d="M71 72c8 1 13-2 15-9" fill="none" ${line} stroke-width="5"/>
      <path d="M38 84l-3 10h10l2-8M60 84l3 10H53l-2-8" fill="#fff" ${line}/>
      <path d="M33 54c-5 12-6 24 1 31 7 6 26 6 33 0 7-7 6-19 1-31z" fill="#fff" ${line}/>
      <path class="arm l" d="M35 62c-9-1-15-7-17-15" fill="none" ${line} stroke-width="5"/>
      <path class="arm r" d="M66 62c9-1 15-7 17-15" fill="none" ${line} stroke-width="5"/>
      <path d="M50 12c-18 0-26 11-26 24s9 22 26 22 26-9 26-22-8-24-26-24z" fill="#fff" ${line}/>
      <path d="M35 15c-13 1-20 11-20 23 0 7 6 9 10 5 5-6 5-19 10-28zM65 15c13 1 20 11 20 23 0 7-6 9-10 5-5-6-5-19-10-28z" fill="${INK}" ${line}/>
      <circle cx="41" cy="35" r="3.2" fill="${INK}"/><circle cx="59" cy="35" r="3.2" fill="${INK}"/>
      <ellipse cx="50" cy="41" rx="4" ry="3" fill="${INK}"/><path d="M50 44c0 4-5 5-7 3M50 44c0 4 5 5 7 3" ${thin} stroke-width="2.5"/>
      <g fill="#ffb3cf"><circle cx="34" cy="43" r="3.5"/><circle cx="66" cy="43" r="3.5"/></g></g>`,
    rosette: `<path d="M36 58l-10 34 14-6 8 10 4-34zM64 58l10 34-14-6-8 10-4-34z" fill="#ec4899" ${line}/>
      <path d="M50 6l9 7 11-2 4 11 10 5-2 11 6 9-8 8 1 11-11 2-6 9-11-3-9 5-9-7-11 1-3-11-9-6 4-10-5-10 9-6 1-11 11-1 6-9z" transform="translate(4 2) scale(.9)" fill="#ffd84d" ${line}/>
      <circle cx="48" cy="38" r="17" fill="#fff" ${line}/>
      <g fill="${INK}"><ellipse cx="48" cy="43" rx="7" ry="5.5"/><circle cx="39" cy="36" r="3"/><circle cx="45" cy="31" r="3"/><circle cx="51.500" cy="31" r="3"/><circle cx="57.500" cy="36" r="3"/></g>`,
  };

  const svg = (name, cls = '') => `<svg class="art ${cls}" viewBox="0 0 100 100" aria-hidden="true">${DRAW[name]}</svg>`;
  window.TreatArt = { svg };
})();
