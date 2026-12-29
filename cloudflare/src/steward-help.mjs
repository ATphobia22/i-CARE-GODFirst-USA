// Steward help routing — classification only, on Workers AI Free.
//
// GODFirst guardrails (docs/enterprise/GODFIRST-AI-GUARDRAILS.md):
// technology informs, human authority remains final; evidence labels on
// every output; NO eligibility determinations, no invented deadlines or
// amounts; faith is the charter, never a service gate; beneficiary
// protections (personal data is rejected, never stored or logged).
//
// Model: @cf/meta/llama-3.2-1b-instruct (Workers AI free allocation:
// 10,000 Neurons/day, resets 00:00 UTC; on Workers Free, overage errors
// rather than bills). The paid DeepSeek V4.1 Flash 1214 model is
// explicitly NOT used — it requires Workers Paid / prepaid credits.
// AI output is never returned raw: the model only picks one category
// from a fixed taxonomy, and the response guidance is canned text.
// When AI is unavailable, over quota, rate-limited, or returns anything
// outside the taxonomy, a static keyword (TF-IDF-style) classifier
// answers instead and the response says so honestly (fail-open).

import { validateDocumentMetadata } from "./document-validation.mjs";

export const STEWARD_MODEL = "@cf/meta/llama-3.2-1b-instruct";
export const MAX_QUESTION_CHARS = 800;
const MAX_BODY_BYTES = 4096;
const MAX_OUTPUT_TOKENS = 40;
// Published neuron rates for the model (Cloudflare pricing page,
// checked 2026-12-28): 2,457 neurons/M input, 18,252 neurons/M output.
const NEURONS_PER_M_INPUT = 2457;
const NEURONS_PER_M_OUTPUT = 18252;
// In-code daily budget guard (per isolate, estimate labeled DERIVED).
// Kept below the 10,000 free allocation so this endpoint alone cannot
// exhaust the account pool; Cloudflare's hard free cap is the backstop.
export const DAILY_NEURON_BUDGET = 8000;

export const CATEGORIES = {
  find_grants: {
    guidance: "Start with the Grant Matrix / state package for your state and county, then read the official program notice (NOFO) — the agency notice controls. A listing is not an eligibility decision.",
    keywords: ["grant", "funding", "money", "apply", "application", "nofo", "program", "award"],
  },
  beacons_help: {
    guidance: "Beacons of Light are listed/connected/human-verified sources. Verification is identity/category only, never proof of facilities, coverage, or eligibility. Check the beacon's own page for current services.",
    keywords: ["beacon", "church", "food", "shelter", "help near", "pantry", "ministry", "nonprofit"],
  },
  crisis_support: {
    guidance: "If someone is in immediate danger, call 911. For crisis support in the US, call or text 988. i-CARE lists crisis resources on the care page; a human, not this tool, should help decide next steps.",
    keywords: ["crisis", "suicide", "emergency", "danger", "hurt", "abuse", "overdose"],
  },
  deadlines_dates: {
    guidance: "Deadlines shown on i-CARE come from official sources or are labeled UNAVAILABLE. Always confirm the current date in the official notice before acting; this tool does not invent or extend deadlines.",
    keywords: ["deadline", "due", "when", "date", "close", "closing", "expire"],
  },
  eligibility_question: {
    guidance: "i-CARE cannot determine eligibility — only the funding agency can (eligibility_verified is always false here). Read the eligibility section of the official notice and contact the agency contact listed there.",
    keywords: ["eligible", "eligibility", "qualify", "qualifies", "can i", "can we", "allowed"],
  },
  submit_correction: {
    guidance: "Community submissions and corrections go through human review by two reviewers. Submissions stay disabled until reviewer configuration is complete; nothing is auto-published.",
    keywords: ["submit", "correction", "wrong", "fix", "update listing", "add our", "report"],
  },
  documents_files: {
    guidance: "i-CARE does not store private files (no R2, no uploads). Document metadata can be validated for type/size/name and bounded share expiry, but no file is uploaded or shared through this platform.",
    keywords: ["upload", "file", "document", "pdf", "attach", "share link", "download"],
  },
  how_it_works: {
    guidance: "i-CARE GODFirst Edition is a free, open, zero-dollar platform for every state, county, township, and city. Evidence labels (OBSERVED/DERIVED/SCENARIO/UNAVAILABLE) show how much weight each fact can bear; human decision remains final.",
    keywords: ["how", "what is", "about", "who", "why", "godfirst", "icare", "i-care"],
  },
  other: {
    guidance: "Try the dashboard, your state package, or the help page. If you are looking for funding, name your state/county and the kind of project; a human steward can then point you to official sources.",
    keywords: [],
  },
};

