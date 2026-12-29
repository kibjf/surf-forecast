import { LONGFENG, zhunanBeachZ } from './zhunan.js';
import * as THREE from './three.module.min.js';
import { SKY_COMMON_GLSL } from './sky.js';
import { mulberry32 } from './waves.js';

/**
 * Authentic Taiwan West Coast (苗栗竹南：崎頂 ➔ 龍鳳漁港 ➔ 假日之森 ➔ 親子之森 ➔ 長青之森)
 * Real North-to-South downwind route (~5.2 km along +X):
 *   - Left (-Z): Wide golden-grey Zhunan sandy beach, dense Casuarina windbreak forest (木麻黃防風林),
 *                low Miaoli coastal hills, onshore giant wind turbines, Longfeng Fishing Harbor
 *                breakwaters + iconic white Rainbow Bridge (龍鳳漁港白色彩虹橋), Holiday Forest surf beach.
 *   - Right (+Z): Taiwan Strait with Formosa Offshore Wind Farm (海洋竹南離岸風力發電場) —
 *                 giant white 3-blade turbines on bright yellow monopile foundations, spinning in the NE wind!
 */

const ROUTE_LEN = 7400; // Covers from -1000m (north of Qiding) to +6400m (past Changqing)
const START_X = -1000;
const DEPTH_Z = 2200;

function evalZhunanHeight(x, zInland) {
  const inland = zInland + 460 + zhunanBeachZ(x) + 35;
  if (inland <= -25) return -4.0;

  // Wide gentle sandy beach rising smoothly above monsoon surf to +4.0m dry berm
  let baseH;
  if (inland < 95) {
    const u = (inland + 25) / 120;
    baseH = -4.0 + 8.0 * u * u * (3 - 2 * u);
  } else {
    const pastBeach = inland - 95;
    const dune = 4.0 + Math.min(4.5, (pastBeach / 90) * 4.5);
    // Gentle Miaoli foothills far inland (much lower & softer than East Coast mountains!)
    const hills =
      pastBeach > 350
        ? Math.pow((pastBeach - 350) / (DEPTH_Z - 470), 1.4) *
          (135 + 55 * Math.sin(x * 0.0013 + pastBeach * 0.002) * Math.cos(x * 0.0024))
        : 0;
    // Qiding coastal bluff / overlook near start (x ~ -150..350)
    const qidingBluff = 28 * Math.exp(-(((x - 50) / 380) ** 2)) * Math.min(1, pastBeach / 180);
    baseH = dune + hills + qidingBluff;
  }
  // Holiday Forest elevated coastal bluff terrace (x ~ 2665..2860): both entrance sand slope & white hall rise to ~12.5m!
  const hfXMask = Math.exp(-Math.pow((x - 2762) / 96, 4));
  const hfZClimb = Math.max(0, Math.min(1, (inland - 68) / 56));
  const hfZSmooth = hfZClimb * hfZClimb * (3 - 2 * hfZClimb);
  const holidayBluff = 7.4 * hfXMask * hfZSmooth;
  return baseH + holidayBluff;
}

export function evalZhunanWorldHeight(x, zWorld) {
  return evalZhunanHeight(x, Math.max(0, -460 - zWorld));
}

function buildZhunanTerrainGeo() {
  const segX = 320;
  const segZ = 110;
  const positions = [];
  const colors = [];
  const indices = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const v = iz / segZ;
    const zInland = Math.pow(v, 1.45) * DEPTH_Z;
    const zWorld = -460 - zInland;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = START_X + u * ROUTE_LEN;
      const h = evalZhunanHeight(x, zInland);
      positions.push(x, h, zWorld);

      // Authentic Zhunan West Coast colors: warm grey-gold sandy beach -> dark green casuarina belt -> rural Miaoli hills
      let r, g, b;
      const isHfSandEntry = x >= 2680 && x <= 2748 && zInland < 268;
      if (h < 3.6 || isHfSandEntry) {
        // Wide fine sandy beach (wet near water, lighter dry sand higher up, including elevated Holiday Forest sand entrance!)
        const dry = Math.max(0, Math.min(1, h / 3.6));
        r = 0.44 + 0.18 * dry;
        g = 0.41 + 0.16 * dry;
        b = 0.34 + 0.12 * dry;
      } else if (zInland < 520) {
        // Dense Casuarina windbreak forest floor (木麻黃防風林)
        r = 0.14;
        g = 0.25;
        b = 0.13;
      } else {
        // Miaoli coastal plain & low green hills
        const t = Math.min(1, h / 140);
        r = 0.18 + 0.06 * t;
        g = 0.3 + 0.05 * (1 - t);
        b = 0.15 + 0.04 * t;
      }
      colors.push(r, g, b);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic giant 3-blade wind turbine (onshore or Formosa offshore with yellow monopile base).
 */
function createWindTurbine(isOffshore, towerH = 92, bladeLen = 46) {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f6, roughness: 0.38, metalness: 0.12 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4b41a, roughness: 0.45, metalness: 0.15 });
  const redTipMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.45 });

  if (isOffshore) {
    // Iconic bright-yellow offshore transition monopile rising from the Taiwan Strait
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 22, 12), yellowMat);
    base.position.y = 6;
    group.add(base);
    // Platform ring
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.2, 12), yellowMat);
    deck.position.y = 16;
    group.add(deck);
  }

  const towerStart = isOffshore ? 16 : 0;
  const mastLen = towerH - towerStart;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 3.3, mastLen, 12), whiteMat);
  tower.position.y = towerStart + mastLen * 0.5;
  group.add(tower);

  // The hub faces local -X. Only the head turns around the tower axis.
  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.4, 4.4), whiteMat);
  nacelle.position.set(1.2, towerH + 1.4, 0);
  const head = new THREE.Group();
  group.add(head);
  head.add(nacelle);

  // Rotating 3-blade rotor hub
  const rotor = new THREE.Group();
  rotor.position.set(-4.6, towerH + 1.4, 0);
  head.add(rotor);

  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.8, 10), whiteMat);
  noseCone.rotation.z = Math.PI / 2;
  noseCone.position.x = -1.6;
  rotor.add(noseCone);

  for (let b = 0; b < 3; b++) {
    const arm = new THREE.Group();
    arm.rotation.x = (b * Math.PI * 2) / 3;

    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.2, bladeLen, 2.4), whiteMat);
    blade.position.y = bladeLen * 0.5;
    // Slight twist
    blade.rotation.y = 0.16;
    arm.add(blade);

    // Aviation red blade tips on onshore turbines
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 5.5, 1.6), redTipMat);
    tip.position.y = bladeLen - 2.6;
    arm.add(tip);

    rotor.add(arm);
  }

  return { group, rotor };
}

function createTetrapodGeometry(legLen = 2.4, rBase = 0.95, rTip = 0.56) {
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.9428, -0.3333, 0),
    new THREE.Vector3(-0.4714, -0.3333, 0.8165),
    new THREE.Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const legTemplate = new THREE.CylinderGeometry(rTip, rBase, legLen, 6, 1, false);
  legTemplate.translate(0, legLen * 0.48, 0);

  const posParts = [];
  const normParts = [];
  const idxParts = [];
  let vertOffset = 0;
  for (const dir of dirs) {
    const g = legTemplate.clone();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const idx = g.index.array;
    for (let i = 0; i < pos.length; i++) posParts.push(pos[i]);
    for (let i = 0; i < norm.length; i++) normParts.push(norm[i]);
    for (let i = 0; i < idx.length; i++) idxParts.push(idx[i] + vertOffset);
    vertOffset += g.attributes.position.count;
  }
  legTemplate.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(posParts, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normParts, 3));
  merged.setIndex(idxParts);
  return merged;
}

function createHarborSignTex(bgHex, borderHex, line1, line2 = '', textHex = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.font = 'bold 40px "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillText(line1, 256, 48);
    ctx.font = 'bold 22px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(line2, 256, 92);
  } else {
    ctx.font = 'bold 46px "PingFang TC", "Noto Sans TC", sans-serif';
    ctx.fillText(line1, 256, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHarborBuildingTex(floors = 3, wallHex = '#f4efe6', accentHex = '#1d4ed8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 512);
  // Subtle ceramic coastal tile grid
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  const cols = 6;
  const fh = 512 / floors;
  const cw = 512 / cols;
  for (let r = 0; r < floors; r++) {
    const y0 = r * fh;
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, y0, 512, 10);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, y0 + fh - 12, 512, 12);
    for (let col = 0; col < cols; col++) {
      const x0 = col * cw;
      const isLit = (r * 5 + col * 3) % 4 === 0;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x0 + 8, y0 + 20, cw - 16, fh - 40);
      ctx.fillStyle = isLit ? '#fde68a' : '#1e3a5f';
      ctx.fillRect(x0 + 13, y0 + 26, cw - 26, fh - 52);
      if (!isLit) {
        ctx.fillStyle = 'rgba(147, 197, 253, 0.25)';
        ctx.fillRect(x0 + 15, y0 + 28, (cw - 30) * 0.45, fh - 58);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x0 + cw * 0.5 - 1.5, y0 + 26, 3, fh - 52);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHarborLighthouse(stripeMat, whiteMat, lampMat, darkMat) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 3.2, 10), whiteMat);
  base.position.y = 1.6;
  const s1 = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.75, 3.6, 10), stripeMat);
  s1.position.y = 5.0;
  const s2 = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.38, 3.4, 10), whiteMat);
  s2.position.y = 8.5;
  const s3 = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 2.04, 2.6, 10), stripeMat);
  s3.position.y = 11.5;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.4, 0.6, 12), whiteMat);
  gallery.position.y = 13.0;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.9, 10), lampMat);
  lantern.position.y = 14.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.7, 10), stripeMat);
  roof.position.y = 16.0;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.3, 6), darkMat);
  finial.position.y = 17.4;
  g.add(base, s1, s2, s3, gallery, lantern, roof, finial);
  return g;
}

/**
 * Detailed Longfeng Fishing Harbor (苗栗竹南 · 龍鳳漁港):
 *  1. Hooked North & South Breakwaters with 3D Tetrapod Armor, Parapet Walls, Bollards & Striped Red/Green Lighthouses
 *  2. Iconic White Sail-Arch Landscape Bridge (龍鳳漁港白色帆船彩虹景觀橋 — Twin-Rib Arch, Leaning Mast Pylon, Fan Cables, Curved Timber Deck & Approach Ramps)
 *  3. Inner Harbor Quay, Floating Finger Piers & 12 Moored Taiwanese Fishing Boats / Crab Sampans
 *  4. Longfeng Fresh Fish Direct-Sales Center (漁貨直銷中心 — Curved Wave Roof & Colorful Market Stalls)
 *  5. Nanlong Fishermen's Association Hall (南龍區漁會大樓), Coast Guard Watchtower (海巡安檢所), & Sunset Viewing Deck Plaza!
 */
