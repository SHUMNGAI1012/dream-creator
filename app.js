import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "./vendor/examples/jsm/loaders/GLTFLoader.js";
import { DETAILS, DIRECTIONS, MATERIALS, PALETTES, SILHOUETTES, describeChanges, evaluateDesign, initialState, snapshotDesign } from "./engine.mjs?v=8";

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
function toast(message) { clearTimeout(toastTimer); document.querySelector(".toast")?.remove(); const element = document.createElement("div"); element.className = "toast"; element.textContent = message; document.body.append(element); toastTimer = setTimeout(() => element.remove(), 2600); }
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
    : "./assets/look-01-preview.png";
  const label = `${DIRECTIONS[item.direction].label} · ${SILHOUETTES[item.silhouette].label} (${MATERIALS[item.material].label})`;
  return `<figure class="look-snapshot ${compact ? "is-compact" : ""}">
    <img src="${escapeHTML(src)}" alt="${escapeHTML(label)} 3D preview" loading="lazy" decoding="async" />
  </figure>`;
}

const VIEW_PRESETS = {
  front: new THREE.Vector3(5.8, 0.9, 16.0),
  side: new THREE.Vector3(16.8, 0.9, 0),
  back: new THREE.Vector3(0, 0.9, -16.8),
};

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#EAE4D9");
  const addPanel = (color, intensity, position, size) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(size[0], size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  };
  addPanel("#FFF9F0", 2.1, [7, 8, 6], [10, 10]);
  addPanel("#F1ECE4", 1.1, [-8, 3, 5], [12, 8]);
  addPanel("#FFFFFF", 1.5, [0, 7, -8], [14, 6]);
  addPanel("#DDD4C5", 0.7, [0, -7, 0], [16, 16]);
  const renderTarget = pmrem.fromScene(envScene, 0.04);
  envScene.traverse((node) => {
    node.geometry?.dispose?.();
    node.material?.dispose?.();
  });
  pmrem.dispose();
  return renderTarget;
}

function createFabricBumpTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const warp = ((x + y) >> 1) % 2 === 0 ? 18 : -16;
      const v = 128 + warp;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

function disposeViewer() {
  if (!activeViewer) return;
  cancelAnimationFrame(activeViewer.frameId);
  activeViewer.resizeObserver?.disconnect();
  activeViewer.controls?.dispose();
  activeViewer.scene?.traverse((node) => {
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.filter(Boolean).forEach((material) => material.dispose?.());
  });
  activeViewer.envRT?.dispose?.();
  activeViewer.fabricBump?.dispose?.();
  activeViewer.renderer?.dispose();
  activeViewer = null;
}

function styleGarment(group, source = activeDesignSource()) {
  const palette = PALETTES[source.palette];
  const premium = source.material === "premium";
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
    if (role === "mannequin") return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!material) return;
    let color;
    if (role === "accent") {
      color = secondaryCol;
    } else if (role === "direction") {
      const focalBlend = hasStatement ? Math.min(0.88, directionBlend + 0.22) : directionBlend;
      color = primaryCol.clone().lerp(secondaryCol, focalBlend);
    } else if (role === "primary_alt") {
      color = primaryCol.clone().offsetHSL(0, 0, -0.055);
    } else {
      color = primaryCol;
    }
    if (hasPockets && name.includes("garment_primary_01")) {
      color = color.clone().offsetHSL(0, 0, -0.05);
    }
    material.color?.copy(color);
    material.roughness = premium ? (role.startsWith("primary") ? 0.56 : 0.50) : (role.startsWith("primary") ? 0.86 : 0.80);
    material.metalness = premium ? (role.startsWith("primary") ? 0.04 : 0.06) : 0;
    if ("sheen" in material) {
      material.sheen = premium ? 0.58 : 0.24;
      if (role === "direction" && hasStatement) {
        material.sheen = Math.min(0.85, material.sheen + 0.16);
      }
      material.sheenRoughness = premium ? 0.52 : 0.84;
      material.sheenColor?.copy(color).lerp(new THREE.Color("#FFFDF9"), 0.55);
    }
    if ("bumpScale" in material && material.bumpMap) {
      material.bumpScale = premium ? 0.014 : 0.024;
    }
    if (hasPockets && (name.includes("garment_primary_01") || name.includes("garment_accent_03"))) {
      material.roughness = Math.min(0.95, material.roughness + 0.09);
      if ("bumpScale" in material && material.bumpMap) {
        material.bumpScale *= 1.3;
      }
    }
    material.needsUpdate = true;
  });
}

