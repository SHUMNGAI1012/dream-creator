import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "./vendor/examples/jsm/loaders/GLTFLoader.js";
import { DETAILS, DIRECTIONS, MATERIALS, PALETTES, SILHOUETTES, describeChanges, evaluateDesign, initialState, snapshotDesign } from "./engine.mjs";

THREE.Cache.enabled = true;

const STORAGE_KEY = "dream-creator-fashion-prototype-v1";
const MODEL_ASSETS = {
  // Set available to true only when the matching GLB is deployed with the prototype.
  avatar: { url: "./assets/avatar-optimized.glb", available: true, transform: { scale: 3.7, position: [0, -2.78, 0] } },
  looks: [
    { id: "look-01", label: "Look 01", url: "./assets/look-01-final-v2.glb", available: true, transform: { scale: 3.7, position: [0, -2.78, 0] }, fallback: "Layered day look" },
  ],
};
const brief = {
  title: "Campus to evening capsule", scenario: "Fictional prototype brief",
  audience: "Students moving between class, commute and an informal evening plan.",
  need: "Build one adaptable outfit with a clear point of view and room for everyday movement.", budget: "100 prototype simulation units",
};
const suggestions = [
  { id: "quiet-layer", title: "Quiet Layer", mood: "Measured, soft, deliberate", palette: "Stone and ink", silhouette: "Relaxed with a layered hem", material: "Premium woven for a clean fall", rationale: "A restrained base lets proportion and one layered detail carry the transition from day to evening.", choices: { direction: "minimal", palette: "stone", silhouette: "relaxed", material: "premium", details: ["layered"] } },
  { id: "rust-shift", title: "Rust Shift", mood: "Warm, graphic, social", palette: "Rust against cream", silhouette: "Oversized with one focal panel", material: "Affordable cotton blend keeps the gesture flexible", rationale: "A single panel creates an evening cue while the oversized shape keeps the fictional campus use case in view.", choices: { direction: "expressive", palette: "rust", silhouette: "oversized", material: "affordable", details: ["statement"] } },
  { id: "moss-carry", title: "Moss Carry", mood: "Grounded, useful, unforced", palette: "Moss and charcoal", silhouette: "Relaxed with carrying details", material: "Affordable cotton blend for everyday wear", rationale: "The palette stays calm while pockets respond to movement and carry needs in this simplified brief.", choices: { direction: "utility", palette: "moss", silhouette: "relaxed", material: "affordable", details: ["pockets"] } },
];
const prompts = [
  ["process", "The design process", "What part of shaping the look held your attention?"],
  ["constraints", "Working with constraints", "How did the fictional user and budget limit or clarify your choices?"],
  ["tradeoffs", "Making trade-offs", "Which trade-off did you decide to keep, change, or accept?"],
  ["revision", "Revising the design", "What changed when you returned to the workbench after the review?"],
];

const clone = () => JSON.parse(JSON.stringify(initialState));
const safe = (value, set, fallback) => Object.hasOwn(set, value) ? value : fallback;
const escapeHTML = (value = "") => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
function normalize(source = {}) {
  const base = { ...clone(), ...source };
  const requestedOnboardingStage = Number(base.onboardingStage);
  return {
    ...base,
    onboardingStage: Number.isFinite(requestedOnboardingStage) ? Math.max(1, Math.min(5, requestedOnboardingStage)) : 1,
    direction: safe(base.direction, DIRECTIONS, initialState.direction), material: safe(base.material, MATERIALS, initialState.material),
    silhouette: safe(base.silhouette, SILHOUETTES, initialState.silhouette), palette: safe(base.palette, PALETTES, initialState.palette),
    details: Array.isArray(base.details) ? base.details.filter((key) => DETAILS[key]) : [...initialState.details],
    reflections: { ...initialState.reflections, ...(base.reflections || {}) },
  };
}
function cleanSubmission(entry) { return entry && typeof entry === "object" ? normalize(entry) : null; }
function emptyState() { return { ...clone(), acceptedBrief: false, onboardingStage: 1, activePanel: "workbench", selectedInspiration: null, selectedLook: "look-01", maxStage: 0, saveUnavailable: false }; }
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 1) return emptyState();
    const normalized = normalize(saved);
    const submissions = Array.isArray(saved.submissions) ? saved.submissions.map(cleanSubmission).filter(Boolean) : [];
    return {
      ...emptyState(), ...normalized, submissions,
      acceptedBrief: Boolean(saved.acceptedBrief || saved.briefAccepted || Number(saved.stage) > 0 || submissions.length),
      activePanel: saved.activePanel === "reflection" && (!submissions.at(-1) || !evaluateDesign(submissions.at(-1)).canSubmit) ? "workbench" : ["workbench", "review", "reflection"].includes(saved.activePanel) ? saved.activePanel : "workbench",
      selectedInspiration: suggestions.some((item) => item.id === saved.selectedInspiration) ? saved.selectedInspiration : null,
      selectedLook: MODEL_ASSETS.looks.some((item) => item.id === saved.selectedLook) ? saved.selectedLook : "look-01",
      maxStage: Math.max(Number(saved.maxStage || 0), Number(saved.stage || 0)),
    };
  } catch { return emptyState(); }
}
let state = loadState(); let toastTimer; let activeViewer = null;
function persist() {
  state.updatedAt = new Date().toISOString(); state.maxStage = Math.max(Number(state.maxStage || 0), state.acceptedBrief ? 1 : 0);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); state.saveUnavailable = false; }
  catch { state.saveUnavailable = true; }
}
function setState(patch, renderNow = true) { state = normalize({ ...state, ...patch }); persist(); if (renderNow) render(); }
function toast(message) { clearTimeout(toastTimer); document.querySelector(".toast")?.remove(); const element = document.createElement("div"); element.className = "toast"; element.textContent = message; document.body.append(element); toastTimer = setTimeout(() => element.remove(), 2600); }
function design(source = state) { return { direction: source.direction, material: source.material, silhouette: source.silhouette, palette: source.palette, details: source.details || [] }; }
function sameDesign(first, second) { return JSON.stringify(design(first)) === JSON.stringify(design(second)); }
function latestSubmission() { return state.submissions.at(-1) || null; }
function latestCanReflect() { const latest = latestSubmission(); return Boolean(latest && evaluateDesign(latest).canSubmit); }
function reflectionGateReason(currentEvaluation = evaluateDesign(state)) {
  if (latestCanReflect()) return "Available from the session navigation.";
  if (latestSubmission()) return "Submit a revised concept within the prototype budget to unlock.";
  return currentEvaluation.canSubmit ? "Submit this within-budget draft to unlock." : "Resolve budget pressure, then submit a concept to unlock.";
}

