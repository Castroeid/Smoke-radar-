const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {windows,verifyOwner,makeAdminDashboardHandler}=require("../lib/admin-dashboard.js");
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
 calls++;assert.match(url,/projects\/386566\/query\//);assert.equal(opts.headers.Authorization,"Bearer read-secret");assert.equal(JSON.parse(opts.body).query.filterTestAccounts,true);
 return {ok:true,json:async()=>({results:["visitors","sessions","views"].map(key=>({key,value:2,previous:0}))})};
 }});
 const a=response(),b=response();await handler(request("test"),a);await handler(request("test"),b);
 assert.equal(a.body.status,"ok");assert.equal(a.body.metrics.visitors.value,2);assert.equal(a.body.adminExcludedVerified,false);assert.equal(calls,1);assert.doesNotMatch(JSON.stringify(a.body),/read-secret/);
});
test("native navigation does not link to ChatGPT",()=>{
 const source=fs.readFileSync("public/app/app.js","utf8");const entry=source.split("function renderAdminDashboardLink()")[1].split("el.backBtn.addEventListener")[0];
 assert.match(entry,/openAdminDashboardBtn/);assert.doesNotMatch(entry,/chatgpt\.com/);assert.match(source,/if \(step === "admin"\) return renderAdminDashboard\(\)/);
});