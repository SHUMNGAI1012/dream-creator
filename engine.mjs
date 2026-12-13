export const DIRECTIONS = {
  minimal: {
    label: "Quiet Structure",
    short: "Minimal",
    description: "Clean drape, restrained layers and a measured silhouette",
    color: "#d8d0c4",
    accent: "#252421",
  },
  expressive: {
    label: "Expressive Contrast",
    short: "Expressive",
    description: "Bold shoulder volume, tonal contrast and a clear focal point",
    color: "#c86a32",
    accent: "#24211f",
  },
  utility: {
    label: "Everyday Utility",
    short: "Utility",
    description: "Practical layering, fluid movement and modular details",
    color: "#a6a28e",
    accent: "#34332d",
  },
};

export const MATERIALS = {
  premium: {
    label: "Premium woven",
    cost: 34,
    appearance: 5,
    comfort: 4,
    practicality: 3,
    note: "Stronger drape and finish, with less budget left for construction details.",
  },
  affordable: {
    label: "Cotton blend",
    cost: 16,
    appearance: 3,
    comfort: 4,
    practicality: 5,
    note: "More budget flexibility and everyday durability, with a simpler finish.",
  },
};

export const SILHOUETTES = {
  relaxed: { label: "Relaxed", cost: 10, practicality: 5 },
  tailored: { label: "Tailored", cost: 18, practicality: 3 },
  oversized: { label: "Oversized", cost: 14, practicality: 4 },
};

export const DETAILS = {
  layered: { label: "Layered construction", cost: 20, complexity: 3 },
  statement: { label: "Statement panel", cost: 16, complexity: 2 },
  pockets: { label: "Utility pockets", cost: 12, complexity: 1 },
};

export const PALETTES = {
  stone: { label: "Stone / Ink", primary: "#d7d0c3", secondary: "#2d2c29" },
  rust: { label: "Rust / Cream", primary: "#bd6031", secondary: "#e7ded0" },
  moss: { label: "Moss / Charcoal", primary: "#8e917a", secondary: "#292a27" },
};

