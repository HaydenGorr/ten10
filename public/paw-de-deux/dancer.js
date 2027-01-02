import * as THREE from 'three';

const glaze = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .32, clearcoat: 1, clearcoatRoughness: .12 });
const white = glaze('#fffdf8'), black = glaze('#1b1a20'), blush = glaze('#ff9aa2');
const brass = new THREE.MeshStandardMaterial({ color: '#f3b93f', metalness: .6, roughness: .28 });
const wood = new THREE.MeshStandardMaterial({ color: '#d9a25e', roughness: .6 });
const ball = new THREE.SphereGeometry(1, 32, 24);

function frill(r, waves, drop) { // one layer of tutu: a disc that ripples more towards its hem
  const g = new THREE.RingGeometry(.02, r, 96, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y) / r;
    p.setZ(i, -drop * d * d + Math.sin(Math.atan2(y, x) * waves) * .03 * d * d);
  }
  g.rotateX(-Math.PI / 2); g.computeVertexNormals();
  return g;
}
const skirts = [[frill(.35, 14, .13), 1], [frill(.3, 12, .06), .5]];

// one of a tailcoat's two tails: as wide as the hip at the top, narrowing to a long point beside the vent.
// The lining is cut a little bigger and sits just inside, so it shows as a coloured edge.
const tail = (s, edge) => {
  const g = new THREE.PlaneGeometry(1, 1, 14, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const back = p.getX(i) + .5, down = .5 - p.getY(i), width = 1.35 - .8 * down;
    const a = s * (3.06 + edge * .5 - (1 - back) * (width + edge * 2.2)), r = .19 - edge * .08 + down * .17;
    p.setXYZ(i, Math.sin(a) * r, .53 - down * (.17 + .17 * back + edge * .25), Math.cos(a) * r * .95);
  }
  g.computeVertexNormals();
  return g;
};
const tails = [0, .12].map((edge) => [tail(-1, edge), tail(1, edge)]);

/** A porcelain dog on a wooden stand, in a tutu or a white tailcoat. The lead is taller and wears the crown. */
export function dancer({ color, outfit = 'tutu', lead = false, pose = 1 }) {
  const suit = outfit === 'tails';
  const g = new THREE.Group(), dress = glaze(color), inner = glaze(new THREE.Color(color).lerp(new THREE.Color('#fff'), .6));
  dress.side = inner.side = THREE.DoubleSide;
  const add = (geo, mat, pos, scale, rot) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...pos);
    if (scale) m.scale.set(...[scale].flat().length === 1 ? [scale, scale, scale] : scale);
    if (rot) m.rotation.set(...rot);
    m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const limb = (a, b, r, mat = white) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const m = add(new THREE.CapsuleGeometry(r, d.length(), 8, 16), mat, A.clone().add(B).multiplyScalar(.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  add(new THREE.CylinderGeometry(.33, .36, .07, 48), wood, [0, .035, 0]);
  add(new THREE.CylinderGeometry(.29, .29, .03, 48), dress, [0, .08, 0]);
  limb([0, .13, 0], [.02, .38, 0], .06, suit ? dress : white);                                    // standing leg
  limb([-.06 * pose, .4, .02], [-.27 * pose, .27, .1], .055, suit ? dress : white);               // kicking leg
  add(ball, white, [0, .53, 0], [.17, .2, .155]);
  if (suit) {
    const cloth = glaze('#ffffff'), coat = cloth.clone();
    coat.side = THREE.DoubleSide;
    add(ball, cloth, [0, .55, -.012], [.2, .2, .175]);                      // jacket
    add(ball, dress, [0, .54, .07], [.085, .15, .118]);                     // waistcoat
    add(new THREE.TorusGeometry(.125, .022, 10, 40).rotateX(Math.PI / 2), dress, [0, .695, -.005]); // collar
    for (const s of [-1, 1]) {
      add(ball, cloth, [s * .075, .6, .135], [.032, .105, .03], [-.25, 0, s * -.42]); // lapels
      add(new THREE.ConeGeometry(.036, .075, 16), dress, [s * .038, .69, .2], null, [0, 0, s * Math.PI / 2]); // bow tie
      add(ball, white, [s * .33, .785, .06], .058);                         // gloves, past a purple cuff
      add(ball, dress, [s * .285, .745, .05], .054);
      tails.forEach((pair, i) => add(pair[(s + 1) / 2], i ? dress : coat, [0, 0, 0]));
      add(ball, brass, [s * .06, .54, -.187], .02);                         // back buttons
    }
    add(ball, white, [-.29 * pose, .25, .115], [.07, .06, .085]);           // paws below the trousers
    add(ball, white, [.02, .13, .03], [.075, .05, .1]);
  } else skirts.forEach(([geo, tone], i) => add(geo, tone === 1 ? dress : inner, [0, .47 + i * .05, 0]));
  limb([.13, .6, .02], [.33, .78, .06], .046); limb([-.13, .6, .02], [-.33, .78, .06], .046);
  add(ball, white, [0, .86, .01], [.255, .225, .22]);                       // head
  for (const s of [-1, 1]) {
    add(ball, black, [s * .245, .85, -.01], [.07, .165, .11], [0, 0, s * .28]);
    add(ball, black, [s * .09, .885, .2], [.024, .03, .02]);
    add(ball, blush, [s * .15, .82, .172], [.035, .022, .02]);
  }
  add(ball, white, [0, .81, .19], [.085, .06, .06]);
  add(ball, black, [0, .838, .245], [.032, .023, .02]);
  add(ball, white, [0, .56, -.17], [.04, .04, .09], [.6, 0, 0]);
  const brim = 1.045, tall = lead ? .3 : .22;
  if (suit) { // a white top hat, with a purple band, or the crown in its place
    add(new THREE.CylinderGeometry(.215, .215, .022, 48), white, [0, brim, 0]);
    add(new THREE.CylinderGeometry(.155, .135, tall, 48), white, [0, brim + tall / 2, 0]);
    if (!lead) add(new THREE.CylinderGeometry(.143, .139, .055, 48), dress, [0, brim + .04, 0]);
  }
  if (lead) { // crown: a zigzag band, let out a little to go round a hat
    const wide = suit ? 1.22 : 1;
    const c = new THREE.CylinderGeometry(.15, .125, .13, 60, 1, true), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, .02 + Math.abs(((i % 61) / 6) % 2 - 1) * .11);
    c.computeVertexNormals();
    const gold = brass.clone(); gold.side = THREE.DoubleSide; add(c, gold, [0, 1.11, 0], [wide, 1, wide]);
    for (let i = 0; i < 5; i++) add(ball, dress, [Math.sin(i * Math.PI * .4) * .152 * wide, 1.235, Math.cos(i * Math.PI * .4) * .152 * wide], .026);
    g.scale.setScalar(1.2);
  } else if (!suit) for (const s of [-1, 1]) add(new THREE.ConeGeometry(.06, .13, 20), dress, [s * .06, 1.07, .03], null, [0, 0, s * Math.PI / 2]); // bow
  return g;
}