function createLongfengHarbor() {
  const harbor = new THREE.Group();
  harbor.position.set(LONGFENG.x, 0, LONGFENG.z);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb0b8bd, roughness: 0.82 });
  const wetConcMat = new THREE.MeshStandardMaterial({ color: 0x626b70, roughness: 0.92 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf0e8da, roughness: 0.5 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.35, metalness: 0.5 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45 });
  const roofBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.24 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.16, metalness: 0.52 });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const rainbowAccentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0xa47141, roughness: 0.78 });
  const tetraMat = new THREE.MeshStandardMaterial({ color: 0x868e93, roughness: 0.9 });
  const bldgTex = createHarborBuildingTex(3, '#f3ece0', '#0284c7');
  bldgTex.repeat.set(2.2, 1);
  const bldgMat = new THREE.MeshStandardMaterial({ map: bldgTex, roughness: 0.46 });

  const rand = mulberry32(88641);

  // =========================================================================
  // 1. SATELLITE-ACCURATE ASYMMETRIC BREAKWATERS: LONG STRAIGHT NORTH JETTY vs SHORTER SOUTH JETTY!
  // =========================================================================
  // North Breakwater (龍鳳海堤, -X = North): MUCH LONGER straight arm jutting far out into the strait (z = -150..+255, 405m!)
  const northLen = 405;
  const northMidZ = (-150 + 255) * 0.5; // +52.5
  const northSkirt = new THREE.Mesh(new THREE.BoxGeometry(28, 6.5, northLen + 10), wetConcMat);
  northSkirt.position.set(-122, 0.2, northMidZ);
  const northJetty = new THREE.Mesh(new THREE.BoxGeometry(20, 8.6, northLen), concreteMat);
  northJetty.position.set(-122, 2.2, northMidZ);
  const northRoad = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.3, northLen - 8), asphaltMat);
  northRoad.position.set(-120, 6.62, northMidZ - 2);
  const northParapet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, northLen - 4), whiteMat);
  northParapet.position.set(-130.5, 7.5, northMidZ);
  // Iconic mid-jetty rectangular concrete platform protruding into the channel on the inner side of 龍鳳海堤!
  const northMidPlatform = new THREE.Mesh(new THREE.BoxGeometry(24, 8.2, 54), concreteMat);
  northMidPlatform.position.set(-100, 2.0, 82);
  // North Inner Finger Pier (北內突堤) jutting southward into the harbor basin
  const northInnerPier = new THREE.Mesh(new THREE.BoxGeometry(72, 8.0, 14), concreteMat);
  northInnerPier.position.set(-76, 1.9, -58);
  harbor.add(northSkirt, northJetty, northRoad, northParapet, northMidPlatform, northInnerPier);

  // South Breakwater (南側海堤, +X = South): SHORTER straight arm ending 150m closer to shore (z = -150..+105, 255m!)
  const southLen = 255;
  const southMidZ = (-150 + 105) * 0.5; // -22.5
  const southSkirt = new THREE.Mesh(new THREE.BoxGeometry(28, 6.5, southLen + 10), wetConcMat);
  southSkirt.position.set(122, 0.2, southMidZ);
  const southJetty = new THREE.Mesh(new THREE.BoxGeometry(20, 8.6, southLen), concreteMat);
  southJetty.position.set(122, 2.2, southMidZ);
  const southRoad = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.3, southLen - 8), asphaltMat);
  southRoad.position.set(120, 6.62, southMidZ - 2);
  const southParapet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, southLen - 4), whiteMat);
  southParapet.position.set(130.5, 7.5, southMidZ);
  // South Inner Baffle Pier (南內突堤) sheltering the inner mooring basin!
  const southInnerPier = new THREE.Mesh(new THREE.BoxGeometry(62, 8.0, 14), concreteMat);
  southInnerPier.position.set(81, 1.9, -18);
  harbor.add(southSkirt, southJetty, southRoad, southParapet, southInnerPier);

  // Dense 3D Tetrapod Wave Armor (消波塊) lining the long North Breakwater outer flank & shorter South Breakwater!
  const tetraGeo = createTetrapodGeometry(2.4, 0.95, 0.56);
  const dummy = new THREE.Object3D();
  const tetras = new THREE.InstancedMesh(tetraGeo, tetraMat, 520);
  let ti = 0;
  const armorLines = [
    // Long North Breakwater outer (-X) flank & straight tip
    { x0: -134, z0: -70, x1: -134, z1: 256, nx: -1, nz: 0 },
    { x0: -134, z0: 258, x1: -110, z1: 258, nx: 0, nz: 1 },
    // Shorter South Breakwater outer (+X) flank, inner near-tip shoulder & straight tip
    { x0: 134, z0: -35, x1: 134, z1: 106, nx: 1, nz: 0 },
    { x0: 110, z0: 108, x1: 134, z1: 108, nx: 0, nz: 1 },
    { x0: 110, z0: 45, x1: 110, z1: 105, nx: -1, nz: 0 },
  ];
  for (const al of armorLines) {
    const segLen = Math.hypot(al.x1 - al.x0, al.z1 - al.z0);
    const steps = Math.max(10, Math.round(segLen * 0.44));
    for (let k = 0; k < steps && ti < 520; k++) {
      const u = k / steps;
      const tier = k % 3;
      const bx = al.x0 + (al.x1 - al.x0) * u + al.nx * (1.8 + tier * 2.5 + rand() * 1.4);
      const bz = al.z0 + (al.z1 - al.z0) * u + al.nz * (1.8 + tier * 2.5 + rand() * 1.4);
      const by = 3.6 - tier * 1.1 + rand() * 0.6;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
      dummy.scale.setScalar(0.88 + rand() * 0.4);
      dummy.updateMatrix();
      tetras.setMatrixAt(ti++, dummy.matrix);
    }
  }
  tetras.count = ti;
  tetras.instanceMatrix.needsUpdate = true;
  harbor.add(tetras);

  // Striped Red-and-White (far outer North tip) & Green-and-White (shorter South tip) Harbor Lighthouses!
  const redLighthouse = createHarborLighthouse(redMat, whiteMat, lampGlowMat, darkSteelMat);
  redLighthouse.position.set(-122, 6.4, 248);
  const greenLighthouse = createHarborLighthouse(greenMat, whiteMat, lampGlowMat, darkSteelMat);
  greenLighthouse.position.set(122, 6.4, 98);
  harbor.add(redLighthouse, greenLighthouse);

  // Breakwater promenade streetlamps & mooring bollards matched to each jetty's true length
  for (let lz = -90; lz <= 235; lz += 38) {
    const poleN = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.8, 6), darkSteelMat);
    poleN.position.set(-115, 9.9, lz);
    const bulbN = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), lampGlowMat);
    bulbN.position.set(-115, 13.4, lz);
    const bolN = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 8), darkSteelMat);
    bolN.position.set(-113, 6.9, lz + 12);
    harbor.add(poleN, bulbN, bolN);
  }
  for (let lz = -90; lz <= 88; lz += 36) {
    const poleS = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 6.8, 6), darkSteelMat);
    poleS.position.set(115, 9.9, lz);
    const bulbS = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), lampGlowMat);
    bulbS.position.set(115, 13.4, lz);
    const bolS = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.9, 8), darkSteelMat);
    bolS.position.set(113, 6.9, lz + 12);
    harbor.add(poleS, bulbS, bolS);
  }

  // =========================================================================
  // 2. ICONIC LONGFENG WHITE SAIL-ARCH LANDSCAPE BRIDGE (龍鳳漁港白色帆船彩虹景觀橋!)
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  const bridgeZ = -32;
  const spanHalf = 104; // Spans cleanly from North Jetty (-104) to South Jetty (+104)

  // Gently cambered pedestrian deck curve across the harbor channel
  const deckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-spanHalf, 11.2, bridgeZ),
    new THREE.Vector3(-52, 14.2, bridgeZ + 3.5),
    new THREE.Vector3(0, 15.6, bridgeZ + 5.2),
    new THREE.Vector3(52, 14.2, bridgeZ + 3.5),
    new THREE.Vector3(spanHalf, 11.2, bridgeZ),
  ]);
  const deckSegs = 40;
  const deckPts = deckCurve.getPoints(deckSegs);
  const deckWidth = 8.6;

  // Build segmented cambered bridge deck: white box girder + warm timber pedestrian plank walkway + handrails + LED strip
  for (let i = 0; i < deckSegs; i++) {
    const p0 = deckPts[i];
    const p1 = deckPts[i + 1];
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const dir = p1.clone().sub(p0);
    const segLen = dir.length();
    const yaw = Math.atan2(dir.x, dir.z);
    const pitch = -Math.asin(dir.y / Math.max(0.001, segLen));

    const seg = new THREE.Group();
    seg.position.copy(mid);
    seg.rotation.order = 'YXZ';
    seg.rotation.y = yaw;
    seg.rotation.x = pitch;

    const girder = new THREE.Mesh(new THREE.BoxGeometry(deckWidth, 1.5, segLen + 0.2), whiteMat);
    const timber = new THREE.Mesh(new THREE.BoxGeometry(deckWidth - 1.4, 0.24, segLen + 0.15), timberMat);
    timber.position.y = 0.82;
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(deckWidth + 0.35, 0.28, segLen + 0.15), rainbowAccentMat);
    ledStrip.position.y = -0.35;
    // Double stainless steel safety handrails on both sides
    for (const side of [-1, 1]) {
      const rTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, segLen + 0.15), steelMat);
      rTop.position.set(side * (deckWidth * 0.5 - 0.25), 2.15, 0);
      const rMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, segLen + 0.15), steelMat);
      rMid.position.set(side * (deckWidth * 0.5 - 0.25), 1.5, 0);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.16), whiteMat);
      post.position.set(side * (deckWidth * 0.5 - 0.25), 1.45, 0);
      seg.add(rTop, rMid, post);
    }
    seg.add(girder, timber, ledStrip);
    bridgeGroup.add(seg);
  }

  // Sweeping Twin-Rib White Sail Arch (主白鋼雙拱肋 — soaring +27m above deck to y = 42m!)
  const archOffsets = [-3.4, 3.4];
  const archCurves = archOffsets.map((oz) =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-spanHalf + 8, 11.4, bridgeZ + oz * 0.65),
      new THREE.Vector3(-54, 29.5, bridgeZ + 3.5 + oz * 0.92),
      new THREE.Vector3(-6, 42.5, bridgeZ + 5.2 + oz * 0.45), // Slightly asymmetric sailboat-sail crest!
      new THREE.Vector3(48, 33.0, bridgeZ + 3.5 + oz * 0.85),
      new THREE.Vector3(spanHalf - 8, 11.4, bridgeZ + oz * 0.65),
    ]),
  );
  for (const ac of archCurves) {
    const rib = new THREE.Mesh(new THREE.TubeGeometry(ac, 44, 1.15, 10, false), whiteMat);
    bridgeGroup.add(rib);
  }

  // Lateral cross-bracing struts between the twin white arch ribs + glowing cyan accent nodes
  for (let s = 1; s <= 11; s++) {
    const u = s / 12;
    const pA = archCurves[0].getPoint(u);
    const pB = archCurves[1].getPoint(u);
    const len = pA.distanceTo(pB);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, len, 8), whiteMat);
    strut.position.copy(pA).add(pB).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pB.clone().sub(pA).normalize());
    bridgeGroup.add(strut);
  }

  // Iconic Inclined White Sailboat Mast Pylon at South Pier (斜立白色風帆主塔 + 扇形斜張鋼纜!)
  const mastBase = new THREE.Vector3(62, 6.2, bridgeZ + 2.5);
  const mastTop = new THREE.Vector3(44, 52.0, bridgeZ + 4.8);
  const mastDir = mastTop.clone().sub(mastBase);
  const mastLen = mastDir.length();
  const mastPylon = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.85, mastLen, 12), whiteMat);
  mastPylon.position.copy(mastBase).add(mastTop).multiplyScalar(0.5);
  mastPylon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mastDir.clone().normalize());
  const mastTipBall = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), lampGlowMat);
  mastTipBall.position.copy(mastTop);
  bridgeGroup.add(mastPylon, mastTipBall);

  // Dense Harp of Vertical Arch Hanger Cables + Diagonal Fan Stay-Cables from Sail Mast!
  const upVec = new THREE.Vector3(0, 1, 0);
  for (let c = 1; c <= 13; c++) {
    const u = c / 14;
    const dPt = deckCurve.getPoint(u);
    for (let ribIdx = 0; ribIdx < 2; ribIdx++) {
      const aPt = archCurves[ribIdx].getPoint(u);
      const anchor = new THREE.Vector3(dPt.x, dPt.y + 0.5, dPt.z + (ribIdx === 0 ? -3.6 : 3.6));
      const v = aPt.clone().sub(anchor);
      const len = v.length();
      if (len > 1.2) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 5), steelMat);
        cable.position.copy(anchor).add(aPt).multiplyScalar(0.5);
        cable.quaternion.setFromUnitVectors(upVec, v.normalize());
        bridgeGroup.add(cable);
      }
    }
  }
  // Diagonal sailboat-stay cables fanning from mastTop to the bridge deck
  for (const fu of [0.22, 0.34, 0.46, 0.58, 0.82, 0.90]) {
    const dPt = deckCurve.getPoint(fu);
    for (const side of [-3.6, 3.6]) {
      const anchor = new THREE.Vector3(dPt.x, dPt.y + 0.6, dPt.z + side);
      const v = mastTop.clone().sub(anchor);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, v.length(), 5), whiteMat);
      cable.position.copy(anchor).add(mastTop).multiplyScalar(0.5);
      cable.quaternion.setFromUnitVectors(upVec, v.normalize());
      bridgeGroup.add(cable);
    }
  }

  // Sculpted concrete bridge piers + curving approach ramps descending onto the North & South breakwaters!
  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(10, 13.5, 14), concreteMat);
    pier.position.set(side * (spanHalf + 2), 4.5, bridgeZ);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(28, 1.4, 7.2), whiteMat);
    ramp.position.set(side * (spanHalf + 14), 8.8, bridgeZ - 9);
    ramp.rotation.z = side * -0.18;
    ramp.rotation.y = side * 0.45;
    bridgeGroup.add(pier, ramp);
  }
  // Warm bridge deck pedestrian lamps
  for (let lu = 0.14; lu <= 0.87; lu += 0.145) {
    const lp = deckCurve.getPoint(lu);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.0, 5), darkSteelMat);
    pole.position.set(lp.x, lp.y + 2.8, lp.z + 3.9);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), lampGlowMat);
    globe.position.set(lp.x, lp.y + 4.9, lp.z + 3.9);
    bridgeGroup.add(pole, globe);
  }
  harbor.add(bridgeGroup);

  // =========================================================================
  // 3. INNER HARBOR QUAY WALLS, FLOATING FINGER PIERS & 12 TAIWANESE FISHING BOATS
  // =========================================================================
  // Harbor inland quay & waterfront plaza concrete apron (y = +4.6m, extending down into water)
  const inlandQuay = new THREE.Mesh(new THREE.BoxGeometry(268, 7.4, 34), concreteMat);
  inlandQuay.position.set(0, 1.0, -148);
  const plazaApron = new THREE.Mesh(new THREE.BoxGeometry(280, 6.8, 96), asphaltMat);
  plazaApron.position.set(0, 1.3, -206);
  const quayEdgeCurb = new THREE.Mesh(new THREE.BoxGeometry(268, 0.8, 2.6), whiteMat);
  quayEdgeCurb.position.set(0, 4.9, -132);
  harbor.add(inlandQuay, plazaApron, quayEdgeCurb);

  // Floating timber/concrete finger piers jutting out from the inner quay for fishing boats
  for (const px of [-66, 0, 66]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 46), timberMat);
    pier.position.set(px, 0.85, -108);
    const pierCap = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 46.2), whiteMat);
    pierCap.position.set(px, 1.48, -108);
    harbor.add(pier, pierCap);
  }

  // 12 Detailed Taiwanese Coastal Fishing Boats & Crab Sampans moored inside the calm basin!
  const boatPositions = [
    [-86, -114, 0.08], [-86, -94, -0.05], [-46, -116, 0.04], [-46, -96, -0.06],
    [-20, -114, 0.05], [-20, -92, 0.02], [20, -115, -0.04], [20, -93, 0.06],
    [46, -116, -0.05], [46, -95, 0.03], [86, -114, -0.07], [86, -94, 0.05],
  ];
  for (let bi = 0; bi < boatPositions.length; bi++) {
    const [bx, bz, rotY] = boatPositions[bi];
    const boat = new THREE.Group();
    boat.position.set(bx, 0.35, bz);
    boat.rotation.y = Math.PI / 2 + rotY; // Bow pointing seaward (+Z) ready to head out!
    const trim = bi % 3 === 0 ? redMat : bi % 3 === 1 ? navyMat : roofBlueMat;
    const hullLen = 11.5 + (bi % 3) * 2.2;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(hullLen, 2.0, 3.9), whiteMat);
    hull.position.y = 0.9;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(hullLen + 0.1, 0.55, 4.02), trim);
    stripe.position.y = 1.7;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.0, 3.6, 4), whiteMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.scale.set(1.0, 1.0, 0.56);
    bow.position.set(hullLen * 0.5 + 1.5, 1.15, 0);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.5, 2.9), whiteMat);
    cabin.position.set(-1.2, 3.0, 0);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 3.3), trim);
    cabRoof.position.set(-1.2, 4.35, 0);
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 3.02), glassMat);
    cabWin.position.set(-0.1, 3.25, 0);
    // Steel fishing mast & night-fishing squid light cross-boom
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.4, 5), darkSteelMat);
    mast.position.set(1.5, 5.3, 0);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6.4, 5), darkSteelMat);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(-0.2, 7.2, 0);
    boat.add(hull, stripe, bow, cabin, cabRoof, cabWin, mast, boom);
    harbor.add(boat);
  }

  // =========================================================================
  // 4. LONGFENG FRESH FISH DIRECT-SALES CENTER (龍鳳漁港漁貨直銷中心 — Curved Wave Roof!)
  // =========================================================================
  const marketGroup = new THREE.Group();
  marketGroup.position.set(-18, 4.7, -184);

  const mBase = new THREE.Mesh(new THREE.BoxGeometry(92, 11.5, 34), creamMat);
  mBase.position.y = 5.75;
  // Ground-floor warm illuminated fish market entrance arcade & pillars
  const mGlow = new THREE.Mesh(new THREE.BoxGeometry(82, 5.6, 34.8), warmGlowMat);
  mGlow.position.y = 3.5;
  for (let cx = -42; cx <= 42; cx += 10.5) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10.8, 1.4), whiteMat);
    col.position.set(cx, 5.4, 17.8);
    marketGroup.add(col);
  }
  // Signature curved wave-vaulted coastal blue roof (3 vaulted bays!)
  for (let bay = -1; bay <= 1; bay++) {
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(16.5, 16.5, 39, 16, 1, false, 0, Math.PI),
      roofBlueMat,
    );
    vault.rotation.z = Math.PI / 2;
    vault.rotation.y = Math.PI / 2;
    vault.scale.set(1.0, 0.44, 1.0);
    vault.position.set(bay * 30.5, 11.2, 0);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(29.8, 1.2, 0.8), whiteMat);
    fascia.position.set(bay * 30.5, 11.6, 19.6);
    marketGroup.add(vault, fascia);
  }
  // Illuminated rooftop bilingual sign: 龍鳳漁港 · 漁貨直銷中心
  const mSignTex = createHarborSignTex('#0c4a6e', '#38bdf8', '龍鳳漁港 · 漁貨直銷中心', 'LONGFENG FISHING HARBOR MARKET');
  const mSign = new THREE.Mesh(
    new THREE.BoxGeometry(44, 8.6, 1.4),
    [navyMat, navyMat, navyMat, navyMat, new THREE.MeshBasicMaterial({ map: mSignTex }), navyMat],
  );
  mSign.position.set(0, 20.5, 18.2);
  marketGroup.add(mBase, mGlow, mSign);

  // Colorful outdoor seafood market vendor awning tents lined along the waterfront promenade!
  const stallColors = [0xef4444, 0x0ea5e9, 0xf97316, 0x10b981, 0xeab308, 0x2563eb];
  for (let si = 0; si < 6; si++) {
    const sx = -37 + si * 14.8;
    const awning = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 2.8, 4),
      new THREE.MeshStandardMaterial({ color: stallColors[si % stallColors.length], roughness: 0.55 }),
    );
    awning.rotation.y = Math.PI / 4;
    awning.position.set(sx, 5.2, 26);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.8, 3.6), whiteMat);
    counter.position.set(sx, 0.9, 26);
    for (const px of [-3.2, 3.2]) {
      for (const pz of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 4.0, 5), steelMat);
        leg.position.set(sx + px, 2.0, 26 + pz);
        marketGroup.add(leg);
      }
    }
    marketGroup.add(awning, counter);
  }
  harbor.add(marketGroup);

  // =========================================================================
  // 5. NANLONG FISHERMEN'S ASSOCIATION HALL (南龍區漁會), COAST GUARD STATION & VIEWING DECK
  // =========================================================================
  // 5A. Nanlong Fishermen's Association 3-story coastal hall on South-East Plaza (local x = +76, z = -190)
  const assocGroup = new THREE.Group();
  assocGroup.position.set(76, 4.7, -190);
  const aBodyMats = [creamMat, creamMat, creamMat, creamMat, bldgMat, bldgMat];
  const aBody = new THREE.Mesh(new THREE.BoxGeometry(46, 18.5, 24), aBodyMats);
  aBody.position.y = 9.25;
  const aRoof = new THREE.Mesh(new THREE.BoxGeometry(49, 1.8, 26.5), roofBlueMat);
  aRoof.position.y = 19.2;
  const aPent = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 12), whiteMat);
  aPent.position.set(0, 22.4, -2);
  const aSignTex = createHarborSignTex('#1e3a8a', '#facc15', '南龍區漁會 · 龍鳳港', 'NANLONG FISHERMEN ASSOC.');
  const aSign = new THREE.Mesh(
    new THREE.BoxGeometry(26, 5.6, 0.9),
    [navyMat, navyMat, navyMat, navyMat, new THREE.MeshBasicMaterial({ map: aSignTex }), navyMat],
  );
  aSign.position.set(0, 22.6, 12.2);
  assocGroup.add(aBody, aRoof, aPent, aSign);
  harbor.add(assocGroup);

  // 5B. Coast Guard Inspection Station & Radar Watchtower at North Jetty Root (海巡安檢所, local x = -114, z = -148)
  const cgGroup = new THREE.Group();
  cgGroup.position.set(-112, 4.7, -152);
  const cgBase = new THREE.Mesh(new THREE.BoxGeometry(22, 10.5, 18), whiteMat);
  cgBase.position.y = 5.25;
  const cgStripe = new THREE.Mesh(new THREE.BoxGeometry(22.4, 1.6, 18.4), orangeMat);
  cgStripe.position.y = 9.2;
  const cgWin = new THREE.Mesh(new THREE.BoxGeometry(16, 3.6, 18.5), glassMat);
  cgWin.position.y = 6.2;
  // Elevated Coast Guard octagonal harbor watchtower + spinning-style radar mast
  const cgTower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.0, 9.5, 8), whiteMat);
  cgTower.position.set(4.5, 15.0, 2.5);
  const cgCabWin = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 2.8, 8), glassMat);
  cgCabWin.position.set(4.5, 18.2, 2.5);
  const cgRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.2, 8), orangeMat);
  cgRoof.position.set(4.5, 20.6, 2.5);
  const cgMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 8.5, 6), steelMat);
  cgMast.position.set(4.5, 25.5, 2.5);
  const cgRadar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 0.6), whiteMat);
  cgRadar.position.set(4.5, 29.4, 2.5);
  cgGroup.add(cgBase, cgStripe, cgWin, cgTower, cgCabWin, cgRoof, cgMast, cgRadar);
  harbor.add(cgGroup);

  // 5C. South Breakwater Sunset Viewing Timber Deck & White Nautical Pergola (海景觀景木棧平台, local x = +126, z = -76)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(126, 6.5, -76);
  const vDeck = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 36), timberMat);
  vDeck.position.y = 0.4;
  const pergolaRoof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 22), whiteMat);
  pergolaRoof.position.set(2, 6.0, 0);
  deckGroup.add(vDeck, pergolaRoof);
  for (const px of [-4.5, 8.5]) {
    for (const pz of [-9.5, 0, 9.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.6, 8), whiteMat);
      col.position.set(px, 3.2, pz);
      deckGroup.add(col);
    }
  }
  harbor.add(deckGroup);

  return harbor;
}

