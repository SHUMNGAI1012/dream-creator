import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "./vendor/examples/jsm/loaders/GLTFLoader.js";
import {
  CAREER_CATALOG,
  CAREER_IDS,
  DETAILS,
  DIRECTIONS,
  ENG_ARCHITECTURES,
  ENG_DEPLOYMENT,
  ENG_MODULES,
  ENG_RELIABILITY,
  MATERIALS,
  PALETTES,
  RES_DEPTH,
  RES_METHODS,
  RES_SCOPE,
  RES_SYNTHESIS,
  SILHOUETTES,
  createInitialCareerState,
  describeCareerChanges,
  evaluateCareer,
  evaluateDesign,
  initialState,
  snapshotCareer,
} from "./engine.mjs?v=18";

THREE.Cache.enabled = true;

const STORAGE_KEY = "dream-creator-rehearsal-v2";
const LEGACY_STORAGE_KEY = "dream-creator-fashion-prototype-v1";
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

const CAREER_CONFIG = {
  fashion: {
    constraintLabel: "Sampling Budget",
    brief: {
      eyebrow: "Project brief",
      title: "Neo-traditional concept capsule",
      lead: "Shape one layered neo-traditional silhouette balancing structural drape, modular details, and a hard 100-unit sampling budget.",
      targetLabel: "Scenario audience",
      targetValue: "Editorial stylists and costume designers balancing sculptural East Asian silhouettes with everyday movement",
      needLabel: "Design need",
      needValue: "Shape one cohesive layered concept look under a hard 100-unit sampling budget",
      ceiling: "Sampling Budget · 100u Resource Limit",
      scope: "Prototype simulation rules, not industry pricing",
      plateTitle: "Spec sheet · Look 01",
      enterCta: "Enter 3D studio →",
      returnCta: "Return to 3D studio →",
      studioLabel: "3D studio",
    },
    prompts: [
      ["process", "The design process", "What part of shaping the look held your attention?"],
      ["constraints", "Sampling budget cap", "How did the fictional user and 100u Sampling Budget clarify your choices?"],
      ["tradeoffs", "Making trade-offs", "Which trade-off did you decide to keep, change, or accept?"],
      ["revision", "Revising the design", "What changed when you returned to the studio after the review?"],
    ],
    reviewLabels: ["Sampling headroom", "Direction alignment", "Everyday wearability"],
    completeHeading: "Design rehearsal complete",
    studioAria: "Garment design controls",
    reflectionSubtitle: "Capture how the constraints and trade-offs felt while shaping this capsule look.",
  },
  engineer: {
    constraintLabel: "Sprint Capacity",
    brief: {
      eyebrow: "Sprint brief",
      title: "Ship a reliable Web MVP",
      lead: "Balance service topology, real-time and 3D modules, QA rigor, and deployment reach under a hard 100-unit Sprint Capacity limit.",
      targetLabel: "Product scope",
      targetValue: "Interactive Web product team preparing a public MVP release on constrained compute and engineering hours",
      needLabel: "Delivery need",
      needValue: "Deliver a stable, maintainable release within a 100-unit Sprint Capacity ceiling",
      ceiling: "Sprint Capacity · 100u Resource Limit",
      scope: "Prototype simulation rules, not benchmark telemetry",
      plateTitle: "System sheet · MVP",
      enterCta: "Enter Sprint studio →",
      returnCta: "Return to Sprint studio →",
      studioLabel: "Sprint studio",
    },
    prompts: [
      ["process", "Architecture trade-off", "Which technical layer carried the hardest trade-off in this Sprint?"],
      ["constraints", "Sprint capacity cap", "How did the 100u Sprint Capacity limit reshape your initial stack plan?"],
      ["tradeoffs", "Scope vs. reliability", "What module or ops guardrail did you cut, simplify, or protect?"],
      ["revision", "Post-review iteration", "What changed in stability or delivery risk after your first review?"],
    ],
    reviewLabels: ["Sprint headroom", "Verification balance", "Deployment readiness"],
    completeHeading: "Sprint rehearsal complete",
    studioAria: "Software architecture controls",
    reflectionSubtitle: "Capture how the resource cap and reliability trade-offs shaped your engineering plan.",
  },
  researcher: {
    constraintLabel: "Fieldwork Bandwidth",
    brief: {
      eyebrow: "Field brief",
      title: "Career Image vs. Career Reality",
      lead: "Plan youth field research examining the gap between imagined career glamour and lived day-to-day constraints under a hard 100-unit fieldwork bandwidth.",
      targetLabel: "Research focus",
      targetValue: "Youth exploring creative, technical, and research careers with uneven expectations of daily work reality",
      needLabel: "Inquiry goal",
      needValue: "Surface genuine workflow friction without over-claiming beyond a 100-unit fieldwork bandwidth",
      ceiling: "Fieldwork Bandwidth · 100u Resource Limit",
      scope: "Prototype simulation rules, not statistical prevalence",
      plateTitle: "Evidence sheet · Field",
      enterCta: "Enter Field studio →",
      returnCta: "Return to Field studio →",
      studioLabel: "Field studio",
    },
    prompts: [
      ["process", "Method selection", "Which fieldwork trade-off shaped what reality signals you could capture?"],
      ["constraints", "Bandwidth & sample cap", "How did the 100u Fieldwork Bandwidth force choices between depth and breadth?"],
      ["tradeoffs", "Evidence boundaries", "Which claims stayed Confirmed vs. Hypothesis or Unverified, and why?"],
      ["revision", "Refining validity", "What changed in synthesis rigor or bias risk across revisions?"],
    ],
    reviewLabels: ["Bandwidth headroom", "Evidence boundaries", "Sample scope"],
    completeHeading: "Research rehearsal complete",
    studioAria: "Field research plan controls",
    reflectionSubtitle: "Capture how fieldwork constraints shaped your evidence boundaries and over-claiming guardrails.",
  },
};

const safe = (value, set, fallback) => (Object.hasOwn(set, value) ? value : fallback);
const escapeHTML = (value = "") => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");

function normalizeArrayField(raw, validObj, fallback) {
  if (!Array.isArray(raw)) return [...fallback];
  const validSet = new Set(raw.filter((key) => Object.hasOwn(validObj, key)));
  return Object.keys(validObj).filter((key) => validSet.has(key));
}

function normalizeDetails(rawDetails) {
  return normalizeArrayField(rawDetails, DETAILS, initialState.details);
}

function normalizeReflections(raw = {}, careerId = "fashion") {
  const clean = {};
  const list = CAREER_CONFIG[careerId]?.prompts || CAREER_CONFIG.fashion.prompts;
  for (const [key] of list) {
    clean[key] = typeof raw?.[key] === "string" ? raw[key].slice(0, 280) : "";
  }
  return clean;
}

function emptyCareerState(careerId) {
  return {
    ...createInitialCareerState(careerId),
    career: careerId,
    acceptedBrief: false,
    reviewVisited: false,
    activePanel: "brief",
    selectedLook: "look-01",
    maxStage: 0,
  };
}

function mapLegacyPanel(panel) {
  if (panel === "workbench" || panel === "studio") return "studio";
  if (panel === "reflection" || panel === "reflect") return "reflect";
  if (panel === "review") return "review";
  if (panel === "brief") return "brief";
  return null;
}

function normalizeCareerData(careerId, raw = {}) {
  const base = emptyCareerState(careerId);
  const merged = { ...base, ...(raw && typeof raw === "object" ? raw : {}), career: careerId };
  if (careerId === "engineer") {
    const baseInit = createInitialCareerState("engineer");
    return {
      ...merged,
      architecture: safe(merged.architecture, ENG_ARCHITECTURES, baseInit.architecture),
      modules: normalizeArrayField(merged.modules, ENG_MODULES, baseInit.modules),
      reliability: safe(merged.reliability, ENG_RELIABILITY, baseInit.reliability),
      deployment: safe(merged.deployment, ENG_DEPLOYMENT, baseInit.deployment),
      reflections: normalizeReflections(merged.reflections, "engineer"),
    };
  }
  if (careerId === "researcher") {
    const baseInit = createInitialCareerState("researcher");
    return {
      ...merged,
      method: safe(merged.method, RES_METHODS, baseInit.method),
      depth: normalizeArrayField(merged.depth, RES_DEPTH, baseInit.depth),
      synthesis: safe(merged.synthesis, RES_SYNTHESIS, baseInit.synthesis),
      scope: safe(merged.scope, RES_SCOPE, baseInit.scope),
      reflections: normalizeReflections(merged.reflections, "researcher"),
    };
  }
  return {
    ...merged,
    direction: safe(merged.direction, DIRECTIONS, initialState.direction),
    material: safe(merged.material, MATERIALS, initialState.material),
    silhouette: safe(merged.silhouette, SILHOUETTES, initialState.silhouette),
    palette: safe(merged.palette, PALETTES, initialState.palette),
    details: normalizeDetails(merged.details),
    reflections: normalizeReflections(merged.reflections, "fashion"),
  };
}

function cleanSubmission(careerId, entry) {
  if (!entry || typeof entry !== "object") return null;
  const out = normalizeCareerData(careerId, entry);
  if (careerId === "fashion") {
    out.preview = typeof entry.preview === "string" && entry.preview.startsWith("data:image/") ? entry.preview : "";
  }
  return out;
}

function hydrateCareerSlot(careerId, saved) {
  const base = emptyCareerState(careerId);
  if (!saved || typeof saved !== "object") return base;
  const normalized = normalizeCareerData(careerId, saved);
  const submissions = Array.isArray(saved.submissions)
    ? saved.submissions.map((item) => cleanSubmission(careerId, item)).filter(Boolean)
    : [];
  const acceptedBrief = Boolean(saved.acceptedBrief || saved.briefAccepted || Number(saved.stage) > 0 || submissions.length);
  const reviewVisited = Boolean(saved.reviewVisited || saved.completed || saved.activePanel === "review");
  const latest = submissions.at(-1) || null;
  const canReflect = Boolean(latest && evaluateCareer(careerId, latest).canSubmit && reviewVisited);
  let activePanel = mapLegacyPanel(saved.activePanel) || (acceptedBrief ? "studio" : "brief");
  if (activePanel === "review" && !submissions.length) activePanel = acceptedBrief ? "studio" : "brief";
  if (activePanel === "reflect" && !canReflect) activePanel = submissions.length ? "review" : (acceptedBrief ? "studio" : "brief");
  return {
    ...base,
    ...normalized,
    submissions,
    acceptedBrief,
    reviewVisited,
    activePanel,
    selectedLook: MODEL_ASSETS.looks.some((item) => item.id === saved.selectedLook) ? saved.selectedLook : "look-01",
    maxStage: Math.max(Number(saved.maxStage || 0), Number(saved.stage || 0)),
  };
}

