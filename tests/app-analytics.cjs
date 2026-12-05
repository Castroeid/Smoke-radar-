const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("public/app/analytics.js","utf8");
function setup(internal=false){
 const sent=[],listeners={};let config;
 const posthog={__SV:1,init(key,options){config=options},capture(event,props){sent.push({event,...props})}};
 const window={posthog,localStorage:{getItem:()=>internal?"true":null},crypto:{randomUUID:(()=>{let i=0;return ()=>"visit-"+ ++i})()}};
 const document={addEventListener:(name,fn)=>listeners[name]=fn};
 vm.runInNewContext(source,{window,document,URL,Date,Math});
 return {a:window.SmokeAnalytics,sent,config,listeners};
}
test("anonymous app opening and navigation are counted without double counting renders",()=>{
 const {a,sent,config}=setup();
 a.screen("landing");a.screen("preferences");a.screen("preferences");
 a.action("recipe","created");a.action("recipe","private_question");a.action("unknown","created");
 assert.deepEqual(sent.map(e=>[e.event,e.feature,e.action]),[["app_opened",undefined,undefined],["app_feature","recipe","opened"],["app_feature","recipe","created"]]);
 assert.equal(config.autocapture,false);assert.equal(config.disable_session_recording,true);assert.equal(config.person_profiles,"never");
 const event=config.before_send({event:"app_opened",properties:{$current_url:"https://example.com/app/?secret=1"}});
 assert.equal(event.properties.$current_url,"https://example.com/app/");assert.equal(config.before_send({event:"$autocapture"}),null);
});
test("owner visit is marked, owner actions suppressed and sign-out starts a new visit",()=>{
 const {a,sent}=setup();a.screen("landing");a.setAdmin(true);a.screen("preferences");a.action("recipe","created");a.setAdmin(false);
 assert.deepEqual(sent.map(e=>e.event),["app_opened","app_admin_session","app_opened"]);
 assert.equal(sent[0].app_visit_id,sent[1].app_visit_id);assert.notEqual(sent[0].app_visit_id,sent[2].app_visit_id);
});
test("manual internal tester does not emit events",()=>{const {a,sent}=setup(true);a.screen("landing");a.action("recipe","created");assert.equal(sent.length,0)});
