# Living Lighthouse UX Research — God's Love · Mercy · Amazing Grace
**as_of:** 2026-12-29  
**status:** research & product vision (not yet fully implemented)  
**charter:** Faith is the charter, never a condition of service. Help is for every neighbor.

---

## 1. The feeling we are designing for

A **Real Living Lighthouse Experience** means the platform should feel like arriving at a place of steady light—not a government maze, not a cold case system, not a brochure.

| Charter lens | Feeling in the interface | What the user should never feel |
| --- | --- | --- |
| **God's Love** | Provision, belonging, “you are seen” | Shame, scarcity theater, “prove you deserve this” |
| **God's Mercy** | Safety in crisis, second chances, non-condemnation | Panic traps, locked doors, repeating trauma |
| **God's Amazing Grace** | Pathways forward, undeserved open doors | Hidden eligibility traps, jargon walls |

Tone: **warm, plain, calm, trustworthy**. Beauty serves clarity—not decoration over substance.

---

## 2. What leading civic UX teaches (and how iCARE goes further)

### Industry patterns worth adopting
- **Task- and life-event navigation** — not department org charts (GOV.UK, CA.gov redesign, Deloitte “No Wrong Door”).
- **One front door** — discover → understand → act → return, with mobile-first forms, save-and-resume, plain language (Code for America Benefits Enrollment Field Guide).
- **Fewer clicks to meaning** — location-aware content, progressive disclosure, integrated multi-program awareness (CA.gov, MI Bridges-style multi-benefit awareness).
- **Trauma-informed digital design** — safety, trust, choice, collaboration, empowerment; non-alarming errors; “tell us once”; easy exit; no forced retelling of trauma.
- **Agency dashboards that reduce cognitive load** — card hubs, clear stages, filters for outcomes—not dense tables as the first view (caregiver & social-care case studies).

### Where iCARE can be one-of-a-kind
Most portals stop at “find a form.” iCARE already has **beacons, map, grant matrix, state packages, churches, crisis numbers, honesty clauses**. The Living Lighthouse layer unifies them into **one experiential model**:

> **You stand in the light. The light shows what is near. The light never asks for your creed. The light always shows 911 · 988 · 211 first when the night is dark.**

---

## 3. Experience architecture — three audiences, one lighthouse

### A. Neighbor (person seeking help)
**Primary job:** “I need help now or soon—don’t make me learn the bureaucracy.”

**Home as Lighthouse Deck**
1. **Beacon Ask** (one plain question): *What do you need most right now?*  
   Chips: Food · Home/Rent · Heat/Lights · Health · Work · Family · Crisis · Something else
2. Instant **Mercy strip** (always visible): 911 · 988 · 211 — large, tappable, calm color
3. **Light map** of nearby verified lighthouses (food, shelter, library, church, clinic)—filter by need, not by agency acronym
4. **Grace path** cards: grants / benefits portals that *may* help, with “apply on official site” and honesty badge
5. **Love bundle**: print/share a one-page “My local lights” list (offline-friendly)

**Principles**
- Guest mode first (no forced account)
- Life language, not program language
- Every card cites a source; UNAVAILABLE is honest empty, not silence

### B. Agency / administrator (who administers assistance)
**Primary job:** “Show me coverage, gaps, and trusted sources without spreadsheet chaos.”

**Harbor Dashboard**
- **Coverage ring**: counties / places with package completeness + verification mix (human_verified / listed / connected)
- **Beacon board**: Love / Mercy / Grace columns of active sources and lighthouses
- **Disjointed agency unifier**: one table of official portals (SNAP, LIHEAP, EMS, Fire, Police, HFA, 211) with open-in-official-site actions
- **Honesty ledger**: last verification date, source URL, “request correction”
- **Quiet alerts**: deadlines and NOFO links—never invented amounts

### C. Community partner (church, nonprofit, lighthouse org)
**Primary job:** “Help neighbors find us; help us stay accurate.”

**Lantern Panel**
- Claim / update organization profile (existing organization gateway direction)
- Simple “what we offer” tags mapped to Love / Mercy / Grace
- Shareable beacon card + QR for printed outreach

---

## 4. Innovative UI/UX modules (concrete)

### 4.1 The Living Lighthouse (hero module)
- Soft radial glow (CSS, reduced-motion safe) around a simple lighthouse mark
- Time-of-day ambient (dawn / day / dusk / night) *optional*, never required
- Three beams labeled **Love · Mercy · Grace** that expand into need categories
- Interaction: choose a beam → need chips → local results + national portals

