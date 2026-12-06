"use strict";
const { createHash } = require("node:crypto");
const OWNER_HASH = "b1a3abe9116b57c580e9465ab51e06c6d72bddd2c7e2dc4f6fe6a94f614d5005";
const ownerHash = email => createHash("sha256").update(String(email || "").trim().toLowerCase()).digest("hex");
const posthogUrl = "https://us.posthog.com/api/projects/386566/query/";
function windows(now = new Date()) {
  const day = n => { const d = new Date(now); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0,10); };
  return { from: day(-7), to: day(-1), previousFrom: day(-14), previousTo: day(-8) };
}
// App telemetry uses a separate namespace from the historical website counters.
// All date boundaries below are local Israel time. No user identifiers are returned.
const appEvents = ["app_opened", "app_feature"];
const features = ["recipe","butcher","butcherGuide","expert","hot","saved","cutPhoto","shopping","account"];
const actions = ["opened","created","submitted","answered","searched","maps_opened","copied","saved","video_opened","topic_opened","analyzed","analysis_requested","photo_added","photo_removed","result_suggested","result_uncertain","result_not_meat","analysis_failed","confirmed","rejected","corrected","manual_selected","candidate_selected","recipe_opened","checked","login_completed"];
const appQuery = `
SELECT event, properties.feature AS feature, properties.action AS action,
 count() AS total,
 countIf(timestamp >= toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem'))) AS today,
 uniqIf(distinct_id, timestamp >= toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem'))) AS today_devices,
 uniq(distinct_id) AS devices,
 countIf(timestamp >= now() - INTERVAL 30 MINUTE) AS recent
FROM events
WHERE timestamp >= toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem')) - INTERVAL 6 DAY
  AND timestamp <= now()
  AND event IN ('app_opened','app_feature')
  AND coalesce(toString(properties.admin_test),'false') != 'true'
  AND properties.app_visit_id NOT IN (
    SELECT properties.app_visit_id FROM events
    WHERE timestamp >= toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem')) - INTERVAL 7 DAY
      AND event = 'app_admin_session'
  )
GROUP BY event, feature, action
`;
function parseAppRows(rows) {
  if (!Array.isArray(rows)) throw new Error("unexpected-app-analytics-response");
  const result = {openings:0, todayOpenings:0, todayDevices:0, devices:0, recentOpenings:0, features:{}};
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 8) throw new Error("unexpected-app-analytics-row");
    const [event,feature,action,total,today,todayDevices,devices,recent] = row;
    if (![total,today,todayDevices,devices,recent].every(n => Number.isFinite(n) && n >= 0)) throw new Error("unexpected-app-analytics-count");
    if (event === "app_opened") {
      result.openings += total; result.todayOpenings += today; result.todayDevices += todayDevices;
      result.devices += devices; result.recentOpenings += recent;
    } else if (event === "app_feature" && features.includes(feature) && actions.includes(action)) {
      (result.features[feature] ||= {})[action] = {total,today};
    }
  }
  return result;
}

