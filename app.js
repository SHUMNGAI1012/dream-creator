import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "./vendor/examples/jsm/loaders/GLTFLoader.js";
import { DETAILS, DIRECTIONS, MATERIALS, PALETTES, SILHOUETTES, describeChanges, evaluateDesign, initialState, snapshotDesign } from "./engine.mjs";

THREE.Cache.enabled = true;

const STORAGE_KEY = "dream-creator-fashion-prototype-v1";
const MODEL_ASSETS = {
  // Set available to true only when a standalone mannequin GLB is paired with garment-only looks.
  avatar: { url: "./assets/avatar-optimized.glb", available: false, transform: { scale: 3.7, position: [0, -2.78, 0] } },
  looks: [
    {
      id: "look-01",
      label: "Look 01",
      url: "./assets/look-01-hun.glb",
      available: true,
      includesMannequin: true,
      transform: { scale: 3.4, position: [0, -2.78, 0], rotation: [0, 0, 0] },
      fallback: "Layered day look",
    },
  ],
};
const brief = {
  title: "Neo-traditional concept capsule",
  scenario: "Fictional prototype brief",
  audience: "Editorial stylists and costume designers balancing sculptural East Asian silhouettes with everyday movement",
  need: "Shape one cohesive layered concept look under a hard 100-unit prototype budget",
  budget: "100 prototype simulation units",
};
const prompts = [
  ["process", "The design process", "What part of shaping the look held your attention?"],
  ["constraints", "Working with constraints", "How did the fictional user and budget limit or clarify your choices?"],
  ["tradeoffs", "Making trade-offs", "Which trade-off did you decide to keep, change, or accept?"],
  ["revision", "Revising the design", "What changed when you returned to the studio after the review?"],
];

const clone = () => JSON.parse(JSON.stringify(initialState));
const safe = (value, set, fallback) => (Object.hasOwn(set, value) ? value : fallback);
const escapeHTML = (value = "") => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
function normalizeDetails(rawDetails) {
  if (!Array.isArray(rawDetails)) return [...initialState.details];
  const validSet = new Set(rawDetails.filter((key) => Object.hasOwn(DETAILS, key)));
  return Object.keys(DETAILS).filter((key) => validSet.has(key));
}
function normalizeReflections(raw = {}) {
  const clean = {};
  for (const [key] of prompts) {
    clean[key] = typeof raw?.[key] === "string" ? raw[key].slice(0, 280) : "";
  }
  return clean;
}
function normalize(source = {}) {
  const base = { ...clone(), ...source };
  return {
    ...base,
    direction: safe(base.direction, DIRECTIONS, initialState.direction),
    material: safe(base.material, MATERIALS, initialState.material),
    silhouette: safe(base.silhouette, SILHOUETTES, initialState.silhouette),
    palette: safe(base.palette, PALETTES, initialState.palette),
    details: normalizeDetails(base.details),
    reflections: normalizeReflections(base.reflections),
  };
}
function cleanSubmission(entry) {
  if (!entry || typeof entry !== "object") return null;
  const out = normalize(entry);
  out.preview = typeof entry.preview === "string" && entry.preview.startsWith("data:image/") ? entry.preview : "";
  return out;
}
function emptyState() {
  return {
    ...clone(),
    acceptedBrief: false,
    reviewVisited: false,
    activePanel: "brief",
    selectedLook: "look-01",
    maxStage: 0,
    saveUnavailable: false,
  };
}
function mapLegacyPanel(panel) {
  if (panel === "workbench" || panel === "studio") return "studio";
  if (panel === "reflection" || panel === "reflect") return "reflect";
  if (panel === "review") return "review";
  if (panel === "brief") return "brief";
  return null;
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 1) return emptyState();
    const normalized = normalize(saved);
    const submissions = Array.isArray(saved.submissions) ? saved.submissions.map(cleanSubmission).filter(Boolean) : [];
    const acceptedBrief = Boolean(saved.acceptedBrief || saved.briefAccepted || Number(saved.stage) > 0 || submissions.length);
    const reviewVisited = Boolean(saved.reviewVisited || saved.completed || saved.activePanel === "review");
    const latest = submissions.at(-1) || null;
    const canReflect = Boolean(latest && evaluateDesign(latest).canSubmit && reviewVisited);
    let activePanel = mapLegacyPanel(saved.activePanel) || (acceptedBrief ? "studio" : "brief");
    if (activePanel === "review" && !submissions.length) activePanel = acceptedBrief ? "studio" : "brief";
    if (activePanel === "reflect" && !canReflect) activePanel = submissions.length ? "review" : (acceptedBrief ? "studio" : "brief");
    return {
      ...emptyState(),
      ...normalized,
      submissions,
      acceptedBrief,
      reviewVisited,
      activePanel,
      selectedLook: MODEL_ASSETS.looks.some((item) => item.id === saved.selectedLook) ? saved.selectedLook : "look-01",
      maxStage: Math.max(Number(saved.maxStage || 0), Number(saved.stage || 0)),
    };
  } catch { return emptyState(); }
}
let state = loadState();
// A shared preview always opens on the collection without erasing saved work.
if (new URLSearchParams(location.search).has("preview")) {
  state.activePanel = "brief";
  window.history.replaceState(null, "", location.pathname + location.hash);
}
let toastTimer;
let activeViewer = null;
let reviewPreviewMode = "submitted";
let isSubmitting = false;
function persist() {
  state.updatedAt = new Date().toISOString();
  state.maxStage = Math.max(Number(state.maxStage || 0), state.acceptedBrief ? 1 : 0);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); state.saveUnavailable = false; return true; }
  catch {
    try {
      const slim = { ...state, submissions: state.submissions.map((item) => ({ ...item, preview: "" })) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      state.saveUnavailable = false;
      return true;
    } catch { state.saveUnavailable = true; return false; }
  }
}
function setState(patch, renderNow = true) { state = normalize({ ...state, ...patch }); persist(); if (renderNow) render(); }
function toast(message) { clearTimeout(toastTimer); document.querySelector(".toast")?.remove(); const element = document.createElement("div"); element.className = "toast"; element.setAttribute("role","status"); element.textContent = message; document.body.append(element); toastTimer = setTimeout(() => element.remove(), 2600); }
function design(source = state) { return { direction: source.direction, material: source.material, silhouette: source.silhouette, palette: source.palette, details: normalizeDetails(source.details) }; }
function sameDesign(first, second) { return JSON.stringify(design(first)) === JSON.stringify(design(second)); }
function latestSubmission() { return state.submissions.at(-1) || null; }
function latestCanReflect() { const latest = latestSubmission(); return Boolean(latest && evaluateDesign(latest).canSubmit && state.reviewVisited); }
function activeDesignSource() {
  if (state.activePanel === "review" && reviewPreviewMode === "submitted" && latestSubmission()) return latestSubmission();
  return state;
}
function reflectionGateReason(currentEvaluation = evaluateDesign(state)) {
  if (latestCanReflect()) return "Available in stage 04";
  if (latestSubmission()) {
    return evaluateDesign(latestSubmission()).canSubmit
      ? "Open 03 Review before entering reflection"
      : "Submit a revised concept within budget to open reflection";
  }
  return currentEvaluation.canSubmit ? "Submit your concept in review to open reflection" : "Bring cost within budget and submit a concept first";
}

