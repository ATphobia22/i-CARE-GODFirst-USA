/**
 * Love · Mercy · Amazing Grace — constrained semantic reasoning workers
 * Evidence-only. No paid LLM. No eligibility invention. No belief gate.
 * Routes: /api/reason/love|mercy|grace  and  /v1/reason/love|mercy|grace
 */
const PILLARS = new Set(["love", "mercy", "grace"]);

const CRISIS = Object.freeze({
  emergency: { label: "911 Emergency", href: "tel:911" },
  crisis: { label: "988 Suicide & Crisis Lifeline", href: "tel:988" },
  community: { label: "211 Community Services", href: "tel:211" },
});

const GRAPH = Object.freeze([
  { id: "us-snap-fns", pillar: "love", title: "SNAP state directory (USDA FNS)",
    body: "Official state portals for food benefits. Apply only on the government site listed for your state.",
    href: "https://www.fns.usda.gov/snap/state-directory", tags: ["food", "snap", "pantry", "hunger", "grocery"] },
  { id: "us-211", pillar: "love", title: "211 Community Services",
    body: "Local help for food, housing, utilities, and family support. Free community referral.",
    href: "tel:211", tags: ["food", "housing", "rent", "family", "local", "pantry", "shelter"] },
  { id: "us-churches-path", pillar: "love", title: "Churches & community lighthouses",
    body: "Community beacons that lift people by being there.",
    href: "/churches.html", tags: ["church", "family", "belonging", "community", "faith"] },
  { id: "us-care", pillar: "love", title: "Care pathways",
    body: "Health, caregiver, and care resource paths on this platform.",
    href: "/care.html", tags: ["family", "care", "health", "caregiver"] },
  { id: "us-911", pillar: "mercy", title: "911 Emergency",
    body: "Immediate danger to life or safety — call 911 now.",
    href: "tel:911", tags: ["emergency", "danger", "ambulance", "fire", "police", "crisis"] },
  { id: "us-988", pillar: "mercy", title: "988 Suicide & Crisis Lifeline",
    body: "Free, confidential, 24/7 support for suicide, crisis, and emotional distress.",
    href: "tel:988", tags: ["suicide", "crisis", "mental", "distress", "hopeless"] },
  { id: "us-liheap", pillar: "mercy", title: "LIHEAP energy assistance (ACF)",
    body: "Official state LIHEAP contacts for heat and utility help.",
    href: "https://www.acf.hhs.gov/ocs/map/liheap-map", tags: ["heat", "utility", "electric", "gas", "shutoff", "energy", "liheap"] },
  { id: "us-ssa", pillar: "mercy", title: "Social Security Administration",
    body: "Official SSA site — never share SSNs on this platform.",
    href: "https://www.ssa.gov/", tags: ["ssa", "disability", "medicare", "retirement", "health"] },
  { id: "us-public-safety", pillar: "mercy", title: "State public-safety directories",
    body: "State EMS, fire marshal, and state police portals. Local response via 911.",
    href: "https://github.com/ATphobia22/i-CARE-GODFirst-USA/blob/main/data/national/public_safety_directory.json",
    tags: ["ems", "fire", "police", "safety"] },
  { id: "us-grants", pillar: "grace", title: "Grant & opportunity matrix",
    body: "Funding doors. Discovery is not eligibility — apply on the awarding agency site.",
    href: "/us-grant-matrix.html", tags: ["grant", "funding", "opportunity", "work", "education"] },
  { id: "us-lighthouses", pillar: "grace", title: "Lighthouse map & catalog",
    body: "Verified and listed community beacons and sources.",
    href: "/lighthouses.html", tags: ["lighthouse", "beacon", "map", "catalog", "community"] },
  { id: "us-community", pillar: "grace", title: "Community pathways",
    body: "Local community and workforce-oriented paths.",
    href: "/community.html", tags: ["work", "job", "community", "volunteer"] },
  { id: "us-help", pillar: "grace", title: "Help center",
    body: "Plain-language help for neighbors and partners.",
    href: "/help.html", tags: ["help", "how", "guide"] },
  { id: "us-harbor", pillar: "grace", title: "Harbor Dashboard (agencies)",
    body: "Administrator view of coverage and official doors.",
    href: "/harbor.html", tags: ["agency", "admin", "dashboard", "coverage"] },
]);

