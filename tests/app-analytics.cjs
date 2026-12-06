const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("public/app/analytics.js","utf8");
const {makeAppActivityHandler,validate}=require("../lib/app-activity.js");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
function setup({internal=false,gpc=false,dnt=false,optOut=false}={}){
 const sent=[],listeners={},storage=new Map();let i=0;
 if(internal)storage.set("smoke_radar_internal_tester","true");
 if(optOut)storage.set("smoke_radar_analytics_opt_out","true");
 const window={navigator:{globalPrivacyControl:gpc,doNotTrack:dnt?"1":"0"},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},crypto:{randomUUID:()=>id(++i)},fetch:(url,opts)=>{sent.push({url,opts,body:JSON.parse(opts.body)});return Promise.resolve({status:200})},setTimeout:()=>{}};
 const document={cookie:"",addEventListener:(name,fn)=>listeners[name]=fn};
 vm.runInNewContext(source,{window,document,Date,Math,Uint8Array});
 return {a:window.SmokeAnalytics,sent,storage,listeners};
}
test("anonymous opening is sent immediately to same-origin server and repeat renders do not duplicate",()=>{
 const {a,sent}=setup();assert.equal(sent.length,1);
 a.screen("landing");a.screen("preferences");a.screen("preferences");
 a.action("recipe","created");a.action("recipe","private_question");a.action("unknown","created");
 assert.deepEqual(sent.map(e=>[e.body.event,e.body.feature,e.body.action]),[["app_opened",undefined,undefined],["app_feature","recipe","opened"],["app_feature","recipe","created"]]);
 assert.ok(sent.every(e=>e.url==="/api/app-activity"&&e.opts.keepalive===true));
 assert.equal(sent[0].body.device_id,sent[2].body.device_id);
 assert.equal(sent[0].body.visit_id,sent[2].body.visit_id);
});
test("owner visit is marked, owner actions suppressed and sign-out starts a new visit",()=>{
 const {a,sent}=setup();a.screen("landing");a.setAdmin(true);a.screen("preferences");a.action("recipe","created");a.setAdmin(false);
 assert.deepEqual(sent.map(e=>e.body.event),["app_opened","app_admin_session","app_opened"]);
 assert.equal(sent[0].body.visit_id,sent[1].body.visit_id);assert.notEqual(sent[0].body.visit_id,sent[2].body.visit_id);
});
test("internal testers and explicit privacy opt-outs emit no events",()=>{
 for(const options of [{internal:true},{gpc:true},{dnt:true},{optOut:true}]){
  const {a,sent}=setup(options);a.screen("landing");a.action("recipe","created");assert.equal(sent.length,0);
 }
});
const sample={event:"app_opened",device_id:id(1),visit_id:id(2),event_id:id(3)};
function request(body=sample,headers={}){return {body,get:k=>headers[k]??({"Host":"smoke-radar.onrender.com","Origin":"https://smoke-radar.onrender.com","Sec-Fetch-Site":"same-origin"}[k])};}
function response(){return {code:200,set(){return this},status(v){this.code=v;return this},json(body){this.body=body;return this},end(){return this}};}
const logger={info(){},warn(){}};
test("server rejects unexpected fields, malformed IDs and unsupported feature actions",()=>{
 assert.equal(validate({...sample,question:"private"}),null);
 assert.equal(validate({...sample,device_id:"bad"}),null);
 assert.equal(validate({...sample,event:"app_feature",feature:"recipe",action:"submitted"}),null);
 assert.ok(validate({...sample,event:"app_feature",feature:"recipe",action:"created"}));
});
test("server forwards allowlisted payload and deduplicates a retry",async()=>{
 const calls=[];
 const handler=makeAppActivityHandler({logger,token:"public-test",fetcher:async(url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return {ok:true,json:async()=>({status:1})}}});
 const first=response();await handler(request(),first);assert.equal(first.code,200);
 const second=response();await handler(request(),second);assert.equal(second.body.duplicate,true);
 assert.equal(calls.length,1);assert.equal(calls[0][0],"https://us.i.posthog.com/capture/");
 assert.equal(calls[0][1].properties.distinct_id,"sr_"+sample.device_id);
 assert.equal(calls[0][1].properties.app_visit_id,sample.visit_id);
 assert.equal(calls[0][1].properties.$geoip_disable,true);
 assert.equal(calls[0][1].uuid,sample.event_id);
});
test("server reports upstream failures, permits retry and rejects cross-origin or privacy signals",async()=>{
 let calls=0;const handler=makeAppActivityHandler({logger,fetcher:async()=>{calls++;return {ok:true,json:async()=>({status:calls===1?0:1})}}});
 const failed=response();await handler(request(),failed);assert.equal(failed.code,503);
 const retry=response();await handler(request(),retry);assert.equal(retry.code,200);
 const cross=response();await handler(request(sample,{Origin:"https://other.example"}),cross);assert.equal(cross.code,403);
 const opted=response();await handler(request(sample,{"Sec-GPC":"1"}),opted);assert.equal(opted.code,204);
 assert.equal(calls,2);
});
test("server limits per-device traffic",async()=>{
 const handler=makeAppActivityHandler({logger,clock:()=>0,fetcher:async()=>({ok:true,json:async()=>({status:1})})});
 for(let i=10;i<70;i++){const res=response();await handler(request({...sample,event_id:id(i)}),res);assert.equal(res.code,200);}
 const limited=response();await handler(request({...sample,event_id:id(70)}),limited);assert.equal(limited.code,429);
});

test("admin testing is explicit, marked, and stops on toggle or sign-out",()=>{
 const {a,sent}=setup();
 assert.equal(a.setAdminTesting(true),false);
 a.setAdmin(true);
 a.action("recipe","created");assert.equal(sent.length,2);
 assert.equal(a.setAdminTesting(true),true);
 a.screen("saved");a.action("saved","recipe_opened");
 assert.deepEqual(sent.slice(2).map(e=>e.body.event),["app_admin_session","app_opened","app_feature","app_feature"]);
 assert.ok(sent.slice(2).every(e=>e.body.admin_test===true&&e.body.visit_id===sent[2].body.visit_id));
 assert.notEqual(sent[0].body.visit_id,sent[2].body.visit_id);
 a.setAdminTesting(false);a.action("recipe","created");assert.equal(sent.length,6);
 a.setAdmin(false);a.screen("preferences");
 assert.ok(sent.slice(6).every(e=>e.body.admin_test===undefined));
});
test("admin testing cannot override privacy settings",()=>{
 for(const options of [{internal:true},{gpc:true},{dnt:true},{optOut:true}]){
  const {a,sent}=setup(options);a.setAdmin(true);assert.equal(a.setAdminTesting(true),false);
  a.screen("saved");a.action("saved","recipe_opened");assert.equal(sent.length,0);
 }
});
test("server accepts saved recipe opens and forwards an explicit test marker only",async()=>{
 const payload={...sample,event:"app_feature",feature:"saved",action:"recipe_opened",admin_test:true};
 assert.ok(validate(payload));assert.equal(validate({...payload,admin_test:"true"}),null);
 const calls=[];const handler=makeAppActivityHandler({logger,fetcher:async(_url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>({status:1})}}});
 const res=response();await handler(request(payload),res);
 assert.equal(res.code,200);assert.equal(calls[0].properties.admin_test,true);
 assert.equal(calls[0].properties.action,"recipe_opened");
});