function iconSVG(pathMarkup) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pathMarkup}</svg>`;
}
const lockIcon = iconSVG('<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>');
const checkIcon = iconSVG('<path d="M3.5 8.2 6.5 11.2 12.5 4.8"/>');

function lookPreviewFigure(source = state, { compact = false } = {}) {
  const item = design(source);
  const src = typeof source?.preview === "string" && source.preview.startsWith("data:image/")
    ? source.preview
    : `./assets/${item.palette}.webp`;
  const label = `${DIRECTIONS[item.direction].label} · ${SILHOUETTES[item.silhouette].label} (${MATERIALS[item.material].label})`;
  return `<figure class="look-snapshot ${compact ? "is-compact" : ""}">
    <img src="${escapeHTML(src)}" alt="${src.startsWith("data:") ? escapeHTML(label) + " 3D preview" : escapeHTML(PALETTES[item.palette].label) + " colour reference"}" loading="lazy" decoding="async" />
  </figure>`;
}

const VIEW_PRESETS = {
  front: new THREE.Vector3(5.8, 0.9, 16.0),
  side: new THREE.Vector3(16.8, 0.9, 0),
  back: new THREE.Vector3(0, 0.9, -16.8),
  detail: new THREE.Vector3(2.4, 0.95, 6.2),
};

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

function disposeViewer() {
  if (!activeViewer) return;
  clearTimeout(activeViewer.loadTimeout);
  cancelAnimationFrame(activeViewer.frameId);
  activeViewer.resizeObserver?.disconnect();
  activeViewer.controls?.dispose();
  activeViewer.scene?.traverse((node) => {
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.filter(Boolean).forEach((material) => material.dispose?.());
  });
  activeViewer.envRT?.dispose?.();
  if (activeViewer.materialSets) {
    Object.values(activeViewer.materialSets).forEach((set) => {
      set?.map?.dispose?.();
      set?.normalMap?.dispose?.();
      set?.roughnessMap?.dispose?.();
    });
  }
  activeViewer.renderer?.dispose();
  activeViewer = null;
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
  if (model.getObjectByName("procedural-utility-pockets")) return;
  const makePart = (geometry, role, name = "") => {
    const mat = role === "hardware" ? makeHardwareMaterial() : garmentMaterial(role, materialSets);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.userData.styleRole = role;
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Twin modular front-hip cargo pouches + waist utility buckle mounted flush on garment_primary_01
  const pocketGroup = new THREE.Group();
  pocketGroup.name = "procedural-utility-pockets";

  const bodyShape = createRoundedRectShape(0.092, 0.112, 0.012);
  const bodyGeo = createExtrudedFabricGeometry(bodyShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  const flapShape = createRoundedRectShape(0.098, 0.038, 0.008);
  const flapGeo = createExtrudedFabricGeometry(flapShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  const strapGeo = createExtrudedFabricGeometry(createRoundedRectShape(0.016, 0.052, 0.002), { depth: 0.012, bevelEnabled: false });
  const claspGeo = new THREE.BoxGeometry(0.024, 0.013, 0.008);
  const dRingGeo = new THREE.TorusGeometry(0.014, 0.0032, 8, 20);

  [-1, 1].forEach((side) => {
    const pouch = new THREE.Group();
    pouch.position.set(side * 0.175, 0.975, 0.226);
    pouch.rotation.set(0.04, side * 0.34, 0);

    const body = makePart(bodyGeo, "pocket_body");
    pouch.add(body);

    const flap = makePart(flapGeo, "accent");
    flap.position.set(0, 0.042, 0.004);
    flap.rotation.x = 0.14;
    pouch.add(flap);

    [-0.026, 0.026].forEach((sx) => {
      const strap = makePart(strapGeo, "accent");
      strap.position.set(sx, 0.064, -0.004);
      pouch.add(strap);
    });

    const clasp = makePart(claspGeo, "hardware");
    clasp.position.set(0, 0.028, 0.048);
    pouch.add(clasp);

    if (side === 1) {
      const dRing = makePart(dRingGeo, "hardware");
      dRing.position.set(0.024, -0.068, 0.020);
      pouch.add(dRing);
    }
    pocketGroup.add(pouch);
  });

  const waistClasp = new THREE.Group();
  waistClasp.position.set(0, 1.045, 0.276);
  const housing = makePart(new THREE.BoxGeometry(0.068, 0.032, 0.014), "accent");
  const cobraBar = makePart(new THREE.BoxGeometry(0.044, 0.020, 0.018), "hardware");
  waistClasp.add(housing, cobraBar);
  pocketGroup.add(waistClasp);
  model.add(pocketGroup);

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

function styleGarment(group, source = activeDesignSource(), materialSets = activeViewer?.materialSets) {
  const palette = PALETTES[source.palette];
  const premium = source.material === "premium";
  const setKey = premium ? "premium" : "affordable";
  const texSet = materialSets?.[setKey] || null;
  const details = normalizeDetails(source.details);
  const hasLayered = details.includes("layered");
  const hasStatement = details.includes("statement");
  const hasPockets = details.includes("pockets");
  const primaryCol = new THREE.Color(palette.primary);
  const secondaryCol = new THREE.Color(palette.secondary);
  if (secondaryCol.r + secondaryCol.g + secondaryCol.b < 0.25) {
    secondaryCol.offsetHSL(0, 0, 0.055);
  }
  const directionBlend = source.direction === "expressive" ? 0.58 : source.direction === "utility" ? 0.36 : 0.16;
  if (group.userData.baseScale) {
    const base = group.userData.baseScale;
    const sx = source.silhouette === "tailored" ? 0.94 : source.silhouette === "oversized" ? 1.07 : 1.0;
    const sz = source.silhouette === "tailored" ? 0.95 : source.silhouette === "oversized" ? 1.06 : 1.0;
    group.scale.set(base * sx, base, base * sz);
  }
  const pocketsGroup = group.getObjectByName("procedural-utility-pockets");
  if (pocketsGroup) pocketsGroup.visible = hasPockets;
  const statementGroup = group.getObjectByName("procedural-statement-panel");
  if (statementGroup) statementGroup.visible = hasStatement;

  group.traverse((node) => {
    if (!node.isMesh) return;
    const name = (node.name || "").toLowerCase();
    if (name.includes("garment_accent_05")) {
      node.visible = hasLayered;
      node.scale.set(source.silhouette === "oversized" ? 1.06 : source.silhouette === "tailored" ? 0.94 : 1, 1, 1);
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

function styledMesh(geometry, role) {
  const mesh = new THREE.Mesh(geometry, garmentMaterial(role));
  mesh.userData.styleRole = role;
  return mesh;
}

function makeMannequinPlaceholder() {
  const mannequin = new THREE.Group(); mannequin.name = "temporary-mannequin-placeholder";
  const skin = new THREE.MeshStandardMaterial({ color: "#cfc8bc", roughness: 0.9, metalness: 0 });
  const base = new THREE.MeshStandardMaterial({ color: "#9e968a", roughness: 0.82, metalness: 0 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 16), skin); head.position.y = 3.92; mannequin.add(head);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.52, 16), skin); neck.position.y = 3.38; mannequin.add(neck);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.86, 1.9, 8, 16), base); torso.scale.x = 1.15; torso.position.y = 1.65; mannequin.add(torso);
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.6, 6, 12), skin); arm.position.set(side * 1.2, 1.85, 0); arm.rotation.z = side * -0.09; mannequin.add(arm);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.05, 6, 12), base); leg.position.set(side * 0.4, -1.1, 0); mannequin.add(leg);
  });
  return mannequin;
}

function makeGarmentPlaceholder(lookId) {
  const group = new THREE.Group();
  const width = state.silhouette === "oversized" ? 3.5 : state.silhouette === "tailored" ? 2.45 : 2.9;
  group.name = `temporary-${lookId}-garment-placeholder`;
  const torso = styledMesh(new THREE.BoxGeometry(width, 2.65, 0.72), "primary");
  torso.position.y = 1.25; group.add(torso);
  const shoulder = styledMesh(new THREE.CylinderGeometry(width * 0.42, width * 0.49, 0.85, 4), "primary");
  shoulder.rotation.z = Math.PI / 4; shoulder.rotation.y = Math.PI / 4; shoulder.position.y = 2.8; group.add(shoulder);
  [-1, 1].forEach((side) => {
    const sleeve = styledMesh(new THREE.BoxGeometry(0.84, 1.85, 0.72), "primary");
    sleeve.position.set(side * (width / 2 + 0.35), 1.9, 0); sleeve.rotation.z = side * -0.35; group.add(sleeve);
    const leg = styledMesh(new THREE.BoxGeometry(0.83, 2.65, 0.68), "accent");
    leg.position.set(side * 0.55, -1.35, 0); leg.rotation.z = side * -0.06; group.add(leg);
  });
  const collar = styledMesh(new THREE.TorusGeometry(0.52, 0.11, 10, 24), "accent");
  collar.rotation.x = Math.PI / 2; collar.position.set(0, 2.62, 0.38); group.add(collar);
  if (lookId === "look-01") {
    const hem = styledMesh(new THREE.BoxGeometry(width * 0.98, 0.62, 0.78), "accent");
    hem.position.set(0, 0.03, 0); group.add(hem);
  }
  if (lookId === "look-02") {
    const panel = styledMesh(new THREE.BoxGeometry(width * 0.78, 0.7, 0.08), "direction");
    panel.position.set(0, 1.8, 0.42); panel.rotation.z = -0.12; group.add(panel);
  }
  if (lookId === "look-03") {
    [-1, 1].forEach((side) => {
      const pocket = styledMesh(new THREE.BoxGeometry(0.62, 0.47, 0.08), "accent");
      pocket.position.set(side * (width * 0.26), 0.8, 0.42); group.add(pocket);
    });
  }
  styleGarment(group);
  return group;
}

async function loadModelOrPlaceholder(loader, asset, makePlaceholder, viewerRecord) {
  try {
    if (!asset.available) return { temporary: true };
    const gltf = await loader.loadAsync(asset.url);
    if (activeViewer !== viewerRecord) return null;
    return { model: gltf.scene, temporary: false };
  } catch {
    return { temporary: true };
  }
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
  model.userData.baseScale = transform?.scale ?? 1;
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
  styleGarment(model, activeDesignSource(), materialSets);
  model.updateMatrixWorld(true);
  return model;
}

function prepareMannequinModel(model) {
  const { scale, position } = MODEL_ASSETS.avatar.transform;
  model.name = "mannequin-glb";
  model.scale.setScalar(scale);
  model.position.set(...position);
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  model.updateMatrixWorld(true);
  return model;
}

function replaceSceneObject(parent, previous, replacement) {
  parent.remove(previous);
  previous.traverse((node) => {
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.filter(Boolean).forEach((material) => material.dispose?.());
  });
  parent.add(replacement);
}

function setViewerLoading(viewerRecord, loading) {
  if (!viewerRecord?.viewport) return;
  const indicator = viewerRecord.viewport.querySelector("[data-viewer-loading]");
  if (indicator) indicator.hidden = !loading;
  viewerRecord.viewport.setAttribute("aria-busy", String(loading));
  viewerRecord.host?.setAttribute("data-loading", String(loading));
}

function computeMeshBounds(root) {
  const box = new THREE.Box3();
  if (!root || !root.visible) return box;
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!node.isMesh || !node.visible || !node.geometry) return;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    if (!node.geometry.boundingBox || node.geometry.boundingBox.isEmpty()) return;
    const meshBox = node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld);
    box.union(meshBox);
  });
  return box;
}

function frameViewerSubject(viewerRecord, { applyPose = false } = {}) {
  if (!viewerRecord?.camera || !viewerRecord?.controls) return;
  const box = new THREE.Box3();
  const mannequinBox = computeMeshBounds(viewerRecord.mannequin);
  if (!mannequinBox.isEmpty()) box.union(mannequinBox);
  const activeGarment = viewerRecord.garments?.get(viewerRecord.selectedLook);
  const garmentBox = computeMeshBounds(activeGarment);
  if (!garmentBox.isEmpty()) box.union(garmentBox);
  if (box.isEmpty()) return;

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0.1) return;

  const targetY = Math.max(0.0, Math.min(1.2, center.y));
  const fovRad = THREE.MathUtils.degToRad(viewerRecord.camera.fov || 34);
  const aspect = Math.max(0.55, viewerRecord.camera.aspect || 1);
  const isPlate = viewerRecord.viewport?.classList.contains("is-plate-mode");
  const fitHeight = size.y / (isPlate ? 0.82 : 0.78);
  const distV = fitHeight / (2 * Math.tan(fovRad / 2));
  const distH = (Math.max(size.x, size.z, 2.2) / 0.72) / (2 * Math.tan(fovRad / 2) * aspect);
  const dist = Math.max(9.5, Math.min(25, Math.max(distV, distH)));
  const frontZ = dist * 0.94;
  const frontX = dist * 0.34;
  const eyeY = targetY + 0.35;

  const detailTargetY = targetY + 0.18;
  const detailDist = Math.max(5.2, dist * 0.42);
  viewerRecord.presets = {
    front: new THREE.Vector3(frontX, eyeY, frontZ),
    side: new THREE.Vector3(dist, eyeY, 0),
    back: new THREE.Vector3(0, eyeY, -dist),
    detail: new THREE.Vector3(detailDist * 0.24, detailTargetY + 0.22, detailDist * 0.95),
  };
  viewerRecord.targetY = targetY;
  viewerRecord.detailTargetY = detailTargetY;

  if (applyPose) {
    const activeView = viewerRecord.activeView || "front";
    viewerRecord.controls.target.set(0, activeView === "detail" ? detailTargetY : targetY, 0);
    viewerRecord.camera.position.copy(viewerRecord.presets[activeView] || viewerRecord.presets.front);
    viewerRecord.controls.update();
  }
}

async function hydrateFutureAssets(viewerRecord) {
  const loader = new GLTFLoader();
  setViewerLoading(viewerRecord, true);
  try {
    const mannequinPromise = MODEL_ASSETS.avatar.available
      ? loadModelOrPlaceholder(loader, MODEL_ASSETS.avatar, makeMannequinPlaceholder, viewerRecord)
      : Promise.resolve(null);
    const garmentPromises = MODEL_ASSETS.looks.map(async (look) => {
      const loaded = await loadModelOrPlaceholder(loader, look, () => makeGarmentPlaceholder(look.id), viewerRecord);
      if (!loaded || activeViewer !== viewerRecord || loaded.temporary) return;
      const garment = prepareGarmentModel(loaded.model, look, viewerRecord.materialSets);
      garment.name = `${look.id}-glb`;
      garment.visible = look.id === viewerRecord.selectedLook;
      replaceSceneObject(viewerRecord.scene, viewerRecord.garments.get(look.id), garment);
      viewerRecord.garments.set(look.id, garment);
      viewerRecord.temporaryLooks.delete(look.id);
      if (look.includesMannequin && look.id === viewerRecord.selectedLook && viewerRecord.mannequin) {
        viewerRecord.mannequin.visible = false;
        viewerRecord.host?.setAttribute("data-mannequin-source", "unified-glb");
      }
      if (look.id === viewerRecord.selectedLook) switchGarmentLook(look.id, { persistSelection: false });
    });
    const mannequin = await mannequinPromise;
    if (mannequin && activeViewer === viewerRecord && !mannequin.temporary) {
      const model = prepareMannequinModel(mannequin.model);
      replaceSceneObject(viewerRecord.scene, viewerRecord.mannequin, model);
      viewerRecord.mannequin = model;
      viewerRecord.temporaryMannequin = false;
      viewerRecord.host?.setAttribute("data-mannequin-source", "avatar-glb");
    }
    await Promise.all(garmentPromises);
  } finally {
    if (activeViewer === viewerRecord) {
      clearTimeout(viewerRecord.loadTimeout);
      setViewerLoading(viewerRecord, false);
      switchGarmentLook(viewerRecord.selectedLook, { persistSelection: false });
      frameViewerSubject(viewerRecord, { applyPose: true });
      viewerRecord.renderer?.render(viewerRecord.scene, viewerRecord.camera);
    }
  }
}

function switchGarmentLook(lookId, { persistSelection = true } = {}) {
  if (!activeViewer?.garments?.has(lookId)) return;
  activeViewer.garments.forEach((garment, id) => { garment.visible = id === lookId; });
  activeViewer.selectedLook = lookId; styleGarment(activeViewer.garments.get(lookId), activeDesignSource());
  activeViewer.host?.setAttribute("data-active-look", lookId);
  document.querySelectorAll("[data-look]").forEach((button) => {
    const selected = button.dataset.look === lookId;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("is-selected", selected);
  });
  const selected = MODEL_ASSETS.looks.find((look) => look.id === lookId);
  const temporary = activeViewer.temporaryLooks?.has(lookId);
  if (activeViewer.mannequin) {
    const useUnified = Boolean(selected?.includesMannequin && !temporary);
    activeViewer.mannequin.visible = !useUnified;
    if (useUnified) activeViewer.host?.setAttribute("data-mannequin-source", "unified-glb");
  }
  const assetLabel = activeViewer.viewport?.querySelector("[data-viewer-asset-label]");
  if (assetLabel) assetLabel.textContent = selected.label;
  const status = activeViewer.viewport?.querySelector("[data-viewer-status]");
  if (status) status.textContent = `${selected.label} selected${temporary ? " · temporary garment placeholder" : " · garment asset loaded"}`;
  activeViewer.renderer?.render(activeViewer.scene, activeViewer.camera);
  if (persistSelection) { state = { ...state, selectedLook: lookId }; persist(); }
}

function sync3DViewer() {
  if (!activeViewer) return;
  const lookId = activeViewer.garments.has(state.selectedLook) ? state.selectedLook : MODEL_ASSETS.looks[0].id;
  switchGarmentLook(lookId, { persistSelection: false });
  activeViewer.resize?.();
}

function showReference() {
  viewerFailed = true;
  disposeViewer();
  const viewport = document.querySelector(".viewer-viewport");
  if (!viewport) return;
  viewport.setAttribute("aria-busy","false");
  viewport.setAttribute("aria-label","Static garment reference");
  viewport.classList.add("is-reference");
  viewport.querySelector("[data-viewer-loading]").hidden = true;
  viewport.querySelector("[data-three-viewer]").innerHTML =
    '<img class="still-look" alt="Look 01 reference garment"><div class="still-note" role="status">Colour reference only <button type="button" data-retry-view>Retry 3D</button></div>';
  viewport.querySelector(".viewer-webgl img").src = "./assets/" + activeDesignSource().palette + ".webp";
  viewport.querySelector("[data-retry-view]").onclick = () => { viewerFailed = false; render(); };
}

function initialise3DViewer() {
  disposeViewer();
  const host = document.querySelector("[data-three-viewer]");
  if (!host) return;

  const status = document.querySelector("[data-viewer-status]");
  try {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#000000");
    scene.fog = new THREE.Fog("#000000", 22, 44);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { antialias: true, alpha:false });
    if (!context) return showReference();
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const software = info && /swiftshader|llvmpipe|software/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    const light = software || matchMedia("(max-width: 960px)").matches;
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      if (activeViewer?.renderer === renderer) showReference();
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, software ? (innerWidth > 960 ? 0.95 : 1.15) : light ? 1.4 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = !light;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(renderer.domElement);
    const envRT = light ? null : createStudioEnvironment(renderer);
    scene.environment = envRT?.texture || null;
    const materialSets = createMaterialTextureSets(renderer);
    const controls = new OrbitControls(camera, renderer.domElement);
    if (matchMedia("(pointer: coarse)").matches) renderer.domElement.style.touchAction = "pan-y";
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
    controls.minDistance = 4.0; controls.maxDistance = 26; controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 0.55, 0);
    const setActiveViewButton = (activeView) => {
      if (activeViewer) activeViewer.activeView = activeView;
      document.querySelectorAll(".viewer-views [data-viewer-action]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.viewerAction === activeView));
      });
      positionGlassLens(".viewer-views", ".viewer-tool[aria-pressed='true']", { animate: true });
    };
    const resetView = () => {
      const presets = activeViewer?.presets || VIEW_PRESETS;
      const targetY = activeViewer?.targetY ?? 0.55;
      camera.position.copy(presets.front);
      controls.target.set(0, targetY, 0);
      controls.autoRotate = false;
      document.querySelector("[data-viewer-action='orbit']")?.setAttribute("aria-pressed", "false");
      setActiveViewButton("front");
      controls.update();
    };
    resetView();
    scene.add(new THREE.HemisphereLight("#E8ECF2", "#1C1C22", 0.58));
    const key = new THREE.DirectionalLight("#FFFBF5", 2.05);
    key.position.set(5.8, 8.6, 6.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 26;
    key.shadow.camera.left = -4.5;
    key.shadow.camera.right = 4.5;
    key.shadow.camera.top = 5.5;
    key.shadow.camera.bottom = -4.5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 2.5;
    scene.add(key);
    const fill = new THREE.DirectionalLight("#D6E0EE", 0.72);
    fill.position.set(-6.8, 3.2, 5.4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight("#FFFFFF", 2.4);
    rim.position.set(-5.4, 6.4, -6.2);
    scene.add(rim);
    const rimBack = new THREE.DirectionalLight("#DCE2EC", 1.55);
    rimBack.position.set(5.6, 4.4, -5.8);
    scene.add(rimBack);
    const mannequin = makeMannequinPlaceholder(); scene.add(mannequin);
    const garments = new Map();
    const temporaryLooks = new Set();
    MODEL_ASSETS.looks.forEach((look) => {
      const garment = makeGarmentPlaceholder(look.id);
      garment.visible = look.id === state.selectedLook;
      garments.set(look.id, garment);
      temporaryLooks.add(look.id);
      scene.add(garment);
    });
    // Damping requests another frame only while the camera is moving.
    const renderFrame = () => {
      if (activeViewer?.renderer !== renderer || activeViewer.frameId != null || document.hidden) return;
      activeViewer.frameId = requestAnimationFrame(() => {
        if (activeViewer?.renderer !== renderer) return;
        activeViewer.frameId = null;
        controls.update();
        renderer.render(scene, camera);
        if (controls.autoRotate) renderFrame();
      });
    };
    controls.addEventListener("change",renderFrame);
    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (activeViewer) frameViewerSubject(activeViewer, { applyPose: !activeViewer.userInteracted });
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(() => requestAnimationFrame(resize)); resizeObserver.observe(host);
    host.setAttribute("data-mannequin-source", "temporary-placeholder");
    const viewport = host.closest(".viewer-viewport");
    activeViewer = { scene, camera, renderer, controls, envRT, materialSets, resizeObserver, resize, frameId: null, host, viewport, mannequin, temporaryMannequin: true, garments, temporaryLooks, selectedLook: state.selectedLook, presets: { ...VIEW_PRESETS }, targetY: 0.55, detailTargetY: 0.73, activeView: "front", userInteracted: false };
    controls.addEventListener("start", () => { if (activeViewer) activeViewer.userInteracted = true;
      controls.autoRotate = false;
      document.querySelector("[data-viewer-action='orbit']")?.setAttribute("aria-pressed","false"); });
    activeViewer.redraw = renderFrame;
    resize();
    renderFrame();
    switchGarmentLook(state.selectedLook, { persistSelection: false });
    const record = activeViewer;
    record.loadTimeout = setTimeout(() => {
      if (activeViewer === record && record.temporaryLooks.size) showReference();
    }, 18000);
    hydrateFutureAssets(record).then(() => {
      if (activeViewer === record && record.temporaryLooks.has(record.selectedLook)) showReference();
    }).catch(() => { if (activeViewer === record) showReference(); });
    document.querySelectorAll("[data-viewer-action]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.viewerAction;
      if (action === "orbit") { controls.autoRotate = !controls.autoRotate; renderFrame(); button.setAttribute("aria-pressed", String(controls.autoRotate)); status.textContent = controls.autoRotate ? "Auto orbit on. Drag to take control." : "Drag to orbit. Scroll or pinch to zoom."; }
      if (action === "zoom-in") { camera.position.lerp(controls.target, 0.16); controls.update(); }
      if (action === "zoom-out") { camera.position.sub(controls.target).multiplyScalar(1.18).add(controls.target); controls.update(); }
      if (action === "reset") { if (activeViewer) activeViewer.userInteracted = false; resetView(); status.textContent = "Front view restored"; }
      if (["front", "side", "back", "detail"].includes(action)) {
        const presets = activeViewer?.presets || VIEW_PRESETS;
        const targetY = action === "detail" ? (activeViewer?.detailTargetY ?? 0.73) : (activeViewer?.targetY ?? 0.55);
        controls.target.set(0, targetY, 0);
        camera.position.copy(presets[action]);
        controls.autoRotate = false;
        document.querySelector("[data-viewer-action='orbit']")?.setAttribute("aria-pressed", "false");
        setActiveViewButton(action);
        controls.update();
        status.textContent = `${action[0].toUpperCase()}${action.slice(1)} view selected`;
      }
    }));
  } catch (error) {
    console.warn("3D unavailable. Showing reference.", error);
    showReference();
  }
}
function chips(collection, field) { return Object.entries(collection).map(([key, item]) => `<button type="button" class="chip ${state[field] === key ? "is-selected" : ""}" data-action="choose" data-field="${field}" data-value="${key}" aria-pressed="${state[field] === key}">${escapeHTML(item.label)}</button>`).join(""); }
function details() { return Object.entries(DETAILS).map(([key, item]) => `<button type="button" class="chip ${state.details.includes(key) ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${state.details.includes(key)}">${escapeHTML(item.label)}</button>`).join(""); }
function signals(evaluation) { return { direction: evaluation.coherence >= 4 ? "Choices reinforce the direction" : evaluation.coherence >= 3 ? "Direction is present; refine focal detail" : "Choices pull in different directions", use: evaluation.practicality >= 4 ? "Supports everyday movement" : evaluation.practicality >= 3 ? "Some movement trade-offs" : "Movement needs another look" }; }
function contributors() { const list = [`${MATERIALS[state.material].label} (${MATERIALS[state.material].cost}u)`, `${SILHOUETTES[state.silhouette].label} (${SILHOUETTES[state.silhouette].cost}u)`]; list.push(state.details.length ? `${state.details.map((key) => DETAILS[key].label).join(" + ")} (${state.details.reduce((sum, key) => sum + DETAILS[key].cost, 0)}u)` : "No construction details (0u)"); return list.join(" · "); }
function budgetResolutionHint(evaluation) {
  if (evaluation.canSubmit) {
    const signal = signals(evaluation);
    return `${signal.direction} · ${signal.use}`;
  }
  const overBy = Math.abs(evaluation.remaining);
  if (state.material === "premium" && state.details.length) {
    return `Over by ${overBy}u — switch to Cotton blend (-18u) or remove a construction detail`;
  }
  if (state.material === "premium") {
    return `Over by ${overBy}u — switch to Cotton blend (-18u)`;
  }
  return `Over by ${overBy}u — remove one construction detail or choose a simpler silhouette`;
}

function meterBars(value, max = 5) {
  return `<span class="meter-bars" aria-label="${value} of ${max}">${Array.from({ length: max }, (_, idx) => `<i class="${idx < value ? "is-on" : ""}"></i>`).join("")}</span>`;
}
function costBreakdown(source = state) {
  const mat = MATERIALS[source.material].cost;
  const sil = SILHOUETTES[source.silhouette].cost;
  const det = (source.details || []).reduce((sum, key) => sum + (DETAILS[key]?.cost || 0), 0);
  const total = 42 + mat + sil + det;
  const scale = Math.max(100, total);
  return {
    base: 42, mat, sil, det, total, scale,
    gatePct: (100 / scale) * 100,
    segments: [
      { key: "base", label: "Base", cost: 42, pct: (42 / scale) * 100 },
      { key: "mat", label: "Fabric", cost: mat, pct: (mat / scale) * 100 },
      { key: "sil", label: "Fit", cost: sil, pct: (sil / scale) * 100 },
      { key: "det", label: "Details", cost: det, pct: (det / scale) * 100 },
    ],
  };
}
function segmentedBudgetBar(source = state) {
  const b = costBreakdown(source);
  const over = b.total > 100;
  const overPct = over ? 100 - b.gatePct : 0;
  return `<div class="seg-budget ${over ? "is-over" : ""}" aria-label="${b.total} of 100 prototype budget units used"><div class="seg-track">${b.segments.map((s) => `<span class="seg-part seg-${s.key}" style="width:${s.pct.toFixed(2)}%" title="${s.label}: ${s.cost}u"></span>`).join("")}${over ? `<span class="seg-overflow" style="left:${b.gatePct.toFixed(2)}%;width:${overPct.toFixed(2)}%" aria-hidden="true"></span>` : ""}<i class="seg-gate" style="left:${b.gatePct.toFixed(2)}%" aria-hidden="true"></i></div><div class="seg-legend"><span>Base <b>42</b></span><span>Fabric <b>${b.mat}</b></span><span>Fit <b>${b.sil}</b></span><span>Detail <b>${b.det}</b></span></div></div>`;
}

const briefMaterialNotes = {
  premium: "Satin twill · crisp sheen",
  affordable: "Matte canvas · dry weave",
};

const detailStructureNotes = {
  layered: "Asymmetric back drape cape",
  statement: "Sculpted headpiece + chest yoke",
  pockets: "Twin 3D hip pouches + hardware",
};

let liveBrief = false;
let lastEdit = null;
let toolIndex = 4;
let viewerFailed = false;

function referencePlate() {
  return `<div class="paper-model">
    <div class="folio" aria-hidden="true">01</div>
    <img alt="Look 01 in ${escapeHTML(PALETTES[state.palette].label)} — colour reference" src="./assets/${state.palette}.webp" fetchpriority="high">
  </div>`;
}
function displayLook() {
  return `<aside class="lookbook" data-tone="${state.palette}" aria-label="Look 01 colour study">
    <div class="look-stage">
      ${liveBrief ? viewer({plate:true}) : referencePlate()}
      <button type="button" class="inspect-look" data-action="view-3d" aria-pressed="${liveBrief}">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10"/></svg>
        ${liveBrief ? "Show reference" : "View in 3D"}
      </button>
      <div class="edition">${liveBrief ? "LIVE DESIGN" : "LOOK 01"}</div>
    </div>
    <div class="paper-colours">
      <span><small>Colour study</small><b>${escapeHTML(PALETTES[state.palette].label)}</b></span>
      <div class="colour-row" role="group" aria-label="Choose a colour">
      ${Object.entries(PALETTES).map(([key,p])=>`<button type="button" data-action="choose" data-field="palette" data-value="${key}" aria-label="${escapeHTML(p.label)}" title="${escapeHTML(p.label)}" aria-pressed="${key===state.palette}"><i style="--front:${p.primary};--back:${p.secondary}"></i></button>`).join("")}
      </div>
    </div>
  </aside>`;
}

function briefView() {
  const evaluation = evaluateDesign(state);
  const over = evaluation.remaining < 0;
  return `<section class="brief-stage" aria-label="Project brief and initial setup">
    ${displayLook()}
    <div class="brief-copy">
      <p class="eyebrow">The design brief</p>
      <h1>Neo-traditional<br><em>capsule</em></h1>
      <p class="brief-lead">Create a layered silhouette for an editorial shoot. Give the wearer room to move and stay within 100 units.</p>
      <details class="project-notes"><summary>View full brief</summary>
        <dl class="brief-facts">
          <div><dt>Target user</dt><dd>${escapeHTML(brief.audience)}</dd></div>
          <div><dt>Design need</dt><dd>${escapeHTML(brief.need)}</dd></div>
          <div><dt>Budget</dt><dd>Stay within 100 units to submit for review.</dd></div>
          <div><dt>Simulation</dt><dd>Costs and scores follow fictional design rules.</dd></div>
        </dl>
      </details>
      <div class="brief-setup">
        <fieldset class="ctrl-group">
          <legend><span>Direction</span><em>Choose one</em></legend>
          <div class="dir-cards">${Object.entries(DIRECTIONS).map(([key, item]) => `<button type="button" class="dir-btn ${state.direction === key ? "is-selected" : ""}" data-action="choose" data-field="direction" data-value="${key}" aria-pressed="${state.direction === key}">
            <i class="dir-dot" style="--sw:${item.color}" aria-hidden="true"></i>
            <span><b>${escapeHTML(item.label)}</b><small>${escapeHTML(item.description)}</small></span>
          </button>`).join("")}</div>
        </fieldset>
        <fieldset class="ctrl-group">
          <legend><span>Fabric</span><em>Cost per fabric</em></legend>
          <div class="material-cards">${Object.entries(MATERIALS).map(([key, item]) => `<button type="button" class="mat-btn ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}">
            <div class="mat-btn-head"><span class="mat-btn-title"><i class="mat-swatch is-${key}" aria-hidden="true"></i><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
            <div class="mat-btn-meta"><span>${escapeHTML(briefMaterialNotes[key])}</span></div>
          </button>`).join("")}</div>
        </fieldset>
      </div>
      <footer class="brief-actions">
        <div class="brief-feedback"><strong class="mobile-cost ${over ? "is-over" : ""}">${evaluation.cost} / 100u · ${over ? Math.abs(evaluation.remaining) + "u over" : evaluation.remaining + "u left"}</strong><span class="brief-save-hint">${state.saveUnavailable ? "Local storage unavailable" : "Progress saved locally"}</span></div>
        <button type="button" class="button primary" data-action="enter-studio">${state.acceptedBrief ? "Return to 3D studio →" : "Open studio →"}</button>
      </footer>
    </div>
  </section>`;
}

function budgetOptions(evaluation) {
  const options = [];
  if (state.material === "premium") options.push(["material", "affordable", "Use cotton", MATERIALS.premium.cost - MATERIALS.affordable.cost]);
  for (const key of state.details) {
    const label = {layered:"cape", statement:"panel", pockets:"pockets"}[key];
    options.push(["detail", key, "Remove " + label, DETAILS[key].cost]);
  }
  if (state.silhouette !== "relaxed") options.push(["silhouette", "relaxed", "Relax fit", SILHOUETTES[state.silhouette].cost - SILHOUETTES.relaxed.cost]);
  const cuts = evaluation.canSubmit ? [] : options.sort((a,b)=>b[3]-a[3]).slice(0,2);
  if (!lastEdit && !cuts.length) return "";
  return `<div class="cost-options">${cuts.map(([field,key,label,saving])=>`<button type="button" data-action="${field === 'detail' ? 'detail' : 'choose'}" data-field="${field}" data-value="${key}">${label} −${saving}u</button>`).join("")}
     ${lastEdit ? '<button type="button" data-action="undo-edit">Undo</button>' : ""}</div>`;
}

function dockBudgetHeader(evaluation) {
  const over = evaluation.remaining < 0;
  const remainingLabel = over ? `${lockIcon}<span>Locked · ${Math.abs(evaluation.remaining)}u over</span>` : `<span>Within budget · ${evaluation.remaining}u left</span>`;
  return `<section class="dock-telemetry ${over ? "is-pressure" : ""}" aria-label="Live budget gate">
    <div class="telemetry-top">
      <div class="telemetry-cost"><strong>${evaluation.cost}</strong><small>/ 100u</small></div>
      <span class="telemetry-pill">${remainingLabel}</span>
    </div>
    ${segmentedBudgetBar(state)}
    <p class="gate-hint ${over ? "is-pressure" : ""}">${over ? "Choose a change to reduce the cost." : escapeHTML(budgetResolutionHint(evaluation))}</p>
    ${budgetOptions(evaluation)}
  </section>`;
}

function controls(evaluation) {
  const signal = signals(evaluation);
  return `<section class="controls-panel" aria-label="Garment design controls">
    <div class="tool-switch" aria-label="Edit garment" role="group">
      ${[[4,"Colour"],[0,"Fabric"],[2,"Fit"],[1,"Details"],[3,"Style"]].map(([i,name])=>`<button type="button" aria-pressed="${i===toolIndex}" data-tool-index="${i}">${name}</button>`).join("")}
    </div>
    <fieldset class="ctrl-group">
      <legend><span>Fabric</span><em>Choose one</em></legend>
      <div class="material-cards">${Object.entries(MATERIALS).map(([key, item]) => `<button type="button" class="mat-btn ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}">
        <div class="mat-btn-head"><span class="mat-btn-title"><i class="mat-swatch is-${key}" aria-hidden="true"></i><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
        <div class="mat-btn-meta"><span>${escapeHTML(briefMaterialNotes[key])}</span></div>
      </button>`).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Construction details</span><em>Multi-select</em></legend>
      <div class="detail-list">${Object.entries(DETAILS).map(([key, item]) => {
        const active = state.details.includes(key);
        return `<button type="button" class="detail-row ${active ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${active}">
          <span class="detail-check" aria-hidden="true">${active ? checkIcon : ""}</span>
          <span class="detail-copy"><span class="detail-name">${escapeHTML(item.label)}</span><small class="detail-sub">${escapeHTML(detailStructureNotes[key])}</small></span>
          <em class="detail-cost">+${item.cost}u</em>
        </button>`;
      }).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Silhouette</span><em>Proportion &amp; fit</em></legend>
      <div class="cost-row">${Object.entries(SILHOUETTES).map(([key, item]) => `<button type="button" class="cost-chip ${state.silhouette === key ? "is-selected" : ""}" data-action="choose" data-field="silhouette" data-value="${key}" aria-pressed="${state.silhouette === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Direction</span><em>Choose one</em></legend>
      <div class="dir-cards">${Object.entries(DIRECTIONS).map(([key, item]) => `<button type="button" class="dir-btn ${state.direction === key ? "is-selected" : ""}" data-action="choose" data-field="direction" data-value="${key}" aria-pressed="${state.direction === key}">
        <i class="dir-dot" style="--sw:${item.color}" aria-hidden="true"></i>
        <span><b>${escapeHTML(item.label)}</b></span>
      </button>`).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Colorway</span><em>Surface palette</em></legend>
      <div class="swatch-row">${Object.entries(PALETTES).map(([key, item]) => `<button type="button" class="swatch-card ${state.palette === key ? "is-selected" : ""}" data-action="choose" data-field="palette" data-value="${key}" aria-pressed="${state.palette === key}" aria-label="${escapeHTML(item.label)}"><i style="--a:${item.primary};--b:${item.secondary}"></i><span>${escapeHTML(item.label)}</span></button>`).join("")}</div>
    </fieldset>
    <p class="live-summary">${escapeHTML(signal.direction)} · ${escapeHTML(signal.use)}</p>
    ${draftComparison({ compact: true })}
    <p class="rule-explanation">${escapeHTML(contributors())}. Deterministic prototype rules; not production estimates.</p>
  </section>`;
}

function draftComparison({ compact = false } = {}) {
  const submitted = latestSubmission();
  if (!submitted || sameDesign(submitted, state)) return "";
  const current = evaluateDesign(state), submittedEvaluation = evaluateDesign(submitted);
  const rows = [
    ["Direction", DIRECTIONS[submitted.direction].label, DIRECTIONS[state.direction].label],
    ["Material", MATERIALS[submitted.material].label, MATERIALS[state.material].label],
    ["Silhouette", SILHOUETTES[submitted.silhouette].label, SILHOUETTES[state.silhouette].label],
    ["Palette", PALETTES[submitted.palette].label, PALETTES[state.palette].label],
    ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None", state.details.length ? state.details.map((key) => DETAILS[key].label).join(", ") : "None"],
  ];
  const delta = current.cost - submittedEvaluation.cost;
  return `<section class="draft-compare ${compact ? "is-compact" : ""}" aria-label="Last submitted design compared with current draft">
    <div class="draft-compare-copy">
      <div class="draft-compare-head"><span class="eyebrow">Revision delta</span><strong>${submittedEvaluation.cost}u → ${current.cost}u (${delta >= 0 ? "+" : ""}${delta}u)</strong></div>
      <dl class="change-rows">${rows.map(([name, before, after]) => `<div class="${before === after ? "is-unchanged" : "is-changed"}"><dt>${name}</dt><dd>${escapeHTML(before)} <b>→</b> ${escapeHTML(after)}</dd></div>`).join("")}</dl>
    </div>
    ${compact ? "" : `<div class="draft-figures"><div>${lookPreviewFigure(submitted, { compact: true })}<span>Submitted</span></div><div>${lookPreviewFigure(state, { compact: true })}<span>Draft</span></div></div>`}
  </section>`;
}

function stageHudMarkup() {
  const source = activeDesignSource();
  const submitted = latestSubmission();
  const showToggle = state.activePanel === "review" && submitted && !sameDesign(submitted, state);
  const activeLook = MODEL_ASSETS.looks.find((look) => look.id === state.selectedLook) || MODEL_ASSETS.looks[0];
  return `<div class="viewer-renderer-label" data-viewer-asset-label>${escapeHTML(activeLook.label)}</div>
    <div class="stage-spec-tag" data-stage-spec>
      <strong>${escapeHTML(DIRECTIONS[source.direction].label)}</strong>
      <span>${escapeHTML(MATERIALS[source.material].label)} · ${escapeHTML(SILHOUETTES[source.silhouette].label)} · ${escapeHTML(PALETTES[source.palette].label)}</span>
    </div>
    ${showToggle ? `<div class="stage-preview-toggle" role="group" aria-label="3D preview source">
      <button type="button" class="stage-toggle-btn ${reviewPreviewMode === "submitted" ? "is-selected" : ""}" data-ui="preview-submitted" aria-pressed="${reviewPreviewMode === "submitted"}">Submitted look</button>
      <button type="button" class="stage-toggle-btn ${reviewPreviewMode === "draft" ? "is-selected" : ""}" data-ui="preview-draft" aria-pressed="${reviewPreviewMode === "draft"}">Current draft</button>
    </div>` : ""}`;
}

function viewer({ plate = false } = {}) {
  const orbitIcon = iconSVG('<path d="M13.5 8a5.5 5.5 0 1 1-1.61-3.89"/><path d="M13.5 2.5v2.75h-2.75"/>');
  const resetIcon = iconSVG('<circle cx="8" cy="8" r="2.25"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2"/>');
  return `<section class="canvas viewer-viewport ${plate ? "is-plate-mode" : ""}" aria-label="Interactive garment design viewport" aria-busy="true">
    <div class="viewer-renderer" data-renderer="threejs-fashion-studio">
      <div class="stage-hud-left" data-stage-hud>${stageHudMarkup()}</div>
      <div class="viewer-webgl" data-three-viewer data-loading="true"></div>
      <div class="viewer-loading" data-viewer-loading role="status"><img class="still-look" src="./assets/${activeDesignSource().palette}.webp" alt=""><p><span aria-hidden="true"></span>Preparing 3D view…</p></div>
      <div class="viewer-stage-actions" aria-label="Viewer controls">
        <button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="orbit" aria-label="Auto orbit" title="Auto orbit" aria-pressed="false">${orbitIcon}</button>
        <button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="reset" aria-label="Reset view" title="Reset view">${resetIcon}</button>
      </div>
      <div class="viewer-views" role="group" aria-label="Garment view">
        <button type="button" class="viewer-tool" data-viewer-action="front" aria-pressed="true">Front</button>
        <button type="button" class="viewer-tool" data-viewer-action="side" aria-pressed="false">Side</button>
        <button type="button" class="viewer-tool" data-viewer-action="back" aria-pressed="false">Back</button>
        <button type="button" class="viewer-tool" data-viewer-action="detail" aria-pressed="false">Detail</button>
      </div>
      <div class="viewer-status" data-viewer-status aria-live="polite">Drag to orbit. Scroll or pinch to zoom.</div>

    </div>
  </section>`;
}

function syncStageOverlay() {
  const hud = document.querySelector("[data-stage-hud]");
  if (hud) hud.innerHTML = stageHudMarkup();

}

function workbench() {
  if (state.activePanel === "brief") return briefView();
  if (state.activePanel === "reflect" && latestCanReflect()) {
    return `<section class="journal-shell" id="workbench">${reflection()}</section>`;
  }

  const evaluation = evaluateDesign(state), overBy = Math.abs(evaluation.remaining);
  const reviewMode = state.activePanel === "review" && latestSubmission();
  const savedState = state.saveUnavailable ? "Saving unavailable" : state.submissions.length ? `${state.submissions.length} review${state.submissions.length === 1 ? "" : "s"} saved` : "Draft saved locally";
  const dockFooter = reviewMode
    ? `<footer class="submission-bar review-action-bar"><div class="review-action-meta"><span class="action-state">Trade-off review</span><span>Compare or revise in studio</span></div><div class="review-action-buttons"><button type="button" class="button quiet" data-action="studio">← Revise in studio</button>${latestCanReflect() ? '<button type="button" class="button primary" data-action="reflect">Continue to reflection →</button>' : ""}</div></footer>`
    : `<footer class="submission-bar ${evaluation.canSubmit ? "" : "is-blocked"}"><button class="jump-look" type="button">View look ↑</button><div class="submit-copy"><span class="action-state">${evaluation.canSubmit ? "Ready to submit" : "Budget limit exceeded"}</span><p ${evaluation.canSubmit ? "" : 'id="submission-blocked-note"'}>${evaluation.canSubmit ? savedState : `Reduce by ${overBy}u to enable review`}</p></div><button type="button" class="button primary" data-action="submit" ${evaluation.canSubmit ? "" : 'disabled aria-describedby="submission-blocked-note"'}>${evaluation.canSubmit ? state.submissions.length ? "Submit revision →" : "Submit for review →" : `${lockIcon}<span>Submission blocked</span>`}</button></footer>`;

  return `<section class="workbench ${reviewMode ? "is-review-mode" : ""}" id="workbench">
    <div class="workbench-grid">
      ${viewer()}
      <aside class="studio-dock" aria-label="${reviewMode ? "Submitted concept review" : "Design studio inspector"}">
        ${reviewMode ? "" : dockBudgetHeader(evaluation)}
        <div class="studio-tools">${reviewMode ? review() : controls(evaluation)}</div>
        ${dockFooter}
      </aside>
    </div>
  </section>`;
}

function history() {
  if (state.submissions.length < 2) return "";
  return `<section class="history-section" aria-label="Revision log"><p class="eyebrow">Revision log</p><ol class="history-list">${state.submissions.map((entry, index) => `<li><span>Review ${index + 1}</span><strong>${entry.cost} / 100u</strong><p>${escapeHTML((entry.changes || ["Submitted concept"]).join(" · "))}</p></li>`).join("")}</ol></section>`;
}
function comparison() {
  if (state.submissions.length < 2) return "";
  const before = state.submissions.at(-2), after = state.submissions.at(-1), changes = describeChanges(before, after);
  return `<section class="compare"><div class="section-heading"><div><p class="eyebrow">Iteration comparison</p><h3>Review ${state.submissions.length - 1} → Review ${state.submissions.length}</h3></div><p>${escapeHTML(changes.join(" · "))}</p></div><div class="compare-grid"><article><span>Earlier submission</span><div class="compare-figure">${lookPreviewFigure(before, { compact: true })}</div><p>${before.cost} / 100u</p></article><article><span>Latest submission</span><div class="compare-figure">${lookPreviewFigure(after, { compact: true })}</div><p>${after.cost} / 100u</p></article></div></section>`;
}

function review() {
  const submitted = latestSubmission();
  const evaluation = evaluateDesign(submitted || state);
  const changed = submitted && !sameDesign(submitted, state);
  const labels = ["Production headroom", "Direction alignment", "Everyday wearability"];
  const snapshot = [
    ["Direction", DIRECTIONS[submitted.direction].label],
    ["Silhouette", SILHOUETTES[submitted.silhouette].label],
    ["Material", MATERIALS[submitted.material].label],
    ["Colorway", PALETTES[submitted.palette].label],
    ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None"],
  ];
  return `<section class="review-inspector" id="review" aria-label="Submitted concept review">
    <header class="review-inspector-heading">
      <div><p class="eyebrow">Trade-off review</p><h2>Trade-off critique</h2></div>
      <span class="review-badge">Review ${state.submissions.length}</span>
    </header>
    <section class="review-scorecard" aria-label="Submitted concept scorecard">
      <div class="review-cost-hero">
        <span>Submitted cost</span>
        <strong>${evaluation.cost}<small>/100u</small></strong>
        <em>${evaluation.remaining >= 0 ? `${evaluation.remaining}u headroom` : `${Math.abs(evaluation.remaining)}u over`}</em>
      </div>
      <div class="review-meters">
        <div><span>Coherence</span>${meterBars(evaluation.coherence)}<b>${evaluation.coherence}/5</b></div>
        <div><span>Utility</span>${meterBars(evaluation.practicality)}<b>${evaluation.practicality}/5</b></div>
        <div><span>Finish</span>${meterBars(evaluation.appearance)}<b>${evaluation.appearance}/5</b></div>
      </div>
    </section>
    <dl class="review-snapshot">${snapshot.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>
    <section class="review-feedback" aria-label="Trade-off feedback">${evaluation.feedback.map((item, index) => `<article><span>${labels[index] || "Trade-off"}</span><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.body)}</p><small>Consider → ${escapeHTML(item.action)}</small></article>`).join("")}</section>
    ${comparison()}
    ${history()}
    ${changed ? `<div class="review-draft-comparison">${draftComparison({ compact: true })}<p class="review-current-note">Your studio draft differs from this submission — use the 3D stage toggle to compare both.</p></div>` : '<p class="review-current-note">Studio draft matches this submitted snapshot.</p>'}
    <p class="simulation-note">Deterministic prototype rules; not a judgment of design quality or career fit.</p>
  </section>`;
}

function answeredReflectionCount() {
  return prompts.filter(([key]) => (state.reflections[key] || "").trim().length > 0).length;
}

function reflectSummaryStrip(submitted, evaluation, revLabel, complete = false) {
  const specs = [
    DIRECTIONS[submitted.direction].label,
    SILHOUETTES[submitted.silhouette].label,
    MATERIALS[submitted.material].label,
    PALETTES[submitted.palette].label,
  ];
  return `<aside class="reflect-summary-strip" aria-label="${complete ? "Final submitted concept summary" : "Submitted concept summary"}">
    ${lookPreviewFigure(submitted, { compact: true })}
    <div class="reflect-summary-meta">
      <div class="reflect-summary-head">
        <span class="eyebrow">Review ${revLabel} · ${evaluation.remaining}u left</span>
        <strong>${evaluation.cost}<small>/100u</small></strong>
      </div>
      <ul class="reflect-spec-list">${specs.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>
    </div>
    <button type="button" class="button quiet reflect-review-link" data-action="review">View critique</button>
  </aside>`;
}

function reflection() {
  const submitted = latestSubmission() || state;
  const evaluation = evaluateDesign(submitted);
  const revLabel = String(state.submissions.length);

  if (state.completed) {
    return `<section class="complete-workspace" id="reflection">
      <header class="journal-header">
        <div class="journal-title-row">
          <p class="eyebrow">Rehearsal complete</p>
          <span class="reflection-count">Saved locally</span>
        </div>
        <h1>Design rehearsal complete</h1>
        <p class="reflection-intro">Your submitted concept and reflection notes are saved locally in this browser.</p>
      </header>
      ${reflectSummaryStrip(submitted, evaluation, revLabel, true)}
      <div class="complete-notes">${prompts.map(([key, topic], idx) => {
        const note = (state.reflections[key] || "").trim();
        return `<article class="complete-note-card">
          <span class="reflection-q"><em>${idx + 1}</em><b>${escapeHTML(topic)}</b></span>
          <p class="${note ? "" : "is-empty"}">${note ? escapeHTML(note) : "No written notes recorded"}</p>
        </article>`;
      }).join("")}</div>
      <footer class="reflection-footer">
        <p class="simulation-note">Reopen the studio anytime to test another trade-off or revise your reflection notes.</p>
        <div class="button-stack">
          <button type="button" class="button quiet" data-action="reopen-reflect">Edit reflections</button>
          <button type="button" class="button quiet" data-action="review">Review my journey</button>
          <button type="button" class="button primary" data-action="reset">Start new rehearsal</button>
        </div>
      </footer>
    </section>`;
  }

  const answered = answeredReflectionCount();
  return `<section class="reflection-workspace" id="reflection">
    <header class="journal-header">
      <div class="journal-title-row">
        <p class="eyebrow">Reflection</p>
        <span class="reflection-count" data-reflection-count>${answered} of 4 prompts answered</span>
      </div>
      <h1>Reflect on the experience</h1>
      <p class="reflection-intro">Capture how the constraints and trade-offs felt while shaping this capsule look. Your notes stay in this browser.</p>
    </header>
    ${reflectSummaryStrip(submitted, evaluation, revLabel, false)}
    <div class="reflection-grid">${prompts.map(([key, topic, prompt], idx) => `<label class="reflection-card" for="reflection-${key}">
      <span class="reflection-q"><em>${idx + 1}</em><b>${escapeHTML(topic)}</b></span>
      <span class="reflection-prompt">${escapeHTML(prompt)}</span>
      <textarea id="reflection-${key}" data-reflection="${key}" maxlength="280" placeholder="Record your note">${escapeHTML(state.reflections[key])}</textarea>
    </label>`).join("")}</div>
    <footer class="reflection-footer">
      <p class="simulation-note">This rehearsal helps you examine real workflow trade-offs, not predict which career you should choose.</p>
      <div class="button-stack">
        <button type="button" class="button quiet" data-action="review">← Back to review</button>
        <button type="button" class="button primary" data-action="complete">Finish rehearsal →</button>
      </div>
    </footer>
  </section>`;
}

function shell() {
  const evaluation = evaluateDesign(state);
  const reflectionLocked = !latestCanReflect(), reflectionReason = reflectionGateReason(evaluation);
  const reviewLocked = !state.submissions.length;
  return `<div class="app-shell">
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="brand" data-action="brief">Dream Creator</button>
      </div>
      <nav aria-label="Rehearsal stages">
        <button type="button" class="nav-link ${state.activePanel === "brief" ? "is-current" : ""}" data-action="brief"><span>01</span> Brief</button>
        <button type="button" class="nav-link ${state.activePanel === "studio" ? "is-current" : ""}" data-action="studio"><span>02</span> Studio</button>
        <button type="button" class="nav-link ${state.activePanel === "review" ? "is-current" : ""}" data-action="review" ${reviewLocked ? 'disabled title="Submit a concept within budget to open review"' : ""}><span>03</span> Review</button>
        <button type="button" class="nav-link ${state.activePanel === "reflect" ? "is-current" : ""}" data-action="reflect" ${reflectionLocked ? `disabled aria-describedby="reflection-gate-message" title="${escapeHTML(reflectionReason)}"` : ""}><span>04</span> Reflect</button>
      </nav>
      <div class="topbar-right">
        <button type="button" class="button reset" data-action="reset">Restart</button>
      </div>
      <i class="rail-rivet is-left" aria-hidden="true"></i>
      <i class="rail-rivet is-right" aria-hidden="true"></i>
    </header>
    <main class="main-content" tabindex="-1">${workbench()}</main>
  </div>`;
}

const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
const lensCache = new Map();

function positionGlassLens(containerSelector, activeSelector, { animate = true } = {}) {
  const container = document.querySelector(containerSelector);
  if (!container) return;
  const active = container.querySelector(activeSelector);
  let thumb = container.querySelector(".glass-lens-track-thumb");
  if (!active) {
    thumb?.remove();
    container.classList.remove("has-glass-lens");
    return;
  }
  const x = active.offsetLeft;
  const y = active.offsetTop;
  const w = active.offsetWidth;
  const h = active.offsetHeight;
  if (!w || !h) return;
  if (!thumb) {
    thumb = document.createElement("span");
    thumb.className = "glass-lens-track-thumb";
    thumb.setAttribute("aria-hidden", "true");
    container.prepend(thumb);
  }
  container.classList.add("has-glass-lens");
  const prev = lensCache.get(containerSelector);
  const changed = prev && (prev.x !== x || prev.y !== y || prev.w !== w);
  if (animate && changed && !reducedMotionQuery?.matches) {
    thumb.style.transition = "none";
    thumb.style.width = `${prev.w}px`;
    thumb.style.height = `${prev.h}px`;
    thumb.style.transform = `translate3d(${prev.x}px, ${prev.y}px, 0)`;
    void thumb.offsetWidth;
    thumb.style.transition = "";
    thumb.dataset.gliding = "true";
    thumb.style.width = `${w}px`;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    clearTimeout(thumb._glideTimer);
    thumb._glideTimer = setTimeout(() => delete thumb.dataset.gliding, 280);
  } else {
    thumb.style.transition = "none";
    thumb.style.width = `${w}px`;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    void thumb.offsetWidth;
    thumb.style.transition = "";
  }
  lensCache.set(containerSelector, { x, y, w, h });
}

let editPosition = 0;
function syncJump() {
  const jump = document.querySelector(".jump-look");
  if (!jump) return;
  const below = window.scrollY > 170;
  const label = below ? "View look ↑" : "Edit look ↓";
  if (jump.textContent !== label) jump.textContent = label;
  jump.closest("footer").classList.toggle("show-jump", below || editPosition > 0);
}
window.addEventListener("scroll", syncJump, { passive: true });
function render() {
  const app = document.querySelector("#app");
  const showViewer = (state.activePanel === "brief" && liveBrief) || state.activePanel === "studio" || (state.activePanel === "review" && latestSubmission());
  const reusableViewport = showViewer && activeViewer?.viewport?.isConnected ? activeViewer.viewport : null;
  if (reusableViewport) reusableViewport.remove();
  else if (activeViewer) disposeViewer();
  if (state.activePanel !== "studio") editPosition = 0;
  app.innerHTML = shell();
  app.querySelectorAll(".controls-panel fieldset").forEach((field,i)=>field.classList.toggle("shown-tool", i===toolIndex));
  syncJump();
  app.querySelector(".nav-link.is-current")?.setAttribute("aria-current","step");
  app.querySelector(".viewer-viewport")?.setAttribute("tabindex","-1");
  requestAnimationFrame(() => {
    positionGlassLens(".topbar nav", ".nav-link.is-current", { animate: true });
    positionGlassLens(".viewer-views", ".viewer-tool[aria-pressed='true']", { animate: false });
  });
  if (!showViewer) return;
  const replacement = app.querySelector(".viewer-viewport");
  if (reusableViewport && replacement) {
    reusableViewport.classList.toggle("is-plate-mode", state.activePanel === "brief");
    replacement.replaceWith(reusableViewport);
    sync3DViewer();
    syncStageOverlay();
  } else if (replacement) {
    if (viewerFailed) showReference();
    else requestAnimationFrame(() => {
      if (replacement.isConnected && !activeViewer) initialise3DViewer();
    });
  } else if (activeViewer) {
    disposeViewer();
  }
}

function captureViewerSnapshot() {
  if (activeViewer?.temporaryLooks?.size) return "";
  const canvas = activeViewer?.renderer?.domElement;
  if (!canvas || !canvas.width || !canvas.height) return "";
  const { camera, controls, scene, renderer, presets, targetY = 0.55 } = activeViewer;
  const prevPos = camera.position.clone();
  const prevTarget = controls.target.clone();
  try {
    if (presets?.front) {
      camera.position.copy(presets.front);
      controls.target.set(0, targetY, 0);
      controls.update();
    }
    renderer.render(scene, camera);
    const w = 480;
    const h = 600;
    const offscreen = document.createElement("canvas");
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = "#0A0A0A";
    ctx.fillRect(0, 0, w, h);
    const srcRatio = canvas.width / canvas.height;
    const dstRatio = w / h;
    let sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
    if (srcRatio > dstRatio) {
      sw = canvas.height * dstRatio;
      sx = (canvas.width - sw) / 2;
    } else {
      sh = canvas.width / dstRatio;
      sy = (canvas.height - sh) / 2;
    }
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, w, h);
    return offscreen.toDataURL("image/webp", 0.86);
  } catch {
    return "";
  } finally {
    camera.position.copy(prevPos);
    controls.target.copy(prevTarget);
    controls.update();
    renderer.render(scene, camera);
  }
}

