'use strict';
// Board, deeds and cards for the Hayden and Rachel edition.
// Names and card texts come from the imported doc. Board order, prices, rents,
// house costs and mortgage values are the standard UK game's, mapped onto the
// doc's names in the doc's order within each colour group (same mapping as
// public/monopoly/board.js on the 3D board branch).

const GO_SALARY = 200;
const STARTING_CASH = 2000; // house rule: £2,000 each (standard UK is £1,500)
const JAIL_FINE = 50; // "bed" fine
const JAIL = 10; // the "In bed / just visiting" corner
const GO_TO_JAIL = 30;
const BANK_HOUSES = 32;
const BANK_HOTELS = 12;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8; // UK box ships 8 tokens

// rent: [site only, 1 house, 2, 3, 4, hotel]
const P = (name, group, price, rent) => ({ kind: 'property', name, group, price, rent });
const STATION = (name) => ({ kind: 'station', name, price: 200, rent: [25, 50, 100, 200] });
const UTIL = (name) => ({ kind: 'utility', name, price: 150 });

const GROUPS = {
  1: { house: 50 },
  2: { house: 50 },
  3: { house: 100 },
  4: { house: 100 },
  5: { house: 150 },
  6: { house: 150 },
  7: { house: 200 },
  8: { house: 200 },
};

// `oysterFare` is the standard £100 super tax by default; the doc says £150.
function makeSpaces({ oysterFare = 100 } = {}) {
  return [
    { kind: 'go', name: 'GO' },
    P('Ben’s cookies', 1, 60, [2, 10, 30, 90, 160, 250]),
    { kind: 'chest', name: 'Community Chest' },
    P('Lola’s', 1, 60, [4, 20, 60, 180, 320, 450]),
    { kind: 'tax', name: 'BBC Licence fee', amount: 200 },
    STATION('Stratford Station'),
    P('Ole and steen', 2, 100, [6, 30, 90, 270, 400, 550]),
    { kind: 'chance', name: 'Chance' },
    P('Battles', 2, 100, [6, 30, 90, 270, 400, 550]),
    P('Black Sheep Coffee', 2, 120, [8, 40, 100, 300, 450, 600]),
    { kind: 'jail', name: 'In bed' },
    P('Sainsbury’s', 3, 140, [10, 50, 150, 450, 625, 750]),
    UTIL('Deliveroo Plus'),
    P('Home bargains', 3, 140, [10, 50, 150, 450, 625, 750]),
    P('Lidl', 3, 160, [12, 60, 180, 500, 700, 900]),
    STATION('Romford Station'),
    P('Wahacca', 4, 180, [14, 70, 200, 550, 750, 950]),
    { kind: 'chest', name: 'Community Chest' },
    P('Las Iguanas', 4, 180, [14, 70, 200, 550, 750, 950]),
    P('Chipotle', 4, 200, [16, 80, 220, 600, 800, 1000]),
    { kind: 'parking', name: 'Free parking' },
    P('Dancing dog', 5, 220, [18, 90, 250, 700, 875, 1050]),
    { kind: 'chance', name: 'Chance' },
    P('Amanda’s mews house', 5, 220, [18, 90, 250, 700, 875, 1050]),
    P('Karen’s townhouse', 5, 240, [20, 100, 300, 750, 925, 1100]),
    STATION('Ealing Common Station'),
    P('House Pottery', 6, 260, [22, 110, 330, 800, 975, 1150]),
    P('Freaks and Geeks', 6, 260, [22, 110, 330, 800, 975, 1150]),
    UTIL('Netflix'),
    P('St Martin’s (Church in the Dark)', 6, 280, [24, 120, 360, 850, 1025, 1200]),
    { kind: 'gotojail', name: 'Go to bed' },
    P('JK Comedy Club', 7, 300, [26, 130, 390, 900, 1100, 1275]),
    P('Hammersmith Lyric', 7, 300, [26, 130, 390, 900, 1100, 1275]),
    { kind: 'chest', name: 'Community Chest' },
    P('O2 arena', 7, 320, [28, 150, 450, 1000, 1200, 1400]),
    STATION('Hammersmith station'),
    { kind: 'chance', name: 'Chance' },
    P('Rachel’s house', 8, 350, [35, 175, 500, 1100, 1300, 1500]),
    { kind: 'tax', name: 'Oyster card fare', amount: oysterFare },
    P('Hayden’s flat', 8, 400, [50, 200, 600, 1400, 1700, 2000]),
  ].map((s, i) => ({ ...s, index: i }));
}

const SPACES = makeSpaces();
const idx = (name) => {
  const i = SPACES.findIndex((s) => s.name === name);
  if (i < 0) throw new Error('unknown space ' + name);
  return i;
};

