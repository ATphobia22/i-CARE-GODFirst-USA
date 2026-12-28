(() => {
  "use strict";
  const root="./data/national/";
  const cache=new Map();
  let statesPromise=null;
  const clean=v=>typeof v==="string"?v.trim():"";
  async function json(path){
    if(!cache.has(path)){
      const pending=fetch(path,{cache:"force-cache"}).then(response=>{
        if(!response.ok)throw new Error("Census geography unavailable ("+response.status+"): "+path);
        return response.json();
      }).catch(error=>{cache.delete(path);throw error;});
      cache.set(path,pending);
    }
    return cache.get(path);
  }
  async function states(){
    if(!statesPromise)statesPromise=json(root+"states.json").then(data=>{
      if(!Array.isArray(data.records))throw new Error("Invalid Census state registry");
      return data.records;
    }).catch(error=>{statesPromise=null;throw error;});
    return statesPromise;
  }
  async function stateFor(geoid){
    const list=await states();
    return list.find(row=>row.geoid===geoid)||null;
  }
  async function recordsFor(stateGeoid,kind){
    const state=await stateFor(stateGeoid);
    if(!state)throw new Error("Unknown Census state GEOID: "+stateGeoid);
    const file=kind==="county"?"counties":kind==="place"?"places":kind==="subdivision"?"subdivisions":null;
    if(!file)throw new Error("Unsupported Census geography type: "+kind);
    const data=await json(root+stateGeoid+"/"+file+".json");
    if(!Array.isArray(data.records))throw new Error("Invalid Census "+file+" shard for "+stateGeoid);
    return data.records;
  }
  async function locate(geoid,type){
    const id=clean(geoid),kind=clean(type);
    if(!id||!kind)throw new Error("GEOID and geography type are required");
    if(kind==="state"){
      const row=await stateFor(id);
      return row?{...row,kind:"state"}:null;
    }
    if(kind==="nation")return{id:"nation:US",geoid:"US",type:"nation",name:"United States",parent_geoid:null,kind:"nation"};
    const stateGeoid=id.slice(0,2);
    const rows=await recordsFor(stateGeoid,kind);
    const row=rows.find(item=>item.geoid===id);
    return row?{...row,kind}:null;
  }
  async function resolve(geoid,type){
    const record=await locate(geoid,type);
    if(!record)return null;
    let parent=null;
    if(record.parent_geoid){
      const parentId=record.parent_geoid;
      const parentType=parentId.length===2?"state":parentId.length===5?"county": "unknown";
      if(parentType!=="unknown")parent=await resolve(parentId,parentType);
    }else if(record.kind==="state"){
      parent=await resolve("US","nation");
    }
    return Object.freeze({...record,parent,provenance:"OBSERVED",vintage:2024,source:"U.S. Census Bureau 2024 Gazetteer Files"});
  }
  async function children(geoid,type){
    const id=clean(geoid),kind=clean(type);
    if(kind==="nation")return (await states()).map(row=>Object.freeze({...row,kind:"state"}));
    if(kind==="state"){
      const [counties,places,subdivisions]=await Promise.all([recordsFor(id,"county"),recordsFor(id,"place"),recordsFor(id,"subdivision")]);
      return [...counties,...places,...subdivisions].map(row=>Object.freeze({...row,kind:row.type==="county_equivalent"?"county":row.type==="place"?"place":"subdivision"}));
    }
    if(kind==="county"){
      const [stateCounties,stateSubs]=await Promise.all([recordsFor(id.slice(0,2),"county"),recordsFor(id.slice(0,2),"subdivision")]);
      const county=stateCounties.find(row=>row.geoid===id);
      return county?stateSubs.filter(row=>row.parent_geoid===id).map(row=>Object.freeze({...row,kind:"subdivision"})):[];
    }
    return [];
  }
  const api=Object.freeze({resolve,children,clear:()=>{cache.clear();statesPromise=null;}});
  window.GODFirstGeography=api;
})();