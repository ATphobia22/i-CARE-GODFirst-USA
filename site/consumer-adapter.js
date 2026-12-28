(() => {
  "use strict";
  const clean=value=>typeof value==="string"?value.trim():"";
  const GEO_FIELDS=["geoid","state_geoid","county_geoid","place_geoid","subdivision_geoid","township_geoid"];
  const USPS={AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",DC:"11",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56"};\n  const FILTER_FIELDS={category:["category"],verification:["verification_level","verification"],status:["status","opportunity_status"],eligible:["eligible_type","eligible_for"],need:["need","need_category"],agency:["agency","agency_name"],aln:["aln","assistance_listing"],pillar:["pillar","pillars"]};
  function geoValues(record){
    const values=new Set();
    for(const field of GEO_FIELDS){const value=clean(record?.[field]);if(value)values.add(value);}\n    const postal=clean(record?.state).toUpperCase();if(USPS[postal])values.add(USPS[postal]);
    for(const value of Array.isArray(record?.geography_geoids)?record.geography_geoids:[]){const id=clean(value);if(id)values.add(id);}
    if(Array.isArray(record?.parent_geoids))for(const value of record.parent_geoids){const id=clean(value);if(id)values.add(id);}
    return values;
  }
  function matchesGeography(record,place){
    if(!place||!place.geoid||place.type==="nation")return true;
    const values=geoValues(record),id=clean(place.geoid);
    if(!values.size)return false;
    if(values.has(id))return true;
    if(place.type==="state")return values.has(id)||[...values].some(value=>value.startsWith(id)&&value.length>2);
    return false;
  }
  function valueMatches(actual,expected){
    if(!expected)return true;
    if(Array.isArray(actual))return actual.some(value=>clean(String(value)).toLowerCase()===expected.toLowerCase());
    return clean(String(actual??"")).toLowerCase()===expected.toLowerCase();
  }
  function matchesFilters(record,filters={}){
    for(const [filter,fields] of Object.entries(FILTER_FIELDS)){
      const expected=clean(filters[filter]);if(!expected)continue;
      if(!fields.some(field=>valueMatches(record?.[field],expected)))return false;
    }
    return true;
  }
  function missingScopeEvidence(record,place){\n    if(!place||place.type==="nation")return false;\n    const field=place.type==="county"?"county_geoid":place.type==="place"?"place_geoid":place.type==="subdivision"?"subdivision_geoid":null;\n    if(!field)return geoValues(record).size===0;\n    const direct=clean(record?.[field])||(clean(record?.geoid).length===(place.type==="county"?5:place.type==="place"?7:10)?clean(record.geoid):"");\n    if(direct)return false;\n    return (place.parentGeoids||[]).some(parent=>geoValues(record).has(parent));\n  }\n  function project({query,records,dimensions=["map","list","table","agency"]}){
    const rows=Array.isArray(records)?records:[];
    const place=query?.place||{type:"nation",geoid:""};
    const scoped=rows.filter(row=>matchesGeography(row,place));
    const matched=scoped.filter(row=>matchesFilters(row,query?.filters||{}));
    const result={query,totals:Object.freeze({available:rows.length,geographic:scoped.length,matched:matched.length,unlocated:rows.filter(row=>missingScopeEvidence(row,place)).length}),beaconBar:Object.freeze({matched:matched.length,records:matched}),selected:matched.find(row=>clean(row.id||row.record_id)===clean(query?.record))||null};
    for(const dimension of dimensions)result[dimension]=matched;
    return Object.freeze(result);
  }
  function create(queryProvider,recordProviders){
    if(typeof queryProvider!=="function"||!recordProviders||typeof recordProviders!=="object")throw new TypeError("A query provider and record providers are required");
    const snapshot=()=>{const query=queryProvider();const dimensions={};for(const [name,provider] of Object.entries(recordProviders)){const rows=typeof provider==="function"?provider(query):provider;dimensions[name]=project({query,records:rows,dimensions:[name]});}return Object.freeze({query,dimensions});};
    return Object.freeze({snapshot,project,matchesGeography,matchesFilters});
  }
  window.GODFirstConsumers=Object.freeze({project,matchesGeography,matchesFilters,missingScopeEvidence,create});
})();