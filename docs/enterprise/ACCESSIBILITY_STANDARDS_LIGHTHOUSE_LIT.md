# Accessibility standards — Lighthouse Lit / iCARE

**As of:** 2026-12-29  
**Target for new UI:** **WCAG 2.2 Level AA** (best practice).  
**U.S. state/local public content (ADA Title II rule):** **WCAG 2.1 Level AA** remains the federal compliance reference for many entities — meeting 2.2 AA covers 2.1 AA and adds newer criteria.

## Why this matters here

People in crisis, caregivers, and agency staff use phones, keyboards, screen readers, and high zoom. A lighthouse that cannot be reached is not lit for everyone.

## Platform checklist (civic UX)

| Area | Requirement |
|------|-------------|
| Keyboard | All controls operable without a mouse; no keyboard trap |
| Focus | Visible focus; focus not fully obscured by sticky bars (2.4.11) |
| Touch | Minimum target size ~44×44 CSS px where practical (2.5.8 floor is lower; we aim higher) |
| Contrast | Text ≥ 4.5:1; large text ≥ 3:1; UI components ≥ 3:1 |
| Structure | Landmarks, headings, skip link, meaningful page titles |
| Forms | Programmatic labels (not placeholder-only); clear errors |
| Reflow | Usable at ~320px width and 200% zoom without loss of content |
| Motion | Respect `prefers-reduced-motion`; no essential info only in motion |
| Help | Consistent help path (Hope Desk / 911·988·211) |
| Auth | Prefer accessible authentication patterns if login is added later |

## Lighthouse Lit implementation notes

- Skip link to `#main`
- Collapsible mobile nav with `aria-expanded` and Escape to close
- Crisis links always available (One Front Door)
- Place search uses a real `aria-label`
- No hover-only actions for primary doors
- Settings can increase text size and reduce motion (local only)

## Testing cadence

1. Automated scan (axe / Lighthouse) on home, care, catalog, churches
2. Manual keyboard pass on mobile drawer and place search
3. Spot-check with zoom 200% and narrow viewport
4. Record known limitations in an accessibility statement when the site is production-stable

## Sources

- W3C WCAG 2.2
- DOJ ADA Title II web rule (WCAG 2.1 AA reference)
- Section 508 (federal ICT; aligns with WCAG)

*A person is never a file — and every person should be able to reach the door.*
