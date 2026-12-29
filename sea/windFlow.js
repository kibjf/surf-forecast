import * as THREE from './three.module.min.js';
import { mulberry32 } from './waves.js?v=scatter6';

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
      strength: { value: 0 },
      time: { value: 0 },
      viewport: { value: new THREE.Vector2() },
    },
    vertexShader: `
      attribute vec4 seed;
      uniform vec2 offset, direction, viewport;
      uniform float strength, time, span;
      varying vec3 flow;
      void main() {
        vec2 delta = mod(seed.xy * span + offset - cameraPosition.xz + span * 0.5, span) - span * 0.5;
        float fade = 1.0 - smoothstep(0.34, 0.49, length(delta) / span);
        float phase = seed.w * 6.283185 + time * 1.6;
        float len = mix(1.9, 5.8, strength) * sqrt(span / 80.0) * (0.7 + seed.w * 0.6);
        float along = position.x * len;
        vec2 across = vec2(-direction.y, direction.x);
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
      varying vec3 flow;
      void main() {
        // Long faint tail and a short bright leading tip indicate downwind.
        float tip = smoothstep(0.0, 0.88, flow.x) * (1.0 - smoothstep(0.88, 1.0, flow.x));
        // Integrate the pale core and dark rim over a pixel in screen
        // space. Filter premultiplied colours to avoid a dashed outline.
        float footprint = clamp(fwidth(flow.y), .36, .9);
        vec4 sum = vec4(0.);
        for(int i=-3;i<=3;i++){
          float d = abs(flow.y + float(i)*footprint/7.);
          float coverage = 1.-smoothstep(.12,1.,d);
          float core = 1.-smoothstep(.10,.57,d);
          vec3 ink = mix(vec3(.026,.323,.366),vec3(.916,1.,1.),core);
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
      u.strength.value = Math.min(1, speed / 18);
      mesh.geometry.instanceCount = Math.ceil(count * (0.35 + 0.65 * u.strength.value));
    },
  };
}
