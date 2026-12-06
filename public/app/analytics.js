// App-only, allowlisted analytics. No user text, recipe contents, photos, account IDs or coordinates.
(function (win, doc) {
  "use strict";
  const features = new Set(["recipe","butcher","butcherGuide","expert","hot","saved","cutPhoto","shopping","account"]);
  const actions = new Set(["opened","created","submitted","answered","searched","maps_opened","copied","saved","video_opened","topic_opened","analyzed","analysis_requested","photo_added","photo_removed","result_suggested","result_uncertain","result_not_meat","analysis_failed","confirmed","rejected","corrected","manual_selected","candidate_selected","recipe_opened","checked","login_completed"]);
  let internal = false;
  try { internal = win.localStorage.getItem("smoke_radar_internal_tester") === "true"; } catch {}
  // Respect explicit browser privacy preferences and the existing local tester/opt-out flags.
  try {
    internal = internal || win.navigator?.globalPrivacyControl === true ||
      win.navigator?.doNotTrack === "1" || win.doNotTrack === "1" ||
      win.localStorage.getItem("smoke_radar_analytics_opt_out") === "true" ||
      win.localStorage.getItem("ph_optout_phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK") === "1" ||
      win.localStorage.getItem("__ph_opt_in_out_phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK") === "0" ||
      (doc.cookie || "").split(";").some(c => c.trim() === "__ph_opt_in_out_phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK=0") ||
      (doc.cookie || "").split(";").some(c => c.trim() === "ph_optout_phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK=1");
  } catch {}
  function uuid() {
    if (win.crypto?.randomUUID) return win.crypto.randomUUID();
    const b=win.crypto.getRandomValues(new Uint8Array(16));
    b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=Array.from(b,n=>n.toString(16).padStart(2,"0")).join("");
    return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
  }
  let deviceId;
  try {
    deviceId=win.localStorage.getItem("smoke_radar_analytics_device_v1");
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(deviceId || "")) {
      deviceId=uuid();
      if(!internal) win.localStorage.setItem("smoke_radar_analytics_device_v1",deviceId);
    }
  } catch { try {deviceId=uuid();} catch {internal=true;} }
  function deliver(item,attempt=0) {
    try {
      void win.fetch("/api/app-activity",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(item),credentials:"same-origin",keepalive:true,cache:"no-store"
      }).then(response=>{
        if(response.status>=500 && attempt===0) win.setTimeout(()=>deliver(item,1),1500);
      }).catch(()=>{if(attempt===0) win.setTimeout(()=>deliver(item,1),1500);});
    } catch {}
  }
  let visitId = newVisit(), started = false, lastScreen = null, lastHiddenAt = 0, admin = false, adminTesting = false;
  function newVisit() {
    try { return uuid(); } catch { internal=true; return ""; }
  }
  function send(event, feature, action) {
    if (internal || (admin && !adminTesting && event !== "app_admin_session")) return;
    try {
      deliver({event,device_id:deviceId,visit_id:visitId,event_id:uuid(),...(admin && adminTesting ? {admin_test:true} : {}),...(feature ? {feature,action} : {})});
    } catch { /* analytics must never block use of the app */ }
  }
  function start() {
    if (started) return;
    started = true;
    send("app_opened");
  }
  function screen(name) {
    start();
    if (name === lastScreen) return;
    lastScreen = name;
    const feature = name === "preferences" ? "recipe" : name;
    if (features.has(feature) && name !== "recipe") send("app_feature", feature, "opened");
  }
  function action(feature, name) {
    if (features.has(feature) && actions.has(name)) send("app_feature", feature, name);
  }
  function setAdmin(value) {
    const next = value === true;
    if (next === admin) return;
    adminTesting = false;
    if (next) { admin = true; send("app_admin_session"); }
    else {
      admin = false; visitId = newVisit(); started = false; lastScreen = null;
      start();
    }
  }
  // Explicit, session-only owner opt-in; never override browser privacy settings.
  function setAdminTesting(value) {
    const next = value === true && admin && !internal;
    if (next === adminTesting) return adminTesting;
    adminTesting = next;
    if (next) {
      visitId = newVisit(); started = false; lastScreen = null;
      send("app_admin_session");
      start();
    }
    return adminTesting;
  }
  doc.addEventListener("visibilitychange", () => {
    if (doc.visibilityState === "hidden") { lastHiddenAt = Date.now(); return; }
    if (lastHiddenAt && Date.now() - lastHiddenAt >= 30 * 60 * 1000) {
      const screenName = lastScreen;
      visitId = newVisit(); started = false; lastScreen = null;
      if (admin) send("app_admin_session");
      if (screenName) screen(screenName); else start();
    }
    lastHiddenAt = 0;
  });
  win.SmokeAnalytics = { start, screen, action, setAdmin, setAdminTesting };
  // Record the opening independently of app.js or account initialization.
  start();
})(window, document);
