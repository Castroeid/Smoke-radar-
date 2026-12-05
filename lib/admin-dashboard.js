"use strict";
const { createHash } = require("node:crypto");
const OWNER_HASH = "b1a3abe9116b57c580e9465ab51e06c6d72bddd2c7e2dc4f6fe6a94f614d5005";
const ownerHash = email => createHash("sha256").update(String(email || "").trim().toLowerCase()).digest("hex");
const posthogUrl = "https://us.posthog.com/api/projects/386566/query/";
function windows(now = new Date()) {
  const day = n => { const d = new Date(now); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0,10); };
  return { from: day(-7), to: day(-1), previousFrom: day(-14), previousTo: day(-8) };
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
  async function load() {
    const now = clock(), period = windows(now);
    const key = env.POSTHOG_ADMIN_READ_KEY;
    if (!key) return {status:"not_configured", period, checkedAt:null,lastAttemptAt:null};
    if (cache && cache.period.to === period.to && now.getTime() - Date.parse(cache.checkedAt) < 60000) return {...cache,lastAttemptAt};
    if (pending) return pending;
    pending = (async () => {
      try {
        lastAttemptAt = clock().toISOString();
        const response = await fetcher(posthogUrl, {
          method:"POST", headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},
          body:JSON.stringify({query:{kind:"WebOverviewQuery",dateRange:{date_from:period.from,date_to:period.to},compareFilter:{compare:true},filterTestAccounts:true}}),
          signal:AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error("analytics-unavailable");
        const data = await response.json();
        const rows = Array.isArray(data.results) ? data.results : [];
        const metric = name => { const row = rows.find(x=>x.key===name); return row && typeof row.value==="number" && Number.isFinite(row.value) ? {value:row.value,previous:typeof row.previous==="number"&&Number.isFinite(row.previous)?row.previous:null} : null; };
        const metrics = {visitors:metric("visitors"),sessions:metric("sessions"),views:metric("views")};
        if (Object.values(metrics).some(x=>x===null)) throw new Error("unexpected-analytics-response");
        cache = {status:"ok",period,checkedAt:clock().toISOString(),lastAttemptAt,metrics,coverage:"site_only_unverified_app",filterTestAccounts:true,adminExcludedVerified:false};
        return cache;
      } catch {
        if (cache) return {...cache,status:"stale",requestedPeriod:period,lastAttemptAt};
        return {status:"unavailable",period,checkedAt:null,lastAttemptAt};
      }
    })();
    try { return await pending; } finally { pending=null; }
  }
  return async (req,res) => {
    res.set("Cache-Control","private, no-store");
    const token = /^Bearer ([^\s]+)$/.exec(req.get("Authorization") || "")?.[1];
    const settings = getConfig();
    if (!settings?.enabled || !await verify(token,settings.config,fetcher)) return res.status(403).json({error:"forbidden"});
    return res.json(await load());
  };
}
module.exports = {makeAdminDashboardHandler,verifyOwner,windows};