const SYSTEM_PROMPT = [
  "You are a routing classifier for i-CARE GODFirst Edition, a free public grant-and-community-help platform.",
  "GODFirst guardrails: God First; Love, Grace, Mercy. Faith is the charter, never a service gate — serve every person equally, of every faith and none.",
  "Technology informs people; it does not silently govern people. Human authority remains final.",
  "You ONLY classify the user's question into exactly one category. You never determine eligibility, never state deadlines, amounts, or program facts, and never ask for personal data.",
  `Categories: ${Object.keys(CATEGORIES).join(", ")}.`,
  'Reply with JSON only: {"category":"<one category>"}',
].join("\n");

let budget = { day: "", estimatedNeurons: 0 };
const cache = new Map(); // sha256 -> {category, at}
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 200;

export function estimateNeurons(questionChars) {
  const inputTokens = Math.ceil((SYSTEM_PROMPT.length + questionChars) / 4);
  return Math.ceil(
    (inputTokens * NEURONS_PER_M_INPUT + MAX_OUTPUT_TOKENS * NEURONS_PER_M_OUTPUT) / 1e6,
  );
}

export function staticClassify(question) {
  const q = ` ${question.toLowerCase()} `;
  let best = "other";
  let bestScore = 0;
  for (const [name, cat] of Object.entries(CATEGORIES)) {
    let score = 0;
    for (const kw of cat.keywords) if (q.includes(kw)) score += kw.length; // longer phrase = stronger signal
    if (score > bestScore) { bestScore = score; best = name; }
  }
  return best;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function corsHeaders(request, env) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  };
  const origin = request.headers.get("Origin");
  const authorized = String(env.PUBLIC_ORIGIN || "https://tri-state-grant-matrix.pages.dev,https://atphobia22.github.io")
    .split(",").map((o) => o.trim()).filter(Boolean);
  if (origin && authorized.includes(origin)) {
    headers["access-control-allow-origin"] = origin;
    headers["access-control-allow-methods"] = "GET, POST, OPTIONS";
    headers["access-control-allow-headers"] = "Content-Type";
    headers["vary"] = "Origin";
  }
  return headers;
}

function json(request, env, body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(request, env) });
}

const SENSITIVE = /\b\d{3}-\d{2}-\d{4}\b|\bssn\b|social security/i;

async function readJsonBody(request) {
  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return { error: "Content-Type must be application/json" };
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return { error: "Request body exceeds size limit" };
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return { error: "Request body exceeds size limit" };
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { value }
      : { error: "JSON body must be an object" };
  } catch {
    return { error: "Invalid JSON" };
  }
}

function answer(request, env, category, ai) {
  return json(request, env, {
    status: "ok",
    category,
    guidance: CATEGORIES[category].guidance,
    evidence_label: "DERIVED",
    eligibility_verified: false,
    human_decision_final: true,
    ai,
    note: "Classification/help routing only. No eligibility determination. Do not send personal data.",
  });
}

