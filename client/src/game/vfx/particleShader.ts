import { COLS, ROWS } from './atlas.ts';

export const VERTEX = /* glsl */ `
attribute vec4 aCentre, aOffset, aVelocity, aMotion, aSize, aLook, aColor0, aColor1, aFade;
uniform float uTime;
varying vec2 vUv;
varying vec4 vColor;
varying float vGlow;

float overshoot(float t) { t = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + 2.7 * t * t * t + 1.7 * t * t; }

void main() {
  float age = uTime - aCentre.w, life = aOffset.w, t = age / life;
  if (life <= 0.0 || t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }

  float drag = aVelocity.w, decay = exp(-drag * age), travel = (1.0 - decay) / drag;
  vec3 p = aOffset.xyz + aVelocity.xyz * travel;
  p.y -= aMotion.x * (drag < 0.05 ? 0.5 * age * age : (age - travel) / drag);
  vec3 vel = aVelocity.xyz * decay;
  vel.y -= aMotion.x * (drag < 0.05 ? age : travel);

  float a = aMotion.y * age, c = cos(a), s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;
  vel.xz = mat2(c, -s, s, c) * vel.xz;
  float w = sin(age * aFade.w * 6.2832 + aLook.x * 7.0) * aFade.z * min(1.0, t * 5.0);
  p.x += w; p.z += w * 0.5;

  float ease = 1.0 - (1.0 - t) * (1.0 - t);
  float size = mix(aSize.x, aSize.y, ease);
  if (aSize.z > 0.0) size *= overshoot(t / aSize.z);
  if (aSize.w > 0.0) size *= 1.0 - smoothstep(1.0 - aSize.w, 1.0, t);

  vec3 world = aCentre.xyz + p;
  float facing = aLook.w, rest = aMotion.z + (facing > 0.5 && facing < 1.5 ? 0.02 : min(size, 0.12) * 0.35);
  float landed = aMotion.x > 0.0 && world.y <= rest ? 1.0 : 0.0;
  world.y = max(world.y, rest);

  float turn = aLook.x + aLook.y * travel * (1.0 - landed * 0.6);
  vec2 q = position.xy * vec2(1.0, aMotion.w) * size;
  vec4 view;
  if (facing > 0.5 && facing < 1.5) {
    q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
    view = viewMatrix * vec4(world + vec3(q.x, 0.0, -q.y), 1.0);
  } else {
    view = viewMatrix * vec4(world, 1.0);
    if (facing > 1.5) {
      vec2 dir = (viewMatrix * vec4(vel, 0.0)).xy;
      float len = length(dir);
      dir = len > 0.001 ? dir / len : vec2(1.0, 0.0);
      q = position.x * size * dir + position.y * size * aMotion.w * vec2(-dir.y, dir.x);
    } else q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
    view.xy += q;
  }

  gl_Position = projectionMatrix * view;
  // Pull depth (not position) toward the camera so sprites do not slice into the floor or the cat.
  vec4 near = projectionMatrix * (view + vec4(0.0, 0.0, min(size * 0.5 + 0.02, -view.z * 0.4), 0.0));
  gl_Position.z = near.z / near.w * gl_Position.w;

  vec2 cell = vec2(mod(aLook.z, ${COLS}.0), floor(aLook.z / ${COLS}.0));
  vUv = (vec2(cell.x, ${ROWS - 1}.0 - cell.y) + position.xy + 0.5) / vec2(${COLS}.0, ${ROWS}.0);
  float alpha = aFade.x * smoothstep(0.12, 0.6, -view.z);
  if (aColor0.w > 0.0) alpha *= min(1.0, t / aColor0.w);
  if (aColor1.w > 0.0) alpha *= 1.0 - smoothstep(1.0 - aColor1.w, 1.0, t);
  vColor = vec4(mix(aColor0.rgb, aColor1.rgb, t), alpha);
  vGlow = aFade.y;
}`;

export const FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec4 vColor;
varying float vGlow;
void main() {
  vec4 tex = texture2D(uAtlas, vUv);
  float a = tex.a * vColor.a;
  if (a < 0.004) discard;
  float s = tex.r / tex.a;
  vec3 c = s < 0.5 ? vColor.rgb * (4.0 * s * s) : mix(vColor.rgb, vec3(1.0), (s - 0.5) * 2.0);
  // Counter the film curve, which would grey out and bleach flat cartoon colours.
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.3), 0.0) * 1.55;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vGlow));
}`;
