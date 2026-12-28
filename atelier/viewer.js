import * as THREE from './vendor/three.module.js'
import { OrbitControls } from './vendor/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js'
import { palette } from './design.js'

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#0B0B0E");
  const addPanel = (color, intensity, position, size) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  };
  addPanel("#FFFFFF", 2.6, [7, 8, 6], [10, 10]);
  addPanel("#E2E8F0", 1.6, [-8, 3, 5], [12, 8]);
  addPanel("#FFFFFF", 2.4, [0, 7, -8], [14, 6]);
  addPanel("#2A2A30", 0.6, [0, -7, 0], [16, 16]);
  const renderTarget = pmrem.fromScene(envScene, 0.04);
  envScene.traverse((node) => {
    node.geometry?.dispose?.();
    node.material?.dispose?.();
  });
  pmrem.dispose();
  return renderTarget;
}

const TEXTURE_SIZE = 256;
const UV_SCALE = 2.6;

function buildPbrSetFromHeight(heightField, { normalStrength, mapMin, mapMax, roughMin, roughMax, repeat, anisotropy }) {
  const size = TEXTURE_SIZE;
  const normalData = new Uint8Array(size * size * 4);
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const idx = (x, y) => ((y + size) % size) * size + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const p = i * 4;
      const h = heightField[i];

      const tl = heightField[idx(x - 1, y - 1)];
      const t = heightField[idx(x, y - 1)];
      const tr = heightField[idx(x + 1, y - 1)];
      const l = heightField[idx(x - 1, y)];
      const r = heightField[idx(x + 1, y)];
      const bl = heightField[idx(x - 1, y + 1)];
      const b = heightField[idx(x, y + 1)];
      const br = heightField[idx(x + 1, y + 1)];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
      const len = Math.hypot(-dX, -dY, 1);

      normalData[p] = Math.round(((-dX / len) * 0.5 + 0.5) * 255);
      normalData[p + 1] = Math.round(((-dY / len) * 0.5 + 0.5) * 255);
      normalData[p + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      normalData[p + 3] = 255;

      const albedoVal = Math.round(mapMin + h * (mapMax - mapMin));
      albedoData[p] = albedoVal;
      albedoData[p + 1] = albedoVal;
      albedoData[p + 2] = albedoVal;
      albedoData[p + 3] = 255;

      const roughVal = Math.round(roughMax - h * (roughMax - roughMin));
      roughData[p] = roughVal;
      roughData[p + 1] = roughVal;
      roughData[p + 2] = roughVal;
      roughData[p + 3] = 255;
    }
  }

  const makeTex = (data, colorSpace) => {
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = colorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  return {
    map: makeTex(albedoData, THREE.SRGBColorSpace),
    normalMap: makeTex(normalData, THREE.NoColorSpace),
    roughnessMap: makeTex(roughData, THREE.NoColorSpace),
  };
}

function createMaterialTextureSets(renderer) {
  const size = TEXTURE_SIZE;
  const anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 1);
  const hash = (x, y, seed = 17) => {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
    return n - Math.floor(n);
  };

  // Structured Silk-Wool Satin Twill: crisp 45-deg 2/2 diagonal ribs + luminous warp highlights
  const premiumField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const twill = 0.5 + 0.5 * Math.sin(((x + y) / size) * Math.PI * 2 * 32);
      const warp = 0.5 + 0.5 * Math.sin((x / size) * Math.PI * 2 * 64);
      const grain = hash(x, y, 3) * 0.06;
      premiumField[y * size + x] = Math.min(1, Math.max(0, twill * 0.72 + warp * 0.22 + grain));
    }
  }

  // Heavy Dry Slub Cotton Canvas: coarse orthogonal plain weave + fiber slub irregularities
  const cottonField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 16;
      const v = (y / size) * 16;
      const cellX = Math.floor(u);
      const cellY = Math.floor(v);
      const fx = u - cellX;
      const fy = v - cellY;
      const warpOver = (cellX + cellY) % 2 === 0;
      const warpThread = Math.sin(fx * Math.PI) * (0.85 + 0.15 * hash(cellX, Math.floor(y / 32), 11));
      const weftThread = Math.sin(fy * Math.PI) * (0.85 + 0.15 * hash(Math.floor(x / 32), cellY, 29));
      const weave = warpOver ? Math.max(warpThread, weftThread * 0.42) : Math.max(weftThread, warpThread * 0.42);
      const fiberNoise = (hash(x, y, 7) - 0.5) * 0.18;
      cottonField[y * size + x] = Math.min(1, Math.max(0, weave * 0.88 + fiberNoise + 0.06));
    }
  }

  return {
    premium: buildPbrSetFromHeight(premiumField, {
      normalStrength: 1.15,
      mapMin: 242,
      mapMax: 255,
      roughMin: 74,
      roughMax: 118,
      repeat: 6.5,
      anisotropy,
    }),
    technical: buildPbrSetFromHeight(premiumField, {
      normalStrength: 0.8, mapMin: 241, mapMax: 254,
      roughMin: 192, roughMax: 222, repeat: 8, anisotropy,
    }),
    affordable: buildPbrSetFromHeight(cottonField, {
      normalStrength: 1.85,
      mapMin: 226,
      mapMax: 254,
      roughMin: 232,
      roughMax: 255,
      repeat: 5.2,
      anisotropy,
    }),
  };
}