function submit() {
  if (isSubmitting) return;
  const evaluation = evaluateDesign(state);
  if (!evaluation.canSubmit) {
    toast(`Review unavailable: reduce the concept by ${Math.abs(evaluation.remaining)} prototype unit${Math.abs(evaluation.remaining) === 1 ? "" : "s"}.`);
    return;
  }
  const previous = latestSubmission();
  if (previous && sameDesign(previous, state)) {
    toast("No design changes since last review.");
    reviewPreviewMode = "submitted";
    setState({ activePanel: "review", reviewVisited: true });
    return;
  }
  lastEdit = null;
  isSubmitting = true;
  try {
    const snapshot = snapshotDesign(state);
    snapshot.changes = describeChanges(previous, snapshot);
    snapshot.preview = captureViewerSnapshot();
    reviewPreviewMode = "submitted";
    setState({
      submissions: [...state.submissions, snapshot],
      feedbackViewed: true,
      revisionCount: Math.max(0, state.submissions.length),
      acceptedBrief: true,
      briefAccepted: true,
      constraintsReviewed: true,
      reviewVisited: true,
      completed: false,
      activePanel: "review",
      stage: 6,
      maxStage: Math.max(Number(state.maxStage || 0), 6),
    });
    toast(state.saveUnavailable ? "Reviewed in memory (local storage unavailable)." : "Trade-off review saved.");
  } finally {
    isSubmitting = false;
  }
}
function reset() {
  if (!window.confirm("Restart this rehearsal? Current prototype progress saved in this browser will be cleared.")) return;
  reviewPreviewMode = "submitted";
  toolIndex = 4; liveBrief = false; lastEdit = null; viewerFailed = false;
  state = emptyState();
  try { localStorage.removeItem(STORAGE_KEY); } catch { state.saveUnavailable = true; }
  render();
  toast("Rehearsal restarted.");
}
document.addEventListener("click", (event) => {
  if (event.target.closest(".jump-look")) {
    const below = window.scrollY > 170;
    if (below) editPosition = window.scrollY;
    window.scrollTo({top:below ? 0 : editPosition,behavior:reducedMotionQuery.matches ? "instant" : "smooth"});
    return;
  }
  const toolButton = event.target.closest("[data-tool-index]");
  if (toolButton) {
    toolIndex = Number(toolButton.dataset.toolIndex);
    document.querySelectorAll("[data-tool-index]").forEach(b=>b.setAttribute("aria-pressed",String(b===toolButton)));
    document.querySelectorAll(".controls-panel fieldset").forEach((group,i)=>group.classList.toggle("shown-tool",i===toolIndex));
    return;
  }
  const uiToggle = event.target.closest("[data-ui]");
  if (uiToggle) {
    if (uiToggle.dataset.ui === "preview-submitted") { reviewPreviewMode = "submitted"; sync3DViewer(); syncStageOverlay(); return; }
    if (uiToggle.dataset.ui === "preview-draft") { reviewPreviewMode = "draft"; sync3DViewer(); syncStageOverlay(); return; }
  }
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const action = element.dataset.action;
  const editing = ["choose","detail","undo-edit"].includes(action);
  const scroll = { top:window.scrollY, panel:document.querySelector(".studio-tools, .brief-copy")?.scrollTop || 0 };
  const expanded = document.querySelector(".project-notes")?.open;
  const fromBudget = Boolean(element.closest(".cost-options"));
  if (fromBudget && action !== "undo-edit") toolIndex = element.dataset.field==="material" ? 0 : action==="detail" ? 1 : 2;
  const focused = element.dataset.value;
  const field = element.dataset.field;
  if (action === "view-3d") { liveBrief = !liveBrief; render(); }
  if (action === "undo-edit" && lastEdit) {
    const previous = lastEdit;
    lastEdit = null;
    setState(previous);
  }
  if (["choose","detail"].includes(action)) {
    lastEdit = { material:state.material, palette:state.palette, silhouette:state.silhouette, direction:state.direction, details:[...state.details], completed:state.completed };
  }
  if (action === "look") switchGarmentLook(element.dataset.look);
  if (action === "choose" && ["direction", "material", "silhouette", "palette"].includes(element.dataset.field)) {
    setState({ [element.dataset.field]: element.dataset.value, completed: false });
  }
  if (action === "detail") {
    const key = element.dataset.value;
    const raw = state.details.includes(key) ? state.details.filter((item) => item !== key) : [...state.details, key];
    setState({ details: normalizeDetails(raw), completed: false });
  }
  if (action === "submit") submit();
  if (action === "brief") { liveBrief = false; document.querySelector(".toast")?.remove(); setState({ activePanel: "brief" }); }
  if (action === "enter-studio" || action === "studio") {
    toolIndex = 4;
    document.querySelector(".toast")?.remove();
    setState({ acceptedBrief: true, briefAccepted: true, constraintsReviewed: true, activePanel: "studio", stage: Math.max(Number(state.stage || 0), 5) });
  }
  if (action === "review" && state.submissions.length) {
    document.querySelector(".toast")?.remove();
    reviewPreviewMode = "submitted";
    setState({ activePanel: "review", reviewVisited: true });
  }
  if (action === "reflect" && latestCanReflect()) {
    document.querySelector(".toast")?.remove();
    setState({ activePanel: "reflect" });
  }
  if (action === "reopen-reflect" && latestCanReflect()) {
    setState({ completed: false, activePanel: "reflect" });
  }
  if (action === "complete" && latestCanReflect()) {
    setState({ completed: true, activePanel: "reflect" });
    toast(state.saveUnavailable ? "Completed in memory (local storage unavailable)." : "Rehearsal completed.");
  }
  if (action === "reset") reset();
  requestAnimationFrame(() => {
    if (["brief", "enter-studio", "studio", "review", "reflect", "reopen-reflect", "complete","submit"].includes(action)) {
      document.querySelector(".main-content")?.focus({preventScroll:true});
      window.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector(".journal-shell")?.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector(".studio-tools")?.scrollTo({ top: 0, behavior: "instant" });
    }
    if (editing || action === "view-3d") {
      const notes = document.querySelector(".project-notes");
      if (notes) notes.open = Boolean(expanded);
      document.querySelector(".studio-tools, .brief-copy")?.scrollTo({top:scroll.panel,behavior:"instant"});
      window.scrollTo({top:scroll.top, behavior:"instant"});
      const focusTarget = fromBudget ? document.querySelector('[data-action="undo-edit"]') || document.querySelector(".cost-options button") || document.querySelector(".shown-tool button[aria-pressed=true], .shown-tool button") :
        action === "view-3d" ? document.querySelector(".inspect-look") :
        document.querySelector(`[data-action="${action}"][data-value="${focused}"]${field ? '[data-field="' + field + '"]' : ''}`);
      focusTarget?.focus({preventScroll:true});
      const cost = evaluateDesign(state).cost;
      document.getElementById("feedback").textContent = cost + " of 100 units used. " + (cost > 100 ? (cost - 100) + " over budget." : (100 - cost) + " remaining.");
    }
  });
});
document.addEventListener("visibilitychange", () => activeViewer?.redraw?.());
document.addEventListener("input", (event) => {
  const key = event.target.dataset.reflection;
  if (!key) return;
  state.reflections = { ...state.reflections, [key]: String(event.target.value || "").slice(0, 280) };
  persist();
  const counter = document.querySelector("[data-reflection-count]");
  if (counter) counter.textContent = `${answeredReflectionCount()} of 4 prompts answered`;
});
window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && state.activePanel === "studio") submit();
});
window.addEventListener("resize", () => {
  positionGlassLens(".topbar nav", ".nav-link.is-current", { animate: false });
  positionGlassLens(".viewer-views", ".viewer-tool[aria-pressed='true']", { animate: false });
});
document.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || reducedMotionQuery?.matches) return;
  const target = event.target.closest(".button.primary, .button.quiet, .viewer-views, .viewer-stage-actions, .reflect-summary-strip");
  if (!target) return;
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  target.style.setProperty("--gx", `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
  target.style.setProperty("--gy", `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
}, { passive: true });
render();
