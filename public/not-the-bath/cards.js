'use strict';
// The deck: 56 cards, with the same counts and effects as the original edition of Exploding
// Kittens (2022 rulebook), in our own names and words. `as` is the card each one stands in for.
// With two players only one Bath is used, each player is dealt one Under the Bed plus seven
// other cards, two more Under the Beds go in the deck, and the last two stay in the box.
// Any pair with the same name steals a random card. Any three with the same name let you ask
// for a card by name. Cards played that way lose their own effect.
(() => {
  const toy = (name, flood) => ({ name, flood, count: 4, toy: true, text: 'Does nothing alone. Play a pair to steal a random card.', as: 'cat card' });
  const CARDS = {
    bath: { name: 'The Bath', count: 4, flood: 'pink', as: 'Exploding Kitten', text: 'Show it at once. No Under the Bed? You’re washed, and out.' },
    bed: { name: 'Under the Bed', count: 6, flood: 'yellow', as: 'Defuse', text: 'Dodge a Bath you drew. Secretly put it back anywhere in the deck.' },
    tug: { name: 'Tug of War', count: 4, flood: 'yellow', as: 'Attack (2x)', text: 'End your turn without drawing. The other dog takes two turns.' },
    stay: { name: 'Good Stay', count: 4, flood: 'pink', as: 'Skip', text: 'End this turn without drawing. If you owe two, you still owe one.' },
    eyes: { name: 'Puppy Eyes', count: 4, flood: 'rose', as: 'Favor', text: 'The other dog must give you a card. They pick which one.' },
    zoomies: { name: 'Zoomies', count: 4, flood: 'pink', as: 'Shuffle', text: 'Shuffle the draw deck.' },
    sniff: { name: 'Big Sniff', count: 5, flood: 'sky', as: 'See the Future (3x)', text: 'Secretly look at the next three cards. Leave them in order.' },
    leave: { name: 'Leave It!', count: 5, flood: 'yellow', as: 'Nope', text: 'Cancel any card but a Bath or Under the Bed, at any time.' },
    sock: toy('Smelly Sock', 'sky'),
    biscuit: toy('Biscuit', 'rose'),
    bone: toy('Buried Bone', 'rose'),
    ball: toy('Tennis Ball', 'sky'),
    duck: toy('Squeaky Duck', 'pink'),
  };
  if (typeof module === 'object') module.exports = CARDS; // the server deals from the same list
  else window.CARDS = CARDS;
})();
