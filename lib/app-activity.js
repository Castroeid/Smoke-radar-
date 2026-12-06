"use strict";
// Public project ingestion key, not the private dashboard read credential.
const projectToken = "phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK";
const featureActions = {
  recipe:["opened","created"], butcher:["opened","searched","maps_opened"],
  butcherGuide:["opened","copied"], expert:["opened","submitted","answered"],
  hot:["opened","topic_opened","video_opened"], saved:["opened","saved","recipe_opened"],
  cutPhoto:["opened","analysis_requested","analyzed","photo_added","photo_removed","result_suggested","result_uncertain","result_not_meat","analysis_failed","confirmed","rejected","corrected","manual_selected","candidate_selected","recipe_opened"], shopping:["opened","checked","copied"],
  account:["login_completed"]
};
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function validate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const {event,device_id,visit_id,event_id,feature,action,admin_test} = body;
  if (![device_id,visit_id,event_id].every(x=>typeof x==="string" && idPattern.test(x))) return null;
  if (!["app_opened","app_feature","app_admin_session"].includes(event)) return null;
  const allowed = new Set(["event","device_id","visit_id","event_id","admin_test"]);
  if (admin_test !== undefined && admin_test !== true) return null;
  if (event==="app_feature") {
    allowed.add("feature");allowed.add("action");
    if (!Object.hasOwn(featureActions,feature) || !featureActions[feature].includes(action)) return null;
  }
  if (Object.keys(body).some(k=>!allowed.has(k))) return null;
  return {event,device_id,visit_id,event_id,feature,action,...(admin_test===true?{admin_test:true}:{})};
}
function makeAppActivityHandler({fetcher=globalThis.fetch, clock=Date.now, logger=console, token=projectToken}={}) {
  let minute=-1, total=0, inFlight=0;
  const devices=new Map(), delivered=new Map(), pending=new Set();
  function log(level,event,result) { logger[level]?.("[app-activity] "+event+" "+result); }
  return async function(req,res) {
    res.set("Cache-Control","no-store");
    // Same-origin browser requests only. No cookie or authentication required.
    const origin=req.get("Origin"), host=req.get("Host"), site=req.get("Sec-Fetch-Site");
    if (req.get("Sec-GPC")==="1" || req.get("DNT")==="1") return res.status(204).end();
    if ((site && site!=="same-origin") || (origin && origin!=="https://"+host && origin!=="http://"+host))
      return res.status(403).json({ok:false});
    const item=validate(req.body);
    if (!item) return res.status(400).json({ok:false});
    const now=clock(), bucket=Math.floor(now/60000);
    if (minute!==bucket) {minute=bucket;total=0;devices.clear();}
    for (const [id,expires] of delivered) if(expires<=now) delivered.delete(id);
    if (delivered.has(item.event_id)) return res.status(200).json({ok:true,duplicate:true});
    if (pending.has(item.event_id)) return res.status(503).json({ok:false});
    const n=devices.get(item.device_id)||0;
    if (total>=600 || n>=60 || inFlight>=12) return res.status(429).json({ok:false});
    total++;devices.set(item.device_id,n+1);inFlight++;pending.add(item.event_id);
    const props={distinct_id:"sr_"+item.device_id,app_visit_id:item.visit_id,
      transport:"first_party_v1",$process_person_profile:false,$geoip_disable:true,
      $current_url:"https://smoke-radar.onrender.com/app/",$pathname:"/app/",$host:"smoke-radar.onrender.com"};
    if(item.admin_test===true) props.admin_test=true;
    if(item.event==="app_feature"){props.feature=item.feature;props.action=item.action;}
    try {
      const response=await fetcher("https://us.i.posthog.com/capture/",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({api_key:token,event:item.event,uuid:item.event_id,
          distinct_id:props.distinct_id,properties:props}),
        signal:AbortSignal.timeout(5000)
      });
      if(!response.ok) throw Error("upstream_"+response.status);
      const acknowledgement=await response.json();
      if(acknowledgement?.status!==1 && acknowledgement?.status!=="ok") throw Error("upstream_rejected");
      if(delivered.size>=12000) delivered.delete(delivered.keys().next().value);
      delivered.set(item.event_id,now+10*60*1000);
      log("info",item.event,"accepted");
      return res.status(200).json({ok:true});
    } catch {
      log("warn",item.event,"forward_failed");
      return res.status(503).json({ok:false});
    } finally {inFlight--;pending.delete(item.event_id);}
  };
}
module.exports={makeAppActivityHandler,validate};
