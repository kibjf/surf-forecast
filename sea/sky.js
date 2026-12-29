import * as THREE from './three.module.min.js';

export function createAtmosphere() {
  // Bright Pacific sun from behind-east (-X, +Y, +Z): illuminates the wave faces ahead of the rider
  // AND directly lights the Hualien-Taitung Coastal Range (-Z) in warm daylight!
  const sunDir = new THREE.Vector3(-0.48, 0.68, 0.55).normalize();
  const sunColor = new THREE.Color(1.0, 0.97, 0.92);
  const skyZenith = new THREE.Color(0x2d6ca8);
  const skyHorizon = new THREE.Color(0xbcd9e8);
  const hazeColor = new THREE.Color(0xaeccd9);
  const cloudLit = new THREE.Color(0xf8fafc);
  const cloudShade = new THREE.Color(0xb0c2cc);

  return {
    sunDir,
    sunColor,
    skyZenith,
    skyHorizon,
    hazeColor,
    uniforms: {
      uSunDir: { value: sunDir },
      uSunColor: { value: sunColor },
      uSkyZenith: { value: skyZenith },
      uSkyHorizon: { value: skyHorizon },
      uHazeColor: { value: hazeColor },
      uFogDensity: { value: 0.00018 },
      uLayers: {value:new THREE.Vector3(-1,0,0)},
      uCloudLit: { value: cloudLit },
      uCloudShade: { value: cloudShade },
      uTime: { value: 0 },
    },
  };
}

export const SKY_COMMON_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uHazeColor;
uniform float uFogDensity;

vec3 evalSky(vec3 dir) {
  float h = max(dir.y, 0.0);
  vec3 col = mix(uSkyZenith, uSkyHorizon, exp(-5.2 * h));
  // Subtle horizon warmth below horizon for grazing water reflections
  col = mix(col, uSkyHorizon * 0.86, 1.0 - smoothstep(-0.1, 0.0, dir.y));
  float sd = max(dot(dir, uSunDir), 0.0);
  float s8 = pow(sd, 8.0);
  float s96 = pow(sd, 96.0);
  col += uSunColor * (0.14 * s8 + 0.55 * s96);
  return col;
}

vec3 applyPacificHaze(vec3 color, float dist) {
  float fog = 1.0 - exp(-uFogDensity * dist);
  return mix(color, uHazeColor, clamp(fog, 0.0, 0.92));
}
`;

export function createSkyModule(scene, atmos) {
  const geo = new THREE.SphereGeometry(18000, 36, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      ...atmos.uniforms,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_COMMON_GLSL}
      uniform vec3 uLayers;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform float uTime;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise2(p);
          p = p * 2.04 + vec2(17.1, 31.7);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 col = evalSky(d);

        // Trade-wind cumulus clouds drifting over the Pacific & Coastal Range
        if (d.y > 0.02) {
          vec2 uv = d.xz / (d.y + 0.22) * 1.45 + vec2(uTime * 0.008, -uTime * 0.003);
          float n = fbm(uv);
          float cloudMask = smoothstep(0.48, 0.78, n) * smoothstep(0.02, 0.16, d.y) * (1.0 - smoothstep(0.55, 0.92, d.y));
          // Slightly thicker orographic clouds hugging the western Coastal Range (-Z)
          float mountainCloud = smoothstep(-0.1, -0.75, d.z) * smoothstep(0.03, 0.14, d.y) * (1.0 - smoothstep(0.18, 0.36, d.y));
          cloudMask = clamp(cloudMask + mountainCloud * smoothstep(0.36, 0.68, n) * 0.55, 0.0, 0.92);
          if(uLayers.x>=0.0){
            vec3 noiseLayers=vec3(n,fbm(uv*.57+vec2(8.0,uTime*.006)),fbm(uv*vec2(.2,.79)-uTime*.01));
            vec3 masks=smoothstep(vec3(.54),vec3(.82),noiseLayers+uLayers*.52)*min(vec3(1.),uLayers*5.);
            cloudMask=(1.-(1.-masks.x)*(1.-.83*masks.y)*(1.-.66*masks.z))*smoothstep(.015,.12,d.y);
          }
          float sunSide = 0.5 + 0.5 * dot(d, uSunDir);
          vec3 cloudCol = mix(uCloudShade, uCloudLit, 0.22 + 0.34 * sunSide + .40*n);
          col = mix(col, cloudCol, cloudMask * 0.78);
        }

        // Crisp sun disc
        float sunDot = dot(d, uSunDir);
        col += uSunColor * smoothstep(0.9991, 0.99975, sunDot) * 2.2;

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Subtle directional + hemisphere light for non-custom materials
  const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.4);
  sunLight.position.copy(atmos.sunDir).multiplyScalar(500);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x88c8ea, 0x164257, 1.15);
  scene.add(hemiLight);

  return {
    applyLocation(loc) {
      atmos.sunDir.set(loc.sunDir[0], loc.sunDir[1], loc.sunDir[2]).normalize();
      atmos.skyZenith.setHex(loc.skyZenith);
      atmos.skyHorizon.setHex(loc.skyHorizon);
      atmos.hazeColor.setHex(loc.hazeColor);
      atmos.sunColor.setRGB(1.0, 0.97, 0.92);
      atmos.uniforms.uCloudLit.value.setHex(0xf8fafc);
      atmos.uniforms.uCloudShade.value.setHex(0xb0c2cc);
      atmos.uniforms.uFogDensity.value = 0.00018;
      sunLight.color.setHex(0xfff5e4);
      sunLight.intensity = 2.4;
      hemiLight.color.setHex(0x88c8ea);
      hemiLight.groundColor.setHex(0x164257);
      hemiLight.intensity = 1.15;
      sunLight.position.copy(atmos.sunDir).multiplyScalar(500);
    },
    setMood({ cloudLayers, zenith, horizon, haze, sunColor, cloudLit, cloudShade, fogDensity, sunIntensity, hemiIntensity, sunDir }) {
      if(cloudLayers)atmos.uniforms.uLayers.value.fromArray(cloudLayers);
      if (zenith) atmos.skyZenith.copy(zenith);
      if (horizon) atmos.skyHorizon.copy(horizon);
      if (haze) atmos.hazeColor.copy(haze);
      if (sunColor) {
        atmos.sunColor.copy(sunColor);
        sunLight.color.copy(sunColor);
      }
      if (cloudLit) atmos.uniforms.uCloudLit.value.copy(cloudLit);
      if (cloudShade) atmos.uniforms.uCloudShade.value.copy(cloudShade);
      if (fogDensity !== undefined) atmos.uniforms.uFogDensity.value = fogDensity;
      if (sunIntensity !== undefined) sunLight.intensity = sunIntensity;
      if (hemiIntensity !== undefined) hemiLight.intensity = hemiIntensity;
      if (sunDir) {
        atmos.sunDir.copy(sunDir).normalize();
        sunLight.position.copy(atmos.sunDir).multiplyScalar(500);
      }
    },
    update(cameraPos, t) {
      mesh.position.copy(cameraPos);
      atmos.uniforms.uTime.value = t;
    },
  };
}