function ensureGarmentUVs(node) {
  const geo = node.geometry;
  if (!geo || geo.attributes.uv || !geo.attributes.position) return;
  // Preserve smooth shading across crease seams before un-indexing for per-triangle planar UVs.
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (nonIndexed !== geo) {
    geo.dispose();
    node.geometry = nonIndexed;
  }
  const pos = nonIndexed.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    fn.crossVectors(ab, ac);
    const ax = Math.abs(fn.x);
    const ay = Math.abs(fn.y);
    const az = Math.abs(fn.z);
    for (let k = 0; k < 3; k++) {
      const vi = i + k;
      const vx = pos.getX(vi);
      const vy = pos.getY(vi);
      const vz = pos.getZ(vi);
      const ui = vi * 2;
      if (ay >= ax && ay >= az) {
        uvs[ui] = vx * UV_SCALE;
        uvs[ui + 1] = vz * UV_SCALE;
      } else if (ax >= az) {
        uvs[ui] = vz * UV_SCALE;
        uvs[ui + 1] = vy * UV_SCALE;
      } else {
        uvs[ui] = vx * UV_SCALE;
        uvs[ui + 1] = vy * UV_SCALE;
      }
    }
  }
  nonIndexed.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

function createRoundedRectShape(width, height, radius) {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createExtrudedFabricGeometry(shape, options) {
  const geo = new THREE.ExtrudeGeometry(shape, options);
  geo.deleteAttribute("uv");
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = norm ? Math.abs(norm.getX(i)) : 0;
    const ay = norm ? Math.abs(norm.getY(i)) : 0;
    const az = norm ? Math.abs(norm.getZ(i)) : 1;
    const ui = i * 2;
    if (ay >= ax && ay >= az) {
      uvs[ui] = x * UV_SCALE;
      uvs[ui + 1] = z * UV_SCALE;
    } else if (ax >= az) {
      uvs[ui] = z * UV_SCALE;
      uvs[ui + 1] = y * UV_SCALE;
    } else {
      uvs[ui] = x * UV_SCALE;
      uvs[ui + 1] = y * UV_SCALE;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function makeHardwareMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#B8BFC9"),
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.6,
  });
  mat.userData.styleRole = "hardware";
  return mat;
}

