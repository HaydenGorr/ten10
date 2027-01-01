// Sunlit pool water. One small WebGL canvas is painted, then copied into every pool on the page.
const FRAG = `precision highp float; uniform float t; uniform vec2 r;
vec2 h(vec2 p){ p = mod(p, 8.); return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float net(vec2 p, float s){ // bright lines where two ripples meet
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = h(i + g); o = .5 + .42 * sin(s + 6.2831 * o);
    float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a; }
void main(){
  vec2 p = gl_FragCoord.xy / r.y * 8.;
  p += .22 * vec2(sin(p.y * .7854 * 2. + t * .6), cos(p.x * .7854 * 2. + t * .5));
  float n = net(p, t * .7), m = net(p + vec2(3.3, 1.7) + .15, t * .5 + 2.);
  vec3 c = mix(vec3(.05, .63, .80), vec3(.16, .76, .87), smoothstep(.0, .7, m));
  c = mix(c, vec3(.45, .90, .95), .55 * (1. - smoothstep(.05, .2, n)));
  c = mix(c, vec3(.95, 1., 1.), .8 * (1. - smoothstep(.015, .07, n)));
  gl_FragColor = vec4(c, 1.); }`;

export function startWater() {
  const src = document.createElement('canvas'); src.width = src.height = 768;
  const gl = src.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) return; // the flat blue behind each canvas still looks like a pool
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ut = gl.getUniformLocation(prog, 't');
  gl.uniform2f(gl.getUniformLocation(prog, 'r'), 768, 768);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const SIZE = 560; // css pixels one repeat covers
  let last = -1e9;
  const paint = (now) => {
    if (now - last > 40) {
      last = now;
      gl.uniform1f(ut, still.matches ? 4 : now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const d = Math.min(devicePixelRatio || 1, 2);
      for (const c of document.querySelectorAll('canvas.water')) {
        const w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d), s = SIZE * d * (c.dataset.scale || 1);
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        const ctx = c.getContext('2d');
        for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) ctx.drawImage(src, x, y, s + 1, s + 1);
      }
    }
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
}
