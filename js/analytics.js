// From Uiverse.io by ashif_6672 - https://uiverse.io/ashif_6672/nice-warthog-84
// MIT License, Copyright (c) ashif_6672 (Ashif)
// Sign-in check and analytics page setup.
const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
let analyticsLoadingToken = window.CoolanasLoading?.begin("analytics") ?? null;
const {createClient} = await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    experimental: {passkey: true}
  }
});

const $ = id => document.getElementById(id);
function applyTheme(mode = window.CoolanasTheme?.get() || "light") {
  window.CoolanasTheme?.apply(mode);
  document.documentElement.classList.toggle("dark-mode", mode === "dark");
  document.documentElement.dataset.theme = mode;
}
applyTheme();
function readCachedAnalyticsSession() {
  try {
    const stored = JSON.parse(localStorage.getItem("sb-nacwftrsdpglzrhasmit-auth-token") || "null");
    const cached = stored?.currentSession || stored?.session || stored;
    return cached?.user?.id ? cached : null;
  } catch {
    return null;
  }
}
async function getAnalyticsSession() {
  const cached = readCachedAnalyticsSession();
  if (cached) {
    // Use the authenticated local session to paint the page immediately.
    // Refresh through Supabase in the background so a stale auth lock cannot
    // keep navigation trapped behind the loading screen.
    supabase.auth.getSession().then(({error}) => {
      if (error) console.warn("Analytics session refresh deferred:", error.message);
    }).catch(error => console.warn("Analytics session refresh deferred:", error));
    return cached;
  }
  const result = await Promise.race([
    supabase.auth.getSession(),
    new Promise((_, reject) => window.setTimeout(
      () => reject(new Error("Session check timed out. Please refresh and try again.")), 5000))
  ]);
  if (result.error) throw result.error;
  return result.data.session || null;
}
let session = null;
try {
  session = await getAnalyticsSession();
} catch (error) {
  console.error("Analytics session could not be restored:", error);
}
if (!session?.user) {
  location.replace("/");
  throw new Error("Sign in required.");
}


// Account menu and mail controls shared visually with the other site sections.
const analyticsUser=session.user;
const analyticsName=analyticsUser.user_metadata?.username||analyticsUser.user_metadata?.full_name||analyticsUser.user_metadata?.name||analyticsUser.email||"Account";
const analyticsGoogleAvatar=analyticsUser.user_metadata?.avatar_url||analyticsUser.user_metadata?.picture||"";
for(const id of ["analytics-profile-fallback","analytics-drawer-fallback"]) $(id).textContent=analyticsName.trim().charAt(0).toUpperCase()||"?";
$("analytics-profile-name").textContent=analyticsName;
$("analytics-profile-email").textContent=analyticsUser.email?.endsWith("@auth.coolanas.com")?"Coolanas account":(analyticsUser.email||"");
function setAnalyticsAvatar(url){
  for(const [imgId,fallbackId] of [["analytics-profile-avatar","analytics-profile-fallback"],["analytics-drawer-avatar","analytics-drawer-fallback"]]){
    const img=$(imgId),fallback=$(fallbackId);
    if(url){img.src=url;img.hidden=false;fallback.hidden=true;img.onerror=()=>{img.hidden=true;fallback.hidden=false;};}
    else{img.removeAttribute("src");img.hidden=true;fallback.hidden=false;fallback.textContent=analyticsName.trim().charAt(0).toUpperCase()||"?";}
  }
}
setAnalyticsAvatar(analyticsGoogleAvatar);
try{const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"profile_picture_get"}});if(!error&&data?.exists&&data.url)setAnalyticsAvatar(data.url);}catch(error){console.warn("Could not load analytics profile picture:",error.message);}
const analyticsDrawer=$("analytics-profile-drawer"),analyticsBackdrop=$("analytics-profile-backdrop"),analyticsProfileButton=$("analytics-profile-button");
function closeAnalyticsDrawer(){analyticsDrawer.classList.remove("open");analyticsDrawer.setAttribute("aria-hidden","true");analyticsProfileButton.setAttribute("aria-expanded","false");analyticsBackdrop.hidden=true;}
function openAnalyticsDrawer(){analyticsDrawer.classList.add("open");analyticsDrawer.setAttribute("aria-hidden","false");analyticsProfileButton.setAttribute("aria-expanded","true");analyticsBackdrop.hidden=false;}
analyticsProfileButton.addEventListener("click",openAnalyticsDrawer);
$("analytics-profile-close").addEventListener("click",closeAnalyticsDrawer);
analyticsBackdrop.addEventListener("click",closeAnalyticsDrawer);
document.addEventListener("keydown",event=>{if(event.key==="Escape")closeAnalyticsDrawer();});
$("analytics-profile-settings").addEventListener("click",()=>location.assign("/settings/"));
$("analytics-profile-signout").addEventListener("click",async()=>{const {error}=await supabase.auth.signOut({scope:"local"});if(error){alert(error.message);return;}location.replace("/");});
const analyticsMailButton=$("analytics-mail-button"),analyticsMailPopover=$("analytics-mail-popover"),analyticsMailList=$("analytics-mail-list"),analyticsUnread=$("analytics-mail-unread");
async function refreshAnalyticsMail(markRead=false){
  try{
    const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"mail_list"}});if(error)throw error;if(data?.error)throw new Error(data.error);
    const notifications=data?.notifications||[];analyticsUnread.hidden=!notifications.some(item=>!item.read_at);analyticsMailList.replaceChildren();
    if(!notifications.length){const p=document.createElement("p");p.textContent="No new mails.";analyticsMailList.append(p);return;}
    const pending=[];
    for(const item of notifications){const card=document.createElement("article");card.className="analytics-mail-card"+(item.read_at?"":" unread");const title=document.createElement("strong");title.textContent=item.title||"Coolanas notification";const message=document.createElement("p");message.textContent=item.message||"";card.append(title,message);analyticsMailList.append(card);if(markRead&&!item.read_at)pending.push(supabase.functions.invoke("coolanas-files-b2",{body:{action:"mail_mark_read",notificationId:item.id}}));}
    if(pending.length){await Promise.allSettled(pending);await refreshAnalyticsMail(false);}
  }catch(error){analyticsMailList.replaceChildren();const p=document.createElement("p");p.textContent=error.message||"Could not load mail.";analyticsMailList.append(p);}
}
analyticsMailButton.addEventListener("click",()=>{const opening=analyticsMailPopover.hidden;analyticsMailPopover.hidden=!opening;analyticsMailButton.setAttribute("aria-expanded",String(opening));if(opening)refreshAnalyticsMail(true);});
$("analytics-mail-clear").addEventListener("click",async()=>{if(!confirm("Clear all mail notifications? This cannot be undone."))return;const {error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"mail_clear"}});if(error){alert(error.message);return;}refreshAnalyticsMail(false);});
document.addEventListener("click",event=>{if(!analyticsMailPopover.hidden&&!analyticsMailPopover.contains(event.target)&&!analyticsMailButton.contains(event.target)){analyticsMailPopover.hidden=true;analyticsMailButton.setAttribute("aria-expanded","false");}});
const initialAnalyticsMailLoad = refreshAnalyticsMail(false);setInterval(()=>refreshAnalyticsMail(false),30000);

