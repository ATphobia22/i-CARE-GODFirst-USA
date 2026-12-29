# Public-safety trio batch merged (deltas) — 2026-12-29

States: **DE · HI · KS · ME · MD · MA · MN · MS · MO · MT**

Each has `data/states/{CODE}/sources_public_safety_delta.json` with **+3 listed** entries:
- EMS state office
- Fire marshal
- State police / highway patrol

## Apply into sources.json

From repo root (uses national directory; same entries):

```bash
python scripts/national/expand_public_safety_into_sources.py --state DE
python scripts/national/expand_public_safety_into_sources.py --state HI
# …or all remaining:
python scripts/national/expand_public_safety_into_sources.py --all
```

## Expected counts after apply

| State | + | Total |
| --- | --- | --- |
| DE | 3 | 40 |
| HI | 3 | 49 |
| KS | 3 | 41 |
| ME | 3 | 40 |
| MD | 3 | 40 |
| MA | 3 | 43 |
| MN | 3 | 39 |
| MS | 3 | 40 |
| MO | 3 | 40 |
| MT | 3 | 41 |

Honesty: state-level directory only. Emergencies 911 · Community 211.

Love · Grace · Mercy.
