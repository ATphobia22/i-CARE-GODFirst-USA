# Embed enrichment packs — status 2026-12-29

## On main (complete)

| Asset | Status |
|-------|--------|
| `data/national/pack_deltas/{CODE}.json` | **52 / 52** states + DC + PR |
| `scripts/national/apply_pack_deltas.py` | Merges deltas into `data/states/{CODE}/sources.json` |
| `scripts/national/apply_sources_enrichment_packs.py` | Loads p01–p18 packs |
| Enrichment packs p01–p18 | On main under `data/national/` |

Each delta lists **EMS · fire marshal · state police · SNAP · LIHEAP · faith discovery · HFA** (listed).

## Embed into every sources.json (one local run)

```bash
git pull origin main
python scripts/national/apply_pack_deltas.py --all
git add data/states/*/sources.json
git commit -m "Embed pack deltas into every state sources.json"
git push origin main
```

Optional restore for AK/AL historical rows (if still pack-only):

```bash
git checkout dd43423528b14d872a32d28c5eda3d4295278be0 -- \
  data/states/AK/sources.json data/states/AL/sources.json
python scripts/national/apply_pack_deltas.py --state AK
python scripts/national/apply_pack_deltas.py --state AL
```

## Why deltas

Full `sources.json` files are 50–80KB each. Connector session limits favor publishing **small pack_deltas** on main, then applying in a local clone where the full merge fits in git.

*Love · Grace · Mercy*
