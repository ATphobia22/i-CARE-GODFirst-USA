(() => {
  "use strict";
  const clean=value=>typeof value==="string"?value.trim():"";
  const GEO_FIELDS=["geoid","state_geoid","county_geoid","place_geoid","subdivision_geoid","township_geoid"];
  const FILTER_FIELDS={category:["category"],verification:["verification_level","verification"],status:["status","opportunity_status"],eligible:["eligible_type","eligible_for"],need:["need","need_category"],agency:["agency","agency_name"],aln:["aln","assistance_listing"],pillar:["pillar","pillars"]};
  function geoValues(record){
    const values=new Set();
    for(const field of GEO_FIELDS){const value=clean(record?.[field]);if(value)values.add(value);}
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
  function project({query,records,dimensions=["map","list","table","agency"]}){
    const rows=Array.isArray(records)?records:[];
    const place=query?.place||{type:"nation",geoid:""};
    const scoped=rows.filter(row=>matchesGeography(row,place));
    const matched=scoped.filter(row=>matchesFilters(row,query?.filters||{}));
    const result={query,totals:Object.freeze({available:rows.length,geographic:scoped.length,matched:matched.length,unlocated:place.type==="nation"?0:rows.filter(row=>!geoValues(row).size).length}),beaconBar:Object.freeze({matched:matched.length,records:matched}),selected:matched.find(row=>clean(row.id||row.record_id)===clean(query?.record))||null};
    for(const dimension of dimensions)result[dimension]=matched;
    return Object.freeze(result);
  }
  function create(queryProvider,recordProviders){
    if(typeof queryProvider!=="function"||!recordProviders||typeof recordProviders!=="object")throw new TypeError("A query provider and record providers are required");
    const snapshot=()=>{const query=queryProvider();const dimensions={};for(const [name,provider] of Object.entries(recordProviders)){const rows=typeof provider==="function"?provider(query):provider;dimensions[name]=project({query,records:rows,dimensions:[name]});}return Object.freeze({query,dimensions});};
    return Object.freeze({snapshot,project,matchesGeography,matchesFilters});
  }
  window.GODFirstConsumers=Object.freeze({project,matchesGeography,matchesFilters,create});
})();