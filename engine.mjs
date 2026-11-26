export const DIRECTIONS = {
  minimal: {
    label: "Quiet Structure",
    short: "Minimal",
    description: "Clean lines, restrained details and a precise silhouette.",
    color: "#d8d0c4",
    accent: "#252421",
  },
  expressive: {
    label: "Expressive Contrast",
    short: "Expressive",
    description: "Bold proportion, visible layering and a stronger focal point.",
    color: "#c86a32",
    accent: "#24211f",
  },
  utility: {
    label: "Everyday Utility",
    short: "Utility",
    description: "Practical construction, movement and useful details.",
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
    label: "Affordable cotton blend",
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
      action: state.material === "premium" ? "Compare the affordable cotton blend." : "Remove one construction detail.",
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
      title: "Practicality supports a youth capsule look",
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
