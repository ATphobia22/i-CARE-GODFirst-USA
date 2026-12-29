# GODFirst Lighthouse Design Language — permanent design rules

i-CARE GODFirst Edition should feel like walking into a welcoming place
where somebody is ready to help you find your way forward — not a
government spreadsheet, analytics console, or disconnected services.
A resident is welcomed, not evaluated. A family feels hope, not
confusion. A nonprofit finds a way to connect. An agency has a partner.

Values, unmistakable in atmosphere and language, never imposed:
**LOVE** — You matter. Let's find the help you need.
**MERCY** — You are not judged by your circumstances.
**AMAZING GRACE** — There is always room for another beginning.
Faith is the charter, never a service gate (28 CFR Part 38 equal
treatment; help never conditioned on belief).

## Visual system
Warm ivory/cream background, deep navy (trust), sunrise gold (light),
calm teal (restoration), friendly readable sans (Public Sans/system),
spacious rounded cards, restrained shadows, consistent recognizable
icons, natural-light/lighthouse/open-door imagery, gentle motion only,
`prefers-reduced-motion` honored. No excessive glow, busy backgrounds,
tiny text, flashing, or decorative animation competing with the work.
Implemented in `site/lighthouse.css` over `site/brand-system.css`.

## Permanent rules
1. **No public dashboard counters, totals, KPI tiles, or numerical
   badges.** Counts live in docs, agency/data pages, and print packets.
   The first screen answers: Am I in the right place? Can this help
   me? What do I do next?
2. Lead with human needs and meaningful actions ("How can we help you
   today?"), plain language first, official term second.
3. **One search, one query state.** `site/lighthouse.js` writes the
   shared query through `GODFirstPlaceState.setQuery` (place-state.js);
   map, list, table, summaries, and navigation consume the same state.
   No separate search logic producing contradictory results.
4. Residents and agency workflows are distinct but connected
   (`site/agency.html` task workspace). Reviewer operations stay
   behind authorization; residents never see review queues.
5. The next action is understandable on every page: guided path
   Need → Location → Resources → Requirements → Contact → Next step,
   progressive disclosure, save-your-place in local storage only.
6. Emergency/crisis pathways (911 / 988 / 211) are easy to find,
   consistently placed, never pushed.
7. Never make people prove worthiness for information or assistance.
   No forced account, location, or story-telling.
8. Clearly distinguish official evidence, reported information, and
   unverified claims with human-readable status: "Official source",
   "Awaiting independent review", "Information needs confirmation".
   Listed ≠ verified eligibility; missing = UNAVAILABLE.
9. AI never replaces human judgment or approves a community resource;
   no AI eligibility determinations (see GODFIRST-AI-GUARDRAILS.md).
10. Every page usable on a phone (375px), keyboard, and screen
    reader: WCAG 2.2 AA target — visible focus not obscured, 44px
    primary targets, contrast ≥4.5:1 text / ≥3:1 UI, never color
    alone, reduced motion, recoverable errors, plain language.
11. Empty results, errors, and unavailable services guide forward —
    another term, a nearby jurisdiction, 211, a human — never a
    dead end.
12. Map and list are synchronized twins; the map is never visual-only
    (searchable list/table equivalent always present).

## References researched (patterns adopted, original implementation)
Michigan 2-1-1 (category tiles + keyword/agency search, call/text/web
parity — mi211.org), Washington 2-1-1 / Connect 211 (plain-language
suggestions over structured taxonomy, optional location), GOV.UK
Design System (task lists, details/progressive disclosure; code MIT,
guidance OGL v3, no crown branding), USWDS (accessible components,
design tokens; mostly CC0), NHS design principles (compassion,
inclusion, plain English; code MIT, no NHS identity), SAMHSA
trauma-informed principles (safety, trust, choice, predictable layout,
quick exit, no autoplay), Open Referral HSDS (see
HSDS-MAPPING.md), WCAG 2.2 (w3.org/TR/WCAG22). No logos, branding,
icons, photos, or prose copied; 211 listing data treated as
proprietary pending a data-sharing agreement — link out, never scrape.