// Card effects. `id` is stable so decks can be stored as id lists.
const CHEST = [
  { id: 'c-go', text: 'Advance to Go (Collect £200)', effect: { type: 'advance', to: 0 } },
  { id: 'c-bank-error', text: 'Bank error in your favour. Collect £200', effect: { type: 'collect', amount: 200 } },
  { id: 'c-clinic', text: 'The clinic’s waiting list is 6 weeks long. You go private. Pay £50', effect: { type: 'pay', amount: 50 } },
  { id: 'c-stock', text: 'From sale of stock you get £50', effect: { type: 'collect', amount: 50 } },
  { id: 'c-elvanse', text: 'Elvanse (Get out of bed free)', effect: { type: 'jailFree' } },
  { id: 'c-bed', text: 'Go to bed. Go directly to bed, do not pass Go, do not collect £200', effect: { type: 'jail' } },
  { id: 'c-sue', text: 'You sue your hair transplant surgeon. Receive £100', effect: { type: 'collect', amount: 100 } },
  { id: 'c-oyster', text: 'Oyster card fare refund. Collect £20', effect: { type: 'collect', amount: 20 } },
  { id: 'c-birthday', text: 'It is your birthday. Collect £10 from every player', effect: { type: 'collectEach', amount: 10 } },
  { id: 'c-wheel', text: 'You win big on The Wheel. Collect £100', effect: { type: 'collect', amount: 100 } },
  { id: 'c-labour', text: 'Labour raises taxes. Pay £100', effect: { type: 'pay', amount: 100 } },
  { id: 'c-date', text: 'It’s your turn to pay for the date. Pay £50', effect: { type: 'pay', amount: 50 } },
  { id: 'c-xmas', text: 'Receive a £25 Christmas bonus', effect: { type: 'collect', amount: 25 } },
  { id: 'c-tax', text: 'You are assessed for tax. £40 per house. £115 per hotel', effect: { type: 'repairs', house: 40, hotel: 115 } },
  { id: 'c-bluelight', text: 'You have won a blue light card raffle. Collect £10', effect: { type: 'collect', amount: 10 } },
  { id: 'c-lando', text: 'Lando pays you to keep a secret. Collect £100', effect: { type: 'collect', amount: 100 } },
];

const CHANCE = [
  { id: 'h-go', text: 'Advance to Go (Collect £200)', effect: { type: 'advance', to: 0 } },
  { id: 'h-amanda', text: 'Advance to Amanda’s mews house. If you pass Go, collect £200', effect: { type: 'advance', to: idx('Amanda’s mews house') } },
  { id: 'h-hayden', text: 'Advance to Hayden’s flat', effect: { type: 'advance', to: idx('Hayden’s flat') } },
  { id: 'h-sainsburys', text: 'Advance to Sainsbury’s. If you pass Go, collect £200', effect: { type: 'advance', to: idx('Sainsbury’s') } },
  { id: 'h-station-1', text: 'Advance to the nearest Station. If unowned, you may buy it from the Bank. If owned, pay the owner twice the rental to which they are otherwise entitled.', effect: { type: 'nearest', kind: 'station' } },
  { id: 'h-station-2', text: 'Advance to the nearest Station. If unowned, you may buy it from the Bank. If owned, pay the owner twice the rental to which they are otherwise entitled.', effect: { type: 'nearest', kind: 'station' } },
  { id: 'h-utility', text: 'Advance token to nearest Utility. If unowned, you may buy it from the Bank. If owned, throw dice and pay owner a total ten times amount thrown.', effect: { type: 'nearest', kind: 'utility' } },
  { id: 'h-dividend', text: 'Bank pays you dividend of £50', effect: { type: 'collect', amount: 50 } },
  { id: 'h-elvanse', text: 'Elvanse (Get out of bed free)', effect: { type: 'jailFree' } },
  { id: 'h-back3', text: 'Go Back 3 Spaces', effect: { type: 'back', spaces: 3 } },
  { id: 'h-bed', text: 'Go to bed. Go directly to bed, do not pass Go, do not collect £200', effect: { type: 'jail' } },
  { id: 'h-repairs', text: 'Make general repairs on all your property. For each house pay £25. For each hotel pay £100', effect: { type: 'repairs', house: 25, hotel: 100 } },
  { id: 'h-burger', text: 'Burger king rejects your discount. Pay £15.', effect: { type: 'pay', amount: 15 } },
  { id: 'h-stratford', text: 'Take a trip to Stratford Station. If you pass Go, collect £200', effect: { type: 'advance', to: idx('Stratford Station') } },
  { id: 'h-students', text: 'Hoards of students are on the dole. Pay each player £50', effect: { type: 'payEach', amount: 50 } },
  { id: 'h-loan', text: 'Your building loan matures. Collect £150', effect: { type: 'collect', amount: 150 } },
];

const CARDS = Object.fromEntries([...CHEST, ...CHANCE].map((c) => [c.id, c]));

module.exports = {
  GO_SALARY, STARTING_CASH, JAIL_FINE, JAIL, GO_TO_JAIL, BANK_HOUSES, BANK_HOTELS,
  MIN_PLAYERS, MAX_PLAYERS, GROUPS, SPACES, makeSpaces, CHEST, CHANCE, CARDS,
};