export const initialState = {
  version: 1,
  stage: 0,
  career: "fashion-designer",
  briefAccepted: false,
  constraintsReviewed: false,
  direction: "minimal",
  material: "premium",
  silhouette: "relaxed",
  details: ["layered"],
  palette: "stone",
  feedbackViewed: false,
  revisionCount: 0,
  submissions: [],
  reflections: {
    process: "",
    constraints: "",
    tradeoffs: "",
    revision: "",
  },
  completed: false,
  updatedAt: null,
};

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function evaluateDesign(state) {
  const direction = DIRECTIONS[state.direction];
  const material = MATERIALS[state.material];
  const silhouette = SILHOUETTES[state.silhouette];
  const selectedDetails = state.details.map((key) => DETAILS[key]).filter(Boolean);
  const detailCost = selectedDetails.reduce((sum, item) => sum + item.cost, 0);
  const cost = 42 + material.cost + silhouette.cost + detailCost;
  const budget = 100;
  const remaining = budget - cost;
  const complexity = selectedDetails.reduce((sum, item) => sum + item.complexity, 0);

  let coherence = 3;
  if (state.direction === "minimal") {
    coherence += state.details.length <= 1 ? 1 : -1;
    coherence += state.details.includes("statement") ? -1 : 0;
  }
  if (state.direction === "expressive") {
    coherence += state.details.includes("statement") ? 1 : 0;
    coherence += state.details.includes("layered") ? 1 : 0;
  }
  if (state.direction === "utility") {
    coherence += state.details.includes("pockets") ? 1 : -1;
    coherence += state.silhouette === "tailored" ? -1 : 0;
  }
  coherence = clamp(coherence, 1, 5);

  const practicality = clamp(
    Math.round((material.practicality + silhouette.practicality) / 2) +
      (state.details.includes("pockets") ? 1 : 0) -
      (complexity >= 5 ? 1 : 0),
    1,
    5,
  );

  const feedback = [];
  if (remaining < 0) {
    feedback.push({
      level: "critical",
      title: "Production scope exceeds the prototype budget",
      body: `The current concept uses ${cost} of 100 budget units. Reduce construction details or change material to continue.`,
      action: state.material === "premium" ? "Compare Cotton blend." : "Remove one construction detail.",
    });
  } else if (remaining < 15) {
    feedback.push({
      level: "pressure",
      title: "Very little production flexibility remains",
      body: `${remaining} budget units remain. A late construction change would be difficult to absorb.`,
      action: "Simplify one detail or protect the current scope.",
    });
  } else {
    feedback.push({
      level: "balanced",
      title: "The concept remains within the prototype budget",
      body: `${remaining} of 100 budget units remain for sampling and adjustment.`,
      action: "Use the remaining flexibility to refine fit or finish.",
    });
  }

  if (coherence <= 2) {
    feedback.push({
      level: "pressure",
      title: "The details compete with the selected direction",
      body: `${direction.label} is currently weakened by the combination of silhouette and details.`,
      action: "Remove a conflicting detail or choose a direction that supports it.",
    });
  } else if (coherence >= 4) {
    feedback.push({
      level: "balanced",
      title: "Direction and construction read as one concept",
      body: `The current choices reinforce ${direction.label}.`,
      action: "Preserve this relationship during revision.",
    });
  } else {
    feedback.push({
      level: "neutral",
      title: "The direction is visible but could be clearer",
      body: "The concept is coherent enough to continue, though its main idea is not yet dominant.",
      action: "Choose one detail to act as the visual priority.",
    });
  }

  if (practicality <= 2) {
    feedback.push({
      level: "pressure",
      title: "Everyday practicality needs attention",
      body: "The current construction may limit comfort, movement or production reliability.",
      action: "Review silhouette and material together.",
    });
  } else {
    feedback.push({
      level: "neutral",
      title: "Practicality supports a wearable capsule look",
      body: "The concept can plausibly move through everyday use within this simplified scenario.",
      action: "Check whether the visual direction still feels distinctive.",
    });
  }

  return {
    cost,
    budget,
    remaining,
    complexity,
    coherence,
    practicality,
    appearance: material.appearance,
    feedback,
    canSubmit: remaining >= 0,
  };
}

export function describeChanges(previous, current) {
  if (!previous) return ["First submitted concept"];
  const changes = [];
  if (previous.direction !== current.direction) changes.push("Visual direction changed");
  if (previous.material !== current.material) changes.push("Material changed");
  if (previous.silhouette !== current.silhouette) changes.push("Silhouette changed");
  if (previous.palette !== current.palette) changes.push("Palette changed");
  if (JSON.stringify(previous.details) !== JSON.stringify(current.details)) changes.push("Construction details changed");
  return changes.length ? changes : ["Concept resubmitted without design changes"];
}

