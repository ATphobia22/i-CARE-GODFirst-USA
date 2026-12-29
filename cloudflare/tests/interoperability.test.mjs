import test from "node:test";
import assert from "node:assert/strict";
import {EVIDENCE_CLASSES,SOURCE_CATALOG,validateRegistration,validateFloodModel,evaluateOperationalAcceptance,validateFloodHindcast,persistDataGovDiscoveries} from "../src/interoperability.mjs";
test("catalog separates connector-ready sources from discovery-only sources",()=>{assert.ok(SOURCE_CATALOG.some(s=>s.id==="openfema"&&s.connector));assert.ok(SOURCE_CATALOG.some(s=>s.id==="noaa_climate"&&s.connector));assert.ok(EVIDENCE_CLASSES.includes("FLOOD_FORECAST"));assert.ok(EVIDENCE_CLASSES.includes("HYDROLOGIC_OBSERVATION"));assert.ok(EVIDENCE_CLASSES.includes("COMMUNITY_REPORT"));assert.ok(EVIDENCE_CLASSES.includes("AGENCY_VERIFIED_PROVIDER"))});
test("registration rejects non-HTTPS and authority-domain mismatch",()=>{assert.throws(()=>validateRegistration({id:"town_feed",name:"Town",authority:"Town",domain:"town.gov",level:"municipal",endpoint:"http://town.gov/api"}),/HTTPS/);assert.throws(()=>validateRegistration({id:"town_feed",name:"Town",authority:"Town",domain:"town.gov",level:"municipal",endpoint:"https://evil.example/api"}),/authority domain/)});
test("discovery never implies verification or acceptance",()=>{const s=validateRegistration({id:"town_feed",name:"Town Open Data",authority:"Town",domain:"town.gov",level:"municipal",endpoint:"https://data.town.gov/api"});assert.equal(s.discovery_state,"DISCOVERED");assert.equal(s.verification_state,"NOT_VERIFIED");assert.equal(s.operational_state,"NOT_ACCEPTED")});
test("flood validation requires independent events and threshold compliance",()=>{const observed=Array.from({length:40},(_,i)=>10+i);const pass=validateFloodModel({model_id:"river-v1",observed,predicted:observed,false_alarm_rate:.1,median_lead_time_hours:6,independent_validation:true,hydrology_reviewed:true,hydrology_reviewer:"Hydrology reviewer",validation_dataset:"https://waterdata.usgs.gov/nwis/uv",independent_event_references:["https://www.usgs.gov/monitoring-location/1","https://www.usgs.gov/monitoring-location/2","https://www.weather.gov/safety/flood","https://www.fema.gov/disaster/1","https://www.noaa.gov/data"]});assert.equal(pass.accepted,true);assert.equal(pass.nse,1);const fail=validateFloodModel({model_id:"river-v2",observed,predicted:observed.map(x=>x*3),false_alarm_rate:.8,median_lead_time_hours:0,independent_validation:false,hydrology_reviewed:false,validation_dataset:"",independent_event_references:[]});assert.equal(fail.accepted,false)});
test("flood validation rejects insufficient, non-finite and constant samples",()=>{assert.throws(()=>validateFloodModel({observed:[1,2],predicted:[1,2]}),/30 paired/);assert.throws(()=>validateFloodModel({observed:Array(30).fill(1),predicted:Array(30).fill(1)}),/no variance/);assert.throws(()=>validateFloodModel({observed:Array.from({length:30},(_,i)=>i),predicted:Array(30).fill(NaN)}),/finite/)});

test("operational acceptance cannot treat a weather observation or FEMA declaration as a flood forecast",()=>{
 const checks={schema_tests_passed:true,geography_tests_passed:true,freshness_tests_passed:true,provenance_tests_passed:true,failure_recovery_tests_passed:true};
 const result=evaluateOperationalAcceptance({source:{evidence_class:"WEATHER_OBSERVATION"},verified:true,checks,purpose:"flood_forecasting",modelValidation:{accepted:true,independent_validation:true}});
 assert.equal(result.accepted,false);assert.match(result.reason,/FLOOD_FORECAST source/);
});
test("flood forecast acceptance requires independent model validation",()=>{
 const checks={schema_tests_passed:true,geography_tests_passed:true,freshness_tests_passed:true,provenance_tests_passed:true,failure_recovery_tests_passed:true};
 const result=evaluateOperationalAcceptance({source:{evidence_class:"FLOOD_FORECAST"},verified:true,checks,purpose:"flood_forecasting",modelValidation:{accepted:false,independent_validation:false}});
 assert.equal(result.accepted,false);assert.match(result.reason,/independent historical-event/);
});
test("flood forecast acceptance requires verification and every operational test",()=>{
 const source={evidence_class:"FLOOD_FORECAST"},modelValidation={accepted:true,independent_validation:true};
 const checks={schema_tests_passed:true,geography_tests_passed:true,freshness_tests_passed:true,provenance_tests_passed:true,failure_recovery_tests_passed:true};
 assert.equal(evaluateOperationalAcceptance({source,verified:false,checks,purpose:"flood_forecasting",modelValidation}).accepted,false);
 assert.equal(evaluateOperationalAcceptance({source,verified:true,checks,purpose:"flood_forecasting",modelValidation}).accepted,true);
});

