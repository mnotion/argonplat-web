const DB_NAME = "coolanas-background-uploads";
const DB_VERSION = 3;
const STORE = "tasks";
const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const activeControllers = new Map();
function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(STORE) ?
          request.transaction.objectStore(STORE) :
          db.createObjectStore(STORE, {keyPath: "id"});
      if (!store.indexNames.contains("status")) store.createIndex("status", "status");
      if (!store.indexNames.contains("batchId")) store.createIndex("batchId", "batchId");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (!db.objectStoreNames.contains(STORE)) {
        db.close();
        reject(new Error("Upload tasks store is missing after upgrade."));
        return;
      }
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}
async function getTasks() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}
async function saveTask(task) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(task);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
async function patchTask(id, patch) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const request = store.get(id);
    request.onsuccess = () => {
      if (request.result) store.put({...request.result, ...patch, updatedAt: Date.now()});
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function removeTask(id) {
  const db = await openDb();
  return new Promise(resolve => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = tx.onerror = () => resolve();
  });
}
async function updateClients() {
  const tasks = await getTasks();
  const clients = await self.clients.matchAll({type: "window", includeUncontrolled: true});
  for (const client of clients) client.postMessage({type: "COOLANAS_UPLOADS_UPDATED"});
}
async function invoke(action, task, payload = {}) {
  const response = await fetch(SUPABASE_URL + "/functions/v1/coolanas-files-b2", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + task.accessToken,
      "apikey": SUPABASE_KEY
    },
    body: JSON.stringify({action, ...payload})
  });
  let data = {};
  try {
    data = await response.json();
  } catch {
  }
  if (!response.ok || data.error)
    throw new Error(data.error || ("Storage request failed (" + response.status + ")."));
  return data;
}
async function uploadTask(task) {
  const latest = (await getTasks()).find(value => value.id === task.id);
  if (!latest || latest.status === "cancelled") return;
  const controller = new AbortController();
  activeControllers.set(task.id, controller);
  await patchTask(task.id, {status: "uploading", error: null, startedAt: Date.now()});
  await updateClients();
  try {
    let current = task;
    if (!current.itemId || !current.uploadUrl) {
      const created = await invoke(
          "create_upload", current,
          {parentId: current.parentId, name: current.fileName, contentType: current.contentType});
      current = {
        ...current,
        itemId: created.item.id,
        uploadUrl: created.uploadUrl,
        contentType: created.contentType
      };
      await patchTask(
          task.id,
          {itemId: current.itemId, uploadUrl: current.uploadUrl, contentType: current.contentType});
    }
    let response = await fetch(current.uploadUrl, {
      method: "PUT",
      headers: {"Content-Type": current.contentType},
      body: current.file,
      signal: controller.signal
    });
    if ((response.status === 403 || response.status === 401) && current.itemId) {
      await invoke("delete", current, {id: current.itemId}).catch(() => {});
      const fresh = await invoke(
          "create_upload", current,
          {parentId: current.parentId, name: current.fileName, contentType: current.contentType});
      current = {
        ...current,
        itemId: fresh.item.id,
        uploadUrl: fresh.uploadUrl,
        contentType: fresh.contentType
      };
      await patchTask(
          task.id,
          {itemId: current.itemId, uploadUrl: current.uploadUrl, contentType: current.contentType});
      response = await fetch(current.uploadUrl, {
        method: "PUT",
        headers: {"Content-Type": current.contentType},
        body: current.file,
        signal: controller.signal
      });
    }
    if (!response.ok) throw new Error("File upload failed (" + response.status + ").");
    const afterUpload = (await getTasks()).find(value => value.id === task.id);
    if (!afterUpload || afterUpload.status === "cancelled")
      throw new DOMException("Upload terminated", "AbortError");
    await invoke("finish_upload", current, {id: current.itemId});
    await patchTask(task.id, {
      status: "complete",
      completedAt: Date.now(),
      error: null,
      file: null,
      uploadUrl: null,
      accessToken: null
    });
  } catch (error) {
    const latest = (await getTasks()).find(value => value.id === task.id);
    if (latest?.status === "cancelled" || error.name === "AbortError") {
      const itemId = latest?.itemId || task.itemId;
      if (itemId) await invoke("delete", task, {id: itemId}).catch(() => {});
      await patchTask(
          task.id, {status: "cancelled", file: null, uploadUrl: null, error: "Terminated by you"});
      return;
    }
    const transient = /fetch|network|temporar|expired|429|500|502|503|504/i.test(error.message);
    await patchTask(task.id, {status: transient ? "pending" : "failed", error: error.message});
    throw error;
  } finally {
    activeControllers.delete(task.id);
  }
}
async function currentItemId(id) {
  return (await getTasks()).find(value => value.id === id)?.itemId || null;
}
async function terminateTasks(ownerId, taskIds) {
  const wanted = new Set(taskIds || []);
  const tasks = (await getTasks()).filter(task => task.ownerId === ownerId && wanted.has(task.id));
  for (const task of tasks) {
    activeControllers.get(task.id)?.abort();
    if (task.itemId) await invoke("delete", task, {id: task.itemId}).catch(() => {});
    await patchTask(task.id, {
      status: "cancelled",
      file: null,
      accessToken: null,
      uploadUrl: null,
      error: "Terminated by you"
    });
  }
  await updateClients();
}
async function processQueueImpl() {
  const tasks =
      (await getTasks()).filter(task => task.status === "pending" || task.status === "uploading");
  let cursor = 0, transientFailure = null;
  async function worker() {
    while (cursor < tasks.length) {
      const task = tasks[cursor++];
      try {
        await uploadTask(task);
      } catch (error) {
        if (/fetch|network|temporar|expired|429|500|502|503|504/i.test(error.message))
          transientFailure = error;
      }
      await updateClients();
    }
  }
  await Promise.all(Array.from({length: Math.min(3, tasks.length)}, worker));
  await updateClients();
  if (transientFailure) throw transientFailure;
  const remaining =
      (await getTasks()).some(task => task.status === "pending" || task.status === "uploading");
  if (remaining) throw new Error("Uploads remain queued.");
}
let processingPromise = null;
function processQueue() {
  if (processingPromise) return processingPromise;
  processingPromise = processQueueImpl().finally(() => {
    processingPromise = null;
  });
  return processingPromise;
}
const APP_CACHE = "coolanas-app-shell-v1";
const APP_SHELL = [
  "/dashboard/",
  "/css/dashboard.css?v=profile-drawer-stack-fix-1",
  "/css/theme.css?v=sitewide-theme-2",
  "/css/site-navigation.css?v=3",
  "/css/loading.css?v=argon-cloud-1",
  "/js/theme.js?v=theme-client-session-fix-3",
  "/js/loading.js?v=argon-cloud-1",
  "/js/offline-navigation.js?v=1",
  "/js/dashboard.js?v=cache-first-3",
  "/js/upload-manager.js?v=4",
  "https://esm.sh/@supabase/supabase-js@2.119.0"
];
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(APP_CACHE);
  await Promise.all(APP_SHELL.map(async url => {
    try {
      const response = await fetch(url, {cache: "reload"});
      if (response.ok) await cache.put(url, response);
    } catch (error) {
      console.warn("Could not pre-cache offline app resource:", url, error);
    }
  }));
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  await self.clients.claim();
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith("coolanas-app-shell-") && name !== APP_CACHE)
      .map(name => caches.delete(name)));
})()));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const esmModule = url.origin === "https://esm.sh";
  const navigation = request.mode === "navigate" && sameOrigin;
  const staticAsset = sameOrigin && /\\.(?:js|css|svg|woff2?)$/i.test(url.pathname);
  if (!navigation && !staticAsset && !esmModule) return;
  event.respondWith((async () => {
    const cache = await caches.open(APP_CACHE);
    const cached = await cache.match(request);
    if (cached) {
      event.waitUntil(fetch(request).then(response => {
        if (response.ok) return cache.put(request, response.clone());
      }).catch(() => {}));
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      if (navigation) {
        const dashboard = await cache.match("/dashboard/");
        if (dashboard) return dashboard;
      }
      throw error;
    }
  })());
});
self.addEventListener("sync", event => {
  if (event.tag === "coolanas-upload-queue") event.waitUntil(processQueue());
});
self.addEventListener("message", event => {
  if (event.data?.type === "PROCESS_COOLANAS_UPLOADS") event.waitUntil(processQueue());
  if (event.data?.type === "TERMINATE_COOLANAS_UPLOADS")
    event.waitUntil(terminateTasks(event.data.ownerId, event.data.taskIds));
  if (event.data?.type === "REFRESH_COOLANAS_UPLOADS") event.waitUntil(updateClients());
});
