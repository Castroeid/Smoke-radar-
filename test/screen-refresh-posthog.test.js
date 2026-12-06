"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const {makeAdminDashboardHandler} = require("../lib/admin-dashboard.js");

test("PostHog timestamps distinguish real attempts, cached refresh, and failed refresh", async () => {
  let now = new Date("2026-12-05T12:00:00Z"), calls = 0, fail = false;
  const handler = makeAdminDashboardHandler({
    getConfig: () => ({enabled:true,config:{}}), env:{POSTHOG_ADMIN_READ_KEY:"test"},
    clock: () => now, verify: async () => true,
    fetcher: async (_url, options) => {
      calls++;
      if (fail) return {ok:false};
      const query = JSON.parse(options.body).query;
      return {ok:true,json:async()=>({results:query.kind==="WebOverviewQuery"?["visitors","sessions","views"].map(key=>({key,value:2,previous:0})):[]})};
    }
  });
  async function read() {
    let data;
    await handler({get:()=>"Bearer token"},{set(){},json(v){data=v;}});
    return data;
  }
  const first = await read();
  assert.equal(first.checkedAt,now.toISOString());
  assert.equal(first.lastAttemptAt,now.toISOString());
  now = new Date("2026-12-05T12:00:30Z");
  assert.deepEqual(await read(),first);
  assert.equal(calls,2);
  now = new Date("2026-12-05T12:01:01Z"); fail = true;
  const stale = await read();
  assert.equal(stale.status,"stale");
  assert.equal(stale.checkedAt,first.checkedAt);
  assert.equal(stale.lastAttemptAt,now.toISOString());
  assert.equal(calls,4);
  fail = false; now = new Date("2026-12-05T12:02:00Z");
  const fresh = await read();
  assert.equal(fresh.status,"ok");
  assert.equal(fresh.checkedAt,now.toISOString());
  assert.equal(fresh.lastAttemptAt,now.toISOString());
});

test("refresh stays on each screen and dispatches only relevant data requests", async () => {
  const source = fs.readFileSync(path.join(__dirname,"../public/app/app.js"),"utf8");
  const start = source.indexOf("async function refreshCurrentScreen()");
  const end = source.indexOf("\nfunction goHome()",start);
  assert.ok(start >= 0 && end > start);
  const STEPS = ["landing","saved","hot","preferences","expert","cook","recipe","shopping","butcher","butcherGuide","cutPhoto","admin"];
  const calls = [];
  const state = {lang:"he",account:{user:{uid:"test"}},recipe:{id:"keep"},shoppingChecks:{a:true}};
  const c = vm.createContext({STEPS,currentStep:0,state,adminDashboardLoading:false,
    refreshAdminDashboard:async()=>calls.push("admin"),loadHotNow:async()=>calls.push("hot"),
    searchButchers:async()=>calls.push("butcher"),closeCutPhoto:{refresh:()=>calls.push("photo")},
    recipeStore:{refresh:async()=>calls.push("saved")},render:()=>calls.push("render"),showToast(){}});
  vm.runInContext(source.slice(start,end),c);
  for (const [i,step] of STEPS.entries()) {
    c.currentStep=i; calls.length=0;
    await c.refreshCurrentScreen();
    assert.equal(c.currentStep,i);
    const expected = {landing:"saved",saved:"saved",hot:"hot",butcher:"butcher",cutPhoto:"photo",admin:"admin"}[step] || "render";
    assert.deepEqual(calls,[expected],step);
    assert.equal(state.recipe.id,"keep");
    assert.equal(state.shoppingChecks.a,true);
  }
  // Guests must also reload device-local recipes, e.g. after edits in another tab.
  state.account.user=null;
  for (const step of ["landing","saved"]) {
    c.currentStep=STEPS.indexOf(step); calls.length=0;
    await c.refreshCurrentScreen(); assert.deepEqual(calls,["saved"],step);
    assert.equal(c.currentStep,STEPS.indexOf(step));
  }
  state.account.loading=true;
  c.currentStep=STEPS.indexOf("saved"); calls.length=0;
  await c.refreshCurrentScreen(); assert.deepEqual(calls,["render"]);
  state.account.loading=false;
  c.currentStep=STEPS.indexOf("admin"); c.adminDashboardLoading=true; calls.length=0;
  await c.refreshCurrentScreen(); assert.deepEqual(calls,[]);
});
