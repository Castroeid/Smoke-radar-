"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {makeAdminDashboardHandler,featureQuery,parseFeatureRows} = require("../lib/admin-dashboard.js");
const at="2026-12-06T10:00:00Z";
const rows=[
  ["summary","recipe","",5,2,2,1,at],
  ["action","recipe","opened",3,2,0,0,at],
  ["action","recipe","created",2,1,0,0,at],
  ["summary","account","",1,1,0,0,at],
  ["action","account","login_completed",1,1,0,0,at]
];
test("feature parser separates event counts, distinct devices and visit-based completion",()=>{
  const data=parseFeatureRows(rows);
  assert.equal(data.recipe.rate,50);
  assert.equal(data.recipe.actions.opened.total,3);
  assert.equal(data.recipe.devices,2);
  assert.equal(data.recipe.lastAt,at);
  assert.equal(data.account.rate,null);
  assert.equal(data.cutPhoto.total,0);
  assert.equal(data.cutPhoto.rate,null);
  assert.throws(()=>parseFeatureRows(rows.slice(0,2)));
  assert.throws(()=>parseFeatureRows([...rows,rows[0]]));
});
test("query ranges and admin filters are fixed and yesterday excludes today",()=>{
  for(const range of ["today","yesterday","7d","30d","all"]) {
    assert.match(featureQuery(range,false),/app_admin_session/);
    assert.doesNotMatch(featureQuery(range,true),/app_admin_session/);
    assert.match(featureQuery(range,false),/properties.admin_test/);
    assert.doesNotMatch(featureQuery(range,true),/properties.admin_test/);
  }
  assert.match(featureQuery("yesterday",false),/timestamp < toStartOfDay/);
  assert.match(featureQuery("30d",false),/INTERVAL 29 DAY/);
  assert.match(featureQuery("7d",false),/\('saved','recipe_opened'\)/);
  assert.throws(()=>featureQuery("invalid",false));
  assert.throws(()=>featureQuery("__proto__",false));
});
test("feature filters are authenticated, independently cached and preserve stale timestamps",async()=>{
  let now=new Date(at),calls=0,fail=false,allowed=true;
  const handler=makeAdminDashboardHandler({
    getConfig:()=>({enabled:true,config:{}}),env:{POSTHOG_ADMIN_READ_KEY:"test"},
    clock:()=>now,verify:async()=>allowed,
    fetcher:async(_url,options)=>{
      const q=JSON.parse(options.body).query;
      if(q.kind==="WebOverviewQuery") return {ok:true,json:async()=>({results:["visitors","sessions","views"].map(key=>({key,value:1,previous:0}))})};
      if(!q.query.includes("WITH scoped"))return {ok:true,json:async()=>({results:[]})};
      calls++;return {ok:!fail,json:async()=>({results:rows})};
    }
  });
  async function read(query){let status=200,data;await handler({query,get:()=>"Bearer token"},{set(){},status(v){status=v;return this},json(v){data=v;return this}});return {status,data};}
  const f={range:"today",includeAdmin:"0"};
  allowed=false;assert.equal((await read(f)).status,403);allowed=true;
  assert.equal((await read({range:"invalid",includeAdmin:"0"})).status,400);
  assert.equal(calls,0);
  const first=(await read(f)).data.featureReport;
  assert.equal(first.features.recipe.rate,50);
  assert.deepEqual((await read(f)).data.featureReport,first);
  assert.equal(calls,1);
  assert.equal((await read({...f,includeAdmin:"1"})).data.featureReport.includeAdmin,true);
  assert.equal((await read({...f,range:"yesterday"})).data.featureReport.range,"yesterday");
  assert.equal(calls,3);
  now=new Date("2026-12-06T10:02:00Z");fail=true;
  const stale=(await read(f)).data.featureReport;
  assert.equal(stale.status,"stale");assert.equal(stale.checkedAt,first.checkedAt);
  assert.equal(stale.lastAttemptAt,now.toISOString());
  const missing=(await read({...f,range:"30d"})).data.featureReport;
  assert.equal(missing.status,"unavailable");assert.equal(missing.features,undefined);
  now=new Date("2026-12-07T10:00:00Z");
  assert.equal((await read(f)).data.featureReport.status,"unavailable");
});