const rangeStarts = {
  today: "toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem'))",
  yesterday: "toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem')) - INTERVAL 1 DAY",
  "7d": "toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem')) - INTERVAL 6 DAY",
  "30d": "toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem')) - INTERVAL 29 DAY",
  all: "toDateTime('1970-01-01 00:00:00','UTC')"
};
const completions = {
  recipe:["created"], butcher:["searched"], butcherGuide:["copied"], expert:["answered"],
  hot:["video_opened"], saved:["recipe_opened"], cutPhoto:["analyzed"], shopping:["checked","copied"]
};
function featureQuery(range, includeAdmin) {
  if (!Object.hasOwn(rangeStarts,range)) throw new Error("invalid-range");
  const start = rangeStarts[range];
  const end = range === "yesterday" ? "timestamp < toStartOfDay(toTimeZone(now(), 'Asia/Jerusalem'))" : "timestamp <= now()";
  const pairs = Object.entries(completions).flatMap(([feature, list]) => list.map(action => "('"+feature+"','"+action+"')")).join(",");
  // Use all retained admin markers, including those arriving after the selected period.
  const exclude = includeAdmin ? "" : "AND coalesce(toString(properties.admin_test),\'false\') != \'true\' AND properties.app_visit_id NOT IN (SELECT properties.app_visit_id FROM events WHERE timestamp >= toDateTime('1970-01-01 00:00:00','UTC') AND timestamp <= now() AND event = 'app_admin_session')";
  return `
WITH scoped AS (
 SELECT properties.feature AS feature, properties.action AS action, properties.app_visit_id AS visit, distinct_id AS device, timestamp AS ts
 FROM events
 WHERE timestamp >= ${start} AND ${end}
 AND event = 'app_feature' AND properties.feature IN (${features.map(f=>"'"+f+"'").join(",")})
 AND properties.action IN (${actions.map(a=>"'"+a+"'").join(",")})
 AND isNotNull(properties.app_visit_id) AND properties.app_visit_id != ''
 ${exclude}
), visits AS (
 SELECT feature, visit, device, count() AS n, countIf(action = 'opened') AS starts,
 minIf(ts,action = 'opened') AS first_open,
 countIf((feature,action) IN (${pairs})) AS finishes,
 maxIf(ts,(feature,action) IN (${pairs})) AS last_finish,
 max(ts) AS last_seen FROM scoped GROUP BY feature,visit,device
)
SELECT 'summary' AS kind, feature, '' AS action, sum(n) AS total, uniqExact(device) AS devices, countIf(starts > 0) AS opened_visits, countIf(starts > 0 AND finishes > 0 AND last_finish >= first_open) AS completed_visits, max(last_seen) AS last_at FROM visits GROUP BY feature
UNION ALL
SELECT 'action' AS kind, feature, action, count() AS total, uniqExact(device) AS devices, 0 AS opened_visits, 0 AS completed_visits, max(ts) AS last_at FROM scoped GROUP BY feature,action LIMIT 500`;
}
function parseFeatureRows(rows) {
  if (!Array.isArray(rows)) throw new Error("invalid-feature-report");
  const result = Object.fromEntries(features.map(f=>[f,{total:0,devices:0,openedVisits:0,completedVisits:0,rate:null,lastAt:null,actions:{}}]));
  const seen = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 8) throw new Error("invalid-feature-row");
    const [kind,feature,action,total,devices,openedVisits,completedVisits,lastAt] = row;
    if (!features.includes(feature) || !["summary","action"].includes(kind) || (kind==="action" && !actions.includes(action))) throw new Error("invalid-feature-key");
    const key = JSON.stringify([kind,feature,action]);
    if (seen.has(key) || ![total,devices,openedVisits,completedVisits].every(n=>Number.isSafeInteger(n)&&n>=0) || completedVisits>openedVisits || devices>total || !lastAt || !Number.isFinite(Date.parse(lastAt))) throw new Error("invalid-feature-values");
    seen.add(key);
    if (kind==="summary") Object.assign(result[feature],{total,devices,openedVisits,completedVisits,rate:completions[feature]&&openedVisits?Math.round(100*completedVisits/openedVisits):null,lastAt});
    else result[feature].actions[action]={total,devices,lastAt};
  }
  for (const f of features) if (Object.values(result[f].actions).reduce((sum,a)=>sum+a.total,0)!==result[f].total) throw new Error("incomplete-feature-report");
  return result;
}