/**
 * Builds the exact 4-post flat-topped H-frame interlocking concrete wave-dissipating armor block
 * seen in Zhunan Holiday Forest real photos (四柱平頂中空方塊消波塊 — stacks into 2-tier slotted walls
 * & forms flat concrete seats along the sandy entrance)!
 */
function createFlatTopArmorBlockGeometry() {
  const parts = [];
  const pushGeo = (geo, tx = 0, ty = 0, tz = 0, ry = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (ry) g.rotateY(ry);
    g.translate(tx, ty, tz);
    parts.push(g);
  };
  // 4 flat-topped chamfered upright concrete corner columns (people sit on top of them in Photo 2!)
  const colOff = 0.72;
  for (const cx of [-colOff, colOff]) {
    for (const cz of [-colOff, colOff]) {
      pushGeo(new THREE.CylinderGeometry(0.42, 0.48, 2.25, 6), cx, 1.125, cz, Math.PI / 6);
    }
  }
  // Sturdy lower/mid horizontal connecting concrete beams creating the unmistakable open H-frame slots in Photo 1!
  pushGeo(new THREE.BoxGeometry(1.72, 0.72, 0.56), 0, 0.52, -colOff);
  pushGeo(new THREE.BoxGeometry(1.72, 0.72, 0.56), 0, 0.52, colOff);
  pushGeo(new THREE.BoxGeometry(0.56, 0.72, 1.72), -colOff, 0.52, 0);
  pushGeo(new THREE.BoxGeometry(0.56, 0.72, 1.72), colOff, 0.52, 0);
  pushGeo(new THREE.BoxGeometry(1.42, 0.58, 1.42), 0, 0.34, 0);

  let totalVerts = 0;
  for (const g of parts) totalVerts += g.attributes.position.count;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const g of parts) {
    posArr.set(g.attributes.position.array, off);
    normArr.set(g.attributes.normal.array, off);
    off += g.attributes.position.array.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return merged;
}

function createWhiteHallFacadeTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Clean off-white / coastal sunlit concrete plaster
  ctx.fillStyle = '#f2f0ea';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle architectural expansion joint grid
  ctx.strokeStyle = 'rgba(120, 125, 130, 0.16)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  // Upper parapet & crisp horizontal shadow cornice
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillStyle = 'rgba(55, 65, 81, 0.2)';
  ctx.fillRect(0, 24, 512, 6);
  // 2 stories of horizontal shaded coastal glass ribbon windows & recessed veranda bays
  const bandYs = [44, 148];
  for (const by of bandYs) {
    ctx.fillStyle = '#d6d3cb';
    ctx.fillRect(16, by - 4, 480, 68);
    for (let col = 0; col < 8; col++) {
      const wx = 22 + col * 59;
      ctx.fillStyle = '#243b4e';
      ctx.fillRect(wx, by + 2, 48, 56);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.fillRect(wx + 2, by + 4, 20, 48);
      // White vertical sun louver / window mullion
      ctx.fillStyle = '#ebe8e0';
      ctx.fillRect(wx + 23, by + 2, 3, 56);
    }
    // Horizontal concrete sun-shade ledge
    ctx.fillStyle = '#f8f7f3';
    ctx.fillRect(0, by + 64, 512, 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Photo-Accurate Holiday Forest Beach (竹南假日之森沙灘 — 依衛星圖＋兩張現場實拍完全還原!):
 *  Facing shore from the ocean (looking -Z):
 *   - RIGHT (+X, x = 2750..2842): Elevated coastal green-vine bluff (馬鞍藤綠坡) -> Weathered concrete retaining wall
 *     at y ≈ +12.5m -> Iconic White Terrace Complex & Cream-White Lookout Cabin with glass windows & timber side balcony!
 *     Fronted right on the beach by a 2-TIER STACKED WALL of 4-post flat-topped H-frame armor blocks!
 *   - LEFT (-X, x = 2680..2748, immediately left of white building from offshore):
 *     Open TREELESS elevated sandy beach entrance ramp climbing smoothly from the beach up to the EXACT SAME ~12.5m height
 *     as the white building! Fronted across the foot of the entrance by the thick row of flat-topped armor blocks!
 */
function createHolidayForestBeach() {
  const g = new THREE.Group();
  const centerX = 2750;
  const rand = mulberry32(88652);

  const whiteWallMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.48 });
  const weatheredWallMat = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.86 });
  const retainWallMat = new THREE.MeshStandardMaterial({ color: 0x9fa5a8, roughness: 0.9 });
  const whiteFacadeTex = createWhiteHallFacadeTex();
  whiteFacadeTex.repeat.set(1.6, 1);
  const whiteFacadeMat = new THREE.MeshStandardMaterial({ map: whiteFacadeTex, roughness: 0.44 });
  const roofDeckMat = new THREE.MeshStandardMaterial({ color: 0x6f757a, roughness: 0.85 });
  const roofUnitMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.65 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.78 });
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x868b88, roughness: 0.9 });
  const wetBlockMat = new THREE.MeshStandardMaterial({ color: 0x6b716e, roughness: 0.94 });
  const vineSlopeMat = new THREE.MeshStandardMaterial({ color: 0x457d36, roughness: 0.9 });
  const entrySandMat = new THREE.MeshStandardMaterial({ color: 0x9e9580, roughness: 0.94 });
  const bushMat1 = new THREE.MeshStandardMaterial({ color: 0x265432, roughness: 0.88 });
  const bushMat2 = new THREE.MeshStandardMaterial({ color: 0x1e472b, roughness: 0.9 });
  const driftWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.92 });
  const darkGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e3448, roughness: 0.16, metalness: 0.52 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.5 });

  // =========================================================================
  // 1. ELEVATED SANDY ENTRANCE RAMP (LEFT, TREELESS) + GREEN VINE SLOPE (RIGHT)
  // =========================================================================
  // Smooth high-res sandy ramp on the LEFT of the white building (x = 2684..2748), climbing from beach (+2.8m) up to +12.6m!
  const buildSlopedStrip = (x0, x1, zFront, zBack, yFront, yBack, mat) => {
    const segX = 12;
    const segZ = 10;
    const pos = [];
    const idx = [];
    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      const z = zFront + (zBack - zFront) * v;
      const s = v * v * (3 - 2 * v);
      const y = yFront + (yBack - yFront) * s;
      for (let ix = 0; ix <= segX; ix++) {
        const u = ix / segX;
        const x = x0 + (x1 - x0) * u;
        pos.push(x, y, z);
      }
    }
    const cols = segX + 1;
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * cols + ix;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  };

  // Left side (from sea): Open, treeless sandy entrance climbing up to the exact same +12.6m crest as the white building!
  const sandyEntranceRamp = buildSlopedStrip(2684, 2748, -628, -692, 2.5, 12.6, entrySandMat);
  const sandyTopPlateau = new THREE.Mesh(new THREE.BoxGeometry(64, 1.4, 28), entrySandMat);
  sandyTopPlateau.position.set(2716, 12.0, -705);
  g.add(sandyEntranceRamp, sandyTopPlateau);

  // Right side (from sea): Lush bright-green coastal vine slope (馬鞍藤綠坡) climbing behind the 2-tier armor blocks!
  const greenVineSlope = buildSlopedStrip(2748, 2844, -634, -680, 3.2, 11.4, vineSlopeMat);
  g.add(greenVineSlope);

  // =========================================================================
  // 2. ELEVATED CONCRETE RETAINING WALL + ICONIC WHITE BUILDING & LOOKOUT CABIN (Photo 1!)
  // =========================================================================
  const hallX = 2794;
  const hallZ = -696;
  const terraceY = 12.6; // Exact same elevated height as the top of the sandy entrance ramp!

  const hall = new THREE.Group();
  hall.position.set(hallX, terraceY, hallZ);
  hall.rotation.y = -0.10;

  // Weathered white/grey concrete retaining bluff wall & parapet supporting the high terrace (Photo 1!)
  const retainMain = new THREE.Mesh(new THREE.BoxGeometry(88, 6.2, 42), retainWallMat);
  retainMain.position.set(0, -1.6, 1.5);
  const retainParapet = new THREE.Mesh(new THREE.BoxGeometry(90, 2.2, 2.4), weatheredWallMat);
  retainParapet.position.set(0, 2.1, 21.6);
  // Concrete buttress slab peeking out halfway down the green vine slope (visible in Photo 1!)
  const slopeButtress = new THREE.Mesh(new THREE.BoxGeometry(22, 3.6, 5.5), retainWallMat);
  slopeButtress.position.set(16, -3.8, 25.5);
  // Thin vertical concrete utility pole on top of the right retaining terrace (visible in Photo 1!)
  const utilPole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 7.5, 6), weatheredWallMat);
  utilPole.position.set(18, 6.2, 19.5);
  hall.add(retainMain, retainParapet, slopeButtress, utilPole);

  // Main stepped white terrace deck & recessed slate-grey rooftop deck (Photo 1 satellite + side elevation!)
  const hMats = [whiteWallMat, whiteWallMat, whiteWallMat, whiteWallMat, whiteFacadeMat, whiteFacadeMat];
  const hBase = new THREE.Mesh(new THREE.BoxGeometry(64, 5.2, 34), hMats);
  hBase.position.set(2, 2.6, -2);
  const roofRecess = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 22), roofDeckMat);
  roofRecess.position.set(6, 5.35, -3);
  const roofWestSlab = new THREE.Mesh(new THREE.BoxGeometry(18, 1.6, 35), whiteWallMat);
  roofWestSlab.position.set(-22, 5.9, -2);
  const roofFrontParapet = new THREE.Mesh(new THREE.BoxGeometry(65, 1.5, 2.8), whiteWallMat);
  roofFrontParapet.position.set(2, 5.9, 14.2);
  hall.add(hBase, roofRecess, roofWestSlab, roofFrontParapet);

  // Signature Photo 1 Cream-White Elevated Lookout Cabin perched right atop the terrace!
  // Features overhanging flat white roof, panoramic corner dark-glass windows & warm wooden side balcony railing!
  const cabin = new THREE.Group();
  cabin.position.set(-14, 6.4, 7.5);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(16.5, 4.4, 12.5), whiteWallMat);
  cabBody.position.y = 2.2;
  // Wide corner panoramic windows facing seaward (+Z) and north (-X)
  const cabFrontWin = new THREE.Mesh(new THREE.BoxGeometry(12.8, 2.2, 0.5), darkGlassMat);
  cabFrontWin.position.set(0.8, 2.6, 6.18);
  const cabSideWin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 7.4), darkGlassMat);
  cabSideWin.position.set(-8.15, 2.6, 1.4);
  // Crisp thin overhanging flat white roof slab with subtle fascia
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.65, 15.2), whiteWallMat);
  cabRoof.position.y = 4.65;
  // Cantilevered warm wooden balcony deck & vertical timber railing on the sea/north edge (exact Photo 1 detail!)
  const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.35, 4.2), timberMat);
  balcFloor.position.set(-3.2, 0.35, 7.8);
  const balcFrontRail = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.35, 0.25), timberMat);
  balcFrontRail.position.set(-3.2, 1.15, 9.75);
  const balcSideRail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.35, 4.2), timberMat);
  balcSideRail.position.set(-8.85, 1.15, 7.8);
  cabin.add(cabBody, cabFrontWin, cabSideWin, cabRoof, balcFloor, balcFrontRail, balcSideRail);
  hall.add(cabin);

  // Rooftop HVAC units in recessed terrace deck
  for (let ai = 0; ai < 3; ai++) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 2.6), roofUnitMat);
    hvac.position.set(4 + ai * 7.5, 6.2, -5);
    hall.add(hvac);
  }
  g.add(hall);

  // =========================================================================
  // 3. DENSE COASTAL FOREST ON FLANKS & BEHIND BLUFF — ZERO TREES ON ENTRANCE!
  // =========================================================================
  const bushGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const bushCount = 110;
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat1, bushCount);
  const bDummy = new THREE.Object3D();
  let bi = 0;
  for (let i = 0; i < 190 && bi < bushCount; i++) {
    const bx = centerX - 165 + rand() * 340;
    // STRICTLY NO TREES/BUSHES on the open sandy entrance slope (x = 2680..2750, z > -718)!
    if (bx >= 2678 && bx <= 2750) continue;
    // Also keep the bright-green vine slope & front of white building clear, lush bushes on right/south flank & rear!
    const inFrontOfHall = bx > 2748 && bx < 2844;
    const bz = inFrontOfHall
      ? -722 - rand() * 34 // Thick canopy directly behind the white building
      : -658 - rand() * 58; // Lush coastal bushes along far north & far south flanks (right edge of Photo 1!)
    const by = evalZhunanWorldHeight(bx, bz);
    const sx = 4.2 + rand() * 5.6;
    const sy = 3.2 + rand() * 5.0;
    const sz = 4.2 + rand() * 5.4;
    bDummy.position.set(bx, by + sy * 0.42, bz);
    bDummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    bDummy.scale.set(sx, sy, sz);
    bDummy.updateMatrix();
    bushes.setMatrixAt(bi++, bDummy.matrix);
  }
  bushes.count = bi;
  bushes.instanceMatrix.needsUpdate = true;
  g.add(bushes);

  const pineGeo = new THREE.ConeGeometry(6.4, 21, 6);
  pineGeo.translate(0, 10.5, 0);
  const pines = new THREE.InstancedMesh(pineGeo, bushMat2, 70);
  let pi = 0;
  for (let i = 0; i < 130 && pi < 70; i++) {
    const px = centerX - 165 + rand() * 340;
    // Strictly ZERO pine trees on the sandy entrance (x = 2678..2752) or blocking the white building!
    if (px >= 2676 && px <= 2752) continue;
    const pz = -674 - rand() * 75;
    if (px > 2748 && px < 2844 && pz > -718) continue;
    const py = evalZhunanWorldHeight(px, pz);
    const sc = 0.72 + rand() * 0.75;
    bDummy.position.set(px, py - 1.0, pz);
    bDummy.rotation.set(0, rand() * Math.PI * 2, 0);
    bDummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
    bDummy.updateMatrix();
    pines.setMatrixAt(pi++, bDummy.matrix);
  }
  pines.count = pi;
  pines.instanceMatrix.needsUpdate = true;
  g.add(pines);

  // =========================================================================
  // 4. PHOTO 1 & PHOTO 2 ARMOR BLOCKS (消波塊):
  //    4A. 2-TIER STACKED H-FRAME WALL IN FRONT OF WHITE BUILDING & GREEN VINE SLOPE (Photo 1!)
  //    4B. ENTRANCE DOUBLE/TRIPLE-WIDE FLAT-TOPPED ROW AT FOOT OF SANDY RAMP (Photo 2!)
  // =========================================================================
  const armorGeo = createFlatTopArmorBlockGeometry();
  const dryBlocks = new THREE.InstancedMesh(armorGeo, blockMat, 220);
  const wetBlocks = new THREE.InstancedMesh(armorGeo, wetBlockMat, 120);
  const aDummy = new THREE.Object3D();
  let di = 0;
  let wi = 0;

  // 4A. 2-Tier Stacked Armor Block Wall right in front of the white building & green vine slope (x = 2746..2844, z = -633)!
  const wallX0 = 2746;
  const wallX1 = 2844;
  const wallZ = -633;
  const wallCount = Math.round((wallX1 - wallX0) / 2.45);
  for (let k = 0; k < wallCount && di < 216; k++) {
    const bx = wallX0 + k * 2.45;
    const bz = wallZ + Math.sin(k * 0.14) * 0.6;
    const groundY = evalZhunanWorldHeight(bx, bz);
    // Lower tier resting directly on the sandy beach
    aDummy.position.set(bx, groundY - 0.35, bz + 1.25);
    aDummy.rotation.set(0, (k % 2) * (Math.PI / 2) + (rand() - 0.5) * 0.06, 0);
    aDummy.scale.setScalar(1.0);
    aDummy.updateMatrix();
    dryBlocks.setMatrixAt(di++, aDummy.matrix);

    // Upper tier stacked directly behind/atop the lower tier (creates the exact Photo 1 two-level concrete wall!)
    aDummy.position.set(bx + 0.3, groundY + 1.75, bz - 1.0);
    aDummy.rotation.set(0, ((k + 1) % 2) * (Math.PI / 2) + (rand() - 0.5) * 0.05, 0);
    aDummy.scale.setScalar(1.02);
    aDummy.updateMatrix();
    dryBlocks.setMatrixAt(di++, aDummy.matrix);
  }

  // 4B. Iconic Entrance Armor Block Row across the foot of the sandy entrance ramp (Photo 2: x = 2682..2744, z = -618..-626!)
  // Leaves a clear walking passage at the left/north end (x < 2682) just like Photo 2!
  const entX0 = 2686;
  const entX1 = 2744;
  const entCount = Math.round((entX1 - entX0) / 2.4);
  for (let k = 0; k < entCount && di < 218; k++) {
    const bx = entX0 + k * 2.4;
    const bz = -623 - (k / entCount) * 5.0; // Gently angled along shoreline matching Photo 2!
    const groundY = evalZhunanWorldHeight(bx, bz);
    // Double-wide interlocking flat-topped bench rows
    for (let row = 0; row < 2 && di < 220; row++) {
      const rz = bz + row * 2.35;
      const ry = evalZhunanWorldHeight(bx, rz);
      aDummy.position.set(bx + row * 0.45, ry - 0.35, rz);
      aDummy.rotation.set((rand() - 0.5) * 0.04, row * 0.52 + (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.04);
      aDummy.scale.setScalar(0.98 + rand() * 0.08);
      aDummy.updateMatrix();
      dryBlocks.setMatrixAt(di++, aDummy.matrix);
    }
  }
  dryBlocks.count = di;
  dryBlocks.instanceMatrix.needsUpdate = true;
  g.add(dryBlocks);

  // 4C. Lower Seaward Foreshore Armor Block Segments at the waterline (Photo 1 satellite!)
  const foreshoreSegs = [
    { x0: 2620, z0: -606, x1: 2678, z1: -610 },
    { x0: 2744, z0: -612, x1: 2826, z1: -615 },
  ];
  for (const seg of foreshoreSegs) {
    const len = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
    const steps = Math.max(8, Math.round(len / 2.8));
    for (let k = 0; k < steps && wi < 120; k++) {
      const u = k / steps;
      const bx = seg.x0 + (seg.x1 - seg.x0) * u + (rand() - 0.5) * 0.9;
      const bz = seg.z0 + (seg.z1 - seg.z0) * u + (k % 2) * 2.2;
      const bh = Math.max(-0.4, evalZhunanWorldHeight(bx, bz));
      aDummy.position.set(bx, bh - 0.4, bz);
      aDummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      aDummy.scale.setScalar(0.95 + rand() * 0.18);
      aDummy.updateMatrix();
      wetBlocks.setMatrixAt(wi++, aDummy.matrix);
    }
  }
  wetBlocks.count = wi;
  wetBlocks.instanceMatrix.needsUpdate = true;
  g.add(wetBlocks);

  // =========================================================================
  // 5. BEACH DETAILS (DRIFTWOOD, SURFBOARDS, SURFERS SITTING ON BLOCKS & WALKERS AT ENTRANCE)
  // =========================================================================
  for (let li = 0; li < 5; li++) {
    const lx = 2844 + li * 4.5;
    const lz = -636 - rand() * 5;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 3.8 + rand() * 2.2, 6), driftWoodMat);
    log.position.set(lx, evalZhunanWorldHeight(lx, lz) + 0.14, lz);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (rand() - 0.5) * 0.8;
    g.add(log);
  }

  // Surfboards resting flat on the sand near the entrance blocks
  const boardSpecs = [
    { x: 2700, z: -616, len: 3.1, col: 0xf8fafc, fin: 0x0284c7, rot: 0.35 },
    { x: 2714, z: -632, len: 2.4, col: 0x4ade80, fin: 0x1e293b, rot: -0.25 },
    { x: 2722, z: -634, len: 2.5, col: 0x38bdf8, fin: 0x1e293b, rot: 0.18 },
  ];
  for (const bs of boardSpecs) {
    const bg = new THREE.Group();
    bg.position.set(bs.x, evalZhunanWorldHeight(bs.x, bs.z) + 0.12, bs.z);
    bg.rotation.y = bs.rot;
    const deck = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, bs.len, 4, 8),
      new THREE.MeshStandardMaterial({ color: bs.col, roughness: 0.35 }),
    );
    deck.rotation.x = Math.PI / 2;
    deck.scale.set(1.0, 1.0, 0.22);
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.24, 0.22),
      new THREE.MeshStandardMaterial({ color: bs.fin, roughness: 0.4 }),
    );
    fin.position.set(0, 0.14, bs.len * 0.42);
    bg.add(deck, fin);
    g.add(bg);
  }

  // Subtle surfers sitting on top of the flat-topped entrance blocks (Photo 2!)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.7 });
  const shirtColors = [0xf8fafc, 0x38bdf8, 0x1e293b, 0xf97316];
  for (let si = 0; si < 4; si++) {
    const sx = 2694 + si * 12;
    const sz = -623 - si * 1.1;
    const sy = evalZhunanWorldHeight(sx, sz) + 1.92;
    const person = new THREE.Group();
    person.position.set(sx, sy, sz);
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.26),
      new THREE.MeshStandardMaterial({ color: shirtColors[si % shirtColors.length], roughness: 0.75 }),
    );
    torso.position.y = 0.36;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), skinMat);
    head.position.y = 0.84;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }),
    );
    legs.position.set(0, -0.18, 0.22);
    person.add(torso, head, legs);
    g.add(person);
  }

  return g;
}

function createGreenTowerTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Classic Taiwan Enercon coastal wind turbine: crisp white upper mast -> 4 stepped olive/lime green bands at base!
  ctx.fillStyle = '#f2f3ee';
  ctx.fillRect(0, 0, 64, 512);
  ctx.fillStyle = '#c9d49a'; // Pale mint-cream transition band
  ctx.fillRect(0, 345, 64, 42);
  ctx.fillStyle = '#9db55e'; // Light lime-green band
  ctx.fillRect(0, 387, 64, 40);
  ctx.fillStyle = '#75933d'; // Mid olive-meadow green band
  ctx.fillRect(0, 427, 64, 42);
  ctx.fillStyle = '#536e28'; // Deep olive-green base band
  ctx.fillRect(0, 469, 64, 43);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSheetPileTex(baseHex, ribHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = ribHex;
    ctx.fillRect(x, 0, 3, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 3, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Photo-Accurate Longfeng Harbor South Wind Turbine & Coastal Camper Bluff Spot
 * (從海上看龍鳳漁港右邊那隻綠底漸層大風機 ＋ 生鏽鋼板樁土台 ＋ 海岸露營車／餐車秘境停放區!)
 */
function createLongfengSouthTurbineSpot() {
  const g = new THREE.Group();
  const turbX = 2165;
  const turbZ = -652;
  const baseSandY = evalZhunanWorldHeight(turbX, turbZ);
  const rand = mulberry32(88677);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.38, metalness: 0.12 });
  const redTipMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.45 });
  const oliveDoorMat = new THREE.MeshStandardMaterial({ color: 0x647d34, roughness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.5 });
  const rustPileTex = createSheetPileTex('#6e3b23', '#422010');
  rustPileTex.repeat.set(9, 1);
  const rustPileMat = new THREE.MeshStandardMaterial({ map: rustPileTex, roughness: 0.92, metalness: 0.22 });
  const palePileTex = createSheetPileTex('#c9c5ba', '#9a968b');
  palePileTex.repeat.set(9, 1);
  const palePileMat = new THREE.MeshStandardMaterial({ map: palePileTex, roughness: 0.88 });
  const moundGrassMat = new THREE.MeshStandardMaterial({ color: 0x4b6e32, roughness: 0.92 });
  const bluffEarthMat = new THREE.MeshStandardMaterial({ color: 0x9b886c, roughness: 0.94 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a7f7c, roughness: 0.94 });
  const blockMat = new THREE.MeshStandardMaterial({ color: 0x9fa4a1, roughness: 0.9 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x264f2d, roughness: 0.88 });
  const darkGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.45 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.9 });
  const redVanMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const darkCarMat = new THREE.MeshStandardMaterial({ color: 0x272b30, roughness: 0.45 });
  const orangeBoardMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.32 });

  // =========================================================================
  // 1. RAISED RUST-BROWN SHEET-PILE MOUND FOUNDATION + RIPRAP ROCKS & BLOCKS
  // =========================================================================
  const moundTopY = Math.max(baseSandY + 4.4, 7.6);
  const moundGroup = new THREE.Group();
  moundGroup.position.set(turbX, 0, turbZ);

  // Curved vertical rust-brown corrugated steel sheet-pile wall encircling the turbine plinth
  const pileWall = new THREE.Mesh(new THREE.CylinderGeometry(13.8, 14.2, moundTopY + 1.5, 22, 1, false), rustPileMat);
  pileWall.scale.set(1.22, 1.0, 0.88);
  pileWall.position.y = (moundTopY - 1.5) * 0.5;
  // Grassy top cap & overhanging vine lip around the sheet-pile mound
  const moundTop = new THREE.Mesh(new THREE.CylinderGeometry(14.0, 14.2, 0.9, 22), moundGrassMat);
  moundTop.scale.set(1.22, 1.0, 0.88);
  moundTop.position.y = moundTopY + 0.15;
  moundGroup.add(pileWall, moundTop);

  // Protective apron of weathered concrete blocks & grey coastal boulders piled in front of the sheet-pile base!
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 48);
  const rDummy = new THREE.Object3D();
  for (let ri = 0; ri < 48; ri++) {
    const rx = (rand() - 0.42) * 42;
    const rz = 10.5 + rand() * 8.5;
    const ry = evalZhunanWorldHeight(turbX + rx, turbZ + rz);
    rDummy.position.set(rx, ry + 0.25 + rand() * 0.7, rz);
    rDummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rDummy.scale.set(0.75 + rand() * 0.85, 0.55 + rand() * 0.6, 0.75 + rand() * 0.85);
    rDummy.updateMatrix();
    rocks.setMatrixAt(ri, rDummy.matrix);
  }
  rocks.instanceMatrix.needsUpdate = true;
  moundGroup.add(rocks);
  // Scattered square concrete blocks directly along the seaward sheet-pile toe (matches photo right-bottom!)
  for (let bi = 0; bi < 14; bi++) {
    const bx = -16 + bi * 2.9 + (rand() - 0.5) * 0.8;
    const bz = 12.2 + (bi % 2) * 2.2;
    const block = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 1.9), blockMat);
    block.position.set(bx, evalZhunanWorldHeight(turbX + bx, turbZ + bz) + 0.75, bz);
    block.rotation.y = (rand() - 0.5) * 0.5;
    moundGroup.add(block);
  }
  g.add(moundGroup);

  // =========================================================================
  // 2. ICONIC GREEN-GRADIENT COASTAL WIND TURBINE (綠白漸層底座風機 + 旋轉登塔鐵梯!)
  // =========================================================================
  const towerH = 80;
  const bladeLen = 39;
  const turbGroup = new THREE.Group();
  turbGroup.position.set(turbX, moundTopY + 0.4, turbZ);

  const greenTowerMat = new THREE.MeshStandardMaterial({ map: createGreenTowerTex(), roughness: 0.4, metalness: 0.1 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 3.65, towerH, 16), greenTowerMat);
  tower.position.y = towerH * 0.5;
  // Olive-green entry transformer housing box + recessed upper hatch on the green lower tower (exact photo detail!)
  const entryBox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.2, 2.6), oliveDoorMat);
  entryBox.position.set(-3.3, 5.2, 1.6);
  const upperHatch = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.7), oliveDoorMat);
  upperHatch.position.set(0.8, 17.5, 3.2);
  // Wrap-around diagonal steel access stairs climbing from the grassy mound up to the olive entry door!
  const stairCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.4, 0.2, 2.5),
    new THREE.Vector3(1.2, 1.7, 3.9),
    new THREE.Vector3(-1.4, 3.2, 3.7),
    new THREE.Vector3(-3.0, 4.3, 2.4),
  ]);
  const stairMesh = new THREE.Mesh(new THREE.TubeGeometry(stairCurve, 14, 0.26, 6, false), steelMat);
  // Streamlined Enercon egg-shaped nacelle + 3-blade rotor facing local -X
  const nacelle = new THREE.Mesh(new THREE.SphereGeometry(3.8, 14, 10), whiteMat);
  nacelle.scale.set(1.65, 0.92, 0.92);
  nacelle.position.set(1.0, towerH + 1.2, 0);

  const rotor = new THREE.Group();
  rotor.position.set(-4.6, towerH + 1.2, 0);
  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.8, 12), whiteMat);
  noseCone.rotation.z = Math.PI / 2;
  noseCone.position.x = -1.6;
  rotor.add(noseCone);
  for (let b = 0; b < 3; b++) {
    const arm = new THREE.Group();
    arm.rotation.x = (b * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, bladeLen, 2.4), whiteMat);
    blade.position.y = bladeLen * 0.5;
    blade.rotation.y = 0.16;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.4, 1.6), redTipMat);
    tip.position.y = bladeLen - 2.6;
    arm.add(blade, tip);
    rotor.add(arm);
  }
  const head = new THREE.Group();
  head.add(nacelle, rotor);
  turbGroup.add(tower, entryBox, upperHatch, stairMesh, head);
  g.add(turbGroup);

  // =========================================================================
  // 3. TWO-TONE SHEET-PILE BLUFF + PARKED CAMPER VANS, FOOD TRUCK & SURF CARS (Photo Left!)
  // =========================================================================
  // Left of the turbine (toward Longfeng Harbor, x = 2042..2148): two-tone sheet-pile revetment + coastal bluff road
  const bluffY = Math.max(evalZhunanWorldHeight(2095, -650) + 2.8, 6.2);
  // Rust-brown sheet-pile section directly adjacent to the turbine (x = 2096..2148)
  const wallRust = new THREE.Mesh(new THREE.BoxGeometry(52, 3.6, 1.4), rustPileMat);
  wallRust.position.set(2122, bluffY - 2.4, -636);
  // Pale weathered light-grey sheet-pile section further left (x = 2038..2096) — exact photo transition!
  const wallPale = new THREE.Mesh(new THREE.BoxGeometry(58, 3.4, 1.4), palePileMat);
  wallPale.position.set(2067, bluffY - 2.4, -636);
  // Eroded sandy-earth bluff terrace & coastal dirt road on top
  const bluffSlope = new THREE.Mesh(new THREE.BoxGeometry(114, 3.2, 16), bluffEarthMat);
  bluffSlope.position.set(2095, bluffY - 1.5, -645);
  g.add(wallRust, wallPale, bluffSlope);

  // Lush coastal sea-hibiscus hedge directly behind the parked camper vans & cars (exact photo backdrop!)
  const hedgeGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const hedge = new THREE.InstancedMesh(hedgeGeo, bushMat, 28);
  for (let hi = 0; hi < 28; hi++) {
    const hx = 2035 + hi * 4.5 + (rand() - 0.5) * 2.0;
    const hz = -658 - rand() * 10;
    const sy = 3.2 + rand() * 3.0;
    rDummy.position.set(hx, bluffY + sy * 0.35, hz);
    rDummy.rotation.set(0, rand() * 6, 0);
    rDummy.scale.set(3.8 + rand() * 2.8, sy, 3.5 + rand() * 2.4);
    rDummy.updateMatrix();
    hedge.setMatrixAt(hi, rDummy.matrix);
  }
  hedge.instanceMatrix.needsUpdate = true;
  g.add(hedge);

  // 3A. Detailed Pearl-White Tesla Model X parked right beside the green-gradient wind turbine,
  //     facing straight out toward the ocean (+Z) with BOTH iconic double-hinged Falcon Wing doors wide open!
  const modelX = new THREE.Group();
  modelX.position.set(2138, bluffY + 0.05, -645.2);
  // Subtle scale-up (1.25x) so the Falcon Wing silhouette reads crisply from offshore
  const mxScale = 1.25;
  modelX.scale.setScalar(mxScale);

  const teslaWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.20, metalness: 0.22 });
  const teslaTrimMat = new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.52, metalness: 0.28 });
  const teslaSeatMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.65, metalness: 0.04 });
  const teslaRimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.26, metalness: 0.78 });
  const teslaAlloyMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.22, metalness: 0.85 });
  const teslaCaliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.35 });
  const teslaHeadlightMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const teslaTaillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const teslaScreenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Lower battery-pack floor + matte-black rocker sills & lower aero splitter (natively facing +Z = ocean!)
  const mxFloor = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 4.78), teslaTrimMat);
  mxFloor.position.set(0, 0.44, 0);
  const mxFrontBody = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.64, 2.22), teslaWhiteMat);
  mxFrontBody.position.set(0, 0.76, 1.32);
  // Rear quarter body (leaving the middle Falcon Wing doorway z = -1.12..+0.24 genuinely open!)
  const mxRearBody = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.68, 1.38), teslaWhiteMat);
  mxRearBody.position.set(0, 0.78, -1.78);
  // Sculpted lower rocker door sills under the open Falcon Wing doorways
  for (const side of [-1, 1]) {
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 4.66), teslaTrimMat);
    sill.position.set(side * 0.98, 0.42, 0);
    // Sleek black wheel-arch flare trims
    for (const wz of [-1.48, 1.52]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 6, 14, Math.PI), teslaTrimMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(side * 1.01, 0.42, wz);
      modelX.add(arch);
    }
    // Aerodynamic white side mirrors on black stalks + flush chrome front door handles
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.08), teslaTrimMat);
    stalk.position.set(side * 1.04, 1.12, 0.96);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.14), teslaWhiteMat);
    mirrorCap.position.set(side * 1.14, 1.15, 0.94);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.18), teslaAlloyMat);
    handle.position.set(side * 1.02, 0.94, 0.38);
    // Sculpted A-pillar & C-pillar framing the panoramic glass
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.12), teslaTrimMat);
    aPillar.position.set(side * 0.86, 1.36, 0.86);
    aPillar.rotation.x = 0.56;
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.16), teslaWhiteMat);
    cPillar.position.set(side * 0.88, 1.34, -1.42);
    cPillar.rotation.x = -0.44;
    modelX.add(sill, stalk, mirrorCap, handle, aPillar, cPillar);
  }

  // Smooth, pebble-rounded Tesla Model X front nose, fenders & curved aerodynamic hood (+Z)
  const mxNoseDome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), teslaWhiteMat);
  mxNoseDome.scale.set(1.00, 0.42, 1.24);
  mxNoseDome.position.set(0, 0.78, 1.44);
  // Rounded wrap-around lower front bumper curving smoothly into the front wheel arches
  const mxFrontBumper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.96, 0.99, 0.30, 20, 1, false, -Math.PI * 0.5, Math.PI),
    teslaWhiteMat
  );
  mxFrontBumper.scale.set(1.01, 1.0, 0.56);
  mxFrontBumper.position.set(0, 0.57, 2.04);
  // Curved front chin splitter & lower radiator air intake tucked neatly under the rounded nose
  const mxSplitter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.97, 0.07, 20, 1, false, -Math.PI * 0.5, Math.PI),
    teslaTrimMat
  );
  mxSplitter.scale.set(1.00, 1.0, 0.55);
  mxSplitter.position.set(0, 0.41, 2.06);
  const mxIntake = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.08), teslaTrimMat);
  mxIntake.position.set(0, 0.54, 2.57);
  // Chrome Tesla "T" emblem resting flush on the rounded nose tip
  const mxTTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.03), teslaAlloyMat);
  mxTTop.position.set(0, 0.90, 2.63);
  mxTTop.rotation.x = 0.24;
  const mxTStem = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.03), teslaAlloyMat);
  mxTStem.position.set(0, 0.85, 2.64);
  mxTStem.rotation.x = 0.24;
  // Slim swept LED headlights + glowing white DRL brows + vertical aero fog vents wrapping around the rounded nose (+Z)
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.08), teslaHeadlightMat);
    hl.position.set(side * 0.64, 0.90, 2.42);
    hl.rotation.y = -side * 0.38;
    hl.rotation.x = 0.14;
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.05), teslaHeadlightMat);
    drl.position.set(side * 0.65, 0.95, 2.42);
    drl.rotation.y = -side * 0.38;
    drl.rotation.x = 0.14;
    const fogVent = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.18, 0.06), teslaTrimMat);
    fogVent.position.set(side * 0.74, 0.60, 2.44);
    fogVent.rotation.y = -side * 0.42;
    modelX.add(hl, drl, fogVent);
  }

  // Rear fascia (-Z): glowing LED taillight bar, chrome trunk garnish, active matte-black wing spoiler & diffuser
  const mxTailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.10, 0.08), teslaTaillightMat);
  mxTailBar.position.set(0, 1.04, -2.47);
  const mxTailChrome = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.09), teslaAlloyMat);
  mxTailChrome.position.set(0, 1.09, -2.47);
  const mxSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.05, 0.22), teslaTrimMat);
  mxSpoiler.position.set(0, 1.24, -2.40);
  mxSpoiler.rotation.x = -0.14;
  const mxDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.20, 0.14), teslaTrimMat);
  mxDiffuser.position.set(0, 0.48, -2.44);

  // Iconic "Big Sky" Panoramic Windshield, Roof Center Spine & Sloped Fastback Rear Glass
  const mxWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 1.44), darkGlassMat);
  mxWindshield.position.set(0, 1.38, 0.82);
  mxWindshield.rotation.x = 0.44;
  const mxRoofSpine = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 1.72), darkGlassMat);
  mxRoofSpine.position.set(0, 1.68, -0.36);
  const mxRearHatch = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.56, 1.26), darkGlassMat);
  mxRearHatch.position.set(0, 1.38, -1.58);
  mxRearHatch.rotation.x = -0.38;

  // Open Interior Cabin (visible through the open Falcon Wing doors!):
  // Dark dashboard, glowing 17" center touchscreen, front & 2nd-row sculptural white Tesla pedestal seats!
  const mxDash = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.28, 0.56), teslaTrimMat);
  mxDash.position.set(0, 1.02, 0.88);
  const mxScreen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.04), teslaScreenMat);
  mxScreen.position.set(0, 1.12, 0.62);
  for (const sx of [-0.46, 0.46]) {
    // Front seats
    const fSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.22), teslaSeatMat);
    fSeat.position.set(sx, 1.06, 0.18);
    fSeat.rotation.x = -0.16;
    // 2nd-row white sculptural pedestal seats (clearly visible through open Falcon Wing doors!)
    const rBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.48), teslaSeatMat);
    rBase.position.set(sx, 0.72, -0.68);
    const rBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.60, 0.18), teslaSeatMat);
    rBack.position.set(sx, 1.04, -0.88);
    rBack.rotation.x = -0.18;
    modelX.add(fSeat, rBase, rBack);
  }

  // 4 Detailed 22" Tesla Turbine Aero Wheels + Red Performance Brake Calipers
  for (const side of [-1, 1]) {
    for (const wz of [-1.48, 1.52]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.29, 14), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(side * 0.98, 0.40, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.30, 12), teslaRimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(side * 0.98, 0.40, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.31, 8), teslaAlloyMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(side * 0.98, 0.40, wz);
      // Red brake caliper peeking behind the spokes
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.10), teslaCaliperMat);
      cal.position.set(side * 0.94, 0.42, wz + 0.14);
      modelX.add(tire, rim, hub, cal);
    }
  }

  // Iconic Detailed Double-Hinged Open Falcon Wing Doors (left = -1, right = +1)
  for (const side of [-1, 1]) {
    const fwGroup = new THREE.Group();
    fwGroup.position.set(side * 0.36, 1.68, -0.45);
    // Upper roof-hinged panoramic glass wing panel angled UP & OUT (~48°)
    const upperPivot = new THREE.Group();
    upperPivot.rotation.z = side * 0.84;
    const upperFrame = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.06, 1.38), teslaWhiteMat);
    upperFrame.position.set(side * 0.47, 0.025, 0);
    const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 1.18), darkGlassMat);
    upperGlass.position.set(side * 0.46, 0.01, 0);
    const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.03, 1.34), teslaTrimMat);
    upperTrim.position.set(side * 0.46, -0.02, 0);
    upperPivot.add(upperFrame, upperGlass, upperTrim);

    // Second articulated outer hinge + lower door panel (tinted window + white lower door + red safety edge reflector!)
    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(side * 0.92, 0, 0);
    lowerPivot.rotation.z = -side * 0.56;
    const doorWin = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.065, 1.32), darkGlassMat);
    doorWin.position.set(side * 0.27, 0, 0);
    const doorBelt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 1.34), teslaAlloyMat);
    doorBelt.position.set(side * 0.54, 0.01, 0);
    const doorSkin = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 1.36), teslaWhiteMat);
    doorSkin.position.set(side * 0.87, 0.01, 0);
    const doorInner = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 1.28), teslaTrimMat);
    doorInner.position.set(side * 0.86, -0.04, 0);
    const doorReflector = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.14), teslaTaillightMat);
    doorReflector.position.set(side * 1.18, -0.02, -0.58);
    lowerPivot.add(doorWin, doorBelt, doorSkin, doorInner, doorReflector);
    upperPivot.add(lowerPivot);

    fwGroup.add(upperPivot);
    modelX.add(fwGroup);
  }

  modelX.add(
    mxFloor,
    mxFrontBody,
    mxRearBody,
    mxNoseDome,
    mxFrontBumper,
    mxSplitter,
    mxIntake,
    mxTTop,
    mxTStem,
    mxTailBar,
    mxTailChrome,
    mxSpoiler,
    mxDiffuser,
    mxWindshield,
    mxRoofSpine,
    mxRearHatch,
    mxDash,
    mxScreen
  );
  g.add(modelX);

  // 3B. Detailed White VW T3 (Vanagon) parked slightly north (-X = left when viewed from the sea) of the Model X,
  //     facing the wind turbine (+X), with its REAR TAILGATE lifted wide open (-X)!
  const vwT3 = new THREE.Group();
  vwT3.position.set(2127.5, bluffY + 0.05, -646.0);
  vwT3.scale.setScalar(mxScale);

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.82 });
  const t3BlackMat = new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.68, metalness: 0.15 });
  const t3InteriorMat = new THREE.MeshStandardMaterial({ color: 0x262e36, roughness: 0.85 });
  const t3AmberMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const t3HeadlightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

  // Crisp angular 1980s VW T3 body (natively facing +X = wind turbine, open rear cargo bay at -X)
  // Left & right side walls + front bulkhead + floor + flat boxy roof so the open rear cargo bay is genuinely hollow!
  const t3Floor = new THREE.Mesh(new THREE.BoxGeometry(4.46, 0.26, 1.82), t3BlackMat);
  t3Floor.position.set(0, 0.44, 0);
  const t3LowerFront = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.78, 1.84), teslaWhiteMat);
  t3LowerFront.position.set(0.46, 0.84, 0);
  // Hollow rear side panels flanking the open tailgate bay (x = -2.24..-1.30)
  for (const sz of [-0.85, 0.85]) {
    const rearSideLow = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.14), teslaWhiteMat);
    rearSideLow.position.set(-1.76, 0.84, sz);
    const rearSideUp = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.72, 0.12), teslaWhiteMat);
    rearSideUp.position.set(-1.76, 1.56, sz);
    vwT3.add(rearSideLow, rearSideUp);
  }
  // Upper cabin sides (x = -1.30..+2.05) + crisp boxy T3 roof with rain gutter drip rail
  const t3UpperMid = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.72, 1.76), teslaWhiteMat);
  t3UpperMid.position.set(0.38, 1.56, 0);
  const t3Roof = new THREE.Mesh(new THREE.BoxGeometry(4.44, 0.14, 1.76), teslaWhiteMat);
  t3Roof.position.set(-0.02, 1.96, 0);
  const t3Gutter = new THREE.Mesh(new THREE.BoxGeometry(4.48, 0.04, 1.84), t3BlackMat);
  t3Gutter.position.set(-0.02, 1.90, 0);

  // Signature T3 horizontal body crease & black side rub-strip along both sides (±Z)
  for (const sz of [-0.93, 0.93]) {
    const rubStrip = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.08, 0.04), t3BlackMat);
    rubStrip.position.set(0.02, 0.82, sz);
    const slideTrack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.04, 0.03), t3BlackMat);
    slideTrack.position.set(-0.55, 1.16, sz);
    // Signature T3 D-pillar vertical black rear-engine cooling air vents!
    const airVent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.04), t3BlackMat);
    airVent.position.set(-2.02, 1.52, sz * 0.96);
    // Black side wing mirrors on front doors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), t3BlackMat);
    mirror.position.set(1.78, 1.44, sz * 1.12);
    vwT3.add(rubStrip, slideTrack, airVent, mirror);
  }

  // Gently raked flat T3 windshield (+X) + crisp rectangular side windows with black seals & white B/C/D pillars
  const t3Windshield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 1.62), darkGlassMat);
  t3Windshield.position.set(2.08, 1.56, 0);
  t3Windshield.rotation.z = 0.22;
  const t3SideGlass = new THREE.Mesh(new THREE.BoxGeometry(3.82, 0.56, 1.80), darkGlassMat);
  t3SideGlass.position.set(0.0, 1.56, 0);
  for (const px of [-1.45, -0.35, 0.72, 1.82]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 1.83), teslaWhiteMat);
    pil.position.set(px, 1.56, 0);
    vwT3.add(pil);
  }

  // Signature VW T3 Front Fascia (+X): full-width black upper grille + headlights + amber blinkers + lower radiator grille + VW emblem!
  const t3UpperGrille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 1.66), t3BlackMat);
  t3UpperGrille.position.set(2.25, 1.00, 0);
  const t3LowerGrille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 1.24), t3BlackMat);
  t3LowerGrille.position.set(2.25, 0.68, 0);
  for (const hz of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.26), t3HeadlightMat);
    hl.position.set(2.26, 1.00, hz);
    const blink = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.14), t3AmberMat);
    blink.position.set(2.26, 0.78, hz * 1.18);
    vwT3.add(hl, blink);
  }
  const vwBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14), chromeMat);
  vwBadge.rotation.z = Math.PI / 2;
  vwBadge.position.set(2.27, 1.00, 0);

  // Chunky black T3 front & rear bumpers with wrap-around end caps
  const t3FrontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 1.90), t3BlackMat);
  t3FrontBumper.position.set(2.30, 0.48, 0);
  const t3RearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 1.90), t3BlackMat);
  t3RearBumper.position.set(-2.28, 0.48, 0);

  // Vertical rectangular T3 rear taillights flanking the open tailgate (-X)
  for (const tz of [-0.82, 0.82]) {
    const tlRed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.14), teslaTaillightMat);
    tlRed.position.set(-2.24, 0.86, tz);
    const tlAmb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.14), t3AmberMat);
    tlAmb.position.set(-2.24, 1.05, tz);
    vwT3.add(tlRed, tlAmb);
  }

  // Visible dark rear cargo interior + foil/surf gear inside the open trunk!
  const t3CargoDeck = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 1.56), t3InteriorMat);
  t3CargoDeck.position.set(-1.72, 0.74, 0);
  const t3SeatBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 1.52), t3InteriorMat);
  t3SeatBack.position.set(-1.26, 1.24, 0);
  const t3GearBag = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.56), orangeBoardMat);
  t3GearBag.position.set(-1.68, 1.02, -0.28);
  vwT3.add(t3CargoDeck, t3SeatBack, t3GearBag);

  // OPEN REAR TAILGATE (後車箱門高高掀開!) hinged at top-rear roofline (x = -2.22, y = 1.90)
  const tailgatePivot = new THREE.Group();
  tailgatePivot.position.set(-2.22, 1.90, 0);
  tailgatePivot.rotation.z = -1.68; // Swings backward (-X) and slightly above horizontal (~96° open!)
  const tgFrame = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.32, 1.52), teslaWhiteMat);
  tgFrame.position.set(0, -0.66, 0);
  const tgGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 1.32), darkGlassMat);
  tgGlass.position.set(0, -0.34, 0);
  const tgTrim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.56), t3BlackMat);
  tgTrim.position.set(0, -0.96, 0);
  const tgInner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 1.42), t3InteriorMat);
  tgInner.position.set(0.05, -0.98, 0);
  tailgatePivot.add(tgFrame, tgGlass, tgTrim, tgInner);
  vwT3.add(tailgatePivot);

  // Twin black hydraulic gas struts supporting the open rear tailgate
  for (const sz of [-0.70, 0.70]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6), t3BlackMat);
    strut.position.set(-2.46, 1.66, sz);
    strut.rotation.z = -0.82;
    vwT3.add(strut);
  }

  // 4 VW T3 Wheels with metallic silver center caps
  for (const wx of [-1.28, 1.36]) {
    for (const wz of [-0.90, 0.90]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.25, 12), wheelMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(wx, 0.37, wz);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.27, 10), chromeMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(wx, 0.37, wz);
      vwT3.add(tire, rim);
    }
  }

  vwT3.add(
    t3Floor,
    t3LowerFront,
    t3UpperMid,
    t3Roof,
    t3Gutter,
    t3Windshield,
    t3SideGlass,
    t3UpperGrille,
    t3LowerGrille,
    vwBadge,
    t3FrontBumper,
    t3RearBumper
  );
  g.add(vwT3);

  return { group: g, rotor };
}