test("registration rejects malformed authority domains",()=>{
 assert.throws(()=>validateRegistration({id:"town_feed",name:"Town",authority:"Town",domain:"com",level:"municipal",endpoint:"https://data.com/api"}),/domain is invalid/);
});

test("flood validation requires official historical-event references and hydrology review",()=>{
 const observed=Array.from({length:40},(_,i)=>10+i);
 const invalid=validateFloodModel({model_id:"river-v3",observed,predicted:observed,false_alarm_rate:.1,median_lead_time_hours:3,independent_validation:true,hydrology_reviewed:true,hydrology_reviewer:"Reviewer",validation_dataset:"https://example.com/data",independent_event_references:[]});
 assert.equal(invalid.accepted,false);assert.equal(invalid.independent_validation,false);
 const valid=validateFloodModel({model_id:"river-v4",observed,predicted:observed,false_alarm_rate:.1,median_lead_time_hours:3,independent_validation:true,hydrology_reviewed:true,hydrology_reviewer:"Reviewer",validation_dataset:"https://waterdata.usgs.gov/nwis/uv",independent_event_references:["https://www.usgs.gov/monitoring-location/1","https://www.usgs.gov/monitoring-location/2","https://www.weather.gov/safety/flood","https://www.fema.gov/disaster/1","https://www.noaa.gov/data"]});
 assert.equal(valid.independent_validation,true);assert.equal(valid.independent_event_count,5);
});
test("flood validation bounds input size",()=>{
 const observed=Array.from({length:10001},(_,i)=>i+1);
 assert.throws(()=>validateFloodModel({observed,predicted:observed}),/10000 paired/);
});

