/** GLSL injected into MeshStandardMaterial: fur cards, live eyes and mouth, fuzz rim light, dithered fade. */

export const VERTEX_HEAD = /* glsl */ `
attribute vec4 _aux;
uniform float uPuff;
varying vec3 vRest;
varying vec4 vAux;
`;

export const VERTEX_BEGIN = /* glsl */ `
vRest = position;
vAux = _aux;
{
  bool tuft = abs(_aux.x - 3.0) < 0.5;
  float len = _aux.w * 0.001;
  transformed += normal * len * uPuff * (tuft ? _aux.z / 255.0 * 1.1 + 0.5 : 0.8);
}
`;

export const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vRest;
varying vec4 vAux;
uniform float uOpacity, uPupil, uSlit, uFuzz, uMouthR, uHuman, uTear;
uniform vec3 uEyeC[2], uEyeX[2], uEyeY[2];
uniform vec2 uEyeR[2];
uniform vec3 uIrisA[2], uIrisB[2], uLid[2], uRim, uFuzzColor, uWhisker, uMouthC;
uniform vec4 uLids;    // upper L, upper R, lower, tilt
uniform vec2 uLook;
uniform vec4 uMouth;   // open, smile, width, smirk
uniform float uGrit;
float cShine;
vec3 cGlow;

float cHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 paintEye(int i, out float shine, out vec3 glow) {
  vec3 q = vRest - uEyeC[i];
  vec2 e = vec2(dot(q, uEyeX[i]), dot(q, uEyeY[i])) / uEyeR[i] / 0.93;
  float side = i == 0 ? 1.0 : -1.0;
  float xo = e.x * side;
  float aa = fwidth(e.y) * 1.2 + 0.004;

  float up = i == 0 ? uLids.x : uLids.y;
  float low = uLids.z;
  float top = 1.12 - up * 1.50 + uLids.w * xo * (1.0 - 0.6 * up) + mix(-0.30, 0.34, up) * e.x * e.x;
  float bot = -1.12 + low * 1.05 - 0.42 * low * e.x * e.x + 0.86 * smoothstep(0.55, 1.0, up);
  float mid = (top + bot) * 0.5;
  if (top < bot) { top = mid; bot = mid; }
  float open = min(top - e.y, e.y - bot);

  // Eyeball. The iris nearly fills a cat's eye; humans show more white.
  vec2 c = e - uLook * vec2(0.30, 0.24);
  float R = mix(0.93, 0.70, uHuman);
  float r = length(c);
  vec3 white = mix(vec3(0.99, 0.985, 0.96), vec3(0.78, 0.82, 0.90), smoothstep(0.2, 1.1, length(e)));
  float ir = r / R;
  vec3 iris = mix(uIrisB[i], uIrisA[i], smoothstep(0.55, -0.75, c.y / R + 0.15));
  float fib = 0.5 + 0.5 * sin(atan(c.y, c.x) * 26.0 + sin(r * 9.0) * 1.5);
  iris *= 0.92 + 0.14 * fib * smoothstep(0.25, 0.7, ir);
  iris *= mix(1.0, 0.30, smoothstep(0.74, 1.0, ir));
  float ps = mix(0.42, 0.74, uPupil);
  vec2 pc = c / vec2(ps * mix(uSlit, 1.0, uPupil * uPupil), ps) / R;
  float pw = fwidth(length(pc)) + 0.05;
  iris = mix(iris, vec3(0.025, 0.018, 0.035), 1.0 - smoothstep(1.0 - pw, 1.0 + pw, length(pc)));
  vec3 col = mix(iris, white, smoothstep(1.0 - aa * 2.0, 1.0 + aa * 2.0, ir));
  // The upper lid shades the ball.
  col *= mix(0.45, 1.0, smoothstep(0.0, 0.42, top - e.y));
  float h1 = 1.0 - smoothstep(0.19, 0.24, length((e - vec2(-0.27, 0.36) - uLook * 0.07) * vec2(1.0, 0.85)));
  float h2 = 1.0 - smoothstep(0.085, 0.125, length(e - vec2(0.30, -0.36) - uLook * 0.07));
  float tear = uTear * smoothstep(-0.35, -0.75, e.y + 0.08 * sin(e.x * 9.0));
  float vis = smoothstep(0.0, aa, open);
  glow = vec3(1.0) * (h1 * 0.95 + h2 * 0.5 + tear * 0.35) * vis;
  glow += col * 0.16 * vis;

  vec3 lid = uLid[i] * (0.90 + 0.10 * smoothstep(0.0, 0.7, abs(e.y - mid)));
  float line = smoothstep(-0.13, -0.06, open);
  lid = mix(lid, uRim, line);
  shine = mix(0.85, 0.10, vis);
  return mix(lid, col, vis);
}

