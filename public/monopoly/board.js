// Board layout for the Hayden and Rachel edition.
// Names come from the imported doc; slot order, rents and house prices are the
// standard UK game's, mapped onto those names in the doc's order within each group.

export const GROUPS = {
  1: { colour: '#8a5a3c', house: 50 },
  2: { colour: '#9fd3ee', house: 50 },
  3: { colour: '#d6408f', house: 100 },
  4: { colour: '#f28c28', house: 100 },
  5: { colour: '#e0322f', house: 150 },
  6: { colour: '#f4d23c', house: 150 },
  7: { colour: '#21a35a', house: 200 },
  8: { colour: '#1f4fa3', house: 200 },
};

// rent: [site only, 1 house, 2, 3, 4, hotel]
const P = (name, group, price, rent) => ({ kind: 'property', name, group, price, rent });
const STATION = (name) => ({ kind: 'station', name, price: 200, rent: [25, 50, 100, 200] });
const UTIL = (name, icon) => ({ kind: 'utility', name, price: 150, icon });

export const SPACES = [
  { kind: 'corner', name: 'GO', sub: 'Collect £200 as you pass' },
  P('Ben’s cookies', 1, 60, [2, 10, 30, 90, 160, 250]),
  { kind: 'chest', name: 'Community Chest' },
  P('Lola’s', 1, 60, [4, 20, 60, 180, 320, 450]),
  { kind: 'tax', name: 'BBC Licence fee', amount: 200 },
  STATION('Stratford Station'),
  P('Ole and steen', 2, 100, [6, 30, 90, 270, 400, 550]),
  { kind: 'chance', name: 'Chance' },
  P('Battles', 2, 100, [6, 30, 90, 270, 400, 550]),
  P('Black Sheep Coffee', 2, 120, [8, 40, 100, 300, 450, 600]),
  { kind: 'corner', name: 'In bed', sub: 'Just visiting' },
  P('Sainsbury’s', 3, 140, [10, 50, 150, 450, 625, 750]),
  UTIL('Deliveroo Plus', 'bike'),
  P('Home bargains', 3, 140, [10, 50, 150, 450, 625, 750]),
  P('Lidl', 3, 160, [12, 60, 180, 500, 700, 900]),
  STATION('Romford Station'),
  P('Wahacca', 4, 180, [14, 70, 200, 550, 750, 950]),
  { kind: 'chest', name: 'Community Chest' },
  P('Las Iguanas', 4, 180, [14, 70, 200, 550, 750, 950]),
  P('Chipotle', 4, 200, [16, 80, 220, 600, 800, 1000]),
  { kind: 'corner', name: 'Free parking', sub: '' },
  P('Dancing dog', 5, 220, [18, 90, 250, 700, 875, 1050]),
  { kind: 'chance', name: 'Chance' },
  P('Amanda’s mews house', 5, 220, [18, 90, 250, 700, 875, 1050]),
  P('Karen’s townhouse', 5, 240, [20, 100, 300, 750, 925, 1100]),
  STATION('Ealing Common Station'),
  P('House Pottery', 6, 260, [22, 110, 330, 800, 975, 1150]),
  P('Freaks and Geeks', 6, 260, [22, 110, 330, 800, 975, 1150]),
  UTIL('Netflix', 'tv'),
  P('St Martin’s (Church in the Dark)', 6, 280, [24, 120, 360, 850, 1025, 1200]),
  { kind: 'corner', name: 'Go to bed', sub: '' },
  P('JK Comedy Club', 7, 300, [26, 130, 390, 900, 1100, 1275]),
  P('Hammersmith Lyric', 7, 300, [26, 130, 390, 900, 1100, 1275]),
  { kind: 'chest', name: 'Community Chest' },
  P('O2 arena', 7, 320, [28, 150, 450, 1000, 1200, 1400]),
  STATION('Hammersmith station'),
  { kind: 'chance', name: 'Chance' },
  P('Rachel’s house', 8, 350, [35, 175, 500, 1100, 1300, 1500]),
  { kind: 'tax', name: 'Oyster card fare', amount: 150 },
  P('Hayden’s flat', 8, 400, [50, 200, 600, 1400, 1700, 2000]),
];