function startCoolanasPresence(session){
  if(!session?.user)return;
  const send=async()=>{
    if(document.visibilityState!=="visible")return;
    const {error}=await supabase.rpc("coolanas_set_user_presence");
    if(error)console.warn("Could not update Coolanas presence:",error.message);
  };
  send().catch(console.warn);
  setInterval(()=>send().catch(console.warn),30000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")send().catch(console.warn);});
}

startCoolanasPresence(session);
void window.CoolanasTheme?.loadForSession(session).catch(error => console.warn("Remote appearance settings deferred:", error));
const accountKey = key => key + ":" + session.user.id;
const analyticsBucketCacheKey = accountKey("coolanas-analytics-bucket-cache-v1");
const hasAnalyticsStartupCache =
  localStorage.getItem(accountKey("coolanas-study-monthly-time-v1")) !== null &&
  localStorage.getItem(analyticsBucketCacheKey) !== null;
supabase.auth.onAuthStateChange((event, nextSession) => {
  if (event === "SIGNED_OUT") { location.replace("/"); return; }
  if ((nextSession?.user?.id || null) !== session.user.id) location.reload();
});
// Legacy unscoped pending records have no verifiable owner; never sync them.
localStorage.removeItem("coolanas-study-pending-analytics-v1");

for (const button of document.querySelectorAll(".topic"))
  button.addEventListener("click", () => {
    for (const item of document.querySelectorAll(".topic")) {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    }
    for (const section of document.querySelectorAll(".section"))
      section.classList.toggle("active", section.id === "section-" + button.dataset.section);
  });
for (const button of document.querySelectorAll(".study-view-button")) {
  button.addEventListener("click", () => {
    const view = button.dataset.studyView;
    for (const item of document.querySelectorAll(".study-view-button")) {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    }
    for (const panel of document.querySelectorAll(".period-view")) {
      const active = panel.id === "study-view-" + view;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    }
    renderPeriodSections();
  });
}
// Study-time totals and the monthly chart.
function formatDuration(ms) {
  const total = Math.floor(Math.max(0, ms) / 1000), h = Math.floor(total / 3600),
        m = Math.floor(total % 3600 / 60), s = total % 60;
  return [h, m, s].map(v => String(v).padStart(2, "0")).join(":");
}
function formatTotalDuration(ms) {
  const totalMinutes = Math.floor(Math.max(0, ms) / 60000), hours = Math.floor(totalMinutes / 60),
        minutes = totalMinutes % 60;
  return [hours, minutes].map(value => String(value).padStart(2, "0")).join(":");
}
function readTimerState() {
  try {
    const saved = JSON.parse(localStorage.getItem(accountKey("coolanas-study-stopwatch-v1")) || "null");
    if (saved && typeof saved.elapsed === "number")
      return {
        elapsed: Math.max(0, saved.elapsed),
        startedAt: Number.isFinite(saved.startedAt) ? saved.startedAt : null
      };
  } catch {
  }
  return {elapsed: 0, startedAt: null};
}
let cloudAnalyticsLoaded = false;
function currentMonthKey(date = new Date()) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
}
function readDailyTotals() {
  try {
    const value = JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-time-v1")) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function readDailySubjects() {
  try {
    const value = JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-subjects-v1")) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function defaultDailyPlan() {
  return {version:1,values:Array(24).fill(0),locked:false,updatedAt:null};
}
function defaultWeeklyPlan() {
  return {version:2,sessions:Array(7).fill(0),axisMax:5,sessionMinutes:60,updatedAt:null};
}
function normaliseDailyPlan(value) {
  if (!value || !Array.isArray(value.values) || value.values.length !== 24) return null;
  return {
    version:1,
    values:value.values.map(item => Math.max(0,Math.min(60,Math.round((Number(item)||0)/5)*5))),
    locked:value.locked === true,
    updatedAt:typeof value.updatedAt === "string" ? value.updatedAt : null
  };
}
function normaliseWeeklyPlan(value) {
  if (!value || !Array.isArray(value.sessions) || value.sessions.length !== 7) return null;
  const sessions=value.sessions.map(item=>Math.max(0,Math.min(30,Math.round(Number(item)||0))));
  const requestedMax=Math.max(1,Math.min(30,Math.round(Number(value.axisMax)||5)));
  return {
    version:2,
    sessions,
    axisMax:Math.max(requestedMax,...sessions,1),
    sessionMinutes:Math.max(1,Math.min(1440,Math.round(Number(value.sessionMinutes)||60))),
    updatedAt:typeof value.updatedAt === "string" ? value.updatedAt : null
  };
}
const dailyPlanCacheKey=accountKey("coolanas-study-daily-plan-v1");
const weeklyPlanCacheKey=accountKey("coolanas-study-weekly-plan-v1");
const dailyPlanVersionsKey=accountKey("coolanas-study-daily-plan-versions-v1");
const weeklyPlanVersionsKey=accountKey("coolanas-study-weekly-plan-versions-v1");
const dailySnapshotsKey=accountKey("coolanas-daily-congruency-history-v1");
const consistencySnapshotsKey=accountKey("coolanas-daily-consistency-history-v1");
function readPlanCache(key,normalise,fallback) {
  try { const saved=JSON.parse(localStorage.getItem(key)||"null");return normalise(saved)||fallback(); }
  catch { return fallback(); }
}
function readObjectCache(key) {
  try { const saved=JSON.parse(localStorage.getItem(key)||"{}");return saved&&typeof saved==="object"&&!Array.isArray(saved)?saved:{}; }
  catch { return {}; }
}
function readArrayCache(key) {
  try { const saved=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(saved)?saved:[]; }
  catch { return []; }
}
function completedSnapshotMap(value) {
  const cutoff=periodDateKey(new Date()),source=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
  return Object.fromEntries(Object.entries(source).filter(([date])=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&date<cutoff));
}
let dailyPlan=readPlanCache(dailyPlanCacheKey,normaliseDailyPlan,defaultDailyPlan);
let weeklyPlan=readPlanCache(weeklyPlanCacheKey,normaliseWeeklyPlan,defaultWeeklyPlan);
let dailyPlanVersions=readArrayCache(dailyPlanVersionsKey);
let weeklyPlanVersions=readArrayCache(weeklyPlanVersionsKey);
let dailyMinutes=readObjectCache(accountKey("coolanas-study-daily-minutes-v1"));
let dailyTimeZones=readObjectCache(accountKey("coolanas-study-daily-time-zones-v1"));
let dailyCongruencySnapshots=readObjectCache(dailySnapshotsKey);
let dailyConsistencySnapshots=readObjectCache(consistencySnapshotsKey);
let activeDailyDateKey=null;
function localDateFromKey(key) {
  const [year,month,day]=key.split("-").map(Number);
  return new Date(year,month-1,day);
}
function planVersionAt(versions,timestamp) {
  let selected=null;
  for(const version of versions) {
    if(Date.parse(version.effectiveAt)<=timestamp)selected=version;
    else break;
  }
  return selected;
}
function dailyPlanAt(timestamp) {
  if(dailyPlanVersions.length)return normaliseDailyPlan(planVersionAt(dailyPlanVersions,timestamp)?.plan)||defaultDailyPlan();
  return normaliseDailyPlan(readPlanCache(dailyPlanCacheKey,normaliseDailyPlan,defaultDailyPlan))||defaultDailyPlan();
}
function weeklyPlanAt(timestamp) {
  if(weeklyPlanVersions.length)return normaliseWeeklyPlan(planVersionAt(weeklyPlanVersions,timestamp)?.plan)||defaultWeeklyPlan();
  return normaliseWeeklyPlan(readPlanCache(weeklyPlanCacheKey,normaliseWeeklyPlan,defaultWeeklyPlan))||defaultWeeklyPlan();
}
function weeklyPlanForDate(date) {
  const start=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime();
  if(periodDateKey(date)===periodDateKey(new Date())) {
    const latest=weeklyPlanVersions[weeklyPlanVersions.length-1];
    return normaliseWeeklyPlan(latest?.plan)||normaliseWeeklyPlan(weeklyPlan)||defaultWeeklyPlan();
  }
  return weeklyPlanAt(start);
}
function latestWeeklyPlanForChart() {
  const latest=weeklyPlanVersions[weeklyPlanVersions.length-1];
  return normaliseWeeklyPlan(latest?.plan)||normaliseWeeklyPlan(weeklyPlan)||defaultWeeklyPlan();
}
function getDailyPlanHourlyValues(dateKey) {
  const date=localDateFromKey(dateKey);
  return Array.from({length:24},(_,hour)=>{
    let total=0;
    for(let minute=0;minute<60;minute++) {
      const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
      total+=Math.max(0,Number(dailyPlanAt(at).values[hour])||0);
    }
    return total/60;
  });
}
function activateDailyDatePlan(dateKey) {
  activeDailyDateKey=dateKey;
  const date=localDateFromKey(dateKey),todayKey=periodDateKey(new Date());
  const at=dateKey===todayKey?Date.now():date.getTime();
  dailyPlan=dailyPlanAt(at);
}
function cachePlansLocally() {
  localStorage.setItem(dailyPlanCacheKey,JSON.stringify(dailyPlan));
  localStorage.setItem(weeklyPlanCacheKey,JSON.stringify(weeklyPlan));
  localStorage.setItem(dailyPlanVersionsKey,JSON.stringify(dailyPlanVersions));
  localStorage.setItem(weeklyPlanVersionsKey,JSON.stringify(weeklyPlanVersions));
  localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
  localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
}
function getCurrentMonthTotal() {
  const month = currentMonthKey(), totals = readMonthlyTotals();
  let total = Math.max(0, Number(totals[month]) || 0);
  const state = readTimerState();
  if (state.startedAt) {
    const now = Date.now();
    let cursor = state.startedAt;
    while (cursor < now) {
      const date = new Date(cursor),
            next = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime(),
            end = Math.min(now, next);
      if (currentMonthKey(date) === month) total += end - cursor;
      cursor = end;
    }
  }
  return total;
}
function renderTimer() {
}
let cloudAnalyticsLoadPromise = null;
function readLocalAnalyticsSnapshot() {
  const readObject = key => {
    try {
      const value = JSON.parse(localStorage.getItem(accountKey(key)) || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  };
  return {
    daily:readDailyTotals(),
    dailySubjects:readDailySubjects(),
    dailyHours:readObject("coolanas-study-daily-hours-v1"),
    dailyMinutes:readObject("coolanas-study-daily-minutes-v1"),
    dailyTimeZones:readObject("coolanas-study-daily-time-zones-v1"),
    dailyCongruencySnapshots:completedSnapshotMap(readDailyCongruencyHistory()),
    dailyConsistencySnapshots:completedSnapshotMap(readObject("coolanas-daily-consistency-history-v1")),
    currentDate:periodDateKey(new Date()),
    dailyPlan,
    weeklyPlan
  };
}
function readPendingAnalytics() {
  try {
    const value = JSON.parse(localStorage.getItem(accountKey("coolanas-study-pending-analytics-v1")) || "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function setAnalyticsSyncStatus(message, state = "idle", title = "") {
  const status = $("analytics-sync-status");
  if (!status) return;
  status.textContent = message;
  status.dataset.state = state;
  status.title = title || message;
}
async function loadCloudAnalytics() {
  if (cloudAnalyticsLoadPromise) return cloudAnalyticsLoadPromise;
  cloudAnalyticsLoadPromise = (async () => {
    const pendingKey = accountKey("coolanas-study-pending-analytics-v1");
    const migrationKey = accountKey("coolanas-analytics-cloud-reconciled-v1");
    let pending = readPendingAnalytics();
    let snapshotPending = localStorage.getItem(migrationKey) !== "1";
    try {
      // Pending writes are best-effort: a temporary write-lock collision must
      // never prevent the read of already-saved account analytics.
      try {
        while (pending.length || snapshotPending) {
          const batch = pending.slice(0,100);
          const payload = {action:"analytics_sync",records:batch};
          if (snapshotPending) payload.snapshot = readLocalAnalyticsSnapshot();
          const {data,error} = await supabase.functions.invoke("coolanas-files-b2",{body:payload});
          if (error || data?.error)
            throw new Error(data?.error || error?.message || "Could not sync pending analytics.");
          const sentIds = new Set(batch.map(record => record.eventId));
          const latestPending = readPendingAnalytics();
          localStorage.setItem(pendingKey,JSON.stringify(latestPending.filter(record => !sentIds.has(record.eventId))));
          if (snapshotPending) {
            localStorage.setItem(migrationKey,"1");
            snapshotPending = false;
          }
          pending = readPendingAnalytics();
        }
      } catch (syncError) {
        console.warn("Pending analytics write deferred; continuing to load saved cloud data:",syncError);
        setTimeout(() => { if (!cloudAnalyticsLoadPromise) void loadCloudAnalytics(); },5000);
      }

      let data = null, readError = null;
      for (let attempt=0;attempt<3;attempt++) {
        const result = await supabase.functions.invoke("coolanas-files-b2", {
          body:{action:"analytics_get"}
        });
        data = result.data;
        readError = result.error;
        if (!readError && !data?.error) break;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve,500*(attempt+1)));
      }
      if (readError || data?.error)
        throw new Error(data?.error || readError?.message || "Could not fetch cloud analytics.");
      // The account JSON document on the server is authoritative for live reads.
      // Backblaze stats/analytics.json is the durable JSON-file mirror; browser
      // storage is only a retry queue and a cache of the last server response.
      const daily = data.daily && typeof data.daily === "object" && !Array.isArray(data.daily) ? data.daily : {};
      const dailySubjects = data.dailySubjects && typeof data.dailySubjects === "object" &&
        !Array.isArray(data.dailySubjects) ? data.dailySubjects : {};
      const dailyHours = data.dailyHours && typeof data.dailyHours === "object" &&
        !Array.isArray(data.dailyHours) ? data.dailyHours : {};
      dailyMinutes=data.dailyMinutes&&typeof data.dailyMinutes==="object"&&!Array.isArray(data.dailyMinutes)?data.dailyMinutes:{};
      dailyTimeZones=data.dailyTimeZones&&typeof data.dailyTimeZones==="object"&&!Array.isArray(data.dailyTimeZones)?data.dailyTimeZones:{};
      dailyPlanVersions=Array.isArray(data.dailyPlanVersions)?data.dailyPlanVersions:dailyPlanVersions;
      weeklyPlanVersions=Array.isArray(data.weeklyPlanVersions)?data.weeklyPlanVersions:weeklyPlanVersions;
      const localCongruency=completedSnapshotMap(readObjectCache(dailySnapshotsKey));
      const localConsistency=completedSnapshotMap(readObjectCache(consistencySnapshotsKey));
      const remoteCongruency=completedSnapshotMap(data.dailyCongruencySnapshots);
      const remoteConsistency=completedSnapshotMap(data.dailyConsistencySnapshots);
      const hasLocalOnlySnapshots=Object.keys(localCongruency).some(key=>!remoteCongruency[key])||
        Object.keys(localConsistency).some(key=>!remoteConsistency[key]);
      dailyCongruencySnapshots={...localCongruency,...remoteCongruency};
      dailyConsistencySnapshots={...localConsistency,...remoteConsistency};
      if(!dailyPlanVersions.length&&normaliseDailyPlan(data.dailyPlan))dailyPlan=normaliseDailyPlan(data.dailyPlan);
      else dailyPlan=dailyPlanAt(Date.now());
      if(!weeklyPlanVersions.length&&normaliseWeeklyPlan(data.weeklyPlan))weeklyPlan=normaliseWeeklyPlan(data.weeklyPlan);
      else weeklyPlan=weeklyPlanAt(Date.now());
      localStorage.setItem(accountKey("coolanas-study-daily-time-v1"),JSON.stringify(daily));
      localStorage.setItem(accountKey("coolanas-study-daily-subjects-v1"),JSON.stringify(dailySubjects));
      localStorage.setItem(accountKey("coolanas-study-daily-hours-v1"),JSON.stringify(dailyHours));
      localStorage.setItem(accountKey("coolanas-study-daily-minutes-v1"),JSON.stringify(dailyMinutes));
      localStorage.setItem(accountKey("coolanas-study-daily-time-zones-v1"),JSON.stringify(dailyTimeZones));
      cachePlansLocally();
      const monthly = {};
      for (const [date,duration] of Object.entries(daily)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          const key = date.slice(0,7);
          monthly[key] = (Number(monthly[key]) || 0) + Math.max(0,Number(duration) || 0);
        }
      }
      localStorage.setItem(accountKey("coolanas-study-monthly-time-v1"),JSON.stringify(monthly));
      cloudAnalyticsLoaded = true;
      if(hasLocalOnlySnapshots)queueSnapshotSync();
      finalizeHistoricalSnapshots();
      if (data.legacyImportPending === true) {
        setAnalyticsSyncStatus(
          "Cloud sync active · restoring JSON archive",
          "success",
          "Live analytics are syncing to your account. The legacy Backblaze JSON archive will be imported when its download cap allows."
        );
      } else if (data.mirrorPending === true) {
        setAnalyticsSyncStatus(
          "Cloud sync active · JSON mirror retrying",
          "success",
          "Analytics are safely synced to your account. The Backblaze JSON mirror will retry automatically."
        );
      } else {
        setAnalyticsSyncStatus("Cloud sync active","success","Last successful account sync: " + new Date().toLocaleString());
      }
      renderTimer();
      renderMonthlyChart();
      renderPeriodSections();
      if (selectedCalendarDate) {
        const selectedKey=calendarDateKey(selectedCalendarDate);
        const totals=readDailyTotals(),subjects=readDailySubjects();
        const entries=Object.entries(subjects[selectedKey]||{}).sort((a,b)=>Number(b[1])-Number(a[1]));
        activateDailyDatePlan(selectedKey);
        renderSelectedDayOverview(selectedKey,Number(totals[selectedKey])||0,entries);
      }
    } catch (error) {
      setAnalyticsSyncStatus("Cloud sync unavailable · showing last saved data","error",error?.message || "Cloud analytics sync failed.");
      console.warn("Could not load/sync saved account analytics:",error);
    }
  })().finally(() => { cloudAnalyticsLoadPromise = null; });
  return cloudAnalyticsLoadPromise;
}
function readMonthlyTotals() {
  try {
    const value = JSON.parse(localStorage.getItem(accountKey("coolanas-study-monthly-time-v1")) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? {...value} : {};
  } catch {
    return {};
  }
}
function addIntervalToTotals(totals, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
  let cursor = start;
  while (cursor < end) {
    const date = new Date(cursor),
          next = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime(),
          segmentEnd = Math.min(end, next),
          key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");

    totals[key] = (Number(totals[key]) || 0) + (segmentEnd - cursor);
    cursor = segmentEnd;
  }
}
function renderStudyHeatmap(totals, now) {
  const grid = $("study-heatmap-grid"), months = $("study-heatmap-months"),
        scroller = $("study-heatmap-scroll");
  if (!grid || !months || !scroller) return;
  grid.replaceChildren();
  months.replaceChildren();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()),
        end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
        start = new Date(today.getFullYear(), 0, 1),
        firstWeekdayOffset = (start.getDay() + 6) % 7;
  const dates = [];
  for (let cursor = new Date(start); cursor < end; cursor.setDate(cursor.getDate() + 1)) dates.push(new Date(cursor));
  const maxDay = Math.max(1, ...dates.map(date => {
    const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") +
        "-" + String(date.getDate()).padStart(2, "0");
    return Math.max(0, Number(totals[key]) || 0);
  }));
  const weekCount = Math.ceil((dates.length + firstWeekdayOffset) / 7);
  grid.style.gridTemplateColumns = "repeat(" + weekCount + ", 14px)";
  months.style.gridTemplateColumns = "repeat(" + weekCount + ", 14px)";
  const monthSeen = new Set();
  dates.forEach((date, index) => {
    const week = Math.floor((index + firstWeekdayOffset) / 7), weekday = (date.getDay() + 6) % 7,
          key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") +
        "-" + String(date.getDate()).padStart(2, "0");
    const monthKey = date.getFullYear() + "-" + date.getMonth();
    if ((date.getDate() === 1 || index === 0) && !monthSeen.has(monthKey)) {
      monthSeen.add(monthKey);
      const label = document.createElement("span");
      label.className = "study-heatmap-month";
      label.style.gridColumn = String(week + 1);
      label.textContent = date.toLocaleDateString(undefined, {month:"short"});
      months.append(label);
    }
    const amount = Math.max(0, Number(totals[key]) || 0);
    let level = 0;
    if (amount > 0) level = amount <= maxDay * 0.25 ? 1 : amount <= maxDay * 0.5 ? 2 : amount <= maxDay * 0.75 ? 3 : 4;
    const cell = document.createElement("span");
    cell.className = "study-heatmap-cell";
    cell.dataset.level = String(level);
    cell.tabIndex = 0;
    cell.setAttribute("role", "img");
    const readable = date.toLocaleDateString(undefined, {weekday:"long",day:"numeric",month:"long",year:"numeric"});
    const minutes = Math.floor(amount / 60000);
    const time = minutes >= 60 ? Math.floor(minutes / 60) + "h " + minutes % 60 + "m" : minutes + "m";
    cell.setAttribute("aria-label", readable + ": " + time + " studied");
    cell.title = readable + " · " + time;
    cell.style.gridColumn = String(week + 1);
    cell.style.gridRow = String(weekday + 1);
    grid.append(cell);
  });
  if (!scroller.dataset.initialized) {
    scroller.dataset.initialized = "true";
    requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });
  }
}
function formatDistributionDuration(ms) {
  const minutes=Math.ceil(Math.max(0,Number(ms)||0)/60000);
  const hours=Math.floor(minutes/60), remainder=minutes%60;
  return hours ? hours+"h "+remainder+"min" : minutes+"min";
}
function distributionShade(hex, amount) {
  const value=String(hex||"").trim();
  if(!/^#[0-9a-f]{6}$/i.test(value))return value;
  const channels=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
  return "#"+channels.map(channel=>{
    const target=amount<0?0:255, factor=Math.abs(amount);
    return Math.round(channel+(target-channel)*factor).toString(16).padStart(2,"0");
  }).join("");
}
function showDistributionTooltip(event, subject, duration) {
  let tooltip=$("subject-distribution-tooltip");
  if(!tooltip){
    tooltip=document.createElement("div");
    tooltip.id="subject-distribution-tooltip";
    tooltip.className="subject-distribution-tooltip";
    tooltip.setAttribute("role","tooltip");
    document.body.append(tooltip);
  }
  tooltip.textContent=subject+"\n"+formatDistributionDuration(duration);
  tooltip.hidden=false;
  const width=tooltip.offsetWidth,height=tooltip.offsetHeight;
  tooltip.style.left=Math.max(8,Math.min(window.innerWidth-width-8,event.clientX-width/2))+"px";
  tooltip.style.top=Math.max(8,event.clientY-height-12)+"px";
}
function hideDistributionTooltip() {
  const tooltip=$("subject-distribution-tooltip");
  if(tooltip)tooltip.hidden=true;
}
function renderSubjectDistribution(subjectsByDay, monthPrefix, year, month, options = {}) {
  const svg=$(options.svgId || "subject-distribution-chart"),
        legend=$(options.legendId || "subject-distribution-legend"),
        monthLabel=$(options.labelId || "subject-distribution-month");
  if(!svg||!legend||!monthLabel)return;
  svg.replaceChildren(); legend.replaceChildren();
  monthLabel.textContent=options.label || new Date(year,month,1).toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const totals=new Map();
  for(const [date,entries] of Object.entries(subjectsByDay||{})){
    if((options.exactDate ? date!==monthPrefix : !date.startsWith(monthPrefix))||!entries||typeof entries!=="object")continue;
    for(const [subject,duration] of Object.entries(entries)){
      const amount=Math.max(0,Number(duration)||0);
      if(amount)totals.set(subject,(totals.get(subject)||0)+amount);
    }
  }
  const entries=[...totals.entries()].sort((a,b)=>b[1]-a[1]);
  const total=entries.reduce((sum,entry)=>sum+entry[1],0), ns="http://www.w3.org/2000/svg";
  const make=(tag,attrs,parent=svg)=>{const node=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));parent.append(node);return node;};
  const palette=["#8fc36a","#39a99a","#e28d83","#e9a443","#8580c9","#54a5d8","#e76b50","#b37be0","#6b9d91","#c5a05c"];
  if(!options.svgId){
    svg.setAttribute("viewBox","0 0 220 220");
    svg.setAttribute("preserveAspectRatio","xMidYMid meet");
    svg.append(make("circle",{cx:110,cy:110,r:72,fill:"none",stroke:"var(--subject-donut-track,#eceff1)","stroke-width":22}));
    if(!total){
      const empty=make("text",{x:110,y:106,"text-anchor":"middle","class":"subject-donut-empty"});empty.textContent="No study data";
      const sub=make("text",{x:110,y:122,"text-anchor":"middle","class":"subject-donut-empty"});sub.textContent=options.emptyLabel || "this month";
      return;
    }
    const circumference=2*Math.PI*72,gap=2,usedColours=new Map();
    let offset=0;
    entries.forEach(([subject,duration],index)=>{
      const fraction=duration/total,baseColour=calendarSubjectColours[subject]||palette[index%palette.length];
      const key=baseColour.toLowerCase(),shadeIndex=usedColours.get(key)||0;
      usedColours.set(key,shadeIndex+1);
      const colour=shadeIndex===0?baseColour:distributionShade(baseColour,shadeIndex%2===1?-0.24:0.22);
      const segmentLength=Math.max(0,fraction*circumference-gap);
      const ring=make("circle",{cx:110,cy:110,r:72,fill:"none",stroke:colour,"stroke-width":22,
        "stroke-dasharray":segmentLength+" "+(circumference-segmentLength),"stroke-dashoffset":-offset,
        transform:"rotate(-90 110 110)","stroke-linecap":"butt",
        "aria-label":subject+": "+(fraction*100).toFixed(1)+" percent"});
      ring.addEventListener("pointerenter",event=>showDistributionTooltip(event,subject,duration));
      ring.addEventListener("pointermove",event=>showDistributionTooltip(event,subject,duration));
      ring.addEventListener("pointerleave",hideDistributionTooltip);
      offset+=fraction*circumference;
      const item=document.createElement("div");item.className="subject-distribution-item";
      const swatch=document.createElement("span");swatch.className="subject-distribution-swatch";swatch.style.backgroundColor=colour;
      const name=document.createElement("span");name.className="subject-distribution-name";name.textContent=subject;
      const time=document.createElement("strong");time.textContent=formatDistributionDuration(duration);
      const share=document.createElement("small");share.textContent=(fraction*100).toFixed(1)+"%";
      item.append(swatch,name,time,share);
      item.addEventListener("pointerenter",event=>showDistributionTooltip(event,subject,duration));
      item.addEventListener("pointermove",event=>showDistributionTooltip(event,subject,duration));
      item.addEventListener("pointerleave",hideDistributionTooltip);
      legend.append(item);
    });
    return;
  }
  svg.setAttribute("viewBox","0 0 560 390");
  svg.setAttribute("preserveAspectRatio","xMidYMid meet");
  svg.append(make("circle",{cx:280,cy:195,r:78,fill:"none",stroke:"var(--subject-donut-track,#eceff1)","stroke-width":24}));
  if(!total){
    const empty=make("text",{x:280,y:190,"text-anchor":"middle","class":"subject-donut-empty"});empty.textContent="No study data";
    const sub=make("text",{x:280,y:210,"text-anchor":"middle","class":"subject-donut-empty"});sub.textContent=options.emptyLabel || "this month";
    return;
  }
  const circumference=2*Math.PI*78,gap=4;
  const usedColours=new Map(), callouts=[];
  let offset=0;
  entries.forEach(([subject,duration],index)=>{
    const fraction=duration/total,baseColour=calendarSubjectColours[subject]||palette[index%palette.length];
    const key=baseColour.toLowerCase(),shadeIndex=usedColours.get(key)||0;
    usedColours.set(key,shadeIndex+1);
    const colour=shadeIndex===0?baseColour:distributionShade(baseColour,shadeIndex%2===1?-0.24:0.22);
    const segmentLength=Math.max(0,fraction*circumference-gap),midAngle=(-90+(offset+fraction*circumference/2)/circumference*360)*Math.PI/180;
    const ring=make("circle",{cx:280,cy:195,r:78,fill:"none",stroke:colour,"stroke-width":24,
      "stroke-dasharray":segmentLength+" "+(circumference-segmentLength),"stroke-dashoffset":-offset,
      transform:"rotate(-90 280 195)","stroke-linecap":"butt","aria-label":subject+": "+(fraction*100).toFixed(1)+" percent"});
    ring.addEventListener("pointerenter",event=>showDistributionTooltip(event,subject,duration));
    ring.addEventListener("pointermove",event=>showDistributionTooltip(event,subject,duration));
    ring.addEventListener("pointerleave",hideDistributionTooltip);
    const x1=280+Math.cos(midAngle)*92,y1=195+Math.sin(midAngle)*92,
          x2=280+Math.cos(midAngle)*132,y2=195+Math.sin(midAngle)*132,
          topSlice=Math.sin(midAngle)<-0.72;
    callouts.push({subject,duration,colour,x1,y1,x2,y2,x3:x2,rightSide:Math.cos(midAngle)>=0,topSlice});
    offset+=fraction*circumference;
  });
  // Tiny slices near 12 o'clock cluster together; alternate their callouts left/right.
  const topItems=callouts.filter(item=>item.topSlice).sort((a,b)=>a.x1-b.x1);
  topItems.forEach((item,index)=>{
    item.rightSide=index%2===1;
    item.x3=item.x2+(item.rightSide?62:-62);
  });
  // Keep the remaining labels on their natural side and spread labels vertically.
  for(const side of [false,true]){
    const sideItems=callouts.filter(item=>item.rightSide===side).sort((a,b)=>a.y2-b.y2);
    const minY=35,maxY=355,separation=48;
    sideItems.forEach((item,index)=>{item.labelY=Math.max(minY,Math.min(maxY,item.y2));if(index)item.labelY=Math.max(item.labelY,sideItems[index-1].labelY+separation);});
    if(sideItems.length&&sideItems[sideItems.length-1].labelY>maxY){
      const shift=sideItems[sideItems.length-1].labelY-maxY;
      sideItems.forEach(item=>item.labelY-=shift);
    }
  }
  callouts.forEach(item=>{
    const {x1,y1,x2,y2,x3,rightSide,labelY,subject,duration,colour}=item;
    make("path",{d:"M "+x1+" "+y1+" L "+x2+" "+y2+" L "+x3+" "+labelY,fill:"none",stroke:colour,"stroke-width":1.5,"stroke-linecap":"round","stroke-linejoin":"round"});
    const labelX=x3+(rightSide?5:-5),anchor=rightSide?"start":"end";
    const group=make("g",{"class":"subject-donut-callout"});
    const name=make("text",{x:labelX,y:labelY-3,"text-anchor":anchor,"class":"subject-donut-callout-name"},group);
    name.textContent=subject;
    const time=make("text",{x:labelX,y:labelY+13,"text-anchor":anchor,"class":"subject-donut-callout-time"},group);
    time.textContent=formatDistributionDuration(duration);
    group.addEventListener("pointerenter",event=>showDistributionTooltip(event,subject,duration));
    group.addEventListener("pointermove",event=>showDistributionTooltip(event,subject,duration));
    group.addEventListener("pointerleave",hideDistributionTooltip);
  });
}
function renderMonthlyConsistency(year,month,totals) {
  const daysInMonth=new Date(year,month+1,0).getDate(),scores=[];
  for(let day=1;day<=daysInMonth;day++) {
    const key=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
    const entry=dailyConsistencySnapshots[key];
    if(entry&&Number.isFinite(Number(entry.score)))scores.push(Number(entry.score));
  }
  return scores.length?Math.round(scores.reduce((sum,value)=>sum+value,0)/scores.length)+"%":"0%";
}
function renderMonthlyChart() {
  const dailyKey = accountKey("coolanas-study-daily-time-v1");
  let totals = {}, subjectsByDay = {};
  try {
    totals = JSON.parse(localStorage.getItem(dailyKey) || "{}") || {};
  } catch {
  }
  try {
    subjectsByDay =
        JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-subjects-v1")) || "{}") || {};
  } catch {
  }
  const tooltip = $("chart-tooltip"), state = readTimerState(), now = new Date(),
        year = now.getFullYear(), month = now.getMonth(),
        days = new Date(year, month + 1, 0).getDate(),
        monthPrefix = year + "-" + String(month + 1).padStart(2, "0") + "-";
  if (state.startedAt) {
    let cursor = state.startedAt;
    const end = Date.now();
    while (cursor < end) {
      const date = new Date(cursor),
            next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime(),
            segmentEnd = Math.min(end, next),
            key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
          String(date.getDate()).padStart(2, "0");

      totals[key] = (Number(totals[key]) || 0) + (segmentEnd - cursor);
      cursor = segmentEnd;
    }
  }
  const values = Array.from(
      {length: days},
      (_, index) =>
          Math.max(0, Number(totals[monthPrefix + String(index + 1).padStart(2, "0")]) || 0));
  renderStudyHeatmap(totals, now);
  const monthlyTotal=values.reduce((sum,value)=>sum+value,0);
  const studiedDays=values.filter(value=>value>0).length;
  const dailyAverage=monthlyTotal/days;
  const bestValue=Math.max(0,...values);
  const bestIndex=values.indexOf(bestValue);
  const overviewTotal=$("monthly-overview-total");
  const overviewDays=$("monthly-overview-days");
  const overviewAverage=$("monthly-overview-average");
  const overviewBest=$("monthly-overview-best");
  if(overviewTotal)overviewTotal.textContent=formatCalendarTime(monthlyTotal);
  if(overviewDays)overviewDays.textContent=studiedDays+" / "+days;
  if(overviewAverage)overviewAverage.textContent=formatCalendarTime(dailyAverage);
  if(overviewBest){
    overviewBest.textContent=bestValue>0 ? formatCalendarTime(bestValue) : "—";
  }
  const consistencyNode=$("monthly-overview-consistency");
  if(consistencyNode)consistencyNode.textContent=renderMonthlyConsistency(year,month,totals);
  const congruencyNode=$("monthly-overview-congruency");
  if(congruencyNode) {
    const monthlyCongruency=getMonthlyCongruency(year,month,totals);
    congruencyNode.textContent=monthlyCongruency?monthlyCongruency.value:"—";
    congruencyNode.title=monthlyCongruency
      ? "Mean of "+monthlyCongruency.count+" worked day"+(monthlyCongruency.count===1?"":"s")+" with a saved daily congruency score."
      : "Daily congruency history will accumulate as daily plans are scored.";
  }
  const svg = $("monthly-time-chart");
  svg.replaceChildren();
  const ns = "http://www.w3.org/2000/svg", width = 760, height = 280, left = 48, right = 16,
        top = 16, bottom = 38, plotHeight = height - top - bottom, plotWidth = width - left - right,
        maxHours = Math.max(0, ...values) / 3600000,
        scaleHours = Math.max(1, Math.floor(maxHours) + 1), scale = scaleHours * 3600000;
  const make = (tag, attrs) => {
    const el = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
    return el;
  };
  for (let step = 0; step <= scaleHours; step++) {
    const y = top + plotHeight - (step / scaleHours) * plotHeight,
          label = make(
              "text", {x: left - 10, y: y + 4, "text-anchor": "end", "class": "chart-axis-label"});
    label.textContent = step + "h";
    svg.append(label);
  }
  svg.append(
      make("line", {x1: left, y1: top, x2: left, y2: top + plotHeight, "class": "chart-axis-line"}),
      make("line", {
        x1: left,
        y1: top + plotHeight,
        x2: width - right,
        y2: top + plotHeight,
        "class": "chart-axis-line"
      }));
  const points = values.map((value, index) => ({
                              x: left + (days === 1 ? 0 : index / (days - 1) * plotWidth),
                              y: top + plotHeight - value / scale * plotHeight,
                              value
                            }));
  const pathData =
            points.map((point, index) => (index ? "L" : "M") + point.x + " " + point.y).join(" "),
        areaData = pathData + " L " + points[points.length - 1].x + " " + (top + plotHeight) +
      " L " + points[0].x + " " + (top + plotHeight) + " Z";
  svg.append(
      make("path", {d: areaData, "class": "chart-area"}),
      make("path", {d: pathData, "class": "chart-line"}));
  const labelStep = days > 24 ? 2 : 1;
  for (let index = 0; index < days; index++) {
    const point = points[index];
    if ((index + 1) % labelStep === 0 || index === 0 || index === days - 1) {
      const label = make(
          "text",
          {x: point.x, y: height - 10, "text-anchor": "middle", "class": "chart-axis-label"});
      label.textContent = String(index + 1);
      svg.append(label);
    }
    const dateKey = monthPrefix + String(index + 1).padStart(2, "0"),
          daySubjects = subjectsByDay[dateKey] && typeof subjectsByDay[dateKey] === "object" ?
        subjectsByDay[dateKey] :
        {},
          dot = make("circle", {
            cx: point.x,
            cy: point.y,
            r: 4.5,
            "class": "chart-point",
            "data-day": String(index + 1),
            "tabindex": "0",
            "role": "img",
            "aria-label": dateKey + ", " + formatDuration(point.value)
          }),
          title = make("title", {});
    title.textContent = (index + 1) + ": " + formatDuration(point.value);
    dot.append(title);
    const showTooltip = (clientX, clientY) => {
      tooltip.replaceChildren();
      const heading = document.createElement("div");
      heading.className = "chart-tooltip-date";
      heading.textContent =
          new Date(year, month, index + 1)
              .toLocaleDateString(
                  undefined, {weekday: "short", day: "numeric", month: "long", year: "numeric"});
      tooltip.append(heading);
      const total = document.createElement("div");
      total.className = "chart-tooltip-total";
      total.textContent = "Total studied: " + formatDuration(point.value);
      tooltip.append(total);
      const entries = Object.entries(daySubjects)
                          .filter(([, duration]) => Number(duration) > 0)
                          .sort((left, right) => Number(right[1]) - Number(left[1]));
      if (entries.length) {
        for (const [subject, duration] of entries) {
          const row = document.createElement("div");
          row.className = "chart-tooltip-subject";
          const name = document.createElement("span"), time = document.createElement("span");
          name.textContent = subject;
          time.textContent = formatDuration(Number(duration));
          row.append(name, time);
          tooltip.append(row);
        }
      } else {
        const empty = document.createElement("div");
        empty.className = "chart-tooltip-empty";
        empty.textContent = "No subject breakdown recorded";
        tooltip.append(empty);
      }
      tooltip.classList.add("visible");
      const offset = 14, box = tooltip.getBoundingClientRect();
      tooltip.style.left = Math.min(clientX + offset, window.innerWidth - box.width - 8) + "px";
      tooltip.style.top =
          Math.max(8, Math.min(clientY + offset, window.innerHeight - box.height - 8)) + "px";
    };
    dot.addEventListener("pointerenter", event => showTooltip(event.clientX, event.clientY));
    dot.addEventListener("pointermove", event => showTooltip(event.clientX, event.clientY));
    dot.addEventListener("pointerleave", () => tooltip.classList.remove("visible"));
    dot.addEventListener("focus", () => {
      const rect = dot.getBoundingClientRect();
      showTooltip(rect.left + rect.width / 2, rect.top + rect.height / 2);
    });
    dot.addEventListener("blur", () => tooltip.classList.remove("visible"));
    svg.append(dot);
    if (index < days - 1) {
      const halfX = (point.x + points[index + 1].x) / 2;
      svg.append(
          make("circle", {cx: halfX, cy: top + plotHeight, r: 1.8, "class": "chart-axis-dot"}));
    }
  }
}
// Daily and weekly analytics sections. Calendar code remains available but its UI is hidden.
function periodDateKey(date) {
  return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function getDailyPeriodData() {
  const daily=readDailyTotals(),subjects=readDailySubjects(),now=new Date();
  const todayKey=periodDateKey(now);
  let total=Math.max(0,Number(daily[todayKey])||0);
  const timer=readTimerState();
  if(timer.startedAt) {
    const start=Math.max(timer.startedAt,new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime());
    if(start<Date.now())total+=Date.now()-start;
  }
  const subjectEntries=Object.entries(subjects[todayKey]||{}).filter(([,ms])=>Number(ms)>0).sort((a,b)=>Number(b[1])-Number(a[1]));
  return {now,todayKey,total,subjectEntries};
}
function getWeeklyPeriodData() {
  const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const mondayOffset=(today.getDay()+6)%7,start=new Date(today);start.setDate(today.getDate()-mondayOffset);
  const daily=readDailyTotals(),subjects=readDailySubjects(),timer=readTimerState(),days=[];
  for(let index=0;index<7;index++) {
    const date=new Date(start);date.setDate(start.getDate()+index);
    const key=periodDateKey(date);let total=Math.max(0,Number(daily[key])||0);
    if(timer.startedAt) {
      const dayStart=date.getTime(),dayEnd=dayStart+86400000;
      total+=Math.max(0,Math.min(Date.now(),dayEnd)-Math.max(timer.startedAt,dayStart));
    }
    days.push({date,key,total});
  }
  const elapsedDays=Math.min(7,mondayOffset+1);
  const end=new Date(start);end.setDate(start.getDate()+6);
  const combined={};
  for(const day of days)for(const [name,ms] of Object.entries(subjects[day.key]||{}))combined[name]=(combined[name]||0)+Math.max(0,Number(ms)||0);
  return {now,start,end,days,elapsedDays,weekTotal:days.reduce((sum,day)=>sum+day.total,0),subjectEntries:Object.entries(combined).sort((a,b)=>b[1]-a[1])};
}
function createAnalyticsSvgNode(tag,attributes={},parent=null) {
  const element=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [key,value] of Object.entries(attributes))element.setAttribute(key,String(value));
  if(parent)parent.append(element);
  return element;
}
function appendPeriodSubjectPie(container,entries,showStatConnectors=false) {
  container.replaceChildren();
  const usable=entries.filter(([,value])=>Number(value)>0);
  if(!usable.length) {
    const empty=document.createElement("p");empty.className="empty";empty.textContent="No subject time recorded for this period.";
    container.append(empty);return;
  }
  const total=usable.reduce((sum,[,value])=>sum+Math.max(0,Number(value)||0),0);
  const layout=document.createElement("div");layout.className="period-pie-layout"+(showStatConnectors?" period-pie-layout-connected":"");
  const svg=createAnalyticsSvgNode("svg",{viewBox:"0 0 220 220",role:"img","aria-label":"Subject study time distribution"});
  const palette=["#397fe0","#e8bd5b","#ad8bce","#56ad91","#e58b76","#65a8c7","#9aa4b2","#c27c9c"];
  let angle=-Math.PI/2;
  usable.forEach(([name,duration],index)=>{
    const fraction=Math.max(0,Number(duration)||0)/total;
    const next=angle+fraction*Math.PI*2;
    const color=calendarSubjectColours[name]||palette[index%palette.length];
    if(usable.length===1) {
      createAnalyticsSvgNode("circle",{cx:110,cy:110,r:91,fill:color},svg);
    } else {
      const sx=110+91*Math.cos(angle),sy=110+91*Math.sin(angle);
      const ex=110+91*Math.cos(next),ey=110+91*Math.sin(next);
      const large=fraction>.5?1:0;
      const d="M 110 110 L "+sx.toFixed(2)+" "+sy.toFixed(2)+" A 91 91 0 "+large+" 1 "+ex.toFixed(2)+" "+ey.toFixed(2)+" Z";
      createAnalyticsSvgNode("path",{d,fill:color,"stroke":"var(--panel-background,#fff)","stroke-width":1.5},svg);
    }
    angle=next;
  });
  const legend=document.createElement("div");legend.className="period-pie-legend";
  usable.forEach(([name,duration],index)=>{
    const row=document.createElement("div");row.className="period-pie-item";
    const swatch=document.createElement("span");swatch.className="period-pie-swatch";
    swatch.style.backgroundColor=calendarSubjectColours[name]||palette[index%palette.length];
    const details=document.createElement("div");details.className="period-pie-details";
    const title=document.createElement("strong");title.textContent=name;
    const meta=document.createElement("span");meta.textContent=formatSubjectTime(Number(duration)||0)+" · "+Math.round((Number(duration)||0)/total*100)+"%";
    if(showStatConnectors){const connector=document.createElement("i");connector.className="period-pie-connector";details.append(title,connector,meta);}
    else details.append(title,meta);
    row.append(swatch,details);legend.append(row);
  });
  layout.append(svg,legend);container.append(layout);
}

const dailyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48,maxMinutes:60};
const weeklyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48};
let weeklyPlanPreview=null;
function dailyGraphSelection(event) {
  const svg=$("daily-plan-chart"),rect=svg.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  const x=(event.clientX-rect.left)/rect.width*dailyGraph.width;
  const y=(event.clientY-rect.top)/rect.height*dailyGraph.height;
  const plotWidth=dailyGraph.width-dailyGraph.left-dailyGraph.right;
  const slot=plotWidth/24;
  if(x<dailyGraph.left||x>dailyGraph.width-dailyGraph.right)return null;
  const hour=Math.max(0,Math.min(23,Math.floor((x-dailyGraph.left)/slot)));
  const plotHeight=dailyGraph.height-dailyGraph.top-dailyGraph.bottom;
  const ratio=1-Math.max(0,Math.min(1,(y-dailyGraph.top)/plotHeight));
  const minutes=Math.max(0,Math.min(60,Math.round(ratio*60/5)*5));
  return {index:hour,minutes};
}
function renderDailyPlanGraph() {
  const svg=$("daily-plan-chart");if(!svg)return;
  const {width,height,left,right,top,bottom,maxMinutes}=dailyGraph;
  const plotWidth=width-left-right,plotHeight=height-top-bottom,baseY=top+plotHeight;
  svg.replaceChildren();
  for(const tick of [0,15,30,45,60]) {
    const y=baseY-tick/maxMinutes*plotHeight;
    createAnalyticsSvgNode("line",{x1:left,y1:y,x2:width-right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
    const label=createAnalyticsSvgNode("text",{x:left-12,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);
    label.textContent=tick===0?"0":tick+"m";
  }
  const slot=plotWidth/24,barWidth=Math.min(22,slot*.58);
  // Mark the hours with the highest recorded study concentration on this date.
  const selectedKey=selectedCalendarDate?calendarDateKey(selectedCalendarDate):null;
  if(selectedKey) {
    let hourStore={};
    try { const saved=JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-hours-v1"))||"{}"); if(saved&&typeof saved==="object"&&!Array.isArray(saved))hourStore=saved; } catch {}
    const recorded=hourStore[selectedKey]&&typeof hourStore[selectedKey]==="object"?hourStore[selectedKey]:{};
    const values=Array.from({length:24},(_,hour)=>Math.max(0,Number(recorded[hour])||0));
    const peak=Math.max(0,...values);
    if(peak>0) values.forEach((value,hour)=>{
      if(value===peak) {
        const x=left+(hour+.5)*slot;
        createAnalyticsSvgNode("line",{x1:x,y1:-11,x2:x,y2:baseY,class:"study-peak-marker"},svg);
      }
    });
  }
  const planValues=selectedKey?getDailyPlanHourlyValues(selectedKey):dailyPlan.values;
  planValues.forEach((minutes,index)=>{
    const x=left+(index+.5)*slot-barWidth/2;
    const value=Math.max(0,Number(minutes)||0),barHeight=value/maxMinutes*plotHeight;
    if(value>0)createAnalyticsSvgNode("rect",{x,y:baseY-barHeight,width:barWidth,height:barHeight,rx:4,class:"plan-bar"},svg);
  });
  for(const hour of [0,6,12,18,23]) {
    const x=left+(hour+.5)*slot;
    const label=createAnalyticsSvgNode("text",{x,y:height-14,"text-anchor":"middle",class:"plan-axis-label"},svg);
    label.textContent=String(hour).padStart(2,"0")+":00";
  }
  const status=$("daily-plan-status");
  if(status)status.textContent="";
}
function weeklyGraphSelection(event) {
  const svg=$("weekly-sessions-chart"),rect=svg.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  const x=(event.clientX-rect.left)/rect.width*weeklyGraph.width;
  const y=(event.clientY-rect.top)/rect.height*weeklyGraph.height;
  const plotWidth=weeklyGraph.width-weeklyGraph.left-weeklyGraph.right;
  const step=plotWidth/7;
  if(x<weeklyGraph.left-step*.55||x>weeklyGraph.width-weeklyGraph.right+step*.55)return null;
  const index=Math.max(0,Math.min(6,Math.floor((x-weeklyGraph.left)/step)));
  const plotHeight=weeklyGraph.height-weeklyGraph.top-weeklyGraph.bottom;
  const ratio=1-Math.max(0,Math.min(1,(y-weeklyGraph.top)/plotHeight));
  const sessions=Math.max(0,Math.min(30,Math.round(ratio*weeklyPlan.axisMax)));
  return {index,sessions};
}
function renderWeeklySessionPlanGraph() {
  const svg=$("weekly-sessions-chart");if(!svg)return;
  const {width,height,left,right,top,bottom}=weeklyGraph;
  const plotWidth=width-left-right,plotHeight=height-top-bottom,baseY=top+plotHeight;
  svg.replaceChildren();
  const step=weeklyPlan.axisMax>10?Math.ceil(weeklyPlan.axisMax/10):1;
  for(let tick=0;tick<=weeklyPlan.axisMax;tick+=step) {
    const y=baseY-tick/weeklyPlan.axisMax*plotHeight;
    createAnalyticsSvgNode("line",{x1:left,y1:y,x2:width-right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
    const label=createAnalyticsSvgNode("text",{x:left-12,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);
    label.textContent=String(tick);
  }
  const slot=plotWidth/7,barWidth=Math.min(62,slot*.52);
  const names=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  weeklyPlan.sessions.forEach((sessions,index)=>{
    const x=left+(index+.5)*slot-barWidth/2;
    const barHeight=sessions/weeklyPlan.axisMax*plotHeight;
    if(sessions>0)createAnalyticsSvgNode("rect",{x,y:baseY-barHeight,width:barWidth,height:barHeight,rx:5,class:"plan-bar"},svg);
    if(weeklyPlanPreview&&weeklyPlanPreview.index===index) {
      const previewHeight=weeklyPlanPreview.sessions/weeklyPlan.axisMax*plotHeight;
      if(previewHeight>0)createAnalyticsSvgNode("rect",{x,y:baseY-previewHeight,width:barWidth,height:previewHeight,rx:5,class:"plan-preview-bar"},svg);
    }
    const label=createAnalyticsSvgNode("text",{x:x+barWidth/2,y:height-14,"text-anchor":"middle",class:"plan-axis-label"},svg);
    label.textContent=names[index];
  });
  const scale=$("weekly-axis-scale");
  if(scale)scale.textContent="Y-axis max: "+weeklyPlan.axisMax+" sessions";
}
function renderWeeklyStudyTimeGraph(days) {
  const svg=$("weekly-time-chart");if(!svg)return;
  const {width,height,left,right,top,bottom}=weeklyGraph;
  const plotWidth=width-left-right,plotHeight=height-top-bottom,baseY=top+plotHeight;
  svg.replaceChildren();

  // The line shows completed sessions derived from recorded time. The bars
  // reuse the exact weekday targets configured in Settings > Planner.
  const points=days.map((day,index)=>{
    const plan=latestWeeklyPlanForChart(),sessionMinutes=Math.max(1,Number(plan.sessionMinutes)||60);
    return {
      x:left+(index/6)*plotWidth,
      sessions:Math.floor(Math.max(0,Number(day.total)||0)/(sessionMinutes*60000)),
      planned:Math.max(0,Number(plan.sessions[(day.date.getDay()+6)%7])||0),
      day
    };
  });
  const maxSessions=Math.max(3,...points.map(point=>point.sessions),...points.map(point=>point.planned));
  const tickStep=maxSessions<=6?1:Math.ceil(maxSessions/6);
  for(let tick=0;tick<=maxSessions;tick+=tickStep) {
    const y=baseY-tick/maxSessions*plotHeight;
    createAnalyticsSvgNode("line",{x1:left,y1:y,x2:width-right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
    if(tick>0){
      const label=createAnalyticsSvgNode("text",{x:left-28,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);
      label.textContent=String(tick);
    }
  }
  if(maxSessions%tickStep!==0) {
    const y=top;
    const label=createAnalyticsSvgNode("text",{x:left-28,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);
    label.textContent=String(maxSessions);
  }

  const linePath=points.map((point,index)=>(index?"L ":"M ")+point.x.toFixed(2)+" "+(baseY-point.sessions/maxSessions*plotHeight).toFixed(2)).join(" ");
  const areaPath=linePath+" L "+points[6].x+" "+baseY+" L "+points[0].x+" "+baseY+" Z";
  createAnalyticsSvgNode("path",{d:areaPath,class:"weekly-time-area"},svg);

  const slot=plotWidth/7,barWidth=Math.min(27,slot*.25);
  points.forEach(point=>{
    const barHeight=point.planned/maxSessions*plotHeight;
    if(barHeight>0) {
      const bar=createAnalyticsSvgNode("rect",{
        x:point.x-barWidth/2,y:baseY-barHeight,width:barWidth,height:barHeight,
        rx:5,class:"weekly-planned-session-bar"
      },svg);
      const title=createAnalyticsSvgNode("title",{},bar);
      title.textContent=point.day.date.toLocaleDateString(undefined,{weekday:"long"})+": "+point.planned+" planned session"+(point.planned===1?"":"s");
    }
  });

  createAnalyticsSvgNode("path",{d:linePath,class:"weekly-time-line"},svg);
  points.forEach((point,index)=>{
    const y=baseY-point.sessions/maxSessions*plotHeight;
    const circle=createAnalyticsSvgNode("circle",{cx:point.x,cy:y,r:5,class:index===0||index===points.length-1?"weekly-time-point weekly-time-endpoint":"weekly-time-point"},svg);
    const title=createAnalyticsSvgNode("title",{},circle);
    title.textContent=point.day.date.toLocaleDateString(undefined,{weekday:"long"})+": "+point.sessions+" session"+(point.sessions===1?"":"s")+" studied · "+point.planned+" planned";
    const label=createAnalyticsSvgNode("text",{x:point.x,y:height-14,"text-anchor":"middle",class:"plan-axis-label"},svg);
    label.textContent=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][index];
  });
}
function bindPlanGraphControls() {
  // Planner editing is exclusively available in Settings > Planner.
}

function readDailyCongruencyHistory() {
  return dailyCongruencySnapshots&&typeof dailyCongruencySnapshots==="object"?dailyCongruencySnapshots:{};
}
let snapshotSyncTimer=null;
function queueSnapshotSync(){
  if(snapshotSyncTimer)clearTimeout(snapshotSyncTimer);
  snapshotSyncTimer=setTimeout(async()=>{
    try{
      const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{
        action:"analytics_sync",records:[],snapshot:{dailyCongruencySnapshots:completedSnapshotMap(dailyCongruencySnapshots),dailyConsistencySnapshots:completedSnapshotMap(dailyConsistencySnapshots),currentDate:periodDateKey(new Date())}
      }});
      if(error||data?.error)throw new Error(data?.error||error?.message||"Could not sync historical study scores.");
      if(data.dailyCongruencySnapshots)dailyCongruencySnapshots=data.dailyCongruencySnapshots;
      if(data.dailyConsistencySnapshots)dailyConsistencySnapshots=data.dailyConsistencySnapshots;
      localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
      localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
    }catch(error){console.warn("Could not sync immutable daily scores:",error);setTimeout(queueSnapshotSync,5000);}
  },400);
}
function saveDailyCongruencySnapshot(key,score){
  if(key>=periodDateKey(new Date())||dailyCongruencySnapshots[key]||score===null)return;
  dailyCongruencySnapshots[key]={score:Math.max(0,Number(score)||0),recordedAt:new Date().toISOString()};
  localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
  queueSnapshotSync();
}
function saveDailyConsistencySnapshot(key,score){
  if(key>=periodDateKey(new Date())||dailyConsistencySnapshots[key]||score===null)return;
  dailyConsistencySnapshots[key]={score:Math.max(0,Number(score)||0),recordedAt:new Date().toISOString()};
  localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
  queueSnapshotSync();
}
function calculateDailyCongruencyForDate(key){
  const date=localDateFromKey(key),todayKey=periodDateKey(new Date()),isToday=key===todayKey,now=new Date();
  const limit=isToday?now.getHours()*60+now.getMinutes():1440;
  const allHours=readObjectCache(accountKey("coolanas-study-daily-hours-v1"));
  const dayHours=allHours[key]&&typeof allHours[key]==="object"?allHours[key]:{};
  const minuteMap=dailyMinutes[key]&&typeof dailyMinutes[key]==="object"?dailyMinutes[key]:{};
  let plannedMs=0,shortfallMs=0,surplusMs=0;
  for(let hour=0;hour<24;hour++){
    const start=hour*60,end=Math.min(start+60,limit);
    if(end<=start)continue;
    const hourActual=Math.max(0,Number(dayHours[hour])||0);
    let minuteSum=0;
    for(let minute=start;minute<end;minute++)minuteSum+=Math.max(0,Number(minuteMap[minute])||0);
    const minuteCoverage=Object.keys(minuteMap).length>0&&(hourActual===0||minuteSum>=hourActual-1500);
    if(minuteCoverage){
      for(let minute=start;minute<end;minute++){
        const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
        const plan=dailyPlanAt(at),target=Math.max(0,Number(plan.values[hour])||0)*1000;
        const actual=Math.max(0,Number(minuteMap[minute])||0);
        plannedMs+=target;
        if(actual<target)shortfallMs+=target-actual;else surplusMs+=actual-target;
      }
    }else{
      for(let minute=start;minute<end;minute++){
        const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
        plannedMs+=Math.max(0,Number(dailyPlanAt(at).values[hour])||0)*1000;
      }
      const actual=hourActual;
      const target=Array.from({length:end-start},(_,offset)=>{
        const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,start%60+offset).getTime();
        return Math.max(0,Number(dailyPlanAt(at).values[hour])||0)*1000;
      }).reduce((sum,value)=>sum+value,0);
      if(actual<target)shortfallMs+=target-actual;else surplusMs+=actual-target;
    }
  }
  if(plannedMs<=0)return {score:0,plannedMs:0,shortfallMs:0,surplusMs:0};
  return {
    score:Math.max(0,Math.round(100-shortfallMs/plannedMs*100+surplusMs/60000)),
    plannedMs,shortfallMs,surplusMs
  };
}
function dailyConsistencyScoreForDate(key){
  const date=localDateFromKey(key),start=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime();
  const plan=weeklyPlanForDate(date),planned=Math.max(0,Number(plan.sessions[(date.getDay()+6)%7])||0);
  if(!planned)return 0;
  const totals=readDailyTotals(),actualMs=Math.max(0,Number(totals[key])||0);
  const actual=Math.floor(actualMs/(Math.max(1,Number(plan.sessionMinutes)||60)*60000));
  return actual/planned*100;
}
function finalizeHistoricalSnapshots(){
  const todayKey=periodDateKey(new Date());
  const firstDaily=dailyPlanVersions.length?periodDateKey(new Date(dailyPlanVersions[0].effectiveAt)):todayKey;
  const firstWeekly=weeklyPlanVersions.length?periodDateKey(new Date(weeklyPlanVersions[0].effectiveAt)):todayKey;
  const first=firstDaily<firstWeekly?firstDaily:firstWeekly;
  let date=localDateFromKey(first),today=localDateFromKey(todayKey),guard=0,changed=false;
  const openTimer=readTimerState(),openStart=Number(openTimer.startedAt)||0;
  while(date<today&&guard++<3660){
    const key=periodDateKey(date),nextDate=new Date(date);nextDate.setDate(date.getDate()+1);
    const dateEnd=nextDate.getTime(),hasUnclosedSession=openStart>0&&openStart<dateEnd&&Date.now()>=dateEnd;
    if(hasUnclosedSession){date.setDate(date.getDate()+1);continue;}
    if(!dailyCongruencySnapshots[key] && (!dailyPlanVersions.length || planVersionAt(dailyPlanVersions,new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime()))){
      const result=calculateDailyCongruencyForDate(key);
      if(result){dailyCongruencySnapshots[key]={score:result.score,recordedAt:new Date().toISOString()};changed=true;}
    }
    if(!dailyConsistencySnapshots[key] && (!weeklyPlanVersions.length || planVersionAt(weeklyPlanVersions,new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime()))){
      const score=dailyConsistencyScoreForDate(key);
      if(score!==null){dailyConsistencySnapshots[key]={score,recordedAt:new Date().toISOString()};changed=true;}
    }
    date.setDate(date.getDate()+1);
  }
  if(changed){
    localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
    localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
    queueSnapshotSync();
  }
}
function getMonthlyCongruency(year,month,totals) {
  const daysInMonth=new Date(year,month+1,0).getDate(),scores=[];
  for(let day=1;day<=daysInMonth;day++){
    const key=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
    const entry=dailyCongruencySnapshots[key];
    if(entry&&Number.isFinite(Number(entry.score)))scores.push(Number(entry.score));
  }
  return {value:(scores.length?Math.round(scores.reduce((sum,value)=>sum+value,0)/scores.length):0)+"%",count:scores.length};
}
function renderDailyCongruency(){
  const valueNode=$("daily-congruency-value"),captionNode=$("daily-congruency-caption");
  if(!valueNode||!captionNode)return;
  const todayKey=periodDateKey(new Date()),result=calculateDailyCongruencyForDate(todayKey);
  if(!result){
    valueNode.textContent="x%";captionNode.textContent="";
    valueNode.setAttribute("aria-label","0 percent congruent");return;
  }
  valueNode.textContent=result.score===0?"x%":String(result.score)+"%";valueNode.setAttribute("aria-label",result.score===0?"Congruency unavailable":result.score+" percent congruent");
  const details=[];
  if(result.shortfallMs>0)details.push(Math.round(result.shortfallMs/60000)+"m below plan");
  if(result.surplusMs>0)details.push(Math.round(result.surplusMs/60000)+"m extra");
  captionNode.textContent=details.length?details.join(" · ")+" across elapsed minutes.":"Your elapsed minutes match the plan.";
}
function renderDailySection() {
  const {now,todayKey,total,subjectEntries}=getDailyPeriodData();
  const label=$("daily-date-label");if(label)label.textContent=now.toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  const totalNode=$("daily-total");if(totalNode)totalNode.textContent=formatCalendarTime(total);
  const count=$("daily-subject-count");if(count)count.textContent=String(subjectEntries.length);
  const hourly=$("daily-hourly-chart");
  if(hourly){hourly.replaceChildren();renderCalendarHourlyGraph(hourly,todayKey,60 * 60 * 1000);}
  const list=$("daily-subjects");if(list)appendPeriodSubjectPie(list,subjectEntries);
}
function getDailySessionConsistency(dateKey,plannedSessions,totalMs,sessionMinutes=weeklyPlan.sessionMinutes) {
  const planned=Math.max(0,Number(plannedSessions)||0);
  const sessionMs=Math.max(1,Number(sessionMinutes)||60)*60000;
  const actual=Math.floor(Math.max(0,Number(totalMs)||0)/sessionMs);
  if(planned===0)return {score:0,actual,planned,needsPlan:true};
  return {score:actual/planned*100,actual,planned,needsPlan:false};
}
function getWeeklyConsistencyForDays(days) {
  const todayKey=periodDateKey(new Date()),scores=[];
  for(const day of days) {
    if(day.key>todayKey)continue;
    const saved=dailyConsistencySnapshots[day.key];
    if(saved&&Number.isFinite(Number(saved.score))){scores.push(Number(saved.score));continue;}
    const score=dailyConsistencyScoreForDate(day.key);
    if(score!==null) {
      scores.push(score);
      if(day.key<todayKey)saveDailyConsistencySnapshot(day.key,score);
    }
  }
  return scores.length?scores.reduce((sum,value)=>sum+value,0)/scores.length:null;
}
function renderWeeklyConsistency(days) {
  const valueNode=$("weekly-consistency-value");
  if(!valueNode)return;
  const score=getWeeklyConsistencyForDays(days);
  if(score===null) {
    valueNode.textContent="y%";
    return;
  }
  valueNode.textContent=Math.round(score)===0?"y%":Math.round(score)+"%";
}
function renderWeeklySessionDurationControl() {
  const valueNode=$("weekly-session-duration-value"),unitNode=$("weekly-session-duration-unit");
  if(!valueNode||!unitNode)return;
  const minutes=Math.max(1,Number(weeklyPlan.sessionMinutes)||60);
  const useHours=minutes%60===0&&minutes>=60;
  unitNode.value=useHours?"hours":"minutes";
  valueNode.value=String(useHours?minutes/60:minutes);
  valueNode.max=useHours?"24":"1440";
}
function bindWeeklySessionDurationControl() {
  const valueNode=$("weekly-session-duration-value"),unitNode=$("weekly-session-duration-unit");
  if(!valueNode||!unitNode||valueNode.dataset.bound)return;
  valueNode.dataset.bound="true";
  const save=()=>{
    const raw=Number(valueNode.value);
    const multiplier=unitNode.value==="hours"?60:1;
    const minutes=Math.round(raw*multiplier);
    if(!Number.isFinite(raw)||raw<=0||minutes<1||minutes>1440) {
      const status=$("weekly-plan-status");
      if(status)status.textContent="Session duration must be between 1 minute and 24 hours.";
      renderWeeklySessionDurationControl();
      return;
    }
    weeklyPlan.sessionMinutes=minutes;
    weeklyPlan.updatedAt=new Date().toISOString();
    cachePlansLocally();queuePlanSync(0);
    renderWeeklySection();
  };
  valueNode.addEventListener("change",save);
  unitNode.addEventListener("change",()=>{
    const currentMinutes=Math.max(1,Number(weeklyPlan.sessionMinutes)||60);
    const nextUnit=unitNode.value;
    valueNode.value=String(nextUnit==="hours"?Math.max(1,Math.round(currentMinutes/60)):currentMinutes);
    valueNode.max=nextUnit==="hours"?"24":"1440";
    save();
  });
}
function renderWeeklySection() {
  const {start,end,days,elapsedDays,weekTotal,subjectEntries}=getWeeklyPeriodData();
  const range=$("weekly-date-label");
  if(range)range.textContent=start.toLocaleDateString(undefined,{day:"numeric",month:"short"})+" – "+end.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
  const totalNode=$("weekly-total");if(totalNode)totalNode.textContent=formatCalendarTime(weekTotal);
  const average=$("weekly-average");if(average)average.textContent=formatCalendarTime(weekTotal/elapsedDays);
  renderWeeklyStudyTimeGraph(days);
  renderWeeklyConsistency(days);
  const subjectsList=$("weekly-subjects");if(subjectsList)appendPeriodSubjectPie(subjectsList,subjectEntries,true);
}
function renderPeriodSections() {
  renderDailySection();
  renderDailyCongruency();
  renderWeeklySection();
}

// Calendar view.
let calendarDate = new Date();
calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
let selectedCalendarDate = new Date();
function calendarDateKey(date) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") +
      "-" + String(date.getDate()).padStart(2, "0");
}
function formatCalendarTime(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" +
      String(minutes % 60).padStart(2, "0");
}
function formatSubjectTime(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  const hours = Math.floor(minutes / 60), remainder = minutes % 60;
  return hours ? hours + "h " + remainder + "m" : minutes + "m";
}
let calendarTasks = [];
let calendarTaskDays = [];
let calendarTaskEditingDate = null;
let calendarTaskEditBuffer = [];
let calendarTasksLoaded = false;
let calendarTaskSyncTimer = null;
let calendarTaskSyncInFlight = false;
const calendarTasksCacheKey = accountKey("coolanas-calendar-tasks-v1");
const calendarTasksPendingKey = accountKey("coolanas-calendar-tasks-pending-v1");
function saveCalendarTasksLocally() {
  localStorage.setItem(calendarTasksCacheKey, JSON.stringify(calendarTasks));
  localStorage.setItem(calendarTasksPendingKey, "1");
}
function queueCalendarTasksSync() {
  saveCalendarTasksLocally();
  if (calendarTaskSyncTimer) clearTimeout(calendarTaskSyncTimer);
  calendarTaskSyncTimer = setTimeout(() => {
    calendarTaskSyncTimer = null;
    void flushCalendarTasks();
  }, 5000);
}
async function flushCalendarTasks({keepalive = false} = {}) {
  if (calendarTaskSyncTimer) {
    clearTimeout(calendarTaskSyncTimer);
    calendarTaskSyncTimer = null;
  }
  if (localStorage.getItem(calendarTasksPendingKey) !== "1" || calendarTaskSyncInFlight) return;
  calendarTaskSyncInFlight = true;
  const payload = JSON.stringify({action:"tasks_save", tasks:calendarTasks});
  try {
    if (keepalive) {
      const response = await fetch(SUPABASE_URL + "/functions/v1/coolanas-files-b2", {
        method:"POST", keepalive:true,
        headers:{
          "Content-Type":"application/json",
          apikey:SUPABASE_PUBLISHABLE_KEY,
          Authorization:"Bearer " + session.access_token
        },
        body:payload
      });
      if (!response.ok) throw new Error("Task sync failed.");
      const result = await response.json();
      if (result?.error) throw new Error(result.error);
    } else {
      const {data,error} = await supabase.functions.invoke("coolanas-files-b2", {
        body:{action:"tasks_save",tasks:calendarTasks}
      });
      if (error || data?.error) throw new Error(data?.error || error.message);
    }
    localStorage.removeItem(calendarTasksPendingKey);
  } catch (error) {
    console.warn("Could not sync calendar tasks:", error);
  } finally {
    calendarTaskSyncInFlight = false;
  }
}
window.addEventListener("pagehide", () => { void flushCalendarTasks({keepalive:true}); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) void flushCalendarTasks({keepalive:true});
});
let calendarSubjectColours = {};
const subjectPalette = ["#e7e7e7", "#f6caca", "#f6dfaa", "#d9edbd", "#c9e7ef", "#d7d0f2", "#f0cce8"];
const calendarSubjectColoursCacheKey=accountKey("coolanas-calendar-subject-colours-v1");
async function loadCalendarSubjectColours() {
  let hasCache=false;
  try {
    const cached=JSON.parse(localStorage.getItem(calendarSubjectColoursCacheKey)||"null");
    if(cached&&typeof cached==="object"&&!Array.isArray(cached)){calendarSubjectColours=cached;hasCache=true;}
  } catch {}
  const refresh=async()=>{
    try {
      const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"subjects_get"}});
      if(error||data?.error)throw new Error(data?.error||error.message);
      const next=Object.fromEntries((Array.isArray(data?.subjects)?data.subjects:[]).filter(s=>s&&typeof s.name==="string").map(s=>[s.name,subjectPalette[Math.max(0,Math.min(6,Number(s.color)||0))]]));
      if(JSON.stringify(next)!==JSON.stringify(calendarSubjectColours)){calendarSubjectColours=next;renderCalendarDetails();renderPeriodSections();}
      localStorage.setItem(calendarSubjectColoursCacheKey,JSON.stringify(next));
    } catch(error){console.warn("Could not refresh subject colours:",error);}
  };
  // Keep the navigation loader active until the cloud reconciliation has
  // completed, even when cached values were available for the first render.
  await refresh();
}
async function loadCalendarTasks() {
  try {
    const cached=JSON.parse(localStorage.getItem(calendarTasksCacheKey)||"null");
    if(Array.isArray(cached)){calendarTasks=cached;calendarTasksLoaded=true;}
  } catch {}
  const refresh=async()=>{
    try {
      const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"tasks_get"}});
      if(error||data?.error)throw new Error(data?.error||error.message);
      if(localStorage.getItem(calendarTasksPendingKey)!=="1")
        calendarTasks=Array.isArray(data?.tasks)?data.tasks:[];
      calendarTaskDays=Array.isArray(data?.taskDays)?data.taskDays:[];
      calendarTasksLoaded=true;
      localStorage.setItem(calendarTasksCacheKey,JSON.stringify(calendarTasks));
      renderCalendarDetails();
    } catch(error){console.warn("Could not refresh calendar tasks:",error);}
  };
  // Cached tasks are retained underneath the transition screen until the
  // authoritative task list has been checked.
  await refresh();
}
async function saveCalendarDaySnapshot(date, tasks, locked = false) {
  const cleanTasks = tasks.map(task => ({
    id:task.id || crypto.randomUUID(),
    text:String(task.text || "").trim(),
    completed:task.completed === true
  })).filter(task => task.text);
  const {data,error} = await supabase.functions.invoke("coolanas-files-b2", {
    body:{action:"tasks_day_save",date,tasks:cleanTasks,locked}
  });
  if (error || data?.error) throw new Error(data?.error || error.message || "Could not save this day's tasks.");
  const index = calendarTaskDays.findIndex(day => day?.date === date);
  if (index >= 0) calendarTaskDays[index] = data.snapshot;
  else calendarTaskDays.push(data.snapshot);
  calendarTaskDays.sort((a,b) => String(a.date).localeCompare(String(b.date)));
  return data.snapshot;
}
function renderCalendarHourlyGraph(panel, dateKey, fixedMax = null) {
  const chart = document.createElement("section");
  chart.className = "calendar-hourly-chart";
  const title = document.createElement("h3");
  title.textContent = "Study throughout the day";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 720 270");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Study time, including minutes, in each hour from midnight to midnight");
  let allHours = {};
  try {
    const saved = JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-hours-v1")) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) allHours = saved;
  } catch {
  }
  const dayHours = allHours[dateKey] && typeof allHours[dateKey] === "object" ?
      allHours[dateKey] : {};
  const values = [];
  for (let hour = 0; hour < 24; hour++)
    values.push(Math.max(0, Number(dayHours[hour]) || 0));
  const halfHour = 30 * 60 * 1000,
        max = fixedMax || Math.max(halfHour, Math.ceil(Math.max(...values) / halfHour) * halfHour);
  const left = 48, right = 700, top = 18, bottom = 218;
  function formatHourlyDuration(ms) {
    const minutes = Math.round(ms / 60000), hours = Math.floor(minutes / 60),
          remainder = minutes % 60;
    if (!minutes) return "0m";
    if (!hours) return minutes + "m";
    return remainder ? hours + "h " + remainder + "m" : hours + "h";
  }
  function add(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs).forEach(name => node.setAttribute(name, String(attrs[name])));
    svg.append(node);
    return node;
  }
  for (let tick = 0; tick <= max / halfHour; tick++) {
    const duration = tick * halfHour,
          y = bottom - duration / max * (bottom - top);
    add("line", {x1:left,y1:y,x2:right,y2:y,stroke:"#e5e7eb","stroke-width":1});
    const label = add("text", {x:left-10,y:y+4,"text-anchor":"end",fill:"#858b96","font-size":11});
    label.textContent = formatHourlyDuration(duration);
  }
  const coords = [];
  for (let hour = 0; hour < 24; hour++) {
    coords.push([left + hour / 23 * (right-left), bottom - values[hour] / max * (bottom-top)]);
  }
  add("polyline", {points:coords.map(point => point.join(",")).join(" "),fill:"none",stroke:"#397fe0","stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"});
  coords.forEach((point, hour) => {
    const dot = add("circle", {
      cx:point[0],cy:point[1],r:values[hour] > 0 ? 5 : 2.5,
      fill:values[hour] > 0 ? "#397fe0" : "#aab4c2",stroke:"#fff","stroke-width":1.5,
      "aria-label":hour + ":00 — " + formatHourlyDuration(values[hour])
    });
    const dotTitle = document.createElementNS("http://www.w3.org/2000/svg", "title");
    dotTitle.textContent = hour + ":00–" + String((hour + 1) % 24).padStart(2, "0") +
        ":00 · " + formatHourlyDuration(values[hour]);
    dot.append(dotTitle);
    if (hour % 2 === 0) {
      const label = add("text", {x:point[0],y:bottom+22,"text-anchor":"middle",fill:"#858b96","font-size":10});
      label.textContent = String(hour);
    }
  });
  const xLabel = add("text", {x:374,y:260,"text-anchor":"middle",fill:"#858b96","font-size":11});
  xLabel.textContent = "Time of day";
  chart.append(title, svg);
  panel.append(chart);
}
function renderCalendarDetails() {
  const panel = $("calendar-details");
  // This element is only a layout wrapper, never a visible card.
  for (const property of ["border","border-radius","background","box-shadow","padding"]) {
    panel.style.setProperty(property, property === "border" ? "0" : property === "padding" ? "0" : "transparent", "important");
  }
  panel.querySelector(".calendar-hourly-chart")?.remove();
  panel.querySelector(".calendar-daily-distribution")?.remove();
  if (!selectedCalendarDate) {
    panel.hidden = true;
    return;
  }
  const key = calendarDateKey(selectedCalendarDate), dailyTotals = readDailyTotals(),
        dailySubjects = readDailySubjects(), total = Math.max(0, Number(dailyTotals[key]) || 0),
        subjects = Object.entries(dailySubjects[key] || {})
            .filter(([, duration]) => Number(duration) > 0)
            .sort((a, b) => Number(b[1]) - Number(a[1]));
  activateDailyDatePlan(key);
  renderDailyPlanGraph();
  const today = new Date(), todayKey = calendarDateKey(today),
        yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1),
        yesterdayKey = calendarDateKey(yesterday),
        heading = $("calendar-details-date"),
        headingWrap = heading.closest(".calendar-details-heading"),
        isFutureDate = key > todayKey;
  panel.classList.toggle("future-date", isFutureDate);
  if (isFutureDate) {
    heading.textContent = "I can't predict the future...";
    panel.prepend(headingWrap);
  } else {
    if (headingWrap.parentElement !== panel.parentElement)
      panel.parentElement.insertBefore(headingWrap, panel);
    if (key === todayKey) heading.textContent = "Today's work: " + formatCalendarTime(total);
    else if (key === yesterdayKey) heading.textContent = "Yesterday you worked for " + formatCalendarTime(total);
    else heading.textContent = "On that day, you worked " + formatCalendarTime(total);
  }
  $("calendar-details-total").textContent = "";
  const content = $("calendar-details-content");
  content.replaceChildren();
  const subjectsSection = document.createElement("section");
  subjectsSection.className = "calendar-detail-section calendar-subjects-section";
  const subjectCards = document.createElement("div");
  subjectCards.className = "calendar-subject-cards";
  if (subjects.length) {
    for (const [subject, duration] of subjects) {
      const card = document.createElement("div");
      card.className = "calendar-subject-card";
      card.style.background = calendarSubjectColours[subject] || "#e7e7e7";
      const name = document.createElement("span"), time = document.createElement("strong");
      name.textContent = subject;
      time.textContent = formatSubjectTime(Number(duration));
      card.append(name, time);
      subjectCards.append(card);
    }
  } else {
    const empty = document.createElement("p");
    empty.className = "calendar-details-empty";
    empty.textContent = "No subjects recorded.";
    subjectCards.append(empty);
  }
  subjectsSection.append(subjectCards);
  const tasksSection = document.createElement("section");
  tasksSection.className = "calendar-tasks-section";
  const daySnapshot = calendarTaskDays.find(day => day?.date === key) || null;
  const isPastDate = key < todayKey;
  const isEditingPastDate = isPastDate && calendarTaskEditingDate === key;

  if (isPastDate) {
    tasksSection.classList.add("past-day-tasks");
    const headingRow=document.createElement("div");
    headingRow.className="calendar-past-tasks-heading";
    const taskList=document.createElement("div");
    taskList.className="calendar-task-list-box calendar-past-task-list";
    const dateLabel=key===yesterdayKey?"yesterday":
      selectedCalendarDate.toLocaleDateString(undefined,{month:"long",day:"numeric"});
    const sourceTasks=daySnapshot?.tasks||calendarTasks
      .filter(task=>task.completedAt===key)
      .map(task=>({id:task.id,text:task.text,completed:true}));
    const completedTasks=sourceTasks.filter(task=>task.completed===true);
    if(completedTasks.length){
      for(const task of completedTasks){
        const row=document.createElement("div");
        row.className="calendar-task-row completed";
        const mark=document.createElement("span");
        mark.className="calendar-task-completed-mark";
        mark.textContent="✓";
        const label=document.createElement("span");
        label.className="calendar-task-label";
        label.textContent=task.text;
        row.append(mark,label);
        taskList.append(row);
      }
    }else{
      const empty=document.createElement("p");
      empty.className="calendar-details-empty";
      empty.textContent="No tasks completed "+dateLabel+".";
      taskList.append(empty);
    }
    if(daySnapshot?.locked){
      const status=document.createElement("span");
      status.className="calendar-task-locked-status";
      status.textContent="Day locked";
      taskList.append(status);
    }
    tasksSection.append(headingRow,taskList);  } else {
    const tasksMain = document.createElement("div");
    tasksMain.className = "calendar-tasks-main";
    const tasksTitle = document.createElement("h3");
    tasksTitle.textContent = "Tasks";
    tasksMain.append(tasksTitle);
    const tasksEmpty = document.createElement("div");
    tasksEmpty.className = "calendar-tasks-empty-slot";
    const dayTasks = calendarTasks.filter(task =>
      task.dueDate ? task.dueDate === key : key === todayKey
    );
    if (key >= todayKey) {
      const form = document.createElement("form");
      form.className = "calendar-task-add";
      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 180;
      input.placeholder = key === todayKey ? "Add a task for today…" : "Plan a task for this day…";
      input.setAttribute("aria-label", "New task for " + key);
      const add = document.createElement("button");
      add.type = "submit";
      add.textContent = "Add";
      form.append(input, add);
      const isTodayLocked = key === todayKey && daySnapshot?.locked === true;
      input.disabled = isTodayLocked;
      add.disabled = isTodayLocked;
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (key === todayKey && daySnapshot?.locked) return;
        const value = input.value.trim();
        if (!value) return;
        if (calendarTasks.length >= 100) {
          input.setCustomValidity("You can have up to 100 tasks.");
          input.reportValidity();
          return;
        }
        calendarTasks.push({id:crypto.randomUUID(),text:value,completed:false,dueDate:key});
        input.value = "";
        input.setCustomValidity("");
        queueCalendarTasksSync();
        if (key === todayKey) {
          void saveCalendarDaySnapshot(todayKey,calendarTasks.filter(item => !item.dueDate || item.dueDate <= todayKey).map(item => ({
            id:item.id,text:item.text,completed:item.completedAt === todayKey
          })),false);
        }
        renderCalendarDetails();
      });
      tasksMain.append(form);
    }
    if (dayTasks.length) {
      for (const task of dayTasks) {
        const row = document.createElement("div");
        row.className = "calendar-task-row" + (task.completedAt === key ? " completed" : "");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = task.completedAt === key;
        checkbox.disabled = key > todayKey || (key === todayKey && daySnapshot?.locked === true);
        checkbox.setAttribute("aria-label", "Mark " + task.text + " as completed");
        checkbox.addEventListener("change", () => updateCalendarTask(task, checkbox.checked));
        const label = document.createElement("span");
        label.className = "calendar-task-label";
        label.textContent = task.text;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "calendar-task-remove";
        remove.textContent = "×";
        remove.title = "Remove task";
        remove.disabled = key === todayKey && daySnapshot?.locked === true;
        remove.setAttribute("aria-label", "Remove task: " + task.text);
        remove.addEventListener("click", () => removeCalendarTask(task));
        row.append(checkbox, label, remove);
        tasksEmpty.append(row);
      }
    } else {
      const empty = document.createElement("p");
      empty.className = "calendar-details-empty";
      empty.textContent = !calendarTasksLoaded ? "Tasks could not be loaded." : (key > todayKey ? "No tasks planned for this day yet." : "No tasks for this day yet.");
      tasksEmpty.append(empty);
    }
    if (daySnapshot?.locked) {
      const status = document.createElement("span");
      status.className = "calendar-task-locked-status";
      status.textContent = "Day locked";
      tasksEmpty.append(status);
    }
    tasksMain.append(tasksEmpty);
    tasksSection.append(tasksMain);
  }
  content.append(tasksSection);
  renderSelectedDayOverview(key,total,subjects);
  if (key <= todayKey) {
    renderCalendarHourlyGraph(panel, key);
    const dailyDistribution=document.createElement("section");
    dailyDistribution.className="calendar-daily-distribution subject-distribution";
    dailyDistribution.setAttribute("aria-labelledby","calendar-subject-distribution-title");
    const distributionHeading=document.createElement("div");
    distributionHeading.className="subject-distribution-heading";
    const distributionTitle=document.createElement("strong");
    distributionTitle.id="calendar-subject-distribution-title";
    distributionTitle.textContent="Distribution";
    const distributionDate=document.createElement("span");
    distributionDate.id="calendar-subject-distribution-date";
    distributionHeading.append(distributionTitle,distributionDate);
    const distributionContent=document.createElement("div");
    distributionContent.className="subject-distribution-content";
    const distributionSvg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    distributionSvg.id="calendar-subject-distribution-chart";
    distributionSvg.setAttribute("viewBox","0 0 220 220");
    distributionSvg.setAttribute("role","img");
    distributionSvg.setAttribute("aria-label","Subject study time distribution for this day");
    const distributionLegend=document.createElement("div");
    distributionLegend.id="calendar-subject-distribution-legend";
    distributionLegend.className="subject-distribution-legend";
    distributionContent.append(distributionSvg,distributionLegend);
    dailyDistribution.append(distributionHeading,distributionContent);
    panel.append(dailyDistribution);
    renderSubjectDistribution(dailySubjects,key,selectedCalendarDate.getFullYear(),selectedCalendarDate.getMonth(),{
      exactDate:true,
      label:selectedCalendarDate.toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric"}),
      emptyLabel:"this day",
      svgId:"calendar-subject-distribution-chart",
      legendId:"calendar-subject-distribution-legend",
      labelId:"calendar-subject-distribution-date"
    });
  }
  panel.hidden = false;
}

