// App-only, allowlisted analytics. No user text, recipe contents, photos, account IDs or coordinates.
(function (win, doc) {
  "use strict";
  const features = new Set(["recipe","butcher","butcherGuide","expert","hot","saved","cutPhoto","shopping","account"]);
  const actions = new Set(["opened","created","submitted","answered","searched","maps_opened","copied","saved","video_opened","topic_opened","analyzed","analysis_requested","checked","login_completed"]);
  let internal = false;
  try { internal = win.localStorage.getItem("smoke_radar_internal_tester") === "true"; } catch {}
  if (!internal) {
!function(t,e){var o,n,p,r;e.__SV||(window.posthog && window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="Ir init Br Zr Ci jr $r Lr capture calculateEventProperties Yr register register_once register_for_session unregister unregister_for_session Jr getFeatureFlag getFeatureFlagPayload getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSurveysLoaded onSessionId getSurveys getActiveMatchingSurveys renderSurvey displaySurvey cancelPendingSurvey canRenderSurvey canRenderSurveyAsync Kr identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset setIdentity clearIdentity get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException captureLog startExceptionAutocapture stopExceptionAutocapture loadToolbar get_property getSessionProperty Wr zr createPersonProfile setInternalOrTestUser Xr Or en opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing get_explicit_consent_status is_capturing clear_opt_in_out_capturing Vr debug ki Gr getPageViewId captureTraceFeedback captureTraceMetric Nr".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    win.posthog.init("phc_pqdNbg2fWwDwQYwndvhi6WHpaij9oJazXv3Fig2gARoK", {
      api_host: "https://us.i.posthog.com",
      defaults: "2026-01-30",
      person_profiles: "never",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_dead_clicks: false,
      disable_session_recording: true,
      disable_surveys: true,
      save_referrer: false,
      save_campaign_params: false,
      before_send(event) {
        if (!event || !["app_opened","app_feature","app_admin_session"].includes(event.event)) return null;
        if (event.properties) {
          for (const k of ["$current_url","$referrer","$initial_current_url","$initial_referrer"]) {
            if (typeof event.properties[k] === "string") {
              try { const u = new URL(event.properties[k]); event.properties[k] = u.origin + u.pathname; }
              catch { delete event.properties[k]; }
            }
          }
          event.properties.$geoip_disable = true;
        }
        return event;
      }
    });
  }
  let visitId = newVisit(), started = false, lastScreen = null, lastHiddenAt = 0, admin = false;
  function newVisit() {
    return win.crypto?.randomUUID?.() || String(Date.now()) + "-" + Math.random().toString(36).slice(2);
  }
  function send(event, feature, action) {
    if (internal || (admin && event !== "app_admin_session")) return;
    try {
      win.posthog?.capture(event, { app_visit_id: visitId, ...(feature ? { feature, action } : {}) });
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
    if (next) { admin = true; send("app_admin_session"); }
    else {
      admin = false; visitId = newVisit(); started = false; lastScreen = null;
      start();
    }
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
  win.SmokeAnalytics = { start, screen, action, setAdmin };
})(window, document);