function garmentSVG(source = state, compact = false) {
  const item = design(source), palette = PALETTES[item.palette], direction = DIRECTIONS[item.direction], stroke = "#292723";
  const top = item.silhouette === "tailored" ? "M122 42 L92 60 L61 115 L83 129 L98 105 L102 254 L198 254 L202 105 L217 129 L239 115 L208 60 L178 42 C171 68 129 68 122 42 Z" : item.silhouette === "oversized" ? "M112 42 L66 58 L25 119 L62 145 L87 112 L84 260 L216 260 L213 112 L238 145 L275 119 L234 58 L188 42 C179 70 121 70 112 42 Z" : "M116 42 L76 61 L42 119 L71 139 L90 108 L89 258 L211 258 L210 108 L229 139 L258 119 L224 61 L184 42 C176 69 124 69 116 42 Z";
  const layered = item.details.includes("layered") ? `<path d="M91 184 Q150 218 209 184 L209 258 L91 258 Z" fill="${palette.secondary}" opacity=".92"/><path d="M91 184 Q150 218 209 184" fill="none" stroke="${stroke}" stroke-width="3"/>` : "";
  const statement = item.details.includes("statement") ? `<path d="M104 78 L194 112 L194 152 L104 118 Z" fill="${direction.color}" stroke="${stroke}" stroke-width="3"/>` : "";
  const pockets = item.details.includes("pockets") ? `<path d="M103 170 h34 v28 h-34 z M163 170 h34 v28 h-34 z" fill="none" stroke="${stroke}" stroke-width="3"/>` : "";
  const fabric = item.material === "premium" ? `<path d="M112 95 Q150 112 188 95 M112 112 Q150 129 188 112" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width="2"/>` : `<path d="M110 90 L190 90 M110 104 L190 104" fill="none" stroke="${stroke}" stroke-opacity=".16" stroke-width="2" stroke-dasharray="5 5"/>`;
  return `<svg class="garment-svg ${compact ? "is-compact" : ""}" viewBox="0 0 300 420" role="img" aria-label="${escapeHTML(DIRECTIONS[item.direction].label)} outfit concept preview"><ellipse cx="150" cy="391" rx="98" ry="12" fill="#463f371c"/><path d="M125 253 L143 253 L139 375 L88 375 L108 352 Z" fill="${palette.secondary}" stroke="${stroke}" stroke-width="3"/><path d="M157 253 L175 253 L192 352 L212 375 L161 375 Z" fill="${palette.secondary}" stroke="${stroke}" stroke-width="3"/><path d="${top}" fill="${palette.primary}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/><path d="M116 42 Q150 75 184 42" fill="none" stroke="${stroke}" stroke-width="3"/>${fabric}${layered}${statement}${pockets}<circle cx="150" cy="72" r="3" fill="${stroke}"/></svg>`;
}

const VIEW_PRESETS = {
  front: new THREE.Vector3(5.3, 0.35, 11.4),
  side: new THREE.Vector3(12.6, 0.35, 0),
  back: new THREE.Vector3(0, 0.35, -12.6),
};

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
  activeViewer.renderer?.dispose();
  activeViewer = null;
}

function styleGarment(group) {
  const palette = PALETTES[state.palette];
  const premium = state.material === "premium";
  group.traverse((node) => {
    if (!node.isMesh) return;
    const material = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!material) return;
    const role = node.userData.styleRole || "primary";
    const color = role === "accent" ? palette.secondary : role === "direction" ? DIRECTIONS[state.direction].color : palette.primary;
    material.color?.set(color); material.roughness = premium ? (role === "primary" ? 0.34 : 0.42) : (role === "primary" ? 0.78 : 0.84); material.metalness = premium && role === "primary" ? 0.08 : 0;
    material.needsUpdate = true;
  });
}