function renderSelectedDayOverview(dateKey,total,subjects) {
  const overview=$("daily-selected-overview"); if(!overview)return; overview.hidden=false;
  const date=selectedCalendarDate||new Date();
  $("daily-selected-date-label").textContent=date.toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  $("daily-selected-total").textContent=formatCalendarTime(total);
  const heat=$("daily-selected-heatmap");heat.replaceChildren();
  let allHours={};try{const saved=JSON.parse(localStorage.getItem(accountKey("coolanas-study-daily-hours-v1"))||"{}");if(saved&&typeof saved==="object"&&!Array.isArray(saved))allHours=saved;}catch{}
  const dayHours=allHours[dateKey]&&typeof allHours[dateKey]==="object"?allHours[dateKey]:{};
  for(let hour=0;hour<24;hour++){
    const ms=Math.max(0,Number(dayHours[hour])||0);
    const cell=document.createElement("div");
    cell.className="daily-heat-hour";
    // The chart's yellow activity strip is driven by recorded study time,
    // not the planned-session bars. Any positive duration must be visible.
    if(ms>0){
      cell.classList.add("active");
      cell.style.setProperty("--hour-intensity",String(Math.max(0,Math.min(1,ms/3600000))));
    }
    cell.title=String(hour).padStart(2,"0")+":00 · "+formatSubjectTime(ms);
    heat.append(cell);
  }
  const subjectBox=$("daily-selected-subjects");
  if(subjectBox)appendPeriodSubjectPie(subjectBox,subjects);
  const taskHost=$("daily-selected-tasks");
  if(taskHost){
    let taskHeading=taskHost.querySelector("h4");
    if(!taskHeading){
      taskHeading=document.createElement("h4");
      taskHeading.textContent="Task planner";
    }
    const taskSection=$("calendar-details-content")?.querySelector(".calendar-tasks-section");
    // Reparent only when a freshly rendered task section exists. Timer ticks
    // update the surrounding analytics without clearing the live task controls.
    if(taskSection && taskSection.parentElement!==taskHost){
      const pastHeading=taskSection.querySelector(".calendar-past-tasks-heading");
      if(pastHeading){
        pastHeading.prepend(taskHeading);
        taskHost.replaceChildren(taskSection);
      }else{
        taskHost.replaceChildren(taskHeading,taskSection);
      }
    }else if(taskHeading.parentElement!==taskHost&&!taskHost.contains(taskHeading)){
      taskHost.prepend(taskHeading);
    }
  }
  const score=$("daily-selected-congruency"),caption=$("daily-selected-congruency-caption"),todayKey=calendarDateKey(new Date());
  if(dateKey>todayKey){score.textContent="x%";caption.textContent="";}
  else {
    const saved=dailyCongruencySnapshots[dateKey];
    const result=saved&&Number.isFinite(Number(saved.score))?Number(saved.score):calculateDailyCongruencyForDate(dateKey)?.score;
    if(result===null||result===undefined){score.textContent="x%";caption.textContent="";}
    else {
      score.textContent=Math.round(result)===0?"x%":Math.round(result)+"%";
      caption.textContent="";
      if(dateKey<todayKey)saveDailyCongruencySnapshot(dateKey,result);
    }
  }
  renderDailyPlanGraph();
}

