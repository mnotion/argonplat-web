const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
let dashboardLoadingToken = window.CoolanasLoading?.begin("dashboard") ?? null;
const {createClient} = await import("https://esm.sh/@supabase/supabase-js@2.119.0?bundle");
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    experimental: {passkey: true}
  }
});
let dashboardOfflineFallback = false;
const canSyncDashboard = () => navigator.onLine && !dashboardOfflineFallback;
function markDashboardOffline() {
  dashboardOfflineFallback = true;
  supabase.realtime.disconnect();
}
function startCoolanasPresence(session){
  if(!session?.user)return;
  const send=async()=>{
    if(document.visibilityState!=="visible" || !canSyncDashboard())return;
    const {error}=await supabase.rpc("coolanas_set_user_presence");
    if(error)console.warn("Could not update Coolanas presence:",error.message);
  };
  send().catch(console.warn);
  setInterval(()=>send().catch(console.warn),30000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")send().catch(console.warn);});
}

// Google sign-in return and username setup.
const accountStatus = document.getElementById("account-status");
const usernameForm = document.getElementById("username-form");
const usernameModal = document.getElementById("username-modal");
const usernameInput = document.getElementById("username-input");
const usernameError = document.getElementById("username-error");
const usernameSubmit = document.getElementById("username-submit");
const callbackParams = new URLSearchParams(location.search);
const callbackCode = callbackParams.get("code");
const callbackError = callbackParams.get("error_description") || callbackParams.get("error");
const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
const isAuthCallback = Boolean(callbackCode || callbackError || hashParams.has("access_token"));
async function getCallbackSession() {
  if (callbackError) {
    throw new Error(callbackError);
  }
  if (callbackCode) {
    const {data, error} = await supabase.auth.exchangeCodeForSession(callbackCode);
    if (error) throw error;
    return data.session || null;
  }
  const accessToken = hashParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token");
  if (accessToken && refreshToken) {
    const {data, error} =
        await supabase.auth.setSession({access_token: accessToken, refresh_token: refreshToken});
    if (error) throw error;
    return data.session || null;
  }
  const {data: {session}, error} = await supabase.auth.getSession();
  if (error) throw error;
  return session;
}
function readCachedAuthSession() {
  try {
    const stored = JSON.parse(
      localStorage.getItem("sb-nacwftrsdpglzrhasmit-auth-token") || "null");
    const session = stored?.currentSession || stored?.session || stored;
    return session?.user?.id ? session : null;
  } catch {
    return null;
  }
}
async function getDashboardSession() {
  const cached = readCachedAuthSession();
  if (cached) {
    // The local Supabase session is enough to paint this account's cached
    // dashboard. Refresh tokens in the background instead of holding the
    // navigation loader behind an auth/network round trip.
    if (!navigator.onLine) markDashboardOffline();
    else supabase.auth.getSession().then(({error}) => {
      if (error) console.warn("Session refresh deferred:", error.message);
    }).catch(error => console.warn("Session refresh deferred:", error));
    return cached;
  }
  if (!navigator.onLine) return null;
  // Never let a stalled Supabase auth lock hold the entire dashboard behind
  // the navigation loader. A cached session was checked above; without one,
  // fail closed after a short bounded check.
  const result = await Promise.race([
    supabase.auth.getSession(),
    new Promise((_, reject) => window.setTimeout(
      () => reject(new Error("Session check timed out. Please refresh and try again.")), 5000))
  ]);
  if (result.error) throw result.error;
  return result.data.session || null;
}
function validateUsername(value) {
  const length = [...value].length;
  if (length < 4 || length > 100) return "Username must be 4–100 characters.";
  if (/\s/u.test(value)) return "Spaces are not allowed.";
  if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u.test(value))
    return "Emojis are not allowed.";
  return "";
}
async function requireUsername(session) {
  const usernameCacheKey = "coolanas-profile-username-v1:" + session.user.id;
  const cachedUsername = localStorage.getItem(usernameCacheKey) || "";
  // A previously authenticated, locally cached session is sufficient to open
  // the dashboard offline; username verification can resume on reconnect.
  if (!canSyncDashboard()) return;
  let profile = null;
  try {
    const result = await Promise.race([
      supabase.from("profiles").select("username").eq("id", session.user.id).maybeSingle(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Profile request timed out.")), 4000))
    ]);
    if (result.error) throw result.error;
    profile = result.data;
    const username = profile?.username || "";
    if (username) localStorage.setItem(usernameCacheKey, username);
  } catch (error) {
    if (cachedUsername) {
      console.warn("Using the cached account username while offline:", error.message);
      return;
    }
    throw error;
  }
  // Only a username explicitly saved in the Coolanas profiles table counts.
  // OAuth provider metadata (for example, a Discord handle) is not a Coolanas username.
  if (profile?.username) {
    return;
  }
  accountStatus.textContent = "One more step: create your Coolanas username.";
  usernameModal.hidden = false;
  usernameSubmit.disabled = false;
  usernameInput.focus();
  await new Promise((resolve) => {
    usernameForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const username = usernameInput.value;
      const validation = validateUsername(username);
      if (validation) {
        usernameError.textContent = validation;
        return;
      }
      usernameSubmit.disabled = true;
      usernameError.textContent = "Checking username…";
      try {
        // Username onboarding must not depend on coolanas-files-b2:
        // that function requires a username to resolve the permanent storage
        // prefix, so invoking it before the first username exists is circular.
        // Save the profile directly through the user's authenticated RLS policy.
        const {error: updateError} =
            await supabase.from("profiles").update({username}).eq("id", session.user.id);
        if (updateError) {
          if (/duplicate key|profiles_username_lower_key|profiles_username_key/i.test(
                  updateError.message))
            throw new Error("That username is already taken.");
          throw updateError;
        }
        const {error: metadataError} = await supabase.auth.updateUser({data: {username}});
        if (metadataError)
          console.warn("Username profile saved; auth metadata sync failed:", metadataError.message);
        localStorage.setItem(usernameCacheKey, username);
        usernameError.textContent = "";
        usernameModal.hidden = true;
        resolve();
      } catch (error) {
        usernameError.textContent = error?.message || "Could not save username.";
        usernameSubmit.disabled = false;
      }
    });
  });
}
// Mail notifications and invitation responses.
const mailButton = document.getElementById("mail-button");
const mailPopover = document.getElementById("mail-popover");
mailButton.addEventListener("click", () => {
  const opening = mailPopover.hidden;
  mailPopover.hidden = !opening;
  mailButton.setAttribute("aria-expanded", String(opening));
  if (opening) refreshMail(true);
});
const mailNotifications = document.getElementById("mail-notifications");
const mailUnreadIndicator = document.getElementById("mail-unread-indicator");
function setMailUnreadIndicator(hasUnread) {
  mailUnreadIndicator.classList.toggle("visible", Boolean(hasUnread));
  mailButton.setAttribute(
      "aria-label", hasUnread ? "Open mail (unread notifications)" : "Open mail");
}
async function refreshMail(markVisibleAsRead = false) {
  if (!canSyncDashboard()) return;
  try {
    const {data, error} =
        await supabase.functions.invoke("coolanas-files-b2", {body: {action: "mail_list"}});
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    const notifications = data?.notifications || [];
    setMailUnreadIndicator(notifications.some(notification => !notification.read_at));
    mailNotifications.replaceChildren();
    if (!notifications.length) {
      const empty = document.createElement("p");
      empty.className = "mail-empty";
      empty.textContent = "No new mails.";
      mailNotifications.append(empty);
      return;
    }
    const markReadRequests = [];
    for (const notification of notifications) {
      const card = document.createElement("article");
      card.className = "mail-notification" + (notification.read_at ? "" : " unread");
      const title = document.createElement("h3");
      title.textContent = notification.title || "Coolanas notification";
      const message = document.createElement("p");
      message.textContent = notification.message || "";
      card.append(title, message);
      const status = notification.payload?.invitation_status;
      if (notification.type === "bucket_invitation" && status === "pending" &&
          notification.invitation_id) {
        const actions = document.createElement("div");
        actions.className = "mail-notification-actions";
        const accept = document.createElement("button");
        accept.type = "button";
        accept.textContent = "Accept";
        const decline = document.createElement("button");
        decline.type = "button";
        decline.className = "secondary";
        decline.textContent = "Decline";
        const respond = async (response) => {
          accept.disabled = true;
          decline.disabled = true;
          try {
            const {data: result, error: responseError} =
                await supabase.functions.invoke("coolanas-files-b2", {
                  body: {
                    action: "bucket_invitation_respond",
                    invitationId: notification.invitation_id,
                    response
                  }
                });

            if (responseError) throw responseError;
            if (result?.error) throw new Error(result.error);
            await refreshMail();
          } catch (error) {
            const feedback = document.createElement("span");
            feedback.className = "mail-notification-status";
            feedback.textContent = error.message || "Could not update this invitation.";
            card.append(feedback);
            accept.disabled = false;
            decline.disabled = false;
          }
        };
        accept.addEventListener("click", () => respond("accept"));
        decline.addEventListener("click", () => respond("decline"));
        actions.append(accept, decline);
        card.append(actions);
      } else if (notification.type === "bucket_invitation" && status) {
        const label = document.createElement("span");
        label.className = "mail-notification-status";
        label.textContent = (status === "accepted" || status === "accept") ? "Invitation accepted" :
            (status === "declined" || status === "decline")                ? "Invitation declined" :
            status === "revoked"                                           ? "Access withdrawn" :
                                                                             "";

        card.append(label);
      }
      if (markVisibleAsRead && !notification.read_at)
        markReadRequests.push(supabase.functions.invoke(
            "coolanas-files-b2",
            {body: {action: "mail_mark_read", notificationId: notification.id}}));

      mailNotifications.append(card);
    }
    if (markReadRequests.length) {
      await Promise.all(markReadRequests);
      await refreshMail(false);
    }
  } catch (error) {
    mailNotifications.replaceChildren();
    const empty = document.createElement("p");
    empty.className = "mail-empty";
    empty.textContent = error.message || "Could not load mail.";
    mailNotifications.append(empty);
  }
}
refreshMail();
setInterval(() => refreshMail(), 30000);
document.addEventListener("click", event => {
  if (!mailPopover.hidden && !mailPopover.contains(event.target) &&
      !mailButton.contains(event.target)) {
    mailPopover.hidden = true;
    mailButton.setAttribute("aria-expanded", "false");
  }
});
// Profile menu, account activity, and appearance.
const profileButton = document.getElementById("profile-button");
const profileDrawer = document.getElementById("profile-drawer");
const profileBackdrop = document.getElementById("profile-backdrop");
const profilePictureInput = document.getElementById("profile-picture-input");
const profileAvatar = document.getElementById("profile-avatar");
const drawerAvatar = document.getElementById("drawer-avatar");
const avatarFallback = document.getElementById("profile-avatar-fallback");
const drawerAvatarFallback = document.getElementById("drawer-avatar-fallback");
const removePfpButton = document.getElementById("remove-pfp");
function applyTheme(mode) {
  document.documentElement.classList.toggle("dark-mode", mode === "dark");
  document.documentElement.dataset.theme = mode;

}
applyTheme(window.CoolanasTheme?.get() || "light");
window.addEventListener("coolanas:themechange", event => applyTheme(event.detail?.mode || "light"));
window.addEventListener("storage", event => {
  if (event.key === "coolanas-theme") applyTheme(event.newValue === "dark" ? "dark" : "light");
});
let googleAvatarUrl = "";
function setAvatar(url) {
  for (const img of [profileAvatar, drawerAvatar]) {
    img.onerror = null;
    if (url) {
      img.src = url;
      img.hidden = false;
      img.onerror = () => {
        img.onerror = null;
        if (customProfilePicture && googleAvatarUrl && url !== googleAvatarUrl) {
          customProfilePicture = false;
          setAvatar(googleAvatarUrl);
        } else {
          img.hidden = true;
          avatarFallback.hidden = true;
          drawerAvatarFallback.hidden = true;
        }
      };
    } else {
      img.removeAttribute("src");
      img.hidden = true;
    }
  }
  avatarFallback.hidden = Boolean(url);
  drawerAvatarFallback.hidden = Boolean(url);
  removePfpButton.hidden = !customProfilePicture;
}
let customProfilePicture = false;
async function profileAction(action, payload = {}) {
  const {data, error} =
      await supabase.functions.invoke("coolanas-files-b2", {body: {action, ...payload}});
  if (error) throw new Error(error.message || "Profile picture request failed.");
  if (data?.error) throw new Error(data.error);
  return data;
}
async function refreshProfilePicture() {
  const result = await profileAction("profile_picture_get");
  customProfilePicture = Boolean(result.exists && result.url);
  setAvatar(customProfilePicture ? result.url : googleAvatarUrl);
}
function loadContributionGraph() {
  const grid = document.getElementById("contribution-grid");
  const today = new Date();
  const yearStart = new Date(2026, 0, 1);
  const yearEnd = new Date(2027, 0, 1);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const firstWeekday = (yearStart.getDay() + 6) % 7;
  grid.replaceChildren();
  let tooltip = document.getElementById("contribution-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.id = "contribution-tooltip";
    tooltip.className = "contribution-tooltip";
    tooltip.setAttribute("role", "status");
    document.body.appendChild(tooltip);
  }
  const hideTooltip = () => tooltip.classList.remove("visible");
  function positionTooltip(event) {
    if (event.pointerType === "touch") return;
    const offset = 12;
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const left = Math.min(window.innerWidth - width - 8, event.clientX + offset);
    const top = Math.max(8, event.clientY - height - offset);
    tooltip.style.left = Math.max(8, left) + "px";
    tooltip.style.top = top + "px";
  }
  for (let i = 0; i < firstWeekday; i++) {
    const blank = document.createElement("span");
    blank.className = "contribution-day empty";
    blank.setAttribute("aria-hidden", "true");
    grid.appendChild(blank);
  }
  for (let date = new Date(yearStart); date < yearEnd; date.setDate(date.getDate() + 1)) {
    const cell = document.createElement("span");
    cell.className = "contribution-day";
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (day < todayStart) cell.classList.add("passed");
    if (day.getTime() === todayStart.getTime()) cell.classList.add("today");
    const dateKey = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
        String(date.getDate()).padStart(2, "0");
    cell.dataset.date = dateKey;
    const dateLabel =
        date.toLocaleDateString(undefined, {year: "numeric", month: "long", day: "numeric"});
    cell.setAttribute("aria-label", dateLabel + (day < todayStart ? ", passed" : ""));
    cell.addEventListener("pointerenter", event => {
      if (event.pointerType === "touch") return;
      tooltip.textContent = dateLabel;
      tooltip.classList.add("visible");
      positionTooltip(event);
    });
    cell.addEventListener("pointermove", positionTooltip);
    cell.addEventListener("pointerleave", hideTooltip);
    cell.addEventListener("focus", () => {
      tooltip.textContent = dateLabel;
      tooltip.classList.add("visible");
      const rect = cell.getBoundingClientRect();
      positionTooltip({clientX: rect.right, clientY: rect.top, pointerType: "mouse"});
    });
    cell.addEventListener("blur", hideTooltip);
    grid.appendChild(cell);
  }
  // Apply locally cached daily totals so the yearly view is populated offline.
  const dailyKey = "coolanas-study-daily-time-v1:" + activeAccountId;
  let daily = {};
  try {
    const cached = JSON.parse(localStorage.getItem(dailyKey) || "{}");
    if (cached && typeof cached === "object" && !Array.isArray(cached)) daily = cached;
  } catch {}
  for (const cell of grid.querySelectorAll(".contribution-day[data-date]")) {
    const minutes = Math.round(Math.max(0, Number(daily[cell.dataset.date]) || 0) / 60000);
    const level = minutes >= 180 ? 4 : minutes >= 120 ? 3 : minutes >= 60 ? 2 : minutes > 0 ? 1 : 0;
    cell.dataset.level = String(level);
    cell.classList.toggle("studied", level > 0);
    cell.style.setProperty("--contribution-level", String(level));
    const label = cell.getAttribute("aria-label") || cell.dataset.date;
    cell.setAttribute("aria-label", label + (minutes ? ", " + minutes + " minutes studied" : ", no study time recorded"));
  }
}
// Lightweight YPT-style stopwatch. Elapsed time is persisted locally and
// recalculated from timestamps, so it remains accurate when the tab sleeps.
function setupStudyStopwatch() {
  const timeEl = document.getElementById("study-stopwatch-time");
  const resetButton = document.getElementById("study-stopwatch-reset");
  const stopwatchPanel = document.querySelector(".study-stopwatch");
  // Move the stopwatch out of <main>. Focus mode hides and layers the main
  // content; keeping controls as a direct body child avoids trapped stacking
  // contexts and invisible siblings intercepting pointer input.
  if (stopwatchPanel && stopwatchPanel.parentElement !== document.body)
    document.body.appendChild(stopwatchPanel);
  const storageKey = "coolanas-study-stopwatch-v1:" + activeAccountId;
  const localOnlyStopwatchKey = "coolanas-study-local-only-stopwatch-v1:" + activeAccountId;
  const timerDeviceStorageKey = "coolanas-timer-device-id-v1:" + activeAccountId;
  let timerDeviceId = localStorage.getItem(timerDeviceStorageKey);
  if (!timerDeviceId) {
    timerDeviceId = crypto.randomUUID();
    localStorage.setItem(timerDeviceStorageKey, timerDeviceId);
  }
  const createTimerOperationId = () => crypto.randomUUID();
  let localOnlyStopwatch = localStorage.getItem(localOnlyStopwatchKey) === "1";
  let state = {
    elapsed: 0, startedAt: null, version: 0,
    controllerDeviceId: null, controllerPlatform: null,
    controllerLastSeenAt: null, controllerEpoch: 0,
    activeSessionId: null, controllerDisconnected: false
  };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && typeof saved.elapsed === "number") {
      state = {
        elapsed: Math.max(0, saved.elapsed),
        startedAt: Number.isFinite(saved.startedAt) ? saved.startedAt : null,
        version: Number.isFinite(saved.version) ? saved.version : 0,
        controllerDeviceId: typeof saved.controllerDeviceId === "string" ? saved.controllerDeviceId : null,
        controllerPlatform: typeof saved.controllerPlatform === "string" ? saved.controllerPlatform : null,
        controllerLastSeenAt: Number.isFinite(saved.controllerLastSeenAt) ? saved.controllerLastSeenAt : null,
        controllerEpoch: Number.isFinite(saved.controllerEpoch) ? saved.controllerEpoch : 0,
        activeSessionId: typeof saved.activeSessionId === "string" ? saved.activeSessionId : null,
        controllerDisconnected: saved.controllerDisconnected === true
      };
    }
  } catch (error) {
    console.warn("Could not restore stopwatch display cache:", error);
  }
  if (!navigator.onLine && state.startedAt) {
    localOnlyStopwatch = true;
    try { localStorage.setItem(localOnlyStopwatchKey, "1"); } catch {}
  }
  let serverClockOffsetMs = 0;
  let sharedStopwatchChannel = null, stopwatchReady = true, stopwatchActionRevision = 0;
  let sharedStopwatchCloudReady = false;
  const analyticsCheckpointKey="coolanas-study-analytics-checkpoint-v1:"+activeAccountId;
  const stopwatchRecoveryActionsKey="coolanas-study-stopwatch-recovery-actions-v1:"+activeAccountId;
  function readStopwatchRecoveryActions(){
    try{
      const value=JSON.parse(localStorage.getItem(stopwatchRecoveryActionsKey)||"[]");
      if(!Array.isArray(value))return [];
      const normalized=value.flatMap(item=>{
        if(typeof item==="string"&&["start","pause","reset"].includes(item))
          return [{action:item,actionAtMs:Date.now()+serverClockOffsetMs,operationId:createTimerOperationId(),subject:null}];
        if(!item||!["start","pause","reset"].includes(item.action))return [];
        return [{
          action:item.action,
          actionAtMs:Number.isFinite(item.actionAtMs)?item.actionAtMs:Date.now()+serverClockOffsetMs,
          operationId:typeof item.operationId==="string"?item.operationId:createTimerOperationId(),
          subject:typeof item.subject==="string"?item.subject:null
        }];
      });
      // Convert pre-update string-only entries once so retries reuse the same operation ID.
      if(JSON.stringify(value)!==JSON.stringify(normalized))
        localStorage.setItem(stopwatchRecoveryActionsKey,JSON.stringify(normalized));
      return normalized;
    }catch(error){
      console.warn("Could not read pending stopwatch recovery actions:",error);
      return [];
    }
  }
  function queueStopwatchRecoveryAction(action,actionAtMs,operationId,subject){
    if(!["start","pause","reset"].includes(action))return;
    try{
      const actions=readStopwatchRecoveryActions();
      actions.push({action,actionAtMs,operationId,subject:subject||null});
      localStorage.setItem(stopwatchRecoveryActionsKey,JSON.stringify(actions.slice(-100)));
    }catch(error){console.warn("Could not queue stopwatch recovery action:",error);}
  }
  async function replayStopwatchRecoveryActions(){
    const actions=readStopwatchRecoveryActions();
    for(const item of actions){
      const {error}=await supabase.rpc("coolanas_account_stopwatch_command",{
        p_action:item.action,
        p_device_id:timerDeviceId,
        p_platform:"web",
        p_operation_id:item.operationId,
        p_action_at:new Date(item.actionAtMs).toISOString(),
        p_subject:item.subject
      });
      if(error)throw error;
    }
    try{
      const current=readStopwatchRecoveryActions();
      const remaining=current.slice(actions.length);
      if(remaining.length)localStorage.setItem(stopwatchRecoveryActionsKey,JSON.stringify(remaining));
      else localStorage.removeItem(stopwatchRecoveryActionsKey);
    }catch(error){console.warn("Could not update recovered stopwatch actions:",error);}
  }
  let analyticsCheckpointAt=Number(localStorage.getItem(analyticsCheckpointKey))||0;
  function persistAnalyticsCheckpoint(value){
    analyticsCheckpointAt=Number(value)||0;
    try{
      if(analyticsCheckpointAt>0)localStorage.setItem(analyticsCheckpointKey,String(analyticsCheckpointAt));
      else localStorage.removeItem(analyticsCheckpointKey);
    }catch(error){console.warn("Could not persist the live study checkpoint:",error);}
  }
  function checkpointRunningSession({flush=true,keepalive=false}={}){
    if (state.startedAt && state.controllerDeviceId && state.controllerDeviceId !== timerDeviceId)
      return flush?flushPendingAnalytics({keepalive}):Promise.resolve();
    if (state.startedAt && window.coolanasSubjectState?.ready &&
        !window.coolanasSubjectState.selected) {
      void accountStopwatchAction("pause");
      return flush?flushPendingAnalytics({keepalive}):Promise.resolve();
    }
    if(!state.startedAt)return flush?flushPendingAnalytics({keepalive}):Promise.resolve();
    const now=Math.floor((Date.now()+serverClockOffsetMs)/1000)*1000;
    const stored=Number(localStorage.getItem(analyticsCheckpointKey))||0;
    const start=Math.max(state.startedAt,analyticsCheckpointAt,stored);
    if(now-start>=750){
      addIntervalToMonthly(start,now,{flush:false,eventPrefix:"live-"+Math.floor(state.startedAt)});
      persistAnalyticsCheckpoint(now);
    }
    return flush?flushPendingAnalytics({keepalive}):Promise.resolve();
  }
  const monthlyKey = "coolanas-study-monthly-time-v1:" + activeAccountId;
  function readMonthly() {
    try {
      const value = JSON.parse(localStorage.getItem(monthlyKey) || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch {
      return {};
    }
  }
  function monthKey(timestamp) {
    const date = new Date(timestamp);
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  }
  const dailyKey = "coolanas-study-daily-time-v1:" + activeAccountId,
        pendingKey = "coolanas-study-pending-analytics-v1:" + activeAccountId;
  function readDaily() {
    try {
      const value = JSON.parse(localStorage.getItem(dailyKey) || "{}");
      return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch {
      return {};
    }
  }

  const streakCard = document.getElementById("study-streak-card");
  const streakCount = document.getElementById("study-streak-count");
  const streakThresholdMs = 10 * 60 * 1000;
  function renderStudyStreak() {
    if (!streakCard || !streakCount) return;
    const daily = readDaily();
    const dayKey = date => date.getFullYear() + "-" +
      String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
    const today = new Date();
    const todayKey = dayKey(today);
    const activeDays = new Set(Object.entries(daily)
      .filter(([date, duration]) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number(duration) >= streakThresholdMs)
      .map(([date]) => date));
    let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!activeDays.has(todayKey)) cursor.setDate(cursor.getDate() - 1);
    let current = 0;
    while (activeDays.has(dayKey(cursor))) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    }
    streakCount.textContent = String(current);
    let tier = "base";
    if (current >= 28) tier = "blue28";
    else if (current >= 21) tier = "red21";
    else if (current >= 14) tier = "red14";
    else if (current >= 7) tier = "red7";
    else if (current >= 3) tier = "red3";
    else if (current >= 1) tier = "fire";
    streakCard.dataset.tier = tier;

    const week = document.getElementById("study-streak-week");
    if (week) {
      const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const firstDay = new Date(todayDate);
      firstDay.setDate(todayDate.getDate() - 6);
      week.innerHTML = "";
      for (let offset = 0; offset < 7; offset++) {
        const date = new Date(firstDay);
        date.setDate(firstDay.getDate() + offset);
        const key = dayKey(date);
        const done = activeDays.has(key);
        const isToday = key === todayKey;
        const item = document.createElement("div");
        item.className = "study-streak-day" + (done ? " is-done" : "") + (isToday ? " is-today" : "");
        item.setAttribute("aria-label", labels[date.getDay()] + (done ? ", study goal completed" : isToday ? ", today" : ", no completed study goal"));
        const day = document.createElement("span");
        day.className = "study-streak-day-name";
        day.textContent = labels[date.getDay()];
        const state = document.createElement("span");
        state.className = "study-streak-day-state";
        state.textContent = done ? "✓" : isToday ? "" : "·";
        item.append(day, state);
        week.append(item);
      }
    }
    streakCard.setAttribute("aria-label", current + " consecutive study " +
      (current === 1 ? "day" : "days") + ". Weekly activity shown for the last seven days. A day counts after 10 minutes of study.");
  }
  renderStudyStreak();
  const pendingDbName = "coolanas-study-analytics-sync-v1:" + activeAccountId;
  const pendingDbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable."));
      return;
    }
    const request = indexedDB.open(pendingDbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("records"))
        db.createObjectStore("records", {keyPath: "eventId"});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open analytics queue."));
  });
  let pendingWritePromise = Promise.resolve();
  let legacyPendingMigrated = false;
  function savePending(records) {
    if (!legacyPendingMigrated) {
      legacyPendingMigrated = true;
      try {
        const legacy = JSON.parse(localStorage.getItem(pendingKey) || "[]");
        if (Array.isArray(legacy)) records = [...legacy, ...records];
      } catch {}
    }
    const seen = new Set();
    const unique = records.filter(record => {
      if (!record?.eventId || seen.has(record.eventId)) return false;
      seen.add(record.eventId);
      return true;
    });
    pendingWritePromise = pendingWritePromise.catch(() => {}).then(async () => {
      const db = await pendingDbPromise;
      await new Promise((resolve, reject) => {
        const transaction = db.transaction("records", "readwrite");
        const store = transaction.objectStore("records");
        for (const record of unique) store.put(record);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    });
    // Keep a bounded fallback/migration copy; IndexedDB holds the full queue.
    try {
      const current = JSON.parse(localStorage.getItem(pendingKey) || "[]");
      const fallback = Array.isArray(current) ? current : [];
      const fallbackById = new Map(fallback.map(record => [record.eventId, record]));
      for (const record of unique) fallbackById.set(record.eventId, record);
      localStorage.setItem(pendingKey, JSON.stringify([...fallbackById.values()].slice(-500)));
    } catch (error) {
      console.warn("Could not write the analytics queue fallback:", error);
    }
    pendingWritePromise.catch(error => {
      console.warn("Could not persist study-time queue in IndexedDB:", error);
    });
    return pendingWritePromise;
  }
  function queueInterval(start, end, eventPrefix = "session") {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
    const pending = [];
    const hourlyKey = "coolanas-study-daily-hours-v1:" + activeAccountId;
    const minuteKey = "coolanas-study-daily-minutes-v1:" + activeAccountId;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    let allHours = {}, allMinutes = {}, allTimeZones = {};
    try {
      const value = JSON.parse(localStorage.getItem(hourlyKey) || "{}");
      if (value && typeof value === "object" && !Array.isArray(value)) allHours = value;
    } catch {}
    try {
      const value = JSON.parse(localStorage.getItem(minuteKey) || "{}");
      if (value && typeof value === "object" && !Array.isArray(value)) allMinutes = value;
    } catch {}
    const timeZoneKey = "coolanas-study-daily-time-zones-v1:" + activeAccountId;
    try {
      const value = JSON.parse(localStorage.getItem(timeZoneKey) || "{}");
      if (value && typeof value === "object" && !Array.isArray(value)) allTimeZones = value;
    } catch {}

    let cursor = start;
    while (cursor < end) {
      const date = new Date(cursor),
            next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime(),
            segmentEnd = Math.min(end, next),
            dateKey = monthKey(cursor) + "-" + String(date.getDate()).padStart(2, "0"),
            hourlyMs = {}, minuteMs = {};
      let hourCursor = cursor;
      while (hourCursor < segmentEnd) {
        const hourDate = new Date(hourCursor),
              nextHour = new Date(
                  hourDate.getFullYear(), hourDate.getMonth(), hourDate.getDate(),
                  hourDate.getHours() + 1).getTime(),
              hourEnd = Math.min(segmentEnd, nextHour > hourCursor ? nextHour : segmentEnd),
              hour = String(hourDate.getHours());
        hourlyMs[hour] = (hourlyMs[hour] || 0) + Math.round(hourEnd - hourCursor);
        hourCursor = hourEnd;
      }
      let minuteCursor = cursor;
      while (minuteCursor < segmentEnd) {
        const minuteDate = new Date(minuteCursor),
              nextMinute = new Date(minuteDate.getFullYear(),minuteDate.getMonth(),minuteDate.getDate(),
                minuteDate.getHours(),minuteDate.getMinutes()+1).getTime(),
              minuteEnd = Math.min(segmentEnd,nextMinute>minuteCursor?nextMinute:segmentEnd),
              minuteOfDay = String(minuteDate.getHours()*60+minuteDate.getMinutes());
        minuteMs[minuteOfDay] = (minuteMs[minuteOfDay]||0)+Math.round(minuteEnd-minuteCursor);
        minuteCursor = minuteEnd;
      }

      if (!allHours[dateKey] || typeof allHours[dateKey] !== "object" ||
          Array.isArray(allHours[dateKey])) allHours[dateKey] = {};
      for (const [hour, duration] of Object.entries(hourlyMs)) {
        allHours[dateKey][hour] =
            (Number(allHours[dateKey][hour]) || 0) + duration;
      }
      if (!allMinutes[dateKey] || typeof allMinutes[dateKey] !== "object" ||
          Array.isArray(allMinutes[dateKey])) allMinutes[dateKey] = {};
      for (const [minute,duration] of Object.entries(minuteMs)) {
        allMinutes[dateKey][minute]=(Number(allMinutes[dateKey][minute])||0)+duration;
      }
      allTimeZones[dateKey]=timeZone;
      const subject = window.coolanasSubjectState?.selected || "Unassigned";
      if(eventPrefix.startsWith("live-")){
        // Stable one-second event IDs make simultaneous tabs/devices idempotent
        // at the account document. Delayed clients can safely catch up missing seconds.
        let recordCursor=cursor;
        while(recordCursor<segmentEnd){
          const bucketEnd=Math.min(segmentEnd,(Math.floor(recordCursor/1000)+1)*1000);
          const durationMs=Math.max(1,Math.round(bucketEnd-recordCursor));
          const recordDate=new Date(recordCursor);
          const hour=String(recordDate.getHours());
          const minute=String(recordDate.getHours()*60+recordDate.getMinutes());
          pending.push({
            date:dateKey,durationMs,hourlyMs:{[hour]:durationMs},minuteMs:{[minute]:durationMs},
            timeZone,subject,eventId:eventPrefix+"-"+Math.floor(recordCursor/1000)
          });
          recordCursor=bucketEnd;
        }
      }else{
        const durationMs=Math.round(segmentEnd-cursor);
        pending.push({date:dateKey,durationMs,hourlyMs,minuteMs,timeZone,subject,eventId:eventPrefix+"-"+crypto.randomUUID()});
      }
      const subjectsKey = "coolanas-study-daily-subjects-v1:" + activeAccountId;
      let dailySubjects = {};
      try {
        const saved = JSON.parse(localStorage.getItem(subjectsKey) || "{}");
        if (saved && typeof saved === "object" && !Array.isArray(saved)) dailySubjects = saved;
      } catch {}
      if (!dailySubjects[dateKey] || typeof dailySubjects[dateKey] !== "object" || Array.isArray(dailySubjects[dateKey]))
        dailySubjects[dateKey] = {};
      dailySubjects[dateKey][subject] = (Number(dailySubjects[dateKey][subject]) || 0) + (segmentEnd - cursor);
      try { localStorage.setItem(subjectsKey, JSON.stringify(dailySubjects)); }
      catch (error) { console.warn("Could not save local subject study time:", error); }
      cursor = segmentEnd;
    }
    savePending(pending);
    try {
      localStorage.setItem(hourlyKey, JSON.stringify(allHours));
      localStorage.setItem(minuteKey, JSON.stringify(allMinutes));
      localStorage.setItem(timeZoneKey, JSON.stringify(allTimeZones));
    } catch (error) {
      console.warn("Could not save minute-level study time:", error);
    }
  }
  const migrationKey = "coolanas-analytics-cloud-reconciled-v1:" + activeAccountId;
  let analyticsFlushPromise = null;
  function readLocalAnalyticsSnapshot() {
    const readObject = key => {
      try {
        const value = JSON.parse(localStorage.getItem(key) || "{}");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch { return {}; }
    };
    return {
      daily:readDaily(),
      dailySubjects:readObject("coolanas-study-daily-subjects-v1:" + activeAccountId),
      dailyHours:readObject("coolanas-study-daily-hours-v1:" + activeAccountId),
      dailyMinutes:readObject("coolanas-study-daily-minutes-v1:" + activeAccountId),
      dailyTimeZones:readObject("coolanas-study-daily-time-zones-v1:" + activeAccountId),
      currentDate:monthKey(Date.now())+"-"+String(new Date().getDate()).padStart(2,"0")
    };
  }
  async function readPendingAnalytics() {
    await pendingWritePromise.catch(() => {});
    let fallback = [];
    try {
      const value = JSON.parse(localStorage.getItem(pendingKey) || "[]");
      if (Array.isArray(value)) fallback = value;
    } catch {}
    try {
      const db = await pendingDbPromise;
      const records = await new Promise((resolve, reject) => {
        const request = db.transaction("records", "readonly").objectStore("records").getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
      const seen = new Set();
      return [...fallback, ...records].filter(record => {
        if (!record?.eventId || seen.has(record.eventId)) return false;
        seen.add(record.eventId);
        return true;
      });
    } catch (error) {
      console.warn("Reading the IndexedDB analytics queue failed; using its fallback copy:", error);
      return fallback;
    }
  }
  async function removePendingAnalytics(eventIds) {
    const ids = [...eventIds].filter(Boolean);
    if (!ids.length) return;
    await pendingWritePromise.catch(() => {});
    try {
      const db = await pendingDbPromise;
      await new Promise((resolve, reject) => {
        const transaction = db.transaction("records", "readwrite");
        const store = transaction.objectStore("records");
        for (const id of ids) store.delete(id);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } catch (error) {
      console.warn("Could not remove acknowledged analytics records from IndexedDB:", error);
    }
    try {
      const current = JSON.parse(localStorage.getItem(pendingKey) || "[]");
      if (Array.isArray(current))
        localStorage.setItem(pendingKey, JSON.stringify(current.filter(record => !ids.includes(record.eventId))));
    } catch {}
  }
  async function postAnalyticsSync(payload, {keepalive = false} = {}) {
    const body = JSON.stringify({action:"analytics_sync", ...payload});
    if (keepalive) {
      const token = activeSession?.access_token;
      if (!token) throw new Error("No active sign-in token is available for the exit sync.");
      const response = await fetch(SUPABASE_URL + "/functions/v1/coolanas-files-b2", {
        method:"POST",
        keepalive:true,
        credentials:"omit",
        headers:{
          "Content-Type":"application/json",
          apikey:SUPABASE_PUBLISHABLE_KEY,
          Authorization:"Bearer " + token
        },
        body
      });
      let data = {};
      try { data = await response.json(); } catch {}
      if (!response.ok || data?.error)
        throw new Error(data?.error || "Cloud analytics sync failed (HTTP " + response.status + ").");
      return data;
    }
    const {data,error} = await supabase.functions.invoke("coolanas-files-b2", {
      body:{action:"analytics_sync", ...payload}
    });
    if (error || data?.error) throw new Error(data?.error || error?.message || "Cloud analytics sync failed.");
    return data;
  }
  async function flushPendingAnalytics({keepalive = false, includeSnapshot = false} = {}) {
    if (!canSyncDashboard()) return {success:false,offline:true};
    const run = async () => {
      let remaining = await readPendingAnalytics();
      let snapshotPending = !keepalive && localStorage.getItem(migrationKey) !== "1";
      let sentAny = false;
      do {
        const batch = remaining.slice(0, keepalive ? 20 : 100);
        if (!batch.length && !snapshotPending) break;
        const payload = {records:batch};
        if (snapshotPending) payload.snapshot = readLocalAnalyticsSnapshot();
        const result = await postAnalyticsSync(payload, {keepalive});
        sentAny = true;
        const sentIds = new Set(batch.map(record => record.eventId));
        await removePendingAnalytics(sentIds);
        if (snapshotPending) {
          localStorage.setItem(migrationKey, "1");
          snapshotPending = false;
        }
        remaining = await readPendingAnalytics();
        if (keepalive) break;
      } while (remaining.length);
      return {success:true,sentAny,remaining:(await readPendingAnalytics()).length};
    };
    // Exit requests use fetch(..., {keepalive:true}) even while a normal sync is
    // in progress. Event IDs make a repeated exit request idempotent on the server.
    if (keepalive) {
      try { return await run(); }
      catch (error) {
        console.warn("Final analytics sync will retry next time:", error);
        return {success:false,error};
      }
    }
    if (analyticsFlushPromise) return analyticsFlushPromise;
    analyticsFlushPromise = run().catch(error => {
      markDashboardOffline();
      console.warn("Study-time cloud sync deferred:", error);
      return {success:false,error};
    }).finally(() => { analyticsFlushPromise = null; });
    return analyticsFlushPromise;
  }
  let lastCloudAnalyticsBootstrapAt = 0;
  async function bootstrapCloudAnalytics() {
    if (!canSyncDashboard() || Date.now() - lastCloudAnalyticsBootstrapAt < 30000) return;
    lastCloudAnalyticsBootstrapAt = Date.now();
    try {
      // Completed study intervals are queued individually. Never upload the
      // whole browser cache as a snapshot here: it can resurrect stale dates
      // that were deliberately removed from the cloud account.
      const queuedSync = await flushPendingAnalytics({includeSnapshot:false});
      if (queuedSync?.success === false) return;
      const {data,error} = await supabase.functions.invoke("coolanas-files-b2", {
        body:{action:"analytics_get"}
      });
      if (error || data?.error) throw new Error(data?.error || error?.message || "Could not fetch cloud analytics.");
      const daily = data.daily && typeof data.daily === "object" && !Array.isArray(data.daily) ? data.daily : {};
      const dailySubjects = data.dailySubjects && typeof data.dailySubjects === "object" &&
        !Array.isArray(data.dailySubjects) ? data.dailySubjects : {};
      const dailyHours = data.dailyHours && typeof data.dailyHours === "object" &&
        !Array.isArray(data.dailyHours) ? data.dailyHours : {};
      // The pending event queue is flushed before this fetch. The cloud
      // snapshot is therefore authoritative here; merging the old browser
      // cache back with Math.max() resurrects dates removed on another device.
      localStorage.setItem(dailyKey, JSON.stringify(daily));
      localStorage.setItem(migrationKey, "1");
      const dailySubjectsKey = "coolanas-study-daily-subjects-v1:" + activeAccountId;
      const localSubjects = (() => { try { return JSON.parse(localStorage.getItem(dailySubjectsKey) || "{}"); } catch { return {}; } })();
      for (const [date,subjects] of Object.entries(localSubjects)) {
        if (!dailySubjects[date] || typeof dailySubjects[date] !== "object") dailySubjects[date] = {};
        for (const [subject,value] of Object.entries(subjects || {}))
          dailySubjects[date][subject] = Math.max(0, Number(dailySubjects[date][subject]) || 0, Number(value) || 0);
      }
      localStorage.setItem(dailySubjectsKey, JSON.stringify(dailySubjects));
      localStorage.setItem("coolanas-study-daily-hours-v1:" + activeAccountId, JSON.stringify(dailyHours));
      renderStudyStreak();
      const monthly = {};
      for (const [date,duration] of Object.entries(daily)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          const month = date.slice(0,7);
          monthly[month] = (Number(monthly[month]) || 0) + Math.max(0,Number(duration) || 0);
        }
      }
      localStorage.setItem(monthlyKey, JSON.stringify(monthly));
    } catch (error) {
      markDashboardOffline();
      console.warn("Could not load/sync account study analytics; retaining local totals:", error);
    }
  }
  function addIntervalToMonthly(start, end, {flush = true,eventPrefix="session"} = {}) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
    const totals = readMonthly();
    let cursor = start;
    while (cursor < end) {
      const date = new Date(cursor),
            next = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime(),
            segmentEnd = Math.min(end, next), key = monthKey(cursor);

      totals[key] = (Number(totals[key]) || 0) + (segmentEnd - cursor);
      cursor = segmentEnd;
    }
    try {
      localStorage.setItem(monthlyKey, JSON.stringify(totals));
    } catch (error) {
      console.warn("Could not save monthly study time:", error);
    }
    const daily = readDaily();
    cursor = start;
    while (cursor < end) {
      const date = new Date(cursor),
            next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime(),
            segmentEnd = Math.min(end, next),
            key = monthKey(cursor) + "-" + String(date.getDate()).padStart(2, "0");

      daily[key] = (Number(daily[key]) || 0) + (segmentEnd - cursor);
      cursor = segmentEnd;
    }
    try {
      localStorage.setItem(dailyKey, JSON.stringify(daily));
    } catch (error) {
      console.warn("Could not save daily study time:", error);
    }
    renderStudyStreak();
    queueInterval(start,end,eventPrefix);
    if (flush) void flushPendingAnalytics();
  }
  const elapsedNow = () =>
      state.elapsed + (state.startedAt ?
        Math.max(0, Date.now() + serverClockOffsetMs - state.startedAt) : 0);
  const format = milliseconds => {
    const total = Math.floor(milliseconds / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return [hours, minutes, seconds].map(value => String(value).padStart(2, "0")).join(":");
  };
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (error) {
      console.warn("Could not save stopwatch:", error);
    }
  }
  const hostStatus = document.createElement("div");
  hostStatus.id = "stopwatch-host-status";
  hostStatus.style.cssText = "font-size:11px;line-height:14px;text-align:center;opacity:.68;margin-top:3px;min-height:14px;visibility:hidden;pointer-events:none";
  timeEl.insertAdjacentElement("afterend",hostStatus);

  function render() {
    const displayTime = format(elapsedNow());
    const phoneIsOffline = state.startedAt && state.controllerPlatform === "android" && state.controllerDisconnected;
    hostStatus.textContent = phoneIsOffline ? "Phone offline" : "";
    hostStatus.style.visibility = phoneIsOffline ? "visible" : "hidden";
    // Keep digit nodes stable; only changed digits roll upward like a mechanical stopwatch.
    const digitValues = displayTime.replace(/:/g, "").split("");
    if (timeEl.querySelectorAll(".stopwatch-digit").length !== 6) {
      timeEl.replaceChildren();
      let digitIndex = 0;
      for (const char of displayTime) {
        if (char === ":") {
          const separator = document.createElement("span");
          separator.className = "stopwatch-separator";
          separator.textContent = ":";
          timeEl.appendChild(separator);
        } else {
          const digit = document.createElement("span");
          digit.className = "stopwatch-digit";
          digit.dataset.value = char;
          const face = document.createElement("span");
          face.className = "stopwatch-digit-face";
          face.textContent = char;
          digit.appendChild(face);
          digit.dataset.index = String(digitIndex++);
          timeEl.appendChild(digit);
        }
      }
    } else {
      timeEl.querySelectorAll(".stopwatch-digit").forEach((digit, index) => {
        const next = digitValues[index];
        if (digit.dataset.value === next) return;
        digit.dataset.value = next;
        const face = digit.firstElementChild;
        face.textContent = next;
        digit.classList.remove("is-rolling");
        void digit.offsetWidth;
        digit.classList.add("is-rolling");
      });
    }
    timeEl.setAttribute("aria-label", displayTime);
    const running = Boolean(state.startedAt);
    const paused = !running && state.elapsed > 0;
    const statusHint = document.getElementById("subject-selection-hint");
    if (statusHint && paused) {
      statusHint.textContent = "On a break";
      statusHint.classList.add("visible");
    } else if (statusHint && running && statusHint.textContent === "On a break") {
      statusHint.textContent = "";
      statusHint.classList.remove("visible");
    }
    const wasFocusMode = timeEl.dataset.focusMode === "true";
    // Fullscreen is a browser presentation state, not an active timer state.
    // Keep the dashboard visible after Reset even while the browser remains fullscreen.
    const isFocusMode = running || paused;
    document.body.classList.toggle("timer-running", running);
    document.body.classList.toggle("timer-paused", paused);
    document.body.classList.toggle("timer-idle", !running && !paused);
    document.body.classList.toggle("timer-focus", isFocusMode);
    if (isFocusMode && !wasFocusMode) {
      timeEl.classList.remove("timer-inflate");
      void timeEl.offsetWidth;
      timeEl.classList.add("timer-inflate");
    }
    timeEl.dataset.focusMode = String(isFocusMode);
    const label = running ? "Pause" : (state.elapsed > 0 ? "Resume" : "Start");
    timeEl.setAttribute("aria-label", label + " timer. Activate to " + label.toLowerCase() + ".");
    resetButton.hidden = !paused;
    // Do not replace the SVG on every render tick. Replacing the pointer target
    // every 250ms cancels clicks on the icon before the browser dispatches click.
    const iconState = running ? "pause" : "start";
    timeEl.setAttribute("aria-disabled", String(stopwatchActionPending || (!state.startedAt && !window.coolanasSubjectState?.ready)));
    timeEl.setAttribute("data-state", running ? "running" : (paused ? "paused" : "idle"));
    resetButton.disabled = stopwatchActionPending;
  }
  async function applyStopwatchRow(row) {
    if (!row) return;
    const serverNow = row.server_now ? Date.parse(row.server_now) : NaN;
    if (Number.isFinite(serverNow)) serverClockOffsetMs = serverNow - Date.now();
    state.elapsed = Math.max(0, Number(row.elapsed_ms) || 0);
    const nextStartedAt=row.started_at?Date.parse(row.started_at):null;
    // If another device paused/reset this browser's hosted session, flush the
    // final uncheckpointed tail against the action timestamp before dropping ownership.
    if (state.startedAt && !nextStartedAt && state.controllerDeviceId === timerDeviceId) {
      const actionEnd = row.updated_at ? Date.parse(row.updated_at) : serverNow;
      const storedCheckpoint = Number(localStorage.getItem(analyticsCheckpointKey)) || 0;
      const tailStart = Math.max(state.startedAt, analyticsCheckpointAt, storedCheckpoint);
      if (Number.isFinite(actionEnd) && actionEnd > tailStart) {
        addIntervalToMonthly(tailStart, actionEnd, {
          flush:false, eventPrefix:"live-" + Math.floor(state.startedAt)
        });
        persistAnalyticsCheckpoint(actionEnd);
        void flushPendingAnalytics();
      }
    }
    if(nextStartedAt){
      if(!state.startedAt||state.startedAt!==nextStartedAt){
        const savedCheckpoint=Number(localStorage.getItem(analyticsCheckpointKey))||0;
        persistAnalyticsCheckpoint(savedCheckpoint>=nextStartedAt&&savedCheckpoint<=Date.now()+serverClockOffsetMs+5000?savedCheckpoint:nextStartedAt);
      }
    }else{
      persistAnalyticsCheckpoint(0);
    }
    state.startedAt=nextStartedAt;
    state.version = Math.max(0, Number(row.version) || 0);
    state.controllerDeviceId = row.controller_device_id || null;
    state.controllerPlatform = row.controller_platform || null;
    state.controllerLastSeenAt = row.controller_last_seen_at ? Date.parse(row.controller_last_seen_at) : null;
    state.controllerEpoch = Math.max(0, Number(row.controller_epoch) || 0);
    state.activeSessionId = row.active_session_id || null;
    state.controllerDisconnected = row.controller_disconnected === true;
    save();
    render();
  }
  async function loadStopwatch({reconnect=false}={}) {
    if ((!reconnect && localOnlyStopwatch) || !canSyncDashboard()) {
      stopwatchReady = true;
      render();
      return false;
    }
    const revisionAtStart = stopwatchActionRevision;
    const request = async action => {
      const response = await Promise.race([
        action === "get"
          ? supabase.rpc("coolanas_account_stopwatch_state")
          : Promise.reject(new Error("Unsupported stopwatch read request.")),
        new Promise((_, reject) => setTimeout(
          () => reject(new Error("Stopwatch cloud request timed out.")), 3500))
      ]);
      if(response.error)throw response.error;
      return response.data;
    };
    // Offline actions are journalled in order. Replay until the queue is
    // empty, then fetch the authoritative cloud state. The final synchronous
    // queue check prevents a concurrent local action from being discarded.
    const claimLegacyHostIfNeeded = async data => {
      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.started_at || row.controller_device_id) return data;
      const {error} = await supabase.rpc("coolanas_account_stopwatch_claim_legacy_host", {
        p_device_id:timerDeviceId,p_platform:"web"
      });
      if (error) throw error;
      return request("get");
    };
    let data;
    if(reconnect){
      do{
        await replayStopwatchRecoveryActions();
        data=await request("get");
        data=await claimLegacyHostIfNeeded(data);
      }while(readStopwatchRecoveryActions().length);
    }else{
      data=await request("get");
      data=await claimLegacyHostIfNeeded(data);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("The stopwatch terminal returned no state.");
    if (revisionAtStart === stopwatchActionRevision) await applyStopwatchRow(row);
    if(reconnect){
      localOnlyStopwatch=false;
      try{localStorage.removeItem(localOnlyStopwatchKey);}
      catch(error){console.warn("Could not clear local stopwatch mode:",error);}
    }
    stopwatchReady = true;
    sharedStopwatchCloudReady = true;
    render();
    return true;
  }
  let stopwatchActionPending = false;
  async function accountStopwatchAction(action) {
    if (!stopwatchReady || stopwatchActionPending) return;
    if (action === "start") {
      const subjectState = window.coolanasSubjectState;
      if (!subjectState?.ready) return;
      if (!subjectState.selected) {
        document.body.classList.add("subject-pick-mode");
        const hint = document.getElementById("subject-selection-hint");
        if (hint) {
          hint.textContent = "Select a subject to start your session";
          hint.classList.add("visible");
        }
        return;
      }
    }
    stopwatchActionPending = true;
    const revision = ++stopwatchActionRevision;
    const wasRunning = Boolean(state.startedAt);
    const previousStartedAt = state.startedAt;
    const previousCheckpointAt = analyticsCheckpointAt;
    const storedCheckpointAt = Number(localStorage.getItem(analyticsCheckpointKey)) || 0;
    const actionAtMs = Math.floor(Date.now() + serverClockOffsetMs);
    const operationId = createTimerOperationId();
    const actionSubject = window.coolanasSubjectState?.selected || null;
    const useLocalTimer = localOnlyStopwatch || !sharedStopwatchCloudReady || !canSyncDashboard();
    if (useLocalTimer && state.startedAt && state.controllerDeviceId && state.controllerDeviceId !== timerDeviceId) {
      const hint = document.getElementById("subject-selection-hint");
      if (hint) {
        hint.textContent = "The other device controls this timer. Reconnect before changing it.";
        hint.classList.add("visible");
      }
      return;
    }
    try {
      // Stop the local clock before any analytics or network work. A logging
      // failure must never prevent the user from pausing/resetting the timer.
      if(action==="pause" && wasRunning){
        state.elapsed = elapsedNow();
        state.startedAt = null;
        state.controllerDeviceId = null;
        state.controllerPlatform = null;
        state.controllerLastSeenAt = null;
        state.controllerDisconnected = false;
      }else if(action==="reset"){
        state.elapsed = 0;
        state.startedAt = null;
        state.controllerDeviceId = null;
        state.controllerPlatform = null;
        state.controllerLastSeenAt = null;
        state.controllerDisconnected = false;
        persistAnalyticsCheckpoint(0);
      }else if(action==="start" && !state.startedAt){
        state.startedAt = Date.now() + serverClockOffsetMs;
        state.controllerDeviceId = timerDeviceId;
        state.controllerPlatform = "web";
        state.controllerLastSeenAt = actionAtMs;
        state.controllerDisconnected = false;
        state.controllerEpoch = (state.controllerEpoch || 0) + 1;
      }
      if (useLocalTimer) {
        queueStopwatchRecoveryAction(action,actionAtMs,operationId,actionSubject);
        localOnlyStopwatch = true;
        try { localStorage.setItem(localOnlyStopwatchKey, "1"); }
        catch (error) { console.warn("Could not persist local stopwatch mode:", error); }
        if ((action === "pause" || action === "reset") && wasRunning && previousStartedAt) {
          const end = Date.now() + serverClockOffsetMs;
          const start = Math.max(previousStartedAt, previousCheckpointAt, storedCheckpointAt);
          if (end > start) {
            addIntervalToMonthly(start, end, {
              flush: false, eventPrefix: "live-" + Math.floor(previousStartedAt)
            });
          }
          persistAnalyticsCheckpoint(end);
        } else if (action === "start" && !wasRunning) {
          persistAnalyticsCheckpoint(state.startedAt);
        }
        save();
        render();
        void flushPendingAnalytics();
        const localHint = document.getElementById("subject-selection-hint");
        if (localHint) localHint.classList.remove("visible");
        return;
      }
      save();
      render();
      if((action==="pause"||action==="reset")&&wasRunning){
        try { await checkpointRunningSession({flush:false}); }
        catch(error) { console.warn("Study time checkpoint failed; continuing stopwatch action:",error); }
      }
      const response = await Promise.race([
        supabase.rpc("coolanas_account_stopwatch_command", {
          p_action:action,
          p_device_id:timerDeviceId,
          p_platform:"web",
          p_operation_id:operationId,
          p_action_at:new Date(actionAtMs).toISOString(),
          p_subject:actionSubject
        }),
        new Promise((_, reject) => setTimeout(
          () => reject(new Error("Stopwatch action timed out; saving this session locally.")), 3500))
      ]);
      const {data, error} = response;
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error("The stopwatch terminal returned no state.");
      if (row.action_changed && row.previous_started_at && row.server_now) {
        const intervalStart = Date.parse(row.previous_started_at);
        const intervalEnd = Date.parse(row.server_now);
        const tailStart=Math.max(intervalStart,analyticsCheckpointAt||intervalStart);
        if (Number.isFinite(tailStart) && Number.isFinite(intervalEnd) && intervalEnd > tailStart)
          addIntervalToMonthly(tailStart,intervalEnd,{flush:false,eventPrefix:"live-"+Math.floor(intervalStart)});
      }
      if (revision === stopwatchActionRevision) await applyStopwatchRow(row);
      void flushPendingAnalytics();
      const hint = document.getElementById("subject-selection-hint");
      if (hint) hint.classList.remove("visible");
    } catch (error) {
      console.warn("Shared stopwatch unavailable; preserving this action locally:", error);
      markDashboardOffline();
      sharedStopwatchCloudReady = false;
      queueStopwatchRecoveryAction(action,actionAtMs,operationId,actionSubject);
      localOnlyStopwatch = true;
      try { localStorage.setItem(localOnlyStopwatchKey, "1"); } catch {}
      if ((action === "pause" || action === "reset") && wasRunning && previousStartedAt) {
        const end = Date.now() + serverClockOffsetMs;
        const start = Math.max(previousStartedAt, previousCheckpointAt, storedCheckpointAt);
        if (end > start) addIntervalToMonthly(start, end, {
          flush:false, eventPrefix:"live-" + Math.floor(previousStartedAt)
        });
        persistAnalyticsCheckpoint(end);
      } else if (action === "start" && !wasRunning) {
        persistAnalyticsCheckpoint(state.startedAt);
      }
      save();
      render();
      const hint = document.getElementById("subject-selection-hint");
      if (hint) hint.classList.remove("visible");
    } finally {
      stopwatchActionPending = false;
      render();
    }
  }
  // The timer digits are the sole start/pause/resume control.
  function enterStopwatchFullscreen() {
    if (document.fullscreenElement) return;
    const root = document.documentElement;
    if (root.requestFullscreen) {
      const request = root.requestFullscreen();
      if (request?.catch) request.catch(error => console.warn("Fullscreen unavailable:", error));
    }
  }
  function exitStopwatchFullscreen() {
    if (document.fullscreenElement && document.exitFullscreen) {
      const request = document.exitFullscreen();
      if (request?.catch) request.catch(error => console.warn("Could not exit fullscreen:", error));
    }
  }
  async function activateStopwatch() {
    if (stopwatchActionPending) return;
    if (state.startedAt) {
      await accountStopwatchAction("pause");
      return;
    }
    const subjectState = window.coolanasSubjectState;
    if (!subjectState?.ready) return;
    if (!subjectState.selected) {
      document.body.classList.add("subject-pick-mode");
      const hint = document.getElementById("subject-selection-hint");
      if (hint) {
        hint.textContent = "Select a subject to start your session";
        hint.classList.add("visible");
      }
      return;
    }
    // Request fullscreen directly inside the timer click gesture, before any
    // asynchronous Supabase work can consume the browser's user activation.
    enterStopwatchFullscreen();
    await accountStopwatchAction("start");
  }
  timeEl.setAttribute("tabindex", "0");
  timeEl.setAttribute("role", "button");
  // Handle clicks at the panel level as well: the panel is moved to <body>
  // for focus mode, so this avoids any stale main-layout hit-testing.
  stopwatchPanel.addEventListener("click", event => {
    if (event.target === timeEl || timeEl.contains(event.target)) {
      event.preventDefault();
      void activateStopwatch();
    }
  });
  timeEl.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void activateStopwatch();
    }
  });
  resetButton.addEventListener("click", () => {
    // Reset the elapsed time but keep the current fullscreen focus session open.
    void accountStopwatchAction("reset");
  });
  const initialStopwatchLoad = supabase.rpc("coolanas_timer_register_device", {
    p_device_id:timerDeviceId,p_platform:"web",p_push_token:null
  }).then(({error}) => {
    if(error)throw error;
    // A persisted local-only flag means the previous run may have ended
    // offline. Reconcile its timestamped journal on startup even when the
    // browser is already online and therefore will not emit an "online" event.
    return loadStopwatch({reconnect:localOnlyStopwatch});
  }).then(cloudReachable => {
    if (cloudReachable) {
      subscribeStopwatchRealtime();
      subscribeDashboardDataRealtime();
    }
  }).catch(error => {
    console.warn("Could not reach the shared stopwatch; using the local timer:", error);
    markDashboardOffline();
    localOnlyStopwatch = true;
    try { localStorage.setItem(localOnlyStopwatchKey, "1"); } catch {}
    stopwatchReady = true;
    render();
  });
  function subscribeStopwatchRealtime() {
    if (!canSyncDashboard() || localOnlyStopwatch || sharedStopwatchChannel) return;
    sharedStopwatchChannel = supabase.channel("coolanas-account-stopwatch-" + activeAccountId)
      .on("postgres_changes", {
        event:"*",
        schema:"public",
        table:"coolanas_account_stopwatches",
        filter:"user_id=eq." + activeAccountId
      }, () => {
        void loadStopwatch().catch(error =>
          console.warn("Could not refresh the account stopwatch:", error));
      })
      .subscribe(status => {
        if (status === "SUBSCRIBED")
          void loadStopwatch().catch(error =>
            console.warn("Could not refresh the account stopwatch after reconnect:", error));
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          markDashboardOffline();
          console.warn("Account stopwatch Realtime status:", status);
        }
      });
  }
  render();
  const initialAnalyticsLoad = canSyncDashboard() ? bootstrapCloudAnalytics() : Promise.resolve();
  function checkpointAndSync({keepalive = false} = {}) {
    return checkpointRunningSession({keepalive});
  }
  window.CoolanasAnalyticsSync = {
    checkpointAndFlush:() => checkpointAndSync(),
    flush:() => flushPendingAnalytics()
  };
  // Checkpoint locally once per second. Cloud sync is deliberately separate
  // and much less frequent; it must never be coupled to the display tick.
  setInterval(() => checkpointRunningSession({flush:false}), 1000);
  setInterval(() => {
    if (canSyncDashboard()) void flushPendingAnalytics();
  }, 30000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) checkpointAndSync({keepalive:true});
    else {
      void flushPendingAnalytics();
      void bootstrapCloudAnalytics();
    }
  });
  window.addEventListener("pagehide", () => checkpointAndSync({keepalive:true}));
  window.addEventListener("offline", () => {
    sharedStopwatchCloudReady = false;
    supabase.realtime.disconnect();
    if (!state.startedAt) return;
    localOnlyStopwatch = true;
    try { localStorage.setItem(localOnlyStopwatchKey, "1"); } catch {}
  });
  window.addEventListener("online", () => {
    dashboardOfflineFallback = false;
    void loadStopwatch({reconnect:true}).then(cloudReachable => {
      if (cloudReachable) {
        // Reconnect the websocket only after an actual successful API response.
        supabase.realtime.connect();
        subscribeStopwatchRealtime();
        subscribeDashboardDataRealtime();
      }
    }).catch(error => {
      markDashboardOffline();
      console.warn("Cloud stopwatch reconnect deferred:", error);
    });
    void flushPendingAnalytics();
    void bootstrapCloudAnalytics();
    void window.CoolanasRefreshDashboardSubjects?.().catch(error => console.warn("Subject sync retry failed:",error));
    void window.CoolanasRefreshDashboardTasks?.().catch(error => console.warn("Task sync retry failed:",error));
  });
  setInterval(render, 250);
  setInterval(() => {
    if (canSyncDashboard()) void loadStopwatch().catch(error => console.warn("Timer state refresh failed:",error));
  }, 15000);
  setInterval(async () => {
    if (!state.startedAt || !canSyncDashboard()) return;
    try {
      const {data,error}=await supabase.rpc("coolanas_account_stopwatch_heartbeat",{
        p_device_id:timerDeviceId,p_platform:"web"
      });
      if(error)throw error;
      const heartbeat=Array.isArray(data)?data[0]:data;
      if(heartbeat?.accepted!==true)void loadStopwatch().catch(console.warn);
    } catch(error) {
      console.warn("Timer host heartbeat failed:",error);
      markDashboardOffline();
    }
  },15000);
  // Resolve startup only after stopwatch and analytics reconciliation have
  // completed (or failed into their local/offline fallbacks).
  return Promise.allSettled([initialStopwatchLoad, initialAnalyticsLoad]);
};
// Subjects are account-synced in stats/subjects.json.
function setupSubjects() {
  const container = document.getElementById("study-subjects");
  const add = document.getElementById("study-subject-add");
  const input = document.getElementById("study-subject-input");
  const menu = document.getElementById("subject-context-menu");
  const colourRow = document.getElementById("subject-menu-colours");
  const activeLabel = document.getElementById("active-subject-label");
  const hint = document.getElementById("subject-selection-hint");
  const palette = ["#e7e7e7", "#f6caca", "#f6dfaa", "#d9edbd", "#c9e7ef", "#d7d0f2", "#f0cce8"];
  // New accounts start with no subjects. Users add their own subjects explicitly.
  const defaults = [];

  const localKey = "coolanas-study-subjects-v1:" + activeAccountId;
  const subjectsCacheKey = "coolanas-dashboard-subjects-cache-v1:" + activeAccountId;
  const activeSubjectKey = "coolanas-study-active-subject-v1:" + activeAccountId;
  let subjects = defaults;
  let selected = null, activeIndex = -1, editingIndex = -1, saveQueue = Promise.resolve();
  window.coolanasSubjectState = {ready: false, selected: null};
  async function subjectAction(action, payload = {}) {
    const {data, error} =
        await supabase.functions.invoke("coolanas-files-b2", {body: {action, ...payload}});
    if (error) throw new Error(error.message || "Could not sync subjects.");
    if (data?.error) throw new Error(data.error);
    return data;
  }
  function normalize(list) {
    if (!Array.isArray(list)) return null;
    return list.filter(s => s && typeof s.name === "string" && s.name.trim())
        .slice(0, 40)
        .map(s => ({
               name: s.name.trim().slice(0, 32),
               color: Math.max(0, Math.min(6, Number(s.color) || 0))
             }));
  }
  function persist() {
    const snapshot = subjects.map(s => ({...s}));
    const pendingKey = "coolanas-dashboard-subjects-pending-v1:" + activeAccountId;
    try { localStorage.setItem(subjectsCacheKey, JSON.stringify(snapshot)); } catch {}
    if (!canSyncDashboard()) {
      try { localStorage.setItem(pendingKey, JSON.stringify(snapshot)); } catch {}
      return;
    }
    saveQueue = saveQueue.then(async () => {
      await subjectAction("subjects_save", {subjects: snapshot});
      localStorage.removeItem(pendingKey);
    }).catch(error => {
      markDashboardOffline();
      try { localStorage.setItem(pendingKey, JSON.stringify(snapshot)); } catch {}
      console.warn("Subjects saved locally; cloud sync deferred:", error);
      hint.textContent = "Saved on this device. Cloud sync will retry when connected.";
      hint.classList.add("visible");
    });
  }
  function render() {
    try { localStorage.setItem(subjectsCacheKey, JSON.stringify(subjects)); } catch {}
    container.classList.remove("loading");
    container.querySelectorAll(".study-subject").forEach(el => el.remove());
    subjects.forEach((subject, index) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "study-subject";
      chip.textContent = subject.name;
      chip.dataset.index = String(index);
      chip.style.background = palette[subject.color];
      chip.style.borderColor = palette[subject.color];
      chip.style.color = "#444";
      chip.classList.toggle("selected", selected === index);
      chip.setAttribute("aria-pressed", String(selected === index));
      chip.title = "Click to select; double-click for options";
      container.insertBefore(chip, add);
    });
    const chosen = selected === null ? null : subjects[selected];
    window.coolanasSubjectState.selected = chosen ? chosen.name : null;
    if (chosen) {
      document.body.style.setProperty("--subject-colour", palette[chosen.color]);
      document.body.classList.add("subject-colour-preview");
    } else {
      document.body.classList.remove("subject-colour-preview");
      document.body.style.removeProperty("--subject-colour");
    }
    activeLabel.textContent = chosen ? chosen.name : "";
    activeLabel.style.background = chosen ? palette[chosen.color] : "#f7f7f7";
    activeLabel.style.borderColor = chosen ? palette[chosen.color] : "#dedede";
    activeLabel.style.color = "#555";
  }
  function closeMenu() {
    menu.hidden = true;
    colourRow.hidden = true;
  }
  function beginInlineEdit(index, isNew = false) {
    closeMenu();
    editingIndex = isNew ? -1 : index;
    const chip =
        isNew ? null : container.querySelector(".study-subject[data-index=\"" + index + "\"]");
    if (chip) chip.hidden = true;
    add.hidden = true;
    input.hidden = false;
    input.value = isNew ? "" : subjects[index].name;
    if (chip)
      chip.parentNode.insertBefore(input, chip);
    else
      container.insertBefore(input, add);
    input.focus();
    input.select();
  }
  function finishInlineEdit(save) {
    const value = input.value.trim();
    if (save && value) {
      const duplicate = subjects.some(
          (s, i) => i !== editingIndex && s.name.toLowerCase() === value.toLowerCase());
      if (!duplicate) {
        if (editingIndex < 0) {
          if (subjects.length < 40) {
            subjects.push({name: value.slice(0, 32), color: 0});
            selected = subjects.length - 1;
            window.coolanasSubjectState.selected = subjects[selected].name;
            localStorage.setItem(activeSubjectKey, subjects[selected].name);
          }
        } else {
          subjects[editingIndex].name = value.slice(0, 32);
          if (selected === editingIndex) {
            window.coolanasSubjectState.selected = subjects[selected].name;
            localStorage.setItem(activeSubjectKey, subjects[selected].name);
          }
        }
        persist();
      }
    }
    input.hidden = true;
    add.hidden = false;
    render();
  }
  function openMenu(chip) {
    activeIndex = Number(chip.dataset.index);
    closeMenu();
    menu.hidden = false;
    const rect = chip.getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(rect.left, window.innerWidth - 150)) + "px";
    menu.style.top = Math.max(6, Math.min(rect.bottom + 5, window.innerHeight - 80)) + "px";
    colourRow.replaceChildren();
    palette.forEach((color, i) => {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "subject-colour";
      swatch.style.background = color;
      swatch.setAttribute("aria-label", "Colour " + (i + 1));
      swatch.setAttribute("aria-pressed", String(subjects[activeIndex].color === i));
      swatch.addEventListener("click", () => {
        subjects[activeIndex].color = i;
        if (selected === activeIndex) document.body.style.setProperty("--subject-colour", color);
        persist();
        render();
        closeMenu();
      });
      colourRow.appendChild(swatch);
    });
  }
  add.addEventListener("click", () => beginInlineEdit(-1, true));
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      finishInlineEdit(true);
    }
    if (event.key === "Escape") {
      event.preventDefault();
      finishInlineEdit(false);
    }
  });
  input.addEventListener("blur", () => finishInlineEdit(true));
  container.addEventListener("click", event => {
    const chip = event.target.closest(".study-subject");
    if (!chip) return;
    selected = Number(chip.dataset.index);
    window.coolanasSubjectState.selected = subjects[selected]?.name || null;
    if (window.coolanasSubjectState.selected)
      localStorage.setItem(activeSubjectKey, window.coolanasSubjectState.selected);
    const selectedColour = palette[subjects[selected]?.color ?? 0];
    document.body.style.setProperty("--subject-colour", selectedColour);
    document.body.classList.add("subject-colour-preview");
    activeLabel.textContent = subjects[selected]?.name || "";
    activeLabel.style.background =
        subjects[selected] ? palette[subjects[selected].color] : "#f7f7f7";
    activeLabel.style.borderColor =
        subjects[selected] ? palette[subjects[selected].color] : "#dedede";
    activeLabel.style.color = "#555";
    document.body.classList.remove("subject-pick-mode");
    hint.textContent = "";
    hint.classList.remove("visible");
    container.querySelectorAll(".study-subject").forEach((item, index) => {
      item.classList.toggle("selected", index === selected);
      item.setAttribute("aria-pressed", String(index === selected));
    });
  });
  container.addEventListener("dblclick", event => {
    const chip = event.target.closest(".study-subject");
    if (chip) openMenu(chip);
  });
  menu.addEventListener("click", event => {
    const action = event.target.closest("button")?.dataset.action;
    if (action === "rename") beginInlineEdit(activeIndex);
    if (action === "colour") colourRow.hidden = !colourRow.hidden;
    if (action === "delete") {
      subjects.splice(activeIndex, 1);
      if (selected === activeIndex) {
        selected = null;
        localStorage.removeItem(activeSubjectKey);
      } else if (selected !== null && selected > activeIndex) {
        selected--;
        localStorage.setItem(activeSubjectKey, subjects[selected]?.name || "");
      }
      persist();
      render();
      closeMenu();
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!menu.hidden && !menu.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeMenu();
  });
  let cachedSubjects = null;
  try { cachedSubjects = normalize(JSON.parse(localStorage.getItem(subjectsCacheKey) || "null")); } catch {}
  if (!cachedSubjects) {
    try { cachedSubjects = normalize(JSON.parse(localStorage.getItem(localKey) || "null")); } catch {}
  }
  if (cachedSubjects) subjects = cachedSubjects;
  const restoreSelection = () => {
    const savedActiveSubject = localStorage.getItem(activeSubjectKey);
    selected = savedActiveSubject ? subjects.findIndex(subject => subject.name === savedActiveSubject) : -1;
    if (selected < 0) { selected = null; localStorage.removeItem(activeSubjectKey); }
    render();
    window.coolanasSubjectState.ready = true;
  };
  // Render local data before attempting any network request. Defaults are usable
  // on a first offline visit; a cached custom list always takes precedence.
  restoreSelection();
  window.CoolanasRefreshDashboardSubjects = async () => {
    if (!canSyncDashboard()) return;
    const pendingKey = "coolanas-dashboard-subjects-pending-v1:" + activeAccountId;
    const pendingSubjects = localStorage.getItem(pendingKey);
    if (pendingSubjects) {
      const queued = normalize(JSON.parse(pendingSubjects));
      if (queued) {
        await subjectAction("subjects_save", {subjects:queued});
        localStorage.removeItem(pendingKey);
      }
    }
    const result = await subjectAction("subjects_get");
    const cloud = normalize(result.subjects);
    if (cloud && JSON.stringify(cloud) !== JSON.stringify(subjects)) {
      subjects = cloud;
      localStorage.setItem(subjectsCacheKey, JSON.stringify(subjects));
      restoreSelection();
    }
  };
  const subjectsInitialLoadPromise = navigator.onLine
    ? window.CoolanasRefreshDashboardSubjects().catch(error => {
        console.warn("Subject refresh failed; keeping local subjects:", error);
        markDashboardOffline();
      })
    : Promise.resolve();
  return subjectsInitialLoadPromise;
};
// Personal task list and drag-to-reorder behavior.
const taskItemsEl = document.getElementById("task-items");
const taskAddForm = document.getElementById("task-add-form");
const taskAddInput = document.getElementById("task-add-input");
const taskError = document.getElementById("task-error");
const taskDayLockButton = document.getElementById("task-day-lock");
let tasks = [];
let taskDays = [];
let taskDayLocked = false;
let tasksReady = false;
function taskDateKey(date = new Date()) {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" +
      String(date.getDate()).padStart(2, "0");
}
function currentDaySnapshotTasks() {
  const todayKey = taskDateKey();
  return tasks.filter(task => !task.dueDate || task.dueDate <= todayKey).map(task => ({
    id:task.id, text:task.text, completed:task.completed === true && task.completedAt === todayKey
  }));
}
function updateTaskDayLockButton() {
  if (!taskDayLockButton) return;
  taskDayLockButton.classList.toggle("is-locked", taskDayLocked);
  taskDayLockButton.setAttribute("aria-pressed", String(taskDayLocked));
  taskDayLockButton.setAttribute("aria-label", taskDayLocked ? "Unlock today's tasks" : "Lock today's tasks");
  taskDayLockButton.title = taskDayLocked ? "Unlock today's tasks" : "Lock today's tasks";
}
let taskDragId = null;
let dropIndicator = null;
async function taskAction(action, payload = {}) {
  const {data, error} =
      await supabase.functions.invoke("coolanas-files-b2", {body: {action, ...payload}});
  if (error) throw new Error(error.message || "Could not save tasks.");
  if (data?.error) throw new Error(data.error);
  return data;
}
async function saveCurrentTaskDay(locked = taskDayLocked) {
  const date = taskDateKey();
  const result = await taskAction("tasks_day_save", {
    date, tasks:currentDaySnapshotTasks(), locked
  });
  const index = taskDays.findIndex(day => day?.date === date);
  if (index >= 0) taskDays[index] = result.snapshot;
  else taskDays.push(result.snapshot);
  taskDays.sort((a,b) => String(a.date).localeCompare(String(b.date)));
}
async function persistTasks() {
  taskError.textContent = "";
  if (taskDayLocked) {
    taskError.textContent = "Today's tasks are locked. Unlock them before making changes.";
    return;
  }
  saveTaskCache();
  if (!canSyncDashboard()) {
    try { localStorage.setItem("coolanas-dashboard-tasks-pending-v1:" + activeAccountId, "1"); } catch {}
    return;
  }
  try {
    await taskAction("tasks_save", {tasks});
    await saveCurrentTaskDay(false);
    localStorage.removeItem("coolanas-dashboard-tasks-pending-v1:" + activeAccountId);
  } catch (error) {
    try { localStorage.setItem("coolanas-dashboard-tasks-pending-v1:" + activeAccountId, "1"); } catch {}
    taskError.textContent = "Saved on this device. Cloud sync will retry when connected.";
  }
}
function ensureDropIndicator() {
  if (!dropIndicator) {
    dropIndicator = document.createElement("div");
    dropIndicator.className = "task-drop-indicator";
    dropIndicator.setAttribute("aria-hidden", "true");
  }
  return dropIndicator;
}
function renderTasks() {
  saveTaskCache();
  taskItemsEl.replaceChildren();
  const todayKey = taskDateKey();
  updateTaskDayLockButton();
  taskAddInput.disabled = taskDayLocked;
  taskAddForm.querySelector("button[type='submit']").disabled = taskDayLocked;
  if (!tasks.length) {
    const empty = document.createElement("div");
    empty.className = "task-empty";
    empty.textContent = "No tasks yet. Add one above.";
    taskItemsEl.appendChild(empty);
    return;
  }
  const visibleTasks = tasks.filter(task => !task.dueDate || task.dueDate <= todayKey);
  if (!visibleTasks.length) {
    const empty = document.createElement("div");
    empty.className = "task-empty";
    empty.textContent = tasks.length ? "No tasks scheduled for today yet." : "No tasks yet. Add one above.";
    taskItemsEl.appendChild(empty);
    return;
  }
  visibleTasks.forEach(task => {
    const row = document.createElement("div");
    row.className = "task-row" + (task.completed ? " completed" : "");
    row.dataset.taskId = task.id;
    const handle = document.createElement("span");
    handle.className = "task-drag-handle";
    handle.textContent = "⠿";
    handle.title = "Drag to reorder";
    handle.setAttribute("aria-label", "Drag to reorder");
    handle.draggable = !taskDayLocked;
    handle.classList.toggle("is-disabled", taskDayLocked);
    const label = document.createElement("span");
    label.className = "task-text";
    label.textContent = task.text;
    const complete = document.createElement("label");
    complete.className = "container task-complete";
    complete.title = task.completed ? "Mark as incomplete" : "Mark as completed";
    const completeInput = document.createElement("input");
    completeInput.type = "checkbox";
    completeInput.checked = task.completed === true && task.completedAt === todayKey;
    completeInput.disabled = taskDayLocked;
    completeInput.setAttribute("aria-label", complete.title);
    const completeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    completeSvg.setAttribute("viewBox", "0 0 64 64");
    completeSvg.setAttribute("height", "1.125em");
    completeSvg.setAttribute("width", "1.125em");
    const completePath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    completePath.setAttribute(
        "d",
        "M 0 16 V 56 A 8 8 90 0 0 8 64 H 56 A 8 8 90 0 0 64 56 V 8 A 8 8 90 0 0 56 0 H 8 A 8 8 90 0 0 0 8 V 16 L 32 48 L 64 16 V 8 A 8 8 90 0 0 56 0 H 8 A 8 8 90 0 0 0 8 V 56 A 8 8 90 0 0 8 64 H 56 A 8 8 90 0 0 64 56 V 16");

    completePath.setAttribute("pathLength", "575.0541381835938");
    completePath.setAttribute("class", "path");
    completeSvg.appendChild(completePath);
    complete.append(completeInput, completeSvg);
    completeInput.addEventListener("change", async () => {
      const previous = task.completed;
      const previousCompletedAt = task.completedAt;
      task.completed = completeInput.checked;
      if (task.completed) task.completedAt = new Date().getFullYear() + "-" +
          String(new Date().getMonth() + 1).padStart(2, "0") + "-" +
          String(new Date().getDate()).padStart(2, "0");
      else delete task.completedAt;
      row.classList.toggle("completed", task.completed);
      complete.title = task.completed ? "Mark as incomplete" : "Mark as completed";
      completeInput.setAttribute("aria-label", complete.title);
      taskError.textContent = "";
      await new Promise(resolve => setTimeout(resolve, 520));
      await persistTasks();
      if (taskError.textContent) {
        task.completed = previous;
        if (previousCompletedAt) task.completedAt = previousCompletedAt;
        else delete task.completedAt;
        renderTasks();
      }
    });
    const remove = document.createElement("button");
    remove.className = "task-delete";
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Delete " + task.text);
    remove.disabled = taskDayLocked;
    remove.addEventListener("click", async () => {
      const previous = tasks.slice();
      tasks = tasks.filter(item => item.id !== task.id);
      renderTasks();
      await persistTasks();
      if (taskError.textContent) {
        tasks = previous;
        renderTasks();
      }
    });
    row.append(handle, label, complete, remove);
    label.addEventListener("dblclick", () => {
      if (taskDayLocked || row.classList.contains("editing")) return;
      row.classList.add("editing");
      label.hidden = true;
      handle.hidden = true;
      complete.hidden = true;
      remove.hidden = true;
      const input = document.createElement("input");
      input.className = "task-edit-input";
      input.type = "text";
      input.maxLength = 180;
      input.value = task.text;
      input.setAttribute("aria-label", "Edit task");
      row.insertBefore(input, remove);
      input.focus();
      input.select();
      let finished = false;
      const finish = async (save) => {
        if (finished) return;
        finished = true;
        const value = input.value.trim();
        if (save && value && value !== task.text) {
          const previous = tasks.slice();
          task.text = value;
          await persistTasks();
          if (taskError.textContent) tasks = previous;
        }
        renderTasks();
      };
      input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          finish(false);
        }
      });
      input.addEventListener("blur", () => finish(true));
    });
    handle.addEventListener("dragstart", event => {
      if (taskDayLocked) { event.preventDefault(); return; }
      taskDragId = task.id;
      row.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", task.id);
      ensureDropIndicator();
    });
    taskItemsEl.appendChild(row);
  });
}
function cleanupTaskDrag() {
  taskDragId = null;
  taskItemsEl.querySelectorAll(".task-row").forEach(el => el.classList.remove("dragging"));
  if (dropIndicator) {
    dropIndicator.classList.remove("visible");
    dropIndicator.remove();
  }
}
taskItemsEl.addEventListener("dragover", event => {
  if (taskDayLocked || !taskDragId) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  const row = event.target.closest?.(".task-row");
  const indicator = ensureDropIndicator();
  let anchor = null;
  if (row && row.dataset.taskId !== taskDragId) {
    const rect = row.getBoundingClientRect();
    anchor = event.clientY < rect.top + rect.height / 2 ? row : row.nextSibling;
  }
  if (anchor === row && row?.dataset.taskId === taskDragId) anchor = row.nextSibling;
  if (indicator.nextSibling !== anchor || indicator.parentNode !== taskItemsEl) {
    taskItemsEl.insertBefore(indicator, anchor);
  }
  indicator.classList.add("visible");
});
taskItemsEl.addEventListener("drop", async (event) => {
  if (taskDayLocked || !taskDragId) return;
  event.preventDefault();
  const sourceId = taskDragId;
  const indicator = ensureDropIndicator();
  const insertBefore = indicator.nextSibling;
  const previous = tasks.slice();
  const moved = tasks.find(item => item.id === sourceId);
  if (!moved) {
    cleanupTaskDrag();
    return;
  }
  const withoutSource = tasks.filter(item => item.id !== sourceId);
  let targetIndex = insertBefore?.dataset?.taskId ?
      withoutSource.findIndex(item => item.id === insertBefore.dataset.taskId) :
      withoutSource.length;

  if (targetIndex < 0) targetIndex = withoutSource.length;
  withoutSource.splice(targetIndex, 0, moved);
  const changed = withoutSource.some((item, index) => item.id !== tasks[index]?.id);
  tasks = withoutSource;
  cleanupTaskDrag();
  if (!changed) return;
  const oldRects = new Map([...taskItemsEl.querySelectorAll(".task-row")].map(
      row => [row.dataset.taskId, row.getBoundingClientRect()]));
  renderTasks();
  const newRows = [...taskItemsEl.querySelectorAll(".task-row")];
  newRows.forEach(row => {
    const before = oldRects.get(row.dataset.taskId);
    if (!before) return;
    const after = row.getBoundingClientRect();
    const delta = before.top - after.top;
    if (Math.abs(delta) < 1) return;
    row.style.transition = "none";
    row.style.transform = "translateY(" + delta + "px)";
    row.getBoundingClientRect();
    row.classList.add("task-settling");
    row.style.transform = "";
    row.addEventListener("transitionend", () => {
      row.classList.remove("task-settling");
      row.style.transition = "";
    }, {once: true});
  });
  await persistTasks();
  if (taskError.textContent) {
    tasks = previous;
    renderTasks();
  }
});
taskItemsEl.addEventListener("dragend", cleanupTaskDrag);
taskAddForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = taskAddInput.value.trim();
  if (!value || !tasksReady || taskDayLocked) return;
  if (tasks.length >= 100) {
    taskError.textContent = "You can have up to 100 tasks.";
    return;
  }
  const previous = tasks.slice();
  tasks.push({id: crypto.randomUUID(), text: value});
  taskAddInput.value = "";
  renderTasks();
  await persistTasks();
  if (taskError.textContent) {
    tasks = previous;
    renderTasks();
    taskAddInput.value = value;
  }
});
taskDayLockButton?.addEventListener("click", async () => {
  if (!tasksReady || taskDayLockButton.disabled) return;
  taskDayLockButton.disabled = true;
  taskError.textContent = "";
  const nextLocked = !taskDayLocked;
  try {
    await saveCurrentTaskDay(nextLocked);
    taskDayLocked = nextLocked;
    renderTasks();
  } catch (error) {
    taskError.textContent = error.message || "Today's task status could not be saved.";
  } finally {
    taskDayLockButton.disabled = false;
  }
});
function taskCacheKey() { return "coolanas-dashboard-tasks-cache-v1:" + activeAccountId; }
function applyTaskResult(result) {
    taskDays = Array.isArray(result.taskDays) ? result.taskDays : [];
    const todayKey = taskDateKey();
    const todaySnapshot = taskDays.find(day => day?.date === todayKey);
    taskDayLocked = todaySnapshot?.locked === true;
    const lockedStatuses = new Map((todaySnapshot?.tasks || []).map(task => [task.id, task.completed === true]));
    tasks = Array.isArray(result.tasks) ? result.tasks.map(task => {
      const completed = todaySnapshot?.locked === true
        ? lockedStatuses.get(task.id) === true
        : (typeof task.completedAt === "string" ? task.completedAt === todayKey : task.completed === true);
      return {...task, completed, ...(completed ? {completedAt:todayKey} : {})};
    }) : [];
    tasksReady = true;
    taskError.textContent = "";
    renderTasks();
}
function saveTaskCache() {
  try { localStorage.setItem(taskCacheKey(), JSON.stringify({tasks,taskDays,savedAt:Date.now()})); }
  catch (error) { console.warn("Could not cache dashboard tasks:",error); }
}
async function loadTasks() {
  window.CoolanasRefreshDashboardTasks = async () => {
    if (!canSyncDashboard()) return;
    const pendingKey = "coolanas-dashboard-tasks-pending-v1:" + activeAccountId;
    if (localStorage.getItem(pendingKey) === "1") {
      await taskAction("tasks_save", {tasks});
      await saveCurrentTaskDay(false);
      localStorage.removeItem(pendingKey);
    }
    const result = await taskAction("tasks_get");
    const before = JSON.stringify({tasks,taskDays});
    applyTaskResult(result);
    if (before !== JSON.stringify({tasks,taskDays})) saveTaskCache();
  };
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(taskCacheKey()) || "null"); } catch {}
  if (cached && Array.isArray(cached.tasks) && Array.isArray(cached.taskDays)) {
    applyTaskResult(cached);
  } else {
    tasks = [];
    taskDays = [];
    tasksReady = true;
    renderTasks();
  }
  if (canSyncDashboard()) {
    await window.CoolanasRefreshDashboardTasks().catch(error => {
      markDashboardOffline();
      console.warn("Task refresh failed; keeping local tasks:",error);
    });
  }
}
// Profile loading, picture updates, and sign-out.
async function initialiseProfile(session) {
  const meta = session.user.user_metadata || {};
  googleAvatarUrl = typeof meta.avatar_url === "string" ?
      meta.avatar_url :
      (typeof meta.picture === "string" ? meta.picture : "");
  const displayName =
      meta.username || meta.full_name || meta.name || meta.user_name || session.user.email || "Account";
  document.getElementById("profile-name").textContent = displayName;
  document.getElementById("profile-email").textContent = session.user.email?.endsWith("@auth.coolanas.com") ? "Coolanas account" : (session.user.email || "");
  await loadTasks();
  avatarFallback.textContent = String(displayName).trim().charAt(0).toUpperCase() || "?";
  drawerAvatarFallback.textContent = avatarFallback.textContent;
  // Keep the Google avatar hidden until storage confirms whether a custom
  // Coolanas picture exists, preventing the wrong image from flashing.
  setAvatar("");
  if (!canSyncDashboard()) {
    customProfilePicture = false;
    setAvatar(googleAvatarUrl);
    return;
  }
  await refreshProfilePicture().catch(error => {
    console.warn("Could not load custom profile picture:", error.message);
    customProfilePicture = false;
    setAvatar(googleAvatarUrl);
  });
}
function closeProfileDrawer() {
  profileDrawer.classList.remove("open");
  profileDrawer.setAttribute("aria-hidden", "true");
  profileButton.setAttribute("aria-expanded", "false");
  profileBackdrop.hidden = true;
}
function openProfileDrawer() {
  profileDrawer.classList.add("open");
  profileDrawer.setAttribute("aria-hidden", "false");
  profileButton.setAttribute("aria-expanded", "true");
  profileBackdrop.hidden = false;
}
profileButton.addEventListener("click", openProfileDrawer);
document.getElementById("profile-close").addEventListener("click", closeProfileDrawer);
profileBackdrop.addEventListener("click", closeProfileDrawer);
document.getElementById("change-pfp").addEventListener("click", () => profilePictureInput.click());
async function convertProfilePictureToPng(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
  if (!file.type.startsWith("image/") &&
      !/\.(avif|bmp|gif|heic|heif|jpe?g|png|svg|tiff?|webp)$/i.test(file.name)) {
    throw new Error("Choose an image file.");
  }

  // createImageBitmap is not consistently available for every image type/browser.
  // Try the standard path first, then fall back to the browser's native image decoder.
  let source = null, bitmap = null, objectUrl = null;
  try {
    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await createImageBitmap(file, {imageOrientation: "from-image"});
      } catch {
        try { bitmap = await createImageBitmap(file); } catch { /* Use HTMLImageElement below. */ }
      }
    }
    if (bitmap) {
      source = bitmap;
    } else {
      objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.decoding = "async";
      image.src = objectUrl;
      if (typeof image.decode === "function") {
        await image.decode();
      } else {
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error("This image format cannot be opened by this browser."));
        });
      }
      source = image;
    }

    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    const side = Math.min(width, height);
    if (!side) throw new Error("This image has invalid dimensions.");
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d", {alpha: true});
    if (!context) throw new Error("Image conversion is unavailable in this browser.");
    context.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 512, 512);
    const png = await new Promise(
        (resolve, reject) => canvas.toBlob(
            blob => blob ? resolve(blob) : reject(new Error("Could not convert this image to PNG.")),
            "image/png"));
    if (png.size > 5 * 1024 * 1024)
      throw new Error("The converted PNG is larger than 5 MB. Choose a simpler image.");
    return png;
  } catch (error) {
    if (error instanceof Error && error.message) throw error;
    throw new Error("This image format cannot be opened. Try a JPG or PNG image.");
  } finally {
    bitmap?.close?.();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

const changePfpButton = document.getElementById("change-pfp");
let profilePictureStatus = document.getElementById("profile-picture-status");
if (!profilePictureStatus) {
  profilePictureStatus = document.createElement("p");
  profilePictureStatus.id = "profile-picture-status";
  profilePictureStatus.setAttribute("role", "status");
  profilePictureStatus.setAttribute("aria-live", "polite");
  profilePictureStatus.style.cssText = "margin:8px 0;font-size:12px;color:var(--muted,#666)";
  changePfpButton.insertAdjacentElement("afterend", profilePictureStatus);
}
profilePictureInput.addEventListener("change", async () => {
  const file = profilePictureInput.files?.[0];
  profilePictureInput.value = "";
  if (!file) return;

  changePfpButton.disabled = true;
  changePfpButton.textContent = "Updating picture…";
  profilePictureStatus.textContent = "Preparing image…";
  try {
    const png = await convertProfilePictureToPng(file);
    profilePictureStatus.textContent = "Uploading to your account…";
    const signed = await profileAction("profile_picture_upload", {contentType: "image/png"});
    if (!signed?.uploadUrl) throw new Error("Storage did not return an upload URL. Please try again.");
    const response = await fetch(signed.uploadUrl, {
      method: "PUT",
      headers: {"Content-Type": "image/png"},
      body: png
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error("Image upload failed (HTTP " + response.status + ")." +
          (detail ? " " + detail.slice(0, 180) : ""));
    }

    profilePictureStatus.textContent = "Verifying saved picture…";
    const saved = await profileAction("profile_picture_get");
    if (!saved?.exists || !saved?.url)
      throw new Error("The upload finished, but the saved picture could not be verified. Please retry.");
    await refreshProfilePicture();
    profilePictureStatus.textContent = "Profile picture updated and synced to your account.";
    closeProfileDrawer();
  } catch (error) {
    console.error("Profile picture upload failed:", error);
    profilePictureStatus.textContent = error.message || "Could not update profile picture.";
    alert(profilePictureStatus.textContent);
  } finally {
    changePfpButton.disabled = false;
    changePfpButton.textContent = "Change profile picture";
  }
});
removePfpButton.addEventListener("click", async () => {
  try {
    await profileAction("profile_picture_delete");
    customProfilePicture = false;
    setAvatar(googleAvatarUrl);
    closeProfileDrawer();
  } catch (error) {
    alert(error.message || "Could not remove profile picture.");
  }
});
let isSigningOut = false;
async function leaveAccount() {
  if (isSigningOut) return;
  isSigningOut = true;
  // Analytics flushing is best-effort; it must never block signing out.
  try {
    await window.CoolanasAnalyticsSync?.checkpointAndFlush();
  } catch (error) {
    console.warn("Final analytics checkpoint failed during sign-out:", error);
  }
  const {error} = await supabase.auth.signOut({scope: "local"});
  if (error) {
    isSigningOut = false;
    throw error;
  }
  location.replace("/");
}
document.getElementById("profile-settings")
    .addEventListener("click", () => location.assign("/settings/"));
document.getElementById("profile-signout").addEventListener("click", async () => {
  try {
    await leaveAccount();
  } catch (error) {
    alert(error.message);
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeProfileDrawer();
    if (!feedbackRecipientPreview.hidden) closeFeedbackRecipientPreview();
    else if (!feedbackModal.hidden) closeFeedbackModal();
  }
});

/* Private dashboard feedback: send the message and disclosed account/technical metadata to the site owner. */
const feedbackModal = document.getElementById("feedback-modal");
const feedbackChoiceStep = document.getElementById("feedback-choice-step");
const feedbackForm = document.getElementById("feedback-form");
const feedbackMessage = document.getElementById("feedback-message");
const feedbackImagePreviews = document.getElementById("feedback-image-previews");
const feedbackImageFiles = [];
const feedbackPrompt = document.getElementById("feedback-prompt");
const feedbackStatus = document.getElementById("feedback-status");
const feedbackSubmit = document.getElementById("feedback-submit");
const feedbackRecipientPreview = document.getElementById("feedback-recipient-preview");
let selectedFeedbackCategory = null;

function closeFeedbackRecipientPreview() {
  feedbackRecipientPreview.hidden = true;
}
document.getElementById("feedback-recipient-link").addEventListener("click", () => {
  feedbackRecipientPreview.hidden = false;
});
feedbackRecipientPreview.addEventListener("click", event => {
  if (event.target.closest("[data-recipient-close]")) closeFeedbackRecipientPreview();
});

function closeFeedbackModal() {
  feedbackModal.hidden = true;
  feedbackChoiceStep.hidden = false;
  feedbackForm.hidden = true;
  feedbackForm.reset();
  feedbackMessage.textContent = "";
  feedbackImageFiles.splice(0).forEach(item => URL.revokeObjectURL(item.previewUrl));
  feedbackImagePreviews.replaceChildren();
  feedbackMessage.contentEditable = "true";
  feedbackSubmit.disabled = false;
  feedbackSubmit.textContent = "Send feedback";
  feedbackStatus.textContent = "";
  selectedFeedbackCategory = null;
}
document.getElementById("leave-feedback-button").addEventListener("click", event => {
  event.preventDefault();
  feedbackModal.hidden = false;
  feedbackChoiceStep.hidden = false;
  feedbackForm.hidden = true;
  feedbackStatus.textContent = "";
});
feedbackModal.addEventListener("click", event => {
  if (event.target.closest("[data-feedback-close]")) closeFeedbackModal();
  const choice = event.target.closest("[data-feedback-category]");
  if (!choice) return;
  selectedFeedbackCategory = choice.dataset.feedbackCategory;
  feedbackPrompt.textContent = selectedFeedbackCategory === "bug_report"
    ? "What happened? Include the steps that caused the problem."
    : "Be honest. What should I change or improve?";
  feedbackMessage.dataset.placeholder = selectedFeedbackCategory === "bug_report"
    ? "Describe the bug and what you expected to happen…"
    : "Tell me what you think could be better…";
  feedbackChoiceStep.hidden = true;
  feedbackForm.hidden = false;
  feedbackMessage.focus();
});
document.getElementById("feedback-back").addEventListener("click", () => {
  feedbackForm.hidden = true;
  feedbackChoiceStep.hidden = false;
  feedbackStatus.textContent = "";
  selectedFeedbackCategory = null;
});

feedbackMessage.addEventListener("dragover", event => event.preventDefault());
feedbackMessage.addEventListener("drop", event => event.preventDefault());
feedbackMessage.addEventListener("paste", event => {
  const items = Array.from(event.clipboardData?.items || []);
  const images = items.filter(item => item.kind === "file" && item.type.startsWith("image/"));
  if (!images.length) {
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") || "";
    document.execCommand("insertText", false, text);
    return;
  }
  event.preventDefault();
  for (const item of images) {
    const file = item.getAsFile();
    if (!file || !["image/png","image/jpeg","image/webp","image/gif"].includes(file.type)) continue;
    if (file.size > 3 * 1024 * 1024) {
      feedbackStatus.textContent = "Each image must be 3 MB or smaller.";
      continue;
    }
    if (feedbackImageFiles.length >= 4) {
      feedbackStatus.textContent = "You can attach up to 4 images.";
      break;
    }
    const previewUrl = URL.createObjectURL(file);
    const entry = {file, previewUrl};
    feedbackImageFiles.push(entry);
    const preview = document.createElement("div");
    preview.className = "feedback-image-preview";
    const image = document.createElement("img");
    image.src = previewUrl;
    image.alt = "Pasted image preview";
    image.draggable = false;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Remove pasted image");
    remove.addEventListener("click", () => {
      const index = feedbackImageFiles.indexOf(entry);
      if (index >= 0) feedbackImageFiles.splice(index, 1);
      URL.revokeObjectURL(previewUrl);
      preview.remove();
    });
    preview.append(image, remove);
    feedbackImagePreviews.append(preview);
    feedbackStatus.textContent = "";
  }
});

function collectFeedbackBrowserMetadata() {
  const nav = window.navigator;
  const ua = nav.userAgent || "";
  const browser = /Firefox\//.test(ua) ? "Firefox"
    : /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua) ? "Safari"
    : /Chrome|Chromium|Edg\//.test(ua) ? "Chromium-based" : "Other";
  const operatingSystem = /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "macOS"
    : /Android/.test(ua) ? "Android"
    : /iPhone|iPad|iPod/.test(ua) ? "iOS"
    : /Linux/.test(ua) ? "Linux" : "Other";
  const deviceType = /iPad|Tablet/.test(ua) ? "Tablet"
    : /Mobile|iPhone|Android/.test(ua) ? "Mobile" : "Desktop";
  const connection = nav.connection || nav.mozConnection || nav.webkitConnection || null;
  const referrerPath = (() => {
    try {
      const referrer = new URL(document.referrer);
      return ["https://argonplat.com", "https://www.argonplat.com"].includes(referrer.origin)
        ? referrer.pathname.slice(0, 160) : "";
    } catch { return ""; }
  })();
  return {
    page_url: location.origin + location.pathname,
    page_title: document.title,
    referrer_path: referrerPath,
    browser,
    operating_system: operatingSystem,
    device_type: deviceType,
    screen: {
      width: Number(screen.width) || 0,
      height: Number(screen.height) || 0,
      color_depth: Number(screen.colorDepth) || 0
    },
    viewport: {
      width: Number(window.innerWidth) || 0,
      height: Number(window.innerHeight) || 0,
      device_pixel_ratio: Number(window.devicePixelRatio) || 1
    },
    input: {
      touch_points: Number(nav.maxTouchPoints) || 0,
      pointer_coarse: window.matchMedia("(pointer: coarse)").matches
    },
    browser_capabilities: {
      cookies_enabled: Boolean(nav.cookieEnabled),
      online: Boolean(nav.onLine),
      do_not_track: nav.doNotTrack === "1" ? "enabled" : nav.doNotTrack === "0" ? "disabled" : "unspecified"
    },
    display_preferences: {
      color_scheme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      reduced_motion: window.matchMedia("(prefers-reduced-motion: reduce)").matches
    },
    network: {
      effective_type: ["slow-2g", "2g", "3g", "4g"].includes(connection?.effectiveType) ? connection.effectiveType : "unknown",
      save_data: Boolean(connection?.saveData)
    },
    page_state: {
      visibility: document.visibilityState,
      focused: document.hasFocus()
    }
  };
}

feedbackForm.addEventListener("submit", async event => {
  event.preventDefault();
  const message = feedbackMessage.innerText.trim();
  if (!selectedFeedbackCategory || message.length < 5 || message.length > 3000) {
    feedbackStatus.textContent = "Please enter at least 5 characters.";
    return;
  }
  feedbackSubmit.disabled = true;
  feedbackStatus.textContent = "Sending…";
  try {
    const {data:sessionData,error:sessionError} = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData?.session;
    if (!session?.access_token) throw new Error("Sign in again before sending feedback.");
    const attachmentPaths = [];
    for (const item of feedbackImageFiles) {
      const extension = item.file.type === "image/jpeg" ? "jpg" : item.file.type.split("/")[1];
      const path = session.user.id + "/" + crypto.randomUUID() + "." + extension;
      const {error:uploadError} = await supabase.storage
        .from("feedback-attachments")
        .upload(path, item.file, {contentType:item.file.type, upsert:false});
      if (uploadError) throw uploadError;
      attachmentPaths.push(path);
    }
    const {data,error} = await supabase.functions.invoke("coolanas-feedback-email", {
      body: {
        category: selectedFeedbackCategory,
        message,
        attachment_paths: attachmentPaths,
        browser_metadata: collectFeedbackBrowserMetadata()
      }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "Could not send feedback.");
    feedbackStatus.textContent = "Feedback email sent successfully.";
    feedbackMessage.contentEditable = "false";
    feedbackSubmit.disabled = true;
    feedbackSubmit.textContent = "Sent";
  } catch (error) {
    feedbackStatus.textContent = error.message || "Could not send feedback. Please try again.";
    feedbackSubmit.disabled = false;
  }
});

let activeAccountId = null, activeSession = null;
try {
  let session;
  if (isAuthCallback) {
    accountStatus.textContent = "Completing Google sign-in…";
    session = await getCallbackSession();
    startCoolanasPresence(session);
    if (!session) {
      throw new Error(
          "Google returned without an active Coolanas session. Return to sign-in and try again.");
    }
    history.replaceState(null, document.title, location.pathname);
    void window.CoolanasTheme?.loadForSession(session).catch(error =>
      console.warn("Remote appearance settings deferred:", error));
    // New OAuth users may need to choose a username. Reveal the page before
    // waiting for that interaction, otherwise the loading overlay covers the
    // form and makes first-time registration impossible to complete.
    window.CoolanasLoading?.end(dashboardLoadingToken);
    dashboardLoadingToken = null;
    await requireUsername(session);
    activeSession = session;
    activeAccountId = session.user.id;
      const initialDashboardLoads = Promise.allSettled([setupSubjects(), setupStudyStopwatch(), initialiseProfile(session)]);
      await initialDashboardLoads;
  } else {
    session = await getDashboardSession();
    startCoolanasPresence(session);
    if (session) void window.CoolanasTheme?.loadForSession(session).catch(error =>
      console.warn("Remote appearance settings deferred:", error));
    if (!session) {
      accountStatus.textContent = "You are not signed in.";
      accountStatus.textContent = "You are not signed in. Return to sign in.";
    } else {
      // Use the locally authenticated account immediately. Subjects, tasks,
      // stopwatch state, and the contribution graph all hydrate from local
      // storage synchronously; cloud reconciliation must not block first paint.
      void requireUsername(session).catch(error =>
        console.warn("Username verification deferred:", error));
      activeSession = session;
      activeAccountId = session.user.id;
      const initialDashboardLoads = Promise.allSettled([
        setupSubjects(), setupStudyStopwatch(), initialiseProfile(session)
      ]);
      void initialDashboardLoads;
    }
  }
} catch (authError) {
  accountStatus.textContent = "Google sign-in could not be completed.";
  accountStatus.textContent =
      authError?.message || "Authentication failed. Return to sign-in and try again.";
  console.error("Coolanas OAuth callback failed:", authError);
}
window.CoolanasLoading?.end(dashboardLoadingToken);
if (activeAccountId) localStorage.removeItem("coolanas-study-pending-analytics-v1");
let dashboardDataChannel = null;
function subscribeDashboardDataRealtime() {
  if (!activeAccountId || !canSyncDashboard() || dashboardDataChannel) return;
  dashboardDataChannel = supabase.channel("coolanas-dashboard-data-" + activeAccountId)
    .on("postgres_changes", {
      event:"*", schema:"public", table:"coolanas_dashboard_data",
      filter:"user_id=eq." + activeAccountId
    }, () => {
      window.CoolanasRefreshDashboardSubjects?.().catch(error => console.warn("Realtime subject refresh failed:",error));
      window.CoolanasRefreshDashboardTasks?.().catch(error => console.warn("Realtime task refresh failed:",error));
    })
    .subscribe(status => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        markDashboardOffline();
        console.warn("Dashboard data Realtime status:",status);
      }
    });
}
// Dashboard Realtime is connected only after the stopwatch confirms the cloud is reachable.
supabase.auth.onAuthStateChange((event, nextSession) => {
  activeSession = nextSession;
  // Supabase emits SIGNED_OUT before leaveAccount's promise resolves. Redirect
  // directly to the sign-in route instead of reloading the now signed-out dashboard.
  if (event === "SIGNED_OUT") {
    location.replace("/");
    return;
  }
  if (isSigningOut) return;
  if ((nextSession?.user?.id || null) !== activeAccountId) location.reload();
});