function attachProceduralDetails(model, materialSets) {
  
  const makePart = (geometry, role, name = "") => {
    const mat = role === "hardware" ? makeHardwareMaterial() : garmentMaterial(role, materialSets);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.userData.styleRole = role;
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Sculpted diagonal wrap-lapel placket + parallel metallic toggle clasps for Statement panel
  const statementGroup = new THREE.Group();
  statementGroup.name = "procedural-statement-panel";
  statementGroup.position.set(0.006, 1.408, 0.244);
  statementGroup.rotation.set(-0.20, 0.04, 0);

  const yokeShape = new THREE.Shape();
  yokeShape.moveTo(-0.072, 0.070);
  yokeShape.lineTo(-0.018, 0.076);
  yokeShape.lineTo(0.092, -0.022);
  yokeShape.lineTo(0.068, -0.062);
  yokeShape.lineTo(-0.052, 0.026);
  yokeShape.closePath();

  const yokeGeo = createExtrudedFabricGeometry(yokeShape, {
    depth: 0.0055,
    bevelEnabled: true,
    bevelThickness: 0.0022,
    bevelSize: 0.0025,
    bevelSegments: 2,
  });
  const yoke = makePart(yokeGeo, "direction");
  const claspGeoSlim = new THREE.BoxGeometry(0.056, 0.0045, 0.005);
  const claspUpper = makePart(claspGeoSlim, "hardware");
  claspUpper.position.set(0.016, 0.014, 0.009);
  claspUpper.rotation.z = -0.66;
  const claspLower = makePart(claspGeoSlim, "hardware");
  claspLower.position.set(0.026, -0.004, 0.009);
  claspLower.rotation.z = -0.66;
  const stud = makePart(new THREE.BoxGeometry(0.008, 0.008, 0.006), "hardware");
  stud.position.set(0.021, 0.005, 0.010);
  stud.rotation.z = -0.66;
  statementGroup.add(yoke, claspUpper, claspLower, stud);
  model.add(statementGroup);
}

function styleGarment(group, source, materialSets) {
  const colours = palette[source.palette];
  const premium = source.material === "premium";
  const setKey = source.material;
  const texSet = materialSets?.[setKey] || null;
  const details = source.details;
  const hasLayered = details.includes("layered");
  const hasStatement = details.includes("statement");
  
  const primaryCol = new THREE.Color(colours.primary);
  const secondaryCol = new THREE.Color(colours.secondary);
  if (secondaryCol.r + secondaryCol.g + secondaryCol.b < 0.25) {
    secondaryCol.offsetHSL(0, 0, 0.055);
  }
  const directionBlend = 0.38;
  const statementGroup = group.getObjectByName("procedural-statement-panel");
  if (statementGroup) statementGroup.visible = hasStatement;

  group.traverse((node) => {
    if (!node.isMesh) return;
    applyCut(node,source);
    const name = (node.name || "").toLowerCase();
    if (name.includes("garment_accent_05")) {
      node.visible = hasLayered;
      
    }
    if (name.includes("garment_accent_cap")) {
      node.visible = hasStatement;
    }
    const role = node.userData.styleRole || "primary";
    if (role === "mannequin" || role === "hardware") return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!material) return;
    let color;
    if (role === "accent") {
      color = secondaryCol;
    } else if (role === "layered_drape") {
      color = secondaryCol.clone().lerp(primaryCol, 0.35);
    } else if (role === "pocket_body") {
      color = primaryCol.clone().lerp(secondaryCol, 0.45);
    } else if (role === "direction") {
      const focalBlend = hasStatement ? Math.min(0.88, directionBlend + 0.22) : directionBlend;
      color = primaryCol.clone().lerp(secondaryCol, focalBlend);
    } else if (role === "primary_alt") {
      color = primaryCol.clone().offsetHSL(0, 0, -0.055);
    } else {
      color = primaryCol;
    }
    material.color?.copy(color);

    const mapsChanged = material.userData.appliedSet !== setKey;
    if (texSet && mapsChanged) {
      material.map = texSet.map;
      material.normalMap = texSet.normalMap;
      material.roughnessMap = texSet.roughnessMap;
      material.userData.appliedSet = setKey;
    }

    if (premium) {
      material.roughness = role === "accent" ? 0.78 : 0.92;
      material.metalness = role === "accent" ? 0.08 : role === "direction" ? 0.05 : 0.03;
      if ("sheen" in material) {
        material.sheen = role === "layered_drape" || (role === "direction" && hasStatement) ? 1.0 : 0.94;
        material.sheenRoughness = 0.18;
        material.sheenColor?.copy(color).lerp(new THREE.Color("#FFFDF9"), 0.72);
      }
      if ("clearcoat" in material) {
        material.clearcoat = role === "accent" ? 0.44 : 0.32;
        material.clearcoatRoughness = 0.24;
      }
      material.envMapIntensity = 1.45;
      material.normalScale?.set(0.42, 0.42);
    } else {
      material.roughness = 1.0;
      material.metalness = 0;
      if ("sheen" in material) {
        material.sheen = 0.04;
        material.sheenRoughness = 0.98;
        material.sheenColor?.copy(color).lerp(new THREE.Color("#D4CFC7"), 0.20);
      }
      if ("clearcoat" in material) {
        material.clearcoat = 0;
        material.clearcoatRoughness = 1.0;
      }
      material.envMapIntensity = 0.28;
      material.normalScale?.set(0.68, 0.68);
    }

    if (source.material === 'technical') {
      material.roughness = 0.61;
      material.clearcoat = 0.12;
      material.sheen = 0.46;
      material.envMapIntensity = 0.68;
      material.normalScale.set(0.26, 0.26);
    }
    if (mapsChanged) material.needsUpdate = true;
  });
}

