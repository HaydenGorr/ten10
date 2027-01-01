'use strict';
// Every card in the deck: 48 in all. `flood` is the ink behind the picture.
window.CARDS = {
  bath: { name: 'The Bath', count: 4, flood: 'pink', text: 'Take this and you get washed. Round over.' },
  bed: { name: 'Under the Bed', count: 4, flood: 'yellow', text: 'Dodge a Bath you just took. Peg it back in the middle, face up.' },
  sniff: { name: 'Big Sniff', count: 5, flood: 'sky', text: 'Look at any two cards on the line. Your paw print stays on them.' },
  eyes: { name: 'Puppy Eyes', count: 4, flood: 'rose', text: 'Choose an end. The other dog has to take that card for you.' },
  stay: { name: 'Good Stay', count: 4, flood: 'yellow', text: 'Sit very still. End your turn without taking a card.' },
  zoomies: { name: 'Zoomies', count: 4, flood: 'pink', text: 'Knock the line down. Shuffle it and peg it back up face down.' },
  sock: { name: 'Sock Thief', count: 5, flood: 'sky', text: 'Steal a card from the other dog’s hand without looking.' },
  tug: { name: 'Tug of War', count: 4, flood: 'yellow', text: 'Swap any two cards on the line.' },
  bury: { name: 'Bury It', count: 4, flood: 'rose', text: 'Peg a card from your hand on either end, face down.' },
  biscuit: { name: 'Biscuit', count: 10, flood: 'sky', text: 'Stay dry to bank it. First dog to bank ten wins.' },
};