void paintMouth(inout vec3 col, inout float rough) {
  vec2 q = (vRest.xy - uMouthC.xy) / uMouthR;
  if (vRest.z < uMouthC.z - uMouthR * 1.3 || abs(q.x) > 2.2 || abs(q.y) > 2.6) return;
  float w = uMouth.z;
  float x = q.x / w;
  float ax = abs(x);
  float open = uMouth.x;
  float smile = uMouth.y + uMouth.w * x * 0.55;
  float cat = -0.34 * abs(sin(min(ax, 1.0) * 3.14159)) * (1.0 - 0.75 * open);
  float lip = mix(cat, 0.0, uHuman) + smile * 0.62 * ax * ax - mix(0.0, smile * 0.25, uHuman);
  float aa = fwidth(q.y) + 0.01;
  float edge = 1.0 - smoothstep(0.93, 1.03, ax);
  float bowl = sqrt(max(1.0 - x * x, 0.0));
  float upper = lip + uHuman * open * 0.34 * bowl;
  float lower = lip - open * mix(1.65, 1.35, uHuman) * bowl;
  float inside = smoothstep(-aa, aa, upper - q.y) * smoothstep(-aa, aa, q.y - lower) * step(ax, 1.0) * smoothstep(0.02, 0.10, open);
  float th = mix(0.085, 0.075, uHuman);
  float line = (1.0 - smoothstep(th - aa, th + aa, min(abs(q.y - upper), abs(q.y - lower)))) * edge;
  vec3 cav = mix(vec3(0.36, 0.05, 0.08), vec3(0.13, 0.02, 0.05), smoothstep(lower, upper, q.y));
  float ty = lower + open * 0.52;
  float tongue = 1.0 - smoothstep(0.92, 1.0, length(vec2(x / 0.62, (q.y - ty) / max(open * 0.62, 0.01))));
  cav = mix(cav, vec3(0.95, 0.42, 0.45) * (0.88 + 0.12 * smoothstep(0.0, 0.08, abs(x))), tongue);
  float fang = step(q.y, upper) * (1.0 - smoothstep(-aa, aa, abs(ax - 0.44) - 0.10 * (1.0 - (upper - q.y) / (0.34 * min(open * 2.0, 1.0) + 0.001))));
  float bar = smoothstep(-aa, aa, q.y - (upper - 0.30 - 0.05 * bowl)) * smoothstep(0.95, 0.88, ax);
  // Clenched teeth fill the whole opening, with seams between them.
  float seams = min(abs(fract(x * 3.0) - 0.5) * 0.33, abs(q.y - (upper + lower) * 0.5) * 0.6);
  float grit = uGrit * smoothstep(0.0, 0.03, seams);
  float teeth = mix(fang, max(bar * (1.0 - uGrit), grit), uHuman);
  cav = mix(cav, vec3(1.0, 0.98, 0.93), teeth);
  col = mix(col, cav, inside);
  col = mix(col, uRim, line * (1.0 - inside * 0.0));
  rough = mix(rough, 0.35, inside);
}
`;

export const FRAGMENT_COLOR = /* glsl */ `
cGlow = vec3(0.0);
cShine = vAux.y / 255.0;
float cFuzz = vAux.z / 255.0;
{
  int part = int(vAux.x + 0.5);
  if (uOpacity < 0.999) {
    // Interleaved gradient noise: an order-independent fade that keeps the opaque pass.
    float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (d >= uOpacity) discard;
  }
  if (part == 1 || part == 2) {
    diffuseColor.rgb = paintEye(part - 1, cShine, cGlow);
    cFuzz = 0.0;
  } else if (part == 3) {
    vec2 t = vAux.yz / 255.0;
    float seed = floor(vRest.x * 90.0) + floor(vRest.y * 90.0) * 7.0;
    float n = 5.0;
    float a = 0.0;
    float px = fwidth(t.x * n);
    for (int k = 0; k < 2; k++) {
      float s = t.x * n + float(k) * 0.5 + (t.y * t.y) * (0.5 - t.x) * 1.6;
      float id = floor(s);
      float l = 0.62 + 0.38 * cHash(vec2(id, float(k)));
      l *= 1.0 - 0.55 * pow(abs((id + 0.5) / n - 0.5) * 2.0, 2.0);
      float hw = 0.52 * (1.0 - pow(clamp(t.y / l, 0.0, 1.0), 1.7));
      a = max(a, 1.0 - smoothstep(hw - px * 0.5, hw + px * 0.5 + 0.02, abs(fract(s) - 0.5)));
    }
    // Once strands are thinner than a pixel, draw the clump's soft outline instead of noise.
    float clump = 1.0 - smoothstep(0.40, 0.90, t.y * (0.75 + 1.8 * pow(abs(t.x - 0.5) * 2.0, 2.0)));
    a = mix(a, clump, smoothstep(0.22, 0.65, px));
    if (a < 0.3) discard;
    // Coverage smooths strand edges under MSAA and is ignored without it.
    diffuseColor.a = smoothstep(0.2, 0.75, a);
    diffuseColor.rgb *= 0.98 + 0.05 * t.y;
    cShine = 0.95;
    cFuzz = 1.0;
  } else if (part == 4) {
    diffuseColor.rgb = uWhisker;
    cFuzz = 0.0;
  } else if (part == 5) {
    vec2 g = abs(fract(vAux.yz / 255.0 * vec2(22.0, 13.0)) - 0.5);
    vec2 fw = fwidth(vAux.yz / 255.0 * vec2(22.0, 13.0));
    float lw = 0.43 - max(fw.x, fw.y) * 0.25;
    if (max(g.x, g.y) < lw) discard;
    diffuseColor.rgb = vec3(0.93, 0.90, 0.80);
    cShine = 0.8;
    cFuzz = 0.0;
  } else {
    paintMouth(diffuseColor.rgb, cShine);
  }
}
`;

export const FRAGMENT_LIGHT = /* glsl */ `
{
  vec3 V = normalize(vViewPosition);
  float nv = saturate(dot(normal, V));
  vec3 irr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.03));
  // Light bleeding through fur lifts the shadow side with the coat's own colour.
  outgoingLight += diffuseColor.rgb * mix(diffuseColor.rgb, vec3(1.0), 0.35) * 0.16 * cFuzz * (0.4 + irr);
  float rim = pow(1.0 - nv, 2.6);
  outgoingLight += irr * mix(diffuseColor.rgb, uFuzzColor, 0.55) * rim * cFuzz * uFuzz;
  outgoingLight += cGlow * (0.35 + 0.65 * min(dot(irr, vec3(0.33)), 1.2));
}
`;

/** Shadow pass: fur cards are dropped, otherwise they speckle the body beneath them. */
export const SHADOW_VERTEX = /* glsl */ `
#include <project_vertex>
if (abs(_aux.x - 3.0) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
`;