export function snapshotDesign(state) {
  const evaluation = evaluateDesign(state);
  return {
    direction: state.direction,
    material: state.material,
    silhouette: state.silhouette,
    details: [...state.details],
    palette: state.palette,
    cost: evaluation.cost,
    coherence: evaluation.coherence,
    practicality: evaluation.practicality,
    submittedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Career 02: Software Engineer — Deterministic Sprint MVP Rules (Prototype)
// ---------------------------------------------------------------------------
export const ENG_ARCHITECTURES = {
  microservices: {
    label: "Microservices",
    cost: 36,
    note: "Isolated services · high ops overhead",
    opsLoad: 4,
    couplingScore: 4,
  },
  monolith: {
    label: "Modular Monolith",
    cost: 18,
    note: "Single deployable · lower ops overhead",
    opsLoad: 2,
    couplingScore: 5,
  },
};

export const ENG_MODULES = {
  realtime: {
    label: "Real-time sync",
    cost: 16,
    sub: "WebSocket fan-out & conflict queue",
    loadWeight: 3,
  },
  pipeline3d: {
    label: "Custom 3D pipeline",
    cost: 14,
    sub: "Client WebGL asset loader & shader load",
    loadWeight: 3,
  },
  analytics: {
    label: "Analytics",
    cost: 10,
    sub: "Event collector & session funnel store",
    loadWeight: 2,
  },
};

export const ENG_RELIABILITY = {
  basic: { label: "Smoke checks", cost: 6, level: 2 },
  automated: { label: "Automated suite", cost: 12, level: 4 },
  resilient: { label: "Full HA + chaos", cost: 20, level: 5 },
};

export const ENG_DEPLOYMENT = {
  single: { label: "Single region", cost: 4, level: 2 },
  staged: { label: "Staged canary", cost: 10, level: 4 },
  multi: { label: "Multi-region", cost: 16, level: 5 },
};

export const engineerInitialState = {
  version: 1,
  stage: 0,
  career: "engineer",
  briefAccepted: false,
  constraintsReviewed: false,
  architecture: "microservices",
  modules: ["realtime", "pipeline3d"],
  reliability: "basic",
  deployment: "single",
  feedbackViewed: false,
  revisionCount: 0,
  submissions: [],
  reflections: { process: "", constraints: "", tradeoffs: "", revision: "" },
  completed: false,
  updatedAt: null,
};

export function evaluateEngineer(state) {
  const base = 32;
  const budget = 100;
  const arch = ENG_ARCHITECTURES[state.architecture] || ENG_ARCHITECTURES.microservices;
  const mods = (Array.isArray(state.modules) ? state.modules : []).filter((key) => Object.hasOwn(ENG_MODULES, key));
  const modCost = mods.reduce((sum, key) => sum + ENG_MODULES[key].cost, 0);
  const rel = ENG_RELIABILITY[state.reliability] || ENG_RELIABILITY.basic;
  const dep = ENG_DEPLOYMENT[state.deployment] || ENG_DEPLOYMENT.single;
  const cost = base + arch.cost + modCost + rel.cost + dep.cost;
  const remaining = budget - cost;

  const moduleLoad = mods.reduce((sum, key) => sum + ENG_MODULES[key].loadWeight, 0);
  const opsComplexity = clamp(arch.opsLoad + Math.ceil(moduleLoad / 3) - (dep.level >= 4 ? 0 : 0), 1, 5);
  const qaGap = Math.max(0, opsComplexity - rel.level);
  const stability = clamp(
    Math.round((rel.level + dep.level) / 2) + (state.architecture === "monolith" ? 1 : 0) - (qaGap >= 2 ? 1 : 0),
    1,
    5,
  );
  const velocity = clamp(
    (state.architecture === "monolith" ? 4 : 2) + (mods.length <= 2 ? 1 : 0) - (state.deployment === "multi" ? 1 : 0),
    1,
    5,
  );
  const headroom = clamp(remaining >= 20 ? 5 : remaining >= 10 ? 4 : remaining >= 0 ? 3 : remaining >= -10 ? 2 : 1, 1, 5);

  const riskTags = [];
  if (state.architecture === "microservices") riskTags.push("Cross-service latency & contract drift");
  if (mods.includes("realtime")) riskTags.push("WebSocket fan-out state contention");
  if (mods.includes("pipeline3d")) riskTags.push("Client GPU memory & bundle payload");
  if (mods.includes("analytics")) riskTags.push("Async event queue backpressure");
  if (rel.level <= 2) riskTags.push("Regression blind spots under load");
  if (dep.level <= 2) riskTags.push("Zero-canary blast radius on deploy");

  const feedback = [];
  if (remaining < 0) {
    feedback.push({
      level: "critical",
      title: "Sprint scope exceeds resource ceiling",
      body: `The current stack uses ${cost} of 100 sprint units. Simplify topology or defer a core module to ship an MVP.`,
      action: state.architecture === "microservices" ? "Compare Modular Monolith (-18u)." : "Trim one core module to recover headroom.",
    });
  } else if (remaining < 12) {
    feedback.push({
      level: "pressure",
      title: "Tight sprint buffer before release freeze",
      body: `${remaining} sprint units remain. Any production hotfix or schema migration will squeeze QA capacity.`,
      action: "Protect core scope or simplify deployment.",
    });
  } else {
    feedback.push({
      level: "balanced",
      title: "Sprint scope holds healthy operational headroom",
      body: `${remaining} of 100 sprint units remain for hardening and bug triage.`,
      action: "Use remaining capacity to strengthen QA or rollout safety.",
    });
  }

  if (qaGap >= 2) {
    feedback.push({
      level: "pressure",
      title: "System complexity outpaces verification coverage",
      body: `Selected architecture and ${mods.length} active module(s) carry high failure modes with only ${rel.label}.`,
      action: "Upgrade Reliability & QA or move to Modular Monolith.",
    });
  } else {
    feedback.push({
      level: "balanced",
      title: "Verification matches architectural surface area",
      body: `${rel.label} plus ${dep.label} provides proportional guardrails for ${arch.label}.`,
      action: "Keep test boundaries tight around critical user flows.",
    });
  }

  if (mods.includes("realtime") && state.deployment === "single") {
    feedback.push({
      level: "neutral",
      title: "Stateful sync relies on single-region failover",
      body: "Real-time sync increases sticky session pressure during deploys on a Single region target.",
      action: "Consider Staged canary rollout or lightweight polling if scope tightens.",
    });
  } else {
    feedback.push({
      level: "neutral",
      title: "Deployment path aligns with MVP scope",
      body: `${dep.label} keeps release mechanics proportional for the active feature set.`,
      action: "Document rollback triggers before launch.",
    });
  }

  return {
    cost,
    budget,
    remaining,
    opsComplexity,
    moduleLoad,
    qaGap,
    riskTags,
    coherence: stability,
    practicality: velocity,
    appearance: headroom,
    meterLabels: ["Stability", "Velocity", "Headroom"],
    feedback,
    canSubmit: remaining >= 0,
  };
}

export function describeEngineerChanges(previous, current) {
  if (!previous) return ["First submitted sprint plan"];
  const changes = [];
  if (previous.architecture !== current.architecture) changes.push("Architecture changed");
  if (JSON.stringify(previous.modules) !== JSON.stringify(current.modules)) changes.push("Core modules changed");
  if (previous.reliability !== current.reliability) changes.push("Reliability & QA changed");
  if (previous.deployment !== current.deployment) changes.push("Deployment strategy changed");
  return changes.length ? changes : ["Sprint plan resubmitted without changes"];
}

export function snapshotEngineer(state) {
  const evaluation = evaluateEngineer(state);
  return {
    architecture: state.architecture,
    modules: [...state.modules],
    reliability: state.reliability,
    deployment: state.deployment,
    cost: evaluation.cost,
    stability: evaluation.coherence,
    velocity: evaluation.practicality,
    submittedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Career 03: Service Researcher — Youth "Career Image vs. Reality" Rules
// ---------------------------------------------------------------------------
export const RES_METHODS = {
  contextual: {
    label: "1-on-1 Contextual Interviews",
    cost: 36,
    note: "Rich lived reality · high fieldwork cost",
    livedSignal: 5,
    breadthSignal: 2,
  },
  questionnaire: {
    label: "Structured Questionnaire",
    cost: 18,
    note: "Broad comparison · lighter lived context",
    livedSignal: 2,
    breadthSignal: 5,
  },
};

export const RES_DEPTH = {
  shadowing: {
    label: "Day-in-life shadowing",
    cost: 16,
    sub: "Observe real workflow constraints on site",
  },
  diary: {
    label: "3-day reflection diary",
    cost: 12,
    sub: "Track expectation shifts across days",
  },
  artifacts: {
    label: "Portfolio & artifact audit",
    cost: 10,
    sub: "Compare stated vs real deliverables",
  },
};

export const RES_SYNTHESIS = {
  notes: { label: "Quick affinity notes", cost: 6, level: 2 },
  coded: { label: "Dual-coded themes", cost: 12, level: 4 },
  triangulated: { label: "Cross-source triangulation", cost: 20, level: 5 },
};

export const RES_SCOPE = {
  single_school: { label: "Single cohort (n=6)", cost: 6, level: 2 },
  mixed_tracks: { label: "Mixed tracks (n=12)", cost: 12, level: 4 },
  cross_campus: { label: "Cross-campus + mentors", cost: 18, level: 5 },
};

export const researcherInitialState = {
  version: 1,
  stage: 0,
  career: "researcher",
  briefAccepted: false,
  constraintsReviewed: false,
  method: "contextual",
  depth: ["shadowing", "diary"],
  synthesis: "notes",
  scope: "single_school",
  feedbackViewed: false,
  revisionCount: 0,
  submissions: [],
  reflections: { process: "", constraints: "", tradeoffs: "", revision: "" },
  completed: false,
  updatedAt: null,
};

export function buildEvidenceMatrix(state) {
  const depth = Array.isArray(state.depth) ? state.depth : [];
  const contextual = state.method === "contextual";
  const hasShadow = depth.includes("shadowing");
  const hasDiary = depth.includes("diary");
  const hasArtifacts = depth.includes("artifacts");
  const syn = RES_SYNTHESIS[state.synthesis] || RES_SYNTHESIS.notes;
  const scp = RES_SCOPE[state.scope] || RES_SCOPE.single_school;

  const themes = [
    {
      claim: "Expectation vs. daily workflow gap",
      status: contextual || hasShadow ? "Confirmed" : hasDiary ? "Hypothesis" : "Unverified",
      basis: contextual && hasShadow
        ? "Direct interviews + on-site observation"
        : contextual
          ? "1-on-1 interviews"
          : hasShadow
            ? (hasDiary ? "On-site shadowing + diary logs" : "Direct on-site shadowing")
            : hasDiary
              ? "Self-reported diaries only"
              : "Survey self-report",
    },
    {
      claim: "Resource & deadline trade-off anxiety",
      status: contextual && (hasDiary || hasShadow) ? "Confirmed" : contextual || hasDiary ? "Hypothesis" : "Unverified",
      basis: hasDiary ? "Multi-day constraint logs" : contextual ? "Single-session recall" : "Closed prompts",
    },
    {
      claim: "Perceived prestige vs. tool routine",
      status: contextual || hasArtifacts ? (hasArtifacts && syn.level >= 4 ? "Confirmed" : "Hypothesis") : "Unverified",
      basis: hasArtifacts ? "Real artifact vs expectation comparison" : "Stated preference only",
    },
    {
      claim: "Deliverable reality vs. portfolio ideal",
      status: hasArtifacts && syn.level >= 4 ? "Confirmed" : hasArtifacts || contextual ? "Hypothesis" : "Unverified",
      basis: hasArtifacts ? `${syn.label} on real work samples` : "No artifact audit selected",
    },
    {
      claim: "Cross-school / track pattern stability",
      status: scp.level >= 4 && syn.level >= 4 ? "Confirmed" : scp.level >= 4 ? "Hypothesis" : "Unverified",
      basis: `${scp.label} · ${syn.label}`,
    },
    {
      claim: "Mentor correction vs. peer influence",
      status: scp.level >= 5 && contextual ? "Confirmed" : scp.level >= 5 || (contextual && hasShadow) ? "Hypothesis" : "Unverified",
      basis: scp.level >= 5 ? "Includes mentor perspectives" : "Youth-only cohort",
    },
  ];

  const counts = { Confirmed: 0, Hypothesis: 0, Unverified: 0 };
  themes.forEach((item) => { counts[item.status] += 1; });

  let overclaimRisk = "Moderate";
  let overclaimReason = "Findings combine direct observation with provisional patterns; separate confirmed triggers from hypotheses.";
  if (syn.level <= 2 && scp.level <= 2) {
    overclaimRisk = "High";
    overclaimReason = "Quick notes on a single n=6 cohort cannot support broad youth generalization without labeling limits.";
  } else if (!contextual && !hasShadow && !hasArtifacts) {
    overclaimRisk = "Elevated";
    overclaimReason = "Questionnaire-only self-reports capture stated beliefs, not observed workflow reality.";
  } else if (counts.Confirmed >= 4 && syn.level >= 4) {
    overclaimRisk = "Low";
    overclaimReason = "Triangulated depth and verified synthesis establish clear boundaries on what is supported.";
  }

  return { themes, counts, overclaimRisk, overclaimReason };
}

export function evaluateResearcher(state) {
  const base = 30;
  const budget = 100;
  const method = RES_METHODS[state.method] || RES_METHODS.contextual;
  const depthList = (Array.isArray(state.depth) ? state.depth : []).filter((key) => Object.hasOwn(RES_DEPTH, key));
  const depthCost = depthList.reduce((sum, key) => sum + RES_DEPTH[key].cost, 0);
  const syn = RES_SYNTHESIS[state.synthesis] || RES_SYNTHESIS.notes;
  const scp = RES_SCOPE[state.scope] || RES_SCOPE.single_school;
  const cost = base + method.cost + depthCost + syn.cost + scp.cost;
  const remaining = budget - cost;

  const matrix = buildEvidenceMatrix(state);
  const depthScore = clamp(
    Math.round((method.livedSignal + Math.min(5, 1 + depthList.length * 1.5)) / 2),
    1,
    5,
  );
  const validity = clamp(Math.round((syn.level + (method.livedSignal >= 4 ? 4 : 3)) / 2) - (syn.level <= 2 ? 1 : 0), 1, 5);
  const coverage = clamp(Math.round((scp.level + method.breadthSignal) / 2), 1, 5);

  const feedback = [];
  if (remaining < 0) {
    feedback.push({
      level: "critical",
      title: "Fieldwork plan exceeds fieldwork bandwidth",
      body: `The current study uses ${cost} of 100 fieldwork units. Narrow method intensity or trim a depth probe to run on schedule.`,
      action: state.method === "contextual" ? "Compare Structured Questionnaire (-18u)." : "Remove one field depth probe.",
    });
  } else if (remaining < 12) {
    feedback.push({
      level: "pressure",
      title: "Minimal contingency buffer for participant scheduling",
      body: `${remaining} fieldwork units remain. Student cancellations or rescheduling could compress synthesis time.`,
      action: "Protect synthesis rigor before expanding cohort count.",
    });
  } else {
    feedback.push({
      level: "balanced",
      title: "Fieldwork bandwidth supports reliable pacing",
      body: `${remaining} of 100 fieldwork units remain for follow-up clarifications and synthesis.`,
      action: "Invest remaining capacity in coding discipline or mentor perspective.",
    });
  }

  if (matrix.overclaimRisk === "High" || matrix.overclaimRisk === "Elevated") {
    feedback.push({
      level: "pressure",
      title: `${matrix.overclaimRisk} risk of over-claiming youth career reality`,
      body: matrix.overclaimReason,
      action: "Upgrade Synthesis rigor or pair broad data with contextual shadowing.",
    });
  } else {
    feedback.push({
      level: "balanced",
      title: "Evidence boundaries stay transparent across themes",
      body: `${matrix.counts.Confirmed} confirmed and ${matrix.counts.Hypothesis} provisional themes keep claims grounded.`,
      action: "Carry explicit unverified tags into stakeholder readouts.",
    });
  }

  if (scp.level <= 2) {
    feedback.push({
      level: "neutral",
      title: "Narrow sample suits exploratory hypothesis framing",
      body: `${scp.label} exposes individual lived friction clearly, but cross-track transfer stays provisional.`,
      action: "Frame outputs as directional insight rather than cohort-wide prevalence.",
    });
  } else {
    feedback.push({
      level: "neutral",
      title: "Sample diversity supports cross-track comparison",
      body: `${scp.label} surfaces differences between perceived career image and day-to-day constraints.`,
      action: "Tag outlier responses separately from shared friction.",
    });
  }

  return {
    cost,
    budget,
    remaining,
    matrix,
    coherence: validity,
    practicality: depthScore,
    appearance: coverage,
    meterLabels: ["Validity", "Field depth", "Coverage"],
    feedback,
    canSubmit: remaining >= 0,
  };
}

export function describeResearcherChanges(previous, current) {
  if (!previous) return ["First submitted study plan"];
  const changes = [];
  if (previous.method !== current.method) changes.push("Primary method changed");
  if (JSON.stringify(previous.depth) !== JSON.stringify(current.depth)) changes.push("Field depth changed");
  if (previous.synthesis !== current.synthesis) changes.push("Synthesis rigor changed");
  if (previous.scope !== current.scope) changes.push("Participant scope changed");
  return changes.length ? changes : ["Study plan resubmitted without changes"];
}

export function snapshotResearcher(state) {
  const evaluation = evaluateResearcher(state);
  return {
    method: state.method,
    depth: [...state.depth],
    synthesis: state.synthesis,
    scope: state.scope,
    cost: evaluation.cost,
    validity: evaluation.coherence,
    depthScore: evaluation.practicality,
    submittedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Unified Multi-Career Registry & Dispatchers
// ---------------------------------------------------------------------------
export const CAREER_IDS = ["fashion", "engineer", "researcher"];

export const CAREER_CATALOG = {
  fashion: {
    id: "fashion",
    index: "01",
    label: "Fashion Designer",
    challenge: "Balance sculptural neo-traditional silhouette, tactile material weight, and construction details within a 100u sampling budget.",
    budgetLabel: "Sampling Budget · 100u",
  },
  engineer: {
    id: "engineer",
    index: "02",
    label: "Software Engineer",
    challenge: "Ship a reliable Web MVP without exceeding a 100u sprint capacity across architecture, modules, and QA.",
    budgetLabel: "Sprint Capacity · 100u",
  },
  researcher: {
    id: "researcher",
    index: "03",
    label: "Service Researcher",
    challenge: "Investigate youth Career Image vs. Career Reality gaps while protecting validity inside a 100u fieldwork bandwidth.",
    budgetLabel: "Fieldwork Bandwidth · 100u",
  },
};

export function createInitialCareerState(careerId) {
  if (careerId === "engineer") return JSON.parse(JSON.stringify(engineerInitialState));
  if (careerId === "researcher") return JSON.parse(JSON.stringify(researcherInitialState));
  return JSON.parse(JSON.stringify(initialState));
}

export function evaluateCareer(careerId, state) {
  if (careerId === "engineer") return evaluateEngineer(state);
  if (careerId === "researcher") return evaluateResearcher(state);
  return evaluateDesign(state);
}

export function describeCareerChanges(careerId, previous, current) {
  if (careerId === "engineer") return describeEngineerChanges(previous, current);
  if (careerId === "researcher") return describeResearcherChanges(previous, current);
  return describeChanges(previous, current);
}

export function snapshotCareer(careerId, state) {
  if (careerId === "engineer") return snapshotEngineer(state);
  if (careerId === "researcher") return snapshotResearcher(state);
  return snapshotDesign(state);
}
