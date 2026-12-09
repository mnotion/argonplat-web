/* Account-scoped appearance bootstrap backed by server JSON state and mirrored to B2 settings.json. */
(() => {
  const root = document.documentElement;
  let mode = "light";
  let userId = null;
  let supabase = null;
  let ready = false;
  let activeAccessToken = null;
  let pendingThemeSave = null;
  let clientReadyResolve;
  const clientReady = new Promise(resolve => { clientReadyResolve = resolve; });
  const loads = new Map();
  const retryTimers = new Map();

  const apply = (nextMode = mode) => {
    mode = nextMode === "dark" ? "dark" : "light";
    root.classList.toggle("dark-mode", mode === "dark");
    root.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = mode === "dark" ? "#17191d" : "#ffffff";
    window.dispatchEvent(new CustomEvent("coolanas:themechange", {detail:{mode}}));
  };

  async function callFilesFunction(body) {
    if (!supabase) throw new Error("Your settings are not ready yet.");
    const {data:{session},error:sessionError} = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const token = session?.access_token || activeAccessToken;
    if (!token) throw new Error("Your session has expired. Sign in again.");
    activeAccessToken = token;
    const response = await fetch("https://nacwftrsdpglzrhasmit.supabase.co/functions/v1/coolanas-files-b2", {
      method:"POST",
      credentials:"omit",
      headers:{
        "Content-Type":"application/json",
        apikey:"sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF",
        Authorization:"Bearer " + token
      },
      body:JSON.stringify(body)
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok || data?.error)
      throw new Error(data?.error || "Settings request failed (HTTP " + response.status + ").");
    return data;
  }

  const save = async value => {
    if (!userId) throw new Error("Your settings are not ready yet.");
    await callFilesFunction({action:"settings_update",settings:{theme:value}});
  };

  const persistTheme = async value => {
    if (!userId || !supabase) return;
    pendingThemeSave = value;
    try { localStorage.setItem("coolanas-theme:" + userId, value); } catch {}
    try {
      await save(value);
      if (pendingThemeSave === value) pendingThemeSave = null;
    } catch (error) {
      console.warn("Appearance save deferred until connectivity returns:", error);
      if (navigator.onLine) {
        setTimeout(() => {
          if (pendingThemeSave === value && navigator.onLine) void persistTheme(value);
        }, 30000);
      }
    }
  };

  const set = (nextMode) => {
    apply(nextMode);
    if (userId) void persistTheme(mode);
    else {
      try { localStorage.setItem("coolanas-theme", mode); } catch {}
    }
  };

  async function flushThemeOnExit() {
    if (!pendingThemeSave || !userId || !activeAccessToken) return;
    const value = pendingThemeSave;
    try {
      await fetch("https://nacwftrsdpglzrhasmit.supabase.co/functions/v1/coolanas-files-b2", {
        method:"POST",
        keepalive:true,
        credentials:"omit",
        headers:{
          "Content-Type":"application/json",
          apikey:"sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF",
          Authorization:"Bearer " + activeAccessToken
        },
        body:JSON.stringify({action:"settings_update",settings:{theme:value}})
      });
    } catch (error) {
      console.warn("Final theme settings sync will retry on next sign-in:",error);
    }
  }
  window.addEventListener("pagehide", () => { void flushThemeOnExit(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void flushThemeOnExit();
  });

  let initialTheme = "light";
  try { initialTheme = localStorage.getItem("coolanas-theme") === "dark" ? "dark" : "light"; } catch {}
  apply(initialTheme);
  window.CoolanasTheme = {
    get: () => mode,
    set,
    apply,
    ready: () => ready
  };

  function scheduleSettingsRetry(targetUserId) {
    if (retryTimers.has(targetUserId)) clearTimeout(retryTimers.get(targetUserId));
    const timer = setTimeout(async () => {
      retryTimers.delete(targetUserId);
      if (userId !== targetUserId) return;
      try {
        const {data:{session},error} = await supabase.auth.getSession();
        if (error) throw error;
        if (session?.user?.id === targetUserId) await loadForSession(session);
      } catch (error) {
        console.warn("Account settings retry deferred:",error);
        scheduleSettingsRetry(targetUserId);
      }
    },60000);
    retryTimers.set(targetUserId,timer);
  }

  async function loadForSession(session) {
    if (!session?.user?.id) return {};
    activeAccessToken = session.access_token;
    const nextUserId = session.user.id;
    // Appearance is locally fixed to light. An offline dashboard must not wait
    // for the settings module or a settings_get request to finish.
    if (!navigator.onLine || !supabase) {
      userId = nextUserId;
      ready = true;
      let cachedTheme = "light";
      try {
        cachedTheme = localStorage.getItem("coolanas-theme:" + nextUserId) ||
          localStorage.getItem("coolanas-theme") || "light";
      } catch {}
      apply(cachedTheme);
      return {theme:mode, offline:true};
    }
    await clientReady;
    const {error: sessionSetError} = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token
    });
    if (sessionSetError) throw sessionSetError;
    if (userId !== nextUserId) {
      userId = nextUserId;
      ready = false;
    }
    if (loads.has(nextUserId)) return loads.get(nextUserId);

    const task = (async () => {
      apply();

      const data = await callFilesFunction({action:"settings_get"});
      const settings = data?.settings && typeof data.settings === "object" ? data.settings : {};
      const cloudTheme = settings.theme === "dark" || settings.theme === "light"
        ? settings.theme : null;
      const importPending = data?.legacyImportPending === true;
      let cachedTheme = "light";
      try {
        cachedTheme = localStorage.getItem("coolanas-theme:" + nextUserId) ||
          localStorage.getItem("coolanas-theme") || "light";
      } catch {}
      apply(cloudTheme || cachedTheme);
      try { localStorage.setItem("coolanas-theme:" + nextUserId, mode); } catch {}
      if (!importPending && !cloudTheme) await persistTheme(mode);
      ready = true;
      if (!importPending) retryTimers.delete(nextUserId);
      window.dispatchEvent(new CustomEvent("coolanas:settingsready", {
        detail:{settings,userId:nextUserId,legacyImportPending:importPending,mirrorPending:data?.mirrorPending===true}
      }));
      if (importPending) scheduleSettingsRetry(nextUserId);
      return settings;
    })().catch(error => {
      console.error("Could not load account settings:", error);
      ready = true;
      window.dispatchEvent(new CustomEvent("coolanas:settingsready", {
        detail:{settings:{},userId:nextUserId,error}
      }));
      scheduleSettingsRetry(nextUserId);
      return {};
    }).finally(() => loads.delete(nextUserId));

    loads.set(nextUserId, task);
    return task;
  }

  window.CoolanasTheme = {
    get: () => mode,
    set,
    apply,
    ready: () => ready,
    loadForSession
  };

  let clientInitPromise = null;
  async function initialiseSettingsClient() {
    if (supabase) return supabase;
    if (clientInitPromise) return clientInitPromise;
    if (!navigator.onLine) {
      clientReadyResolve();
      return null;
    }
    clientInitPromise = (async () => {
      try {
        const {createClient} = await import("https://esm.sh/@supabase/supabase-js@2.119.0?bundle");
        supabase = createClient(
          "https://nacwftrsdpglzrhasmit.supabase.co",
          "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF",
          {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
        );
        clientReadyResolve();
        supabase.auth.onAuthStateChange((_event, session) => {
          if (session?.access_token) activeAccessToken = session.access_token;
        });
        const {data:{session}, error} = await supabase.auth.getSession();
        if (error) throw error;
        if (session?.user && navigator.onLine) void loadForSession(session);
        return supabase;
      } catch (error) {
        clientReadyResolve();
        console.warn("Account settings client initialisation deferred:", error);
        return null;
      } finally {
        clientInitPromise = null;
      }
    })();
    return clientInitPromise;
  }
  if (navigator.onLine) void initialiseSettingsClient();
  window.addEventListener("online", () => { void initialiseSettingsClient(); });
  window.addEventListener("online", () => {
    if (pendingThemeSave && supabase) void persistTheme(pendingThemeSave);
  });
})();
