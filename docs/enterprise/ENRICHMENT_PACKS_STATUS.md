# Enrichment packs status — 2026-12-29

All micro-packs **p01–p18** target `main` under `data/national/`.

| Pack | States |
|------|--------|
| p01 | AK AL AR |
| p02 | AZ CA CO |
| p03 | CT DC DE |
| p04 | FL GA HI |
| p05 | IA ID IL |
| p06 | IN KS KY |
| p07 | LA MA MD |
| p08 | ME MI MN |
| p09 | MO MS MT |
| p10 | NC ND NE |
| p11 | NH NJ NM |
| p12 | NV NY OH |
| p13 | OK OR PA |
| p14 | PR RI SC |
| p15 | SD TN TX |
| p16 | UT VA VT |
| p17 | WA WI WV |
| p18 | WY |

**Apply once into every sources.json:**
```bash
python scripts/national/apply_sources_enrichment_packs.py --all
git add data/states/*/sources.json
git commit -m "Apply all enrichment packs into sources.json"
git push
```

New portals remain **listed** until human verification.
