# Embed enrichment packs — status 2026-12-29

## Done on main
- `scripts/national/apply_sources_enrichment_packs.py` updated to load **p01–p18** and part* packs
- Packs **p01–p18** present under `data/national/`
- **AK** and **AL** `sources.json` currently hold the **7 pack portal rows** (listed). A brief connector error had replaced those two files with a placeholder; full historical rows for AK/AL must be restored from commit `dd434235` then re-applied (commands below).

## Embed all 52 states (run in a local clone)

```bash
git clone https://github.com/ATphobia22/i-CARE-GODFirst-USA.git
cd i-CARE-GODFirst-USA
# Restore AK + AL full history from pre-placeholder parent if needed:
git checkout dd43423528b14d872a32d28c5eda3d4295278be0 -- data/states/AK/sources.json data/states/AL/sources.json
python scripts/national/apply_sources_enrichment_packs.py --all
git add data/states/*/sources.json
git commit -m "Embed all enrichment packs into every state sources.json"
git push origin main
```

## What each pack adds (per state)
EMS state office · Fire marshal · State police · SNAP (FNS) · LIHEAP (ACF) · Faith discovery · HFA (NCSHA)  
All start as **listed** until human verification.

## Agent note
GitHub connector payload limits prevent pushing ~50–80KB × 52 full `sources.json` files in one agent session. Local apply + push is the reliable path.
