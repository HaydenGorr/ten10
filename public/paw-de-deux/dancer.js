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

/** A porcelain dog on a wooden stand. The lead is taller and wears the crown. */
export function dancer({ color, lead = false, pose = 1 }) {
  const g = new THREE.Group(), dress = glaze(color), inner = glaze(new THREE.Color(color).lerp(new THREE.Color('#fff'), .6));
  dress.side = inner.side = THREE.DoubleSide;
  const add = (geo, mat, pos, scale, rot) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(...pos);
    if (scale) m.scale.set(...[scale].flat().length === 1 ? [scale, scale, scale] : scale);
    if (rot) m.rotation.set(...rot);
    m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const limb = (a, b, r) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const m = add(new THREE.CapsuleGeometry(r, d.length(), 8, 16), white, A.clone().add(B).multiplyScalar(.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  add(new THREE.CylinderGeometry(.33, .36, .07, 48), wood, [0, .035, 0]);
  add(new THREE.CylinderGeometry(.29, .29, .03, 48), dress, [0, .08, 0]);
  limb([0, .13, 0], [.02, .38, 0], .06);                                    // standing leg
  limb([-.06 * pose, .4, .02], [-.27 * pose, .27, .1], .055);               // kicking leg
  add(ball, white, [0, .53, 0], [.17, .2, .155]);
  skirts.forEach(([geo, tone], i) => add(geo, tone === 1 ? dress : inner, [0, .47 + i * .05, 0]));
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
  if (lead) {
    const pts = []; // crown: a zigzag band
    for (let i = 0; i <= 60; i++) pts.push(i);
    const c = new THREE.CylinderGeometry(.15, .125, .13, 60, 1, true), p = c.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, .02 + Math.abs(((i % 61) / 6) % 2 - 1) * .11);
    c.computeVertexNormals();
    const gold = brass.clone(); gold.side = THREE.DoubleSide; add(c, gold, [0, 1.11, 0]);
    for (let i = 0; i < 5; i++) add(ball, dress, [Math.sin(i * Math.PI * .4) * .152, 1.235, Math.cos(i * Math.PI * .4) * .152], .026);
    g.scale.setScalar(1.2);
  } else for (const s of [-1, 1]) add(new THREE.ConeGeometry(.06, .13, 20), dress, [s * .06, 1.07, .03], null, [0, 0, s * Math.PI / 2]); // bow
  return g;
}