function garmentMaterial(role = "primary", fabricBump = null) {
  const material = new THREE.MeshPhysicalMaterial({
    color: "#d7d0c3",
    roughness: 0.72,
    metalness: 0,
    bumpMap: fabricBump || null,
    bumpScale: fabricBump ? 0.014 : 0,
    sheen: 0.42,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color("#EFECE6"),
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });
  material.userData.styleRole = role;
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
  if (tag.includes("garment_accent")) return "accent";
  if (tag.includes("garment_direction")) return "direction";
  return "primary";
}

function toFabricPhysicalMaterial(rawMat, role, fabricBump) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: rawMat?.color ? rawMat.color.clone() : new THREE.Color("#d7d0c3"),
    map: rawMat?.map || null,
    normalMap: rawMat?.normalMap || null,
    roughnessMap: rawMat?.roughnessMap || null,
    bumpMap: fabricBump || null,
    bumpScale: fabricBump ? 0.014 : 0,
    roughness: 0.72,
    metalness: 0,
    sheen: 0.42,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color("#EFECE6"),
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });
  mat.userData.styleRole = role;
  return mat;
}

function prepareGarmentModel(model, look, fabricBump = null) {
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
      node.material = toFabricPhysicalMaterial(rawMat, role, fabricBump);
    } else if (rawMat) {
      const mat = rawMat.clone();
      const tag = `${node.name || ""} ${rawMat.name || ""}`.toLowerCase();
      if (tag.includes("hair")) mat.side = THREE.DoubleSide;
      if ("envMapIntensity" in mat) mat.envMapIntensity = 0.65;
      node.material = mat;
    }
  });
  styleGarment(model);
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
  viewerRecord.viewport.toggleAttribute("aria-busy", loading);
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

  viewerRecord.presets = {
    front: new THREE.Vector3(frontX, eyeY, frontZ),
    side: new THREE.Vector3(dist, eyeY, 0),
    back: new THREE.Vector3(0, eyeY, -dist),
  };
  viewerRecord.targetY = targetY;

  if (applyPose) {
    viewerRecord.controls.target.set(0, targetY, 0);
    const activeView = viewerRecord.activeView || "front";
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
      const garment = prepareGarmentModel(loaded.model, look, viewerRecord.fabricBump);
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

function initialise3DViewer() {
  disposeViewer();
  const host = document.querySelector("[data-three-viewer]");
  if (!host) return;
  const fallback = document.querySelector("[data-svg-fallback]");
  const status = document.querySelector("[data-viewer-status]");
  try {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#EAE4D9");
    scene.fog = new THREE.Fog("#EAE4D9", 24, 46);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(renderer.domElement);
    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;
    const fabricBump = createFabricBumpTexture();
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
    controls.minDistance = 9.5; controls.maxDistance = 26; controls.minPolarAngle = 0.25; controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 0.55, 0);
    const setActiveViewButton = (activeView) => {
      if (activeViewer) activeViewer.activeView = activeView;
      document.querySelectorAll(".viewer-views [data-viewer-action]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(btn.dataset.viewerAction === activeView));
      });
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
    scene.add(new THREE.HemisphereLight("#FFFDF9", "#C8BFB0", 0.52));
    const key = new THREE.DirectionalLight("#FFF8EE", 1.82);
    key.position.set(5.8, 8.6, 6.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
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
    const fill = new THREE.DirectionalLight("#E4E8EE", 0.56);
    fill.position.set(-6.8, 3.2, 5.4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight("#FFFDF9", 1.55);
    rim.position.set(-5.6, 6.2, -6.4);
    scene.add(rim);
    const rimBack = new THREE.DirectionalLight("#DFD6C7", 0.78);
    rimBack.position.set(5.5, 4.0, -5.8);
    scene.add(rimBack);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 96), new THREE.MeshStandardMaterial({ color: "#E2DBD0", roughness: 0.96, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.78; floor.receiveShadow = true; scene.add(floor);
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(3.86, 3.89, 96), new THREE.MeshBasicMaterial({ color: "#C8C0B2", transparent: true, opacity: 0.72, side: THREE.DoubleSide }));
    floorRing.rotation.x = -Math.PI / 2; floorRing.position.y = -2.774; scene.add(floorRing);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(2.38, 2.40, 72), new THREE.MeshBasicMaterial({ color: "#D4CCC0", transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    innerRing.rotation.x = -Math.PI / 2; innerRing.position.y = -2.775; scene.add(innerRing);
    const axisMaterial = new THREE.MeshBasicMaterial({ color: "#CEC6B8", transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    [0, Math.PI / 2].forEach((angle) => {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 0.018), axisMaterial);
      tick.rotation.x = -Math.PI / 2; tick.rotation.z = angle; tick.position.y = -2.776; scene.add(tick);
    });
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
    const renderFrame = () => { controls.update(); renderer.render(scene, camera); if (activeViewer) activeViewer.frameId = requestAnimationFrame(renderFrame); };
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
    activeViewer = { scene, camera, renderer, controls, envRT, fabricBump, resizeObserver, resize, frameId: null, host, viewport, mannequin, temporaryMannequin: true, garments, temporaryLooks, selectedLook: state.selectedLook, presets: { ...VIEW_PRESETS }, targetY: 0.55, activeView: "front", userInteracted: false };
    controls.addEventListener("start", () => { if (activeViewer) activeViewer.userInteracted = true; });
    resize();
    renderFrame();
    switchGarmentLook(state.selectedLook, { persistSelection: false });
    hydrateFutureAssets(activeViewer);
    document.querySelectorAll("[data-viewer-action]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.viewerAction;
      if (action === "orbit") { controls.autoRotate = !controls.autoRotate; button.setAttribute("aria-pressed", String(controls.autoRotate)); status.textContent = controls.autoRotate ? "Auto orbit on. Drag to take control." : "Drag to orbit. Scroll or pinch to zoom."; }
      if (action === "zoom-in") { camera.position.lerp(controls.target, 0.16); controls.update(); }
      if (action === "zoom-out") { camera.position.sub(controls.target).multiplyScalar(1.18).add(controls.target); controls.update(); }
      if (action === "reset") { if (activeViewer) activeViewer.userInteracted = false; resetView(); status.textContent = "Front view restored"; }
      if (["front", "side", "back"].includes(action)) {
        const presets = activeViewer?.presets || VIEW_PRESETS;
        const targetY = activeViewer?.targetY ?? 0.55;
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
    console.warn("Three.js viewer unavailable; showing SVG fallback.", error);
    host?.remove(); fallback.hidden = false; document.querySelector(".viewer-viewport")?.classList.add("is-svg-fallback");
    status.textContent = "3D viewer unavailable. Showing SVG fallback.";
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
  premium: "Crisp drape · tighter budget",
  affordable: "Flexible budget · everyday wear",
};

function briefView() {
  const evaluation = evaluateDesign(state);
  const over = evaluation.remaining < 0;
  return `<section class="brief-stage" aria-label="Project brief and initial setup">
    <div class="brief-copy">
      <p class="eyebrow">Project brief</p>
      <h1>Neo-traditional concept capsule</h1>
      <p class="brief-lead">Shape one layered neo-traditional silhouette balancing structural drape, modular details, and a hard 100-unit prototype budget.</p>
      <dl class="brief-facts">
        <div><dt>Target user</dt><dd>${escapeHTML(brief.audience)}</dd></div>
        <div><dt>Design need</dt><dd>${escapeHTML(brief.need)}</dd></div>
        <div><dt>Budget ceiling</dt><dd>100 prototype units (hard gate)</dd></div>
        <div><dt>Rule scope</dt><dd>Deterministic simulation rules, not industry pricing</dd></div>
      </dl>
      <div class="brief-setup">
        <fieldset class="ctrl-group">
          <legend><span>Starting direction</span><em>Visual stance</em></legend>
          <div class="dir-cards">${Object.entries(DIRECTIONS).map(([key, item]) => `<button type="button" class="dir-btn ${state.direction === key ? "is-selected" : ""}" data-action="choose" data-field="direction" data-value="${key}" aria-pressed="${state.direction === key}">
            <i class="dir-dot" style="--sw:${item.color}" aria-hidden="true"></i>
            <span><b>${escapeHTML(item.label)}</b><small>${escapeHTML(item.description)}</small></span>
          </button>`).join("")}</div>
        </fieldset>
        <fieldset class="ctrl-group">
          <legend><span>Starting material</span><em>Budget trade-off</em></legend>
          <div class="material-cards">${Object.entries(MATERIALS).map(([key, item]) => `<button type="button" class="mat-btn ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}">
            <div class="mat-btn-head"><strong>${escapeHTML(item.label)}</strong><span>+${item.cost}u</span></div>
            <div class="mat-btn-meta"><span>${escapeHTML(briefMaterialNotes[key])}</span></div>
          </button>`).join("")}</div>
        </fieldset>
      </div>
      <footer class="brief-actions">
        <span class="brief-save-hint">${state.saveUnavailable ? "Local storage unavailable" : "Progress stays in this browser"}</span>
        <button type="button" class="button primary" data-action="enter-studio">${state.acceptedBrief ? "Return to 3D studio →" : "Enter 3D studio →"}</button>
      </footer>
    </div>
    <aside class="brief-plate" aria-label="Live concept specification plate">
      <div class="plate-head"><span>Spec sheet · Look 01</span><span>${escapeHTML(DIRECTIONS[state.direction].label)}</span></div>
      <div class="plate-figure">
        <div class="plate-index" aria-hidden="true">01</div>
        <div class="plate-crosshair" aria-hidden="true"></div>
        ${viewer({ plate: true })}
      </div>
      <div class="plate-metrics">
        <div class="plate-budget-row ${over ? "is-pressure" : ""}">
          <span>Starting cost</span>
          <strong>${evaluation.cost}<small>/100u</small></strong>
        </div>
        ${segmentedBudgetBar(state)}
        <p class="plate-status ${over ? "is-danger-text" : ""}">${over ? `Starts ${Math.abs(evaluation.remaining)}u over budget — resolve this constraint in the 3D studio` : `${evaluation.remaining}u headroom available for studio details`}</p>
      </div>
    </aside>
  </section>`;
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
    <p class="gate-hint ${over ? "is-pressure" : ""}">${escapeHTML(budgetResolutionHint(evaluation))}</p>
  </section>`;
}

function controls(evaluation) {
  const signal = signals(evaluation);
  return `<section class="controls-panel" aria-label="Garment design controls">
    <fieldset class="ctrl-group">
      <legend><span>Material</span><em>Highest budget impact</em></legend>
      <div class="material-cards">${Object.entries(MATERIALS).map(([key, item]) => `<button type="button" class="mat-btn ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}">
        <div class="mat-btn-head"><strong>${escapeHTML(item.label)}</strong><span>+${item.cost}u</span></div>
        <div class="mat-btn-meta"><span>${escapeHTML(briefMaterialNotes[key])}</span></div>
      </button>`).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Construction details</span><em>Multi-select</em></legend>
      <div class="detail-list">${Object.entries(DETAILS).map(([key, item]) => {
        const active = state.details.includes(key);
        return `<button type="button" class="detail-row ${active ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${active}">
          <span class="detail-check" aria-hidden="true">${active ? checkIcon : ""}</span>
          <span class="detail-name">${escapeHTML(item.label)}</span>
          <em class="detail-cost">+${item.cost}u</em>
        </button>`;
      }).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Silhouette</span><em>Proportion &amp; fit</em></legend>
      <div class="cost-row">${Object.entries(SILHOUETTES).map(([key, item]) => `<button type="button" class="cost-chip ${state.silhouette === key ? "is-selected" : ""}" data-action="choose" data-field="silhouette" data-value="${key}" aria-pressed="${state.silhouette === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
    </fieldset>
    <fieldset class="ctrl-group">
      <legend><span>Direction</span><em>Visual stance</em></legend>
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
      <span>${escapeHTML(SILHOUETTES[source.silhouette].label)} · ${escapeHTML(PALETTES[source.palette].label)}</span>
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
      <div class="viewer-loading" data-viewer-loading role="status"><span aria-hidden="true"></span><p>Loading fitting assets</p></div>
      <div class="viewer-stage-actions" aria-label="Viewer controls">
        <button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="orbit" aria-label="Auto orbit" title="Auto orbit" aria-pressed="false">${orbitIcon}</button>
        <button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="reset" aria-label="Reset view" title="Reset view">${resetIcon}</button>
      </div>
      <div class="viewer-views" role="group" aria-label="Garment view">
        <button type="button" class="viewer-tool" data-viewer-action="front" aria-pressed="true">Front</button>
        <button type="button" class="viewer-tool" data-viewer-action="side" aria-pressed="false">Side</button>
        <button type="button" class="viewer-tool" data-viewer-action="back" aria-pressed="false">Back</button>
      </div>
      <div class="viewer-status" data-viewer-status aria-live="polite">Drag to orbit. Scroll or pinch to zoom.</div>
      <div class="viewer-svg-fallback" data-svg-fallback hidden><div class="viewer-renderer-label">3D stage unavailable</div><p class="viewer-fallback-note">${escapeHTML(DIRECTIONS[activeDesignSource().direction].label)} · WebGL preview unavailable in this browser</p></div>
    </div>
  </section>`;
}

function syncStageOverlay() {
  const hud = document.querySelector("[data-stage-hud]");
  if (hud) hud.innerHTML = stageHudMarkup();
  const fallbackNote = document.querySelector(".viewer-fallback-note");
  if (fallbackNote) fallbackNote.textContent = `${DIRECTIONS[activeDesignSource().direction].label} · WebGL preview unavailable in this browser`;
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
    : `<footer class="submission-bar ${evaluation.canSubmit ? "" : "is-blocked"}"><div><span class="action-state">${evaluation.canSubmit ? "Ready to submit" : "Budget limit exceeded"}</span><p ${evaluation.canSubmit ? "" : 'id="submission-blocked-note"'}>${evaluation.canSubmit ? savedState : `Reduce by ${overBy}u to enable review`}</p></div><button type="button" class="button primary" data-action="submit" ${evaluation.canSubmit ? "" : 'disabled aria-describedby="submission-blocked-note"'}>${evaluation.canSubmit ? state.submissions.length ? "Submit revision →" : "Submit for review →" : `${lockIcon}<span>Submission blocked</span>`}</button></footer>`;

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
    </header>
    <main class="main-content">${workbench()}</main>
  </div>`;
}

function render() {
  const app = document.querySelector("#app");
  const showViewer = state.activePanel === "brief" || state.activePanel === "studio" || (state.activePanel === "review" && latestSubmission());
  const reusableViewport = showViewer && activeViewer?.viewport?.isConnected ? activeViewer.viewport : null;
  if (reusableViewport) reusableViewport.remove();
  else if (activeViewer) disposeViewer();
  app.innerHTML = shell();
  if (!showViewer) return;
  const replacement = app.querySelector(".viewer-viewport");
  if (reusableViewport && replacement) {
    reusableViewport.classList.toggle("is-plate-mode", state.activePanel === "brief");
    replacement.replaceWith(reusableViewport);
    sync3DViewer();
    syncStageOverlay();
  } else if (replacement) {
    initialise3DViewer();
  } else if (activeViewer) {
    disposeViewer();
  }
}

function captureViewerSnapshot() {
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
    ctx.fillStyle = "#EAE4D9";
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
  state = emptyState();
  try { localStorage.removeItem(STORAGE_KEY); } catch { state.saveUnavailable = true; }
  render();
  toast("Rehearsal restarted.");
}
document.addEventListener("click", (event) => {
  const uiToggle = event.target.closest("[data-ui]");
  if (uiToggle) {
    if (uiToggle.dataset.ui === "preview-submitted") { reviewPreviewMode = "submitted"; sync3DViewer(); syncStageOverlay(); return; }
    if (uiToggle.dataset.ui === "preview-draft") { reviewPreviewMode = "draft"; sync3DViewer(); syncStageOverlay(); return; }
  }
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const action = element.dataset.action;
  const focused = document.activeElement?.dataset?.value;
  const field = document.activeElement?.dataset?.field;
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
  if (action === "brief") { document.querySelector(".toast")?.remove(); setState({ activePanel: "brief" }); }
  if (action === "enter-studio" || action === "studio") {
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
    if (["brief", "enter-studio", "studio", "review", "reflect", "reopen-reflect", "complete"].includes(action)) {
      document.querySelector(".main-content")?.scrollIntoView({ block: "start" });
    }
    if (focused) document.querySelector(`[data-field="${field}"][data-value="${focused}"]`)?.focus() || document.querySelector(`[data-action="detail"][data-value="${focused}"]`)?.focus();
  });
});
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
render();
