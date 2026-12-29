/* GODFirst Lighthouse Experience: one search, one query state.
   Integrates with GODFirstPlaceState (place-state.js) when present;
   never creates a second contradictory search logic. */
(function(){
"use strict";
var KEY="icare-lighthouse-journey-v1";
var ROUTES=[
 {re:/food|hungry|meal|grocer/i,target:"#beacons",label:"food and essentials near you"},
 {re:/hous|rent|shelter|homeless/i,target:"#beacons",label:"housing and shelter help"},
 {re:/veteran/i,target:"#beacons",label:"organizations helping veterans"},
 {re:/volunteer|help others|become a (beacon|lighthouse)/i,target:"./community.html",label:"ways to offer a helping hand"},
 {re:/wastewater|water|sewer|township|infrastructure/i,target:"#opportunities",label:"funding for community infrastructure"},
 {re:/grant|funding|nonprofit|apply/i,target:"#opportunities",label:"funding and opportunities"},
 {re:/agency|partner|coordinate|referral/i,target:"./agency.html",label:"the agency workspace"},
 {re:/crisis|hurt|unsafe|violence|suicid/i,target:"#crisis",label:"crisis support — you are not alone"}
];
var STATUS={human_verified:"Official source — checked by a person",connected:"Official source — reachable",listed:"Information needs confirmation",unavailable:"Information needs confirmation",pending:"Awaiting independent review",approved:"Approved after independent review"};
function routeFor(q){for(var i=0;i<ROUTES.length;i++)if(ROUTES[i].re.test(q||""))return ROUTES[i];return{target:"#mapsec",label:"help near you"}}
function save(q){try{localStorage.setItem(KEY,JSON.stringify({q:q,at:new Date().toISOString()}))}catch(e){}}
function restore(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return{}}}
function applyQuery(q,announce){
 q=String(q||"").trim();save(q);
 if(window.GODFirstPlaceState&&window.GODFirstPlaceState.setQuery)window.GODFirstPlaceState.setQuery(q,"all");
 var url=new URL(location.href);if(q)url.searchParams.set("q",q);else url.searchParams.delete("q");
 history.replaceState(null,"",url);
 var needle=q.toLowerCase();
 ["#beaconlist","#opplist","#statetable tbody"].forEach(function(sel){
  var host=document.querySelector(sel);if(!host)return;
  host.querySelectorAll("p,tr").forEach(function(row){
   if(!needle){row.style.display="";return}
   var words=needle.split(/\s+/).filter(function(x){return x.length>2});
   row.style.display=words.some(function(x){return row.textContent.toLowerCase().includes(x)})?"":"none";
  });
 });
 var empty=document.getElementById("lh-empty");
 if(empty){var anyVisible=[].some.call(document.querySelectorAll("#beaconlist p,#opplist tr"),function(r){return r.style.display!=="none"});
  empty.hidden=!(q&&!anyVisible);}
 var status=document.getElementById("lh-search-status");
 if(status&&announce){var r=routeFor(q);status.textContent=q?("Showing "+r.label+". Contact the organization directly to confirm availability, eligibility, and hours."):"";}
 document.dispatchEvent(new CustomEvent("icare:lighthouse-query",{detail:{q:q}}));
 return routeFor(q);
}
function init(){
 var form=document.getElementById("lh-search-form");if(!form)return;
 var input=document.getElementById("lh-q");
 var params=new URLSearchParams(location.search);
 var initial=params.get("q")||restore().q||"";
 if(initial){input.value=initial;setTimeout(function(){applyQuery(initial,false)},600)}
 form.addEventListener("submit",function(e){e.preventDefault();var r=applyQuery(input.value,true);
  var t=document.querySelector(r.target);if(t)t.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});});
 document.querySelectorAll("[data-lh-example]").forEach(function(b){b.addEventListener("click",function(){input.value=b.dataset.lhExample;form.requestSubmit()})});
 var clear=document.getElementById("lh-clear");
 if(clear)clear.addEventListener("click",function(){input.value="";applyQuery("",true);input.focus()});
}
window.ICARELighthouse={applyQuery:applyQuery,routeFor:routeFor,statusLabel:function(s){return STATUS[s]||"Information needs confirmation"}};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