function garmentMaterial(role = "primary", materialSets = null) {
  const defaultSet = materialSets?.premium || null;
  const material = new THREE.MeshPhysicalMaterial({
    color: "#d7d0c3",
    map: defaultSet?.map || null,
    normalMap: defaultSet?.normalMap || null,
    roughnessMap: defaultSet?.roughnessMap || null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.96,
    metalness: 0.13,
    sheen: 0.92,
    sheenRoughness: 0.20,
    sheenColor: new THREE.Color("#EFECE6"),
    clearcoat: 0.36,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });
  material.userData.styleRole = role;
  material.userData.appliedSet = defaultSet ? "premium" : null;
  return material;
}

function resolveStyleRole(node, material) {
  if (node.userData.styleRole) return node.userData.styleRole;
  const tag = `${node.name || ""} ${material?.name || ""}`.toLowerCase();
  if (tag.includes("mannequin")) return "mannequin";
  if (tag.includes("garment_primary_02")) return "primary_alt";
  if (tag.includes("garment_primary")) return "primary";
  if (tag.includes("garment_accent_05")) return "layered_drape";
  if (tag.includes("garment_accent")) return "accent";
  if (tag.includes("garment_direction")) return "direction";
  return "primary";
}

function toFabricPhysicalMaterial(rawMat, role, materialSets) {
  const defaultSet = materialSets?.premium || null;
  const mat = new THREE.MeshPhysicalMaterial({
    color: rawMat?.color ? rawMat.color.clone() : new THREE.Color("#d7d0c3"),
    map: defaultSet?.map || rawMat?.map || null,
    normalMap: defaultSet?.normalMap || rawMat?.normalMap || null,
    roughnessMap: defaultSet?.roughnessMap || rawMat?.roughnessMap || null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.96,
    metalness: 0.13,
    sheen: 0.92,
    sheenRoughness: 0.20,
    sheenColor: new THREE.Color("#EFECE6"),
    clearcoat: 0.36,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });
  mat.userData.styleRole = role;
  mat.userData.appliedSet = defaultSet ? "premium" : null;
  return mat;
}

function prepareGarmentModel(model, look, materialSets = null) {
  const { transform } = look;

  if (transform) {
    model.scale.setScalar(transform.scale);
    model.position.set(...transform.position);
    if (transform.rotation) model.rotation.set(...transform.rotation);
  }
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const rawMat = Array.isArray(node.material) ? node.material[0] : node.material;
    const role = resolveStyleRole(node, rawMat);
    node.userData.styleRole = role;
    if (role !== "mannequin") {
      ensureGarmentUVs(node);
      node.material = toFabricPhysicalMaterial(rawMat, role, materialSets);
    } else if (rawMat) {
      const mat = rawMat.clone();
      const tag = `${node.name || ""} ${rawMat.name || ""}`.toLowerCase();
      if (tag.includes("hair")) mat.side = THREE.DoubleSide;
      if ("envMapIntensity" in mat) mat.envMapIntensity = 0.65;
      node.material = mat;
    }
  });
  attachProceduralDetails(model, materialSets);

  model.updateMatrixWorld(true);
  return model;
}