// Dashboard side panels expand from their fixed edge positions.
function setupExpandableDashboardPanels() {
  const taskCard = document.getElementById("task-list-card");
  const taskToggle = document.getElementById("task-list-toggle");
  const streakCard = document.getElementById("study-streak-card");
  const streakToggle = document.getElementById("study-streak-toggle");
  const bind = (panel, toggle, label) => {
    if (!panel || !toggle) return;
    panel.classList.add("is-collapsed");
    panel.classList.remove("is-expanded");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Expand " + label);
    toggle.title = "Expand " + label;
    toggle.addEventListener("click", () => {
      const expanded = panel.classList.toggle("is-expanded");
      panel.classList.toggle("is-collapsed", !expanded);
      toggle.setAttribute("aria-expanded", String(expanded));
      toggle.setAttribute("aria-label", (expanded ? "Collapse " : "Expand ") + label);
      toggle.title = (expanded ? "Collapse " : "Expand ") + label;
    });
  };
  bind(taskCard, taskToggle, "task list");
  bind(streakCard, streakToggle, "study streak");
}
setupExpandableDashboardPanels();

// Dashboard navigation panels.
const navSearch = document.getElementById("search-toggle");
const navAnalytics = document.getElementById("analytics-toggle");
const searchPanel = document.getElementById("search-panel");
const analyticsPanel = document.getElementById("analytics-panel");
function closeNavPanels() {
  searchPanel.hidden = true;
  analyticsPanel.hidden = true;
  navSearch.setAttribute("aria-expanded", "false");
  navAnalytics.setAttribute("aria-expanded", "false");
}
function toggleNavPanel(panel, button) {
  const shouldOpen = panel.hidden;
  closeNavPanels();
  if (shouldOpen) {
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    panel.querySelector("input")?.focus();
  }
}
document.querySelectorAll(".panel [data-close]")
    .forEach(button => button.addEventListener("click", closeNavPanels));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeNavPanels();
});