function garmentMaterial(role = "primary") {
  const material = new THREE.MeshStandardMaterial({ color: "#d7d0c3", roughness: 0.7, metalness: 0 });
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
  const skin = new THREE.MeshStandardMaterial({ color: "#b6afa5", roughness: 0.9, metalness: 0 });
  const base = new THREE.MeshStandardMaterial({ color: "#847d73", roughness: 0.82, metalness: 0 });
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

function prepareGarmentModel(model, look) {
  const { transform } = look;
  if (transform) {
    model.scale.setScalar(transform.scale);
    model.position.set(...transform.position);
  }
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.userData.styleRole ||= "primary";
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

async function hydrateFutureAssets(viewerRecord) {
  const loader = new GLTFLoader();
  setViewerLoading(viewerRecord, true);
  try {
    const mannequinPromise = loadModelOrPlaceholder(loader, MODEL_ASSETS.avatar, makeMannequinPlaceholder, viewerRecord);
    const garmentPromises = MODEL_ASSETS.looks.map(async (look) => {
      const loaded = await loadModelOrPlaceholder(loader, look, () => makeGarmentPlaceholder(look.id), viewerRecord);
      if (!loaded || activeViewer !== viewerRecord || loaded.temporary) return;
      const garment = prepareGarmentModel(loaded.model, look);
      garment.name = `${look.id}-glb`;
      garment.visible = look.id === viewerRecord.selectedLook;
      replaceSceneObject(viewerRecord.scene, viewerRecord.garments.get(look.id), garment);
      viewerRecord.garments.set(look.id, garment);
      viewerRecord.temporaryLooks.delete(look.id);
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
    }
  }
}

function switchGarmentLook(lookId, { persistSelection = true } = {}) {
  if (!activeViewer?.garments?.has(lookId)) return;
  activeViewer.garments.forEach((garment, id) => { garment.visible = id === lookId; });
  activeViewer.selectedLook = lookId; styleGarment(activeViewer.garments.get(lookId));
  activeViewer.host?.setAttribute("data-active-look", lookId);
  document.querySelectorAll("[data-look]").forEach((button) => {
    const selected = button.dataset.look === lookId;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("is-selected", selected);
  });
  const selected = MODEL_ASSETS.looks.find((look) => look.id === lookId);
  const temporary = activeViewer.temporaryLooks?.has(lookId);
  const assetLabel = activeViewer.viewport?.querySelector("[data-viewer-asset-label]");
  if (assetLabel) assetLabel.textContent = selected.label.toUpperCase();
  const status = activeViewer.viewport?.querySelector("[data-viewer-status]");
  if (status) status.textContent = `${selected.label} selected${temporary ? " · temporary garment placeholder" : " · garment asset loaded"}.`;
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
    scene.background = new THREE.Color("#0D1016");
    scene.fog = new THREE.Fog("#0D1016", 19, 36);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
    controls.minDistance = 7; controls.maxDistance = 20; controls.target.set(0, 0.25, 0);
    const resetView = () => { camera.position.copy(VIEW_PRESETS.front); controls.target.set(0, 0.25, 0); controls.autoRotate = false; document.querySelector("[data-viewer-action='orbit']")?.setAttribute("aria-pressed", "false"); controls.update(); };
    resetView();
    scene.add(new THREE.HemisphereLight("#c9d6e8", "#161b26", 0.95));
    const key = new THREE.DirectionalLight("#fff8f0", 2.6); key.position.set(6.5, 8.0, 7.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; scene.add(key);
    const fill = new THREE.DirectionalLight("#7c96bd", 0.85); fill.position.set(-6.5, 2.5, 5.0); scene.add(fill);
    const rim = new THREE.DirectionalLight("#d6e6ff", 2.9); rim.position.set(-7.5, 5.2, -5.8); scene.add(rim);
    const rimBack = new THREE.DirectionalLight("#b8c8e0", 1.1); rimBack.position.set(6.5, 3.8, -6.5); scene.add(rimBack);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.4, 64), new THREE.MeshStandardMaterial({ color: "#0E1219", roughness: 0.96, metalness: 0.04 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.78; floor.receiveShadow = true; scene.add(floor);
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(3.85, 3.88, 72), new THREE.MeshBasicMaterial({ color: "#262C3A", transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
    floorRing.rotation.x = -Math.PI / 2; floorRing.position.y = -2.774; scene.add(floorRing);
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
    const resize = () => { const { width, height } = host.getBoundingClientRect(); if (!width || !height) return; camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height, false); };
    const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(host); resize();
    host.setAttribute("data-mannequin-source", "temporary-placeholder");
    const viewport = host.closest(".viewer-viewport");
    activeViewer = { scene, renderer, controls, resizeObserver, resize, frameId: null, host, viewport, mannequin, temporaryMannequin: true, garments, temporaryLooks, selectedLook: state.selectedLook };
    renderFrame();
    switchGarmentLook(state.selectedLook, { persistSelection: false });
    hydrateFutureAssets(activeViewer);
    document.querySelectorAll("[data-viewer-action]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.viewerAction;
      if (action === "orbit") { controls.autoRotate = !controls.autoRotate; button.setAttribute("aria-pressed", String(controls.autoRotate)); status.textContent = controls.autoRotate ? "Auto orbit on. Drag to take control." : "Drag to orbit. Scroll or pinch to zoom."; }
      if (action === "zoom-in") { camera.position.lerp(controls.target, 0.16); controls.update(); }
      if (action === "zoom-out") { camera.position.sub(controls.target).multiplyScalar(1.18).add(controls.target); controls.update(); }
      if (action === "reset") { resetView(); status.textContent = "Front view restored."; }
      if (["front", "side", "back"].includes(action)) { camera.position.copy(VIEW_PRESETS[action]); controls.autoRotate = false; document.querySelector("[data-viewer-action='orbit']")?.setAttribute("aria-pressed", "false"); controls.update(); status.textContent = `${action[0].toUpperCase()}${action.slice(1)} view selected.`; }
    }));
  } catch (error) {
    console.warn("Three.js viewer unavailable; showing SVG fallback.", error);
    host?.remove(); fallback.hidden = false; document.querySelector(".viewer-viewport")?.classList.add("is-svg-fallback");
    status.textContent = "3D viewer unavailable. Showing SVG fallback.";
  }
}
function chips(collection, field) { return Object.entries(collection).map(([key, item]) => `<button type="button" class="chip ${state[field] === key ? "is-selected" : ""}" data-action="choose" data-field="${field}" data-value="${key}" aria-pressed="${state[field] === key}">${escapeHTML(item.label)}</button>`).join(""); }
function details() { return Object.entries(DETAILS).map(([key, item]) => `<button type="button" class="chip ${state.details.includes(key) ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${state.details.includes(key)}">${escapeHTML(item.label)}</button>`).join(""); }
function signals(evaluation) { return { direction: evaluation.coherence >= 4 ? "Choices reinforce the direction" : evaluation.coherence >= 3 ? "Direction is present; select a focal point" : "Choices pull in different directions", use: evaluation.practicality >= 4 ? "Supports everyday movement" : evaluation.practicality >= 3 ? "Some movement trade-offs" : "Movement needs another look" }; }
function contributors() { const list = [`${MATERIALS[state.material].label} uses ${MATERIALS[state.material].cost} units`, `${SILHOUETTES[state.silhouette].label} uses ${SILHOUETTES[state.silhouette].cost} units`]; list.push(state.details.length ? `${state.details.map((key) => DETAILS[key].label).join(" + ")} adds ${state.details.reduce((sum, key) => sum + DETAILS[key].cost, 0)} units` : "No construction detail is selected"); return list.join(" · "); }

const onboardingSteps = ["Career", "Scenario", "Brief", "Direction", "Material"];
const onboardingMaterialContent = {
  premium: { title: "Premium Fabric", points: ["Better appearance", "Higher perceived quality", "Higher production cost"] },
  affordable: { title: "Affordable Fabric", points: ["Lower production cost", "More budget flexibility", "Different texture / finish"] },
};
function onboardingProgress() {
  return `<ol class="onboarding-progress" aria-label="Experience progress">${onboardingSteps.map((label, index) => {
    const step = index + 1;
    return `<li class="${step === state.onboardingStage ? "is-current" : step < state.onboardingStage ? "is-complete" : ""}" ${step === state.onboardingStage ? 'aria-current="step"' : ""}><span>${String(step).padStart(2, "0")}</span><b>${label}</b></li>`;
  }).join("")}</ol>`;
}
function onboardingActions(nextLabel, nextStage, { complete = false } = {}) {
  return `<footer class="onboarding-actions">${state.onboardingStage > 1 ? `<button class="onboarding-back" data-action="onboarding-back" data-step="${state.onboardingStage - 1}">Back</button>` : "<span></span>"}<button class="button primary" data-action="${complete ? "accept" : "onboarding-next"}" ${complete ? "" : `data-step="${nextStage}"`}>${escapeHTML(nextLabel)}</button></footer>`;
}
function onboarding() {
  const stage = state.onboardingStage;
  const directionName = DIRECTIONS[state.direction].short;
  const materialName = onboardingMaterialContent[state.material].title;
  const evaluation = evaluateDesign(state);
  const budgetImpact = evaluation.remaining >= 0 ? `${evaluation.remaining} prototype units remain` : `${Math.abs(evaluation.remaining)} prototype units over budget`;
  let content = "";

  if (stage === 1) content = `<div class="onboarding-copy"><p class="eyebrow">01 · Career selection</p><h1>Fashion Designer</h1><p class="onboarding-lead">Shape an outfit concept by balancing a creative direction, material choices and a limited prototype budget.</p><div class="onboarding-role-note"><span>Your role</span><p>Translate a youth fashion brief into one coherent, explainable design concept.</p></div></div>${onboardingActions("Begin experience", 2)}`;
  if (stage === 2) content = `<div class="onboarding-copy"><p class="eyebrow">02 · Scenario briefing</p><h1>A small capsule look for a youth fashion brand.</h1><p class="onboarding-lead">You are designing a small capsule look for a youth fashion brand.</p><dl class="onboarding-deliverable"><div><dt>Deliverable</dt><dd>A coherent outfit concept</dd></div></dl></div>${onboardingActions("Review the brief", 3)}`;
  if (stage === 3) content = `<div class="onboarding-copy"><p class="eyebrow">03 · Understand the brief</p><h1>Know what the concept needs to hold together.</h1><dl class="onboarding-brief-grid"><div><dt>Target user</dt><dd>Youth fashion audience</dd></div><div><dt>Style direction</dt><dd>Selected in next step</dd></div><div><dt>Budget</dt><dd>Limited production budget</dd></div><div><dt>Occasion</dt><dd>Define for your concept</dd></div></dl></div>${onboardingActions("Choose direction", 4)}`;
  if (stage === 4) content = `<div class="onboarding-copy"><p class="eyebrow">04 · Inspiration &amp; direction</p><h1>Set the point of view.</h1><p class="onboarding-lead">Choose the direction that should guide the silhouette, palette and details.</p><div class="onboarding-options direction-options" role="group" aria-label="Design direction">${Object.entries(DIRECTIONS).map(([key, item]) => `<button type="button" class="onboarding-option ${state.direction === key ? "is-selected" : ""}" data-action="choose" data-field="direction" data-value="${key}" aria-pressed="${state.direction === key}"><span>${escapeHTML(item.short)}</span><p>${escapeHTML(item.description)}</p><small>${state.direction === key ? "Selected" : "Select direction"}</small></button>`).join("")}</div></div>${onboardingActions(`Continue with ${directionName}`, 5)}`;
  if (stage === 5) content = `<div class="onboarding-copy"><p class="eyebrow">05 · Material decision</p><h1>Choose where the budget works hardest.</h1><p class="onboarding-lead">Material changes the illustrative surface quality and the remaining prototype budget.</p><div class="onboarding-options material-options" role="group" aria-label="Material decision">${Object.entries(onboardingMaterialContent).map(([key, item]) => `<button type="button" class="onboarding-option material-option ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}"><span>${escapeHTML(item.title)}</span><ul>${item.points.map((point) => `<li>${escapeHTML(point)}</li>`).join("")}</ul><small>${state.material === key ? "Selected" : "Select material"}</small></button>`).join("")}</div><div class="onboarding-budget ${evaluation.remaining < 0 ? "is-pressure" : ""}"><span>Prototype budget impact</span><strong>${evaluation.cost} / 100 units used</strong><p>${budgetImpact}. Deterministic prototype simulation rules, not industry data.</p></div></div>${onboardingActions(`Continue with ${materialName}`, 5, { complete: true })}`;

  return `<main class="onboarding-shell"><header class="onboarding-header"><span class="onboarding-brand">Dream <em>Creator</em></span><span>Fashion designer experience</span></header>${onboardingProgress()}<section class="onboarding-stage" aria-label="${escapeHTML(onboardingSteps[stage - 1])} stage"><div class="onboarding-stage-number" aria-hidden="true">${String(stage).padStart(2, "0")}</div><div class="onboarding-panel">${content}</div><aside class="onboarding-context"><span>Experience</span><strong>Fashion Designer</strong><p>Make choices, see their consequences and carry the result into the existing design workspace.</p><small>Progress saves in this browser.</small></aside></section></main>`;
}
function welcome() { return onboarding(); }
function briefStrip() { const evaluation = evaluateDesign(state); const submitted = latestSubmission(); const changed = submitted && !sameDesign(submitted, state); const task = state.activePanel === "reflection" ? "Reflect on the experience" : changed ? "Refine and resubmit" : submitted ? "Review submitted concept" : evaluation.canSubmit ? "Submit first concept" : "Resolve budget pressure"; const phase = state.activePanel === "reflection" ? "08 · Reflection on fit" : state.activePanel === "review" ? "07 · Feedback & revision" : "06 · Design task"; const constraint = evaluation.remaining >= 0 ? `${evaluation.remaining} prototype units remain` : `${Math.abs(evaluation.remaining)} prototype units over budget`; return `<aside class="brief-strip" aria-label="Project brief"><div class="brief-heading"><span class="eyebrow">Project brief</span><h2>${brief.title}</h2></div><section class="brief-task" aria-label="Current task"><span>${phase}</span><strong>${task}</strong></section><div class="brief-fact"><span>Target user</span><p>${brief.audience}</p></div><div class="brief-fact"><span>Direction</span><p>${escapeHTML(DIRECTIONS[state.direction].short)}</p></div><div class="brief-fact"><span>Material</span><p>${escapeHTML(onboardingMaterialContent[state.material].title)}</p></div><div class="brief-fact"><span>Budget</span><p>${evaluation.cost} / ${evaluation.budget} prototype units used</p></div><div class="brief-fact brief-constraint"><span>Constraint</span><p>${constraint}</p></div><p class="simulation-note">Prototype simulation rules, not industry data.</p></aside>`; }
function inspiration() { return `<details class="inspiration"><summary><span><b>Inspiration drawer</b><small>Three curated prompts for this fictional brief</small></span><span>Open</span></summary><div class="inspiration-inner"><div class="section-heading"><div><p class="eyebrow">Direction desk</p><h2>Choose a starting thought</h2></div><p>Curated suggestions, not professional conclusions. Every choice remains editable in the workspace.</p></div><div class="inspiration-grid">${suggestions.map((item) => `<article class="inspiration-card ${state.selectedInspiration === item.id ? "is-selected" : ""}"><div class="inspiration-top"><span>${escapeHTML(item.mood)}</span><span>${state.selectedInspiration === item.id ? "Applied" : "Suggestion"}</span></div><h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.rationale)}</p><dl><div><dt>Palette</dt><dd>${escapeHTML(item.palette)}</dd></div><div><dt>Silhouette</dt><dd>${escapeHTML(item.silhouette)}</dd></div><div><dt>Material</dt><dd>${escapeHTML(item.material)}</dd></div></dl><button class="button ${state.selectedInspiration === item.id ? "quiet" : ""}" data-action="apply" data-id="${item.id}">${state.selectedInspiration === item.id ? "Applied to workspace" : "Use this direction"}</button></article>`).join("")}</div></div></details>`; }
function controls() { return `<section class="controls-panel" aria-label="Design controls"><div class="control-title"><strong>06 · Design task</strong><span>Live draft</span></div><fieldset class="look-fieldset"><legend>Look</legend><div class="chips look-chips">${MODEL_ASSETS.looks.map((look) => `<button type="button" class="chip look-chip ${state.selectedLook === look.id ? "is-selected" : ""}" data-action="look" data-look="${look.id}" aria-pressed="${state.selectedLook === look.id}"><span>${look.label}</span>${look.available ? "" : "<small>Prototype</small>"}</button>`).join("")}</div></fieldset><fieldset><legend>Direction</legend><div class="chips">${chips(DIRECTIONS, "direction")}</div></fieldset><fieldset><legend>Silhouette</legend><div class="chips">${chips(SILHOUETTES, "silhouette")}</div></fieldset><fieldset><legend>Material</legend><div class="chips">${chips(MATERIALS, "material")}</div></fieldset><fieldset><legend>Color</legend><div class="chips swatches">${Object.entries(PALETTES).map(([key, item]) => `<button class="chip palette-chip ${state.palette === key ? "is-selected" : ""}" data-action="choose" data-field="palette" data-value="${key}" aria-pressed="${state.palette === key}" aria-label="${item.label}"><i style="--a:${item.primary};--b:${item.secondary}"></i><span>${item.label}</span></button>`).join("")}</div></fieldset><fieldset><legend>Details</legend><div class="chips">${details()}</div></fieldset></section>`; }
function live(evaluation) { const signal = signals(evaluation); const remaining = evaluation.remaining >= 0 ? `${evaluation.remaining} left` : `${Math.abs(evaluation.remaining)} over`; return `<aside class="live-panel"><div class="inspector-section-title"><strong>Budget &amp; constraints</strong><span>Live prototype rules</span></div><div class="budget-readout ${evaluation.remaining < 0 ? "is-pressure" : ""}"><strong>${evaluation.cost}<small>/ 100</small></strong><span>${remaining}</span></div><div class="budget-bar" aria-label="${evaluation.cost} of 100 prototype budget units used"><i style="width:${Math.min(evaluation.cost, 100)}%"></i></div><div class="signal"><span>Direction</span><p>${signal.direction}</p></div><div class="signal"><span>Everyday use</span><p>${signal.use}</p></div><div class="signal reflection-gate" id="reflection-gate-message"><span>Reflection</span><p>${escapeHTML(reflectionGateReason(evaluation))}</p></div><p class="rule-explanation">${escapeHTML(contributors())}. Prototype simulation rules; not production estimates.</p></aside>`; }
function draftComparison({ compact = false } = {}) { const submitted = latestSubmission(); if (!submitted || sameDesign(submitted, state)) return ""; const current = evaluateDesign(state), submittedEvaluation = evaluateDesign(submitted); const rows = [["Direction", DIRECTIONS[submitted.direction].label, DIRECTIONS[state.direction].label], ["Material", MATERIALS[submitted.material].label, MATERIALS[state.material].label], ["Silhouette", SILHOUETTES[submitted.silhouette].label, SILHOUETTES[state.silhouette].label], ["Palette", PALETTES[submitted.palette].label, PALETTES[state.palette].label], ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None", state.details.length ? state.details.map((key) => DETAILS[key].label).join(", ") : "None"]]; return `<section class="draft-compare ${compact ? "is-compact" : ""}" aria-label="Last submitted design compared with current draft"><div class="draft-compare-copy"><p class="eyebrow">Revision in progress</p><p>Last submitted <b>→</b> current draft</p><dl class="change-rows">${rows.map(([name, before, after]) => `<div class="${before === after ? "is-unchanged" : "is-changed"}"><dt>${name}</dt><dd>${escapeHTML(before)} <b>→</b> ${escapeHTML(after)}</dd></div>`).join("")}</dl><small>Budget: ${submittedEvaluation.cost} → ${current.cost} units (${current.cost - submittedEvaluation.cost >= 0 ? "+" : ""}${current.cost - submittedEvaluation.cost}). Everyday use: ${signals(submittedEvaluation).use} → ${signals(current).use}.</small></div>${compact ? "" : `<div class="draft-figures"><div>${garmentSVG(submitted, true)}<span>Submitted</span></div><div>${garmentSVG(state, true)}<span>Draft</span></div></div>`}</section>`; }
function viewer() { const activeLook = MODEL_ASSETS.looks.find((look) => look.id === state.selectedLook) || MODEL_ASSETS.looks[0]; return `<section class="canvas viewer-viewport" aria-label="Interactive garment design viewport" aria-busy="true"><div class="viewer-renderer" data-renderer="threejs-fashion-studio"><div class="viewer-renderer-label" data-viewer-asset-label>${activeLook.label.toUpperCase()}</div><div class="viewer-webgl" data-three-viewer data-loading="true"></div><div class="viewer-loading" data-viewer-loading role="status"><span aria-hidden="true"></span><p>Loading fitting assets</p></div><div class="viewer-stage-actions" aria-label="Viewer controls"><button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="orbit" aria-label="Orbit" title="Orbit" aria-pressed="false"><span aria-hidden="true">↻</span></button><button type="button" class="viewer-tool viewer-tool-icon" data-viewer-action="reset" aria-label="Reset" title="Reset view"><span aria-hidden="true">⌂</span></button></div><div class="viewer-views" role="group" aria-label="Garment view"><button type="button" class="viewer-tool" data-viewer-action="front">Front</button><button type="button" class="viewer-tool" data-viewer-action="side">Side</button><button type="button" class="viewer-tool" data-viewer-action="back">Back</button></div><div class="viewer-status" data-viewer-status aria-live="polite">Drag to orbit. Scroll or pinch to zoom.</div><div class="viewer-svg-fallback" data-svg-fallback hidden><div class="viewer-renderer-label">SVG fallback</div><div class="canvas-figure">${garmentSVG()}</div></div></div></section>`; }
function workbench() {
  const evaluation = evaluateDesign(state), overBy = Math.abs(evaluation.remaining);
  const reviewMode = state.activePanel === "review" && latestSubmission();
  const reflectionMode = state.activePanel === "reflection" && latestCanReflect();
  const inspector = reviewMode ? review() : reflectionMode ? reflection() : `${controls()}${live(evaluation)}${draftComparison()}${inspiration()}`;
  const savedState = state.saveUnavailable ? "Saving unavailable" : state.submissions.length ? `${state.submissions.length} review${state.submissions.length === 1 ? "" : "s"} saved` : "Draft saved locally";
  const action = reviewMode
    ? `<div class="submission-bar review-action-bar"><div><span class="action-state">07 · Feedback &amp; revision</span><p>Submitted snapshot · consequences stay beside the fitting stage</p></div>${latestCanReflect() ? '<button class="button" data-action="reflection">Continue to reflection</button>' : ""}</div>`
    : reflectionMode
      ? `<div class="submission-bar"><div><span class="action-state">08 · Reflection on fit</span><p>Short notes save in this browser</p></div><button class="button" data-action="review">Review experience</button></div>`
      : `<div class="submission-bar ${evaluation.canSubmit ? "" : "is-blocked"}"><div><span class="action-state">06 · Design task</span><p>${evaluation.canSubmit ? savedState : `Blocked · ${overBy} prototype unit${overBy === 1 ? "" : "s"} over budget`}</p></div><button class="button primary" data-action="submit" ${evaluation.canSubmit ? "" : "disabled aria-describedby=\"submission-blocked-note\""}>${evaluation.canSubmit ? state.submissions.length ? "Resubmit concept" : "Submit concept" : "Submission blocked"}</button></div>`;
  return `<section class="workbench" id="workbench"><div class="workbench-grid">${viewer()}<aside class="studio-tools" aria-label="Design inspector">${inspector}</aside></div>${action}</section>`;
}
function history() { return state.submissions.length ? `<ol class="history-list">${state.submissions.map((entry, index) => `<li><span>Review ${String(index + 1).padStart(2, "0")}</span><strong>${entry.cost} / 100</strong><p>${escapeHTML((entry.changes || ["Submitted concept"]).join(" · "))}</p></li>`).join("")}</ol>` : ""; }
function comparison() { if (state.submissions.length < 2) return ""; const before = state.submissions.at(-2), after = state.submissions.at(-1), changes = describeChanges(before, after); return `<section class="compare"><div class="section-heading"><div><p class="eyebrow">Revision comparison</p><h2>See the decision move.</h2></div><p>${escapeHTML(changes.join(" · "))}</p></div><div class="compare-grid"><article><span>Earlier submission</span><div class="compare-figure">${garmentSVG(before, true)}</div><p>${before.cost} / 100 prototype units</p></article><article><span>Current submission</span><div class="compare-figure">${garmentSVG(after, true)}</div><p>${after.cost} / 100 prototype units</p></article></div></section>`; }
function review() { const submitted = latestSubmission(); const evaluation = evaluateDesign(submitted || state), signal = signals(evaluation); const changed = submitted && !sameDesign(submitted, state); const labels = ["Budget consequence", "Brief fit", "Design constraints"]; const snapshot = [["Direction", DIRECTIONS[submitted.direction].label], ["Silhouette", SILHOUETTES[submitted.silhouette].label], ["Material", MATERIALS[submitted.material].label], ["Palette", PALETTES[submitted.palette].label], ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None"]]; return `<section class="review-inspector" id="review" aria-label="Submitted concept review"><header class="review-inspector-heading"><div><p class="eyebrow">07 · Feedback &amp; revision</p><strong>Submitted snapshot</strong></div><span>Review ${String(state.submissions.length).padStart(2, "0")}</span></header><dl class="review-snapshot">${snapshot.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl><section class="review-status" aria-label="Budget and constraint result"><div><span>Budget consequence</span><strong>${evaluation.cost} <small>/ 100</small></strong></div><p>${evaluation.remaining >= 0 ? `${evaluation.remaining} prototype units remain` : `${Math.abs(evaluation.remaining)} prototype units over budget`}</p><p><b>Material choice</b> ${escapeHTML(MATERIALS[submitted.material].note)}</p><p><b>Brief fit</b> ${escapeHTML(signal.direction)}. ${escapeHTML(signal.use)}.</p><p><b>Constraint status</b> ${evaluation.canSubmit ? "Within the prototype budget" : "Requires another revision"}</p></section><section class="review-feedback" aria-label="Trade-off feedback">${evaluation.feedback.map((item, index) => `<article><span>${labels[index] || "Trade-off"}</span><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.body)}</p><small>${escapeHTML(item.action)}</small></article>`).join("")}</section>${changed ? `<div class="review-draft-comparison">${draftComparison({ compact: true })}</div>` : '<p class="review-current-note">Current draft matches the submitted snapshot.</p>'}<div class="review-revise"><div><span>Next step</span><p>Return to the design tools, adjust the current draft, then resubmit.</p></div><button class="button primary" data-action="workspace" aria-label="Return to workspace">Revise</button></div><p class="simulation-note">Deterministic prototype rules; not a judgment of design quality or career fit.</p></section>`; }
function reflection() { return `<section class="reflection-panel" id="reflection"><div class="section-heading"><div><p class="eyebrow">08 · Reflection on fit</p><h1>Reflect on the experience.</h1></div></div><p class="reflection-intro">Use a few words to notice how the task felt. Your notes stay in this browser.</p><div class="reflection-grid">${prompts.map(([key, topic, prompt]) => `<label class="reflection-card" for="reflection-${key}"><span><b>${escapeHTML(topic)}</b> · ${escapeHTML(prompt)}</span><textarea id="reflection-${key}" data-reflection="${key}" maxlength="280" placeholder="Write a short reflection…">${escapeHTML(state.reflections[key])}</textarea></label>`).join("")}</div><div class="reflection-footer"><p class="simulation-note">This experience helps you understand the work, not predict which career you should choose.</p><div class="button-stack"><button class="button" data-action="review">Review experience</button><button class="button primary" data-action="complete">Finish experience</button></div></div>${state.completed ? `<div class="completion-note" role="status">Experience finished. Your reflection is saved locally.</div>` : ""}</section>`; }
function shell() { const reflectionLocked = !latestCanReflect(), reflectionReason = reflectionGateReason(); return `<div class="app-shell"><header class="topbar"><button class="brand" data-action="workspace">Dream <em>Creator</em></button><nav aria-label="Rehearsal sections"><button class="nav-link ${state.activePanel === "workbench" ? "is-current" : ""}" data-action="workspace">Design</button><button class="nav-link ${state.activePanel === "review" ? "is-current" : ""}" data-action="review" ${state.submissions.length ? "" : "disabled"}>Review</button><button class="nav-link ${state.activePanel === "reflection" ? "is-current" : ""}" data-action="reflection" ${reflectionLocked ? `disabled aria-describedby="reflection-gate-message" title="${escapeHTML(reflectionReason)}"` : ""}>Reflection</button></nav><button class="button reset" data-action="reset">Restart</button></header><div class="content">${briefStrip()}<main class="main-content">${workbench()}</main></div></div>`; }
function render() {
  const app = document.querySelector("#app");
  const reusableViewport = state.acceptedBrief && activeViewer?.viewport?.isConnected ? activeViewer.viewport : null;
  if (reusableViewport) reusableViewport.remove();
  else if (activeViewer) disposeViewer();
  app.innerHTML = state.acceptedBrief ? shell() : welcome();
  if (!state.acceptedBrief) return;
  const replacement = app.querySelector(".viewer-viewport");
  if (reusableViewport && replacement) {
    replacement.replaceWith(reusableViewport);
    sync3DViewer();
  } else initialise3DViewer();
}
function apply(id) { const item = suggestions.find((entry) => entry.id === id); if (!item) return; setState({ ...item.choices, selectedInspiration: id, activePanel: "workbench" }); toast(`${item.title} is now in the workspace.`); }
function submit() { const evaluation = evaluateDesign(state); if (!evaluation.canSubmit) { toast(`Review unavailable: reduce the concept by ${Math.abs(evaluation.remaining)} prototype unit${Math.abs(evaluation.remaining) === 1 ? "" : "s"}.`); return; } const previous = state.submissions.at(-1) || null, snapshot = snapshotDesign(state); snapshot.changes = describeChanges(previous, snapshot); setState({ submissions: [...state.submissions, snapshot], feedbackViewed: true, revisionCount: Math.max(0, state.submissions.length), activePanel: "review", stage: 6, maxStage: Math.max(Number(state.maxStage || 0), 6) }); toast("Trade-off review saved."); }
function reset() { if (!window.confirm("Restart this rehearsal? Current prototype progress saved in this browser will be cleared.")) return; state = emptyState(); try { localStorage.removeItem(STORAGE_KEY); } catch { state.saveUnavailable = true; } render(); toast("Rehearsal restarted."); }
document.addEventListener("click", (event) => { const element = event.target.closest("[data-action]"); if (!element || element.disabled) return; const action = element.dataset.action; const focused = document.activeElement?.dataset?.value; const field = document.activeElement?.dataset?.field; if (action === "onboarding-next" || action === "onboarding-back") setState({ onboardingStage: Number(element.dataset.step) }); if (action === "accept") setState({ acceptedBrief: true, briefAccepted: true, constraintsReviewed: true, stage: 5, maxStage: 5 }); if (action === "look") switchGarmentLook(element.dataset.look); if (action === "choose" && ["direction", "material", "silhouette", "palette"].includes(element.dataset.field)) setState({ [element.dataset.field]: element.dataset.value, selectedInspiration: null }); if (action === "detail") { const key = element.dataset.value, values = state.details.includes(key) ? state.details.filter((item) => item !== key) : [...state.details, key]; setState({ details: values, selectedInspiration: null }); } if (action === "apply") apply(element.dataset.id); if (action === "submit") submit(); if (action === "workspace") setState({ activePanel: "workbench" }); if (action === "review" && state.submissions.length) setState({ activePanel: "review" }); if (action === "reflection" && latestCanReflect()) setState({ activePanel: "reflection" }); if (action === "complete" && latestCanReflect()) { setState({ completed: true }); toast("Reflection saved locally."); } if (action === "reset") reset(); requestAnimationFrame(() => { if (["workspace", "review", "reflection"].includes(action)) document.querySelector(".main-content")?.scrollIntoView({ block: "start" }); if (focused) document.querySelector(`[data-field="${field}"][data-value="${focused}"]`)?.focus() || document.querySelector(`[data-action="detail"][data-value="${focused}"]`)?.focus(); }); });
document.addEventListener("input", (event) => { const key = event.target.dataset.reflection; if (!key) return; state.reflections = { ...state.reflections, [key]: event.target.value }; persist(); });
window.addEventListener("keydown", (event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && state.acceptedBrief && state.activePanel === "workbench") submit(); });
render();
