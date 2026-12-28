(() => {
  "use strict";
  const PARAMS = Object.freeze({place:"place",type:"placeType",view:"view",record:"record",query:"q",scope:"scope"});
  const VIEWS = new Set(["map","list","table"]);
  const TYPES = new Set(["nation","state","county","place","subdivision"]);
  const clean = value => typeof value === "string" ? value.trim().slice(0,160) : "";
  const read = () => {
    const url = new URL(window.location.href);
    const legacy = /^#([A-Z]{2})$/.exec(url.hash);
    const geoid = clean(url.searchParams.get(PARAMS.place)) || (legacy ? "" : "");
    const type = clean(url.searchParams.get(PARAMS.type));
    const view = clean(url.searchParams.get(PARAMS.view));
    return Object.freeze({
      place:Object.freeze({geoid,type:TYPES.has(type)?type:(geoid.length===2?"state":geoid?"unknown":"nation"),name:clean(url.searchParams.get("placeName")),parentGeoids:[]}),
      view:VIEWS.has(view)?view:"list",
      record:clean(url.searchParams.get(PARAMS.record)),
      query:clean(url.searchParams.get(PARAMS.query)),
      scope:clean(url.searchParams.get(PARAMS.scope))||"all",
      filters:Object.freeze({status:clean(url.searchParams.get("status")),eligible:clean(url.searchParams.get("eligible")),need:clean(url.searchParams.get("need")),agency:clean(url.searchParams.get("agency")),aln:clean(url.searchParams.get("aln"))})
    });
  };
  let state = read();
  const listeners = new Set();
  const snapshot = () => state;
  const notify = source => { for (const listener of listeners) listener(state,source); window.dispatchEvent(new CustomEvent("godfirst:place-state",{detail:{state,source}})); };
  const commit = (patch,options={}) => {
    const nextPlace = patch.place ? {...state.place,...patch.place} : state.place;
    const nextFilters = patch.filters ? {...state.filters,...patch.filters} : state.filters;
    state = Object.freeze({...state,...patch,place:Object.freeze(nextPlace),filters:Object.freeze(nextFilters)});
    const url = new URL(window.location.href);
    const put = (key,value) => value ? url.searchParams.set(key,value) : url.searchParams.delete(key);
    put(PARAMS.place,state.place.geoid);put(PARAMS.type,state.place.type==="nation"?"":state.place.type);
    put("placeName",state.place.name);put(PARAMS.view,state.view==="list"?"":state.view);
    put(PARAMS.record,state.record);put(PARAMS.query,state.query);put(PARAMS.scope,state.scope==="all"?"":state.scope);
    for (const [key,value] of Object.entries(state.filters)) put(key,value);
    if (/^#([A-Z]{2})$/.test(url.hash)) url.hash="";
    const method=options.replace?"replaceState":"pushState";
    window.history[method]({godfirst:true}, "", url.pathname+url.search+url.hash);
    notify(options.source||"application");
    return state;
  };
  const setPlace = place => commit({place:{geoid:clean(place.geoid),type:TYPES.has(place.type)?place.type:"unknown",name:clean(place.name),parentGeoids:Array.isArray(place.parentGeoids)?place.parentGeoids.map(clean).filter(Boolean).slice(0,5):[]},record:""},{source:"place"});
  const setFilters = filters => commit({filters},{source:"filters"});
  const subscribe = listener => {listeners.add(listener);return () => listeners.delete(listener);};
  window.addEventListener("popstate",()=>{state=read();notify("history")});
  window.GODFirstPlaceState = Object.freeze({get:snapshot,setPlace,setFilters,setView:view=>commit({view:VIEWS.has(view)?view:"list"},{source:"view"}),setRecord:record=>commit({record:clean(record)},{source:"record"}),setQuery:(query,scope)=>commit({query:clean(query),scope:clean(scope)||"all"},{source:"search"}),subscribe,params:PARAMS});
  document.addEventListener("change",event=>{
    if(event.target?.id==="statesel"){
      const option=event.target.selectedOptions?.[0];
      const code=clean(event.target.value);
      const name=option?.textContent?.replace(/\s*\([A-Z]{2}\)\s*$/,"").trim()||code;
      setPlace({geoid:code?({AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",DC:"11",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56",AS:"60",GU:"66",MP:"69",PR:"72",VI:"78"}[code]||code):"",type:code?"state":"nation",name:code?name:"United States",parentGeoids:[]});
    }
  });
  const search=document.querySelector(".gf-search");
  if(search) search.addEventListener("submit",()=>{const data=new FormData(search);setQuery(data.get("q"),data.get("scope"))});
  const placeLink=document.querySelector(".gf-place");
  const paint=()=>{
    const p=state.place;
    if(placeLink){placeLink.textContent=p.name||(p.type==="nation"?"United States":p.geoid||"Choose a place");placeLink.setAttribute("aria-label","Current place scope: "+placeLink.textContent+". Open dashboard place selector.");placeLink.href="./index.html#state";}
    const crumb=document.querySelector(".gf-place-crumb ol");
    if(crumb){const label=p.name||(p.type==="nation"?"United States":p.geoid||"Unresolved place");if(p.type==="nation"){crumb.innerHTML='<li><a href="./index.html">United States</a></li>';}else{crumb.innerHTML='<li><a href="./index.html">United States</a></li><li><span aria-current="location"></span></li>';crumb.querySelector("[aria-current=location]").textContent=label;}}
  };
  subscribe((next,source)=>{paint();if(source==="history"){const selector=document.getElementById("statesel");if(selector&&next.place.type==="state"&&selector.value!==next.place.geoid){selector.value=next.place.geoid;if(typeof window.selectState==="function")window.selectState(next.place.geoid,false);}else if(selector&&next.place.type==="nation"&&selector.value){selector.value="";if(typeof window.selectState==="function")window.selectState("",false);}}});
  const initialSelector=document.getElementById("statesel");
  if(initialSelector&&initialSelector.value&&!state.place.geoid){const code=initialSelector.value;const option=initialSelector.selectedOptions?.[0];setPlace({geoid:({AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",DC:"11",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56"}[code]||code),type:"state",name:option?.textContent?.replace(/\\s*\\([A-Z]{2}\\)\\s*$/,"").trim()||code,parentGeoids:[]});}else paint();
})();