export function createZhunanCoastModule(scene, atmos, quality = 'high') {
  const root = new THREE.Group();
  root.visible = false;

  const geo = buildZhunanTerrainGeo();
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmos.uniforms, uShift:{value:0} },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vColor = color;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_COMMON_GLSL}
      uniform float uShift;
      varying vec3 vColor;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormal);
        float ndl = max(dot(N, uSunDir), 0.0);
        float grain = 0.94 + 0.12 * sin(vWorldPos.x * 0.09 + vWorldPos.z * 0.07);
        vec3 albedo = vColor * grain;
        // Damp sand at the waterline, dry grains higher on the berm.
        if (vWorldPos.y < 3.6 && vWorldPos.z > -700.0) {
          float flecks = fract(sin(dot(floor((vWorldPos.xz-vec2(uShift,0.0))*65.0),vec2(17.13,91.71)))*4312.7);
          float dry = smoothstep(0.05,1.45,vWorldPos.y);
          albedo = mix(vec3(0.113,0.085,0.054),vec3(0.31,0.247,0.16),dry)
            * (0.77+0.46*flecks)*grain;
        }
        vec3 ambient = mix(vec3(0.22, 0.25, 0.24), vec3(0.45, 0.56, 0.65), 0.5 + 0.5 * N.y);
        vec3 col = albedo * (ambient + uSunColor * ndl * 1.45);
        float dist = length(cameraPosition - vWorldPos);
        col = applyPacificHaze(col, dist);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const terrainMesh = new THREE.Mesh(geo, mat);
  root.add(terrainMesh);

  // Dense Casuarina windbreak forest (木麻黃防風林: 假日之森 -> 親子之森 -> 長青之森)
  const treeCount = quality === 'low' ? 350 : quality === 'mid' ? 750 : 1200;
  const treeGeo = new THREE.ConeGeometry(6.8, 20, 5);
  treeGeo.translate(0, 10, 0);
  const treeMat = new THREE.MeshLambertMaterial({ color: 0x1e4c2b });
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
  const rand = mulberry32(88637);
  const dummy = new THREE.Object3D();

  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < treeCount * 6) {
    attempts++;
    const x = START_X + rand() * ROUTE_LEN;
    // Skip right inside Longfeng Harbor basin
    if (Math.abs(x - 1800) < 190) continue;
    const zInland = 185 + Math.pow(rand(), 1.1) * 520;
    // Keep the open treeless Holiday Forest sandy entrance (x = 2678..2752), white hall & Longfeng south camper bluff open!
    if (x >= 2676 && x <= 2844 && zInland < 275) continue;
    if (x >= 2030 && x <= 2205 && zInland < 215) continue;
    const h = evalZhunanHeight(x, zInland);
    if (h < 3.8) continue;
    dummy.position.set(x, h - 1.5, -460 - zInland);
    const sc = 0.65 + rand() * 0.9;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.4), sc);
    dummy.rotation.y = rand() * Math.PI * 2;
    dummy.updateMatrix();
    trees.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  trees.count = placed;
  trees.instanceMatrix.needsUpdate = true;
  root.add(trees);

  // Iconic Longfeng Harbor + Rainbow Bridge & Holiday Forest surf beach
  root.add(createLongfengHarbor());
  root.add(createHolidayForestBeach());

  // Giant Spinning Wind Turbines!
  const rotors = [];
  // NREL 5 MW reference yaw rate (NREL/TP-500-38060). Ease in/out over ~1 s.
  const yawLimit = THREE.MathUtils.degToRad(0.3);
  let heading, yawRate = 0;
  function turnIntoWind(target, dt) {
    if (!Number.isFinite(target)) return;
    if (heading === undefined) heading = target;
    if (dt <= 0) return;
    const error = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
    const desired = Math.sign(error) * Math.min(yawLimit, Math.sqrt(2 * yawLimit * Math.abs(error)));
    const next = yawRate + THREE.MathUtils.clamp(desired - yawRate, -yawLimit * dt, yawLimit * dt);
    const step = (yawRate + next) * 0.5 * dt;
    if (Math.abs(error) < 1e-9 || (step * error > 0 && Math.abs(step) >= Math.abs(error))) {
      heading += error;
      yawRate = 0;
    } else {
      heading += step;
      yawRate = next;
    }
  }

  // Hero Photo-Accurate Green-Gradient Wind Turbine + Sheet-Pile Bluff + Camper Van Spot (right/south of Longfeng Harbor!)
  const lfSouthSpot = createLongfengSouthTurbineSpot();
  root.add(lfSouthSpot.group);
  rotors.push({ rotor: lfSouthSpot.rotor, speed: 1.0 });

  // 1. Onshore Zhunan Coastal Wind Turbines (一字排開的竹南岸邊大風車)
  for (let i = 0; i < 14; i++) {
    const tx = -400 + i * 440;
    if (Math.abs(tx - 1800) < 220) continue; // Keep clear of harbor entrance
    if (Math.abs(tx - 2200) < 160) continue; // Replaced by detailed photo-accurate green-gradient turbine at x = 2165
    if (Math.abs(tx - 2740) < 160) continue; // Keep Holiday Forest entrance & white hall clear of turbines
    const zInland = 230 + (i % 3) * 45;
    const h = evalZhunanHeight(tx, zInland);
    const turb = createWindTurbine(false, 78, 38);
    turb.group.position.set(tx, h - 1, -460 - zInland);
    turb.rotor.rotation.x = rand() * Math.PI * 2;
    root.add(turb.group);
    rotors.push({ rotor: turb.rotor, speed: 0.9 + rand() * 0.25 });
  }

  // 2. Formosa Offshore Wind Farm (海洋竹南離岸風力發電場 —矗立在台灣海峽外海的黃座白風車!)
  const offshoreCoords = [
    [350, 620], [1050, 680], [1750, 740], [2450, 650], [3150, 710], [3850, 660], [4550, 720], [5250, 680],
    [700, 1280], [1500, 1340], [2300, 1260], [3100, 1320], [3900, 1280], [4700, 1350],
  ];
  for (const [ox, oz] of offshoreCoords) {
    const turb = createWindTurbine(true, 108, 54);
    turb.group.position.set(ox, 0, oz);
    turb.rotor.rotation.x = rand() * Math.PI * 2;
    root.add(turb.group);
    rotors.push({ rotor: turb.rotor, speed: 0.72 + rand() * 0.2 });
  }

  scene.add(root);

  return {
    setVisible(v) {
      root.visible = !!v;
    },
    update(riderX, groundShift, dt, windSpeed, level=0, windTravelRad=0) {
      if (!root.visible) return;
      // Anchor to Earth frame (moves past moving water by groundShift)
      root.position.set(groundShift, -level, 0);
      mat.uniforms.uShift.value = groundShift;

      // Three.js positive Y rotation takes +X toward -Z. Face the hub upwind.
      turnIntoWind(-windTravelRad, dt);
      const omega = Math.max(0, windSpeed / 11.0);
      for (const item of rotors) {
        item.rotor.parent.rotation.y = heading ?? 0;
        item.rotor.rotation.x += item.speed * omega * dt;
      }
    },
  };
}
