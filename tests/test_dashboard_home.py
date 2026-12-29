import json, pathlib, re
ROOT=pathlib.Path(__file__).resolve().parents[1]
def read(p): return (ROOT/p).read_text(encoding='utf-8')
def test_dashboard_is_homepage():
    idx=read('site/index.html'); dash=read('site/dashboard.html')
    assert idx==dash
    assert 'Full Map' in idx and 'Dedicated to my Parents Bill and Beverly Tucker' in idx
    assert 'rel="canonical" href="https://tri-state-grant-matrix.pages.dev/"' in idx
    assert "2,112" not in idx and "1,661" not in idx
    assert "registered sources</b>" not in idx
def test_catalog_preserved_and_linked():
    cat=read('site/catalog.html')
    assert 'Grant Catalog' in cat and 'rel="canonical" href="https://tri-state-grant-matrix.pages.dev/catalog"' in cat
    assert './catalog.html' in read('site/index.html')
def test_routing_metadata():
    sm=read('site/sitemap.xml'); assert '/catalog</loc>' in sm and '/dashboard</loc>' not in sm
    man=json.loads(read('site/manifest.webmanifest')); assert man['start_url']=='/'
    assert any(s['url']=='/catalog' for s in man['shortcuts'])
    sw=read('site/service-worker.js'); assert 'catalog.html' in sw
    assert re.search(r'const CACHE="icare-godfirst-usa-v\d+"', sw), 'versioned cache name is required'

def test_dashboard_core_initializes_without_waiting_for_optional_beacon_snapshot():
    idx = read("site/index.html")
    load = idx.split("async function load(){", 1)[1].split("\nasync function loadOptionalDashboardData", 1)[0]
    assert "Promise.allSettled" in load
    assert "initMap()" in load
    assert load.index("initMap()") < load.index("Promise.allSettled")
    assert "faith-beacons.json" not in load
    assert "loadFaithBeacons" in idx


def test_national_beacon_registry_and_worker_health_are_rendered_independently():
    idx = read("site/index.html")
    assert "consumerProjection(DATA.faithBeacons||[]).map" in idx
    assert "consumerProjection(DATA.currentSources).map" in idx
    assert "function sharedConsumerQuery()" in idx
    assert "data/care/verified-beacons.json" in idx
    assert "activeBeaconRows()" in idx
    assert "consumerProjection(DATA.faithBeacons||[])" in idx
    assert "const projection=consumerProjection(DATA.packages)" in idx
    assert "projection.table.filter" in idx
    assert "GODFirstApi.readiness()" in idx
    assert 'GODFirstApi.get("/api/community/health")' in idx


def test_dashboard_exposes_a_live_local_date_time_and_timezone_clock():
    idx = read("site/index.html")
    assert 'id="dashboard-clock"' in idx
    assert 'id="dashboard-date"' in idx
    assert 'id="dashboard-time"' in idx
    assert 'id="dashboard-timezone"' in idx
    assert "function startDashboardClock()" in idx
    assert "Intl.DateTimeFormat" in idx
    assert "resolvedOptions().timeZone" in idx
    assert "setInterval(updateDashboardClock,1000)" in idx
