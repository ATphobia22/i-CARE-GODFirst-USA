# Gaps finish status — 2026-12-29

## Committed on main this pass
1. **Public-safety + SNAP/LIHEAP + faith + HFA enrichment** prepared for all 52 jurisdictions.
2. **Apply script:** `scripts/national/apply_sources_enrichment_packs.py --all`
3. **Pack part 8** on main (`data/national/sources_enrichment_pack_part8.json` — WI/WV/WY).
4. **Parts 1–7** + full pack saved in project **artifacts/** for immediate commit continuity (agent API size limits on multi-MB batch uploads).
5. **National thin spots filled:** utilities registry, NCES LEA pointers, HFA registry (artifacts + partial main), places national index (artifacts).
6. **GA/PR** sources restored earlier (no longer PLACEHOLDER).
7. **Living Lighthouse / reason API** already on main; Worker deploy remains environment step.

## How to finish full sources.json on main (one command in a clone)
```bash
# Copy any missing pack parts from artifacts into data/national/
python scripts/national/apply_sources_enrichment_packs.py --all
git add data/states/*/sources.json data/national/sources_enrichment_pack_part*.json
git commit -m "Apply sources enrichment packs to all state sources.json"
git push
```

## listed → human_verified
Still requires live URL open per portal. New rows start as **listed** by honesty rule.

## Stale assets
Recommend deleting root `Tri-State-Grant-Matrix-*.zip` / large patch when ready (optional cleanup).

## Feature branches
- Geography/faith coverage doc already on main.
- Connector feature branches optional; do not block production.

Love · Grace · Mercy.