export async function handleStewardRequest(request, env = {}) {
  const pathname = new URL(request.url).pathname;
  const isHelp = /^\/(?:api|v1)\/steward\/help$/.test(pathname);
  const isDocValidate = /^\/(?:api|v1)\/steward\/document-metadata\/validate$/.test(pathname);
  if (!isHelp && !isDocValidate) return null;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });

  if (isDocValidate) {
    if (request.method !== "POST") return json(request, env, { detail: "POST required", status: 405 }, 405);
    const parsed = await readJsonBody(request);
    if (parsed.error) return json(request, env, { detail: parsed.error, status: 400 }, 400);
    const result = validateDocumentMetadata(parsed.value);
    return json(request, env, { ...result, evidence_label: "DERIVED", eligibility_verified: false }, result.ok ? 200 : 400);
  }

  if (request.method === "GET") {
    return json(request, env, {
      status: "ok",
      endpoint: "POST /api/steward/help {\"question\": \"...\"}",
      purpose: "Classification/help routing only; no eligibility determinations",
      categories: Object.keys(CATEGORIES),
      model: STEWARD_MODEL,
      ai_binding_configured: Boolean(env.AI && typeof env.AI.run === "function"),
      free_allocation: "Workers AI 10,000 Neurons/day, resets 00:00 UTC; overage errors on Workers Free, never bills",
      paid_models_used: false,
      evidence_label: "DERIVED",
      eligibility_verified: false,
      human_decision_final: true,
    });
  }
  if (request.method !== "POST") return json(request, env, { detail: "POST required", status: 405 }, 405);

  const parsed = await readJsonBody(request);
  if (parsed.error) return json(request, env, { detail: parsed.error, status: 400 }, 400);
  const question = typeof parsed.value.question === "string" ? parsed.value.question.trim() : "";
  if (!question || question.length > MAX_QUESTION_CHARS) {
    return json(request, env, { detail: `question must be 1-${MAX_QUESTION_CHARS} characters`, status: 400 }, 400);
  }
  if (SENSITIVE.test(question)) {
    return json(request, env, {
      detail: "Please do not send personal identifiers (such as a Social Security number). Rephrase without personal data.",
      status: 400,
    }, 400);
  }

  const fallback = (reason) =>
    answer(request, env, staticClassify(question), {
      used: false, model: "UNAVAILABLE", fallback: "static_keyword_classifier", reason,
    });

  // Rate limit (binding optional; absence degrades to static, never blocks help).
  if (env.STEWARD_HELP_LIMITER && typeof env.STEWARD_HELP_LIMITER.limit === "function") {
    try {
      const key = request.headers.get("cf-connecting-ip") || "anonymous";
      const { success } = await env.STEWARD_HELP_LIMITER.limit({ key });
      if (!success) return fallback("rate_limited");
    } catch { return fallback("rate_limiter_unavailable"); }
  }

  if (!env.AI || typeof env.AI.run !== "function") return fallback("ai_binding_unavailable");

  // Hash/cache gate: identical normalized questions never re-spend neurons.
  const hash = await sha256Hex(question.toLowerCase().replace(/\s+/g, " "));
  const hit = cache.get(hash);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return answer(request, env, hit.category, { used: false, model: STEWARD_MODEL, fallback: "cache", reason: "identical_question_cached" });
  }

  // Daily neuron budget guard (estimate; see header).
  const today = new Date().toISOString().slice(0, 10);
  if (budget.day !== today) budget = { day: today, estimatedNeurons: 0 };
  const estimate = estimateNeurons(question.length);
  if (budget.estimatedNeurons + estimate > DAILY_NEURON_BUDGET) return fallback("daily_neuron_budget_guard");

  try {
    const result = await env.AI.run(STEWARD_MODEL, {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: question },
      ],
      max_tokens: MAX_OUTPUT_TOKENS,
      temperature: 0,
    });
    budget.estimatedNeurons += estimate;
    const text = String(result?.response ?? "");
    const match = text.match(/\{[^}]*\}/);
    const category = match ? JSON.parse(match[0]).category : null;
    if (!category || !Object.hasOwn(CATEGORIES, category)) return fallback("ai_output_outside_taxonomy");
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(hash, { category, at: Date.now() });
    return answer(request, env, category, {
      used: true, model: STEWARD_MODEL, estimated_neurons: estimate,
      daily_estimated_neurons: budget.estimatedNeurons, daily_budget: DAILY_NEURON_BUDGET,
    });
  } catch {
    // Over free quota / model unavailable: error, not a bill — serve static.
    return fallback("ai_unavailable_or_over_free_quota");
  }
}
