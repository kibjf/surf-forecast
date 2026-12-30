import * as THREE from './three.module.min.js';
import { mulberry32, GUST_GLSL } from './waves.js?v=windcolor1';
import { KNOTS_PER_MPS } from './config.js?v=scatter6';

// Screen sRGB, centred on 5 kt bands. Use the same anchors for text and ribbons.
const palette = ['effcff','61bcff','51ed99','ffe960','ff9c48','ff575b','ed64dc']
  .map(hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)));
export function windColor(knots){
  const t=THREE.MathUtils.clamp((knots-2.5)/5,0,6);
  const i=Math.min(5,Math.floor(t));
  return 'rgb('+palette[i].map((v,k)=>Math.round(v+(palette[i+1][k]-v)*(t-i))).join(',')+')';
}
const colors=new Float32Array(palette.flat().map(v=>v/255));

// One instanced draw. The camera only selects which copy of a repeating
// world-space tile to show. Turning or overtaking the wind never steers it.
function makeRibbons(count) {
  const strip = new THREE.PlaneGeometry(1, 2, 28, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(strip.index);
  geometry.setAttribute('position', strip.attributes.position);
  const random = mulberry32(97831);
  const seeds = Float32Array.from({ length: count * 4 }, () => random());
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      offset: { value: new THREE.Vector2() },
      direction: { value: new THREE.Vector2() },
      span: { value: 80 },
      palette: { value: colors },
      wind: { value: new THREE.Vector3() },
      time: { value: 0 },
      viewport: { value: new THREE.Vector2() },
    },
    vertexShader: `
      ${GUST_GLSL}
      uniform vec3 palette[7], wind;
      attribute vec4 seed;
      uniform vec2 offset, direction, viewport;
      uniform float time, span;
      varying vec3 flow, tint;
      void main() {
        vec2 delta = mod(seed.xy * span + offset - cameraPosition.xz + span * 0.5, span) - span * 0.5;
        float fade = 1.0 - smoothstep(0.34, 0.49, length(delta) / span);
        float phase = seed.w * 6.283185 + time * 1.6;
        // Evaluate once per ribbon centre in the same moving frame as ocean chop.
        vec2 earth = cameraPosition.xz + delta - vec2(wind.z,0.);
        vec2 across = vec2(-direction.y, direction.x);
        float gust = evalGust(dot(earth,direction)-wind.x*time,dot(earth,across));
        float speed = max(0.,wind.x+wind.y*gust);
        float band = clamp((speed*${KNOTS_PER_MPS}-2.5)/5.,0.,6.);
        int i = min(5,int(band));
        tint = mix(palette[i],palette[i+1],band-float(i));
        float local = clamp(speed/18.,0.,1.);
        fade *= .86 + .24*local;
        float len = mix(1.9, 5.8, local) * sqrt(span / 80.0) * (0.7 + seed.w * 0.6);
        float along = position.x * len;
        vec2 xz = cameraPosition.xz + delta + direction * along
                + across * (0.09 * sin(phase + along * 0.85));
        float y = 0.65 + seed.z * 7.2 + 0.12 * sin(phase + along * 0.7);
        vec4 eye = viewMatrix * vec4(xz.x, y, xz.y, 1.0);
        vec4 clip = projectionMatrix * eye;
        // Extrude perpendicular to the projected wind for a thin, stable stroke.
        vec2 dxz = direction + across * (.0765 * cos(phase + along * .85));
        float dy = .084 * cos(phase + along * .7);
        vec4 axis = projectionMatrix * viewMatrix * vec4(dxz.x, dy, dxz.y, 0.0);
        vec2 tangent = (axis.xy * clip.w - clip.xy * axis.w) * viewport;
        vec2 normal = vec2(-tangent.y, tangent.x) / max(length(tangent), 0.001);
        clip.xy += normal * position.y * 5.0 * clip.w / viewport;
        gl_Position = clip;
        fade *= smoothstep(2.5, 7.5, length(eye.xyz));
        fade *= 0.77 + 0.23 * sin(phase);
        flow = vec3(position.x + 0.5, position.y * (5.0 / 3.5), fade);
      }`,
    fragmentShader: `
      varying vec3 flow, tint;
      void main() {
        // Long faint tail and a short bright leading tip indicate downwind.
        float tip = smoothstep(0.0, 0.88, flow.x) * (1.0 - smoothstep(0.88, 1.0, flow.x));
        // Integrate the coloured core and dark rim over a pixel in screen
        // space. Filter premultiplied colours to avoid a dashed outline.
        float footprint = clamp(fwidth(flow.y), .36, .9);
        vec4 sum = vec4(0.);
        for(int i=-3;i<=3;i++){
          float d = abs(flow.y + float(i)*footprint/7.);
          float coverage = 1.-smoothstep(.12,1.,d);
          float core = 1.-smoothstep(.16,.69,d);
          vec3 ink = mix(vec3(.016,.065,.092)+.21*tint,tint,core);
          sum += vec4(ink,1.)*coverage;
        }
        // The screen palette above is already sRGB, like the canvas.
        gl_FragColor=vec4(sum.rgb/max(.0001,sum.a),min(1.,1.18*tip*flow.z*sum.a/7.));
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.name = 'Wind flow';
  return mesh;
}

export function createWindFlow(scene, quality) {
  const count = quality === 'low' ? 180 : 320;
  const mesh = makeRibbons(count);
  scene.add(mesh);
  let lastTime;
  const drift = new THREE.Vector2();
  return {
    update(time, groundShift, env, width, height, speed, enabled, heightAboveSea) {
      mesh.visible = enabled && speed > 0;
      if (!mesh.visible) {
        lastTime = time;
        return;
      }
      const u = mesh.material.uniforms;
      const angle = THREE.MathUtils.degToRad(env.windDirDeg ?? 0);
      u.direction.value.set(Math.cos(angle), Math.sin(angle));
      if (lastTime === undefined || time < lastTime) drift.set(0, 0);
      else drift.addScaledVector(u.direction.value, speed * (time - lastTime));
      lastTime = time;
      const span = heightAboveSea > 20 ? 200 : 80;
      u.span.value = span;
      u.offset.value.set((drift.x + groundShift) % span, drift.y % span);
      u.time.value = time;
      u.viewport.value.set(width, height);
      u.wind.value.set(env.wind,Math.max(0,(env.gustPeak??env.wind)-env.wind),groundShift);
      mesh.geometry.instanceCount = Math.ceil(count * (0.35 + 0.65 * Math.min(1, speed / 18)));
    },
  };
}
