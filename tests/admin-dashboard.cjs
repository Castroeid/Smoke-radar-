const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {windows,verifyOwner,makeAdminDashboardHandler,parseAppRows,appQuery}=require("../lib/admin-dashboard.js");
function request(token) { return {get:()=>token?"Bearer "+token:undefined}; }
function response() {return {statusCode:200,headers:{},set(k,v){this.headers[k]=v;return this},status(v){this.statusCode=v;return this},json(v){this.body=v;return this}}}
const clock=()=>new Date("2026-12-05T16:00:00Z"), getConfig=()=>({enabled:true,config:{apiKey:"test",projectId:"test"}});
test("date range uses complete UTC days and previous seven days",()=>{
 assert.deepEqual(windows(clock()),{from:"2026-11-28",to:"2026-12-04",previousFrom:"2026-11-21",previousTo:"2026-11-27"});
});
test("missing token and rejected token never return analytics",async()=>{
 let calls=0;const handler=makeAdminDashboardHandler({getConfig,env:{POSTHOG_ADMIN_READ_KEY:"not-a-real-key"},fetcher:async()=>{calls++;return {ok:false}}});
 for(const token of [null,"not-a-token"]){const res=response();await handler(request(token),res);assert.equal(res.statusCode,403);assert.equal(res.headers["Cache-Control"],"private, no-store");}
 assert.equal(calls,1);
 assert.equal(await verifyOwner(null,getConfig().config,()=>{throw Error("must not fetch")}),false);
});
test("authorized endpoint without a read credential clearly reports missing data",async()=>{
 const handler=makeAdminDashboardHandler({getConfig,clock,env:{},verify:async()=>true,fetcher:()=>{throw Error("must not fetch")}}),res=response();
 await handler(request("test"),res);assert.equal(res.body.status,"not_configured");assert.equal(res.body.checkedAt,null);assert.equal(res.body.metrics,undefined);
});
test("verified analytics is aggregated, filtered and cached; no read secret in response",async()=>{
 let calls=0;const handler=makeAdminDashboardHandler({getConfig,clock,env:{POSTHOG_ADMIN_READ_KEY:"read-secret"},verify:async()=>true,fetcher:async(url,opts)=>{
 calls++;assert.match(url,/projects\/386566\/query\//);assert.equal(opts.headers.Authorization,"Bearer read-secret");const query=JSON.parse(opts.body).query;
 if(query.kind==="HogQLQuery"){assert.match(query.query,/Asia\/Jerusalem/);assert.match(query.query,/app_admin_session/);return {ok:true,json:async()=>({results:[["app_opened",null,null,3,2,2,3,1],["app_feature","recipe","created",2,1,1,2,1]]})};}
 assert.equal(query.filterTestAccounts,true);return {ok:true,json:async()=>({results:["visitors","sessions","views"].map(key=>({key,value:2,previous:0}))})};
 }});
 const a=response(),b=response();await handler(request("test"),a);await handler(request("test"),b);
 assert.equal(a.body.status,"ok");assert.equal(a.body.metrics.visitors.value,2);assert.equal(a.body.adminExcludedVerified,false);assert.equal(calls,2);assert.equal(a.body.appMetrics.todayOpenings,2);assert.equal(a.body.appMetrics.recentOpenings,1);assert.equal(a.body.appMetrics.features.recipe.created.today,1);assert.doesNotMatch(JSON.stringify(a.body),/read-secret/);
});
test("native navigation does not link to ChatGPT",()=>{
 const source=fs.readFileSync("public/app/app.js","utf8");const entry=source.split("function renderAdminDashboardLink()")[1].split("el.backBtn.addEventListener")[0];
 assert.match(entry,/openAdminDashboardBtn/);assert.doesNotMatch(entry,/chatgpt\.com/);assert.match(source,/if \(step === "admin"\) return renderAdminDashboard\(\)/);
});
test("app counts preserve zeros, distinguish unavailable responses and ignore unknown features",()=>{
 assert.deepEqual(parseAppRows([]),{openings:0,todayOpenings:0,todayDevices:0,devices:0,recentOpenings:0,features:{}});
 assert.throws(()=>parseAppRows(null));
 assert.throws(()=>parseAppRows([["app_opened",null,null,3,null,0,0,0]]));
 assert.deepEqual(parseAppRows([["app_feature","unknown","created",4,2,1,2,1]]).features,{});
});
test("app query failure cannot turn into zero app activity",async()=>{
 const handler=makeAdminDashboardHandler({getConfig,clock,env:{POSTHOG_ADMIN_READ_KEY:"test"},verify:async()=>true,fetcher:async(url,opts)=>{
 if(JSON.parse(opts.body).query.kind==="HogQLQuery")return {ok:false};
 return {ok:true,json:async()=>({results:["visitors","sessions","views"].map(key=>({key,value:2,previous:0}))})};
 }}),res=response();
 await handler(request("test"),res);assert.equal(res.body.status,"partial");assert.equal(res.body.appMetrics,null);
});
