import test from "node:test";
import assert from "node:assert/strict";
import {EVIDENCE_CLASSES,SOURCE_CATALOG,validateRegistration,validateFloodModel,evaluateOperationalAcceptance} from "../src/interoperability.mjs";
test("catalog separates connector-ready sources from discovery-only sources",()=>{assert.ok(SOURCE_CATALOG.some(s=>s.id==="openfema"&&s.connector));assert.ok(SOURCE_CATALOG.some(s=>s.id==="noaa_climate"&&!s.connector));assert.ok(EVIDENCE_CLASSES.includes("FLOOD_FORECAST"));assert.ok(EVIDENCE_CLASSES.includes("COMMUNITY_REPORT"));assert.ok(EVIDENCE_CLASSES.includes("AGENCY_VERIFIED_PROVIDER"))});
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