function removeCalendarTask(task) {
  calendarTasks = calendarTasks.filter(item => item.id !== task.id);
  queueCalendarTasksSync();
  const todayKey = calendarDateKey(new Date());
  if (selectedCalendarDate && calendarDateKey(selectedCalendarDate) === todayKey)
    void saveCalendarDaySnapshot(todayKey,calendarTasks.filter(item => !item.dueDate || item.dueDate <= todayKey).map(item => ({
      id:item.id,text:item.text,completed:item.completedAt === todayKey
    })),false);
  renderCalendarDetails();
}
function updateCalendarTask(task, completed) {
  if (calendarTaskDays.find(day => day?.date === calendarDateKey(new Date()))?.locked) return;
  const todayKey = calendarDateKey(new Date());
  task.completed = completed;
  if (completed) task.completedAt = todayKey;
  else delete task.completedAt;
  queueCalendarTasksSync();
  void saveCalendarDaySnapshot(todayKey,calendarTasks.filter(item => !item.dueDate || item.dueDate <= todayKey).map(item => ({
    id:item.id,text:item.text,completed:item.completedAt === todayKey
  })),false);
  renderCalendarDetails();
}
let calendarSlideDirection = 0;
function renderCalendar() {
  const year = calendarDate.getFullYear(), month = calendarDate.getMonth(),
        firstDay = new Date(year, month, 1).getDay(), days = new Date(year, month + 1, 0).getDate(),
        dailyTotals = readDailyTotals();
  $("calendar-month").textContent =
      calendarDate.toLocaleDateString(undefined, {month: "long", year: "numeric"});
  const grid = $("calendar-grid");
  grid.replaceChildren();
  for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
    const el = document.createElement("div");
    el.className = "calendar-weekday";
    el.textContent = day;
    grid.append(el);
  }
  for (let blank = 0; blank < firstDay; blank++) {
    const spacer = document.createElement("div");
    spacer.className = "calendar-day-spacer";
    spacer.setAttribute("aria-hidden", "true");
    grid.append(spacer);
  }
  const today = new Date();
  for (let day = 1; day <= days; day++) {
    const date = new Date(year, month, day), key = calendarDateKey(date),
          studied = Math.max(0, Number(dailyTotals[key]) || 0),
          cell = document.createElement("button"), number = document.createElement("span"),
          time = document.createElement("span");
    cell.type = "button";
    cell.className = "calendar-day";
    if (studied > 0) {
      cell.classList.add("has-study");
      cell.style.setProperty("--study-level", String(Math.min(4, Math.max(1, Math.ceil(studied / 1800000)))));
    }
    if (selectedCalendarDate && key === calendarDateKey(selectedCalendarDate))
      cell.classList.add("selected");
    if (date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate()) cell.classList.add("today");
    number.className = "calendar-day-number";
    number.textContent = String(day);
    time.className = "calendar-day-time";
    time.textContent = studied > 0 ? formatCalendarTime(studied) : "";
    cell.append(number, time);
    cell.dataset.date = key;
    cell.setAttribute("aria-label", date.toLocaleDateString(undefined, {dateStyle:"full"}) +
      ", studied " + formatCalendarTime(studied));
    cell.setAttribute("aria-pressed", String(Boolean(selectedCalendarDate && key === calendarDateKey(selectedCalendarDate))));
    grid.append(cell);
  }
  if (calendarSlideDirection) {
    const direction = calendarSlideDirection;
    calendarSlideDirection = 0;
    const enteringFrom = direction > 0 ? "28px" : "-28px";
    const keyframes = [{transform:"translateX(" + enteringFrom + ")",opacity:0.45},{transform:"translateX(0)",opacity:1}];
    const options = {duration:260,easing:"cubic-bezier(.22,.75,.25,1)"};
    $("calendar-grid").animate(keyframes, options);
    $("calendar-month").animate(keyframes, options);
  }
  renderCalendarDetails();
}
let calendarPointerStart = null;
let calendarSwipeHandled = false;
$("calendar-grid").addEventListener("click", event => {
  if (calendarSwipeHandled) {
    calendarSwipeHandled = false;
    event.preventDefault();
    return;
  }
  const cell = event.target.closest("button.calendar-day[data-date]");
  if (!cell) return;
  const [year, month, day] = cell.dataset.date.split("-").map(Number);
  selectedCalendarDate = new Date(year, month - 1, day);
  activateDailyDatePlan(cell.dataset.date);
  calendarDate = new Date(year, month - 1, 1);
  renderCalendar();
});
$("calendar-grid").addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  calendarPointerStart = {x:event.clientX, y:event.clientY};
});
$("calendar-grid").addEventListener("pointerup", event => {
  if (!calendarPointerStart) return;
  const dx = event.clientX - calendarPointerStart.x, dy = event.clientY - calendarPointerStart.y;
  calendarPointerStart = null;
  if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  calendarSwipeHandled = true;
  const direction = dx < 0 ? 1 : -1;
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + direction, 1);
  selectedCalendarDate = null;
  calendarSlideDirection = direction;
  renderCalendar();
});
$("calendar-grid").addEventListener("pointercancel", () => calendarPointerStart = null);
$("calendar-grid").addEventListener("wheel", event => {
  if (Math.abs(event.deltaX) < 25 || Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
  event.preventDefault();
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + (event.deltaX > 0 ? 1 : -1), 1);
  selectedCalendarDate = null;
  renderCalendar();
}, {passive:false});

