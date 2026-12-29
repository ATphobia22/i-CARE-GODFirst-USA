# Research Only — God's Love · Mercy · Amazing Grace Semantic Reasoning Workers
**as_of:** 2026-12-29  
**status:** research / design — not production models  
**charter:** Love · Grace · Mercy. Help is never conditioned on belief. Workers reason over verified sources; they do not invent eligibility or spiritual tests.

## Purpose
Three specialized **semantic reasoning workers** would sit above the national package, grant matrix, benefits layer, and lighthouse registry. Each worker retrieves evidence, reasons with constraints, and returns **auditable** guidance aligned to one dimension of the iCARE charter:

| Worker | Semantic focus | Example intents |
| --- | --- | --- |
| **God's Love** | Provision, belonging, daily needs met with dignity | food, shelter, warmth, clothing, companionship, family support |
| **God's Mercy** | Relief in crisis, second chances, non-condemnation | emergency aid, recovery, legal aid, re-entry, medical crisis, utility shutoff |
| **God's Amazing Grace** | Undeserved favor, pathways forward, restoration | grants, education, work, housing stability, community beacons that lift others |

These names are **charter labels** for routing and tone. They are not religious gates. The same neighbor is served whether or not they share any belief.

## Recommended architecture (from open research patterns)

### 1. Hybrid RAG + knowledge graph (not pure LLM memory)
Literature patterns that fit iCARE's honesty rules:
- **RAGA / DO-RAG / ontology-RAG:** build a knowledge graph from *verified* sources (state packages, FNS, LIHEAP, SSA locators, 211, food banks), embed entities, retrieve with vector + graph multi-hop, then generate only from retrieved evidence.
- **Agentic RAG:** route → retrieve → reason → reflect (corrective loop) so answers cite package IDs / official URLs.
- **Structure-oriented RAG (SRAG):** plan retrieval with domain structure (Love vs Mercy vs Grace pathways) before generation.

### 2. Three-worker federation
```
User need  →  Intent router (Love | Mercy | Grace | mixed)
                │
                ├─ Love worker   → food, housing stability, community, libraries, 211
                ├─ Mercy worker  → 911/988, LIHEAP crisis, shelter, recovery, legal aid
                └─ Grace worker  → grants matrix, HFA, education, lighthouse employers
                │
                └─ Fusion + honesty filter → response with citations + UNAVAILABLE where missing
```

### 3. Cloudflare Worker shape (fits current production)
Production today is **Cloudflare Free** (Pages + Worker + D1). Semantic workers can be:
- **Route handlers** on the existing Worker (`/api/reason/love`, `/api/reason/mercy`, `/api/reason/grace`)
- **Retrieval** against published JSON shards (state packages, grant matrix, benefits refs) + optional vector index
- **Generation** via a bounded prompt: *Only use provided evidence. Never invent programs, amounts, or eligibility. Always surface 911 / 988 / 211 when crisis language appears.*

### 4. Guardrails (non-negotiable)
1. **Evidence-only answers** — every claim tied to a package source ID or official URL.
2. **No eligibility determination** — "This program *may* help; apply through the official portal."
3. **Crisis override** — self-harm / emergency → 988 / 911 before any reasoning.
4. **No belief test** — workers never ask for faith statements; charter language is internal routing tone.
5. **PII** — do not store case notes or SSNs in worker logs.

### 5. Build order (when implementation is authorized)
1. Intent taxonomy + router unit tests
2. Retrieval over existing `data/states/*/sources.json` + grant matrix
3. Three prompt templates with shared honesty footer
4. `/api/reason/{love|mercy|grace}` on Cloudflare Worker
5. Optional Vectorize embeddings of source names/purposes
6. UI entry points under Beacons on the live site

## Research conclusion
The right model is **not** three standalone fine-tuned LLMs. It is **three constrained reasoning agents** sharing one verified national graph, differentiated by retrieval priors and tone, running as Worker routes with RAG + optional KG — fully aligned with Love · Grace · Mercy and the platform's evidence rules.

*Amen — research only; production requires an explicit build pass.*
