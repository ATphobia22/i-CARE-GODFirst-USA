const MAX_BYTES=1_000_000;
const MAX_ROWS=100;
const timeout=()=>AbortSignal.timeout(12_000);
const text=(v,n=300)=>typeof v==="string"&&v.trim()?v.trim().slice(0,n):null;
const stateCode=v=>typeof v==="string"&&/^[A-Z]{2}$/.test(v.toUpperCase())?v.toUpperCase():null;
async function json(fetcher,url,headers={}){
 const response=await fetcher(url,{headers:{Accept:"application/json",...headers},signal:timeout(),redirect:"error"});
 if(!response.ok)throw Error("upstream HTTP "+response.status);
 const type=response.headers.get("content-type")||"";
 if(!/json/i.test(type))throw Error("upstream response is not JSON");
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength>MAX_BYTES)throw Error("upstream response exceeds 1 MB");
 return JSON.parse(new TextDecoder().decode(bytes));
}
function isoDate(d){return d.toISOString().slice(0,10)}
function stateFromFips(value){const map={"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","72":"PR"};return map[String(value||"").padStart(2,"0")]||null}
function fipsState(state){const map={AL:"01",AK:"02",AZ:"04",AR:"05",CA:"06",CO:"08",CT:"09",DE:"10",DC:"11",FL:"12",GA:"13",HI:"15",ID:"16",IL:"17",IN:"18",IA:"19",KS:"20",KY:"21",LA:"22",ME:"23",MD:"24",MA:"25",MI:"26",MN:"27",MS:"28",MO:"29",MT:"30",NE:"31",NV:"32",NH:"33",NJ:"34",NM:"35",NY:"36",NC:"37",ND:"38",OH:"39",OK:"40",OR:"41",PA:"42",RI:"44",SC:"45",SD:"46",TN:"47",TX:"48",UT:"49",VT:"50",VA:"51",WA:"53",WV:"54",WI:"55",WY:"56",PR:"72"};return map[state]||null}
function normalizeArrayPayload(data,keys){
 for(const key of keys){if(Array.isArray(data?.[key]))return data[key];if(data?.[key]&&typeof data[key]==="object"){const nested=normalizeArrayPayload(data[key],keys);if(nested.length)return nested}}
 if(Array.isArray(data))return data;
 for(const value of Object.values(data||{})){if(Array.isArray(value))return value;if(value&&typeof value==="object"){const nested=normalizeArrayPayload(value,keys);if(nested.length)return nested}}
 return [];
}
export async function fetchCensusACS(fetcher,params={},env={}){
 const apiKey=text(env.CENSUS_API_KEY,500);if(!apiKey)throw Error("CENSUS_API_KEY secret is required; ACS API data queries are key-protected");
 const state=stateCode(params.state);if(!state||!fipsState(state))throw Error("Census ACS sync requires a supported state or territory code");
 const year=Number(params.year||2024);if(!Number.isInteger(year)||year<2018||year>2024)throw Error("Census ACS vintage must be between 2018 and 2024");
 const variables=["NAME","B01003_001E","B01003_001M","B17001_002E","B17001_002M"];
 const url=new URL(`https://api.census.gov/data/${year}/acs/acs5`);
 url.searchParams.set("get",variables.join(","));url.searchParams.set("key",apiKey);url.searchParams.set("for","county:*");url.searchParams.set("in","state:"+fipsState(state));
 const data=await json(fetcher,url.toString());
 const publicSourceUrl=new URL(url);publicSourceUrl.searchParams.delete("key");
 if(!Array.isArray(data)||data.length<2||!Array.isArray(data[0]))throw Error("Census ACS response has an invalid tabular schema");
 const header=data[0],rows=data.slice(1,MAX_ROWS+1);
 return rows.map(row=>{const value=Object.fromEntries(header.map((key,i)=>[key,row[i]]));const county=String(value.county||"");return {id:"census-acs5:"+state+county,source_id:"census_acs5",state,geoid:fipsState(state)+county,geography:text(value.NAME,240),vintage:year,population_estimate:Number(value.B01003_001E),population_moe:Number(value.B01003_001M),poverty_population_estimate:Number(value.B17001_002E),poverty_population_moe:Number(value.B17001_002M),source_url:publicSourceUrl.toString(),evidence_class:"REFERENCE_DATA",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false}}).filter(x=>/^\d{5}$/.test(x.geoid)&&Number.isFinite(x.population_estimate));
}
export async function fetchEPAFacilities(fetcher,params={}){
 const state=stateCode(params.state);if(!state)throw Error("EPA FRS sync requires a valid two-letter state");
 const url=new URL("https://ofmpub.epa.gov/frs_public2/frs_rest_services.get_facilities");
 url.searchParams.set("state_abbr",state);url.searchParams.set("output","JSON");url.searchParams.set("program_output","yes");url.searchParams.set("pageno","1");url.searchParams.set("responseset",String(Math.min(MAX_ROWS,Math.max(1,Number(params.limit)||50))));
 const data=await json(fetcher,url.toString());
 const rows=normalizeArrayPayload(data,["Results","results","Facilities","facilities"]);
 if(!rows.length&&data?.Results?.Message&&data.Results.Message!=="Success")throw Error("EPA FRS reported an unsuccessful query");
 return rows.slice(0,MAX_ROWS).map((r)=>({id:"epa-frs:"+String(r.RegistryId||r.registry_id||r.REGISTRY_ID||r.FRS_ID||""),source_id:"epa_frs",state,registry_id:text(String(r.RegistryId||r.registry_id||r.REGISTRY_ID||r.FRS_ID||""),40),facility_name:text(r.FacilityName||r.facility_name||r.FACILITY_NAME,300),city:text(r.CityName||r.city_name||r.CITY_NAME,120),county:text(r.CountyName||r.county_name||r.COUNTY_NAME,120),latitude:Number(r.Latitude83||r.latitude83)||null,longitude:Number(r.Longitude83||r.longitude83)||null,source_url:"https://www.epa.gov/frs/frs-api",evidence_class:"REFERENCE_DATA",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false})).filter(x=>x.registry_id&&x.facility_name);
}
export async function fetchSAMOpportunities(fetcher,params={},env={}){
 const key=text(env.SAM_API_KEY,500);if(!key)throw Error("SAM_API_KEY secret is required; source remains discovery-only until configured");
 const state=stateCode(params.state);if(!state)throw Error("SAM.gov sync requires a valid two-letter place-of-performance state");
 const now=new Date(),from=new Date(now.getTime()-30*86400000),fmt=d=>{const m=String(d.getUTCMonth()+1).padStart(2,"0"),day=String(d.getUTCDate()).padStart(2,"0");return m+"/"+day+"/"+d.getUTCFullYear()};
 const url=new URL("https://api.sam.gov/opportunities/v2/search");
 for(const [k,v] of Object.entries({api_key:key,postedFrom:fmt(from),postedTo:fmt(now),state,limit:String(Math.min(100,Math.max(1,Number(params.limit)||50))),offset:String(Math.max(0,Number(params.offset)||0))}))url.searchParams.set(k,v);
 const data=await json(fetcher,url.toString());
 const rows=normalizeArrayPayload(data,["opportunitiesData","opportunities","results"]);
 return rows.slice(0,MAX_ROWS).map(r=>{const id=text(r.noticeId||r.notice_id||r.id,100),p=r.placeOfPerformance||{},st=p.state||{};return {id:"sam-opportunity:"+id,source_id:"sam_opportunities",notice_id:id,title:text(r.title,500),solicitation_number:text(r.solicitationNumber,120),agency:text(r.fullParentPathName||r.department,240),posted_at:text(r.postedDate,60),response_deadline:text(r.reponseDeadLine||r.responseDeadLine,60),place_of_performance_state:text(st.code||st,2),state,notice_type:text(r.type,80),source_url:id?"https://sam.gov/opp/"+encodeURIComponent(id)+"/view":null,evidence_class:"PROCUREMENT_OPPORTUNITY",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false}}).filter(x=>x.notice_id&&x.title);
}
export async function fetchDataGovCatalog(fetcher,params={},env={}){
 const key=text(env.DATA_GOV_API_KEY,500);if(!key)throw Error("DATA_GOV_API_KEY secret is required; source remains discovery-only until configured");
 const query=text(params.query,160)||"emergency assistance flood resilience";
 const url=new URL("https://api.gsa.gov/technology/datagov/v4/search");url.searchParams.set("q",query);url.searchParams.set("per_page",String(Math.min(100,Math.max(1,Number(params.limit)||50))));
 if(text(params.org_slug,100))url.searchParams.set("org_slug",text(params.org_slug,100));
 const orgType=text(params.org_type,80);if(orgType&&["Federal Government","State Government","County Government","City Government","Tribal","Non-Profit"].includes(orgType))url.searchParams.set("org_type",orgType);
 const data=await json(fetcher,url.toString(),{"X-Api-Key":key});
 const rows=normalizeArrayPayload(data,["results","datasets"]);
 return rows.slice(0,MAX_ROWS).map(r=>({id:"datagov:"+String(r.identifier||r.slug||r.id||r.name||"").slice(0,120),source_id:"data_gov_catalog",title:text(r.title,500),publisher:text(r.publisher||r.organization?.name,240),organization_type:text(r.organization_type||r.organization?.type,100),access_level:text(r.accessLevel,80),last_harvested_at:text(r.last_harvested_date,60),landing_page:text(r.landingPage||r.url,1000),dataset_identifier:text(r.identifier,240),source_url:text(r.landingPage||r.url,1000),evidence_class:"REFERENCE_DATA",discovery_state:"DISCOVERED",verification_state:"NOT_VERIFIED",operational_state:"NOT_ACCEPTED",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false})).filter(x=>x.title);
}
export async function fetchNOAAClimate(fetcher,params={},env={}){
 const token=text(env.NOAA_CDO_TOKEN,500);if(!token)throw Error("NOAA_CDO_TOKEN secret is required; NOAA climate connector remains discovery-only until configured");
 const state=stateCode(params.state);if(!state)throw Error("NOAA climate sync requires a valid two-letter state");
 const end=new Date(),start=new Date(end.getTime()-7*86400000),url=new URL("https://www.ncei.noaa.gov/cdo-web/api/v2/data");
 for(const [k,v] of Object.entries({datasetid:"GHCND",locationid:"FIPS:"+fipsState(state),startdate:isoDate(start),enddate:isoDate(end),limit:String(Math.min(100,Math.max(1,Number(params.limit)||50)),),sortfield:"date",sortorder:"desc"}))url.searchParams.set(k,v);
 const data=await json(fetcher,url.toString(),{token});
 if(!Array.isArray(data.results))throw Error("NOAA CDO response missing results");
 return data.results.slice(0,MAX_ROWS).map(r=>({id:"noaa-cdo:"+String(r.id||""),source_id:"noaa_cdo",state,station_id:text(r.station,120),datatype:text(r.datatype,40),date:text(r.date,60),value:Number(r.value),unit:text(r.unit,30),source_url:"https://www.ncei.noaa.gov/cdo-web/api/v2/data",evidence_class:"WEATHER_OBSERVATION",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false})).filter(x=>x.id!=="noaa-cdo:"&&Number.isFinite(x.value));
}
export async function fetchUSGSWaterData(fetcher,params={},env={}){
 const state=stateCode(params.state);if(params.state&&!state)throw Error("USGS Water Data state must be a valid two-letter code");
 const url=new URL("https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items");
 url.searchParams.set("f","json");url.searchParams.set("limit",String(Math.min(100,Math.max(1,Number(params.limit)||100))));if(state)url.searchParams.set("state_code",fipsState(state));
 const data=await json(fetcher,url.toString(),text(env.USGS_API_KEY,500)?{"X-Api-Key":text(env.USGS_API_KEY,500)}:{});
 if(!Array.isArray(data.features))throw Error("USGS Water Data response missing GeoJSON features");
 return data.features.slice(0,MAX_ROWS).map(f=>{const p=f.properties||{};return {id:"usgs-waterdata:"+String(f.id||p.time_series_id||p.monitoring_location_id||""),source_id:"usgs_waterdata",state:state||stateFromFips(p.state_code),state_code:text(p.state_code,2),monitoring_location_id:text(p.monitoring_location_id,100),parameter_code:text(p.parameter_code,30),parameter_name:text(p.parameter_name,240),value:Number(p.value),unit:text(p.unit_of_measure||p.unit,40),observed_at:text(p.time||p.datetime||p.date_time,80),approval_status:text(p.approval_status,40),source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items",evidence_class:"HYDROLOGIC_OBSERVATION",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false}}).filter(x=>x.id!=="usgs-waterdata:"&&Number.isFinite(x.value)&&x.state&&(!state||x.state_code===fipsState(state)));
}
export async function fetchUSGSHistoricalContinuous(fetcher,params={},env={}){
 const state=stateCode(params.state),gauge=text(params.gauge_id,40),start=Date.parse(params.start||""),end=Date.parse(params.end||"");
 if(!state||!fipsState(state)||!gauge||!/^USGS-[A-Z0-9-]{4,30}$/.test(gauge))throw Error("historical USGS query requires a valid state and USGS gauge id");
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start>3*366*86400000)throw Error("USGS continuous queries must have a valid time range no longer than three years");
 const url=new URL("https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items");
 url.searchParams.set("f","json");url.searchParams.set("limit","100");url.searchParams.set("state_code",fipsState(state));url.searchParams.set("monitoring_location_id",gauge);url.searchParams.set("parameter_code",text(params.parameter_code,20)||"00060");url.searchParams.set("datetime",new Date(start).toISOString()+"/"+new Date(end).toISOString());
 const initialUrl=url.toString(),items=[],seen=new Set();let next=initialUrl;
 for(let page=0;page<10&&next;page++){
  const data=await json(fetcher,next,text(env.USGS_API_KEY,500)?{"X-Api-Key":text(env.USGS_API_KEY,500)}:{});
  if(!Array.isArray(data.features))throw Error("USGS continuous response missing GeoJSON features");
  for(const feature of data.features){const p=feature.properties||{},observedAt=text(p.time||p.datetime||p.date_time,80),id=String(feature.id||p.time_series_id+":"+observedAt||"");if(!observedAt||seen.has(id)||text(p.monitoring_location_id,100)!==gauge||(p.state_code&&String(p.state_code)!==fipsState(state)))continue;seen.add(id);items.push({id:"usgs-continuous:"+id,source_id:"usgs_continuous",state,state_code:text(p.state_code,2),gauge_id:gauge,monitoring_location_id:text(p.monitoring_location_id,100),parameter_code:text(p.parameter_code,30),value:Number(p.value),unit:text(p.unit_of_measure||p.unit,40),observed_at:observedAt,approval_status:text(p.approval_status,40),source_url:initialUrl,evidence_class:"HYDROLOGIC_OBSERVATION",provenance:"OBSERVED",eligibility_verified:false,operationally_accepted:false})}
  const link=(data.links||[]).find(x=>x.rel==="next")?.href||null;
  if(link){const nextUrl=new URL(link,initialUrl);if(nextUrl.hostname!=="api.waterdata.usgs.gov"||nextUrl.protocol!=="https:")throw Error("USGS pagination link escaped the official API host");next=nextUrl.toString()}else next=null;
 }
 return items.filter(x=>Number.isFinite(x.value)).slice(0,10000);
}
export async function fetchNWSNationalAlerts(fetcher,params={}){
 const url=new URL("https://api.weather.gov/alerts/active");url.searchParams.set("status","actual");url.searchParams.set("message_type","alert,update");url.searchParams.set("limit","200");
 const seen=new Set(),items=[];let next=url.toString();
 for(let page=0;page<2&&next;page++){
  const data=await json(fetcher,next,{"User-Agent":"i-CARE-GODFirst-USA/1.0"});
  if(!Array.isArray(data.features))throw Error("NWS national alerts response missing GeoJSON features");
  for(const feature of data.features){
   const p=feature.properties||{},alertId=text(feature.id||p.id,500);if(!alertId)continue;
   const ugc=Array.isArray(p.geocode?.UGC)?p.geocode.UGC:[],same=Array.isArray(p.geocode?.SAME)?p.geocode.SAME:[],states=[...new Set([...ugc.map(code=>String(code).slice(0,2).toUpperCase()).filter(code=>/^[A-Z]{2}$/.test(code)),...same.map(code=>{const digits=String(code).replace(/\\D/g,"");return stateFromFips(digits.length===6?digits.slice(1,3):digits.slice(0,2))}).filter(Boolean)])];
   for(const state of states){const id="nws-national:"+alertId+":"+state;if(seen.has(id))continue;seen.add(id);items.push({id,source_id:"nws_active_alerts_national",state,title:text(p.headline||p.event,500),event:text(p.event,160),severity:text(p.severity,40),urgency:text(p.urgency,40),certainty:text(p.certainty,40),sent:p.sent||null,effective:p.effective||null,onset:p.onset||null,expires:p.expires||null,area_description:text(p.areaDesc,1000),description:text(p.description,4000),instruction:text(p.instruction,2000),source_url:alertId,evidence_class:"WEATHER_ALERT",operationally_accepted:false,eligibility_verified:false})}
  }
  const link=(data.links||[]).find(x=>x.rel==="next")?.href||null;
  if(link){const nextUrl=new URL(link,url);if(nextUrl.protocol!=="https:"||nextUrl.hostname!=="api.weather.gov")throw Error("NWS pagination link escaped official API host");next=nextUrl.toString()}else next=null;
 }
 return items.slice(0,400);
}
export const FEDERAL_CONNECTOR_SOURCES=Object.freeze([
 {id:"epa_frs",name:"EPA Facility Registry Service",level:"federal",authority:"U.S. Environmental Protection Agency",domain:"epa.gov",endpoint:"https://ofmpub.epa.gov/frs_public2/frs_rest_services.get_facilities",docs:"https://www.epa.gov/frs/frs-api",auth:"none",connector:true,evidence_class:"REFERENCE_DATA"},
 {id:"census_acs5",name:"Census American Community Survey 5-Year Estimates",level:"federal",authority:"U.S. Census Bureau",domain:"census.gov",endpoint:"https://api.census.gov/data/2024/acs/acs5",docs:"https://www.census.gov/data/developers/guidance/api-user-guide.html",auth:"CENSUS_API_KEY secret",connector:true,evidence_class:"REFERENCE_DATA"},
 {id:"sam_opportunities",name:"SAM.gov Contract Opportunities API v2",level:"federal",authority:"General Services Administration",domain:"sam.gov",endpoint:"https://api.sam.gov/opportunities/v2/search",docs:"https://open.gsa.gov/api/get-opportunities-public-api/",auth:"SAM_API_KEY secret",connector:true,evidence_class:"PROCUREMENT_OPPORTUNITY"},
 {id:"data_gov_catalog_live",name:"Data.gov Catalog API v4",level:"federal",authority:"General Services Administration",domain:"gsa.gov",endpoint:"https://api.gsa.gov/technology/datagov/v4/search",docs:"https://resources.data.gov/catalog-api/",auth:"DATA_GOV_API_KEY secret",connector:true,evidence_class:"REFERENCE_DATA"},
 {id:"noaa_cdo",name:"NOAA Climate Data Online API v2",level:"federal",authority:"National Oceanic and Atmospheric Administration",domain:"noaa.gov",endpoint:"https://www.ncei.noaa.gov/cdo-web/api/v2/data",docs:"https://www.ncei.noaa.gov/cdo-web/webservices/v2",auth:"NOAA_CDO_TOKEN secret",connector:true,evidence_class:"WEATHER_OBSERVATION"},
 {id:"usgs_waterdata",name:"USGS Modern Water Data OGC API",level:"federal",authority:"U.S. Geological Survey",domain:"usgs.gov",endpoint:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items",docs:"https://api.waterdata.usgs.gov/docs/ogcapi",auth:"none",connector:true,evidence_class:"WEATHER_OBSERVATION"}
]);
export const FEDERAL_CONNECTORS=Object.freeze({epa_frs:fetchEPAFacilities,census_acs5:fetchCensusACS,sam_opportunities:fetchSAMOpportunities,data_gov_catalog_live:fetchDataGovCatalog,noaa_cdo:fetchNOAAClimate,usgs_waterdata:fetchUSGSWaterData,usgs_continuous:fetchUSGSHistoricalContinuous,nws_active_alerts_national:fetchNWSNationalAlerts});