// From Uiverse.io by ashif_6672 - https://uiverse.io/ashif_6672/nice-warthog-84
// MIT License, Copyright (c) ashif_6672 (Ashif)
// Bucket summary and expandable folder tree.
let analyticsBucketItems = [];
let analyticsBucketRootId = null;
function saveAnalyticsBucketCache() {
  try {
    localStorage.setItem(analyticsBucketCacheKey, JSON.stringify({
      rootId:analyticsBucketRootId,items:analyticsBucketItems,savedAt:Date.now()
    }));
  } catch (error) { console.warn("Could not cache analytics buckets:",error); }
}
function applyAnalyticsBucketCache(cached) {
  if (!cached || !Array.isArray(cached.items) || !cached.rootId) return false;
  analyticsBucketRootId = cached.rootId;
  analyticsBucketItems = cached.items;
  renderAnalyticsBucketCounts();
  renderBucketStructure();
  return true;
}
function renderAnalyticsBucketCounts() {
  const buckets=analyticsBucketItems.filter(item=>item.item_type==="folder"&&item.parent_id===analyticsBucketRootId);
  const allBucketDescendants=new Set();
  for(const bucket of buckets) for(const id of bucketDescendantIds(bucket.id)) allBucketDescendants.add(id);
  const files=analyticsBucketItems.filter(item=>item.item_type==="file"&&allBucketDescendants.has(item.id));
  $("bucket-count").textContent=String(buckets.length);
  $("file-count").textContent=String(files.length);
}
let selectedAnalyticsBucketId = null;
function createBucketTreeIcon(kind) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("class",kind === "file" ? "icon" : "icon " + (kind === "open" ? "folder-open-icon" : "folder-closed-icon"));
  svg.setAttribute("xmlns","http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("fill","none");
  svg.setAttribute("stroke","currentColor");
  svg.setAttribute("stroke-width","2");
  svg.setAttribute("stroke-linecap","round");
  svg.setAttribute("stroke-linejoin","round");
  const path=document.createElementNS("http://www.w3.org/2000/svg","path");
  if(kind==="file"){
    path.setAttribute("d","M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z");
    const line=document.createElementNS("http://www.w3.org/2000/svg","polyline");
    line.setAttribute("points","14 2 14 8 20 8");
    svg.append(path,line);
  } else {
    path.setAttribute("d","M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 2H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z");
    svg.append(path);
    if(kind==="open"){
      const line=document.createElementNS("http://www.w3.org/2000/svg","path");
      line.setAttribute("d","M2 10h20");
      svg.append(line);
    }
  }
  return svg;
}
function renderBucketTreeNode(item,childrenByParent,depth=0){
  const li=document.createElement("li");
  li.className="tree-item";
  li.dataset.itemId=item.id;
  li.dataset.itemType=item.item_type;
  if(item.item_type==="folder"){
    const toggle=document.createElement("input");
    toggle.type="checkbox";
    toggle.className="tree-toggle";
    toggle.checked=depth===0;
    toggle.id="bucket-tree-toggle-"+String(item.id).replace(/[^a-zA-Z0-9_-]/g,"");
    const label=document.createElement("label");
    label.className="tree-label";
    label.htmlFor=toggle.id;
    label.dataset.itemId=item.id;
    label.style.setProperty("--item-folder-colour",item.folder_color||"transparent");
    const closedIcon=createBucketTreeIcon("closed");
    const openIcon=createBucketTreeIcon("open");
    if(item.folder_color){
      closedIcon.style.color=item.folder_color;
      openIcon.style.color=item.folder_color;
    }
    label.append(closedIcon,openIcon,document.createTextNode(item.name));
    const wrapper=document.createElement("div");
    wrapper.className="tree-children-wrapper";
    const children=document.createElement("ul");
    children.className="tree-children";
    for(const child of childrenByParent.get(item.id)||[])
      children.append(renderBucketTreeNode(child,childrenByParent,depth+1));
    wrapper.append(children);
    li.append(toggle,label,wrapper);
  } else {
    const file=document.createElement("div");
    file.className="file-item";
    file.dataset.itemId=item.id;
    file.append(createBucketTreeIcon("file"),document.createTextNode(item.name));
    li.append(file);
  }
  return li;
}function bucketDescendantIds(bucketId){
  const descendants=new Set([bucketId]);
  let changed=true;
  while(changed){
    changed=false;
    for(const item of analyticsBucketItems){
      if(item.parent_id && descendants.has(item.parent_id) && !descendants.has(item.id)){
        descendants.add(item.id);
        changed=true;
      }
    }
  }
  return descendants;
}
function renderBucketStructure(){
  saveAnalyticsBucketCache();
  const tree=$("bucket-tree");
  tree.replaceChildren();
  const buckets=analyticsBucketItems.filter(item=>item.item_type==="folder"&&item.parent_id===analyticsBucketRootId);
  if(!buckets.length){
    const empty=document.createElement("p");
    empty.className="empty";
    empty.textContent="You have not created any buckets yet.";
    tree.append(empty);
    return;
  }
  const grid=document.createElement("div");
  grid.className="bucket-tree-grid";
  for(const bucket of buckets){
    const descendants=bucketDescendantIds(bucket.id);
    const childrenByParent=new Map();
    for(const item of analyticsBucketItems){
      if(!descendants.has(item.id)||item.parent_id==null) continue;
      if(!childrenByParent.has(item.parent_id)) childrenByParent.set(item.parent_id,[]);
      childrenByParent.get(item.parent_id).push(item);
    }
    for(const children of childrenByParent.values()){
      children.sort((left,right)=>(left.item_type==="folder"?0:1)-(right.item_type==="folder"?0:1)||
        Number(left.sort_order||0)-Number(right.sort_order||0)||left.name.localeCompare(right.name));
    }
    const card=document.createElement("div");
    card.className="bucket-tree-card";
    card.style.setProperty("--bucket-colour",bucket.folder_color||"#e5e7eb");
    const rootList=document.createElement("ul");
    rootList.append(renderBucketTreeNode(bucket,childrenByParent));
    card.append(rootList);
    grid.append(card);
  }
  tree.append(grid);
}
async function loadSharedBucketStructures(){
  const target=$("shared-bucket-tree");
  if(!target)return;
  target.replaceChildren();
  try{
    const result=await bucketAction("shared_buckets_list");
    const shares=Array.isArray(result?.buckets)?result.buckets:[];
    if(!shares.length){
      const empty=document.createElement("p");
      empty.className="empty";
      empty.textContent="No buckets have been shared with you yet.";
      target.append(empty);
      return;
    }
    const grid=document.createElement("div");
    grid.className="bucket-tree-grid shared-bucket-tree-grid";
    const opened=await Promise.all(shares.map(async bucket=>{
      try{
        const data=await bucketAction("shared_bucket_open",{bucketId:bucket.id});
        return {bucket,items:Array.isArray(data?.items)?data.items:[]};
      }catch(error){
        return {bucket,error};
      }
    }));
    for(const entry of opened){
      const owner=document.createElement("h4");
      owner.className="shared-bucket-owner-heading";
      owner.textContent=(entry.bucket.ownerUsername||"Coolanas user")+"’s bucket";
      const wrapper=document.createElement("section");
      wrapper.className="shared-bucket-structure";
      wrapper.append(owner);
      if(entry.error){
        const error=document.createElement("p");
        error.className="empty";
        error.textContent="Could not load this shared bucket: "+entry.error.message;
        wrapper.append(error);
        grid.append(wrapper);
        continue;
      }
      const root=entry.items.find(item=>item.id===entry.bucket.id&&item.item_type==="folder");
      if(!root){
        const error=document.createElement("p");
        error.className="empty";
        error.textContent="This shared bucket is currently unavailable.";
        wrapper.append(error);
        grid.append(wrapper);
        continue;
      }
      const descendants=new Set([root.id]);
      let changed=true;
      while(changed){
        changed=false;
        for(const item of entry.items){
          if(item.parent_id&&descendants.has(item.parent_id)&&!descendants.has(item.id)){
            descendants.add(item.id);
            changed=true;
          }
        }
      }
      const childrenByParent=new Map();
      for(const item of entry.items){
        if(!descendants.has(item.id)||item.parent_id==null)continue;
        if(!childrenByParent.has(item.parent_id))childrenByParent.set(item.parent_id,[]);
        childrenByParent.get(item.parent_id).push(item);
      }
      for(const children of childrenByParent.values()){
        children.sort((left,right)=>(left.item_type==="folder"?0:1)-(right.item_type==="folder"?0:1)||
          Number(left.sort_order||0)-Number(right.sort_order||0)||left.name.localeCompare(right.name));
      }
      const card=document.createElement("div");
      card.className="bucket-tree-card shared-bucket-tree-card";
      card.style.setProperty("--bucket-colour",entry.bucket.folder_color||root.folder_color||"#e5e7eb");
      const rootList=document.createElement("ul");
      rootList.append(renderBucketTreeNode(root,childrenByParent));
      card.append(rootList);
      wrapper.append(card);
      grid.append(wrapper);
    }
    target.append(grid);
  }catch(error){
    const message=document.createElement("p");
    message.className="empty";
    message.textContent=error.message||"Could not load shared buckets.";
    target.append(message);
  }
}
// Bucket item actions, queued metadata changes, and folder uploads.
async function bucketAction(action,payload={}){
  const retryable=new Set([408,425,429,500,502,503,504]);
  for(let attempt=1;attempt<=4;attempt++){
    const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action,...payload}});
    if(!error&&!data?.error)return data;
    const status=Number(error?.context?.status)||0;
    const message=data?.error||error?.message||"Bucket request failed.";
    if(attempt===4||(!retryable.has(status)&&status!==0))throw new Error(message);
    await new Promise(resolve=>setTimeout(resolve,500*attempt));
  }
  throw new Error("Bucket request failed.");
}
const bucketSyncDb=new Promise((resolve,reject)=>{
  const request=indexedDB.open("coolanas-analytics-bucket-sync",1);
  request.onupgradeneeded=()=>{
    if(!request.result.objectStoreNames.contains("mutations"))
      request.result.createObjectStore("mutations",{keyPath:"id"});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Could not open bucket sync queue."));
});
async function bucketQueueRead(){
  const db=await bucketSyncDb;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("mutations","readonly");
    const req=tx.objectStore("mutations").getAll();
    req.onsuccess=()=>resolve(req.result||[]);
    req.onerror=()=>reject(req.error||new Error("Could not read bucket changes."));
  });
}
async function bucketQueueWrite(mutation){
  const db=await bucketSyncDb;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("mutations","readwrite");
    const store=tx.objectStore("mutations");
    const req=store.getAll();
    req.onsuccess=()=>{
      const existing=(req.result||[]).filter(entry=>entry.userId===session.user.id&&entry.itemId===mutation.itemId);
      if(mutation.type==="delete"){
        existing.forEach(entry=>store.delete(entry.id));
        store.put(mutation);
      }else{
        if(existing.some(entry=>entry.type==="delete"))return;
        const prior=existing.find(entry=>entry.type==="patch");
        existing.filter(entry=>entry!==prior).forEach(entry=>store.delete(entry.id));
        if(prior)store.put({...prior,changes:{...(prior.changes||{}),...(mutation.changes||{})}});
        else store.put(mutation);
      }
    };
    req.onerror=()=>reject(req.error||new Error("Could not read pending bucket changes."));
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error||new Error("Could not save bucket change."));
    tx.onabort=()=>reject(tx.error||new Error("Bucket change was not saved."));
  });
}
async function bucketQueueRemove(id){
  const db=await bucketSyncDb;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("mutations","readwrite");
    tx.objectStore("mutations").delete(id);
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error||new Error("Could not clear synced bucket change."));
  });
}
let bucketFlushPromise=null;
async function flushBucketChanges(){
  if(bucketFlushPromise)return bucketFlushPromise;
  bucketFlushPromise=(async()=>{
    const pending=(await bucketQueueRead()).filter(entry=>entry.userId===session.user.id).sort((a,b)=>a.createdAt-b.createdAt);
    for(const entry of pending){
      if(entry.type==="delete")await bucketAction("delete",{id:entry.itemId});
      else{
        if(typeof entry.changes?.name==="string")
          await bucketAction("rename",{id:entry.itemId,name:entry.changes.name});
        const metadata={...entry.changes};
        delete metadata.name;
        if(Object.keys(metadata).length)
          await bucketAction("update_metadata",{id:entry.itemId,...metadata});
      }
      await bucketQueueRemove(entry.id);
    }
  })().catch(error=>{
    console.warn("Bucket changes remain queued until the next sync:",error.message);
  }).finally(()=>{bucketFlushPromise=null;});
  return bucketFlushPromise;
}
async function queueBucketChange(type,itemId,changes={}){
  const mutation={id:crypto.randomUUID(),userId:session.user.id,type,itemId,changes,createdAt:Date.now()};
  await bucketQueueWrite(mutation);
  if(type==="delete"){
    const removed=bucketDescendantIds(itemId);
    analyticsBucketItems=analyticsBucketItems.filter(item=>!removed.has(item.id));
  }else{
    const item=analyticsBucketItems.find(value=>value.id===itemId);
    if(item)Object.assign(item,changes);
  }
  renderBucketStructure();
  updateBucketCounts();
}
function updateBucketCounts(){
  const buckets=analyticsBucketItems.filter(item=>item.item_type==="folder"&&item.parent_id===analyticsBucketRootId);
  const ids=new Set();
  for(const bucket of buckets)for(const id of bucketDescendantIds(bucket.id))ids.add(id);
  $("bucket-count").textContent=String(buckets.length);
  $("file-count").textContent=String(analyticsBucketItems.filter(item=>item.item_type==="file"&&ids.has(item.id)).length);
}
window.setInterval(()=>{void flushBucketChanges();},5000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")void flushBucketChanges();});
window.addEventListener("pagehide",()=>{void flushBucketChanges();});

const bucketMenu=document.createElement("div");
bucketMenu.className="bucket-context-menu";
bucketMenu.hidden=true;
bucketMenu.setAttribute("role","menu");
document.body.append(bucketMenu);
let bucketMenuItem=null;
function hideBucketMenu(){
  bucketMenu.classList.remove("is-open");
  bucketMenu.hidden=true;
  bucketMenuItem=null;
}
function addBucketMenuButton(label,action,danger=false){
  const button=document.createElement("button");
  button.type="button";
  button.className="bucket-menu-action"+(danger?" danger":"");
  button.textContent=label;
  button.dataset.action=action;
  button.setAttribute("role","menuitem");
  bucketMenu.append(button);
  return button;
}
function showBucketMenu(item,x,y){
  bucketMenuItem=item;
  bucketMenu.replaceChildren();
  if(item.item_type==="folder"){
    addBucketMenuButton("Add file","add-file");
    addBucketMenuButton("Add folder","add-folder");
    addBucketMenuButton("Drag & drop","drag-drop");
    const divider=document.createElement("div");
    divider.className="bucket-menu-divider";
    bucketMenu.append(divider);
  }
  addBucketMenuButton("Rename","rename");
  if(item.item_type==="folder"){
    const colorButton=addBucketMenuButton("Colour","colour");
    const palette=document.createElement("div");
    palette.className="bucket-menu-palette";
    palette.hidden=true;
    for(const color of ["#e6b325","#3b82f6","#22a06b","#a855f7","#ef4444","#6b7280"]){
      const choice=document.createElement("button");
      choice.type="button";
      choice.className="bucket-menu-color";
      choice.dataset.color=color;
      choice.style.setProperty("--swatch",color);
      choice.title=color;
      choice.setAttribute("aria-label","Set folder colour "+color);
      palette.append(choice);
    }
    bucketMenu.append(palette);
    colorButton.addEventListener("click",()=>{palette.hidden=!palette.hidden;});
  }
  const divider=document.createElement("div");
  divider.className="bucket-menu-divider";
  bucketMenu.append(divider);
  addBucketMenuButton("Delete","delete",true);
  bucketMenu.hidden=false;
  bucketMenu.style.left="0px";
  bucketMenu.style.top="0px";
  bucketMenu.classList.remove("is-open");
  requestAnimationFrame(()=>{
    const rect=bucketMenu.getBoundingClientRect();
    bucketMenu.style.left=Math.max(8,Math.min(x,innerWidth-rect.width-8))+"px";
    bucketMenu.style.top=Math.max(8,Math.min(y,innerHeight-rect.height-8))+"px";
    requestAnimationFrame(()=>bucketMenu.classList.add("is-open"));
  });
}
const bucketTree=$("bucket-tree");
bucketTree.addEventListener("contextmenu",event=>{
  const node=event.target.closest(".tree-item[data-item-id]");
  if(!node)return;
  const item=analyticsBucketItems.find(value=>value.id===node.dataset.itemId);
  if(!item)return;
  event.preventDefault();
  showBucketMenu(item,event.clientX,event.clientY);
});
bucketTree.addEventListener("click",async event=>{
  const file=event.target.closest(".file-item[data-item-id]");
  if(!file)return;
  const item=analyticsBucketItems.find(value=>value.id===file.dataset.itemId);
  if(!item)return;
  const tab=window.open("about:blank","_blank");
  try{
    const result=await bucketAction("file_preview",{id:item.id});
    if(tab)tab.location=result.downloadUrl;
    else location.assign(result.downloadUrl);
  }catch(error){
    if(tab)tab.close();
    alert("Could not open file: "+error.message);
  }
});
document.addEventListener("click",async event=>{
  if(!bucketMenu.hidden&&!event.target.closest(".bucket-context-menu"))hideBucketMenu();
  const actionButton=event.target.closest(".bucket-menu-action,.bucket-menu-color");
  if(!actionButton||bucketMenu.hidden||!bucketMenuItem)return;
  event.preventDefault();
  event.stopPropagation();
  const item=bucketMenuItem;
  const action=actionButton.dataset.action;
  if(action==="colour"||actionButton.dataset.color)return;
  hideBucketMenu();
  if(action==="drag-drop"){
    openBucketUpload(item);
  }else if(action==="add-file"){
    bucketUploadTarget=item;
    bucketFilePicker.click();
  }else if(action==="add-folder"){
    bucketUploadTarget=item;
    bucketFolderPicker.click();
  }else if(action==="rename"){
    const name=prompt("Rename item",item.name);
    if(!name?.trim()||name.trim()===item.name)return;
    try{await queueBucketChange("patch",item.id,{name:name.trim()});}
    catch(error){alert("Could not queue rename: "+error.message);}
  }else if(action==="delete"){
    if(!confirm("Delete “"+item.name+"”"+(item.item_type==="folder"?" and everything inside it":"")+"?"))return;
    try{await queueBucketChange("delete",item.id);}
    catch(error){alert("Could not queue deletion: "+error.message);}
  }
});
bucketMenu.addEventListener("click",async event=>{
  const choice=event.target.closest(".bucket-menu-color[data-color]");
  if(!choice||!bucketMenuItem)return;
  const item=bucketMenuItem;
  const color=choice.dataset.color;
  hideBucketMenu();
  try{await queueBucketChange("patch",item.id,{folder_color:color});}
  catch(error){alert("Could not queue folder colour: "+error.message);}
});
document.addEventListener("keydown",event=>{if(event.key==="Escape"){hideBucketMenu();closeBucketUpload();}});

const bucketUploadOverlay=document.createElement("div");
bucketUploadOverlay.className="bucket-upload-overlay";
bucketUploadOverlay.hidden=true;
bucketUploadOverlay.innerHTML='<section class="bucket-upload-panel" role="dialog" aria-modal="true" aria-labelledby="bucket-upload-title"><header><div><h2 id="bucket-upload-title">Upload to folder</h2><p id="bucket-upload-target"></p></div></header><div class="bucket-drop-zone" tabindex="0"><div class="bucket-drop-icon">↑</div><strong>Drag files or folders here</strong><p class="bucket-upload-status" aria-live="polite"> </p></div></section>';
document.body.append(bucketUploadOverlay);
const bucketFilePicker=document.createElement("input");
bucketFilePicker.type="file";bucketFilePicker.multiple=true;bucketFilePicker.hidden=true;
const bucketFolderPicker=document.createElement("input");
bucketFolderPicker.type="file";bucketFolderPicker.multiple=true;bucketFolderPicker.setAttribute("webkitdirectory","");
bucketFolderPicker.hidden=true;
document.body.append(bucketFilePicker,bucketFolderPicker);
let bucketUploadTarget=null,bucketUploadBusy=false;
function closeBucketUpload(){
  if(bucketUploadBusy)return;
  bucketUploadOverlay.hidden=true;
  bucketUploadTarget=null;
  bucketFilePicker.value="";
  bucketFolderPicker.value="";
}
function openBucketUpload(folder){
  bucketUploadTarget=folder;
  $("bucket-upload-target").textContent="Destination: "+folder.name;
  bucketUploadOverlay.hidden=false;
  bucketUploadOverlay.querySelector(".bucket-upload-status").textContent=" ";
}
bucketUploadOverlay.addEventListener("click",event=>{if(event.target===bucketUploadOverlay)closeBucketUpload();});
const bucketDropZone=bucketUploadOverlay.querySelector(".bucket-drop-zone");
bucketDropZone.addEventListener("dragover",event=>{event.preventDefault();bucketDropZone.classList.add("drag-active");});
bucketDropZone.addEventListener("dragleave",event=>{if(!bucketDropZone.contains(event.relatedTarget))bucketDropZone.classList.remove("drag-active");});
bucketDropZone.addEventListener("drop",async event=>{
  event.preventDefault();bucketDropZone.classList.remove("drag-active");
  if(event.dataTransfer?.files?.length)await uploadBucketEntries(await extractBucketEntries(event.dataTransfer),bucketUploadTarget?.id);
});
bucketFilePicker.addEventListener("change",async()=>{
  const entries=[...bucketFilePicker.files].map(file=>({file,path:file.name}));
  await uploadBucketEntries(entries,bucketUploadTarget?.id);bucketFilePicker.value="";
});
bucketFolderPicker.addEventListener("change",async()=>{
  const entries=[...bucketFolderPicker.files].map(file=>({file,path:file.webkitRelativePath||file.name}));
  await uploadBucketEntries(entries,bucketUploadTarget?.id);bucketFolderPicker.value="";
});
async function readBucketDirectory(entry,path,output){
  if(entry.isFile){
    const file=await new Promise((resolve,reject)=>entry.file(resolve,reject));
    output.push({file,path:path+entry.name});return;
  }
  if(entry.isDirectory){
    const reader=entry.createReader();
    while(true){
      const batch=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
      if(!batch.length)break;
      for(const child of batch)await readBucketDirectory(child,path+entry.name+"/",output);
    }
  }
}
async function extractBucketEntries(dataTransfer){
  const output=[];
  const entries=[...(dataTransfer.items||[])].filter(item=>item.kind==="file").map(item=>item.webkitGetAsEntry?.()).filter(Boolean);
  if(entries.length){for(const entry of entries)await readBucketDirectory(entry,"",output);}
  else for(const file of [...(dataTransfer.files||[])])output.push({file,path:file.name});
  return output;
}
async function uploadBucketEntries(entries,parentId){
  if(!parentId||!entries.length||bucketUploadBusy)return;
  bucketUploadBusy=true;
  const status=bucketUploadOverlay.querySelector(".bucket-upload-status");
  const popupVisible=!bucketUploadOverlay.hidden;
  const folderCache=new Map();
  let uploaded=0;
  try{
    for(const entry of entries){
      const parts=(entry.path||entry.file.name).split("/").filter(Boolean);
      if(!parts.length)continue;
      let parent=parentId;
      for(let index=0;index<parts.length-1;index++){
        const cacheKey=parent+":"+parts[index];
        if(!folderCache.has(cacheKey)){
          let folder=analyticsBucketItems.find(value=>value.item_type==="folder"&&value.parent_id===parent&&value.name===parts[index]);
          if(!folder){
            const result=await bucketAction("create_folder",{parentId:parent,name:parts[index]});
            folder=result.item;analyticsBucketItems.push(folder);
          }
          folderCache.set(cacheKey,folder.id);
        }
        parent=folderCache.get(cacheKey);
      }
      const name=parts[parts.length-1];
      status.textContent="Uploading "+(uploaded+1)+" of "+entries.length+": "+name;
      const created=await bucketAction("create_upload",{parentId:parent,name,contentType:entry.file.type||"application/octet-stream"});
      try{
        const response=await fetch(created.uploadUrl,{method:"PUT",headers:{"Content-Type":created.contentType},body:entry.file});
        if(!response.ok)throw new Error("Upload failed for "+name+" (HTTP "+response.status+").");
        await bucketAction("finish_upload",{id:created.item.id});
        analyticsBucketItems.push(created.item);
      }catch(error){
        await bucketAction("delete",{id:created.item.id}).catch(()=>{});
        throw error;
      }
      uploaded++;
    }
    status.textContent="Uploaded "+uploaded+" item(s) successfully.";
    if(!popupVisible)alert("Uploaded "+uploaded+" item(s) into "+(analyticsBucketItems.find(item=>item.id===parentId)?.name||"the selected folder")+".");
    renderBucketStructure();updateBucketCounts();
    setTimeout(()=>{if(!bucketUploadBusy)closeBucketUpload();},900);
  }catch(error){
    status.textContent="Upload stopped: "+error.message;
    if(!popupVisible)alert("Upload stopped: "+error.message);
    renderBucketStructure();updateBucketCounts();
  }finally{bucketUploadBusy=false;}
}
async function refreshAnalyticsBuckets(){
  try{
    if(!analyticsBucketRootId){
      const {data:structure,error:structureError}=await supabase.functions.invoke(
        "coolanas-files-b2",{body:{action:"ensure_structure"}});
      if(structureError||structure?.error)throw new Error(structure?.error||structureError.message);
      analyticsBucketRootId=structure?.exhibitionsId||null;
    }
    const {data,error}=await supabase.functions.invoke(
      "coolanas-files-b2",{body:{action:"list"}});
    if(error||data?.error)throw new Error(data?.error||error.message);
    analyticsBucketItems=Array.isArray(data?.items)?data.items:[];
    const pendingBucketChanges=await bucketQueueRead().catch(()=>[]);
    for(const pending of pendingBucketChanges.filter(entry=>entry.userId===session.user.id).sort((a,b)=>a.createdAt-b.createdAt)){
      if(pending.type==="delete"){
        const removed=bucketDescendantIds(pending.itemId);
        analyticsBucketItems=analyticsBucketItems.filter(item=>!removed.has(item.id));
      }else{
        const item=analyticsBucketItems.find(value=>value.id===pending.itemId);
        if(item)Object.assign(item,pending.changes||{});
      }
    }
    saveAnalyticsBucketCache();
    renderAnalyticsBucketCounts();
    $("bucket-list").replaceChildren();
    renderBucketStructure();
    await loadSharedBucketStructures();
  }catch(error){
    if(!analyticsBucketItems.length){
      $("bucket-count").textContent="—";
      $("file-count").textContent="—";
      $("bucket-list").replaceChildren();
      $("bucket-tree").textContent=error.message||"Could not load your buckets.";
    }else console.warn("Background analytics bucket refresh failed:",error);
  }
}
async function loadBuckets(){
  let cached=null;
  try{cached=JSON.parse(localStorage.getItem(analyticsBucketCacheKey)||"null");}catch{}
  const cacheApplied=applyAnalyticsBucketCache(cached);
  // A cache hit is not a completed navigation: wait for the bucket sync too.
  await refreshAnalyticsBuckets();
}

bindPlanGraphControls();
renderTimer();
renderMonthlyChart();
renderPeriodSections();
renderCalendar();
// The chart, plan, calendar, task, and bucket renderers read their
// account-scoped local caches before their first await. Release navigation as
// soon as that cached UI is painted; reconcile with Supabase in the background.
void Promise.allSettled([
  loadCloudAnalytics(),
  loadCalendarSubjectColours().then(() => { renderCalendarDetails(); renderPeriodSections(); }),
  loadCalendarTasks().then(renderCalendarDetails),
  loadBuckets(),
  initialAnalyticsMailLoad
]);
window.CoolanasLoading?.end(analyticsLoadingToken);
document.addEventListener("visibilitychange", () => { if (!document.hidden) void loadCalendarTasks().then(renderCalendarDetails); });
window.addEventListener("focus", () => { void loadCalendarTasks().then(renderCalendarDetails); });
setInterval(() => {
  renderTimer();
  renderMonthlyChart();
  renderPeriodSections();
  // Do not call renderCalendar() on the live timer. It rebuilds
  // #calendar-details-content and destroys any task input currently focused.
  if(selectedCalendarDate){
    const key=calendarDateKey(selectedCalendarDate);
    if(key===calendarDateKey(new Date())){
      const totals=readDailyTotals(),subjects=readDailySubjects();
      const entries=Object.entries(subjects[key]||{}).sort((a,b)=>Number(b[1])-Number(a[1]));
      renderSelectedDayOverview(key,Number(totals[key])||0,entries);
    }
  }
}, 1000);
setInterval(() => {
  void loadCloudAnalytics();
}, 30000);
setInterval(loadBuckets, 60000);
async function refreshAnalyticsStopwatch(){
  try{
    const {data,error}=await supabase.rpc("coolanas_account_stopwatch_action",{p_action:"get"});
    if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(!row)return;
    const startedAt=row.started_at?Date.parse(row.started_at):null;
    localStorage.setItem(accountKey("coolanas-study-stopwatch-v1"),JSON.stringify({
      elapsed:Math.max(0,Number(row.elapsed_ms)||0),
      startedAt:Number.isFinite(startedAt)?startedAt:null,
      version:Math.max(0,Number(row.version)||0)
    }));
    renderTimer();renderMonthlyChart();renderPeriodSections();
  }catch(error){console.warn("Could not refresh the shared stopwatch:",error);}
}
supabase.channel("coolanas-analytics-stopwatch-" + session.user.id)
  .on("postgres_changes",{
    event:"*",schema:"public",table:"coolanas_account_stopwatches",
    filter:"user_id=eq." + session.user.id
  },()=>{void refreshAnalyticsStopwatch();})
  .subscribe(status=>{
    if(status==="SUBSCRIBED")void refreshAnalyticsStopwatch();
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")
      console.warn("Analytics stopwatch Realtime status:",status);
  });
setInterval(()=>{if(document.visibilityState==="visible")void refreshAnalyticsStopwatch();},30000);
supabase.channel("coolanas-analytics-data-" + session.user.id)
  .on("postgres_changes", {
    event:"*",schema:"public",table:"coolanas_dashboard_data",
    filter:"user_id=eq." + session.user.id
  }, () => {
    void loadCloudAnalytics();
    void loadCalendarSubjectColours().then(() => { renderCalendarDetails(); renderPeriodSections(); });
    void loadCalendarTasks().then(renderCalendarDetails);
  })
  .subscribe(status => {
    if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")
      console.warn("Analytics Realtime status:",status);
  });
supabase.channel("coolanas-analytics-buckets-" + session.user.id)
  .on("postgres_changes", {
    event:"*",schema:"public",table:"coolanas_files",
    filter:"owner_id=eq." + session.user.id
  }, () => { void refreshAnalyticsBuckets(); })
  .subscribe(status => {
    if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")
      console.warn("Analytics bucket Realtime status:",status);
  });


// On desktop, consolidate navigation and account controls into a fixed
// top bar only after scrolling past the opening section.
const analyticsTopbar = document.querySelector(".site-topbar");
if (analyticsTopbar) {
  const updateAnalyticsTopbar = () => {
    const active = window.innerWidth >= 641 && window.scrollY > 80;
    analyticsTopbar.classList.toggle("is-scrolled", active);
    document.body.classList.toggle("site-nav-scrolled", active);
  };
  window.addEventListener("scroll", updateAnalyticsTopbar, {passive: true});
  window.addEventListener("resize", updateAnalyticsTopbar);
  updateAnalyticsTopbar();
}
