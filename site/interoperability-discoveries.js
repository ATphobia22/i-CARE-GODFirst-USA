(() => {
 "use strict";
 const button=document.getElementById("load-discoveries"),status=document.getElementById("discovery-status"),list=document.getElementById("discovery-list");
 if(!button||!status||!list)return;
 const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=String(text||"");return node};
 button.addEventListener("click",async()=>{
  if(!window.GODFirstApi){status.textContent="Source registry is unavailable.";return}
  button.disabled=true;status.textContent="Loading discovered datasets…";list.replaceChildren();
  try{
   const data=await window.GODFirstApi.discoveries();
   for(const item of data.items||[]){
    const card=add("article","");card.className="context-item";
    card.append(add("strong",item.title||"Untitled dataset"));
    card.append(add("p",(item.publisher||"Publisher not stated")+" · "+(item.organization_type||"Publisher type not stated")));
    card.append(add("p","DISCOVERED — NOT VERIFIED — NOT OPERATIONALLY ACCEPTED"));
    if(item.last_harvested_at)card.append(add("p","Catalog last harvested: "+item.last_harvested_at));
    if(item.landing_page){try{const u=new URL(item.landing_page);if(u.protocol==="https:"){const a=add("a","Open publisher dataset");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";card.append(a)}}catch{}}
    list.append(card);
   }
   if(!(data.items||[]).length)list.append(add("p","No catalog candidates have been ingested yet. This does not mean no local, tribal, nonprofit or community datasets exist."));
   status.textContent="Catalog candidates are ready for source-authority review. Do not promote a listing without independent verification.";
  }catch{status.textContent="The source registry could not be reached. Existing Beacon and provider-review workflows remain available."}
  finally{button.disabled=false}
 });
})();