// Keep the wearer and hardware fixed. Widen garment panels below the waist.
// Shorten the outer drape from its lower edge, leaving the shoulder seam anchored.
function applyCut(node, source) {
  if (!node.name.startsWith('garment_') || node.name.includes('cap')) return;
  const positions = node.geometry.attributes.position;
  if (node.name.includes('accent_03')) return;
  const key = source.silhouette + source.hem;
  if (node.userData.cut === key) return;
  node.userData.cut = key;
  const rest = node.userData.rest ??= positions.clone();
  const flare = { relaxed: 0, tailored: -0.16, oversized: 0.31 }[source.silhouette];
  const normals = node.geometry.attributes.normal;
  const smooth = node.userData.smooth ??= normals.clone();
  const normal = new THREE.Vector3();
  const short = node.name.includes('accent_05') && source.hem === 'short';
  for (let i = 0; i < rest.count; i++) {
    const y = rest.getY(i);
    const weight = THREE.MathUtils.smoothstep(y, 0.3, 1.1);
    const width = 1 + flare * (1 - weight);
    // Inverse transpose of the cut deformation preserves the original smooth normals across UV seams.
    const t = THREE.MathUtils.clamp((y - 0.3) / 0.8, 0, 1);
    const slope = -flare * 6 * t * (1-t) / 0.8;
    normal.fromBufferAttribute(smooth,i);
    normal.x /= width;
    normal.z /= width;
    normal.y -= slope * (rest.getX(i)*normal.x + rest.getZ(i)*normal.z);
    if (short && y < 1.15) normal.y /= 0.58;
    normal.normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
    positions.setXYZ(i, rest.getX(i)*width, short ? y + Math.max(0, 1.15-y)*0.42 : y, rest.getZ(i)*width);
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
  node.geometry.computeBoundingSphere();
}

export async function createViewer(host, onDrag) {
  const renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 80);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.65;
  controls.maxPolarAngle = Math.PI * .52;
  controls.addEventListener('start', onDrag);
  const env = createStudioEnvironment(renderer);
  scene.environment = env.texture;
  const materials = createMaterialTextureSets(renderer);
  function light(color,power,x,y,z) {
    const lamp = new THREE.DirectionalLight(color,power);
    lamp.position.set(x,y,z);
    scene.add(lamp);
    return lamp;
  }
  const key = light('#fff6e8', 2.1, 5,8,7);
  const fill = light('#cedaff', .82, -5,3,5);
  const rim = light('#ffe3c1', 2.8, -3,6,-5);
  light('#ffffff', 1.4, 6,5,-6);
  scene.add(new THREE.HemisphereLight('#e6e9fb','#1d1d23',.62));
  const gltf = await new GLTFLoader().loadAsync('./assets/look-01-hun.glb');
  const garment = prepareGarmentModel(gltf.scene, {transform:{scale:3.4,position:[0,-3.3,0]}},materials);
  scene.add(garment);
  host.replaceChildren(renderer.domElement);
  let view = 'front';
  let queued = false;
  function render() {
    if(queued) return;
    queued = true;
    requestAnimationFrame(()=>{
      queued = false;
      renderer.render(scene,camera);
    });
  }
  function angle(name) {
    view = name;
    const dist = Math.max(13.65, 8.25/camera.aspect);
    const [x,y,z] = {front:[.27,.035,.963],side:[1,.02,0],back:[0,.02,-1],detail:[.08,.06,.47]}[name];
    camera.position.set(dist*x,dist*y,dist*z);
    controls.target.set(0,name==='detail'?.72:0,0);
    controls.update();
    render();
  }
  function resize(){
    const {clientWidth:w, clientHeight:h} = host;
    if(!w || !h) return;
    if(camera.aspect===w/h && renderer.domElement.clientWidth===w && Math.round(w*renderer.getPixelRatio())===renderer.domElement.width) return;
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    if(view) angle(view);
    else render();
  }
  controls.addEventListener('start',()=>{view=null});
  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(host);
  resize();
  let applied = '';
  function update(design, stage){
    const keyString = JSON.stringify([design,stage]);
    if (keyString === applied) return;
    applied = keyString;
    key.color.set(stage?'#638eff':'#fff6e8');
    key.intensity = stage ? 3.2 : 2.1;
    rim.color.set(stage?'#b395ff':'#ffe3c1');
    fill.intensity = stage ? .18 : .82;
    renderer.toneMappingExposure = stage ? .62 : .94;
    styleGarment(garment,design,materials);
    render();
  }
  return {angle,update};
}
