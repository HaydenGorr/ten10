import * as THREE from 'three';

const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const matt = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
const shiny = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: 1, clearcoatRoughness: .15 });
const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const RED = '#d9342b', CREAM = '#fff6e4';
export const EDGE = 3; // the blanket reaches this far from the middle; the 25 squares reach 2.5

const check = (g, x, y, size, n, alpha) => { // gingham: stripes both ways, darker where they cross
  g.fillStyle = RED; g.globalAlpha = alpha; const s = size / n;
  for (let i = 0; i < n; i += 2) { g.fillRect(x + i * s, y, s, size); g.fillRect(x, y + i * s, size, s); }
  g.globalAlpha = 1;
};
export function blanket(scene) {
  const U = 320, pic = paint(U * 6, U * 6, (g) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, U * 6, U * 6);
    check(g, 0, 0, U * 6, 48, .62);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = U * (c + .5), y = U * (r + .5);
      g.fillStyle = CREAM; g.fillRect(x, y, U, U);
      if ((r + c) % 2) check(g, x, y, U, 8, .27);
    }
    g.strokeStyle = RED; g.lineWidth = 9;
    for (let i = 0; i <= 5; i++) { const p = U * (i + .5); g.beginPath(); g.moveTo(p, U / 2); g.lineTo(p, U * 5.5); g.moveTo(U / 2, p); g.lineTo(U * 5.5, p); g.stroke(); }
    g.fillStyle = '#5a2a10'; g.globalAlpha = .05; for (let i = 0; i < U * 6; i += 6) { g.fillRect(i, 0, 2, U * 6); g.fillRect(0, i, U * 6, 2); } g.globalAlpha = 1;
  });
  // flat under the squares, gently rumpled round the hem
  const hem = (x, z) => { const o = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 2.5) * 2; return o * o * (.07 + .06 * Math.sin(x * 3.1 + z * 1.7) + .04 * Math.sin(z * 4.3 - x * 2.2)); };
  const geo = new THREE.PlaneGeometry(6, 6, 120, 120); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hem(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  mesh(geo, new THREE.MeshStandardMaterial({ map: pic, roughness: .95, side: THREE.DoubleSide }), 0, 0, 0, scene);
  const tassel = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.022, .2, 4, 8).rotateX(Math.PI / 2), matt(CREAM), 124), m = new THREE.Object3D();
  for (let i = 0; i < 124; i++) { const s = i < 62 ? 1 : -1, x = -2.96 + (i % 62) * .097; m.position.set(x, hem(x, s * 3) - .01, s * 3.1); m.rotation.y = (rnd() - .5) * .5; m.updateMatrix(); tassel.setMatrixAt(i, m.matrix); }
  tassel.castShadow = tassel.receiveShadow = true; scene.add(tassel);
  for (const z of [-2, 2]) { // a plate marks each lead's home spot
    mesh(new THREE.CylinderGeometry(.485, .4, .05, 64), shiny('#fffdf6'), 0, .025, z, scene);
    const ring = mesh(new THREE.TorusGeometry(.46, .022, 10, 64), shiny('#2d6fd6'), 0, .052, z, scene); ring.rotation.x = Math.PI / 2;
  }
}