const HONESTY = "Evidence-only guidance. Not eligibility determination. Not legal or medical advice. Applications only on official agency sites. Faith is the charter, never a condition of service.";

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
      "access-control-allow-origin": "*",
      "x-icare-reason": "love-mercy-grace",
    },
  });
}

function detectCrisis(text) {
  const t = text.toLowerCase();
  return /suicid|kill myself|end my life|self.?harm|want to die|immediate danger|overdose|bleeding|gun|weapon|can't breathe|heart attack/.test(t);
}

function scoreNode(node, tokens, pillar) {
  let s = 0;
  if (node.pillar === pillar) s += 3;
  for (const tag of node.tags) {
    if (tokens.has(tag)) s += 2;
    for (const tok of tokens) {
      if (tag.includes(tok) || tok.includes(tag)) s += 1;
    }
  }
  const blob = (node.title + " " + node.body).toLowerCase();
  for (const tok of tokens) {
    if (blob.includes(tok)) s += 1;
  }
  return s;
}

function tokenize(q) {
  return new Set(String(q || "").toLowerCase().split(/[^a-z0-9+]+/).filter((w) => w.length > 1));
}

export function reason(pillar, query = "", state = "") {
  const p = String(pillar || "").toLowerCase();
  if (!PILLARS.has(p)) return { error: "unknown_pillar", allowed: [...PILLARS] };
  const q = String(query || "").trim();
  const tokens = tokenize(q);
  const crisis = detectCrisis(q);

  if (crisis) {
    return {
      schema: "icare.semantic_reason.v1",
      pillar: "mercy",
      crisis: true,
      honesty: HONESTY,
      one_front_door: CRISIS,
      answer: "If you are in danger, call 911. If you are in emotional crisis, call or text 988. For local community help, call 211. You are not alone.",
      evidence: GRAPH.filter((n) => n.id === "us-911" || n.id === "us-988" || n.id === "us-211").map((n) => ({
        id: n.id, title: n.title, href: n.href, body: n.body, score: 100,
      })),
      reflect: {
        eligibility_claimed: false, belief_gate: false, invented_programs: false,
        next: "Use official crisis lines first; return to the Living Lighthouse when you are safe.",
      },
      state: state || null,
    };
  }

  const ranked = GRAPH.map((n) => ({ ...n, score: scoreNode(n, tokens, p) }))
    .filter((n) => n.score > 0 || n.pillar === p)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const evidence = (ranked.length ? ranked : GRAPH.filter((n) => n.pillar === p).slice(0, 4)).map((n) => ({
    id: n.id, title: n.title, href: n.href, body: n.body, pillar: n.pillar, score: n.score || 0,
  }));

  const lead =
    p === "love"
      ? "Love points toward provision and belonging — food, home, family, community lights."
      : p === "mercy"
        ? "Mercy points toward relief in crisis — energy help, health portals, and always 911 · 988 · 211 when needed."
        : "Grace points toward pathways forward — grants, lighthouses, community, and agency tools.";

  return {
    schema: "icare.semantic_reason.v1",
    pillar: p,
    crisis: false,
    honesty: HONESTY,
    one_front_door: CRISIS,
    answer: lead + " Below are evidence-backed doors only. Open the official link to apply or get help.",
    evidence,
    reflect: {
      eligibility_claimed: false,
      belief_gate: false,
      invented_programs: false,
      graph_nodes_considered: GRAPH.length,
      query_tokens: [...tokens].slice(0, 24),
      next: "Open an evidence link, or call 211 for local help. Applications never happen on this API.",
    },
    state: state || null,
  };
}

export async function handleSemanticReasonRequest(request) {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/(?:api|v1)\/reason\/(love|mercy|grace)\/?$/i);
  if (!m) return null;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type",
      },
    });
  }

  if (request.method !== "GET" && request.method !== "POST" && request.method !== "HEAD") {
    return json({ error: "method_not_allowed" }, 405);
  }

  const pillar = m[1].toLowerCase();
  let query = url.searchParams.get("q") || url.searchParams.get("query") || "";
  let state = url.searchParams.get("state") || "";
  if (request.method === "POST") {
    try {
      const body = await request.json();
      if (body && typeof body === "object") {
        query = body.q || body.query || query;
        state = body.state || state;
      }
    } catch (_) {}
  }

  const result = reason(pillar, query, state);
  if (result.error) return json(result, 400);
  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers: { "x-icare-reason": pillar } });
  }
  return json(result, 200);
}