async function verifyOwner(token, config, fetcher) {
  if (!config?.apiKey || !config?.projectId || typeof token !== "string" || token.length > 8192) return false;
  try {
    const response = await fetcher("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(config.apiKey), {
      method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ idToken: token }), signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return false;
    const result = await response.json();
    const user = result.users?.[0];
    // Lookup validates the Firebase token; these claims are checked only after successful verification.
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return Boolean(user && !user.disabled && user.emailVerified === true && ownerHash(user.email) === OWNER_HASH &&
      claims.aud === config.projectId && claims.iss === "https://securetoken.google.com/" + config.projectId &&
      claims.sub === user.localId && claims.firebase?.sign_in_provider === "google.com" &&
      Number(claims.exp) > Math.floor(Date.now()/1000));
  } catch { return false; }
}
function makeAdminDashboardHandler({ getConfig, env = process.env, fetcher = globalThis.fetch, clock = () => new Date(), verify = verifyOwner }) {
  let cache = null, pending = null, lastAttemptAt = null;
  const featureCache = new Map(), featurePending = new Map();
  async function query(key, query) {
    const response = await fetcher(posthogUrl, {
      method:"POST", headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({query}), signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error("analytics-unavailable");
    return response.json();
  }
  async function load() {
    const now = clock(), period = windows(now);
    const key = env.POSTHOG_ADMIN_READ_KEY;
    if (!key) return {status:"not_configured", period, checkedAt:null,lastAttemptAt:null};
    if (cache && cache.period.to === period.to && now.getTime() - Date.parse(cache.checkedAt) < 60000) return {...cache,lastAttemptAt};
    if (pending) return pending;
    pending = (async () => {
      try {
        lastAttemptAt = clock().toISOString();
        const [site, app] = await Promise.allSettled([
          query(key, {kind:"WebOverviewQuery",dateRange:{date_from:period.from,date_to:period.to},compareFilter:{compare:true},filterTestAccounts:true}),
          query(key, {kind:"HogQLQuery",query:appQuery}).then(data => parseAppRows(data.results))
        ]);
        const data = site.status === "fulfilled" ? site.value : {};
        const appMetrics = app.status === "fulfilled" ? app.value : null;
        const rows = Array.isArray(data.results) ? data.results : [];
        const metric = name => { const row = rows.find(x=>x.key===name); return row && typeof row.value==="number" && Number.isFinite(row.value) ? {value:row.value,previous:typeof row.previous==="number"&&Number.isFinite(row.previous)?row.previous:null} : null; };
        const metrics = {visitors:metric("visitors"),sessions:metric("sessions"),views:metric("views")};
        const siteOK = Object.values(metrics).every(x=>x!==null);
        if (!siteOK && !appMetrics) throw new Error("unexpected-analytics-response");
        cache = {status:siteOK && appMetrics ? "ok" : "partial",period,checkedAt:clock().toISOString(),lastAttemptAt,
          metrics:siteOK ? metrics : null,appMetrics,coverage:"app_events_and_site_separate",filterTestAccounts:true,adminExcludedVerified:false};
        return cache;
      } catch {
        if (cache) return {...cache,status:"stale",requestedPeriod:period,lastAttemptAt};
        return {status:"unavailable",period,checkedAt:null,lastAttemptAt};
      }
    })();
    try { return await pending; } finally { pending=null; }
  }
  async function loadFeatures(range, includeAdmin) {
    const key = env.POSTHOG_ADMIN_READ_KEY;
    const day = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).format(clock());
    const cacheKey = range + ":" + includeAdmin;
    const previous = featureCache.get(cacheKey);
    const meta = {range,includeAdmin,day};
    if (!key) return {...meta,status:"not_configured",checkedAt:null,lastAttemptAt:null};
    if (previous?.day===day && clock().getTime()-Date.parse(previous.checkedAt)<60000) return previous;
    if (featurePending.has(cacheKey)) return featurePending.get(cacheKey);
    const task = (async()=>{
      const lastAttemptAt = clock().toISOString();
      try {
        const data = await query(key,{kind:"HogQLQuery",query:featureQuery(range,includeAdmin)});
        const report = {...meta,status:"ok",checkedAt:clock().toISOString(),lastAttemptAt,features:parseFeatureRows(data.results)};
        featureCache.set(cacheKey,report);
        return report;
      } catch {
        return previous?.day===day ? {...previous,status:"stale",lastAttemptAt} : {...meta,status:"unavailable",checkedAt:null,lastAttemptAt};
      }
    })();
    featurePending.set(cacheKey,task);
    try { return await task; } finally { featurePending.delete(cacheKey); }
  }
  return async (req,res) => {
    res.set("Cache-Control","private, no-store");
    const token = /^Bearer ([^\s]+)$/.exec(req.get("Authorization") || "")?.[1];
    const settings = getConfig();
    if (!settings?.enabled || !await verify(token,settings.config,fetcher)) return res.status(403).json({error:"forbidden"});
    const range = req.query?.range;
    const admin = req.query?.includeAdmin;
    if (range === undefined && admin === undefined) return res.json(await load());
    if (typeof range !== "string" || !Object.hasOwn(rangeStarts,range) || !["0","1"].includes(admin)) return res.status(400).json({error:"invalid-filter"});
    const [base,featureReport] = await Promise.all([load(),loadFeatures(range,admin==="1")]);
    return res.json({...base,featureReport});
  };
}
module.exports = {makeAdminDashboardHandler,verifyOwner,windows,parseAppRows,appQuery,featureQuery,parseFeatureRows};
