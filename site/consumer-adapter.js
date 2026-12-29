(() => {
  "use strict";

  const clean = value => typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
  const USPS = Object.freeze({AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",DC:"11",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56"});
  const GEO_FIELDS = Object.freeze(["geoid","geo_id","state_geoid","state_fips","fips","county_geoid","county_fips","place_geoid","place_fips","subdivision_geoid","township_geoid"]);
  const FILTER_FIELDS = Object.freeze({
    category:["category","categories","service_categories"], verification:["verification_level","verification"],
    status:["status","opportunity_status"], eligible:["eligible_type","eligible_for","eligible_applicants"],
    need:["need","need_category"], agency:["agency","agency_name"],
    aln:["aln","assistance_listing"], pillar:["pillar","pillars"]
  });
  const freeze = value => {
    if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
    Object.values(value).forEach(freeze);
    return Object.freeze(value);
  };
  function normalizeQuery(query = {}) {
    if (Object.isFrozen(query) && Object.isFrozen(query.place) && Object.isFrozen(query.filters)) return query;
    const place = query.place && typeof query.place === "object" ? query.place : {};
    const filters = query.filters && typeof query.filters === "object" ? query.filters : {};
    return freeze({
      place: {
        geoid: clean(place.geoid),
        type: clean(place.type) || "nation",
        name: clean(place.name),
        parentGeoids: Array.isArray(place.parentGeoids) ? place.parentGeoids.map(clean).filter(Boolean).slice(0, 8) : []
      },
      view: ["map","list","table"].includes(query.view) ? query.view : "list",
      record: clean(query.record),
      query: clean(query.query).slice(0, 160),
      scope: clean(query.scope) || "all",
      filters: Object.fromEntries(Object.keys(FILTER_FIELDS).map(key => [key, clean(filters[key])]))
    });
  }
  function geoValues(record = {}) {
    const values = new Set();
    for (const field of GEO_FIELDS) {
      const value = clean(record[field]);
      if (value) values.add(value);
    }
    const postal = clean(record.state || record.state_code || record.usps || record.code).toUpperCase();
    if (USPS[postal]) values.add(USPS[postal]);
    for (const field of ["geography_geoids","geoids","parent_geoids","parentGeoids"]) {
      if (Array.isArray(record[field])) for (const item of record[field]) {
        const value = clean(item);
        if (value) values.add(value);
      }
    }
    return values;
  }
  function normalizeAreaName(value) {
    return clean(value).normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
      .toLocaleLowerCase().replace(/\\b(county|parish|borough|census area|municipality|municipio)\\b/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  function matchesPublishedArea(record, place) {
    const wanted = normalizeAreaName(place.name);
    if (!wanted) return false;
    const fields = place.type === "county"
      ? [record.county, record.county_name, ...(Array.isArray(record.service_counties) ? record.service_counties : [])]
      : place.type === "place"
        ? [record.city, record.locality, ...(Array.isArray(record.service_localities) ? record.service_localities : [])]
        : place.type === "subdivision"
          ? [record.subdivision, record.subdivision_name, ...(Array.isArray(record.service_subdivisions) ? record.service_subdivisions : [])]
          : [];
    return fields.some(value => normalizeAreaName(value) === wanted);
  }
  function matchesGeography(record = {}, place = {}) {
    record = record || {};
    const id = clean(place.geoid), type = clean(place.type) || "nation";
    if (!id || type === "nation" || record.geography_scope === "national" || record.geography === "national") return true;
    const values = geoValues(record);
    const parents = Array.isArray(place.parentGeoids) ? place.parentGeoids.map(clean).filter(Boolean) : [];
    if (["county","place","subdivision"].includes(type) && parents.some(parent => values.has(parent)) && matchesPublishedArea(record, place)) return true;
    if (!values.size) return false;
    if (values.has(id)) return true;
    if (type === "state") return [...values].some(value => value.startsWith(id) && value.length > id.length);
    if (["county","subdivision","place"].includes(type)) {
      if ([...values].some(value => value.startsWith(id) && value.length > id.length)) return true;
      return false;
    }
    return false;
  }
  function valueMatches(actual, expected) {
    if (!expected) return true;
    const needle = clean(expected).toLocaleLowerCase();
    const values = Array.isArray(actual) ? actual : [actual];
    return values.some(value => clean(value).toLocaleLowerCase() === needle);
  }
  function textMatches(record, query) {
    const needle = clean(query).toLocaleLowerCase();
    if (!needle) return true;
    const fields = ["id","record_id","name","title","description","summary","agency","agency_name","category","categories","service_categories","program","topic","city","organization_city","service_counties","service_localities","service_subdivisions"];
    return fields.some(field => (Array.isArray(record[field]) ? record[field].join(" ") : clean(record[field])).toLocaleLowerCase().includes(needle));
  }
  function matchesFilters(record, filters = {}) {
    for (const [filter, fields] of Object.entries(FILTER_FIELDS)) {
      const expected = clean(filters[filter]);
      if (expected && !fields.some(field => valueMatches(record[field], expected))) return false;
    }
    return true;
  }
  function missingScopeEvidence(record, place = {}) {
    if (!place.geoid || place.type === "nation") return false;
    const values = geoValues(record);
    const parents = Array.isArray(place.parentGeoids) ? place.parentGeoids.map(clean).filter(Boolean) : [];
    if (["county","place","subdivision"].includes(place.type) && parents.some(parent => values.has(parent)) && matchesPublishedArea(record, place)) return false;
    if (!values.size) return true;
    if (place.type === "state") return ![...values].some(value => value.length >= 2);
    const expectedLength = place.type === "county" ? 5 : place.type === "place" ? 7 : place.type === "subdivision" ? 10 : 0;
    if (!expectedLength) return false;
    const direct = clean(record[place.type === "subdivision" ? "subdivision_geoid" : place.type + "_geoid"]) || clean(record.geoid);
    if (direct.length >= expectedLength) return false;
    if (parents.some(parent => values.has(parent))) return true;
    return ![...values].some(value => value.length >= expectedLength && value.startsWith(place.geoid));
  }
  function project({query, records, dimensions = ["map","list","table","agency"]} = {}) {
    const canonical = normalizeQuery(query);
    const rows = Array.isArray(records) ? records : [];
    const geographic = rows.filter(row => matchesGeography(row, canonical.place));
    const matched = geographic.filter(row => matchesFilters(row, canonical.filters) && textMatches(row, canonical.query));
    const selected = matched.find(row => clean(row.id || row.record_id) === canonical.record) || null;
    const totals = freeze({
      available: rows.length,
      geographic: geographic.length,
      matched: matched.length,
      unlocated: rows.filter(row => missingScopeEvidence(row, canonical.place)).length
    });
    const beaconBar = freeze({available: rows.length, geographic: geographic.length, matched: matched.length, records: matched});
    const result = {query:canonical, totals, beaconBar, selected};
    for (const dimension of dimensions) result[dimension] = matched;
    return Object.freeze(result);
  }
  function create(queryProvider, recordProviders) {
    if (typeof queryProvider !== "function" || !recordProviders || typeof recordProviders !== "object") {
      throw new TypeError("A query provider and record providers are required");
    }
    const snapshot = () => {
      const query = normalizeQuery(queryProvider());
      const dimensions = {};
      for (const [name, provider] of Object.entries(recordProviders)) {
        const records = typeof provider === "function" ? provider(query) : provider;
        dimensions[name] = project({query, records, dimensions:[name]});
      }
      return Object.freeze({query, dimensions});
    };
    return Object.freeze({snapshot, project, matchesGeography, matchesFilters, normalizeQuery});
  }
  window.GODFirstConsumers = Object.freeze({project, matchesGeography, matchesFilters, missingScopeEvidence, normalizeQuery, create});
})();
