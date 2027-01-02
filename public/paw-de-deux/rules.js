// The dances and what makes a step legal, shared by the page and the server.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PawDeDeuxRules = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  // Our own sixteen dances. Each spot is [sideways, forwards] from the dancer, as its owner sees it.
  // Lopsided dances come in mirrored pairs, so neither side of the blanket is favoured.
  // Only two dances leap two squares forward: with more, practice games were over in a few turns.
  const DANCES = {
    foxtrot: { name: 'Foxtrot', spots: [[0, 2], [-1, 0], [1, 0]] },
    conga: { name: 'Conga', spots: [[0, 1], [0, -1], [0, -2]] },
    moonwalk: { name: 'Moonwalk', spots: [[-1, 1], [1, 1], [0, -2]] },
    cancan: { name: 'Can-can', spots: [[0, 2], [-1, -1], [1, -1]] },
    limbo: { name: 'Limbo', spots: [[0, 1], [-2, -1], [2, -1]] },
    charleston: { name: 'Charleston', spots: [[-2, 1], [2, 1], [0, -1]] },
    tango: { name: 'Tango', spots: [[0, 1], [-1, 0], [-1, -1]] },
    rumba: { name: 'Rumba', spots: [[0, 1], [1, 0], [1, -1]] },
    waltz: { name: 'Waltz', spots: [[-1, 1], [1, 0], [0, -1]] },
    twostep: { name: 'Two-step', spots: [[1, 1], [-1, 0], [0, -1]] },
    polka: { name: 'Polka', spots: [[-1, 1], [-2, 0], [0, -1]] },
    jig: { name: 'Jig', spots: [[1, 1], [2, 0], [0, -1]] },
    twist: { name: 'Twist', spots: [[-2, 1], [1, 0], [0, -1]] },
    shimmy: { name: 'Shimmy', spots: [[2, 1], [-1, 0], [0, -1]] },
    chacha: { name: 'Cha-cha', spots: [[-1, 0], [-2, 0], [1, 1]] },
    mambo: { name: 'Mambo', spots: [[1, 0], [2, 0], [-1, 1]] },
  };
  const SIZE = 5;
  // Squares are [column, row] as player 0 sees them: row 0 is player 0's edge, row 4 is player 1's.
  const PLATES = [[2, 0], [2, 4]];
  const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

  /** Where one dancer may step with a dance. Dancer 0 of each troupe is the lead; a caught one is null. */
  function steps(state, side, piece, dance) {
    const from = state.troupes[side][piece];
    if (!from) return [];
    const f = side ? -1 : 1; // player 1 dances the other way
    return DANCES[dance].spots
      .map(([x, y]) => [from[0] + x * f, from[1] + y * f])
      .filter((to) => to.every((n) => n >= 0 && n < SIZE) && !state.troupes[side].some((p) => same(p, to)));
  }
  const stuck = (state, side) => state.hands[side].every((d) => state.troupes[side].every((_, i) => !steps(state, side, i, d).length));

  return { DANCES, SIZE, PLATES, same, steps, stuck };
});
