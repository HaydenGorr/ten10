// The island, its places, the tracks between them and the journey goals.
// All original: the island is the dancing dog. Coordinates are in a 1000 x 1300 box.
const COAST = [[500,128],[620,140],[715,185],[775,188],[838,232],[856,300],[815,352],[790,380],[800,450],[765,525],[700,580],[750,600],[820,560],[895,565],[930,625],[890,690],[800,735],[735,775],[745,825],[800,815],[865,780],[912,825],[885,895],[800,925],[745,950],[752,990],[815,1030],[828,1090],[765,1138],[670,1125],[600,1072],[530,1055],[472,1075],[462,1135],[420,1190],[330,1196],[280,1140],[290,1060],[280,980],[262,900],[268,832],[200,845],[115,835],[78,775],[125,712],[210,692],[290,655],[315,605],[262,568],[215,515],[150,515],[88,462],[92,388],[150,342],[212,320],[248,240],[320,175],[400,140]];
const ISLES = [[[575,1146],[645,1160],[664,1200],[600,1232],[510,1226],[490,1180]], [[150,938],[205,960],[212,1010],[160,1036],[105,1015],[98,965]]];

// id: [name, x, y, label dx, label dy]
const PLACES = {
  crown: ['Crownhill', 500, 180, 0, -32], flap: ['Flapstow', 798, 268, -26, -36], flop: ['Flopwick', 140, 428, -6, -36],
  brow: ['Browbeat', 325, 262, -14, -34], wink: ['Winkle', 645, 258, 0, -34], blink: ['Blinkford', 365, 395, 68, -28],
  peep: ['Peepham', 640, 395, -68, -24], snout: ['Snout', 505, 462, -62, 24], jowl: ['Jowlsby', 268, 522, -70, 14],
  lick: ['Lickham', 525, 568, 66, 12], cheek: ['Cheekley', 738, 498, 76, 0], collar: ['Collarbridge', 440, 662, -90, -10],
  five: ['Highfive', 868, 625, 4, 34], paw: ['Pawston', 145, 775, 44, 34], tick: ['Tickleton', 625, 700, 66, 28],
  nudge: ['Nudge', 290, 745, -58, -22], belly: ['Bellyrub', 480, 812, 74, -10], wag: ['Wagmouth', 850, 845, 0, 34],
  rump: ['Rumpleton', 690, 885, 84, 26], itch: ['Itchwell', 335, 905, -70, -16], nap: ['Napping', 525, 965, 80, 8],
  knee: ['Kneesby', 395, 1032, -56, -22], two: ['Twostep', 752, 1078, 0, 34], toe: ['Toebean', 362, 1145, 0, 34],
  bisc: ['Biscuit Isle', 575, 1186, -8, 33], fetch: ['Fetch', 155, 985, 16, 36],
};

// from, to, spaces, colour (two letters = a twin track), bend.
// r cherry, o tangerine, y lemon, g leaf, b sky, n cocoa, k coal, w cream, x any one colour
const TRACKS = [
  ['crown','brow',3,'g',-18],['crown','wink',3,'n',18],['wink','flap',2,'x',0],['crown','snout',5,'w',-26],
  ['brow','flop',4,'x',16],['brow','blink',2,'y',0],['wink','peep',2,'r',0],['flap','peep',3,'k',0],['flap','cheek',4,'o',-24],
  ['blink','flop',4,'b',0],['flop','jowl',2,'n',8],['jowl','blink',3,'k',0],['blink','snout',2,'ro',0],['snout','peep',2,'gb',0],
  ['snout','lick',1,'x',0],['peep','cheek',2,'y',0],['lick','cheek',4,'x',-16],['jowl','lick',5,'o',22],['lick','collar',2,'kw',0],
  ['jowl','collar',4,'g',14],['cheek','five',3,'b',0],['cheek','tick',4,'r',14],['lick','tick',3,'y',0],['collar','tick',3,'n',16],
  ['collar','nudge',3,'r',0],['jowl','nudge',4,'x',26],['nudge','paw',2,'y',0],['collar','belly',2,'bo',0],['nudge','belly',3,'x',0],
  ['tick','belly',3,'g',0],['tick','five',4,'w',0],['tick','rump',3,'k',0],['belly','rump',4,'r',0],['five','wag',4,'x',-34],
  ['rump','wag',3,'n',0],['nudge','itch',3,'w',0],['belly','itch',3,'n',0],['belly','nap',2,'yr',0],['itch','nap',4,'k',0],
  ['nap','rump',3,'o',0],['rump','two',3,'g',0],['nap','two',5,'b',16],['wag','two',5,'y',-40],['itch','knee',2,'g',0],
  ['nap','knee',2,'x',0],['knee','toe',2,'o',0],['toe','bisc',4,'b',-20],['bisc','two',4,'x',22],['nap','bisc',4,'w',0],
  ['paw','fetch',4,'x',24],['fetch','itch',4,'r',0],['fetch','toe',5,'x',34],['flop','paw',6,'x',46],['flap','five',7,'x',-78],
].map(([a, b, n, c, bend], id) => ({ id, a, b, n, c, bend }));

const TRACK_POINTS = [0, 1, 2, 4, 7, 10, 15, 18];
const COLOURS = { r: 'cherry', o: 'tangerine', y: 'lemon', g: 'leaf', b: 'sky', n: 'cocoa', k: 'coal', w: 'cream', x: 'any colour', '*': 'engine' };

// A sample moment part way through a game, for the mockup only.
const SAMPLE = {
  you: 'Hayden', them: 'Rachel', trains: 35,
  claimed: { Hayden: ['brow-blink', 'blink-snout', 'snout-lick', 'lick-collar', 'nudge-belly', 'nudge-paw'], Rachel: ['flap-cheek', 'cheek-five', 'five-wag', 'rump-wag', 'nap-rump'] },
  journeys: [['brow', 'lick'], ['blink', 'paw'], ['crown', 'fetch']],
  hand: { r: 4, g: 2, b: 1, k: 3, w: 1, '*': 1 }, market: ['o', 'b', '*', 'r', 'y'], deck: 58,
  theirs: { cards: 7, journeys: 3 }, selected: 'collar-nudge',
};