import {fetchCensusACS,fetchEPAFacilities,fetchSAMOpportunities,fetchDataGovCatalog,fetchNOAAClimate,fetchUSGSWaterData,fetchUSGSHistoricalContinuous} from "../src/federal-connectors.mjs";
function providerResponse(data){return new Response(JSON.stringify(data),{status:200,headers:{"content-type":"application/json"}})}
test("Census ACS adapter normalizes county estimates and margins of error",async()=>{
 const data=[["NAME","B01003_001E","B01003_001M","B17001_002E","B17001_002M","state","county"],["Posey County, Indiana","25300","120","3000","210","18","129"]];
 const rows=await fetchCensusACS(async(url)=>{assert.match(String(url),/key=census-key/);return providerResponse(data)},{state:"IN"},{CENSUS_API_KEY:"census-key"});
 assert.equal(rows[0].geoid,"18129");assert.equal(rows[0].population_estimate,25300);assert.equal(rows[0].population_moe,120);assert.equal(rows[0].eligibility_verified,false);assert.doesNotMatch(rows[0].source_url,/census-key/);
});
test("Census ACS rejects malformed state and unsupported vintages",async()=>{
 await assert.rejects(fetchCensusACS(async()=>providerResponse([]),{state:"XX"},{CENSUS_API_KEY:"census-key"}),/supported state/);
 await assert.rejects(fetchCensusACS(async()=>providerResponse([]),{state:"IN",year:2030},{CENSUS_API_KEY:"census-key"}),/vintage/);
 await assert.rejects(fetchCensusACS(async()=>providerResponse([]),{state:"IN"},{}),/CENSUS_API_KEY/);
});
test("EPA FRS adapter normalizes only records with registry identifiers",async()=>{
 const rows=await fetchEPAFacilities(async()=>providerResponse({Results:[{RegistryId:"110000000001",FacilityName:"Water Utility",CityName:"Mount Vernon",CountyName:"Posey",Latitude83:"37.9",Longitude83:"-87.9"},{FacilityName:"unidentified"}]}),{state:"IN"});
 assert.equal(rows.length,1);assert.equal(rows[0].registry_id,"110000000001");assert.equal(rows[0].state,"IN");
});
test("SAM.gov requires configured key and normalizes contract opportunities",async()=>{
 await assert.rejects(fetchSAMOpportunities(async()=>providerResponse({}),{state:"IN"},{}),/SAM_API_KEY/);
 const rows=await fetchSAMOpportunities(async(url)=>{assert.match(String(url),/api_key=secret/);return providerResponse({opportunitiesData:[{noticeId:"abc-123",title:"Flood response procurement",solicitationNumber:"SOL-1",postedDate:"2026-12-01",placeOfPerformance:{state:{code:"IN"}}}]})},{state:"IN"},{SAM_API_KEY:"secret"});
 assert.equal(rows[0].notice_id,"abc-123");assert.equal(rows[0].evidence_class,"PROCUREMENT_OPPORTUNITY");
});
test("Data.gov Catalog connector keeps discovery separate from verification",async()=>{
 await assert.rejects(fetchDataGovCatalog(async()=>providerResponse({}),{},{}),/DATA_GOV_API_KEY/);
 const rows=await fetchDataGovCatalog(async(_url,init)=>{assert.equal(init.headers["X-Api-Key"],"secret");return providerResponse({results:[{id:"dataset-1",title:"County flood resilience resources",publisher:"County",landingPage:"https://county.gov/dataset"}]})},{query:"flood",limit:10},{DATA_GOV_API_KEY:"secret"});
 assert.equal(rows[0].discovery_state,"DISCOVERED");assert.equal(rows[0].verification_state,"NOT_VERIFIED");assert.equal(rows[0].operational_state,"NOT_ACCEPTED");
});
test("NOAA CDO requires token and classifies values as observations",async()=>{
 await assert.rejects(fetchNOAAClimate(async()=>providerResponse({}),{state:"IN"},{}),/NOAA_CDO_TOKEN/);
 const rows=await fetchNOAAClimate(async(_url,init)=>{assert.equal(init.headers.token,"secret");return providerResponse({results:[{id:"GHCND:IN001",station:"GHCND:IN001",datatype:"PRCP",date:"2026-12-28",value:4,unit:"mm"}]})},{state:"IN"},{NOAA_CDO_TOKEN:"secret"});
 assert.equal(rows[0].evidence_class,"WEATHER_OBSERVATION");assert.equal(rows[0].value,4);
});
test("USGS modern Water Data adapter consumes GeoJSON and preserves provisional status",async()=>{
 const rows=await fetchUSGSWaterData(async(url)=>{assert.match(String(url),/api.waterdata.usgs.gov/);assert.match(String(url),/state_code=18/);return providerResponse({features:[{id:"ts-1",properties:{monitoring_location_id:"USGS-03378500",state_code:"18",parameter_code:"00060",value:120,unit_of_measure:"ft3/s",time:"2026-12-28T12:00:00Z",approval_status:"Provisional"}}]})},{state:"IN"});
 assert.equal(rows[0].monitoring_location_id,"USGS-03378500");assert.equal(rows[0].approval_status,"Provisional");assert.equal(rows[0].evidence_class,"HYDROLOGIC_OBSERVATION");
});