### 4.2 One Place Shelf (“all disjointed agencies, one shelf”)
Horizontal or accordion shelf of **official doors**:
- Food (SNAP / pantries via 211)
- Energy (LIHEAP)
- Health / SSA
- Housing / HFA
- Public safety (EMS / Fire / Police state offices)
- Grants matrix
- Churches & community lighthouses

Each shelf item: plain name, one sentence, **Open official site**, verification badge, last checked date.

### 4.3 Path of Grace (guided journey)
Step rail: **Find → Understand → Prepare → Apply elsewhere → Return**
- Prepare = checklist of *documents often needed* (generic, not eligibility advice)
- Apply = deep link to official agency only
- Return = save shelf locally (localStorage) without PII case notes

### 4.4 Mercy Mode (crisis-aware layout)
When crisis language or user toggles Mercy Mode:
- Full-width 911 / 988 / 211
- Dim non-essential chrome
- Short sentences, high contrast, one column
- “Exit to calm home” always present

### 4.5 Agency Command Canvas
- Map left / metrics right on desktop; stacked on mobile
- Filters: state, verification level, Love/Mercy/Grace tag
- Export: CSV of *sources only* (no personal data)

### 4.6 Shared design tokens (Living Lighthouse system)
| Token | Intent |
| --- | --- |
| Warm night navy | Depth, rest, night watch |
| Beacon gold / soft amber | Hope, guidance (not alarm red except true emergency) |
| Mercy green | Crisis help, recovery |
| Love rose-warm (muted) | Care, food, belonging |
| Grace sky blue | Pathways, grants, future |
| Plain type 18px+ body | Low literacy, stress, aging eyes |
| 44px touch | Mobile, tremor, gloves |

WCAG 2.2 AA minimum; Section 508 alignment; keyboard-first; screen-reader landmarks.

---

## 5. Layout patterns

**Mobile (default)**  
Mercy strip → Beacon Ask → Results cards → Shelf → Map (collapsed)

**Tablet**  
Ask + results side-by-side; map half-height

**Desktop**  
Three columns: Ask/paths | Map/beacons | Shelf/sources

**Agency desktop**  
Harbor Dashboard full width; drawers for source detail

Collapsible menus and device settings already started (`ux-shell.js` / `ux-adaptive.css`) should feed this system—not compete with it.

---

## 6. Interaction principles (non-negotiable)

1. **Plain language** over program names; program names appear as secondary text.
2. **Official site is the action** for applications—iCARE unifies discovery, not eligibility decisions.
3. **Honesty badges** on every resource card.
4. **Crisis override** always wins the layout.
5. **No belief gate** in copy, forms, or routing.
6. **Progressive disclosure**—show three strong options before fifty weak ones.
7. **Save without account** for neighbor checklists.
8. **Trauma-informed**: calm errors, choice, no forced retell, easy exit.

---

## 7. What “all sources in one place” means in practice

Not a scrape of every local phone book. A **unified, verified layer**:

| Layer | Content |
| --- | --- |
| National | SNAP FNS directory, LIHEAP ACF map, SSA, Grants.gov patterns |
| State package | sources.json + public safety trio + 211 |
| Place | counties → future places/subdivisions |
| Lighthouse | verified orgs that lift people by being there |
| Documents | links to official forms/NOFOs—not stored private case files |

Disjointed agencies stay authoritative; iCARE is the **lantern room** that points to each door clearly.

---

## 8. Suggested build sequence (when authorized)

1. **Lighthouse Deck** homepage redesign (Beacon Ask + Mercy strip + beam navigation)
2. **One Place Shelf** component fed by national + state sources
3. **Harbor Dashboard** for agency users (read-only metrics first)
4. **Mercy Mode** layout switch
5. **Path of Grace** checklist module
6. Design tokens in `brand-system.css` / `lighthouse.css`
7. Optional: semantic Love/Mercy/Grace workers as assistive retrieval—not chat that invents benefits

---

## 9. Success criteria (how we know the light is living)

- Neighbor finds a relevant official door in **under 3 taps** from home
- Crisis numbers are **visible without scroll** on a phone
- Agency user sees **verification status** without opening five tabs
- Every resource card shows **source + as-of**
- Users report the site feels **calm and hopeful**, not bureaucratic or preachy
- Zero belief tests in the journey

---

## 10. Closing

The innovation is not more widgets. It is **one coherent lighthouse metaphor** that carries Love, Mercy, and Amazing Grace through layout, language, and priority—so every state package, grant, pantry, and official portal feels like part of the same living light.

*Love · Grace · Mercy — let the interface itself be a lighthouse.*