function loadStore() {
  const fresh = {
    version: 2,
    activeCareer: null,
    saveUnavailable: false,
    careers: {
      fashion: emptyCareerState("fashion"),
      engineer: emptyCareerState("engineer"),
      researcher: emptyCareerState("researcher"),
    },
  };
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && parsed.version === 2 && parsed.careers) {
        for (const id of CAREER_IDS) {
          fresh.careers[id] = hydrateCareerSlot(id, parsed.careers[id]);
        }
        return fresh;
      }
    }
    const rawLegacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) {
      const legacy = JSON.parse(rawLegacy);
      if (legacy && legacy.version === 1) {
        fresh.careers.fashion = hydrateCareerSlot("fashion", legacy);
      }
    }
  } catch { /* ignore storage read errors */ }
  return fresh;
}

let store = loadStore();
let state = store.careers.fashion;
let toastTimer;
let activeViewer = null;
let reviewPreviewMode = "submitted";
let isSubmitting = false;

function activeCareerId() {
  return CAREER_IDS.includes(store.activeCareer) ? store.activeCareer : "fashion";
}

function syncActiveStateRef() {
  state = store.careers[activeCareerId()];
}

function persist() {
  const cid = activeCareerId();
  if (store.activeCareer) {
    store.careers[cid].updatedAt = new Date().toISOString();
    store.careers[cid].maxStage = Math.max(Number(store.careers[cid].maxStage || 0), store.careers[cid].acceptedBrief ? 1 : 0);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    store.saveUnavailable = false;
    return true;
  } catch {
    try {
      const slim = {
        ...store,
        careers: {
          ...store.careers,
          fashion: {
            ...store.careers.fashion,
            submissions: store.careers.fashion.submissions.map((item) => ({ ...item, preview: "" })),
          },
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      store.saveUnavailable = false;
      return true;
    } catch {
      store.saveUnavailable = true;
      return false;
    }
  }
}

function setState(patch, renderNow = true) {
  const cid = activeCareerId();
  store.careers[cid] = normalizeCareerData(cid, { ...store.careers[cid], ...patch });
  syncActiveStateRef();
  persist();
  if (renderNow) render();
}

function toast(message) {
  clearTimeout(toastTimer);
  document.querySelector(".toast")?.remove();
  const element = document.createElement("div");
  element.className = "toast";
  element.textContent = message;
  document.body.append(element);
  toastTimer = setTimeout(() => element.remove(), 2600);
}

function design(source = state, careerId = activeCareerId()) {
  if (careerId === "engineer") {
    return {
      architecture: source.architecture,
      modules: normalizeArrayField(source.modules, ENG_MODULES, []),
      reliability: source.reliability,
      deployment: source.deployment,
    };
  }
  if (careerId === "researcher") {
    return {
      method: source.method,
      depth: normalizeArrayField(source.depth, RES_DEPTH, []),
      synthesis: source.synthesis,
      scope: source.scope,
    };
  }
  return {
    direction: source.direction,
    material: source.material,
    silhouette: source.silhouette,
    palette: source.palette,
    details: normalizeDetails(source.details),
  };
}

function sameDesign(first, second, careerId = activeCareerId()) {
  return JSON.stringify(design(first, careerId)) === JSON.stringify(design(second, careerId));
}
function latestSubmission() { return state.submissions.at(-1) || null; }
function latestCanReflect() {
  const latest = latestSubmission();
  return Boolean(latest && evaluateCareer(activeCareerId(), latest).canSubmit && state.reviewVisited);
}
function activeDesignSource() {
  if (state.activePanel === "review" && reviewPreviewMode === "submitted" && latestSubmission()) return latestSubmission();
  return state;
}
function reflectionGateReason(currentEvaluation = evaluateCareer(activeCareerId(), state)) {
  if (latestCanReflect()) return "Available in stage 04";
  if (latestSubmission()) {
    return evaluateCareer(activeCareerId(), latestSubmission()).canSubmit
      ? "Open 03 Review before entering reflection"
      : "Submit a revised plan within the 100u resource limit to open reflection";
  }
  return currentEvaluation.canSubmit ? "Submit your plan in review to open reflection" : "Bring usage within the 100u resource limit and submit first";
}

function iconSVG(pathMarkup) {
  return `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pathMarkup}</svg>`;
}
const lockIcon = iconSVG('<rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>');
const checkIcon = iconSVG('<path d="M3.5 8.2 6.5 11.2 12.5 4.8"/>');

function engineerSnapshotSVG(source) {
  const ev = evaluateCareer("engineer", source);
  const mono = source.architecture === "monolith";
  const mods = source.modules || [];
  const activeStroke = "#E5E5EA";
  const dimCol = "#2C2C32";
  const strokeCol = "#52525B";
  return `<svg viewBox="0 0 120 150" class="snapshot-svg" aria-hidden="true">
    <rect width="120" height="150" fill="#0B0B0E"/>
    <rect x="16" y="18" width="88" height="22" rx="4" fill="#18181D" stroke="${strokeCol}"/>
    <text x="60" y="33" text-anchor="middle" fill="#F5F5F7" font-size="9" font-family="Geist Mono, monospace">${mono ? "Monolith" : "Microsvc"}</text>
    <line x1="60" y1="40" x2="60" y2="56" stroke="${strokeCol}" stroke-width="1.5"/>
    <rect x="16" y="56" width="26" height="24" rx="4" fill="${mods.includes("realtime") ? "rgba(255,255,255,0.12)" : "#16161A"}" stroke="${mods.includes("realtime") ? activeStroke : dimCol}"/>
    <rect x="47" y="56" width="26" height="24" rx="4" fill="${mods.includes("pipeline3d") ? "rgba(255,255,255,0.12)" : "#16161A"}" stroke="${mods.includes("pipeline3d") ? activeStroke : dimCol}"/>
    <rect x="78" y="56" width="26" height="24" rx="4" fill="${mods.includes("analytics") ? "rgba(255,255,255,0.12)" : "#16161A"}" stroke="${mods.includes("analytics") ? activeStroke : dimCol}"/>
    <text x="29" y="71" text-anchor="middle" fill="#F5F5F7" font-size="8" font-family="Geist Mono, monospace">Sync</text>
    <text x="60" y="71" text-anchor="middle" fill="#F5F5F7" font-size="8" font-family="Geist Mono, monospace">3D</text>
    <text x="91" y="71" text-anchor="middle" fill="#F5F5F7" font-size="8" font-family="Geist Mono, monospace">Data</text>
    <rect x="16" y="96" width="88" height="18" rx="4" fill="#16161B" stroke="${strokeCol}"/>
    <text x="60" y="108" text-anchor="middle" fill="#A1A1A6" font-size="8" font-family="Geist Mono, monospace">${escapeHTML(ENG_RELIABILITY[source.reliability].label.slice(0, 12))}</text>
    <text x="60" y="134" text-anchor="middle" fill="#F5F5F7" font-size="11" font-family="Geist Mono, monospace">${ev.cost}/100u</text>
  </svg>`;
}

function researcherSnapshotSVG(source) {
  const ev = evaluateCareer("researcher", source);
  const { Confirmed, Hypothesis, Unverified } = ev.matrix.counts;
  const total = Math.max(1, Confirmed + Hypothesis + Unverified);
  const w1 = (Confirmed / total) * 88;
  const w2 = (Hypothesis / total) * 88;
  const w3 = Math.max(0, 88 - w1 - w2);
  return `<svg viewBox="0 0 120 150" class="snapshot-svg" aria-hidden="true">
    <rect width="120" height="150" fill="#0B0B0E"/>
    <rect x="16" y="22" width="${w1.toFixed(1)}" height="12" fill="#E5E5EA"/>
    <rect x="${(16 + w1).toFixed(1)}" y="22" width="${w2.toFixed(1)}" height="12" fill="#C89B54"/>
    <rect x="${(16 + w1 + w2).toFixed(1)}" y="22" width="${w3.toFixed(1)}" height="12" fill="#3A3A42"/>
    <text x="16" y="56" fill="#F5F5F7" font-size="9" font-family="Geist Mono, monospace">${Confirmed} Confirmed</text>
    <text x="16" y="74" fill="#D8B57C" font-size="9" font-family="Geist Mono, monospace">${Hypothesis} Hypothesis</text>
    <text x="16" y="92" fill="#86868B" font-size="9" font-family="Geist Mono, monospace">${Unverified} Unverified</text>
    <text x="16" y="114" fill="#A1A1A6" font-size="8" font-family="Geist Mono, monospace">Risk: ${escapeHTML(ev.matrix.overclaimRisk)}</text>
    <text x="60" y="136" text-anchor="middle" fill="#F5F5F7" font-size="11" font-family="Geist Mono, monospace">${ev.cost}/100u</text>
  </svg>`;
}

function lookPreviewFigure(source = state, { compact = false } = {}) {
  const cid = activeCareerId();
  if (cid === "engineer") {
    return `<figure class="look-snapshot ${compact ? "is-compact" : ""}">${engineerSnapshotSVG(source)}</figure>`;
  }
  if (cid === "researcher") {
    return `<figure class="look-snapshot ${compact ? "is-compact" : ""}">${researcherSnapshotSVG(source)}</figure>`;
  }
  const item = design(source, "fashion");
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
  activeViewer.renderer?.domElement?.remove();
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
    scene.background = new THREE.Color("#0A0A0A");
    scene.fog = new THREE.Fog("#0A0A0A", 22, 44);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(renderer.domElement);
    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;
    const materialSets = createMaterialTextureSets(renderer);
    const controls = new OrbitControls(camera, renderer.domElement);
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
    const fill = new THREE.DirectionalLight("#D6E0EE", 0.72);
    fill.position.set(-6.8, 3.2, 5.4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight("#FFFFFF", 2.4);
    rim.position.set(-5.4, 6.4, -6.2);
    scene.add(rim);
    const rimBack = new THREE.DirectionalLight("#DCE2EC", 1.55);
    rimBack.position.set(5.6, 4.4, -5.8);
    scene.add(rimBack);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 96), new THREE.MeshStandardMaterial({ color: "#111115", roughness: 0.88, metalness: 0.06 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.78; floor.receiveShadow = true; scene.add(floor);
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(3.86, 3.89, 96), new THREE.MeshBasicMaterial({ color: "#3A3A42", transparent: true, opacity: 0.65, side: THREE.DoubleSide }));
    floorRing.rotation.x = -Math.PI / 2; floorRing.position.y = -2.774; scene.add(floorRing);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(2.38, 2.40, 72), new THREE.MeshBasicMaterial({ color: "#2C2C33", transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    innerRing.rotation.x = -Math.PI / 2; innerRing.position.y = -2.775; scene.add(innerRing);
    const axisMaterial = new THREE.MeshBasicMaterial({ color: "#2E2E36", transparent: true, opacity: 0.45, side: THREE.DoubleSide });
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
    activeViewer = { scene, camera, renderer, controls, envRT, materialSets, resizeObserver, resize, frameId: null, host, viewport, mannequin, temporaryMannequin: true, garments, temporaryLooks, selectedLook: state.selectedLook, presets: { ...VIEW_PRESETS }, targetY: 0.55, detailTargetY: 0.73, activeView: "front", userInteracted: false };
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
    console.warn("Three.js viewer unavailable; showing SVG fallback.", error);
    host?.remove(); fallback.hidden = false; document.querySelector(".viewer-viewport")?.classList.add("is-svg-fallback");
    status.textContent = "3D viewer unavailable. Showing SVG fallback.";
  }
}
function chips(collection, field) { return Object.entries(collection).map(([key, item]) => `<button type="button" class="chip ${state[field] === key ? "is-selected" : ""}" data-action="choose" data-field="${field}" data-value="${key}" aria-pressed="${state[field] === key}">${escapeHTML(item.label)}</button>`).join(""); }
function details() { return Object.entries(DETAILS).map(([key, item]) => `<button type="button" class="chip ${state.details.includes(key) ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${state.details.includes(key)}">${escapeHTML(item.label)}</button>`).join(""); }
function signals(evaluation) {
  const cid = activeCareerId();
  if (cid === "engineer") {
    return {
      direction: evaluation.qaGap >= 2 ? "Verification trails stack complexity" : "Verification matches stack surface",
      use: evaluation.coherence >= 4 ? "Supports stable MVP release" : "Release risk requires tighter scope",
    };
  }
  if (cid === "researcher") {
    return {
      direction: evaluation.matrix.overclaimRisk === "High" || evaluation.matrix.overclaimRisk === "Elevated"
        ? `Over-claiming risk: ${evaluation.matrix.overclaimRisk}`
        : "Evidence boundaries stay grounded",
      use: `${evaluation.matrix.counts.Confirmed} confirmed · ${evaluation.matrix.counts.Hypothesis} hypothesis · ${evaluation.matrix.counts.Unverified} unverified`,
    };
  }
  return {
    direction: evaluation.coherence >= 4 ? "Choices reinforce the direction" : evaluation.coherence >= 3 ? "Direction is present; refine focal detail" : "Choices pull in different directions",
    use: evaluation.practicality >= 4 ? "Supports everyday movement" : evaluation.practicality >= 3 ? "Some movement trade-offs" : "Movement needs another look",
  };
}

function contributors() {
  const cid = activeCareerId();
  if (cid === "engineer") {
    const mods = (state.modules || []).length
      ? `${state.modules.map((key) => ENG_MODULES[key].label).join(" + ")} (${state.modules.reduce((sum, key) => sum + ENG_MODULES[key].cost, 0)}u)`
      : "No core modules (0u)";
    return [
      `${ENG_ARCHITECTURES[state.architecture].label} (${ENG_ARCHITECTURES[state.architecture].cost}u)`,
      mods,
      `${ENG_RELIABILITY[state.reliability].label} (${ENG_RELIABILITY[state.reliability].cost}u)`,
      `${ENG_DEPLOYMENT[state.deployment].label} (${ENG_DEPLOYMENT[state.deployment].cost}u)`,
    ].join(" · ");
  }
  if (cid === "researcher") {
    const probes = (state.depth || []).length
      ? `${state.depth.map((key) => RES_DEPTH[key].label).join(" + ")} (${state.depth.reduce((sum, key) => sum + RES_DEPTH[key].cost, 0)}u)`
      : "No depth probes (0u)";
    return [
      `${RES_METHODS[state.method].label} (${RES_METHODS[state.method].cost}u)`,
      probes,
      `${RES_SYNTHESIS[state.synthesis].label} (${RES_SYNTHESIS[state.synthesis].cost}u)`,
      `${RES_SCOPE[state.scope].label} (${RES_SCOPE[state.scope].cost}u)`,
    ].join(" · ");
  }
  const list = [`${MATERIALS[state.material].label} (${MATERIALS[state.material].cost}u)`, `${SILHOUETTES[state.silhouette].label} (${SILHOUETTES[state.silhouette].cost}u)`];
  list.push(state.details.length ? `${state.details.map((key) => DETAILS[key].label).join(" + ")} (${state.details.reduce((sum, key) => sum + DETAILS[key].cost, 0)}u)` : "No construction details (0u)");
  return list.join(" · ");
}

function budgetResolutionHint(evaluation) {
  if (evaluation.canSubmit) {
    const signal = signals(evaluation);
    return `${signal.direction} · ${signal.use}`;
  }
  const overBy = Math.abs(evaluation.remaining);
  const cid = activeCareerId();
  if (cid === "engineer") {
    if (state.architecture === "microservices" && (state.modules || []).length) {
      return `Over by ${overBy}u — switch to Modular Monolith (-18u) or trim a core module`;
    }
    if (state.architecture === "microservices") return `Over by ${overBy}u — switch to Modular Monolith (-18u)`;
    return `Over by ${overBy}u — defer a core module or simplify QA / deployment`;
  }
  if (cid === "researcher") {
    if (state.method === "contextual" && (state.depth || []).length) {
      return `Over by ${overBy}u — switch to Structured Questionnaire (-18u) or remove a field depth probe`;
    }
    if (state.method === "contextual") return `Over by ${overBy}u — switch to Structured Questionnaire (-18u)`;
    return `Over by ${overBy}u — remove one field depth probe or narrow participant scope`;
  }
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

function costBreakdown(source = state, careerId = activeCareerId()) {
  if (careerId === "engineer") {
    const base = 32;
    const arch = ENG_ARCHITECTURES[source.architecture].cost;
    const mods = (source.modules || []).reduce((sum, key) => sum + (ENG_MODULES[key]?.cost || 0), 0);
    const guard = ENG_RELIABILITY[source.reliability].cost + ENG_DEPLOYMENT[source.deployment].cost;
    const total = base + arch + mods + guard;
    const scale = Math.max(100, total);
    return {
      base, mat: arch, sil: mods, det: guard, total, scale,
      labels: ["Base", "Arch", "Modules", "QA+Deploy"],
      gatePct: (100 / scale) * 100,
      segments: [
        { key: "base", label: "Base", cost: base, pct: (base / scale) * 100 },
        { key: "mat", label: "Architecture", cost: arch, pct: (arch / scale) * 100 },
        { key: "sil", label: "Modules", cost: mods, pct: (mods / scale) * 100 },
        { key: "det", label: "QA & Deploy", cost: guard, pct: (guard / scale) * 100 },
      ],
    };
  }
  if (careerId === "researcher") {
    const base = 30;
    const method = RES_METHODS[source.method].cost;
    const depth = (source.depth || []).reduce((sum, key) => sum + (RES_DEPTH[key]?.cost || 0), 0);
    const rigor = RES_SYNTHESIS[source.synthesis].cost + RES_SCOPE[source.scope].cost;
    const total = base + method + depth + rigor;
    const scale = Math.max(100, total);
    return {
      base, mat: method, sil: depth, det: rigor, total, scale,
      labels: ["Base", "Method", "Depth", "Syn+Scope"],
      gatePct: (100 / scale) * 100,
      segments: [
        { key: "base", label: "Base", cost: base, pct: (base / scale) * 100 },
        { key: "mat", label: "Method", cost: method, pct: (method / scale) * 100 },
        { key: "sil", label: "Field depth", cost: depth, pct: (depth / scale) * 100 },
        { key: "det", label: "Synthesis & Scope", cost: rigor, pct: (rigor / scale) * 100 },
      ],
    };
  }
  const mat = MATERIALS[source.material].cost;
  const sil = SILHOUETTES[source.silhouette].cost;
  const det = (source.details || []).reduce((sum, key) => sum + (DETAILS[key]?.cost || 0), 0);
  const total = 42 + mat + sil + det;
  const scale = Math.max(100, total);
  return {
    base: 42, mat, sil, det, total, scale,
    labels: ["Base", "Fabric", "Fit", "Detail"],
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
  const [l0, l1, l2, l3] = b.labels;
  const label = CAREER_CONFIG[activeCareerId()].constraintLabel;
  return `<div class="seg-budget ${over ? "is-over" : ""}" aria-label="${b.total} of 100 ${escapeHTML(label)} units used"><div class="seg-track">${b.segments.map((s) => `<span class="seg-part seg-${s.key}" style="width:${s.pct.toFixed(2)}%" title="${s.label}: ${s.cost}u"></span>`).join("")}${over ? `<span class="seg-overflow" style="left:${b.gatePct.toFixed(2)}%;width:${overPct.toFixed(2)}%" aria-hidden="true"></span>` : ""}<i class="seg-gate" style="left:${b.gatePct.toFixed(2)}%" aria-hidden="true"></i></div><div class="seg-legend"><span>${l0} <b>${b.base}</b></span><span>${l1} <b>${b.mat}</b></span><span>${l2} <b>${b.sil}</b></span><span>${l3} <b>${b.det}</b></span></div></div>`;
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

function renderStagePreviewToggle(ariaLabel = "Preview source") {
  const submitted = latestSubmission();
  const showToggle = state.activePanel === "review" && submitted && !sameDesign(submitted, state);
  if (!showToggle) return "";
  return `<div class="stage-preview-toggle" role="group" aria-label="${escapeHTML(ariaLabel)}">
    <button type="button" class="stage-toggle-btn ${reviewPreviewMode === "submitted" ? "is-selected" : ""}" data-ui="preview-submitted" aria-pressed="${reviewPreviewMode === "submitted"}">Submitted look</button>
    <button type="button" class="stage-toggle-btn ${reviewPreviewMode === "draft" ? "is-selected" : ""}" data-ui="preview-draft" aria-pressed="${reviewPreviewMode === "draft"}">Current draft</button>
  </div>`;
}

function engineerArchitectureDiagram(source, ev, { plate = false } = {}) {
  const isMicro = source.architecture === "microservices";
  const mods = source.modules || [];
  const hasRT = mods.includes("realtime");
  const has3D = mods.includes("pipeline3d");
  const hasAnalytics = mods.includes("analytics");
  const over = ev.remaining < 0;
  const relLabel = ENG_RELIABILITY[source.reliability].label;
  const depLabel = ENG_DEPLOYMENT[source.deployment].label;
  const strokeActive = over ? "#FF6961" : "rgba(245, 245, 247, 0.52)";
  const strokeSubtle = "rgba(255, 255, 255, 0.18)";
  const strokeAlert = "#D99B43";
  const nodeFill = "#141418";
  const activeFill = over ? "rgba(255, 69, 58, 0.08)" : "rgba(255, 255, 255, 0.05)";
  const inactiveFill = "#0F0F12";

  const topologyMarkup = isMicro
    ? `
      <line x1="118" y1="155" x2="144" y2="155" stroke="${strokeActive}" stroke-width="1.5"/>
      <path d="M218 155 L236 155 L236 66 L254 66 M218 155 L254 155 M218 155 L236 155 L236 244 L254 244" fill="none" stroke="${strokeActive}" stroke-width="1.5" stroke-dasharray="4 3"/>
      <path d="M344 66 L364 66 L364 72 L384 72 M344 155 L384 155 M344 244 L364 244 L364 236 L384 236" fill="none" stroke="${strokeSubtle}" stroke-width="1.5" stroke-dasharray="4 3"/>
      <g>
        <rect x="144" y="108" width="74" height="94" rx="8" fill="${activeFill}" stroke="${strokeActive}" stroke-width="1.5"/>
        <text x="181" y="134" text-anchor="middle" fill="#A1A1A6" font-size="12" font-family="Geist Mono, monospace">Mesh</text>
        <text x="181" y="156" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="600" font-family="Geist, sans-serif">Gateway</text>
        <text x="181" y="182" text-anchor="middle" fill="${over ? "#FF6961" : "#A1A1A6"}" font-size="12" font-family="Geist Mono, monospace">Ops ${ev.opsComplexity}/5</text>
      </g>
      <g>
        <rect x="254" y="40" width="90" height="52" rx="8" fill="${nodeFill}" stroke="${strokeActive}"/>
        <text x="299" y="71" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="500" font-family="Geist, sans-serif">Auth svc</text>
        <rect x="254" y="129" width="90" height="52" rx="8" fill="${nodeFill}" stroke="${strokeActive}"/>
        <text x="299" y="160" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="500" font-family="Geist, sans-serif">Core API</text>
        <rect x="254" y="218" width="90" height="52" rx="8" fill="${nodeFill}" stroke="${strokeActive}"/>
        <text x="299" y="249" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="500" font-family="Geist, sans-serif">Sync bus</text>
      </g>`
    : `
      <line x1="118" y1="155" x2="156" y2="155" stroke="${strokeActive}" stroke-width="1.5"/>
      <path d="M336 155 L384 155 M358 155 L358 72 L384 72 M358 155 L358 236 L384 236" fill="none" stroke="${strokeSubtle}" stroke-width="1.5" stroke-dasharray="${hasRT || hasAnalytics ? "none" : "4 4"}"/>
      <g>
        <rect x="156" y="94" width="180" height="122" rx="10" fill="${activeFill}" stroke="${strokeActive}" stroke-width="1.5"/>
        <text x="246" y="122" text-anchor="middle" fill="#A1A1A6" font-size="12" font-family="Geist Mono, monospace">Single core</text>
        <text x="246" y="146" text-anchor="middle" fill="#F5F5F7" font-size="13" font-weight="600" font-family="Geist, sans-serif">Modular Monolith</text>
        <line x1="172" y1="164" x2="320" y2="164" stroke="${strokeSubtle}" stroke-width="1"/>
        <text x="246" y="186" text-anchor="middle" fill="${over ? "#FF6961" : "#A1A1A6"}" font-size="12" font-family="Geist Mono, monospace">In-process · Ops ${ev.opsComplexity}/5</text>
      </g>`;

  return `<svg class="arch-svg ${plate ? "is-compact" : ""}" viewBox="0 0 640 310" role="img" aria-label="System architecture and load topology for ${escapeHTML(ENG_ARCHITECTURES[source.architecture].label)}">
    ${topologyMarkup}
    <path d="M524 72 L536 72 L536 154 M524 154 L548 154 M524 236 L536 236 L536 154" fill="none" stroke="${strokeSubtle}" stroke-width="1.5"/>

    <g>
      <rect x="16" y="106" width="102" height="98" rx="10" fill="${nodeFill}" stroke="${has3D ? strokeActive : strokeSubtle}" stroke-width="1.5"/>
      <text x="67" y="132" text-anchor="middle" fill="#A1A1A6" font-size="12" font-family="Geist Mono, monospace">Client</text>
      <text x="67" y="154" text-anchor="middle" fill="#F5F5F7" font-size="13" font-weight="600" font-family="Geist, sans-serif">Web App</text>
      <rect x="24" y="168" width="86" height="24" rx="5" fill="${has3D ? activeFill : inactiveFill}" stroke="${has3D ? strokeActive : strokeSubtle}"/>
      <text x="67" y="184" text-anchor="middle" fill="${has3D ? "#F5F5F7" : "#86868B"}" font-size="12" font-family="Geist, sans-serif">${has3D ? "3D ON" : "No 3D"}</text>
    </g>

    <g>
      <rect x="384" y="42" width="140" height="60" rx="8" fill="${hasRT ? activeFill : inactiveFill}" stroke="${hasRT ? strokeActive : strokeSubtle}" stroke-dasharray="${hasRT ? "none" : "4 4"}"/>
      <text x="454" y="66" text-anchor="middle" fill="${hasRT ? "#F5F5F7" : "#86868B"}" font-size="12" font-weight="600" font-family="Geist, sans-serif">Real-time Sync</text>
      <text x="454" y="86" text-anchor="middle" fill="${hasRT ? "#A1A1A6" : "#6E6E73"}" font-size="12" font-family="Geist Mono, monospace">${hasRT ? "WS active" : "Deferred"}</text>

      <rect x="384" y="124" width="140" height="60" rx="8" fill="${nodeFill}" stroke="${ev.qaGap >= 2 ? strokeAlert : strokeSubtle}" stroke-width="1.5"/>
      <text x="454" y="148" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="600" font-family="Geist, sans-serif">${escapeHTML(relLabel)}</text>
      <text x="454" y="168" text-anchor="middle" fill="${ev.qaGap >= 2 ? strokeAlert : "#A1A1A6"}" font-size="12" font-family="Geist Mono, monospace">${ev.qaGap >= 2 ? "QA gap alert" : "QA aligned"}</text>

      <rect x="384" y="206" width="140" height="60" rx="8" fill="${hasAnalytics ? activeFill : inactiveFill}" stroke="${hasAnalytics ? strokeActive : strokeSubtle}" stroke-dasharray="${hasAnalytics ? "none" : "4 4"}"/>
      <text x="454" y="230" text-anchor="middle" fill="${hasAnalytics ? "#F5F5F7" : "#86868B"}" font-size="12" font-weight="600" font-family="Geist, sans-serif">Analytics Store</text>
      <text x="454" y="250" text-anchor="middle" fill="${hasAnalytics ? "#A1A1A6" : "#6E6E73"}" font-size="12" font-family="Geist Mono, monospace">${hasAnalytics ? "Events active" : "Deferred"}</text>
    </g>

    <g>
      <rect x="548" y="114" width="78" height="80" rx="10" fill="${nodeFill}" stroke="${source.deployment === "single" ? strokeSubtle : strokeActive}"/>
      <text x="587" y="138" text-anchor="middle" fill="#A1A1A6" font-size="12" font-family="Geist Mono, monospace">Edge</text>
      <text x="587" y="159" text-anchor="middle" fill="#F5F5F7" font-size="12" font-weight="600" font-family="Geist, sans-serif">${escapeHTML(depLabel.split(" ")[0])}</text>
      <text x="587" y="177" text-anchor="middle" fill="#A1A1A6" font-size="12" font-family="Geist, sans-serif">${escapeHTML(depLabel.split(" ").slice(1).join(" ") || "Deploy")}</text>
    </g>
  </svg>`;
}

function engineerStageMarkup(source = activeDesignSource(), { plate = false } = {}) {
  const ev = evaluateCareer("engineer", source);
  const arch = ENG_ARCHITECTURES[source.architecture];
  const mods = source.modules || [];
  const modSummary = mods.length ? mods.map((k) => ENG_MODULES[k].label).join(", ") : "Core only";
  const capacityPct = Math.min(100, Math.round((ev.cost / ev.budget) * 100));
  const opsPct = Math.round((ev.opsComplexity / 5) * 100);
  const stabilityPct = Math.round((ev.coherence / 5) * 100);

  return `<section class="canvas viewer-viewport diagram-viewport ${plate ? "is-plate-mode" : ""}" aria-label="Interactive system architecture and load risk diagram">
    <div class="diagram-renderer arch-stage" data-renderer="engineer-architecture-stage">
      ${plate ? "" : `<header class="diagram-head">
        <div class="stage-hud-left" data-stage-hud>
          <div class="viewer-renderer-label">Sprint MVP</div>
          <div class="stage-spec-tag" data-stage-spec>
            <strong>${escapeHTML(arch.label)}</strong>
            <span>${escapeHTML(modSummary)} · ${escapeHTML(ENG_RELIABILITY[source.reliability].label)} · ${escapeHTML(ENG_DEPLOYMENT[source.deployment].label)}</span>
          </div>
          ${renderStagePreviewToggle("Architecture preview source")}
        </div>
        <span class="diagram-status-tag ${ev.remaining < 0 ? "is-danger" : ""}">${ev.cost}/100u · ${ev.remaining < 0 ? `Over by ${Math.abs(ev.remaining)}u` : `${ev.remaining}u left`}</span>
      </header>`}
      <div class="diagram-canvas-wrap">
        ${engineerArchitectureDiagram(source, ev, { plate })}
      </div>
      ${plate ? "" : `<div class="arch-telemetry">
        <div class="arch-bars">
          <div class="arch-bar-row ${ev.remaining < 0 ? "is-danger" : ""}">
            <span>Sprint capacity</span>
            <i><b style="width:${capacityPct}%"></b></i>
            <em>${ev.cost}/100u</em>
          </div>
          <div class="arch-bar-row ${ev.opsComplexity >= 4 ? "is-warn" : ""}">
            <span>Ops complexity</span>
            <i><b style="width:${opsPct}%"></b></i>
            <em>${ev.opsComplexity}/5</em>
          </div>
          <div class="arch-bar-row">
            <span>Release stability</span>
            <i><b style="width:${stabilityPct}%"></b></i>
            <em>${ev.coherence}/5</em>
          </div>
        </div>
        <div class="risk-strip" aria-label="Active load and architecture risk flags">
          <span class="risk-label">Risk signals</span>
          <div class="risk-chips">${ev.riskTags.length ? ev.riskTags.map((tag) => `<span class="risk-chip">${escapeHTML(tag)}</span>`).join("") : '<span class="risk-chip is-calm">Balanced load profile</span>'}</div>
        </div>
      </div>`}
    </div>
  </section>`;
}

function researcherStageMarkup(source = activeDesignSource(), { plate = false } = {}) {
  const ev = evaluateCareer("researcher", source);
  const method = RES_METHODS[source.method];
  const { themes, counts, overclaimRisk, overclaimReason } = ev.matrix;
  const total = Math.max(1, counts.Confirmed + counts.Hypothesis + counts.Unverified);
  const pConf = ((counts.Confirmed / total) * 100).toFixed(1);
  const pHyp = ((counts.Hypothesis / total) * 100).toFixed(1);
  const pUnv = ((counts.Unverified / total) * 100).toFixed(1);
  const visibleThemes = plate ? themes.slice(0, 3) : themes;
  const riskClass = overclaimRisk === "High" ? "is-danger" : overclaimRisk === "Elevated" ? "is-warn" : overclaimRisk === "Low" ? "is-calm" : "";

  return `<section class="canvas viewer-viewport diagram-viewport ${plate ? "is-plate-mode" : ""}" aria-label="Interactive evidence boundary and research matrix">
    <div class="diagram-renderer evidence-stage" data-renderer="researcher-evidence-stage">
      ${plate ? "" : `<header class="diagram-head">
        <div class="stage-hud-left" data-stage-hud>
          <div class="viewer-renderer-label">Youth Field Study</div>
          <div class="stage-spec-tag" data-stage-spec>
            <strong>${escapeHTML(method.label)}</strong>
            <span>${escapeHTML(RES_SYNTHESIS[source.synthesis].label)} · ${escapeHTML(RES_SCOPE[source.scope].label)}</span>
          </div>
          ${renderStagePreviewToggle("Field study preview source")}
        </div>
        <span class="diagram-status-tag ${ev.remaining < 0 ? "is-danger" : ""}">${ev.cost}/100u · ${ev.remaining < 0 ? `Over by ${Math.abs(ev.remaining)}u` : `${ev.remaining}u left`}</span>
      </header>`}
      <div class="evidence-summary">
        <div class="evidence-counts">
          <span class="ev-stat is-confirmed"><b>${counts.Confirmed}</b> Confirmed</span>
          <span class="ev-stat is-hypothesis"><b>${counts.Hypothesis}</b> Hypothesis</span>
          <span class="ev-stat is-unverified"><b>${counts.Unverified}</b> Unverified</span>
        </div>
        <div class="evidence-bar" aria-label="${counts.Confirmed} confirmed, ${counts.Hypothesis} hypothesis, ${counts.Unverified} unverified inquiry themes">
          <span class="ev-seg is-confirmed" style="width:${pConf}%"></span>
          <span class="ev-seg is-hypothesis" style="width:${pHyp}%"></span>
          <span class="ev-seg is-unverified" style="width:${pUnv}%"></span>
        </div>
      </div>
      <div class="evidence-matrix" role="table" aria-label="Career Image vs Career Reality evidence boundaries">
        ${visibleThemes.map((row) => `<div class="evidence-row" role="row">
          <div class="evidence-claim" role="cell">
            <strong>${escapeHTML(row.claim)}</strong>
            ${plate ? "" : `<small>${escapeHTML(row.basis)}</small>`}
          </div>
          <span class="evidence-badge is-${row.status.toLowerCase()}" role="cell">${row.status}</span>
        </div>`).join("")}
      </div>
      ${plate ? "" : `<aside class="overclaim-banner ${riskClass}" aria-label="Over-claiming risk notice">
        <div class="overclaim-head">
          <span>Over-claiming guardrail</span>
          <strong>Risk: ${escapeHTML(overclaimRisk)}</strong>
        </div>
        <p>${escapeHTML(overclaimReason)}</p>
      </aside>`}
    </div>
  </section>`;
}

function careerStagePlate() {
  const cid = activeCareerId();
  if (cid === "engineer") return engineerStageMarkup(state, { plate: true });
  if (cid === "researcher") return researcherStageMarkup(state, { plate: true });
  return viewer({ plate: true });
}

function briefView() {
  const cid = activeCareerId();
  const cfg = CAREER_CONFIG[cid];
  const evaluation = evaluateCareer(cid, state);
  const over = evaluation.remaining < 0;

  let setupMarkup = "";
  let plateSubtitle = "";
  if (cid === "engineer") {
    plateSubtitle = ENG_ARCHITECTURES[state.architecture].label;
    setupMarkup = `
      <fieldset class="ctrl-group">
        <legend><span>Starting architecture</span><em>Highest resource impact</em></legend>
        <div class="material-cards">${Object.entries(ENG_ARCHITECTURES).map(([key, item]) => `<button type="button" class="mat-btn ${state.architecture === key ? "is-selected" : ""}" data-action="choose" data-field="architecture" data-value="${key}" aria-pressed="${state.architecture === key}">
          <div class="mat-btn-head"><span class="mat-btn-title"><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
          <div class="mat-btn-meta"><span>${escapeHTML(item.note)}</span></div>
        </button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Starting reliability</span><em>Verification baseline</em></legend>
        <div class="cost-row">${Object.entries(ENG_RELIABILITY).map(([key, item]) => `<button type="button" class="cost-chip ${state.reliability === key ? "is-selected" : ""}" data-action="choose" data-field="reliability" data-value="${key}" aria-pressed="${state.reliability === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>`;
  } else if (cid === "researcher") {
    plateSubtitle = RES_METHODS[state.method].label;
    setupMarkup = `
      <fieldset class="ctrl-group">
        <legend><span>Starting primary method</span><em>Highest fieldwork impact</em></legend>
        <div class="material-cards">${Object.entries(RES_METHODS).map(([key, item]) => `<button type="button" class="mat-btn ${state.method === key ? "is-selected" : ""}" data-action="choose" data-field="method" data-value="${key}" aria-pressed="${state.method === key}">
          <div class="mat-btn-head"><span class="mat-btn-title"><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
          <div class="mat-btn-meta"><span>${escapeHTML(item.note)}</span></div>
        </button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Starting participant scope</span><em>Cohort breadth</em></legend>
        <div class="cost-row">${Object.entries(RES_SCOPE).map(([key, item]) => `<button type="button" class="cost-chip ${state.scope === key ? "is-selected" : ""}" data-action="choose" data-field="scope" data-value="${key}" aria-pressed="${state.scope === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>`;
  } else {
    plateSubtitle = DIRECTIONS[state.direction].label;
    setupMarkup = `
      <fieldset class="ctrl-group">
        <legend><span>Starting direction</span><em>Visual stance</em></legend>
        <div class="dir-cards">${Object.entries(DIRECTIONS).map(([key, item]) => `<button type="button" class="dir-btn ${state.direction === key ? "is-selected" : ""}" data-action="choose" data-field="direction" data-value="${key}" aria-pressed="${state.direction === key}">
          <i class="dir-dot" style="--sw:${item.color}" aria-hidden="true"></i>
          <span><b>${escapeHTML(item.label)}</b><small>${escapeHTML(item.description)}</small></span>
        </button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Starting material</span><em>Sampling trade-off</em></legend>
        <div class="material-cards">${Object.entries(MATERIALS).map(([key, item]) => `<button type="button" class="mat-btn ${state.material === key ? "is-selected" : ""}" data-action="choose" data-field="material" data-value="${key}" aria-pressed="${state.material === key}">
          <div class="mat-btn-head"><span class="mat-btn-title"><i class="mat-swatch is-${key}" aria-hidden="true"></i><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
          <div class="mat-btn-meta"><span>${escapeHTML(briefMaterialNotes[key])}</span></div>
        </button>`).join("")}</div>
      </fieldset>`;
  }

  return `<section class="brief-stage" aria-label="Project brief and initial setup">
    <div class="brief-copy">
      <p class="eyebrow">${escapeHTML(cfg.brief.eyebrow)}</p>
      <h1>${escapeHTML(cfg.brief.title)}</h1>
      <p class="brief-lead">${escapeHTML(cfg.brief.lead)}</p>
      <dl class="brief-facts">
        <div><dt>${escapeHTML(cfg.brief.targetLabel)}</dt><dd>${escapeHTML(cfg.brief.targetValue)}</dd></div>
        <div><dt>${escapeHTML(cfg.brief.needLabel)}</dt><dd>${escapeHTML(cfg.brief.needValue)}</dd></div>
        <div><dt>Constraint gate</dt><dd>${escapeHTML(cfg.brief.ceiling)}</dd></div>
        <div><dt>Rule scope</dt><dd>${escapeHTML(cfg.brief.scope)}</dd></div>
      </dl>
      <div class="brief-setup">${setupMarkup}</div>
      <footer class="brief-actions">
        <span class="brief-save-hint">${store.saveUnavailable ? "Local storage unavailable" : "Progress stays in this browser"}</span>
        <button type="button" class="button primary" data-action="enter-studio">${state.acceptedBrief ? cfg.brief.returnCta : cfg.brief.enterCta}</button>
      </footer>
    </div>
    <aside class="brief-plate" aria-label="Live concept specification plate">
      <div class="plate-head"><span>${escapeHTML(cfg.brief.plateTitle)}</span><span>${escapeHTML(plateSubtitle)}</span></div>
      <div class="plate-figure">
        <div class="plate-index" aria-hidden="true">${CAREER_CATALOG[cid].index}</div>
        <div class="plate-crosshair" aria-hidden="true"></div>
        ${careerStagePlate()}
      </div>
      <div class="plate-metrics">
        <div class="plate-budget-row ${over ? "is-pressure" : ""}">
          <span>${escapeHTML(cfg.constraintLabel)}</span>
          <strong>${evaluation.cost}<small>/100u</small></strong>
        </div>
        ${segmentedBudgetBar(state)}
        <p class="plate-status ${over ? "is-danger-text" : ""}">${over ? `Starts ${Math.abs(evaluation.remaining)}u over ${escapeHTML(cfg.constraintLabel.toLowerCase())} — resolve this constraint in the ${escapeHTML(cfg.brief.studioLabel)}` : `${evaluation.remaining}u headroom within ${escapeHTML(cfg.constraintLabel.toLowerCase())}`}</p>
      </div>
    </aside>
  </section>`;
}

function dockBudgetHeader(evaluation) {
  const over = evaluation.remaining < 0;
  const label = CAREER_CONFIG[activeCareerId()].constraintLabel;
  const remainingLabel = over ? `${lockIcon}<span>Locked · ${Math.abs(evaluation.remaining)}u over</span>` : `<span>Within limit · ${evaluation.remaining}u left</span>`;
  return `<section class="dock-telemetry ${over ? "is-pressure" : ""}" aria-label="Constraint Gate — ${escapeHTML(label)}">
    <div class="telemetry-top">
      <div class="telemetry-cost"><strong>${evaluation.cost}</strong><small>/ 100u · ${escapeHTML(label)}</small></div>
      <span class="telemetry-pill">${remainingLabel}</span>
    </div>
    ${segmentedBudgetBar(state)}
    <p class="gate-hint ${over ? "is-pressure" : ""}">${escapeHTML(budgetResolutionHint(evaluation))}</p>
  </section>`;
}

function controls(evaluation) {
  const cid = activeCareerId();
  const signal = signals(evaluation);

  if (cid === "engineer") {
    return `<section class="controls-panel" aria-label="${escapeHTML(CAREER_CONFIG.engineer.studioAria)}">
      <fieldset class="ctrl-group">
        <legend><span>Architecture</span><em>Highest capacity impact</em></legend>
        <div class="material-cards">${Object.entries(ENG_ARCHITECTURES).map(([key, item]) => `<button type="button" class="mat-btn ${state.architecture === key ? "is-selected" : ""}" data-action="choose" data-field="architecture" data-value="${key}" aria-pressed="${state.architecture === key}">
          <div class="mat-btn-head"><span class="mat-btn-title"><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
          <div class="mat-btn-meta"><span>${escapeHTML(item.note)}</span></div>
        </button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Core modules</span><em>Multi-select</em></legend>
        <div class="detail-list">${Object.entries(ENG_MODULES).map(([key, item]) => {
          const active = (state.modules || []).includes(key);
          return `<button type="button" class="detail-row ${active ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${active}">
            <span class="detail-check" aria-hidden="true">${active ? checkIcon : ""}</span>
            <span class="detail-copy"><span class="detail-name">${escapeHTML(item.label)}</span><small class="detail-sub">${escapeHTML(item.sub)}</small></span>
            <em class="detail-cost">+${item.cost}u</em>
          </button>`;
        }).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Reliability &amp; QA</span><em>Verification gate</em></legend>
        <div class="cost-row">${Object.entries(ENG_RELIABILITY).map(([key, item]) => `<button type="button" class="cost-chip ${state.reliability === key ? "is-selected" : ""}" data-action="choose" data-field="reliability" data-value="${key}" aria-pressed="${state.reliability === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Deployment strategy</span><em>Release blast radius</em></legend>
        <div class="cost-row">${Object.entries(ENG_DEPLOYMENT).map(([key, item]) => `<button type="button" class="cost-chip ${state.deployment === key ? "is-selected" : ""}" data-action="choose" data-field="deployment" data-value="${key}" aria-pressed="${state.deployment === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>
      <p class="live-summary">${escapeHTML(signal.direction)} · ${escapeHTML(signal.use)}</p>
      ${draftComparison({ compact: true })}
      <p class="rule-explanation">${escapeHTML(contributors())}. Prototype simulation rules; not production telemetry.</p>
    </section>`;
  }

  if (cid === "researcher") {
    return `<section class="controls-panel" aria-label="${escapeHTML(CAREER_CONFIG.researcher.studioAria)}">
      <fieldset class="ctrl-group">
        <legend><span>Primary method</span><em>Highest bandwidth impact</em></legend>
        <div class="material-cards">${Object.entries(RES_METHODS).map(([key, item]) => `<button type="button" class="mat-btn ${state.method === key ? "is-selected" : ""}" data-action="choose" data-field="method" data-value="${key}" aria-pressed="${state.method === key}">
          <div class="mat-btn-head"><span class="mat-btn-title"><strong>${escapeHTML(item.label)}</strong></span><span>+${item.cost}u</span></div>
          <div class="mat-btn-meta"><span>${escapeHTML(item.note)}</span></div>
        </button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Field depth</span><em>Multi-select</em></legend>
        <div class="detail-list">${Object.entries(RES_DEPTH).map(([key, item]) => {
          const active = (state.depth || []).includes(key);
          return `<button type="button" class="detail-row ${active ? "is-selected" : ""}" data-action="detail" data-value="${key}" aria-pressed="${active}">
            <span class="detail-check" aria-hidden="true">${active ? checkIcon : ""}</span>
            <span class="detail-copy"><span class="detail-name">${escapeHTML(item.label)}</span><small class="detail-sub">${escapeHTML(item.sub)}</small></span>
            <em class="detail-cost">+${item.cost}u</em>
          </button>`;
        }).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Synthesis rigor</span><em>Bias control</em></legend>
        <div class="cost-row">${Object.entries(RES_SYNTHESIS).map(([key, item]) => `<button type="button" class="cost-chip ${state.synthesis === key ? "is-selected" : ""}" data-action="choose" data-field="synthesis" data-value="${key}" aria-pressed="${state.synthesis === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>
      <fieldset class="ctrl-group">
        <legend><span>Participant scope</span><em>Sampling frame</em></legend>
        <div class="cost-row">${Object.entries(RES_SCOPE).map(([key, item]) => `<button type="button" class="cost-chip ${state.scope === key ? "is-selected" : ""}" data-action="choose" data-field="scope" data-value="${key}" aria-pressed="${state.scope === key}"><span>${escapeHTML(item.label)}</span><em>+${item.cost}u</em></button>`).join("")}</div>
      </fieldset>
      <p class="live-summary">${escapeHTML(signal.direction)} · ${escapeHTML(signal.use)}</p>
      ${draftComparison({ compact: true })}
      <p class="rule-explanation">${escapeHTML(contributors())}. Prototype simulation rules; no unverified industry statistics.</p>
    </section>`;
  }

  return `<section class="controls-panel" aria-label="Garment design controls">
    <fieldset class="ctrl-group">
      <legend><span>Material</span><em>Highest sampling impact</em></legend>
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
    <p class="rule-explanation">${escapeHTML(contributors())}. Prototype simulation rules; not production estimates.</p>
  </section>`;
}

function draftComparison({ compact = false } = {}) {
  const cid = activeCareerId();
  const submitted = latestSubmission();
  if (!submitted || sameDesign(submitted, state, cid)) return "";
  const current = evaluateCareer(cid, state);
  const submittedEvaluation = evaluateCareer(cid, submitted);
  let rows;
  if (cid === "engineer") {
    rows = [
      ["Architecture", ENG_ARCHITECTURES[submitted.architecture].label, ENG_ARCHITECTURES[state.architecture].label],
      ["Modules", (submitted.modules || []).length ? submitted.modules.map((k) => ENG_MODULES[k].label).join(", ") : "None", (state.modules || []).length ? state.modules.map((k) => ENG_MODULES[k].label).join(", ") : "None"],
      ["Reliability", ENG_RELIABILITY[submitted.reliability].label, ENG_RELIABILITY[state.reliability].label],
      ["Deployment", ENG_DEPLOYMENT[submitted.deployment].label, ENG_DEPLOYMENT[state.deployment].label],
    ];
  } else if (cid === "researcher") {
    rows = [
      ["Method", RES_METHODS[submitted.method].label, RES_METHODS[state.method].label],
      ["Field depth", (submitted.depth || []).length ? submitted.depth.map((k) => RES_DEPTH[k].label).join(", ") : "None", (state.depth || []).length ? state.depth.map((k) => RES_DEPTH[k].label).join(", ") : "None"],
      ["Synthesis", RES_SYNTHESIS[submitted.synthesis].label, RES_SYNTHESIS[state.synthesis].label],
      ["Scope", RES_SCOPE[submitted.scope].label, RES_SCOPE[state.scope].label],
    ];
  } else {
    rows = [
      ["Direction", DIRECTIONS[submitted.direction].label, DIRECTIONS[state.direction].label],
      ["Material", MATERIALS[submitted.material].label, MATERIALS[state.material].label],
      ["Silhouette", SILHOUETTES[submitted.silhouette].label, SILHOUETTES[state.silhouette].label],
      ["Palette", PALETTES[submitted.palette].label, PALETTES[state.palette].label],
      ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None", state.details.length ? state.details.map((key) => DETAILS[key].label).join(", ") : "None"],
    ];
  }
  const delta = current.cost - submittedEvaluation.cost;
  return `<section class="draft-compare ${compact ? "is-compact" : ""}" aria-label="Last submitted plan compared with current draft">
    <div class="draft-compare-copy">
      <div class="draft-compare-head"><span class="eyebrow">Revision delta</span><strong>${submittedEvaluation.cost}u → ${current.cost}u (${delta >= 0 ? "+" : ""}${delta}u)</strong></div>
      <dl class="change-rows">${rows.map(([name, before, after]) => `<div class="${before === after ? "is-unchanged" : "is-changed"}"><dt>${name}</dt><dd>${escapeHTML(before)} <b>→</b> ${escapeHTML(after)}</dd></div>`).join("")}</dl>
    </div>
    ${compact ? "" : `<div class="draft-figures"><div>${lookPreviewFigure(submitted, { compact: true })}<span>Submitted</span></div><div>${lookPreviewFigure(state, { compact: true })}<span>Draft</span></div></div>`}
  </section>`;
}

function stageHudMarkup() {
  const source = activeDesignSource();
  const activeLook = MODEL_ASSETS.looks.find((look) => look.id === state.selectedLook) || MODEL_ASSETS.looks[0];
  return `<div class="viewer-renderer-label" data-viewer-asset-label>${escapeHTML(activeLook.label)}</div>
    <div class="stage-spec-tag" data-stage-spec>
      <strong>${escapeHTML(DIRECTIONS[source.direction].label)}</strong>
      <span>${escapeHTML(MATERIALS[source.material].label)} · ${escapeHTML(SILHOUETTES[source.silhouette].label)} · ${escapeHTML(PALETTES[source.palette].label)}</span>
    </div>
    ${renderStagePreviewToggle("3D preview source")}`;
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
        <button type="button" class="viewer-tool" data-viewer-action="detail" aria-pressed="false">Detail</button>
      </div>
      <div class="viewer-status" data-viewer-status aria-live="polite">Drag to orbit. Scroll or pinch to zoom.</div>
      <div class="viewer-svg-fallback" data-svg-fallback hidden><div class="viewer-renderer-label">3D stage unavailable</div><p class="viewer-fallback-note">${escapeHTML(DIRECTIONS[activeDesignSource().direction].label)} · WebGL preview unavailable in this browser</p></div>
    </div>
  </section>`;
}

function syncStageOverlay() {
  const cid = activeCareerId();
  if (cid === "engineer" || cid === "researcher") {
    const slot = document.querySelector(".workbench-grid .diagram-viewport");
    if (slot) {
      slot.outerHTML = cid === "engineer" ? engineerStageMarkup(activeDesignSource()) : researcherStageMarkup(activeDesignSource());
    }
    return;
  }
  const hud = document.querySelector("[data-stage-hud]");
  if (hud) hud.innerHTML = stageHudMarkup();
  const fallbackNote = document.querySelector(".viewer-fallback-note");
  if (fallbackNote) fallbackNote.textContent = `${DIRECTIONS[activeDesignSource().direction].label} · WebGL preview unavailable in this browser`;
}

function workbench() {
  const cid = activeCareerId();
  if (state.activePanel === "brief") return briefView();
  if (state.activePanel === "reflect" && latestCanReflect()) {
    return `<section class="journal-shell" id="workbench">${reflection()}</section>`;
  }

  const evaluation = evaluateCareer(cid, state);
  const overBy = Math.abs(evaluation.remaining);
  const reviewMode = state.activePanel === "review" && latestSubmission();
  const savedState = store.saveUnavailable ? "Saving unavailable" : state.submissions.length ? `${state.submissions.length} review${state.submissions.length === 1 ? "" : "s"} saved` : "Draft saved locally";
  const dockFooter = reviewMode
    ? `<footer class="submission-bar review-action-bar"><div class="review-action-meta"><span class="action-state">Trade-off review</span><span>Compare or revise in studio</span></div><div class="review-action-buttons"><button type="button" class="button quiet" data-action="studio">← Revise in studio</button>${latestCanReflect() ? '<button type="button" class="button primary" data-action="reflect">Continue to reflection →</button>' : ""}</div></footer>`
    : `<footer class="submission-bar ${evaluation.canSubmit ? "" : "is-blocked"}"><div><span class="action-state">${evaluation.canSubmit ? "Ready to submit" : "Resource limit exceeded"}</span><p ${evaluation.canSubmit ? "" : 'id="submission-blocked-note"'}>${evaluation.canSubmit ? savedState : `Reduce by ${overBy}u to clear Constraint Gate`}</p></div><button type="button" class="button primary" data-action="submit" ${evaluation.canSubmit ? "" : 'disabled aria-describedby="submission-blocked-note"'}>${evaluation.canSubmit ? state.submissions.length ? "Submit revision →" : "Submit for review →" : `${lockIcon}<span>Submission blocked</span>`}</button></footer>`;

  const stageMarkup = cid === "engineer"
    ? engineerStageMarkup(activeDesignSource())
    : cid === "researcher"
      ? researcherStageMarkup(activeDesignSource())
      : viewer();

  return `<section class="workbench ${reviewMode ? "is-review-mode" : ""}" id="workbench">
    <div class="workbench-grid">
      ${stageMarkup}
      <aside class="studio-dock" aria-label="${reviewMode ? "Submitted review" : CAREER_CONFIG[cid].studioAria}">
        ${reviewMode ? "" : dockBudgetHeader(evaluation)}
        <div class="studio-tools">${reviewMode ? review() : controls(evaluation)}</div>
        ${dockFooter}
      </aside>
    </div>
  </section>`;
}

function history() {
  if (state.submissions.length < 2) return "";
  return `<section class="history-section" aria-label="Revision log"><p class="eyebrow">Revision log</p><ol class="history-list">${state.submissions.map((entry, index) => `<li><span>Review ${index + 1}</span><strong>${entry.cost} / 100u</strong><p>${escapeHTML((entry.changes || ["Submitted plan"]).join(" · "))}</p></li>`).join("")}</ol></section>`;
}
function comparison() {
  if (state.submissions.length < 2) return "";
  const before = state.submissions.at(-2), after = state.submissions.at(-1), changes = describeCareerChanges(activeCareerId(), before, after);
  return `<section class="compare"><div class="section-heading"><div><p class="eyebrow">Iteration comparison</p><h3>Review ${state.submissions.length - 1} → Review ${state.submissions.length}</h3></div><p>${escapeHTML(changes.join(" · "))}</p></div><div class="compare-grid"><article><span>Earlier submission</span><div class="compare-figure">${lookPreviewFigure(before, { compact: true })}</div><p>${before.cost} / 100u</p></article><article><span>Latest submission</span><div class="compare-figure">${lookPreviewFigure(after, { compact: true })}</div><p>${after.cost} / 100u</p></article></div></section>`;
}

function review() {
  const cid = activeCareerId();
  const submitted = latestSubmission();
  const evaluation = evaluateCareer(cid, submitted || state);
  const changed = submitted && !sameDesign(submitted, state, cid);
  const labels = CAREER_CONFIG[cid].reviewLabels;
  const meterNames = evaluation.meterLabels || ["Coherence", "Utility", "Finish"];

  let snapshot;
  if (cid === "engineer") {
    snapshot = [
      ["Architecture", ENG_ARCHITECTURES[submitted.architecture].label],
      ["Modules", (submitted.modules || []).length ? submitted.modules.map((k) => ENG_MODULES[k].label).join(", ") : "None"],
      ["Reliability", ENG_RELIABILITY[submitted.reliability].label],
      ["Deployment", ENG_DEPLOYMENT[submitted.deployment].label],
      ["Ops load", `${evaluation.opsComplexity}/5`],
    ];
  } else if (cid === "researcher") {
    snapshot = [
      ["Method", RES_METHODS[submitted.method].label],
      ["Field depth", (submitted.depth || []).length ? submitted.depth.map((k) => RES_DEPTH[k].label).join(", ") : "None"],
      ["Synthesis", RES_SYNTHESIS[submitted.synthesis].label],
      ["Scope", RES_SCOPE[submitted.scope].label],
      ["Over-claim risk", evaluation.matrix.overclaimRisk],
    ];
  } else {
    snapshot = [
      ["Direction", DIRECTIONS[submitted.direction].label],
      ["Silhouette", SILHOUETTES[submitted.silhouette].label],
      ["Material", MATERIALS[submitted.material].label],
      ["Colorway", PALETTES[submitted.palette].label],
      ["Details", submitted.details.length ? submitted.details.map((key) => DETAILS[key].label).join(", ") : "None"],
    ];
  }

  return `<section class="review-inspector" id="review" aria-label="Submitted trade-off review">
    <header class="review-inspector-heading">
      <div><p class="eyebrow">Trade-off review</p><h2>Trade-off critique</h2></div>
      <span class="review-badge">Review ${state.submissions.length}</span>
    </header>
    <section class="review-scorecard" aria-label="Submitted trade-off summary">
      <div class="review-cost-hero">
        <span>${escapeHTML(CAREER_CONFIG[cid].constraintLabel)}</span>
        <strong>${evaluation.cost}<small>/100u</small></strong>
        <em>${evaluation.remaining >= 0 ? `${evaluation.remaining}u headroom` : `${Math.abs(evaluation.remaining)}u over`}</em>
      </div>
      <div class="review-meters">
        <div><span>${escapeHTML(meterNames[0])}</span>${meterBars(evaluation.coherence)}<b>${evaluation.coherence}/5</b></div>
        <div><span>${escapeHTML(meterNames[1])}</span>${meterBars(evaluation.practicality)}<b>${evaluation.practicality}/5</b></div>
        <div><span>${escapeHTML(meterNames[2])}</span>${meterBars(evaluation.appearance)}<b>${evaluation.appearance}/5</b></div>
      </div>
    </section>
    <dl class="review-snapshot">${snapshot.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>
    <section class="review-feedback" aria-label="Trade-off feedback">${evaluation.feedback.map((item, index) => `<article><span>${escapeHTML(labels[index] || "Trade-off")}</span><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.body)}</p><small>Consider → ${escapeHTML(item.action)}</small></article>`).join("")}</section>
    ${comparison()}
    ${history()}
    ${changed ? `<div class="review-draft-comparison">${draftComparison({ compact: true })}<p class="review-current-note">Your studio draft differs from this submission — use the stage toggle to compare both.</p></div>` : '<p class="review-current-note">Studio draft matches this submitted snapshot.</p>'}
    <p class="simulation-note">Prototype simulation rules; no unverified industry statistics or career forecasts.</p>
  </section>`;
}

function answeredReflectionCount() {
  const list = CAREER_CONFIG[activeCareerId()].prompts;
  return list.filter(([key]) => (state.reflections[key] || "").trim().length > 0).length;
}

function reflectSummaryStrip(submitted, evaluation, revLabel, complete = false) {
  const cid = activeCareerId();
  let specs;
  if (cid === "engineer") {
    specs = [
      ENG_ARCHITECTURES[submitted.architecture].label,
      `${(submitted.modules || []).length} module(s)`,
      ENG_RELIABILITY[submitted.reliability].label,
      ENG_DEPLOYMENT[submitted.deployment].label,
    ];
  } else if (cid === "researcher") {
    specs = [
      RES_METHODS[submitted.method].label,
      RES_SYNTHESIS[submitted.synthesis].label,
      RES_SCOPE[submitted.scope].label,
      `Risk: ${evaluation.matrix.overclaimRisk}`,
    ];
  } else {
    specs = [
      DIRECTIONS[submitted.direction].label,
      SILHOUETTES[submitted.silhouette].label,
      MATERIALS[submitted.material].label,
      PALETTES[submitted.palette].label,
    ];
  }
  return `<aside class="reflect-summary-strip" aria-label="${complete ? "Final submitted rehearsal summary" : "Submitted rehearsal summary"}">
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
  const cid = activeCareerId();
  const cfg = CAREER_CONFIG[cid];
  const submitted = latestSubmission() || state;
  const evaluation = evaluateCareer(cid, submitted);
  const revLabel = String(state.submissions.length);

  if (state.completed) {
    return `<section class="complete-workspace" id="reflection">
      <header class="journal-header">
        <div class="journal-title-row">
          <p class="eyebrow">Rehearsal complete</p>
          <span class="reflection-count">Saved locally</span>
        </div>
        <h1>${escapeHTML(cfg.completeHeading)}</h1>
        <p class="reflection-intro">Your submitted plan and reflection notes are saved locally in this browser.</p>
      </header>
      ${reflectSummaryStrip(submitted, evaluation, revLabel, true)}
      <div class="complete-notes">${cfg.prompts.map(([key, topic], idx) => {
        const note = (state.reflections[key] || "").trim();
        return `<article class="complete-note-card">
          <span class="reflection-q"><em>${idx + 1}</em><b>${escapeHTML(topic)}</b></span>
          <p class="${note ? "" : "is-empty"}">${note ? escapeHTML(note) : "No written notes recorded"}</p>
        </article>`;
      }).join("")}</div>
      <footer class="reflection-footer">
        <p class="simulation-note">Reopen the studio or switch careers anytime without losing your saved rehearsal progress.</p>
        <div class="button-stack">
          <button type="button" class="button quiet" data-action="reopen-reflect">Edit reflections</button>
          <button type="button" class="button quiet" data-action="review">Review my journey</button>
          <button type="button" class="button primary" data-action="landing">Switch career →</button>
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
      <p class="reflection-intro">${escapeHTML(cfg.reflectionSubtitle)} Your notes stay in this browser.</p>
    </header>
    ${reflectSummaryStrip(submitted, evaluation, revLabel, false)}
    <div class="reflection-grid">${cfg.prompts.map(([key, topic, prompt], idx) => `<label class="reflection-card" for="reflection-${key}">
      <span class="reflection-q"><em>${idx + 1}</em><b>${escapeHTML(topic)}</b></span>
      <span class="reflection-prompt">${escapeHTML(prompt)}</span>
      <textarea id="reflection-${key}" data-reflection="${key}" maxlength="280" placeholder="Record your note">${escapeHTML(state.reflections[key])}</textarea>
    </label>`).join("")}</div>
    <footer class="reflection-footer">
      <p class="simulation-note">Prototype simulation rules; examines workflow trade-offs rather than predicting career outcomes.</p>
      <div class="button-stack">
        <button type="button" class="button quiet" data-action="review">← Back to review</button>
        <button type="button" class="button primary" data-action="complete">Finish rehearsal →</button>
      </div>
    </footer>
  </section>`;
}

function landingView() {
  return `<div class="app-shell is-landing">
    <header class="topbar topbar-landing">
      <div class="topbar-left">
        <span class="brand">Dream Creator</span>
      </div>
      <div class="topbar-right">
        <span class="landing-scope-label">Constraint Gate · 100u Resource Limit</span>
      </div>
      <i class="rail-rivet is-left" aria-hidden="true"></i>
      <i class="rail-rivet is-right" aria-hidden="true"></i>
    </header>
    <main class="main-content landing-shell">
      <section class="landing-workspace" aria-label="Career rehearsal selection">
        <header class="landing-hero">
          <h1>Rehearse career trade-offs</h1>
          <p class="landing-lead">Test scope, structure, and real-world limits under a shared 100u Resource Limit.</p>
        </header>
        <div class="career-grid">
          ${CAREER_IDS.map((id) => {
            const item = CAREER_CATALOG[id];
            return `<article class="career-card">
              <div class="career-card-head">
                <span class="career-index">${escapeHTML(item.index)}</span>
                <span class="career-budget">${escapeHTML(item.budgetLabel)}</span>
              </div>
              <h2>${escapeHTML(item.label)}</h2>
              <p>${escapeHTML(item.challenge)}</p>
              <button type="button" class="button quiet career-card-cta" data-action="select-career" data-career="${id}">Enter rehearsal →</button>
            </article>`;
          }).join("")}
        </div>
        <p class="landing-note">Prototype simulation rules · Shared 100u Constraint Gate with isolated progress per career in this browser.</p>
      </section>
    </main>
  </div>`;
}

function shell() {
  if (!store.activeCareer) return landingView();
  const cid = activeCareerId();
  const evaluation = evaluateCareer(cid, state);
  const reflectionLocked = !latestCanReflect(), reflectionReason = reflectionGateReason(evaluation);
  const reviewLocked = !state.submissions.length;
  return `<div class="app-shell">
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="brand" data-action="landing" title="Return to career selection">Dream Creator</button>
        <button type="button" class="switch-career-btn" data-action="landing">Switch career</button>
      </div>
      <nav aria-label="Rehearsal stages">
        <button type="button" class="nav-link ${state.activePanel === "brief" ? "is-current" : ""}" data-action="brief"><span>01</span> Brief</button>
        <button type="button" class="nav-link ${state.activePanel === "studio" ? "is-current" : ""}" data-action="studio"><span>02</span> Studio</button>
        <button type="button" class="nav-link ${state.activePanel === "review" ? "is-current" : ""}" data-action="review" ${reviewLocked ? 'disabled title="Submit a plan within the 100u resource limit to open review"' : ""}><span>03</span> Review</button>
        <button type="button" class="nav-link ${state.activePanel === "reflect" ? "is-current" : ""}" data-action="reflect" ${reflectionLocked ? `disabled aria-describedby="reflection-gate-message" title="${escapeHTML(reflectionReason)}"` : ""}><span>04</span> Reflect</button>
      </nav>
      <div class="topbar-right">
        <button type="button" class="button reset" data-action="reset">Restart</button>
      </div>
      <i class="rail-rivet is-left" aria-hidden="true"></i>
      <i class="rail-rivet is-right" aria-hidden="true"></i>
    </header>
    <main class="main-content">${workbench()}</main>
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

function render() {
  const app = document.querySelector("#app");
  if (!store.activeCareer) {
    if (activeViewer) disposeViewer();
    lensCache.clear();
    app.innerHTML = landingView();
    return;
  }
  syncActiveStateRef();
  const cid = activeCareerId();
  const show3DViewer = cid === "fashion" && (state.activePanel === "brief" || state.activePanel === "studio" || (state.activePanel === "review" && latestSubmission()));
  const reusableViewport = show3DViewer && activeViewer?.viewport?.isConnected ? activeViewer.viewport : null;
  if (reusableViewport) reusableViewport.remove();
  else if (activeViewer) disposeViewer();
  app.innerHTML = shell();
  requestAnimationFrame(() => {
    positionGlassLens(".topbar nav", ".nav-link.is-current", { animate: true });
    if (show3DViewer) positionGlassLens(".viewer-views", ".viewer-tool[aria-pressed='true']", { animate: false });
  });
  if (!show3DViewer) return;
  const replacement = app.querySelector(".viewer-viewport:not(.diagram-viewport)");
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
  const cid = activeCareerId();
  const evaluation = evaluateCareer(cid, state);
  if (!evaluation.canSubmit) {
    toast(`Review unavailable: reduce the plan by ${Math.abs(evaluation.remaining)} prototype unit${Math.abs(evaluation.remaining) === 1 ? "" : "s"}.`);
    return;
  }
  const previous = latestSubmission();
  if (previous && sameDesign(previous, state, cid)) {
    toast("No changes since last review.");
    reviewPreviewMode = "submitted";
    setState({ activePanel: "review", reviewVisited: true });
    return;
  }
  isSubmitting = true;
  try {
    const snapshot = snapshotCareer(cid, state);
    snapshot.changes = describeCareerChanges(cid, previous, snapshot);
    if (cid === "fashion") snapshot.preview = captureViewerSnapshot();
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
    toast(store.saveUnavailable ? "Reviewed in memory (local storage unavailable)." : "Trade-off review saved.");
  } finally {
    isSubmitting = false;
  }
}

function reset() {
  const cid = activeCareerId();
  const name = CAREER_CATALOG[cid].label;
  if (!window.confirm(`Restart ${name} rehearsal? Current progress for ${name} saved in this browser will be cleared.`)) return;
  reviewPreviewMode = "submitted";
  store.careers[cid] = emptyCareerState(cid);
  syncActiveStateRef();
  persist();
  render();
  toast(`${name} rehearsal restarted.`);
}

const VALID_CHOOSE_FIELDS = {
  fashion: new Set(["direction", "material", "silhouette", "palette"]),
  engineer: new Set(["architecture", "reliability", "deployment"]),
  researcher: new Set(["method", "synthesis", "scope"]),
};

document.addEventListener("click", (event) => {
  const uiToggle = event.target.closest("[data-ui]");
  if (uiToggle) {
    if (uiToggle.dataset.ui === "preview-submitted") {
      reviewPreviewMode = "submitted";
      if (activeCareerId() === "fashion") sync3DViewer();
      syncStageOverlay();
      return;
    }
    if (uiToggle.dataset.ui === "preview-draft") {
      reviewPreviewMode = "draft";
      if (activeCareerId() === "fashion") sync3DViewer();
      syncStageOverlay();
      return;
    }
  }
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled) return;
  const action = element.dataset.action;
  const focused = document.activeElement?.dataset?.value;
  const field = document.activeElement?.dataset?.field;

  if (action === "select-career") {
    const targetCareer = element.dataset.career;
    if (!CAREER_IDS.includes(targetCareer)) return;
    document.querySelector(".toast")?.remove();
    reviewPreviewMode = "submitted";
    store.activeCareer = targetCareer;
    syncActiveStateRef();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  if (action === "landing") {
    document.querySelector(".toast")?.remove();
    reviewPreviewMode = "submitted";
    store.activeCareer = null;
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  if (action === "look") switchGarmentLook(element.dataset.look);
  const cid = activeCareerId();
  if (action === "choose" && VALID_CHOOSE_FIELDS[cid]?.has(element.dataset.field)) {
    setState({ [element.dataset.field]: element.dataset.value, completed: false });
  }
  if (action === "detail") {
    const key = element.dataset.value;
    if (cid === "engineer") {
      const current = state.modules || [];
      const raw = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      setState({ modules: normalizeArrayField(raw, ENG_MODULES, []), completed: false });
    } else if (cid === "researcher") {
      const current = state.depth || [];
      const raw = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      setState({ depth: normalizeArrayField(raw, RES_DEPTH, []), completed: false });
    } else {
      const raw = state.details.includes(key) ? state.details.filter((item) => item !== key) : [...state.details, key];
      setState({ details: normalizeDetails(raw), completed: false });
    }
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
    toast(store.saveUnavailable ? "Completed in memory (local storage unavailable)." : "Rehearsal completed.");
  }
  if (action === "reset") reset();
  requestAnimationFrame(() => {
    if (["brief", "enter-studio", "studio", "review", "reflect", "reopen-reflect", "complete"].includes(action)) {
      window.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector(".journal-shell")?.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector(".studio-tools")?.scrollTo({ top: 0, behavior: "instant" });
    }
    if (focused) document.querySelector(`[data-field="${field}"][data-value="${focused}"]`)?.focus() || document.querySelector(`[data-action="detail"][data-value="${focused}"]`)?.focus();
  });
});

document.addEventListener("input", (event) => {
  const key = event.target.dataset.reflection;
  if (!key) return;
  const cid = activeCareerId();
  store.careers[cid].reflections = { ...store.careers[cid].reflections, [key]: String(event.target.value || "").slice(0, 280) };
  persist();
  const counter = document.querySelector("[data-reflection-count]");
  if (counter) counter.textContent = `${answeredReflectionCount()} of 4 prompts answered`;
});

window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && store.activeCareer && state.activePanel === "studio") submit();
});

window.addEventListener("resize", () => {
  if (!store.activeCareer) return;
  positionGlassLens(".topbar nav", ".nav-link.is-current", { animate: false });
  if (activeCareerId() === "fashion") positionGlassLens(".viewer-views", ".viewer-tool[aria-pressed='true']", { animate: false });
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