test("flood benchmark ingestion requires immutable approved USGS observations and independent event sources",async()=>{
 const observations=Array.from({length:40},(_,i)=>({observed_at:new Date(Date.UTC(2022,0,1,0,i*60)).toISOString(),value:100+i,unit:"ft3/s",approval_status:"Approved"}));
 const manifest={id:"posey-flood-2022",event_name:"Documented Posey County flood event",state:"IN",gauge_id:"USGS-03378500",event_start:"2022-01-01T00:00:00Z",event_end:"2022-01-03T00:00:00Z",unit:"ft3/s",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observation_source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",event_source_urls:["https://www.fema.gov/disaster/1","https://www.weather.gov/safety/flood"],observations};
 const benchmark=await (await import("../src/interoperability.mjs")).validateFloodBenchmark(manifest);
 assert.equal(benchmark.benchmark_state,"CANDIDATE");assert.equal(benchmark.independent_validation,false);assert.equal(benchmark.observation_count,40);assert.match(benchmark.dataset_sha256,/^[a-f0-9]{64}$/);
});
test("flood benchmark rejects provisional values, non-USGS observations and single-source event evidence",async()=>{
 const observations=Array.from({length:30},(_,i)=>({observed_at:new Date(Date.UTC(2022,0,1,0,i*60)).toISOString(),value:i+1,unit:"ft3/s",approval_status:"Approved"}));
 const base={id:"posey-flood-2023",event_name:"Flood",state:"IN",gauge_id:"USGS-03378500",event_start:"2022-01-01T00:00:00Z",event_end:"2022-01-03T00:00:00Z",unit:"ft3/s",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observation_source_url:"https://api.waterdata.usgs.gov/data",event_source_urls:["https://www.fema.gov/disaster/1","https://www.weather.gov/safety/flood"],observations};
 await assert.rejects((await import("../src/interoperability.mjs")).validateFloodBenchmark({...base,observations:observations.map((x,i)=>i===0?{...x,approval_status:"Provisional"}:x)}),/Approved quality status/);
 await assert.rejects((await import("../src/interoperability.mjs")).validateFloodBenchmark({...base,observation_source_url:"https://example.com/data"}),/official USGS/);
 await assert.rejects((await import("../src/interoperability.mjs")).validateFloodBenchmark({...base,event_source_urls:["https://www.fema.gov/disaster/1"]}),/two independent official event references/);
});

test("EPA FRS adapter supports nested Results.Facilities response schema",async()=>{
 const rows=await fetchEPAFacilities(async()=>providerResponse({Results:{Message:"Success",Facilities:[{RegistryId:"110000000009",FacilityName:"County Water Plant",CityName:"Mount Vernon"}]}}),{state:"IN"});
 assert.equal(rows.length,1);assert.equal(rows[0].facility_name,"County Water Plant");
});

test("event-held-out flood hindcast computes uncertainty, false alarms, lead time and independent spatial validation",()=>{
 const benchmarks=Array.from({length:5},(_,i)=>({id:"event-"+(i+1),event_name:"Flood event "+(i+1),event_start:new Date(Date.UTC(2020+i,0,1)).toISOString(),gauge_id:"USGS-0"+(1000000+i),unit:"ft3/s",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observation_source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",event_source_urls_json:JSON.stringify(["https://www.fema.gov/disaster/"+(100+i),"https://www.weather.gov/safety/flood/"+(100+i)]),observations_json:JSON.stringify(Array.from({length:40},(_,j)=>({value:100+j,approval_status:"Approved"})))}));
 const held=["event-4","event-5"],predictions={},lower={},upper={},lead={};
 for(const id of held){const obs=Array.from({length:40},(_,j)=>100+j);predictions[id]=obs;lower[id]=obs.map((v,i)=>i<36?v-1:v+2);upper[id]=obs.map((v,i)=>i<36?v+1:v+3);lead[id]=obs.map(()=>6)}
 const spatial=Array.from({length:3},(_,i)=>({gauge_id:"USGS-0"+(2000000+i),source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",approval_status:"Approved",unit:"ft3/s",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observed:Array.from({length:40},(_,j)=>100+j),predicted:Array.from({length:40},(_,j)=>100+j),lower:Array.from({length:40},(_,j)=>j<36?99+j:102+j),upper:Array.from({length:40},(_,j)=>j<36?101+j:103+j)}));
 const result=validateFloodHindcast({model_id:"basin-model-1",benchmarks,held_out_benchmark_ids:held,predictions_by_benchmark:predictions,lower_by_benchmark:lower,upper_by_benchmark:upper,lead_hours_by_benchmark:lead,spatial_validation:spatial});
 assert.equal(result.accepted,true);assert.equal(result.training_event_ids.length,3);assert.equal(result.held_out_event_ids.length,2);assert.equal(result.false_alarm_rate,0);assert.equal(result.uncertainty_coverage,0.9);assert.equal(result.spatial_validation.length,3);
});
test("event-held-out flood hindcast refuses a single held-out event",()=>{
 const benchmarks=Array.from({length:5},(_,i)=>({id:"ev-"+i,event_name:"Event "+i,event_start:new Date(Date.UTC(2020+i,0,1)).toISOString(),gauge_id:"USGS-0"+(3000000+i),unit:"ft3/s",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observation_source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",event_source_urls_json:JSON.stringify(["https://www.fema.gov/disaster/"+i,"https://www.weather.gov/safety/flood/"+i]),observations_json:JSON.stringify(Array.from({length:30},(_,j)=>({value:j+1})))}));
 assert.throws(()=>validateFloodHindcast({benchmarks,held_out_benchmark_ids:["ev-4"],predictions_by_benchmark:{},lower_by_benchmark:{},upper_by_benchmark:{},lead_hours_by_benchmark:{},flood_threshold:10,spatial_validation:[]}),/two distinct held-out/);
});

test("event-held-out flood hindcast computes uncertainty, false alarms, lead time and independent spatial validation",()=>{
 const benchmarks=Array.from({length:5},(_,i)=>({id:"event-"+(i+1),event_name:"Flood event "+(i+1),event_start:new Date(Date.UTC(2020+i,0,1)).toISOString(),gauge_id:"USGS-0"+(1000000+i),observation_source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",event_source_urls:["https://www.fema.gov/disaster/"+(100+i),"https://www.weather.gov/safety/flood/"+(100+i)],observations_json:JSON.stringify(Array.from({length:40},(_,j)=>({value:100+j,approval_status:"Approved"})))}));
 const held=["event-4","event-5"],predictions={},lower={},upper={},lead={};
 for(const id of held){const obs=Array.from({length:40},(_,j)=>100+j);predictions[id]=obs;lower[id]=obs.map((v,i)=>i<36?v-1:v+2);upper[id]=obs.map((v,i)=>i<36?v+1:v+3);lead[id]=obs.map(()=>6)}
 const spatial=Array.from({length:3},(_,i)=>({gauge_id:"USGS-0"+(2000000+i),source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",approval_status:"Approved",flood_threshold:120,threshold_source_url:"https://www.weather.gov/safety/flood",observed:Array.from({length:40},(_,j)=>100+j),predicted:Array.from({length:40},(_,j)=>100+j),lower:Array.from({length:40},(_,j)=>j<36?99+j:102+j),upper:Array.from({length:40},(_,j)=>j<36?101+j:103+j)}));
 const result=validateFloodHindcast({model_id:"basin-model-1",benchmarks,held_out_benchmark_ids:held,predictions_by_benchmark:predictions,lower_by_benchmark:lower,upper_by_benchmark:upper,lead_hours_by_benchmark:lead,spatial_validation:spatial});
 assert.equal(result.accepted,true);assert.equal(result.training_event_ids.length,3);assert.equal(result.held_out_event_ids.length,2);assert.equal(result.false_alarm_rate,0);assert.equal(result.uncertainty_coverage,0.9);assert.equal(result.spatial_validation.length,3);
});
test("event-held-out flood hindcast refuses a single held-out event",()=>{
 const benchmarks=Array.from({length:5},(_,i)=>({id:"ev-"+i,event_name:"Event "+i,event_start:new Date(Date.UTC(2020+i,0,1)).toISOString(),gauge_id:"USGS-0"+(3000000+i),observation_source_url:"https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items",event_source_urls:["https://www.fema.gov/disaster/"+i,"https://www.weather.gov/safety/flood/"+i],observations_json:JSON.stringify(Array.from({length:30},(_,j)=>({value:j+1})))}));
 assert.throws(()=>validateFloodHindcast({benchmarks,held_out_benchmark_ids:["ev-4"],predictions_by_benchmark:{},lower_by_benchmark:{},upper_by_benchmark:{},lead_hours_by_benchmark:{},flood_threshold:10,spatial_validation:[]}),/two distinct held-out/);
});

test("Data.gov discovery persistence upserts candidates without promoting review state",async()=>{
 const statements=[];
 const db={prepare(sql){return{bind(...args){const item={sql,args};statements.push(item);return item}}},async batch(items){return items}};
 const result=await persistDataGovDiscoveries(db,[{id:"datagov:uuid-1",dataset_identifier:"uuid-1",title:"County flood planning",publisher:"County Government",organization_type:"County Government",landing_page:"https://county.gov/data",access_level:"public",last_harvested_at:"2026-12-28T00:00:00Z"}],"2026-12-29T00:00:00Z");
 assert.equal(result.written,1);assert.match(statements[0].sql,/ON CONFLICT/);assert.equal(statements[0].args[2],"uuid-1");assert.doesNotMatch(statements[0].sql,/review_state=excluded/);
});

test("USGS historical continuous adapter requests an approved gauge within the three-year query limit",async()=>{
 const rows=await fetchUSGSHistoricalContinuous(async(url)=>{const u=new URL(url);assert.equal(u.searchParams.get("state_code"),"18");assert.equal(u.searchParams.get("monitoring_location_id"),"USGS-03378500");return providerResponse({features:[{id:"sample-1",properties:{time_series_id:"ts-1",monitoring_location_id:"USGS-03378500",state_code:"18",parameter_code:"00060",value:"240",unit_of_measure:"ft3/s",time:"2022-01-01T00:00:00Z",approval_status:"Approved"}}]})},{state:"IN",gauge_id:"USGS-03378500",start:"2022-01-01T00:00:00Z",end:"2022-01-03T00:00:00Z"});
 assert.equal(rows[0].value,240);assert.equal(rows[0].evidence_class,"HYDROLOGIC_OBSERVATION");
 await assert.rejects(fetchUSGSHistoricalContinuous(async()=>providerResponse({features:[]}),{state:"IN",gauge_id:"USGS-03378500",start:"2020-01-01T00:00:00Z",end:"2025-01-01T00:00:00Z"}),/three years/);
});
