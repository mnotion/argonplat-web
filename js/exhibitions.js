const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
let bucketsLoadingToken = window.CoolanasLoading?.begin("buckets") ?? null;
const {createClient} = await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase = createClient(
    SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY,
    {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}});

const {data: {session}, error: sessionError} = await supabase.auth.getSession();
if (sessionError || !session) {
  location.replace("/");
  throw new Error("Sign-in required");
}
void window.CoolanasTheme?.loadForSession(session).catch(error => console.warn("Remote appearance settings deferred:", error));
const user = session.user;

// Keep the Buckets page's global navigation explicit. The authenticated
// Supabase session is persisted by the client above, so same-site navigation
// to these routes retains the active account session.
document.querySelector('.bucket-global-navigation a[data-nav="home"]')
    ?.addEventListener("click", event => {
      event.preventDefault();
      location.assign("https://argonplat.com/dashboard/");
    });
document.querySelector('.bucket-global-navigation a[data-nav="analytics"]')
    ?.addEventListener("click", event => {
      event.preventDefault();
      location.assign("https://argonplat.com/analytics/");
    });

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
const filesFunction = "coolanas-files-b2";
const lockSvg = "<svg class=\"folder-icon bucket-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"4\" y=\"10\" width=\"16\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3\"/></svg>";
const bucketSvg =
    "<svg class=\"folder-icon bucket-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5.1 8.2C3.3 5.1 5.7 2.5 12 2.5s8.7 2.6 6.9 5.7\"/><path d=\"M3.2 8.2h17.6l-2 12.1c-4.4 1.6-9.2 1.6-13.6 0L3.2 8.2Z\"/><path d=\"M3.2 8.2c4.9 1.1 12.7 1.1 17.6 0\"/><path d=\"M6.1 17.5c3.8 1 8 1 11.8 0\"/></svg>";

const folderSvg =
    "<svg class=\"folder-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3.5 6.5h6l2 2H20a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-16A1.5 1.5 0 0 1 2.5 18V8a1.5 1.5 0 0 1 1-1.5Z\"/></svg>";

const zipFolderSvg =
    "<svg class=\"folder-icon zip-folder-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3.5 6.5h6l2 2H20a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-16A1.5 1.5 0 0 1 2.5 18V8a1.5 1.5 0 0 1 1-1.5Z\"/><path d=\"M6 13h12\" stroke-width=\"1.7\"/><path d=\"M7.2 12.1v1.8m2-1.8v1.8m2-1.8v1.8m2-1.8v1.8m2-1.8v1.8\" stroke-width=\"1.25\"/><rect x=\"17.1\" y=\"11.7\" width=\"2.1\" height=\"2.6\" rx=\"0.7\" fill=\"currentColor\" stroke=\"none\"/></svg>";

const fileSvg =
    "<svg class=\"file-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3.8h8l4 4V20H6z\"/><path d=\"M14 3.8V8h4\"/></svg>";

const list = document.getElementById("files-list");
const toolbar = document.getElementById("files-toolbar");
const currentFolder = document.getElementById("current-folder");
const viewer = document.getElementById("file-viewer");
const viewerTitle = document.getElementById("viewer-title");
const viewerContent = document.getElementById("viewer-content");

function applyFilesTheme(mode) {
  // This page listens to coolanas:themechange. Calling CoolanasTheme.apply()
  // here redispatches that same event and creates an infinite recursion loop.
  const resolvedMode = mode === "dark" ? "dark" : "light";
  document.documentElement.classList.toggle("dark-mode", resolvedMode === "dark");
  document.documentElement.dataset.theme = resolvedMode;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.content = resolvedMode === "dark" ? "#17191d" : "#ffffff";

}
applyFilesTheme(window.CoolanasTheme?.get() || "light");
window.addEventListener("coolanas:themechange", event => applyFilesTheme(event.detail?.mode || "light"));
window.addEventListener("storage", event => {
  if (event.key === "coolanas-theme") {
    applyFilesTheme(event.newValue === "dark" ? "dark" : "light");
  }
});
const uploadOverlay = document.getElementById("upload-overlay");
const uploadTitle = document.getElementById("upload-title");
const uploadDetail = document.getElementById("upload-detail");
const uploadProgress = document.getElementById("upload-progress-bar");
const uploadMini = document.getElementById("upload-mini");
const uploadMiniBar = document.getElementById("upload-mini-bar");
const uploadMiniPercent = document.getElementById("upload-mini-percent");
let activeUploadController = null, uploadMinimised = false, uploadCancelled = false;
document.getElementById("upload-minimise").addEventListener("click", () => {
  uploadMinimised = true;
  uploadOverlay.hidden = true;
  uploadMini.hidden = false;
});

document.getElementById("upload-cancel").addEventListener("click", () => {
  if (activeUploadController) {
    uploadCancelled = true;
    activeUploadController.abort();
  }
});
uploadMini.addEventListener("click", () => {
  uploadMinimised = false;
  uploadMini.hidden = true;
  uploadOverlay.hidden = false;
});
const dropHint = document.getElementById("drop-hint");
const marquee = document.getElementById("selection-marquee");
let items = [], ownedItems = [], currentFolderId = null, searchQuery = "", lastItemsLoad = 0;
let exhibitionRootId = null, exhibitionRecords = [], exhibitionTotalBytes = 0;
const workspaceCacheKey = "coolanas-bucket-cache:v2:" + user.id;
const workspaceCacheMaxAge = 10 * 60 * 1000;
let workspaceCacheTimestamp = 0;
let metadataCacheTimestamp = 0;
let renderedSharedBucketsSignature = "";
let sharedFolderCache = {};
function readWorkspaceCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(workspaceCacheKey) || "null");
    if (!cached || cached.userId !== user.id || !Array.isArray(cached.items)) return null;
    return cached;
  } catch {
    return null;
  }
}
function writeWorkspaceCache() {
  try {
    localStorage.setItem(workspaceCacheKey, JSON.stringify({
      userId: user.id,
      savedAt: workspaceCacheTimestamp || Date.now(),
      metadataSavedAt: metadataCacheTimestamp,
      rootId: exhibitionRootId,
      items: ownedItems,
      exhibitions: exhibitionRecords,
      totalBytes: exhibitionTotalBytes,
      sharedBuckets: sharedBucketRecords,
      sharedByYou: sharedByYouRecords,
      sharedFolderCache
    }));
  } catch (error) {
    console.warn("Could not cache bucket contents:", error.message);
  }
}
let activeSharedBucket = null, sharedBucketRecords = [], sharedByYouRecords = [], currentShareBucket = null;
const selectedIds = new Set();
let activeSettingsItem = null;
let pendingDeleteIds = [];
let internalDragIds = [];
let externalDragDepth = 0;
let objectUrl = null;
const main = document.querySelector("main");
const bucketViewNodes = {
  "my-stuff": document.getElementById("my-stuff-view"),
  pairs: document.getElementById("pairs-view"),
  shop: document.getElementById("shop-view"),
};
let activeBucketView = "my-stuff";
let sharedReturnView = "pairs";
function setBucketView(view) {
  if (!bucketViewNodes[view]) return;
  if (view !== "my-stuff" && activeSharedBucket) {
    activeSharedBucket = null;
    items = ownedItems;
    currentFolderId = exhibitionRootId;
    renderItems();
  }
  const previousView = activeBucketView;
  activeBucketView = view;
  if (previousView === "shop" && view !== "shop") void flushPendingMutations({force:true});
  for (const [key, node] of Object.entries(bucketViewNodes)) {
    if (node) node.hidden = key !== view;
  }
  document.querySelectorAll("[data-bucket-view]").forEach(button => {
    const active = button.dataset.bucketView === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  document.body.dataset.bucketView = view;
  if (view === "pairs") void refreshSharedBuckets({force:false, silent:false});
  if (view === "my-stuff") window.setTimeout(() => void refreshForkedShopBuckets(), 0);
  // Mart is loaded once when the page initializes. Switching views must not refetch it.
}
document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-bucket-view]");
  if (!trigger) return;
  event.preventDefault();
  setBucketView(trigger.dataset.bucketView);
  if (trigger.closest(".profile-drawer")) closeProfileDrawer();
});
setBucketView("my-stuff");


const shopFunction = "coolanas-bucket-shop";

async function invokeShopAction(body) {
  const {data: sessionData} = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) throw new Error("Sign in again to manage this listing.");
  const {data,error} = await supabase.functions.invoke(shopFunction,{
    body,
    headers:{Authorization:"Bearer " + accessToken}
  });
  if (error) {
    let detail = "";
    const response = error.context;
    if (response && typeof response.clone === "function") {
      try {
        const payload = await response.clone().json();
        detail = payload?.error || payload?.details || "";
      } catch {}
    }
    throw new Error(detail || data?.error || error.message || "Bucket Shop request failed.");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
let shopBucketRegistry = [];
let shopRefreshInFlight = null;
let shopLastLoadedAt = 0;

function renderShopBucketRegistry(buckets) {
  shopBucketRegistry = Array.isArray(buckets) ? buckets : [];
  const list = document.getElementById("shop-bucket-list");
  list.replaceChildren();

  if (!buckets.length) {
    const empty = document.createElement("p");
    empty.className = "shop-bucket-empty";
    empty.textContent = "No buckets yet. Create one in My Stuff and its bID will appear here.";
    list.append(empty);
    return;
  }

  for (const bucket of shopBucketRegistry) {
    const card = document.createElement("article");
    card.className = "shop-bucket-row";
    card.setAttribute("role", "listitem");

    const details = document.createElement("div");
    details.className = "shop-bucket-details";
    const name = document.createElement("strong");
    name.textContent = bucket.name || "Untitled bucket";
    const state = document.createElement("span");
    const publications = Array.isArray(bucket.publications) ? bucket.publications : [];
    const live = publications.some(item => item.type === "live" && item.status === "published");
    state.textContent = live ? "Live listing active" : "Not published";
    details.append(name, state);

    const identifier = document.createElement("code");
    identifier.className = "shop-bucket-id";
    identifier.textContent = bucket.bID || "ID pending";

    const status = document.createElement("span");
    status.className = "shop-bucket-status";
    status.textContent = live ? "Public" : "Private";

    card.append(details, identifier, status);
    list.append(card);
  }
}

async function refreshShopBackend({force = false} = {}) {
  if (shopRefreshInFlight) {
    if (!force) return shopRefreshInFlight;
    await shopRefreshInFlight;
  }
  if (!force && shopLastLoadedAt && Date.now() - shopLastLoadedAt < 15000) return;

  const status = document.getElementById("shop-backend-status");
  const feedback = document.getElementById("shop-backend-feedback");
  status.textContent = "Connecting…";
  status.dataset.state = "loading";
  feedback.textContent = "";

  shopRefreshInFlight = (async () => {
    try {
      const {data, error} = await supabase.functions.invoke(shopFunction, {
        body: {action: "bootstrap"}
      });
      if (error) throw new Error(error.message || "Could not connect to Bucket Shop.");
      if (data?.error) throw new Error(data.error);

      document.getElementById("shop-username").textContent =
        data.profile?.username || "Username not set";
      document.getElementById("shop-uit").textContent = data.profile?.uit || "Unavailable";
      let buckets = Array.isArray(data.buckets) ? data.buckets : [];
      // My Stuff is the source of truth for the visible bucket list. If the
      // registry response omits buckets, resolve each owned folder directly
      // through an authenticated, ownership-checked backend action.
      if (!buckets.length && Array.isArray(exhibitionRecords) && exhibitionRecords.length) {
        const recovered = await Promise.all(exhibitionRecords.map(async item => {
          const {data:identity,error:identityError}=await supabase.functions.invoke(shopFunction,{
            body:{action:"ensure_bucket_identity",bucketId:item.id}
          });
          if(identityError||identityError.data?.error||identity?.error)
            throw new Error(identity?.error||identityError?.message||"Could not connect bucket "+item.name+".");
          return {...identity,publications:[]};
        }));
        buckets = recovered;
      }
      renderShopBucketRegistry(buckets);

      status.textContent = "Backend connected";
      status.dataset.state = "ready";
      shopLastLoadedAt = Date.now();
    } catch (error) {
      status.textContent = "Connection unavailable";
      status.dataset.state = "error";
      feedback.textContent = error.message || "Could not load the Bucket Shop registry.";
      document.getElementById("shop-bucket-list").replaceChildren();
      const failed = document.createElement("p");
      failed.className = "shop-bucket-empty";
      failed.textContent = "The bucket registry could not be loaded.";
      document.getElementById("shop-bucket-list").append(failed);
    } finally {
      shopRefreshInFlight = null;
    }
  })();

  return shopRefreshInFlight;
}


/* Restored Shop catalogue and connected publishing flow. */
let shopCatalogListings = [];
let activeShopFilter = null;
// The public catalogue is fetched as an authoritative snapshot. Do not
// hydrate it from browser storage: cached entries can outlive a deleted or
// newly-private publication and can be shared by different signed-in accounts.
try { localStorage.removeItem("coolanas:mart:public-catalog:v1"); } catch {}

const shopSearchInput = document.getElementById("shop-search");
const shopListings = document.getElementById("shop-listings");

function shopEmptyState(title, description) {
  const empty = document.createElement("div");
  empty.className = "shop-empty-state";
  const icon = document.createElement("div");
  icon.className = "shop-empty-icon";
  const image = document.createElement("img");
  image.src = "/assets/images/bucket-photo.svg?v=1";
  image.alt = "";
  icon.append(image);
  const heading = document.createElement("h2");
  heading.textContent = title;
  const copy = document.createElement("p");
  copy.textContent = description;
  empty.append(icon, heading, copy);
  return empty;
}

const FORK_LIST_CACHE_KEY = "coolanas-fork-list:v1:" + user.id;
let forkListRefreshInFlight = null;
function readForkListCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(FORK_LIST_CACHE_KEY) || "null");
    return cached && Array.isArray(cached.forks) ? cached.forks : null;
  } catch { return null; }
}
function writeForkListCache(forks) {
  try {
    localStorage.setItem(FORK_LIST_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      forks: (Array.isArray(forks) ? forks : []).map(fork => ({
        id: fork.id,
        bucketName: fork.bucketName,
        ownerUsername: fork.ownerUsername,
        folderColor: fork.folderColor,
        sizeBytes: fork.sizeBytes == null ? null : (Number(fork.sizeBytes) || 0)
      }))
    }));
  } catch (error) {
    console.warn("Could not cache forked buckets:", error?.message || error);
  }
}
function renderForkedShopBuckets(forks) {
  const grid = document.getElementById("shop-forked-list");
  const title = document.getElementById("shop-forked-title");
  if (!grid || !title) return;
  const safeForks = Array.isArray(forks) ? forks : [];
  const totalBytes = safeForks.reduce((sum, fork) => sum + Math.max(0, Number(fork.sizeBytes) || 0), 0);
  grid.replaceChildren();
  title.hidden = !safeForks.length;
  title.textContent = "Forked · " + formatStorage(totalBytes);
  if (!safeForks.length) {
    const empty = document.createElement("p");
    empty.className = "shared-bucket-empty";
    empty.textContent = "You haven't forked any buckets yet";
    grid.append(empty);
    return;
  }
  for (const fork of safeForks) {
    const card = document.createElement("article");
    card.className = "shared-bucket-card-owner forked-bucket-card";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "shared-bucket-card-open forked-bucket-card-open";
    const artwork = document.createElement("div");
    artwork.className = "forked-bucket-artwork";
    const icon = document.createElement("div");
    icon.className = "shop-listing-bucket-icon";
    icon.innerHTML = bucketSvg;
    const forkColor = typeof fork.folderColor === "string" && /^#[0-9a-f]{6}$/i.test(fork.folderColor)
      ? fork.folderColor : "#4b9b76";
    icon.style.color = forkColor;
    icon.querySelector("svg")?.style.setProperty("stroke", forkColor, "important");
    artwork.append(icon);
    const name = document.createElement("span");
    name.className = "shared-bucket-name";
    name.textContent = fork.bucketName || "Untitled bucket";
    const owner = document.createElement("span");
    owner.className = "forked-bucket-owner";
    owner.textContent = (fork.ownerUsername || "Unknown creator") +
      (fork.sizeBytes != null && Number.isFinite(Number(fork.sizeBytes)) && Number(fork.sizeBytes) >= 0
        ? " · " + formatStorage(Number(fork.sizeBytes)) : "");
    open.append(artwork, name, owner);
    card.append(open);
    open.addEventListener("click", () => openForkedBucket(fork, open));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "shared-bucket-manage forked-bucket-remove";
    remove.setAttribute("aria-label", "Remove fork");
    remove.title = "Remove fork";
    remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>';
    remove.addEventListener("click", async () => {
      const confirmed = window.confirm("Nullify access to “" + (fork.bucketName || "this bucket") + "”?");
      if (!confirmed) return;
      remove.disabled = true;
      try {
        const result = await supabase.functions.invoke(shopFunction, {body:{action:"unfork",forkId:fork.id}});
        if (result.error || result.data?.error)
          throw new Error(result.data?.error || result.error?.message || "Could not remove fork.");
        const nextForks = safeForks.filter(item => item.id !== fork.id);
        writeForkListCache(nextForks);
        renderForkedShopBuckets(nextForks);
      } catch (error) {
        remove.disabled = false;
        alert(error.message || "Could not remove fork.");
      }
    });
    card.append(remove);
    grid.append(card);
  }
}
async function refreshForkedShopBuckets({force = false} = {}) {
  const grid = document.getElementById("shop-forked-list");
  if (!grid) return;
  if (forkListRefreshInFlight) return forkListRefreshInFlight;
  const cachedForks = readForkListCache();
  if (cachedForks) renderForkedShopBuckets(cachedForks);
  forkListRefreshInFlight = (async () => {
    try {
      const {data, error} = await supabase.functions.invoke(shopFunction, {body:{action:"my_forks"}});
      if (error || data?.error)
        throw new Error(data?.error || error?.message || "Could not load forks.");
      const forks = Array.isArray(data?.forks) ? data.forks : [];
      writeForkListCache(forks);
      renderForkedShopBuckets(forks);
    } catch (error) {
      // Keep the last rendered/cache snapshot visible when the network is unavailable.
      if (!cachedForks) {
        const p = document.createElement("p");
        p.className = "shared-bucket-empty";
        p.textContent = error.message || "Could not load forks.";
        grid.replaceChildren(p);
      }
      console.warn("Fork list background sync failed:", error.message);
    } finally {
      forkListRefreshInFlight = null;
    }
  })();
  return forkListRefreshInFlight;
}
function showShopPasswordHint(message) {
  let hint = document.getElementById("shop-password-global-hint");
  if (!hint) {
    hint = document.createElement("div");
    hint.id = "shop-password-global-hint";
    hint.className = "shop-password-global-hint";
    hint.setAttribute("role", "alert");
    document.body.append(hint);
  }
  hint.textContent = message;
  hint.classList.add("is-visible");
  window.clearTimeout(hint._hideTimer);
  hint._hideTimer = window.setTimeout(() => hint.classList.remove("is-visible"), 1900);
}
function renderShopCatalog() {
  if (!shopListings) return;
  const query = (shopSearchInput?.value || "").trim().toLocaleLowerCase();
  let listings = [...shopCatalogListings];
  if (activeShopFilter === "mine") listings = listings.filter(item => item.isOwner === true);
  else if (activeShopFilter === "free") listings = listings.filter(item => item.passwordProtected !== true);
  else if (activeShopFilter === "protected") listings = listings.filter(item => item.passwordProtected === true);
  if (query) listings = listings.filter(item => [item.bucketName,item.ownerUsername,item.ownerUit,item.bID].some(value => String(value || "").toLocaleLowerCase().includes(query)));
  shopListings.replaceChildren();
  if (!listings.length) {
    const title = activeShopFilter === "mine" ? "No posts by you" : activeShopFilter === "protected" ? "No password-protected posts" : query ? "No matching buckets" : "Nothing listed yet";
    const description = activeShopFilter === "mine" ? "Your published buckets will appear here." : activeShopFilter === "protected" ? "Password-protected buckets will appear here." : query ? "There are no published buckets matching “" + query + "”." : "Buckets will appear here when they are published to the Shop.";
    shopListings.append(shopEmptyState(title,description)); return;
  }

  const downloadSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 17v3h14v-3"/></svg>';
  const forkSvg = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M6 7v5a4 4 0 0 0 4 4h6"/><path d="M14 13l2 3-2 3"/></svg>';

  for (const listing of listings) {
    const card = document.createElement("article");
    card.className = "shop-bucket-row";
    // De-emphasize the current user's own publications in the public catalog.
    // Other users' listings retain the normal appearance and fork action.
    if (listing.isOwner === true) {
      card.classList.add("is-owner-publication");
      card.style.opacity = "0.45";
    }

    const descriptionText = typeof listing.description === "string" ? listing.description.trim() : "";
    if (descriptionText) {
      const description = document.createElement("div");
      description.className = "shop-listing-description-tooltip";
      description.textContent = descriptionText;
      description.setAttribute("role", "tooltip");
      card.append(description);
      card.setAttribute("aria-label", (listing.bucketName || "Bucket") + ": " + descriptionText);
    }

    const title = document.createElement("h2");
    title.className = "shop-listing-title";
    title.textContent = listing.bucketName || "Untitled bucket";

    const artwork = document.createElement("div");
    artwork.className = "shop-listing-artwork";
    const bucketColor = typeof listing.folderColor === "string" && /^#[0-9a-f]{6}$/i.test(listing.folderColor)
      ? listing.folderColor
      : null;
    if (bucketColor) {
      artwork.style.setProperty("--bucket-color", bucketColor);
      artwork.style.backgroundColor = bucketColor + "18";
    }
    if (listing.accessRequired) {
      const icon = document.createElement("div");
      icon.className = "shop-listing-bucket-icon shop-listing-lock-icon";
      icon.innerHTML = lockSvg;
      if (bucketColor) {
        icon.style.setProperty("color", bucketColor, "important");
        icon.querySelector("svg")?.style.setProperty("stroke", bucketColor, "important");
      }
      artwork.append(icon);
    } else if (listing.thumbnailUrl) {
      const thumb = document.createElement("img");
      thumb.className = "shop-listing-thumbnail";
      thumb.src = listing.thumbnailUrl;
      thumb.alt = "";
      thumb.loading = "lazy";
      artwork.append(thumb);
    } else {
      const icon = document.createElement("div");
      icon.className = "shop-listing-bucket-icon";
      icon.innerHTML = bucketSvg;
      if (bucketColor) {
        icon.style.setProperty("color", bucketColor, "important");
        const svg = icon.querySelector("svg");
        if (svg) {
          svg.style.setProperty("color", bucketColor, "important");
          svg.style.setProperty("stroke", bucketColor, "important");
        }
      }
      artwork.append(icon);
    }

    let unlockedPassword = "";
    const actions = document.createElement("div");
    actions.className = "shop-listing-actions";
    const download = document.createElement("button");
    download.type = "button";
    download.className = "shop-listing-action";
    download.innerHTML = downloadSvg;
    download.setAttribute("aria-label", "Download " + (listing.bucketName || "bucket"));
    download.title = "Download the current bucket";
    const fork = document.createElement("button");
    fork.type = "button";
    fork.className = "shop-listing-action";
    fork.innerHTML = forkSvg;
    fork.setAttribute("aria-label", "Fork " + (listing.bucketName || "bucket"));
    fork.title = "Fork bucket";

    function setShopActionState(button, state, originalSvg, label) {
      if (button._shopActionReset) { clearTimeout(button._shopActionReset); button._shopActionReset = null; }
      button.classList.remove("is-loading", "is-complete");
      button.removeAttribute("aria-busy");
      if (state === "loading") {
        button.disabled = true;
        button.classList.add("is-loading");
        button.setAttribute("aria-busy", "true");
        button.setAttribute("aria-label", label + " in progress");
        button.innerHTML = '<svg class="shop-action-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".22" stroke-width="2.5"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>';
      } else if (state === "complete") {
        button.disabled = true;
        button.classList.add("is-complete");
        button.setAttribute("aria-label", label + " successful");
        button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
        button._shopActionReset = window.setTimeout(() => {
          button.innerHTML = originalSvg;
          button.disabled = false;
          button.setAttribute("aria-label", label);
          button.classList.remove("is-complete");
          button._shopActionReset = null;
        }, 1100);
      } else {
        button.innerHTML = originalSvg;
        button.disabled = false;
        button.setAttribute("aria-label", label);
      }
    }

    download.addEventListener("click", async () => {
      if (listing.accessRequired && !unlockedPassword) return;
      const label = "Download " + (listing.bucketName || "bucket");
      setShopActionState(download, "loading", downloadSvg, label);
      card.classList.add("is-processing");
      download.disabled = true;
      let writable = null;
      const progressPanel = document.createElement("div");
      progressPanel.setAttribute("role","status");
      progressPanel.setAttribute("aria-live","polite");
      progressPanel.style.cssText = "position:fixed;z-index:99999;right:24px;bottom:24px;width:min(360px,calc(100vw - 32px));padding:16px 18px;background:var(--card-bg,#fff);color:var(--text-color,#222);border:1px solid rgba(128,128,128,.3);border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,.18);font:500 13px/1.4 system-ui,sans-serif;";
      const progressTitle = document.createElement("div");
      progressTitle.textContent = "Preparing bucket download…";
      progressTitle.style.cssText = "font-weight:700;margin-bottom:9px;";
      const progressTrack = document.createElement("div");
      progressTrack.style.cssText = "height:7px;border-radius:99px;background:rgba(128,128,128,.2);overflow:hidden;";
      const progressFill = document.createElement("div");
      progressFill.style.cssText = "height:100%;width:0%;background:var(--accent-color,#d7ad18);border-radius:99px;transition:width .12s linear;";
      progressTrack.append(progressFill);
      const progressDetail = document.createElement("div");
      progressDetail.style.cssText = "margin-top:8px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
      progressPanel.append(progressTitle,progressTrack,progressDetail);
      document.body.append(progressPanel);
      const updateProgress = (done,total,current,fraction=0) => {
        const percent = total ? Math.min(99,Math.floor(((done + fraction) / total) * 100)) : 0;
        progressFill.style.width = percent + "%";
        progressTitle.textContent = "Downloading " + percent + "%";
        progressDetail.textContent = total ? (done + " of " + total + " files" + (current ? " · " + current : "")) : "Preparing file list…";
      };
      try {
        updateProgress(0,0,"");
        if (typeof window.showSaveFilePicker !== "function") throw new Error("Large bucket downloads require Microsoft Edge or Chrome with file-saving access.");
        const safeName = String(listing.bucketName || "bucket").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80) || "bucket";
        const fileHandlePromise = window.showSaveFilePicker({suggestedName:safeName+".zip",types:[{description:"ZIP archive",accept:{"application/zip":[".zip"]}}]});
        const {data:{session},error:sessionError} = await supabase.auth.getSession();
        if (sessionError || !session?.access_token) throw new Error("Your session has expired. Sign in again.");
        const manifest = await invokeShopAction({action:"resolve",publicationId:listing.id,accessCode:unlockedPassword || ""});
        if (!Array.isArray(manifest.files) || !manifest.files.length) throw new Error("This bucket contains no downloadable files.");
        const fileHandle = await fileHandlePromise;
        writable = await fileHandle.createWritable();
        const {Zip,ZipPassThrough} = await import("https://esm.sh/fflate@0.8.2");
        let writeChain = Promise.resolve();
        let settled = false;
        let resolveZip, rejectZip;
        const zipFinished = new Promise((resolve,reject) => {resolveZip=resolve;rejectZip=reject;});
        const archive = new Zip((error,chunk,final) => {
          if (error) { if (!settled) {settled=true;rejectZip(error);} return; }
          if (chunk?.byteLength) writeChain = writeChain.then(() => writable.write(chunk));
          if (final && !settled) { settled=true; writeChain.then(() => writable.close()).then(resolveZip,rejectZip); }
        });
        let completedFiles = 0;
        let missingFiles = 0;
        const missingPaths = [];
        let processedFiles = 0;
        const downloadableFiles = manifest.files.filter(file => file?.url && file?.path);
        updateProgress(0,downloadableFiles.length,"");
        for (const file of downloadableFiles) {
          updateProgress(processedFiles,downloadableFiles.length,file.path,0);
          const response = await fetch(file.url);
          if (response.status === 404) {
            missingFiles++;
            missingPaths.push(file.path);
            processedFiles++;
            updateProgress(processedFiles,downloadableFiles.length,"Missing: " + file.path);
            continue;
          }
          if (!response.ok || !response.body) throw new Error("Could not download " + file.path + " (HTTP " + response.status + "). The ZIP was not completed.");
          const expectedBytes = Number(response.headers.get("content-length")) || 0;
          let currentBytes = 0;
          const entry = new ZipPassThrough(file.path);
          archive.add(entry);
          const reader = response.body.getReader();
          try {
            while (true) {
              const {value,done} = await reader.read();
              if (done) break;
              if (value?.byteLength) {
                currentBytes += value.byteLength;
                entry.push(value,false);
                await writeChain;
                updateProgress(processedFiles,downloadableFiles.length,file.path,expectedBytes ? Math.min(0.99,currentBytes/expectedBytes) : 0);
              }
            }
          } finally { reader.releaseLock(); }
          entry.push(new Uint8Array(0),true);
          await writeChain;
          completedFiles++;
          processedFiles++;
          updateProgress(processedFiles,downloadableFiles.length,"");
        }
        if (!completedFiles) throw new Error("No files could be added to the ZIP. All " + missingFiles + " source files returned 404.");
        archive.end();
        await zipFinished;
        progressFill.style.width = "100%";
        progressTitle.textContent = missingFiles ? "Download complete with missing files" : "Download complete";
        progressDetail.textContent = completedFiles.toLocaleString() + " files saved" + (missingFiles ? "; " + missingFiles + " missing from storage." : ".");
        if (missingFiles) showShopPasswordHint("ZIP saved with " + missingFiles + " missing file(s): " + missingPaths.slice(0,3).join(", ") + (missingFiles > 3 ? " and " + (missingFiles-3) + " more." : "."));
      } catch (error) {
        try { if (writable) await writable.abort(error); } catch {}
        if (error?.name !== "AbortError") showShopPasswordHint(error.message || "Could not download bucket.");
      } finally {
        window.setTimeout(() => progressPanel.remove(), 3500);
        setShopActionState(download, "idle", downloadSvg, label);
        download.disabled = false;
        card.classList.remove("is-processing");
      }
    });
  
    fork.addEventListener("click", async () => {
      if (listing.accessRequired && !unlockedPassword) return;
      const label = "Fork " + (listing.bucketName || "bucket");
      setShopActionState(fork, "loading", forkSvg, label);
      card.classList.add("is-processing");
      try {
        await invokeShopAction({action:"fork",publicationId:listing.id});
        await refreshForkedShopBuckets();
        setShopActionState(fork, "complete", forkSvg, label);
      } catch (error) {
        setShopActionState(fork, "idle", forkSvg, label);
        showShopPasswordHint(error.message || "Could not fork bucket.");
      } finally {
        card.classList.remove("is-processing");
      }
    });

    actions.append(download);
    if (listing.type === "live" && listing.isOwner !== true) actions.append(fork);

    if (listing.accessRequired && listing.type === "live") {
      card.classList.add("is-password-locked");
      artwork.classList.add("is-password-locked-artwork");
      const unlockButton = document.createElement("button");
      unlockButton.type = "button";
      unlockButton.className = "shop-listing-unlock-primary";
      unlockButton.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/></svg>';
      unlockButton.setAttribute("aria-label","Unlock password-protected bucket");
      actions.replaceChildren(unlockButton);
      card.append(artwork,title,actions);
      const openPasswordForm = event => {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        if (card.querySelector(".shop-password-unlock")) return;
        const form = document.createElement("form");
        form.className = "shop-password-unlock";
        form.noValidate = true;
        const input = document.createElement("input");
        input.type = "password";
        input.minLength = 4;
        input.maxLength = 128;
        input.autocomplete = "off";
        input.placeholder = "Password";
        input.setAttribute("aria-label","Bucket password");
        const submit = document.createElement("button");
        submit.type = "button";
        submit.className = "shop-listing-unlock-inline";
        submit.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
        submit.setAttribute("aria-label","Submit password");
        form.append(input,submit);
        unlockButton.replaceWith(form);

        let verifying = false;
        const closePasswordForm = () => {
          if (!form.isConnected || verifying) return;
          form.replaceWith(unlockButton);
          document.removeEventListener("pointerdown", onOutsidePointerDown, true);
        };
        const onOutsidePointerDown = e => {
          if (!form.contains(e.target)) closePasswordForm();
        };
        document.addEventListener("pointerdown", onOutsidePointerDown, true);

        const attemptUnlock = async e => {
          e?.preventDefault?.();
          e?.stopPropagation?.();
          if (verifying) return;
          const password = input.value.trim();
          if (password.length < 4) {
            showShopPasswordHint("Password must be at least 4 characters.");
            input.focus();
            return;
          }
          verifying = true;
          submit.disabled = true;
          try {
            const {data:sessionData,error:sessionError} = await supabase.auth.getSession();
            const activeSession = sessionData?.session;
            if (sessionError || !activeSession?.access_token) throw new Error("Your session has expired. Sign in again.");
            const {data:result,error} = await supabase.functions.invoke(shopFunction,{
              body:{action:"verify_access",publicationId:listing.id,password},
              headers:{Authorization:"Bearer " + activeSession.access_token}
            });
            if (error) {
              let detail = "";
              if (error.context && typeof error.context.clone === "function") {
                try { detail = (await error.context.clone().json())?.error || ""; } catch {}
              }
              throw new Error(detail || result?.error || error.message || "Could not verify password.");
            }
            if (result?.success !== true) throw new Error(result?.error || "Password verification failed.");

            // Keep the verified password for the subsequent resolve request.
            // A boolean here caused locked bucket downloads to resolve with an empty access code.
            unlockedPassword = password;
            card.classList.remove("is-password-locked");
            card.classList.add("is-password-unlocked");
            artwork.classList.remove("is-password-locked-artwork");
            artwork.classList.add("is-password-unlocked-artwork");
            const icon = artwork.querySelector(".shop-listing-lock-icon");
            if (icon) {
              icon.classList.add("shop-lock-transforming");
              window.setTimeout(() => {
                icon.innerHTML = bucketSvg;
                icon.classList.remove("shop-listing-lock-icon");
                icon.classList.add("shop-listing-bucket-icon","shop-bucket-revealed");
                if (bucketColor) {
                  icon.style.setProperty("color",bucketColor,"important");
                  icon.querySelector("svg")?.style.setProperty("stroke",bucketColor,"important");
                }
              },180);
            }
            const burst = document.createElement("div");
            burst.className = "shop-unlock-confetti";
            for(let i=0;i<18;i++){
              const bit=document.createElement("i");
              bit.style.setProperty("--confetti-angle",(i*20)+"deg");
              bit.style.setProperty("--confetti-distance",(34+(i%4)*12)+"px");
              burst.append(bit);
            }
            card.append(burst);
            window.setTimeout(()=>burst.remove(),850);
            card.classList.add("shop-unlock-pop");
            window.setTimeout(()=>card.classList.remove("shop-unlock-pop"),520);
            showShopPasswordHint("Bucket unlocked.");
            document.removeEventListener("pointerdown",onOutsidePointerDown,true);
            form.remove();
            actions.replaceChildren(download);
            if (listing.type === "live" && listing.isOwner !== true) actions.append(fork);
            unlockButton.remove();
          } catch(error) {
            card.classList.remove("shop-password-rejected");
            void card.offsetWidth;
            card.classList.add("shop-password-rejected");
            showShopPasswordHint(error?.message || "Could not verify password.");
            input.classList.remove("is-rejected");
            void input.offsetWidth;
            input.classList.add("is-rejected");
            input.value = "";
            input.focus();
            window.setTimeout(()=>{
              card.classList.remove("shop-password-rejected");
              input.classList.remove("is-rejected");
            },1000);
          } finally {
            verifying = false;
            submit.disabled = false;
          }
        };
        submit.addEventListener("click",attemptUnlock);
        input.addEventListener("keydown",e=>{
          if (e.key === "Enter") attemptUnlock(e);
          else e.stopPropagation();
        });
        input.addEventListener("click",e=>e.stopPropagation());
        input.addEventListener("pointerdown",e=>e.stopPropagation());
        form.addEventListener("submit",attemptUnlock);
        input.focus();
      };
      unlockButton.addEventListener("click",openPasswordForm);
      unlockButton.addEventListener("pointerdown",e=>e.stopPropagation());
    } else {
      card.append(artwork,title,actions);
    }

    if (listing.isOwner) {
      const revokeButton = document.createElement("button");
      revokeButton.type = "button";
      revokeButton.className = "shop-listing-revoke";
      revokeButton.setAttribute("aria-label", "Delete your post?");
      revokeButton.title = "Delete your post?";
      revokeButton.textContent = "×";
      revokeButton.addEventListener("click", async () => {
        const confirmed = window.confirm("Are you sure you want to revoke public access?");
        if (!confirmed) return;
        revokeButton.disabled = true;
        try {
          await invokeShopAction({action:"revoke",publicationId:listing.id});
          shopCatalogListings = shopCatalogListings.filter(item => item.id !== listing.id);
          renderShopCatalog();
        } catch (error) {
          alert(error.message || "Could not revoke public access.");
          revokeButton.disabled = false;
        }
      });
      card.append(revokeButton);
    }

    const owner = document.createElement("div");
    owner.className = "shop-listing-publisher";
    const publisherName = String(listing.ownerUsername || "Coolanas user").trim();
    const avatar = document.createElement("img");
    avatar.className = "shop-listing-publisher-avatar";
    avatar.alt = "";
    avatar.loading = "lazy";
    const avatarFallback = document.createElement("span");
    avatarFallback.className = "shop-listing-publisher-fallback";
    avatarFallback.textContent = publisherName.charAt(0).toUpperCase() || "?";
    const avatarUrl = listing.ownerAvatarUrl || "";
    if (avatarUrl) {
      avatar.src = avatarUrl;
      avatar.onerror = () => {
        avatar.remove();
        avatarFallback.hidden = false;
      };
      avatarFallback.hidden = true;
    } else {
      avatar.hidden = true;
    }
    const publisherLabel = document.createElement("span");
    publisherLabel.className = "shop-listing-publisher-name";
    publisherLabel.textContent = publisherName;
    owner.append(avatar, avatarFallback, publisherLabel);
    card.append(owner);
    shopListings.append(card);
  }
}
async function loadListingFiles(listing,container,feedback,accessCode){
  feedback.textContent="Loading bucket contents…";
  const {data,error}=await supabase.functions.invoke(shopFunction,{body:{action:"resolve",publicationId:listing.id,accessCode}});
  if(error||data?.error){feedback.textContent=data?.error||error?.message||"Could not open this bucket.";return;}
  const heading=document.createElement("p");heading.className="shop-listing-detail-feedback";
  heading.textContent="Live directory · latest files from the owner's bucket.";
  const list=document.createElement("ul");list.className="shop-listing-file-list";
  for(const file of (Array.isArray(data.files)?data.files:[])){const li=document.createElement("li");const link=document.createElement("a");link.href=file.url;link.target="_blank";link.rel="noopener";link.download="";link.textContent=file.path;li.append(link);list.append(li);}
  container.replaceChildren(heading);
  if(!list.children.length){const empty=document.createElement("p");empty.textContent="This bucket contains no files.";container.append(empty);}else container.append(list);
}

async function refreshShopCatalog() {
  if (!shopListings) return;
  shopListings.setAttribute("aria-busy", "true");
  shopListings.replaceChildren(shopEmptyState("Loading Mart", "Fetching published bucket listings…"));
  try {
    const {data: sessionData} = await supabase.auth.getSession();
    const catalogHeaders = sessionData?.session?.access_token
      ? {Authorization: "Bearer " + sessionData.session.access_token}
      : {};
    const [{data, error}, {data: directoryData}] = await Promise.all([
      supabase.functions.invoke(shopFunction, {
        body: {action: "catalog"},
        headers: catalogHeaders
      }),
      supabase.functions.invoke(filesFunction, {
        body: {action: "profile_picture_directory"},
        headers: catalogHeaders
      }).catch(() => ({data:null}))
    ]);
    if (error) throw new Error(error.message || "Could not load new Mart listings.");
    if (data?.error) throw new Error(data.error);
    const publisherProfiles = new Map(
      (Array.isArray(directoryData?.users) ? directoryData.users : []).map(profile => [
        String(profile.username || "").toLocaleLowerCase(),
        profile.pictureUrl || profile.googleAvatar || ""
      ])
    );
    const incoming = (Array.isArray(data?.listings) ? data.listings : []).map(listing => ({
      ...listing,
      ownerAvatarUrl: publisherProfiles.get(String(listing.ownerUsername || "").toLocaleLowerCase()) || listing.ownerAvatarUrl || ""
    }));
    // Replace the previous catalogue rather than merging it. Publications
    // deleted or made private since the last visit must disappear immediately.
    const ownedIds = new Set(Array.isArray(data?.ownedPublicationIds) ? data.ownedPublicationIds : []);
    shopCatalogListings = incoming.map(listing => ({
      ...listing,
      // The catalog endpoint resolves ownership against the authenticated
      // viewer and the original bucket owner. Keep that authoritative result;
      // ownedPublicationIds is a compatibility fallback for older records.
      isOwner: listing.isOwner === true || ownedIds.has(listing.id),
      ownerAvatarUrl: publisherProfiles.get(String(listing.ownerUsername || "").trim().toLocaleLowerCase()) || listing.ownerAvatarUrl || ""
    })).sort((a,b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    renderShopCatalog();
  } catch (error) {
    // Never keep potentially stale catalogue entries visible after a failed
    // authoritative refresh.
    shopCatalogListings = [];
    shopListings.replaceChildren(shopEmptyState("Mart couldn't load", error.message || "Try again in a moment."));
  } finally {
    shopListings.setAttribute("aria-busy", "false");
  }
}

shopSearchInput?.addEventListener("input", renderShopCatalog);
document.querySelectorAll("[data-shop-filter]").forEach(button => {
  button.addEventListener("click", () => {
    const next = button.dataset.shopFilter;
    activeShopFilter = activeShopFilter === next ? null : next;
    document.querySelectorAll("[data-shop-filter]").forEach(option => {
      const active = option.dataset.shopFilter === activeShopFilter;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    renderShopCatalog();
  });
});

const publishOverlay = document.getElementById("publish-overlay");
const publishBucketGrid = document.getElementById("publish-bucket-grid");
const publishTitle = document.getElementById("publish-title");
const publishStepsViewport = document.getElementById("publish-steps-viewport");
const publishNext = document.getElementById("publish-next");
const publishBack = document.getElementById("publish-back");
const publishFinish = document.getElementById("publish-finish");
const publishFeedback = document.getElementById("publish-feedback");
let publishStep = 0;
let selectedPublishBucket = null;
const publishStepTitles = ["Select a bucket to publish", "Set up access and discovery", "Customise your bucket"];

function renderPublishBuckets() {
  publishBucketGrid.replaceChildren();
  // Fetch the actual My Stuff records. Do not filter them through the Shop
  // publication registry: a bucket must be selectable before it is published.
  const buckets = [...(Array.isArray(exhibitionRecords) ? exhibitionRecords : [])]
    .filter(item => item && item.id && item.item_type === "folder")
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  if (!buckets.length) {
    const empty = document.createElement("div");
    empty.className = "publish-bucket-empty";
    const heading = document.createElement("strong");
    heading.textContent = "You haven't created a bucket yet";
    const copy = document.createElement("p");
    copy.textContent = "Create a bucket in My Stuff first. It will appear here automatically once it has been saved.";
    const create = document.createElement("button");
    create.type = "button";
    create.className = "publish-empty-create";
    create.textContent = "Create a bucket";
    create.addEventListener("click", () => {
      closePublishWizard();
      const input = document.getElementById("exhibition-name");
      input?.focus();
      input?.scrollIntoView({behavior:"smooth",block:"center"});
    });
    empty.append(heading, copy, create);
    publishBucketGrid.append(empty);
    publishNext.disabled = true;
    return;
  }
  for (const bucket of buckets) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "publish-bucket-tile";
    tile.dataset.bucketId = bucket.id;
    tile.setAttribute("aria-pressed", "false");
    tile.append(document.createRange().createContextualFragment(bucketSvg));
    const rawBucketColor = bucket.folder_color || bucket.folderColor || bucket.color || "";
    const bucketColor = typeof rawBucketColor === "string" && /^#[0-9a-f]{6}$/i.test(rawBucketColor)
      ? rawBucketColor
      : null;
    if (bucketColor) {
      tile.style.setProperty("--bucket-color", bucketColor);
      const bucketIcon = tile.querySelector(".bucket-icon");
      if (bucketIcon) bucketIcon.style.setProperty("color", bucketColor, "important");
    }
    const label = document.createElement("span");
    label.textContent = bucket.name || "Untitled bucket";
    tile.append(label);
    tile.addEventListener("click", () => {
      selectedPublishBucket = bucket.id;
      publishBucketGrid.querySelectorAll(".publish-bucket-tile").forEach(option => {
        const active = option.dataset.bucketId === selectedPublishBucket;
        option.classList.toggle("is-selected", active);
        option.setAttribute("aria-pressed", String(active));
      });
      publishNext.disabled = false;
    });
    publishBucketGrid.append(tile);
  }
  publishNext.disabled = !selectedPublishBucket;
}

function renderPublishWizard() {
  publishStepsViewport.querySelectorAll("[data-publish-step]").forEach(section => {
    const active = Number(section.dataset.publishStep) === publishStep;
    section.hidden = !active;
    section.classList.toggle("is-active", active);
  });
  publishTitle.textContent = publishStepTitles[publishStep];
  publishBack.hidden = publishStep === 0;
  publishNext.hidden = publishStep === 2;
  publishFinish.hidden = publishStep !== 2;
  publishNext.disabled = publishStep === 0 && !selectedPublishBucket;
}

let publishCloseTimer = null;

function openPublishWizard() {
  if (publishCloseTimer) {
    window.clearTimeout(publishCloseTimer);
    publishCloseTimer = null;
  }
  publishOverlay.hidden = false;
  publishOverlay.classList.remove("is-open");
  publishFeedback.textContent = "";
  publishFinish.disabled = false;
  publishFinish.textContent = "Publish";
  publishStep = 0;
  selectedPublishBucket = null;
  document.querySelector('input[name="publish-visibility"][value="public"]').checked = true;
  document.getElementById("publish-private-options").hidden = true;
  document.getElementById("publish-access-password").value = "";
  document.getElementById("publish-description").value = "";

  renderPublishBuckets();
  renderPublishWizard();
  publishOverlay.hidden = false;
  document.body.classList.add("publish-modal-open");
  requestAnimationFrame(() => publishOverlay.classList.add("is-open"));
  document.getElementById("publish-close").focus();

  // Load My Stuff directly. The selector must not wait for Shop registry data.
  (async () => {
    try {
      await refreshExhibitions({force:true, silent:true});
      if (!publishOverlay.hidden && publishStep === 0 && !selectedPublishBucket) {
        renderPublishBuckets();
        renderPublishWizard();
      }
    } catch (error) {
      publishFeedback.textContent = error.message || "Could not load your buckets.";
    }
  })();
}

function closePublishWizard() {
  publishOverlay.classList.remove("is-open");
  document.body.classList.remove("publish-modal-open");
  if (publishCloseTimer) window.clearTimeout(publishCloseTimer);
  publishCloseTimer = window.setTimeout(() => {
    publishOverlay.hidden = true;
    publishCloseTimer = null;
  }, 180);
}

document.getElementById("shop-publish-button")?.addEventListener("click", () => {
  try {
    openPublishWizard();
  } catch (error) {
    publishFeedback.textContent = error?.message || "Could not open the publishing wizard.";
  }
});
document.getElementById("publish-close")?.addEventListener("click", closePublishWizard);
publishOverlay?.addEventListener("click", event => { if (event.target === publishOverlay) closePublishWizard(); });
publishBack?.addEventListener("click", () => { if (publishStep > 0) { publishStep--; renderPublishWizard(); } });
publishNext?.addEventListener("click", () => {
  if (publishStep === 0 && !selectedPublishBucket) return;
  if (publishStep < 2) { publishStep++; renderPublishWizard(); }
});

publishFinish?.addEventListener("click", async () => {
  const sourceBucket = (Array.isArray(exhibitionRecords) ? exhibitionRecords : [])
    .find(item => item.id === selectedPublishBucket);
  if (!sourceBucket) {
    publishFeedback.textContent = "That bucket is no longer in My Stuff. Reopen Publish and select it again.";
    return;
  }
  const visibility = document.querySelector('input[name="publish-visibility"]:checked')?.value || "public";
  const password = document.getElementById("publish-access-password")?.value || "";
  if (visibility === "private" && password.trim().length < 4) {
    publishFeedback.textContent = "Password must be at least 4 characters.";
    publishFeedback.hidden = false;
    document.getElementById("publish-access-password")?.focus();
    return;
  }
  publishFinish.disabled = true;
  publishFinish.textContent = "Publishing…";
  publishFeedback.textContent = "";
  publishFeedback.hidden = true;
  try {
    const {data: {session: activeSession}, error: sessionError} = await supabase.auth.getSession();
    if (sessionError || !activeSession?.access_token) throw new Error("Your session has expired. Sign in again.");
    const {data:identity, error:identityError} = await supabase.functions.invoke(shopFunction, {
      body: {action:"ensure_bucket_identity", bucketId:sourceBucket.id},
      headers: {Authorization: "Bearer " + activeSession.access_token}
    });
    if (identityError || identity?.error || !identity?.bID) throw new Error(identity?.error || identityError?.message || "Could not prepare this bucket for publishing.");
    const {data, error} = await supabase.functions.invoke(shopFunction, {
      body: {action: "publish", bID: identity.bID, visibility, password, description: document.getElementById("publish-description")?.value.trim() || ""},
      headers: {Authorization: "Bearer " + activeSession.access_token}
    });
    if (error) {
      let message = error.message || "Publishing failed.";
      try {
        const response = error.context;
        if (response && typeof response.clone === "function") {
          const detail = await response.clone().json();
          message = [detail.error, detail.details].filter(Boolean).join(" — ") || message;
        }
      } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    publishFeedback.textContent = visibility === "private"
      ? "Password-protected live listing published."
      : "Public live listing published. It resolves the latest source bucket contents whenever opened.";
    closePublishWizard();
    // Keep the current Mart snapshot stable until the user reloads the page.
  } catch (error) {
    publishFeedback.textContent = "Publishing failed: " + (error.message || "Unknown error. Please try again.");
    publishFeedback.hidden = false;
    publishFinish.disabled = false;
    publishFinish.textContent = "Retry";
  }
});

function syncPublishChoiceCards() {
  document.querySelectorAll('.publish-step[data-publish-step="1"] .publish-choice').forEach(card => {
    const input = card.querySelector('input[type="radio"]');
    card.classList.toggle("is-selected", Boolean(input?.checked));
    card.setAttribute("aria-checked", String(Boolean(input?.checked)));
  });
  const visibility = document.querySelector('input[name="publish-visibility"]:checked')?.value || "public";
  document.getElementById("publish-private-options").hidden = visibility !== "private";
}
document.querySelectorAll('.publish-step[data-publish-step="1"] input[type="radio"]').forEach(input => {
  input.addEventListener("change", syncPublishChoiceCards);
});
document.getElementById("publish-access-password")?.addEventListener("input", () => {
  const input = document.getElementById("publish-access-password");
  input.setCustomValidity(input.value.trim().length >= 4 ? "" : "Use at least 4 characters.");
});
document.querySelectorAll('.publish-step[data-publish-step="1"] .publish-choice').forEach(card => {
  card.addEventListener("click", event => {
    const input = card.querySelector('input[type="radio"]');
    if (!input || event.target === input) return;
    input.checked = true;
    input.dispatchEvent(new Event("change", {bubbles:true}));
  });
});
syncPublishChoiceCards();
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && publishOverlay && !publishOverlay.hidden) closePublishWizard();
});
renderShopCatalog();
void refreshShopCatalog(); // The only automatic Mart fetch: page initialization.



const DOUBLE_TAP_WINDOW = 450;
const DOUBLE_TAP_DISTANCE = 36;
const GESTURE_MOVE_THRESHOLD = 7;
let previousPointerTap = null;
let pointerTapCandidate = null;
let activePointerMarquee = null;
let previousTouchTap = null;
let touchTapCandidate = null;
let activeTouchMarqueeId = null;
let marqueeStart = null;
// The previous uploader depended on background service-worker support and IndexedDB File cloning.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    for (const registration of registrations) {
      const workers = [registration.active,registration.waiting,registration.installing].filter(Boolean);
      if (workers.some(worker => {
        try { return new URL(worker.scriptURL).pathname === "/upload-sw.js"; }
        catch { return false; }
      })) {
        registration.unregister().catch(error =>
          console.warn("Could not retire the old upload worker:",error.message));
      }
    }
  }).catch(error => console.warn("Could not inspect upload workers:",error.message));
}
// Authenticated requests to the Coolanas backend.
async function filesAction(action, payload = {}) {
  const retryableStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      let {data:{session:activeSession},error:sessionError} = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!activeSession?.access_token) {
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.error) throw refreshed.error;
        activeSession = refreshed.data.session;
      }
      if (!activeSession?.access_token) throw new Error("Your session has expired. Sign in again.");
      const {data, error} =
          await supabase.functions.invoke(filesFunction, {
            body: {action, ...payload},
            headers: {Authorization: "Bearer " + activeSession.access_token}
          });
      if (error) {
        let detail = "";
        let status = Number(error.context?.status) || 0;
        try {
          if (error.context && typeof error.context.clone === "function") {
            const response = await error.context.clone();
            status = status || response.status;
            const body = await response.json();
            detail = body.error || body.message || "";
          }
        } catch {
        }
        const message = detail || error.message || "Files request failed.";
        if (attempt < maxAttempts &&
            (retryableStatuses.has(status) ||
             (!status && /network|fetch failed|temporar|unavailable/i.test(message)))) {
          await new Promise(
              resolve => setTimeout(resolve, Math.min(900 * 2 ** (attempt - 1), 12000)));
          continue;
        }
        throw new Error(message);
      }
      if (data?.error) throw new Error(data.error);
      return data;
    } catch (error) {
      if (attempt < maxAttempts && error instanceof TypeError) {
        await new Promise(
            resolve => setTimeout(resolve, Math.min(900 * 2 ** (attempt - 1), 12000)));
        continue;
      }
      throw error;
    }
  }
  throw new Error("Files service is temporarily unavailable. Please retry.");
}
// Mail notifications and bucket invitations.
const mailButton = document.getElementById("mail-button"),
      mailPopover = document.getElementById("mail-popover"),
      mailNotifications = document.getElementById("mail-notifications");

const mailClearButton = document.getElementById("mail-clear-button");
const mailUnreadIndicator = document.getElementById("mail-unread-indicator");
function setMailUnreadIndicator(hasUnread) {
  mailUnreadIndicator.classList.toggle("visible", hasUnread);
  mailButton.setAttribute(
      "aria-label", hasUnread ? "Open mail (unread notifications)" : "Open mail");
}
async function refreshMail(markVisibleAsRead = false) {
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
            if (typeof refreshSharedBuckets === "function") await refreshSharedBuckets();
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
      if (markVisibleAsRead && !notification.read_at) {
        markReadRequests.push(supabase.functions.invoke(
            "coolanas-files-b2",
            {body: {action: "mail_mark_read", notificationId: notification.id}}));
      }
      mailNotifications.append(card);
    }
    if (markReadRequests.length) {
      await Promise.allSettled(markReadRequests);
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
mailClearButton.addEventListener("click", async () => {
  if (!window.confirm("Clear all mail notifications? This cannot be undone.")) return;
  mailClearButton.disabled = true;
  try {
    await filesAction("mail_clear");
    await refreshMail(false);
  } catch (error) {
    const feedback = document.createElement("p");
    feedback.className = "mail-empty";
    feedback.textContent = error.message || "Could not clear mail.";
    mailNotifications.prepend(feedback);
  } finally {
    mailClearButton.disabled = false;
  }
});
mailButton.addEventListener("click", () => {
  const opening = mailPopover.hidden;
  mailPopover.hidden = !opening;
  mailButton.setAttribute("aria-expanded", String(opening));
  if (opening) refreshMail(true);
});
refreshMail();
window.setInterval(() => refreshMail(false), 30000);
document.addEventListener("click", event => {
  if (!mailPopover.hidden && !mailPopover.contains(event.target) &&
      !mailButton.contains(event.target)) {
    mailPopover.hidden = true;
    mailButton.setAttribute("aria-expanded", "false");
  }
});
// Account menu, profile picture, and theme.
const profileButton = document.getElementById("profile-button"),
      profileDrawer = document.getElementById("profile-drawer"),
      profileBackdrop = document.getElementById("profile-backdrop");

const profileAvatar = document.getElementById("profile-avatar"),
      drawerAvatar = document.getElementById("drawer-avatar"),
      avatarFallback = document.getElementById("profile-avatar-fallback"),
      drawerAvatarFallback = document.getElementById("drawer-avatar-fallback");

const removePfpButton = document.getElementById("remove-pfp"),
      profilePictureInput = document.getElementById("profile-picture-input");

const displayName =
    user.user_metadata?.username || user.user_metadata?.full_name || user.user_metadata?.name || user.email || "Account";
document.getElementById("profile-name").textContent = displayName;
document.getElementById("profile-email").textContent = user.email?.endsWith("@auth.coolanas.com") ? "Coolanas account" : (user.email || "");
let googleAvatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.picture || "",
    customProfilePicture = false;
function applyTheme(mode) {
  window.CoolanasTheme?.set(mode);
  document.documentElement.classList.toggle("dark-mode", mode === "dark");
  document.documentElement.dataset.theme = mode;
}
applyTheme(window.CoolanasTheme?.get() || "light");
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
        } else
          img.hidden = true;
      };
    } else {
      img.removeAttribute("src");
      img.hidden = true;
    }
  }
  avatarFallback.hidden = Boolean(url);
  drawerAvatarFallback.hidden = Boolean(url);
  avatarFallback.textContent = displayName.trim().charAt(0).toUpperCase() || "?";
  drawerAvatarFallback.textContent = avatarFallback.textContent;
  removePfpButton.hidden = !customProfilePicture;
}
async function profileAction(action, payload = {}) {
  const {data, error} =
      await supabase.functions.invoke(filesFunction, {body: {action, ...payload}});
  if (error) throw new Error(error.message || "Profile picture request failed.");
  if (data?.error) throw new Error(data.error);
  return data;
}
async function refreshProfilePicture() {
  const result = await profileAction("profile_picture_get");
  customProfilePicture = Boolean(result.exists && result.url);
  setAvatar(customProfilePicture ? result.url : googleAvatarUrl);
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
profilePictureInput.addEventListener("change", async () => {
  const file = profilePictureInput.files?.[0];
  profilePictureInput.value = "";
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
    const isGif = file.type === "image/gif" || /\.gif$/i.test(file.name),
          contentType = isGif ? "image/gif" : "image/png";
    let uploadBody = file;
    if (!isGif && file.type !== "image/png") {
      const bitmap = await createImageBitmap(file, {imageOrientation: "from-image"});
      try {
        const side = Math.min(bitmap.width, bitmap.height),
              canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(
            bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 512,
            512);
        uploadBody = await new Promise(
            (resolve, reject) => canvas.toBlob(
                blob => blob ? resolve(blob) : reject(new Error("Could not convert image.")),
                "image/png"));

      } finally {
        bitmap.close?.();
      }
    }
    const signed = await profileAction("profile_picture_upload", {contentType});
    const response = await fetch(
        signed.uploadUrl,
        {method: "PUT", headers: {"Content-Type": contentType}, body: uploadBody});
    if (!response.ok) throw new Error("Image upload failed.");
    await refreshProfilePicture();
    closeProfileDrawer();
  } catch (error) {
    alert(error.message || "Could not update profile picture.");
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
async function leaveAccount() {
  const {error} = await supabase.auth.signOut({scope: "local"});
  if (error) throw error;
  location.replace("/");
}
document.getElementById("profile-settings")
    .addEventListener("click", () => location.assign("/settings/"));
document.getElementById("profile-signout")
    .addEventListener("click", () => leaveAccount().catch(error => alert(error.message)));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeProfileDrawer();
});
setAvatar(googleAvatarUrl);
refreshProfilePicture().catch(
    error => console.warn("Could not load profile picture:", error.message));
// Offline queue for file and folder changes.
const pendingMutationDb = new Promise((resolve, reject) => {
  const request = indexedDB.open("coolanas-files-sync", 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains("mutations"))
      db.createObjectStore("mutations", {keyPath: "id"});
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () =>
      reject(request.error || new Error("Could not open the pending sync queue."));
});
async function pendingMutationTransaction(mode, work) {
  const db = await pendingMutationDb;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("mutations", mode);
    const store = transaction.objectStore("mutations");
    let result;
    try {
      result = work(store);
    } catch (error) {
      reject(error);
      return;
    }
    transaction.oncomplete = () => resolve(result?.result);
    transaction.onerror = () =>
        reject(transaction.error || new Error("Pending sync storage failed."));
    transaction.onabort = () =>
        reject(transaction.error || new Error("Pending sync transaction was aborted."));
  });
}
async function savePendingMutation(mutation) {
  const db = await pendingMutationDb;
  await new Promise((resolve, reject) => {
    const transaction = db.transaction("mutations", "readwrite");
    const store = transaction.objectStore("mutations");
    const request = store.getAll();
    request.onsuccess = () => {
      const existing =
          (request.result || [])
              .filter(
                  entry => entry.userId === mutation.userId && entry.itemId === mutation.itemId);
      if (mutation.type === "move") {
        const deletedIds = new Set(
            (request.result || [])
                .filter(entry => entry.userId === mutation.userId && entry.type === "delete")
                .map(entry => entry.itemId));
        mutation.changes.ids = (mutation.changes.ids || []).filter(id => !deletedIds.has(id));
        if (mutation.changes.ids.length) store.put(mutation);
        return;
      }
      if (mutation.type === "delete") {
        for (const entry of request.result || []) {
          if (entry.userId !== mutation.userId || entry.type !== "move" ||
              !entry.changes?.ids?.includes(mutation.itemId))
            continue;
          entry.changes.ids = entry.changes.ids.filter(id => id !== mutation.itemId);
          if (entry.changes.ids.length)
            store.put(entry);
          else
            store.delete(entry.id);
        }
        existing.forEach(entry => store.delete(entry.id));
        store.put(mutation);
        return;
      }
      if (existing.some(entry => entry.type === "delete")) return;
      const metadata = existing.filter(entry => entry.type === "metadata");
      if (metadata.length) {
        const base = metadata[0];
        const merged = {...base, changes: {...(base.changes || {}), ...(mutation.changes || {})}};
        metadata.slice(1).forEach(entry => store.delete(entry.id));
        store.put(merged);
      } else
        store.put(mutation);
    };
    request.onerror = () =>
        reject(request.error || new Error("Could not read queued file changes."));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
        reject(transaction.error || new Error("Could not save pending file changes."));
    transaction.onabort = () =>
        reject(transaction.error || new Error("Pending file change was not saved."));
  });
}
async function readPendingMutations() {
  const db = await pendingMutationDb;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("mutations", "readonly");
    const request = transaction.objectStore("mutations").getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Could not read pending changes."));
  });
}
async function removePendingMutations(ids) {
  await pendingMutationTransaction("readwrite", store => ids.forEach(id => store.delete(id)));
}
let pendingFlushPromise = null;
let batchSyncSupported = true;
async function applyPendingToCache() {
  let pending = [];
  try {
    pending = (await readPendingMutations())
                  .filter(entry => entry.userId === user.id)
                  .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    console.warn("Could not restore pending file changes:", error.message);
    return;
  }
  for (const entry of pending) {
    if (entry.type === "delete")
      removeCachedItems([entry.itemId]);
    else if (entry.type === "metadata") {
      const item = items.find(value => value.id === entry.itemId);
      if (item) Object.assign(item, entry.changes);
    } else if (entry.type === "move") {
      for (const id of entry.changes?.ids || []) {
        const item = items.find(value => value.id === id);
        if (item) {
          item.parent_id = entry.changes.targetParentId ?? null;
          item.sort_order = Number(entry.changes.sortOrders?.[id]) || item.sort_order || 0;
        }
      }
    }
  }
}
async function queueFileMutation(type, itemId, changes) {
  const mutation = {
    id: crypto.randomUUID(),
    userId: user.id,
    type,
    itemId,
    changes: changes || {},
    createdAt: Date.now()
  };
  try {
    await savePendingMutation(mutation);
  } catch (error) {
    if (type === "delete") {
      await filesAction("delete", {id: itemId});
      removeCachedItems([itemId]);
    } else {
      const result = await filesAction("update_metadata", {id: itemId, ...(changes || {})});
      upsertItem(result.item);
    }
    renderItems();
    return;
  }
  if (type === "delete")
    removeCachedItems([itemId]);
  else {
    const item = items.find(value => value.id === itemId);
    if (item) Object.assign(item, changes || {});
  }
  renderItems();
}
async function flushPendingMutations({force = false} = {}) {
  // Mart is deliberately isolated from every workspace mutation flush path,
  // including startup reconciliation and lifecycle callbacks. Only an
  // explicit transition out of Mart may force a flush.
  if (!force && (activeBucketView === "shop" || document.body.dataset.bucketView === "shop")) return;
  if (pendingFlushPromise) return pendingFlushPromise;
  pendingFlushPromise =
      (async () => {
        const pending = (await readPendingMutations())
                            .filter(entry => entry.userId === user.id)
                            .sort((a, b) => a.createdAt - b.createdAt)
                            .slice(0, 100);

        if (!pending.length) return;
        const queuedMoves = pending.filter(entry => entry.type === "move");
        const queuedMetadataAndDeletes = pending.filter(entry => entry.type !== "move");
        let updatedItems = [];
        if (queuedMetadataAndDeletes.length && batchSyncSupported) {
          try {
            const response = await filesAction("batch", {
              operations: queuedMetadataAndDeletes.map(
                  entry => ({type: entry.type, id: entry.itemId, changes: entry.changes}))
            });

            updatedItems = response.updatedItems || [];
            await removePendingMutations(queuedMetadataAndDeletes.map(entry => entry.id));
          } catch (batchError) {
            if (batchError.message !== "Unknown action.") throw batchError;
            batchSyncSupported = false;
          }
        }
        if (queuedMetadataAndDeletes.length && !batchSyncSupported) {
          for (const entry of queuedMetadataAndDeletes) {
            try {
              if (entry.type === "delete")
                await filesAction("delete", {id: entry.itemId});
              else {
                const response = await filesAction(
                    "update_metadata", {id: entry.itemId, ...(entry.changes || {})});
                if (response.item) updatedItems.push(response.item);
              }
            } catch (legacyError) {
              if (!/Item not found|File not found/i.test(legacyError.message)) throw legacyError;
            }
            await removePendingMutations([entry.id]);
          }
        }
        // Moves use the same five-second/exit queue, but need the storage-copy API
        // rather than the metadata-only batch endpoint.
        for (const entry of queuedMoves) {
          const ids = Array.isArray(entry.changes?.ids) ? entry.changes.ids : [];
          if (ids.length)
            await filesAction("move", {ids, targetParentId: entry.changes.targetParentId ?? null});
          await removePendingMutations([entry.id]);
        }
        for (const item of updatedItems) upsertItem(item);
        for (const entry of queuedMetadataAndDeletes)
          if (entry.type === "delete") removeCachedItems([entry.itemId]);
        // Keep the five-second background sync away from Mart and other
        // non-workspace views. Updating the in-memory cache is safe; rebuilding
        // My Stuff's DOM while another view is active is not.
        if (activeBucketView === "my-stuff" && !activeSharedBucket) renderItems();
        if (activeBucketView === "my-stuff" && exhibitionRootId)
          refreshExhibitions().catch(
              error => console.warn("Storage usage refresh failed:", error.message));
      })()
          .catch(error => {
            console.warn("File changes remain queued until the next sync:", error.message);
          })
          .finally(() => {
            pendingFlushPromise = null;
          });
  return pendingFlushPromise;
}
setInterval(() => {
  if (activeBucketView === "shop" || document.body.dataset.bucketView === "shop") return;
  void flushPendingMutations();
}, 5000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && activeBucketView !== "shop") flushPendingMutations();
});
window.addEventListener("pagehide", () => {
  if (activeBucketView !== "shop") flushPendingMutations();
});
// Workspace navigation and file-card settings.
const searchPanel = document.getElementById("search-panel");
const menuPanel = document.getElementById("menu-panel");
const searchToggle = document.getElementById("search-toggle");
const menuToggle = document.getElementById("menu-toggle");
const settingsOverlay = document.getElementById("card-settings-overlay");
let settingsCloseTimer = null;
let settingsReturnFocus = null;
const tagInput = document.getElementById("card-tag-input");
const colorSection = document.getElementById("folder-color-section");
const tagSection = document.getElementById("tag-section");
function closeNavPanels() {
  if (searchPanel) searchPanel.hidden = true;
  if (menuPanel) menuPanel.hidden = true;
  searchToggle?.setAttribute("aria-expanded", "false");
  menuToggle?.setAttribute("aria-expanded", "false");
}
function toggleNavPanel(panel, toggle) {
  const shouldOpen = panel.hidden;
  closeNavPanels();
  if (shouldOpen) {
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  }
}
if (searchToggle?.tagName === "BUTTON")
  searchToggle.addEventListener("click", () => toggleNavPanel(searchPanel, searchToggle));
if (menuToggle) menuToggle.addEventListener("click", () => toggleNavPanel(menuPanel, menuToggle));
document.querySelectorAll(".panel [data-close]")
    .forEach(button => button.addEventListener("click", closeNavPanels));
document.getElementById("menu-home")
    .addEventListener("click", () => location.assign("/dashboard/"));
document.getElementById("signout").addEventListener("click", async () => {
  const button = document.getElementById("signout");
  button.disabled = true;
  button.textContent = "Signing out…";
  try {
    for (let attempt = 0; attempt < 10; attempt++) {
      await flushPendingMutations();
      const remaining = (await readPendingMutations()).filter(entry => entry.userId === user.id);
      if (!remaining.length) break;
      if (attempt === 9)
        throw new Error(
            "Some changes have not been saved yet. Stay signed in and retry before signing out.");
    }
    const remaining = (await readPendingMutations()).some(entry => entry.userId === user.id);
    if (remaining)
      throw new Error(
          "Some changes have not been saved yet. Stay signed in and retry before signing out.");
    const {error} = await supabase.auth.signOut({scope: "local"});
    if (error) throw error;
    location.replace("/");
  } catch (error) {
    button.disabled = false;
    button.textContent = "Sign out";
    alert("Could not sign out: " + (error.message || "Unknown error"));
  }
});
function closeCardSettings() {
  if (settingsOverlay.hidden || settingsOverlay.classList.contains("is-closing")) return;
  settingsOverlay.classList.remove("is-opening");
  settingsOverlay.classList.add("is-closing");
  window.clearTimeout(settingsCloseTimer);
  settingsCloseTimer = window.setTimeout(() => {
    settingsOverlay.hidden = true;
    settingsOverlay.classList.remove("is-closing", "is-opening");
    activeSettingsItem = null;
    settingsReturnFocus?.focus?.();
    settingsReturnFocus = null;
  }, 190);
}
function openCardSettings(item) {
  window.clearTimeout(settingsCloseTimer);
  settingsReturnFocus = document.activeElement;
  activeSettingsItem = item;
  tagInput.value = item.tag || "";
  colorSection.hidden = false;
  const colorHeading = colorSection.querySelector(".settings-section-title");
  if (colorHeading) colorHeading.textContent = item.item_type === "folder" ? "Folder colour" : "File colour";
  const settingsFooter = settingsOverlay.querySelector(".settings-footer");
  let deleteBucketButton = settingsOverlay.querySelector("#card-settings-delete-bucket");
  const isOwnedBucket = exhibitionRecords.some(entry => entry.id === item.id);
  if (settingsFooter && isOwnedBucket) {
    if (!deleteBucketButton) {
      deleteBucketButton = document.createElement("button");
      deleteBucketButton.type = "button";
      deleteBucketButton.id = "card-settings-delete-bucket";
      deleteBucketButton.className = "confirm-button danger";
      deleteBucketButton.style.setProperty("background", "#dc2626", "important");
      deleteBucketButton.style.setProperty("border-color", "#dc2626", "important");
      deleteBucketButton.style.setProperty("color", "#ffffff", "important");
      deleteBucketButton.textContent = "Delete bucket";
      deleteBucketButton.addEventListener("click", () => {
        if (!activeSettingsItem) return;
        const target = activeSettingsItem;
        closeCardSettings();
        void deleteContextItem(target);
      });
      settingsFooter.insertBefore(deleteBucketButton, settingsFooter.firstChild);
    }
    deleteBucketButton.hidden = false;
  } else if (deleteBucketButton) {
    deleteBucketButton.hidden = true;
  }
  settingsOverlay.hidden = false;
  settingsOverlay.classList.remove("is-closing");
  settingsOverlay.classList.add("is-opening");
  closeNavPanels();
  requestAnimationFrame(() => document.getElementById("card-settings-close")?.focus());
}
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !settingsOverlay.hidden) closeCardSettings();
});
document.querySelectorAll("#card-settings-accordion [data-settings-toggle]")
    .forEach(toggle => {
      toggle.addEventListener("click", () => {
        const content = document.getElementById(toggle.dataset.settingsToggle);
        if (!content) return;
        const opening = content.hidden;
        // Keep the panel compact: only one section is expanded at a time.
        document.querySelectorAll("#card-settings-accordion .settings-section-content")
            .forEach(section => { section.hidden = true; });
        document.querySelectorAll("#card-settings-accordion [data-settings-toggle]")
            .forEach(button => button.setAttribute("aria-expanded", "false"));
        content.hidden = !opening;
        content.style.setProperty("display", opening ? "block" : "none", "important");
        toggle.setAttribute("aria-expanded", String(opening));
      });
    });

main.addEventListener("click", event => {
  const settingsButton = event.target.closest?.(".settings-dot");
  if (!settingsButton || !main.contains(settingsButton)) return;
  const card = settingsButton.closest(".file-card");
  const item = items.find(value => value.id === card?.dataset.id);
  if (!item || activeSharedBucket) return;
  event.preventDefault();
  event.stopPropagation();
  openCardSettings(item);
}, true);
document.getElementById("card-settings-close").addEventListener("click", closeCardSettings);
document.getElementById("card-settings-cancel").addEventListener("click", closeCardSettings);
settingsOverlay.addEventListener("click", event => {
  if (event.target === settingsOverlay) closeCardSettings();
});
document.getElementById("folder-color-options").addEventListener("click", async (event) => {
  const choice = event.target.closest("[data-color]");
  if (!choice || !activeSettingsItem || !["folder","file"].includes(activeSettingsItem.item_type)) return;
  try {
    await queueFileMutation(
        "metadata", activeSettingsItem.id, {folder_color: choice.dataset.color});
    closeCardSettings();
  } catch (error) {
    alert("Could not update item colour: " + error.message);
  }
});
tagInput.addEventListener("change", async () => {
  if (!activeSettingsItem) return;
  try {
    await queueFileMutation(
        "metadata", activeSettingsItem.id, {tag: tagInput.value.trim() || null});
  } catch (error) {
    alert("Could not save tag: " + error.message);
  }
});

document.getElementById("files-search-input").addEventListener("input", event => {
  searchQuery = event.target.value.trim().toLocaleLowerCase();
  renderItems();
});
document.getElementById("files-toggle")?.addEventListener("click", () => {
  closeNavPanels();
  if (activeSharedBucket) {
    activeSharedBucket = null;
    items = ownedItems;
    currentFolderId = exhibitionRootId;
    clearSelection();
    renderItems();
  } else if (currentFolderId)
    openFolder(null);
});
// Load, cache, and display workspace items.
function setUploadProgress(done, total, detail) {
  const percent = total ? Math.round(done / total * 100) : 0;
  if (!uploadMinimised) uploadOverlay.hidden = false;
  uploadDetail.textContent = detail || ("Uploading " + done + " of " + total);
  uploadProgress.style.width = percent + "%";
  uploadMiniBar.style.width = percent + "%";
  uploadMiniPercent.textContent = percent + "%";
}
function hideUploadProgress() {
  uploadOverlay.hidden = true;
  uploadMini.hidden = true;
  uploadProgress.style.width = "0%";
  uploadMiniBar.style.width = "0%";
  uploadMinimised = false;
  activeUploadController = null;
  uploadCancelled = false;
}
async function loadItems({force = false} = {}) {
  // A live fork is rendered from its signed, read-only virtual tree. Do not
  // replace it with the owner's workspace cache during background refreshes.
  if (activeSharedBucket?.isFork) return;
  const cached = !force ? readWorkspaceCache() : null;
  const cacheIsFresh = cached && cached.rootId === exhibitionRootId;
  if (cacheIsFresh) {
    items = cached.items;
    ownedItems = items;
    exhibitionRecords = Array.isArray(cached.exhibitions) ? cached.exhibitions : [];
    exhibitionTotalBytes = Number(cached.totalBytes) || 0;
    sharedBucketRecords = Array.isArray(cached.sharedBuckets) ? cached.sharedBuckets : [];
    workspaceCacheTimestamp = Number(cached.savedAt) || Date.now();
    lastItemsLoad = workspaceCacheTimestamp;
  } else {
    const data = await filesAction("list");
    const snapshot = Array.isArray(data?.items) ? data.items : null;
    // The exhibitions root is created by ensure_structure and must be present
    // in every complete owned-workspace snapshot. Never replace a populated
    // workspace with an empty/partial response from a transient backend read.
    if (!snapshot) {
      throw new Error("The files service returned an invalid bucket list. Your current workspace was kept; retry the refresh.");
    }
    // Reconcile the root from the same authoritative snapshot as its children.
    // This repairs a stale/mismatched root ID instead of rejecting every bucket.
    const listedRoot = snapshot.find(item =>
      item.item_type === "folder" && item.parent_id == null && item.name === "exhibitions");
    if (listedRoot && listedRoot.id !== exhibitionRootId) {
      exhibitionRootId = listedRoot.id;
      currentFolderId = listedRoot.id;
    }
    if (!listedRoot && !snapshot.some(item => item.id === exhibitionRootId)) {
      throw new Error("The files service did not return the exhibitions root. Your current workspace was kept; retry the refresh.");
    }
    items = snapshot;
    ownedItems = items;
    workspaceCacheTimestamp = Date.now();
    lastItemsLoad = workspaceCacheTimestamp;
  }
  await applyPendingToCache();
  ownedItems = items;
  if (activeSharedBucket) {
    try {
      const shared = await filesAction("shared_bucket_open", {bucketId: activeSharedBucket.id});
      items = shared.items || [];
    } catch (error) {
      activeSharedBucket = null;
      items = ownedItems;
      currentFolderId = exhibitionRootId;
    }
  } else
    items = ownedItems;
  lastItemsLoad = workspaceCacheTimestamp || Date.now();
  writeWorkspaceCache();
  const valid = new Set(items.map(item => item.id));
  for (const id of [...selectedIds])
    if (!valid.has(id)) selectedIds.delete(id);
  renderItems();
  // Warm every owned PDF preview in the background, without waiting for its
  // folder to be opened. Existing IndexedDB previews are instant cache hits.
  scheduleBackgroundPdfPreviews(ownedItems);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || Date.now() - lastItemsLoad < 5 * 60 * 1000) return;
  checkForWorkspaceChanges().catch(
      error => console.warn("Could not check for bucket changes after returning to this tab:", error.message));
});
function upsertItem(item) {
  if (!item || typeof item.id !== "string") return null;
  const existing = items.find(entry => entry.id === item.id);
  if (existing) {
    Object.assign(existing, item);
    return existing;
  }
  items.push(item);
  return item;
}
function removeCachedItems(ids) {
  const removed = new Set(ids.filter(id => typeof id === "string" && id));
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      if (item.parent_id && removed.has(item.parent_id) && !removed.has(item.id)) {
        removed.add(item.id);
        changed = true;
      }
    }
  }
  items = items.filter(item => !removed.has(item.id));
  for (const id of removed) selectedIds.delete(id);
  if (currentFolderId && removed.has(currentFolderId)) currentFolderId = null;
}
function visibleItems() {
  return items.filter(
      item => item.parent_id === currentFolderId &&
          item.name.toLocaleLowerCase().includes(searchQuery));
}
function resetCardMotion() {
  list.querySelectorAll(".file-card").forEach(card => {
    card.style.setProperty("--card-scale", "1");
    card.style.setProperty("--card-z", "1");
  });
}
// Multi-select, drag selection, and touch gestures.
const selectionActions = document.getElementById("selection-actions");
const selectionColors = document.getElementById("selection-colors");
const selectionRecolour = document.getElementById("selection-recolour");
function positionSelectionActions() {
  if (!selectedIds.size || marqueeStart) {
    selectionActions.hidden = true;
    return;
  }
  const selectedCards = [...list.querySelectorAll(".file-card.is-selected")];
  if (!selectedCards.length) {
    selectionActions.hidden = true;
    return;
  }
  const rects = selectedCards.map(card => card.getBoundingClientRect());
  const right = Math.max(...rects.map(rect => rect.right));
  const top = Math.min(...rects.map(rect => rect.top));
  const bottom = Math.max(...rects.map(rect => rect.bottom));
  selectionActions.hidden = false;
  const toolbarHeight = selectionActions.offsetHeight || 32;
  selectionActions.style.left = Math.min(window.innerWidth - 220, Math.max(8, right)) + "px";
  selectionActions.style.top =
      Math.max(12, Math.min(window.innerHeight - toolbarHeight - 12, (top + bottom) / 2)) + "px";
  const hasFolders = selectedCards.some(card => card.dataset.type === "folder");
  selectionRecolour.hidden = !hasFolders;
}
function updateSelectionUi() {
  if (activeSharedBucket) {
    selectedIds.clear();
    document.body.classList.remove("has-selection", "selection-drag-mode");
    selectionActions.hidden = true;
    selectionColors.hidden = true;
    list.querySelectorAll(".file-card").forEach(card => {
      card.classList.remove("is-selected");
      card.draggable = false;
    });
    return;
  }
  document.body.classList.toggle("has-selection", selectedIds.size > 0);
  list.querySelectorAll(".file-card").forEach(card => {
    card.classList.toggle("is-selected", selectedIds.has(card.dataset.id));
    card.draggable = true;
  });
  if (!selectedIds.size) {
    selectionActions.hidden = true;
    selectionColors.hidden = true;
  } else
    requestAnimationFrame(positionSelectionActions);
}
document.getElementById("selection-recolour").addEventListener("click", () => {
  selectionColors.hidden = !selectionColors.hidden;
});
document.getElementById("selection-delete").addEventListener("click", async () => {
  const ids = await topLevelIds([...selectedIds]);
  if (!ids.length) return;
  const count = selectedIds.size;
  if (!confirm(
          "Delete " + count + " selected item" + (count === 1 ? "" : "s") +
          "? This cannot be undone."))
    return;
  try {
    for (const id of ids) await queueFileMutation("delete", id, {});
    clearSelection();
    renderItems();
  } catch (error) {
    renderItems();
    alert("Could not queue the selected items for deletion: " + error.message);
  }
});
selectionColors.addEventListener("click", async (event) => {
  const choice = event.target.closest("[data-color]");
  if (!choice) return;
  const color = choice.dataset.color;
  const folders = [...selectedIds]
                      .map(id => items.find(item => item.id === id))
                      .filter(item => item?.item_type === "folder");
  if (!folders.length) return;
  try {
    for (const folder of folders)
      await queueFileMutation("metadata", folder.id, {folder_color: color});
    clearSelection();
    renderItems();
  } catch (error) {
    renderItems();
    alert("Could not queue the folder colour changes: " + error.message);
  }
});
window.addEventListener("resize", () => {
  if (selectedIds.size) positionSelectionActions();
});
window.addEventListener("scroll", () => {
  if (selectedIds.size) positionSelectionActions();
}, true);
function clearSelection() {
  selectedIds.clear();
  document.body.classList.remove("has-selection", "selection-drag-mode");
  updateSelectionUi();
}
function isEmptyCanvasTarget(target) {
  if (activeSharedBucket || !(target instanceof Element) || !main.contains(target)) return false;
  return !target.closest(
      ".file-card,.add-wrap,button,a,input,textarea,select,.panel,.file-viewer,.confirm-overlay,.upload-overlay,.drop-hint");
}
function setMarqueeRect(x, y) {
  if (!marqueeStart) return;
  const left = Math.min(marqueeStart.x, x);
  const top = Math.min(marqueeStart.y, y);
  marquee.style.left = left + "px";
  marquee.style.top = top + "px";
  marquee.style.width = Math.abs(x - marqueeStart.x) + "px";
  marquee.style.height = Math.abs(y - marqueeStart.y) + "px";
}
function beginMarquee(x, y) {
  selectedIds.clear();
  updateSelectionUi();
  marqueeStart = {x, y};
  marquee.hidden = false;
  setMarqueeRect(x, y);
  document.body.classList.add("selection-drag-mode");
}
function updateMarquee(x, y) {
  if (!marqueeStart) return;
  setMarqueeRect(x, y);
  const left = Math.min(marqueeStart.x, x);
  const top = Math.min(marqueeStart.y, y);
  const box = {
    left,
    top,
    right: left + Math.abs(x - marqueeStart.x),
    bottom: top + Math.abs(y - marqueeStart.y)
  };
  selectedIds.clear();
  list.querySelectorAll(".file-card").forEach(card => {
    const rect = card.getBoundingClientRect();
    if (rect.left < box.right && rect.right > box.left && rect.top < box.bottom &&
        rect.bottom > box.top) {
      selectedIds.add(card.dataset.id);
    }
  });
  updateSelectionUi();
}
function finishMarquee() {
  if (!marqueeStart) return;
  marqueeStart = null;
  marquee.hidden = true;
  document.body.classList.remove("selection-drag-mode");
  updateSelectionUi();
}
function isDoubleTap(previous, x, y, pointerType) {
  return !!previous && previous.pointerType === pointerType &&
      Date.now() - previous.time <= DOUBLE_TAP_WINDOW &&
      Math.hypot(previous.x - x, previous.y - y) <= DOUBLE_TAP_DISTANCE;
}
// Mouse and pen: a second press on empty space starts the drag-selection rectangle.
main.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch" || event.button !== 0) return;
  if (!isEmptyCanvasTarget(event.target)) {
    previousPointerTap = null;
    pointerTapCandidate = null;
    return;
  }
  if (isDoubleTap(previousPointerTap, event.clientX, event.clientY, event.pointerType)) {
    previousPointerTap = null;
    pointerTapCandidate = null;
    activePointerMarquee = {pointerId:event.pointerId};
    beginMarquee(event.clientX, event.clientY);
    event.preventDefault();
    return;
  }
  pointerTapCandidate = {
    pointerId: event.pointerId,
    pointerType: event.pointerType,
    x: event.clientX,
    y: event.clientY,
    moved: false
  };
});
document.addEventListener("pointermove", event => {
  if (activePointerMarquee && activePointerMarquee.pointerId === event.pointerId) {
    event.preventDefault();
    updateMarquee(event.clientX, event.clientY);
    return;
  }
  if (pointerTapCandidate && pointerTapCandidate.pointerId === event.pointerId &&
      Math.hypot(event.clientX - pointerTapCandidate.x, event.clientY - pointerTapCandidate.y) >
          GESTURE_MOVE_THRESHOLD) {
    pointerTapCandidate.moved = true;
  }
});
document.addEventListener("pointerup", event => {
  if (activePointerMarquee && activePointerMarquee.pointerId === event.pointerId) {
    finishMarquee();
    activePointerMarquee = null;
    return;
  }
  if (pointerTapCandidate && pointerTapCandidate.pointerId === event.pointerId) {
    const tap = pointerTapCandidate;
    pointerTapCandidate = null;
    if (!tap.moved) {
      if (selectedIds.size) clearSelection();
      previousPointerTap = {pointerType:tap.pointerType,time:Date.now(),x:tap.x,y:tap.y};
    } else
      previousPointerTap = null;
  }
});
document.addEventListener("pointercancel", event => {
  if (activePointerMarquee && activePointerMarquee.pointerId === event.pointerId) {
    finishMarquee();
    activePointerMarquee = null;
  }
  if (pointerTapCandidate?.pointerId === event.pointerId) pointerTapCandidate = null;
  previousPointerTap = null;
});
// Touch: taps never activate multi-selection. Selection remains available through
// the explicit selection controls, not by double-tapping empty space.
main.addEventListener("touchstart", event => {
  if (event.touches.length !== 1) return;
  const touch = event.changedTouches[0];
  if (!isEmptyCanvasTarget(event.target)) {
    previousTouchTap = null;
    touchTapCandidate = null;
    return;
  }
  touchTapCandidate =
      {identifier: touch.identifier, x: touch.clientX, y: touch.clientY, moved: false};
}, {passive: false});
main.addEventListener("touchmove", event => {
  if (activeTouchMarqueeId !== null) {
    const touch = [...event.touches].find(value => value.identifier === activeTouchMarqueeId);
    if (touch) {
      event.preventDefault();
      updateMarquee(touch.clientX, touch.clientY);
    }
    return;
  }
  if (touchTapCandidate) {
    const touch =
        [...event.touches].find(value => value.identifier === touchTapCandidate.identifier);
    if (touch &&
        Math.hypot(touch.clientX - touchTapCandidate.x, touch.clientY - touchTapCandidate.y) >
            GESTURE_MOVE_THRESHOLD) {
      touchTapCandidate.moved = true;
    }
  }
}, {passive: false});
main.addEventListener("touchend", event => {
  if (activeTouchMarqueeId !== null &&
      [...event.changedTouches].some(touch => touch.identifier === activeTouchMarqueeId)) {
    event.preventDefault();
    activeTouchMarqueeId = null;
    finishMarquee();
    return;
  }
  if (touchTapCandidate &&
      [...event.changedTouches].some(touch => touch.identifier === touchTapCandidate.identifier)) {
    const tap = touchTapCandidate;
    touchTapCandidate = null;
    if (!tap.moved) {
      if (selectedIds.size) clearSelection();
      previousTouchTap = null;
    } else
      previousTouchTap = null;
  }
}, {passive: false});
main.addEventListener("touchcancel", () => {
  touchTapCandidate = null;
  previousTouchTap = null;
  if (activeTouchMarqueeId !== null) {
    activeTouchMarqueeId = null;
    finishMarquee();
  }
}, {passive: true});
// PDF preview generation and local preview cache.
const pdfPreviewCache = new Map();
const pdfPreviewRequests = new Map();
const PDF_THUMB_DB = "coolanas-pdf-thumbnails";
const PDF_THUMB_STORE = "previews";
let pdfThumbDbPromise = null;
function openPdfThumbDb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (!pdfThumbDbPromise) {
    pdfThumbDbPromise = new Promise(resolve => {
      const request = indexedDB.open(PDF_THUMB_DB, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(PDF_THUMB_STORE))
          request.result.createObjectStore(PDF_THUMB_STORE, {keyPath: "id"});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
  }
  return pdfThumbDbPromise;
}
function pdfThumbVersion(item) {
  return String(item.updated_at || item.updatedAt || item.storage_path || "") + ":" +
      String(item.size_bytes || item.size || "");
}
async function readPdfThumb(item) {
  const db = await openPdfThumbDb();
  if (!db) return null;
  return new Promise(resolve => {
    const request =
        db.transaction(PDF_THUMB_STORE, "readonly").objectStore(PDF_THUMB_STORE).get(item.id);
    request.onsuccess = () =>
        resolve(request.result?.version === pdfThumbVersion(item) ? request.result.dataUrl : null);
    request.onerror = () => resolve(null);
  });
}
async function savePdfThumb(item, dataUrl) {
  const db = await openPdfThumbDb();
  if (!db) return;
  await new Promise(resolve => {
    const tx = db.transaction(PDF_THUMB_STORE, "readwrite");
    tx.objectStore(PDF_THUMB_STORE)
        .put({id: item.id, version: pdfThumbVersion(item), dataUrl, savedAt: Date.now()});
    tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
  });
}
let pdfJsPromise = null;
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfJsPromise) {
    pdfJsPromise =
        new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
          script.async = true;
          script.onload = () => {
            if (!window.pdfjsLib) {
              reject(new Error("PDF.js loaded without its rendering API."));
              return;
            }
            window.pdfjsLib.GlobalWorkerOptions.workerSrc =
                "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
            resolve(window.pdfjsLib);
          };
          script.onerror = () => reject(new Error("Could not load the PDF rendering library."));
          document.head.append(script);
        }).catch(error => {
          pdfJsPromise = null;
          throw error;
        });
  }
  return pdfJsPromise;
}
function paintPdfThumbnail(itemId, dataUrl) {
  document.querySelectorAll(".pdf-thumbnail").forEach(container => {
    if (container.dataset.pdfId !== itemId) return;
    const image = document.createElement("img");
    image.alt = "First page preview of PDF";
    image.src = dataUrl;
    container.replaceChildren(image);
    container.classList.remove("pdf-preview-error");
  });
}
async function createPdfThumbnail(item) {
  if (pdfPreviewCache.has(item.id)) return pdfPreviewCache.get(item.id);
  if (pdfPreviewRequests.has(item.id)) return pdfPreviewRequests.get(item.id);
  const request =
      (async () => {
        const persisted = await readPdfThumb(item);
        if (persisted) {
          pdfPreviewCache.set(item.id, persisted);
          return persisted;
        }
        const previewUrl = item.forkedUrl
          ? item.forkedUrl
          : (await filesAction("file_preview", {id: item.id})).downloadUrl;
        // Give PDF.js the signed URL and let it request only the byte ranges
        // needed for page 1. Streaming and automatic background fetching are
        // disabled so opening a thumbnail does not download the entire PDF.
        const pdfjs = await loadPdfJs();
        const loading = pdfjs.getDocument({
          url: previewUrl,
          rangeChunkSize: 32768,
          disableRange: false,
          disableStream: true,
          disableAutoFetch: true,
          isEvalSupported: false,
          useWorkerFetch: false
        });
        const pdf = await loading.promise;
        try {
          const page = await pdf.getPage(1);
          const original = page.getViewport({scale: 1});
          const viewport =
              page.getViewport({scale: Math.min(1, 138 / original.width, 138 / original.height)});
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.ceil(viewport.width));
          canvas.height = Math.max(1, Math.ceil(viewport.height));
          const context = canvas.getContext("2d", {alpha: false});
          if (!context) throw new Error("PDF preview canvas is unavailable.");
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({canvasContext: context, viewport}).promise;
          const dataUrl = canvas.toDataURL("image/jpeg", .82);
          pdfPreviewCache.set(item.id, dataUrl);
          if (pdfPreviewCache.size > 120)
            pdfPreviewCache.delete(pdfPreviewCache.keys().next().value);
          savePdfThumb(item, dataUrl)
              .catch(error => console.warn("Could not persist PDF thumbnail:", error.message));
          return dataUrl;
        } finally {
          await pdf.destroy();
        }
      })().finally(() => pdfPreviewRequests.delete(item.id));
  pdfPreviewRequests.set(item.id, request);
  return request;
}
async function renderPdfThumbnail(item, container) {
  try {
    const dataUrl = await createPdfThumbnail(item);
    if (container.isConnected) paintPdfThumbnail(item.id, dataUrl);
  } catch (error) {
    if (container.isConnected) {
      container.classList.add("pdf-preview-error");
      container.title = "PDF preview unavailable: " + (error?.message || "unknown error");
      const placeholder = document.createElement("span");
      placeholder.className = "pdf-thumbnail-placeholder";
      placeholder.textContent = "PDF";
      container.replaceChildren(placeholder);
    }
    console.warn("Could not render PDF thumbnail:", item.name, error.message);
  }
}
const pdfPreviewQueue = [];
let activePdfPreviews = 0;
function pumpPdfPreviewQueue() {
  while (activePdfPreviews < 3 && pdfPreviewQueue.length) {
    const job = pdfPreviewQueue.shift();
    activePdfPreviews++;
    renderPdfThumbnail(job.item, job.container).finally(() => {
      activePdfPreviews--;
      pumpPdfPreviewQueue();
    });
  }
}
function queuePdfThumbnail(item, container) {
  container.dataset.pdfId = item.id;
  if (pdfPreviewCache.has(item.id)) {
    paintPdfThumbnail(item.id, pdfPreviewCache.get(item.id));
    return;
  }
  if (pdfPreviewRequests.has(item.id)) return;
  pdfPreviewQueue.push({item, container});
  pumpPdfPreviewQueue();
}
const backgroundPdfIds = new Set();
let backgroundPdfQueue = [];
let backgroundPdfWorkers = 0;
let backgroundPdfScheduled = false;
function scheduleBackgroundPdfPreviews(sourceItems) {
  const pdfs = sourceItems.filter(item => item.item_type === "file" && /\.pdf$/i.test(item.name));
  for (const item of pdfs) {
    if (pdfPreviewCache.has(item.id) || pdfPreviewRequests.has(item.id) ||
        backgroundPdfIds.has(item.id))
      continue;
    backgroundPdfIds.add(item.id);
    backgroundPdfQueue.push(item);
  }
  if (backgroundPdfQueue.length && !backgroundPdfScheduled) {
    backgroundPdfScheduled = true;
    const start = () => {
      backgroundPdfScheduled = false;
      pumpBackgroundPdfPreviews();
    };
    if ("requestIdleCallback" in window)
      requestIdleCallback(start, {timeout: 2500});
    else
      setTimeout(start, 1200);
  }
}
function pumpBackgroundPdfPreviews() {
  if (document.visibilityState === "hidden") return;
  while (backgroundPdfWorkers < 2 && backgroundPdfQueue.length) {
    const item = backgroundPdfQueue.shift();
    backgroundPdfWorkers++;
    createPdfThumbnail(item)
        .catch(error => {
          console.warn("Background PDF preview failed:", item.name, error.message);
        })
        .finally(() => {
          backgroundPdfWorkers--;
          backgroundPdfIds.delete(item.id);
          if (backgroundPdfQueue.length) {
            setTimeout(pumpBackgroundPdfPreviews, 350);
          }
        });
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && backgroundPdfQueue.length)
    pumpBackgroundPdfPreviews();
});
// Render the current folder and its file cards.
function renderItems() {
  writeWorkspaceCache();
  list.replaceChildren();
  const folder = items.find(item => item.id === currentFolderId);
  const isExhibitionsHome = !!exhibitionRootId && currentFolderId === exhibitionRootId;
  document.getElementById("exhibitions-header").hidden = !isExhibitionsHome;
  // The Forked collection belongs only on the My Stuff bucket overview,
  // never inside an individual bucket's contents.
  const forkedSection = document.querySelector(".bucket-forked-section");
  if (forkedSection) forkedSection.hidden = !isExhibitionsHome || activeBucketView !== "my-stuff";
  toolbar.hidden = !currentFolderId || isExhibitionsHome;
  currentFolder.textContent = activeSharedBucket ?
      ((folder?.name || activeSharedBucket.name) + " · Shared by " +
       activeSharedBucket.ownerUsername + " · Read-only · " +
       (activeSharedBucket.permission === "view" ? "View only" : "View and download")) :
      (folder?.name || "");
  const ordered = visibleItems().sort((a, b) => {
    const type = (a.item_type === "folder" ? 0 : 1) - (b.item_type === "folder" ? 0 : 1);
    return type || (Number(a.sort_order || 0) - Number(b.sort_order || 0)) ||
        a.name.localeCompare(b.name);
  });
  for (const item of ordered) {
    const card = document.createElement("div");
    const isBucketCard = isExhibitionsHome && item.item_type === "folder";
    card.className = "file-card" + (isBucketCard ? " bucket-card" : "") + (item._pendingCopy ? " is-pending-copy" : "");
    card.tabIndex = 0;
    const isReadOnlyShared = Boolean(activeSharedBucket);
    card.draggable = !isReadOnlyShared;
    card.dataset.id = item.id;
    card.dataset.type = item.item_type;
    card.setAttribute("role", "listitem");
    if (item._pendingCopy) {
      card.setAttribute("aria-label", "Copying " + item.name);
      card.style.opacity = "0.65";
      card.style.pointerEvents = "none";
    }
    const isPdfFile = item.item_type === "file" && /\.pdf$/i.test(item.name);
    const isZipFile = item.item_type === "file" && /\.zip$/i.test(item.name);
    card.innerHTML = item.item_type === "folder" ? (isBucketCard ? bucketSvg : folderSvg) :
                                                   (isZipFile ? zipFolderSvg : (isPdfFile ? "" : fileSvg));
    const icon = card.querySelector("svg");
    if (isZipFile && icon) icon.style.color = "#e3b51b";
    else if (item.folder_color && (item.item_type === "folder" || (item.item_type === "file" && !isPdfFile)) && icon) icon.style.color = item.folder_color;
    if (isPdfFile) {
      card.classList.add("pdf-file-card");
      const thumbnail = document.createElement("div");
      thumbnail.className = "pdf-thumbnail";
      thumbnail.setAttribute("aria-label", "PDF first page preview");
      const placeholder = document.createElement("span");
      placeholder.className = "pdf-thumbnail-placeholder";
      placeholder.textContent = "PDF";
      thumbnail.append(placeholder);
      card.append(thumbnail);
      queuePdfThumbnail(item, thumbnail);
    }
    const name = document.createElement("span");
    name.className = "file-name";
    name.textContent = item.name;
    let share = null;
    if (isBucketCard) {
      share = document.createElement("button");
      share.type = "button";
      share.className = "share-dot";
      share.title = "Share bucket";
      share.setAttribute("aria-label", "Share bucket " + item.name);
      share.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        openBucketSharePanel(item);
      });
      const download = document.createElement("button");
      download.type = "button";
      download.className = "share-dot";
      download.title = "Download bucket as ZIP";
      download.setAttribute("aria-label", "Download bucket " + item.name + " as ZIP");
      download.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 17v3h14v-3"/></svg>';
      download.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        void downloadContextItem(item);
      });
      const details = document.createElement("div");
      details.className = "bucket-details";
      const meta = document.createElement("div");
      meta.className = "bucket-meta";
      meta.append(name);
      const exhibition = exhibitionRecords.find(entry => entry.id === item.id);
      const size = document.createElement("span");
      size.className = "exhibition-size";
      size.textContent = formatStorage(exhibition?.sizeBytes || 0);
      meta.append(size);
      const settings = document.createElement("button");
      settings.type = "button";
      settings.className = "share-dot settings-dot";
      settings.style.setProperty("background", "#e5e7eb", "important");
      settings.style.setProperty("color", "#4b5563", "important");
      settings.style.setProperty("border-color", "#d1d5db", "important");
      settings.title = "Bucket colour, tag and settings";
      settings.setAttribute("aria-label", "Settings for bucket " + item.name);
      settings.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8.1l-.2.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.5-1.1 1.7 1.7 0 0 0-1.5.8l-.1.2-3-1.7.1-.2a1.7 1.7 0 0 0-.1-1.8l-.1-.2v-3.4l.2-.1a1.7 1.7 0 0 0 1.1-1.5 1.7 1.7 0 0 0-.8-1.5l-.2-.1 1.7-3 .2.1a1.7 1.7 0 0 0 1.8-.1l.2-.1h3.4l.1.2a1.7 1.7 0 0 0 1.5 1.1 1.7 1.7 0 0 0 1.5-.8l.1-.2 3 1.7-.1.2a1.7 1.7 0 0 0 .1 1.8l.1.2v3.4z"/></svg>';
      settings.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        openCardSettings(item);
      });
      const actions = document.createElement("div");
      actions.className = "bucket-actions";
      actions.setAttribute("aria-label", "Bucket actions");
      actions.append(settings);
      details.append(meta, actions);
      card.append(details);
    } else {
      if (isExhibitionsHome) {
        const exhibition = exhibitionRecords.find(entry => entry.id === item.id);
        const size = document.createElement("span");
        size.className = "exhibition-size";
        size.textContent = formatStorage(exhibition?.sizeBytes || 0);
        card.append(name, size);
      } else
        card.append(name);
    }
    if (item.tag) {
      const tag = document.createElement("span");
      tag.className = "file-tag";
      tag.textContent = item.tag;
      card.append(tag);
    }
    // Buckets on the My Stuff overview use the same right-click menu
    // as folders and files inside a bucket.
    card.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      openItemContextMenu(item, card, {x:event.clientX, y:event.clientY});
    });
    card.addEventListener("click", event => {
      if (card.dataset.dragged === "true") {
        card.dataset.dragged = "false";
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (selectedIds.size) clearSelection();
      if (item.item_type === "folder")
        openFolder(item.id);
      else
        openFile(item);
    });
    card.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        if (item.item_type === "folder")
          openFolder(item.id);
        else
          openFile(item);
      }
    });
    if (!isReadOnlyShared) {
      card.addEventListener("dragstart", event => {
        // Dragging any selected card carries the entire marquee selection.
        internalDragIds =
            selectedIds.has(item.id) && selectedIds.size ? [...selectedIds] : [item.id];
        if (!selectedIds.has(item.id) && selectedIds.size) clearSelection();
        const dragCards = internalDragIds.length > 1
          ? internalDragIds.map(id => list.querySelector(`.file-card[data-id="${CSS.escape(String(id))}"]`)).filter(Boolean)
          : [];
        if (dragCards.length > 1) {
          document.body.classList.add("selection-stack-dragging");
          const sourceRect = card.getBoundingClientRect();
          dragCards.forEach((node, index) => {
            node.classList.add("is-selection-stack-member");
            if (node === card) return;
            const depth = index + 1;
            // Keep the real cards in place. The movable stacked representation
            // is the native drag image; translating DOM cards leaves a frozen
            // pile behind at the drag origin.
            node.animate([
              { transform: "scale(1)", opacity: 1, filter: "grayscale(0) brightness(1)" },
              { transform: `scale(${Math.max(.975, 1 - depth * .003)})`, opacity: .38, filter: "grayscale(1) brightness(.72)" }
            ], {
              duration: 135,
              delay: Math.min(65, depth * 9),
              easing: "cubic-bezier(.2,.8,.2,1)",
              fill: "forwards"
            });
          });
        }
        card.dataset.dragged = "true";
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-coolanas-items", JSON.stringify(internalDragIds));
        event.dataTransfer.setData("text/plain", internalDragIds.join(","));
        if (internalDragIds.length > 1) {
          const dragImage = createSelectionDragImage(internalDragIds);
          // Chromium needs the custom drag image to be attached to the document
          // when setDragImage is called; a detached canvas falls back to the card.
          dragImage.style.position = "fixed";
          dragImage.style.left = "0";
          dragImage.style.top = "0";
          dragImage.style.zIndex = "2147483647";
          dragImage.style.pointerEvents = "none";
          document.body.append(dragImage);
          event.dataTransfer.setDragImage(dragImage, 36, 28);
          window.setTimeout(() => dragImage.remove(), 0);
        }
        requestAnimationFrame(() => {
          card.classList.add("is-being-dragged");
          list.classList.add("is-rearranging");
        });
      });
      card.addEventListener("dragend", () => {
        internalDragIds = [];
        document.body.classList.remove("selection-stack-dragging");
        list.classList.remove("is-rearranging");
        list.querySelectorAll(".is-selection-stack-member").forEach((node, index) => {
          const currentTransform = getComputedStyle(node).transform;
          const currentOpacity = getComputedStyle(node).opacity;
          const currentFilter = getComputedStyle(node).filter;
          node.getAnimations().forEach(animation => animation.cancel());
          node.animate([
            { transform: currentTransform === "none" ? "scale(1)" : currentTransform, opacity: currentOpacity, filter: currentFilter },
            { transform: "scale(1)", opacity: 1, filter: "grayscale(0) brightness(1)" }
          ], { duration: 120, delay: Math.min(55, index * 7), easing: "cubic-bezier(.2,.8,.2,1)" }).onfinish = () => {
            node.style.removeProperty("transform");
            node.style.removeProperty("opacity");
            node.style.removeProperty("filter");
            node.classList.remove("is-selection-stack-member");
          };
        });
        list.querySelectorAll(".is-being-dragged,.is-drop-target")
            .forEach(node => node.classList.remove("is-being-dragged", "is-drop-target"));
      });
      card.addEventListener("dragover", event => {
        if (internalDragIds.length && item.item_type === "folder" &&
            !internalDragIds.includes(item.id)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          card.classList.add("is-drop-target");
        } else if (event.dataTransfer.types.includes("Files") &&
                   !(exhibitionRootId && currentFolderId === exhibitionRootId)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          if (item.item_type === "folder") card.classList.add("is-drop-target");
        }
      });
      card.addEventListener("dragleave", () => card.classList.remove("is-drop-target"));
      card.addEventListener("drop", async (event) => {
        event.preventDefault();
        card.classList.remove("is-drop-target");
        if (internalDragIds.length) {
          const ids = [...internalDragIds];
          if (item.item_type === "folder")
            await moveItems(ids, item.id);
          else
            await reorderBefore(ids, item.id);
          return;
        }
        if (event.dataTransfer.files?.length &&
            !(exhibitionRootId && currentFolderId === exhibitionRootId)) {
          const target = item.item_type === "folder" ? item.id : currentFolderId;
          await handleExternalDrop(event.dataTransfer, target);
        }
      });
    }
    list.append(card);
  }
  // The My Stuff overview is only for managing buckets. Files and folders
  // can be added after opening a bucket, never at the workspace root.
  addWrap.hidden = isExhibitionsHome || Boolean(activeSharedBucket);
  if (!isExhibitionsHome) list.append(addWrap);
  updateSelectionUi();
  resetCardMotion();
}
function createSelectionDragImage(ids) {
  const canvas = document.createElement("canvas");
  canvas.width = 184;
  canvas.height = 132;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const selected = ids.map(id => items.find(entry => entry.id === id)).filter(Boolean);
  const visible = selected.slice(0, 3).reverse();
  const rounded = (x,y,w,h,r) => {
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  };
  visible.forEach((entry,index) => {
    const x = 10 + index * 7, y = 8 + index * 7;
    ctx.save();
    ctx.shadowColor = "rgba(20,30,45,.18)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    rounded(x,y,150,106,13); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#e5e9ef"; ctx.lineWidth = 1; rounded(x,y,150,106,13); ctx.stroke();
    if (entry.item_type === "folder") {
      ctx.strokeStyle = "#d6ad19"; ctx.lineWidth = 6; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(x+38,y+48); ctx.lineTo(x+38,y+39); ctx.quadraticCurveTo(x+38,y+34,x+44,y+34);
      ctx.lineTo(x+66,y+34); ctx.lineTo(x+74,y+42); ctx.lineTo(x+111,y+42); ctx.quadraticCurveTo(x+116,y+42,x+116,y+48);
      ctx.lineTo(x+116,y+73); ctx.quadraticCurveTo(x+116,y+79,x+110,y+79); ctx.lineTo(x+44,y+79);
      ctx.quadraticCurveTo(x+38,y+79,x+38,y+73); ctx.closePath(); ctx.stroke();
    } else {
      ctx.fillStyle = "#f4f5f7"; rounded(x+57,y+22,38,48,5); ctx.fill();
      ctx.strokeStyle = "#cbd2dc"; ctx.lineWidth = 1; rounded(x+57,y+22,38,48,5); ctx.stroke();
      ctx.fillStyle = "#b34a4a"; ctx.font = "bold 11px Arial"; ctx.textAlign = "center";
      ctx.fillText((entry.name || "FILE").split(".").pop().slice(0,5).toUpperCase(),x+76,y+49);
    }
    ctx.fillStyle = "#333b45"; ctx.font = "12px Arial"; ctx.textAlign = "center";
    const label = String(entry.name || "Untitled");
    ctx.fillText(label.length > 19 ? label.slice(0,18) + "…" : label,x+75,y+96);
  });
  if (selected.length > 1) {
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,.2)"; ctx.shadowBlur = 5;
    ctx.fillStyle = "#2878df"; ctx.beginPath(); ctx.arc(151,22,17,0,Math.PI*2); ctx.fill(); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = "bold 12px Arial"; ctx.textAlign = "center";
    ctx.fillText(String(selected.length),151,26);
  }
  return canvas;
}
// Navigate folders and open shared buckets.
function openFolder(id) {
  closeItemContextMenu();
  clearSelection();
  currentFolderId = id;
  renderItems();
}

// Context menu for files and folders inside a bucket. Actions that are not
// implemented yet are deliberately disabled and marked as coming soon.
let itemContextMenu = null;
function closeItemContextMenu() {
  if (itemContextMenu) itemContextMenu.remove();
  itemContextMenu = null;
}
// Conversions preserve the source page appearance by rasterising each page
// to a lossless PNG and placing that image on the corresponding output page.
const conversionLibraries = {};
async function loadConversionLibrary(name) {
  if (conversionLibraries[name]) return conversionLibraries[name];
  const urls = {
    docx:"https://esm.sh/docx@9.5.1",
    jspdf:"https://esm.sh/jspdf@3.0.3",
    docxPreview:"https://esm.sh/docx-preview@0.3.6",
    html2canvas:"https://esm.sh/html2canvas@1.4.1"
  };
  if (!urls[name]) throw new Error("Unsupported conversion library.");
  conversionLibraries[name] = import(urls[name]).catch(() => {
    delete conversionLibraries[name];
    throw new Error("Could not load the " + name + " conversion library.");
  });
  return conversionLibraries[name];
}
function convertedFileName(sourceName, extension) {
  const base = String(sourceName || "converted").replace(/\.[^.]*$/, "") || "converted";
  const parentId = items.find(entry => entry.id === sourceName)?.parent_id ?? currentFolderId ?? null;
  const existing = new Set(items.filter(entry => entry.item_type === "file" &&
      (entry.parent_id ?? null) === parentId).map(entry => entry.name.toLowerCase()));
  let candidate = base + "." + extension, suffix = 2;
  while (existing.has(candidate.toLowerCase())) candidate = base + " (" + suffix++ + ")." + extension;
  return candidate;
}
async function readSourceFile(item) {
  const result = await filesAction("download", {id:item.id});
  if (!result?.downloadUrl) throw new Error("The download link could not be created.");
  const response = await fetch(result.downloadUrl);
  if (!response.ok) throw new Error("Could not download the source file (HTTP " + response.status + ").");
  return await response.arrayBuffer();
}
async function rasterizePdfPages(buffer, onProgress) {
  const pdfjs = await loadPdfJs();
  const loading = pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false});
  const pdf = await loading.promise;
  const pages = [];
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({scale:1});
      const scale = Math.min(3, Math.max(2, 2200 / Math.max(base.width,base.height)));
      const viewport = page.getViewport({scale});
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d",{alpha:false});
      if (!context) throw new Error("Could not create a page image.");
      context.fillStyle = "#fff";
      context.fillRect(0,0,canvas.width,canvas.height);
      await page.render({canvasContext:context,viewport,background:"#ffffff"}).promise;
      const ink = context.getImageData(0,0,canvas.width,canvas.height).data;
      let hasInk = false;
      const stride = Math.max(4,Math.floor(ink.length / 300000 / 4) * 4);
      for (let pixel=0;pixel<ink.length;pixel+=stride) {
        if (ink[pixel]<245 || ink[pixel+1]<245 || ink[pixel+2]<245) { hasInk=true; break; }
      }
      if (!hasInk) throw new Error("PDF page " + number + " rendered blank. Conversion stopped.");
      const blob = await new Promise((resolve,reject) => canvas.toBlob(value =>
        value ? resolve(value) : reject(new Error("Could not encode page " + number + " as PNG.")),"image/png"));
      pages.push({blob,width:base.width,height:base.height});
      canvas.width = 0; canvas.height = 0;
      onProgress?.(number,pdf.numPages);
    }
    return pages;
  } finally { await pdf.destroy(); }
}
async function rasterizeDocxPages(buffer,onProgress) {
  const [{renderAsync},{default:html2canvas}] = await Promise.all([
    loadConversionLibrary("docxPreview"),loadConversionLibrary("html2canvas")
  ]);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:0;top:0;width:1200px;background:#fff;z-index:2147483000;overflow:visible;pointer-events:none;";
  document.body.append(host);
  try {
    await renderAsync(buffer,host,document.head,{
      className:"docx",
      inWrapper:true,
      ignoreWidth:false,
      ignoreHeight:false,
      breakPages:true,
      ignoreLastRenderedPageBreak:false,
      useBase64URL:true,
      renderHeaders:true,
      renderFooters:true,
      renderFootnotes:true,
      renderEndnotes:true
    });
    if (document.fonts?.ready) await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const pageNodes = [...host.querySelectorAll("section.docx")];
    if (!pageNodes.length) throw new Error("Word renderer returned no page sections.");
    const pages = [];
    for (let index = 0; index < pageNodes.length; index++) {
      const node = pageNodes[index];
      const rect = node.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) throw new Error("Word page " + (index + 1) + " has no rendered dimensions.");
      const canvas = await html2canvas(node,{
        backgroundColor:"#ffffff",
        scale:2,
        useCORS:true,
        allowTaint:false,
        logging:false,
        width:Math.ceil(rect.width),
        height:Math.ceil(rect.height),
        windowWidth:Math.max(document.documentElement.clientWidth,Math.ceil(rect.right)),
        windowHeight:Math.max(document.documentElement.clientHeight,Math.ceil(rect.bottom))
      });
      const context = canvas.getContext("2d");
      const sample = context?.getImageData(0,0,canvas.width,canvas.height).data;
      let hasInk = false;
      if (sample) {
        const stride = Math.max(4,Math.floor(sample.length / 250000 / 4) * 4);
        for (let i=0;i<sample.length;i+=stride) {
          if (sample[i]<245 || sample[i+1]<245 || sample[i+2]<245) { hasInk=true; break; }
        }
      }
      if (!hasInk && node.textContent.trim().length) {
        canvas.width=0; canvas.height=0;
        throw new Error("Word page " + (index + 1) + " rendered blank. Conversion stopped to avoid saving empty pages.");
      }
      const blob = await new Promise((resolve,reject) => canvas.toBlob(value =>
        value ? resolve(value) : reject(new Error("Could not encode Word page " + (index + 1) + " as PNG.")),"image/png"));
      pages.push({blob,width:rect.width * 72 / 96,height:rect.height * 72 / 96});
      canvas.width=0; canvas.height=0;
      onProgress?.(index+1,pageNodes.length);
    }
    return pages;
  } finally { host.remove(); }
}
async function imagePagesToPdf(pages,jsPDF,onProgress) {
  let pdf = null;
  for (let index = 0; index < pages.length; index++) {
    const page = pages[index];
    const width = page.width, height = page.height;
    if (!pdf) pdf = new jsPDF({orientation:width > height ? "landscape" : "portrait",unit:"pt",format:[width,height],compress:false});
    else pdf.addPage([width,height],width > height ? "landscape" : "portrait");
    const dataUrl = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read the PNG page image."));
      reader.readAsDataURL(page.blob);
    });
    pdf.addImage(dataUrl,"PNG",0,0,width,height,undefined,"NONE");
    onProgress?.(index + 1,pages.length);
  }
  if (!pdf) throw new Error("The source document contains no pages.");
  return pdf.output("blob");
}
async function imagePagesToDocx(pages,docx,onProgress) {
  const {Document,Paragraph,ImageRun,Packer} = docx;
  const sections = [];
  for (let index = 0; index < pages.length; index++) {
    const page = pages[index];
    const bytes = new Uint8Array(await page.blob.arrayBuffer());
    const width = Math.max(1,Math.round(page.width * 20));
    const height = Math.max(1,Math.round(page.height * 20));
    sections.push({
      properties:{
        page:{size:{width,height},margin:{top:0,right:0,bottom:0,left:0}}
      },
      children:[new Paragraph({
        spacing:{before:0,after:0,line:1,lineRule:"exact"},
        children:[new ImageRun({data:bytes,type:"png",transformation:{
          width:page.width * 96 / 72 * 0.94,height:page.height * 96 / 72 * 0.94
        }})]
      })]
    });
    onProgress?.(index + 1,pages.length);
  }
  const documentFile = new Document({sections});
  return await Packer.toBlob(documentFile);
}
async function textToPdfBlob(text,jsPDF) {
  const pdf = new jsPDF({unit:"pt",format:"a4"});
  const margin = 48, pageWidth = pdf.internal.pageSize.getWidth(), pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2, lineHeight = 15; let y = margin;
  for (const sourceLine of String(text || "").replace(/\r\n?/g,"\n").split("\n")) {
    for (const line of pdf.splitTextToSize(sourceLine || " ",maxWidth)) {
      if (y + lineHeight > pageHeight - margin) { pdf.addPage(); y = margin; }
      pdf.text(line,margin,y); y += lineHeight;
    }
  }
  return pdf.output("blob");
}
async function convertBucketFile(item,action) {
  if (item?.item_type !== "file") throw new Error("Only files can be converted.");
  if (activeSharedBucket) throw new Error("Shared buckets are read-only.");
  if (activeUploadController) throw new Error("Wait for the current upload or conversion to finish.");
  const sourceName = String(item.name || ""), sourceExt = (sourceName.split(".").pop() || "").toLowerCase();
  const targets = {
    convert_pdf:{output:"pdf",mime:"application/pdf"},
    convert_docx:{output:"docx",mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"},
    convert_txt:{output:"txt",mime:"text/plain;charset=utf-8"}
  };
  const target = targets[action];
  if (!target) throw new Error("Unsupported conversion.");
  const valid = action === "convert_pdf" ? ["txt","docx"].includes(sourceExt) :
      action === "convert_docx" ? sourceExt === "pdf" : sourceExt === "docx";
  if (!valid) throw new Error("This option currently accepts " +
      (action === "convert_pdf" ? "TXT or DOCX" : action === "convert_docx" ? "PDF" : "DOCX") +
      " files only.");
  const controller = new AbortController();
  activeUploadController = controller; uploadMinimised = false; uploadCancelled = false;
  uploadTitle.textContent = "Converting file"; uploadMini.hidden = true;
  setUploadProgress(2,100,"Preparing " + sourceName + "…");
  try {
    const buffer = await readSourceFile(item);
    let outputBlob;
    if (action === "convert_docx") {
      setUploadProgress(8,100,"Rendering each PDF page to lossless PNG…");
      const pages = await rasterizePdfPages(buffer,(page,total) =>
        setUploadProgress(8 + Math.round(page / total * 68),100,"Capturing PDF page " + page + " of " + total));
      if (controller.signal.aborted) throw new DOMException("Conversion cancelled","AbortError");
      setUploadProgress(80,100,"Building image-based Word document…");
      const docx = await loadConversionLibrary("docx");
      outputBlob = await imagePagesToDocx(pages,docx,(page,total) =>
        setUploadProgress(80 + Math.round(page / total * 12),100,"Adding page image " + page + " of " + total));
    } else if (action === "convert_pdf" && sourceExt === "docx") {
      setUploadProgress(8,100,"Rendering Word pages…");
      const pages = await rasterizeDocxPages(buffer,(page,total) =>
        setUploadProgress(8 + Math.round(page / total * 65),100,"Capturing Word page " + page + " of " + total));
      if (controller.signal.aborted) throw new DOMException("Conversion cancelled","AbortError");
      setUploadProgress(76,100,"Building image-based PDF…");
      const {jsPDF} = await loadConversionLibrary("jspdf");
      outputBlob = await imagePagesToPdf(pages,jsPDF,(page,total) =>
        setUploadProgress(76 + Math.round(page / total * 15),100,"Adding page image " + page + " of " + total));
    } else {
      const text = new TextDecoder("utf-8").decode(buffer);
      if (action === "convert_txt") outputBlob = new Blob([text],{type:target.mime});
      else {
        setUploadProgress(45,100,"Formatting text as PDF…");
        const {jsPDF} = await loadConversionLibrary("jspdf");
        outputBlob = await textToPdfBlob(text,jsPDF);
      }
    }
    if (controller.signal.aborted) throw new DOMException("Conversion cancelled","AbortError");
    const outputName = convertedFileName(sourceName,target.output);
    setUploadProgress(92,100,"Saving " + outputName + "…");
    await saveFile(new File([outputBlob],outputName,{type:target.mime}),item.parent_id ?? currentFolderId,outputName,controller.signal);
    setUploadProgress(100,100,"Finished · " + outputName);
    renderItems();
    showFileClipboardNotice("Created “" + outputName + "” in this folder.");
    await new Promise(resolve => setTimeout(resolve,650));
  } finally { hideUploadProgress(); }
}

async function downloadContextItem(item) {
  const downloadTab = item.item_type === "file" ? window.open("about:blank","_blank") : null;
  try {
    if (item.item_type === "file") {
      const result = await filesAction("download", {id:item.id});
      if (!result?.downloadUrl) throw new Error("The download link could not be created.");
      // Use a real download anchor. The signed URL is configured with
      // Content-Disposition: attachment by the Edge Function; do not fetch
      // it as a Blob because that would require cross-origin B2 CORS.
      if (downloadTab && !downloadTab.closed) {
        downloadTab.location.replace(result.downloadUrl);
      } else {
        const link = document.createElement("a");
        link.href = result.downloadUrl;
        link.rel = "noopener";
        link.target = "_blank";
        document.body.appendChild(link);
        link.click();
        window.setTimeout(() => link.remove(),1000);
      }
      return;
    }

    const manifest = await filesAction("download_archive_manifest", {id:item.id});
    const entries = Array.isArray(manifest?.files) ? manifest.files : [];
    if (!entries.length) throw new Error("This bucket contains no downloadable files.");

    const imported = await import("https://esm.sh/jszip@3.10.1");
    const ZipConstructor = imported.default || imported;
    if (typeof ZipConstructor !== "function") throw new Error("ZIP library failed to load.");
    const archive = new ZipConstructor();

    for (const entry of entries) {
      if (!entry?.downloadUrl) continue;
      const response = await fetch(entry.downloadUrl);
      if (!response.ok) throw new Error("Could not download " + (entry.name || "a file") + " (" + response.status + ").");
      archive.file(String(entry.name || "download"), await response.blob());
    }

    const archiveBlob = await archive.generateAsync({
      type:"blob",
      compression:"DEFLATE",
      compressionOptions:{level:5}
    });
    if (!archiveBlob || archiveBlob.size < 22) throw new Error("The ZIP archive was empty or incomplete.");

    const objectUrl = URL.createObjectURL(archiveBlob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = (item.name || "Coolanas download") + ".zip";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
  } catch (error) {
    alert(error?.message || "Download failed.");
  }
}
async function deleteContextItem(item) {
  const confirmed = window.confirm(
    "Delete “" + item.name + "”" +
    (item.item_type === "folder" ? " and everything inside it" : "") + "?");
  if (!confirmed) return;
  try {
    // Deletion is destructive and must be confirmed by the server before
    // removing the item from the local cache. Do not put it in the metadata
    // retry queue: a failed unrelated metadata batch must never resurrect it.
    await filesAction("delete", {id: item.id});
    removeCachedItems([item.id]);
    closeItemContextMenu();
    renderItems();
    if (activeBucketView === "my-stuff" && exhibitionRootId) {
      refreshExhibitions().catch(error =>
        console.warn("Storage usage refresh failed:", error.message));
    }
  } catch (error) {
    alert("Could not delete item: " + error.message);
  }
}
function openFileMovePicker(item, anchor, anchorRect = anchor.getBoundingClientRect()) {
  document.getElementById("file-move-picker")?.remove();
  const byId = new Map(items.map(entry => [entry.id, entry]));
  let root = byId.get(item.id);
  // Start at the bucket containing the file, not the global exhibitions root.
  while (root?.parent_id && root.parent_id !== exhibitionRootId && byId.has(root.parent_id)) {
    root = byId.get(root.parent_id);
  }
  if (!root || root.item_type !== "folder") {
    alert("Could not find this file's bucket.");
    return;
  }
  const panel = document.createElement("section");
  panel.id = "file-move-picker";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Choose destination folder");
  panel.style.cssText = "position:fixed;z-index:10080;width:420px;max-width:calc(100vw - 24px);height:auto;max-height:none;overflow:visible;box-sizing:border-box;background:#fff;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.16);padding:18px;color:#6b7280;font-family:inherit;font-size:16px;line-height:1.35;opacity:0;transform:translate(-50%,-50%) scale(.96);transition:opacity .2s ease,transform .2s ease;";
  const tree = document.createElement("ul");
  tree.style.cssText = "display:block;list-style:none;padding:0;margin:0;width:100%;font-family:inherit;font-size:16px;line-height:1.35;";
  const makeNode = (folder, depth) => {
    const li = document.createElement("li");
    li.style.cssText = "display:block;list-style:none;padding:0;margin:1px 0;width:100%;";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;align-items:center;gap:8px;box-sizing:border-box;width:100%;min-height:34px;padding:4px 8px 4px "+(8+depth*22)+"px;border-radius:6px;color:#6b7280;";
    const children = items.filter(entry => entry.item_type === "folder" && entry.parent_id === folder.id)
      .sort((a,b)=>a.name.localeCompare(b.name));
    const nested = document.createElement("ul");
    nested.style.cssText = "display:none;list-style:none;padding:0;margin:0;";
    const disclosure = document.createElement("button");
    disclosure.type = "button";
    disclosure.textContent = children.length ? "›" : "";
    disclosure.disabled = !children.length;
    disclosure.setAttribute("aria-label",children.length ? "Expand " + folder.name : folder.name + " has no subfolders");
    disclosure.style.cssText = "appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:0 0 22px;width:22px;height:24px;padding:0;border:0;background:transparent;color:#9ca3af;font:22px/1 inherit;cursor:"+(children.length?"pointer":"default")+";box-shadow:none;";
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden","true");
    icon.style.cssText = "display:inline-flex;flex:0 0 20px;width:20px;height:16px;align-items:center;";
    icon.innerHTML = '<svg width="20" height="16" viewBox="0 0 18 14" fill="none"><path d="M16.2 1.75H8.1L6.3 0H1.8C.81 0 0 .7875 0 1.75V12.25C0 13.2125.81 14 1.8 14H15.165L18 9.1875V3.5C18 2.5375 17.19 1.75 16.2 1.75Z" fill="#FFA000"/><path d="M16.2 2H1.8C.81 2 0 2.77143 0 3.71429V12.2857C0 13.2286.81 14 1.8 14H16.2C17.19 14 18 13.2286 18 12.2857V3.71429C18 2.77143 17.19 2 16.2 2Z" fill="#FFCA28"/></svg>';
    const label = document.createElement("span");
    label.textContent = folder.name;
    label.style.cssText = "display:block;min-width:0;flex:1;font:inherit;font-size:16px;line-height:22px;overflow-wrap:anywhere;";
    row.append(disclosure,icon,label);
    row.addEventListener("mouseenter",()=>{row.style.background="#f3f4f6";row.style.color="#b7791f";});
    row.addEventListener("mouseleave",()=>{row.style.background="transparent";row.style.color="#6b7280";});
    const toggleFolder = event => {
      event.stopPropagation();
      if (!children.length) return;
      const open = nested.style.display !== "none";
      nested.style.display = open ? "none" : "block";
      disclosure.textContent = open ? "›" : "⌄";
      disclosure.setAttribute("aria-label",(open ? "Expand " : "Collapse ") + folder.name);
      disclosure.setAttribute("aria-expanded",String(!open));
    };
    disclosure.addEventListener("click", toggleFolder);
    // Clicking the folder row itself also expands/collapses it. Right-click
    // remains reserved for choosing the move destination.
    row.addEventListener("click", toggleFolder);
    row.addEventListener("contextmenu", event => {
      event.preventDefault();
      event.stopPropagation();
      panel.querySelector(".file-move-choice")?.remove();
      const choices = document.createElement("div");
      choices.className = "file-move-choice";
      choices.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px;box-sizing:border-box;margin:4px 8px 8px "+(38+depth*22)+"px;padding:8px;border:1px solid #e5e7eb;border-radius:7px;background:#fafafa;";
      const copy = document.createElement("button");
      copy.type = "button";
      copy.textContent = "Move a copy";
      const move = document.createElement("button");
      move.type = "button";
      move.textContent = "Move single file";
      for (const button of [copy,move]) button.style.cssText = "appearance:none;min-width:0;padding:8px;border:1px solid #e5e7eb;border-radius:6px;background:#fff;color:#374151;text-align:center;font:inherit;font-size:13px;line-height:18px;cursor:pointer;box-shadow:none;";
      copy.addEventListener("click", async e => {
        e.stopPropagation();
        copy.disabled = true;
        try {
          const response = await filesAction("copy_file", {id:item.id,targetParentId:folder.id});
          if (!response?.item) throw new Error("The copied file was not returned.");
          upsertItem(response.item);
          panel.remove();
          renderItems();
        } catch (error) {
          copy.disabled = false;
          alert("Could not copy file: " + error.message);
        }
      });
      move.addEventListener("click", async e => {
        e.stopPropagation();
        move.disabled = true;
        try {
          await moveItems([item.id], folder.id);
          panel.remove();
        } catch (error) {
          move.disabled = false;
          alert("Could not move file: " + error.message);
        }
      });
      choices.append(copy,move);
      li.append(choices);
    });
    li.append(row);
    for (const child of children) nested.append(makeNode(child,depth+1));
    if (children.length) li.append(nested);
    return li;
  };
  tree.append(makeNode(root,0));
  panel.append(tree);
  document.body.append(panel);
  panel.style.left = "50%";
  panel.style.top = "50%";
  requestAnimationFrame(()=>{panel.style.opacity="1";panel.style.transform="translate(-50%,-50%) scale(1)";});
  const outside = event => {
    if (panel.contains(event.target) || anchor.contains(event.target)) return;
    panel.remove();
    document.removeEventListener("pointerdown",outside,true);
  };
  document.addEventListener("pointerdown",outside,true);
  const close = event => {
    if (event.key === "Escape") {
      panel.remove();
      document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("keydown",close);
    }
  };
  document.addEventListener("keydown",close);
}
function openItemContextMenu(item, anchor, point) {
  closeItemContextMenu();
  const menu = document.createElement("div");
  menu.className = "item-context-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", (item.item_type === "folder" ? "Folder" : "File") + " options");
  const addAction = (label, options = {}) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "item-context-option" + (options.separator ? " has-separator" : "") + (options.danger ? " is-danger" : "");
    button.setAttribute("role", "menuitem");
    button.textContent = label;
    if (options.disabled) {
      button.disabled = true;
      button.title = "Coming soon";
      const note = document.createElement("span");
      note.className = "item-context-soon";
      note.textContent = "Soon";
      button.append(note);
    } else {
      button.addEventListener("click", event => {
        event.stopPropagation();
        closeItemContextMenu();
        if (options.action === "open") {
          if (item.item_type === "folder") openFolder(item.id);
          else openFile(item);
        } else if (options.action === "settings") openCardSettings(item);
        else if (options.action === "download") {
          if (item.item_type === "file" && !window.confirm("Sure?")) return;
          void downloadContextItem(item);
        } else if (options.action === "copy_to_computer") {
          if (item.item_type !== "file") return;
          internalFileClipboard = {id:item.id, name:item.name, sourceParentId:item.parent_id ?? null};
          showFileClipboardNotice("Copied “" + item.name + "”. Open a destination folder and press Ctrl + V.");
        } else if (options.action === "delete") {
          void deleteContextItem(item);
        }
      });
    }
    menu.append(button);
    return button;
  };
  let pinnedSubmenu = null;
  const closePinnedSubmenu = () => {
    if (!pinnedSubmenu) return;
    pinnedSubmenu.panel.classList.remove('is-open');
    pinnedSubmenu.trigger.setAttribute('aria-expanded', 'false');
    pinnedSubmenu = null;
  };
  const buildSubmenu = (parent, label, entries, separator = false) => {
    const wrap = document.createElement('div');
    wrap.className = 'item-context-submenu-wrap' + (separator ? ' has-separator' : '');
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'item-context-option item-context-submenu-trigger';
    trigger.setAttribute('role', 'menuitem');
    trigger.setAttribute('aria-haspopup', 'true');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = "<span></span><span class='item-context-chevron'>›</span>";
    trigger.firstElementChild.textContent = label;
    const panel = document.createElement('div');
    panel.className = 'item-context-menu item-context-submenu';
    panel.setAttribute('role', 'menu');
    for (const entry of entries) {
      if (typeof entry === 'string') {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'item-context-option';
        option.setAttribute('role', 'menuitem');
        option.textContent = entry;
        option.disabled = true;
        option.title = 'Coming soon';
        const note = document.createElement('span');
        note.className = 'item-context-soon';
        note.textContent = 'Soon';
        option.append(note);
        panel.append(option);
      } else if (entry && Array.isArray(entry.entries)) {
        buildSubmenu(panel, entry.label, entry.entries, entry.separator);
      } else if (entry && (entry.action === "duplicate_in_position" || entry.action === "copy_to_clipboard")) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "item-context-option";
        option.setAttribute("role", "menuitem");
        option.textContent = entry.label;
        if (entry.action === "copy_to_clipboard" && internalFileClipboard?.id === item.id) {
          option.style.background = "#e5e7eb";
          option.style.color = "#4b5563";
          option.style.fontWeight = "600";
          option.setAttribute("aria-pressed","true");
          option.title = "Copied to clipboard";
        }
        option.addEventListener("click", async event => {
          event.stopPropagation();
          if (item.item_type !== "file") return;
          if (entry.action === "copy_to_clipboard") {
            internalFileClipboard = {id:item.id,name:item.name,sourceParentId:item.parent_id ?? null};
            option.style.background = "#e5e7eb";
            option.style.color = "#4b5563";
            option.style.fontWeight = "600";
            option.setAttribute("aria-pressed","true");
            option.title = "Copied to clipboard";
            showFileClipboardNotice("Copied “" + item.name + "”. Open a destination folder and press Ctrl + V.");
            closeItemContextMenu();
            return;
          }
          closeItemContextMenu();
          option.disabled = true;
          try {
            const response = await filesAction("copy_file", {
              id:item.id,
              targetParentId:item.parent_id ?? null
            });
            if (!response?.item) throw new Error("The duplicate was not returned.");
            upsertItem(response.item);
            renderItems();
            showFileClipboardNotice("Duplicated “" + item.name + "” in this folder.");
          } catch (error) {
            showFileClipboardNotice("Could not duplicate file: " + (error.message || "Unknown error."));
          }
        });
        panel.append(option);
      } else if (entry && entry.action === "move") {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "item-context-option";
        option.setAttribute("role", "menuitem");
        option.textContent = entry.label || "Move file";
        option.addEventListener("click", event => {
          event.stopPropagation();
          const anchor = option;
          const anchorRect = anchor.getBoundingClientRect();
          closeItemContextMenu();
          openFileMovePicker(item, anchor, anchorRect);
        });
        panel.append(option);
      } else if (entry && ["convert_pdf","convert_docx","convert_txt"].includes(entry.action)) {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "item-context-option";
        option.setAttribute("role", "menuitem");
        option.textContent = entry.label;
        option.addEventListener("click", async event => {
          event.stopPropagation();
          closeItemContextMenu();
          option.disabled = true;
          try { await convertBucketFile(item, entry.action); }
          catch (error) { showFileClipboardNotice("Conversion failed: " + (error.message || "Unknown error.")); }
          finally { option.disabled = false; }
        });
        panel.append(option);
      } else if (entry && entry.action === "rename") {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "item-context-option";
        option.setAttribute("role", "menuitem");
        option.textContent = entry.label || "Rename file";
        option.addEventListener("click", event => {
          event.stopPropagation();
          closeItemContextMenu();
          const card = list.querySelector('.file-card[data-id="' + CSS.escape(item.id) + '"]');
          const nameNode = card?.querySelector(".file-name");
          if (!nameNode) return;
          const originalName = item.name || "";
          const extensionIndex = originalName.lastIndexOf(".");
          const extension = extensionIndex > 0 ? originalName.slice(extensionIndex) : "";
          const baseName = extension ? originalName.slice(0, extensionIndex) : originalName;
          const editWrap = document.createElement("span");
          editWrap.className = "file-name-edit-wrap";
          editWrap.style.display = "inline-flex";
          editWrap.style.alignItems = "baseline";
          editWrap.style.justifyContent = "center";
          editWrap.style.maxWidth = "100%";
          const input = document.createElement("input");
          input.type = "text";
          input.className = "file-name file-name-edit";
          input.value = baseName;
          // Keep the editor visually identical to the filename label: no
          // browser input chrome, background, border, or focus outline.
          input.style.cssText = [
            "appearance:none", "-webkit-appearance:none", "box-sizing:content-box",
            "width:" + Math.max(2, baseName.length) + "ch", "min-width:2ch",
            "max-width:100%", "padding:0", "margin:0", "border:0",
            "border-radius:0", "outline:none", "box-shadow:none",
            "background:transparent", "color:inherit", "font:inherit",
            "line-height:inherit", "letter-spacing:inherit", "text-align:center"
          ].join(";");
          input.setAttribute("aria-label", "New file name (extension is fixed)");
          input.autocomplete = "off";
          input.spellcheck = false;
          editWrap.append(input);
          if (extension) {
            const suffix = document.createElement("span");
            suffix.className = "file-name-edit-extension";
            suffix.textContent = extension;
            suffix.style.flex = "none";
            suffix.style.userSelect = "none";
            suffix.style.font = "inherit";
            suffix.style.color = "inherit";
            suffix.style.lineHeight = "inherit";
            editWrap.append(suffix);
          }
          nameNode.replaceWith(editWrap);
          input.addEventListener("click", e => e.stopPropagation());
          input.addEventListener("pointerdown", e => e.stopPropagation());
          input.addEventListener("keydown", async e => {
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              editWrap.replaceWith(nameNode);
              return;
            }
            if (e.key !== "Enter") return;
            e.preventDefault();
            const name = input.value.trim() + extension;
            if (!name) {
              input.focus();
              return;
            }
            if (name === originalName) {
              editWrap.replaceWith(nameNode);
              return;
            }
            input.disabled = true;
            try {
              const response = await filesAction("rename", {id: item.id, name});
              if (!response?.item) throw new Error("The file service did not return the renamed file.");
              upsertItem(response.item);
              if (Array.isArray(ownedItems) && ownedItems !== items) {
                const owned = ownedItems.find(value => value.id === item.id);
                if (owned) Object.assign(owned, response.item);
              }
              renderItems();
            } catch (error) {
              input.disabled = false;
              input.setCustomValidity(error.message || "Could not rename this file.");
              input.reportValidity();
              input.setCustomValidity("");
              input.focus();
              input.select();
            }
          });
          input.focus();
          input.select();
        });
        panel.append(option);
      }
    }
    wrap.append(trigger);
    parent.append(wrap);
    panel.style.position = 'fixed';
    panel.style.zIndex = '10060';
    document.body.append(panel);
    const show = (anchorRect = trigger.getBoundingClientRect()) => {
      // Capture the anchor before closing another pinned submenu. A nested
      // trigger lives inside that panel, so hiding its parent first collapses
      // its layout box to (0, 0) and sends the child submenu to the page corner.
      panel.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      const width = 246;
      const rightFits = anchorRect.right + width <= window.innerWidth - 8;
      panel.style.left = (rightFits ? anchorRect.right : Math.max(8, anchorRect.left - width)) + 'px';
      panel.style.right = 'auto';
      panel.style.top = Math.max(8, Math.min(anchorRect.top, window.innerHeight - 8 - Math.min(panel.offsetHeight, window.innerHeight - 16))) + 'px';
    };
    const hide = () => {
      panel.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
    };
    const handleLeave = event => {
      const nextTarget = event.relatedTarget;
      if (nextTarget && (wrap.contains(nextTarget) || panel.contains(nextTarget))) return;
      if (pinnedSubmenu) return;
      hide();
    };
    wrap.addEventListener('mouseenter', () => { if (!pinnedSubmenu) show(); });
    wrap.addEventListener('mouseleave', handleLeave);
    panel.addEventListener('mouseenter', () => { if (!pinnedSubmenu) show(); });
    panel.addEventListener('mouseleave', handleLeave);
    trigger.addEventListener('focus', () => { if (!pinnedSubmenu) show(); });
    trigger.addEventListener('click', event => {
      event.stopPropagation();
      if (pinnedSubmenu?.panel === panel) {
        closePinnedSubmenu();
        return;
      }
      // Save the trigger's live position before hiding its parent overlay.
      const anchorRect = trigger.getBoundingClientRect();
      closePinnedSubmenu();
      show(anchorRect);
      pinnedSubmenu = {panel, trigger, wrap};
    });
  };
  const addSubmenu = (label, entries, separator = false) => buildSubmenu(menu, label, entries, separator);
  const isFolder = item.item_type === "folder";
  const canDownload = !activeSharedBucket || activeSharedBucket.permission !== "view";
  if (isFolder) addAction("Open folder", {action:"open"});
  if (canDownload) addAction(isFolder ? "Download folder contents" : "Download file", {action:"download",separator:true});
  if (!activeSharedBucket) addAction("Appearance & tags", {action:"settings",separator:true});
  if (isFolder) {
    addSubmenu("Organize folder", ["Rename folder","Move folder","Copy folder","Duplicate folder","Add to favourites","Change colour","Add tag","Sort contents","Compress folder"]);
    addSubmenu("Share & publish folder", ["Share folder","Manage shared access","Copy folder link","Publish folder","Unpublish folder","Set password","Manage public listing","Stop sharing"]);
    addSubmenu("Folder insights", ["Folder overview","Total size","Number of files","Number of subfolders","Activity history","Last modified","Storage breakdown"]);
    addSubmenu("Folder permissions", ["View folder permissions","Edit folder permissions","Manage collaborators","Restrict downloads","Set expiration","Password protection","Audit activity"]);
    addSubmenu("Folder management", ["Select folder contents","Refresh contents","Move to trash","Restore folder","Folder properties"]);
    addSubmenu("Advanced folder options", ["Copy folder path","Copy folder ID","Export folder manifest","Create folder shortcut","Automations","Integrations"]);
  } else {
    addSubmenu("File actions", [
      {label:"Rename file", action:"rename"},
      {label:"Move file", action:"move"},
      {label:"Copy file", action:"copy_to_computer"},
      {label:"Duplicate",entries:[
        {label:"Duplicate in position",action:"duplicate_in_position"},
        {label:"Copy to clip-board",action:"copy_to_clipboard"}
      ]},
      "Add to collection",
      {label:"Pin",entries:["Pin to favourites","Pin to top"]},
      "Compress file",
      {label:"Convert to",entries:[{label:"PDF (.pdf)",action:"convert_pdf"},{label:"Word document (.docx)",action:"convert_docx"},{label:"Plain text (.txt)",action:"convert_txt"},"PNG image (.png)","JPEG image (.jpg)"]}
    ]);
    addSubmenu("Share this file", ["Share file","Copy file link","Publish file","Unpublish file","Set link access","Stop sharing"]);
    addSubmenu("File information", ["File details","File size & type","Created date","Last modified","Version history","Download statistics","Activity history"]);
    addSubmenu("File access & security", ["View file permissions","Edit file permissions","Manage access","Restrict downloads","Set expiration","Password protection","Audit activity"]);
    addSubmenu("File management", ["Open preview","Move to trash","Restore file","File properties"]);
    addSubmenu("Advanced file options", ["Copy file path","Copy file ID","Export metadata","Create file shortcut","Automations","Integrations"]);
  }
  if (!activeSharedBucket) addAction("Delete item", {action:"delete",separator:true,danger:true});
  document.body.append(menu);
  itemContextMenu = menu;
  const rect = anchor?.getBoundingClientRect();
  const x = Number.isFinite(point?.x) ? point.x : (rect?.left || 0);
  const y = Number.isFinite(point?.y) ? point.y : (rect?.bottom || 0);
  const bounds = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - bounds.width - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - bounds.height - 8)) + "px";
  menu.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
}
document.addEventListener("pointerdown", event => {
  if (!itemContextMenu) return;
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  const insideMenu = itemContextMenu.contains(event.target) ||
    path.some(node => node instanceof Element && node.classList?.contains("item-context-submenu"));
  if (!insideMenu) closeItemContextMenu();
}, true);
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeItemContextMenu();
});
window.addEventListener("resize", closeItemContextMenu);
window.addEventListener("scroll", closeItemContextMenu, true);
function buildForkWorkspace(fork,data) {
  const rootId="fork-root-"+fork.id;
  const virtualItems=[{id:rootId,parent_id:null,name:data.bucketName||fork.bucketName||"Forked bucket",item_type:"folder",folder_color:fork.folderColor||"#4b9b76"}];
  const entries=Array.isArray(data.entries)?data.entries:[];
  const folderIds=new Map([[data.sourceBucketId||"",rootId]]);
  const folders=entries.filter(value=>value.type==="folder").sort((a,b)=>a.path.split("/").length-b.path.split("/").length||a.path.localeCompare(b.path));
  for(const entry of folders) {
    const parentId=folderIds.get(entry.parentSourceId);
    if(!parentId)continue;
    const id=rootId+"/folder/"+(entry.sourceId||encodeURIComponent(entry.path));
    folderIds.set(entry.sourceId,id);
    virtualItems.push({id,parent_id:parentId,name:entry.path.split("/").pop(),item_type:"folder",folder_color:fork.folderColor||"#4b9b76"});
  }
  for(const entry of entries.filter(value=>value.type==="file")) {
    const parentId=folderIds.get(entry.parentSourceId);
    if(parentId)virtualItems.push({id:rootId+"/file/"+(entry.sourceId||encodeURIComponent(entry.path)),parent_id:parentId,name:entry.path.split("/").pop(),item_type:"file",forkedUrl:entry.url||"",forkedPath:entry.path});
  }
  return {rootId,virtualItems,name:data.bucketName||fork.bucketName||"Forked bucket"};
}
function saveForkWorkspace(fork,data) {
  try{localStorage.setItem("coolanas-fork-cache:"+user.id+":"+fork.id,JSON.stringify({savedAt:Date.now(),data}));}catch{}
}
async function syncForkWorkspace(fork,rootId) {
  try {
    const {data,error}=await supabase.functions.invoke(shopFunction,{body:{action:"fork_open",forkId:fork.id}});
    if(error||data?.error)throw new Error(data?.error||error?.message||"Could not sync fork.");
    saveForkWorkspace(fork,data);
    const built=buildForkWorkspace(fork,data);
    if(activeSharedBucket?.isFork&&activeSharedBucket.id===rootId) {
      const folder=currentFolderId;items=built.virtualItems;
      currentFolderId=items.some(item=>item.id===folder)?folder:rootId;renderItems();
    }
  }catch(error){console.warn("Fork background sync failed:",error.message);}
}
function openForkedBucket(fork,trigger) {
  const key="coolanas-fork-cache:"+user.id+":"+fork.id;let cached=null;
  try{cached=JSON.parse(localStorage.getItem(key)||"null");}catch{}
  const cachedData=cached?.data&&Array.isArray(cached.data.entries)?cached.data:null;
  const built=buildForkWorkspace(fork,cachedData||{bucketName:fork.bucketName,entries:[]});
  activeSharedBucket={id:built.rootId,name:built.name,ownerUsername:fork.ownerUsername||"Unknown creator",permission:"view_download",isFork:true,forkId:fork.id};
  sharedReturnView="my-stuff";setBucketView("my-stuff");items=built.virtualItems;
  currentFolderId=built.rootId;searchQuery="";clearSelection();renderItems();
  if(trigger)trigger.blur();
  // Network sync is deliberately passive: the workspace opens from cache (or
  // an immediate shell on first open), then fresh folder metadata and URLs land.
  void syncForkWorkspace(fork,built.rootId);
}
async function openSharedBucket(bucket) {
  sharedReturnView = activeBucketView === "pairs" ? "pairs" : activeBucketView;
  activeSharedBucket = {
    id: bucket.id,
    name: bucket.name,
    ownerUsername: bucket.ownerUsername || "Coolanas user",
    permission: bucket.permission || "view_download"
  };
  setBucketView("my-stuff");
  currentFolderId = bucket.id;
  searchQuery = "";
  clearSelection();
  const cachedItems = sharedFolderCache[bucket.id]?.items;
  items = Array.isArray(cachedItems) ? cachedItems : [];
  renderItems();
  try {
    const result = await filesAction("shared_bucket_open", {bucketId: bucket.id});
    const nextItems = result.items || [];
    activeSharedBucket.permission = result.permission || activeSharedBucket.permission;
    if (JSON.stringify(nextItems) !== JSON.stringify(items)) {
      items = nextItems;
      renderItems();
    }
    sharedFolderCache[bucket.id] = {items: nextItems, savedAt: Date.now()};
    writeWorkspaceCache();
  } catch (error) {
    if (!cachedItems?.length)
      document.getElementById("shared-buckets-feedback").textContent =
          error.message || "Could not open shared bucket.";
  }
}
document.getElementById("back-folder").addEventListener("click", () => {
  if (activeSharedBucket && currentFolderId === activeSharedBucket.id) {
    const returnView=activeSharedBucket.isFork?"my-stuff":(sharedReturnView||"pairs");
    activeSharedBucket=null;items=ownedItems;currentFolderId=exhibitionRootId;
    setBucketView(returnView);
    if(returnView==="my-stuff")void refreshForkedShopBuckets();
  } else {
    currentFolderId=items.find(item=>item.id===currentFolderId)?.parent_id||activeSharedBucket?.id||null;
  }
  clearSelection();renderItems();
});
const addWrap = document.createElement("div");
addWrap.className = "add-wrap";
addWrap.innerHTML =
    "<button class=\"add-button\" id=\"add-toggle\" type=\"button\" aria-label=\"Add files or folders\" aria-expanded=\"false\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><path d=\"M12 5v14M5 12h14\"/></svg></button><div class=\"add-menu\" id=\"add-menu\" hidden><button class=\"add-option\" id=\"upload-option\" type=\"button\">Upload files</button><button class=\"add-option\" id=\"upload-folder-option\" type=\"button\">Upload folder</button><button class=\"add-option\" type=\"button\" id=\"new-folder-option\">New folder</button></div>";

function formatStorage(bytes) {
  if (!bytes) return "0 MB";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return value.toFixed(index === 0 ? 0 : 2) + " " + units[index];
}
async function refreshSharedBuckets({force = false, cacheOnly = false, silent = false} = {}) {
  const grid = document.getElementById("shared-buckets-list");
  const ownerGrid = document.getElementById("shared-by-you-list");
  const ownerTitle = document.getElementById("shared-by-you-title");
  try {
    const cached = readWorkspaceCache();
    const hasCachedShares = cached && cached.rootId === exhibitionRootId &&
        Array.isArray(cached.sharedBuckets) && Array.isArray(cached.sharedByYou);
    const result = cacheOnly && hasCachedShares ?
        {buckets: cached.sharedBuckets, sharedByYou: cached.sharedByYou} :
        !force && hasCachedShares && Date.now() - Number(cached.metadataSavedAt || 0) < workspaceCacheMaxAge ?
            {buckets: cached.sharedBuckets, sharedByYou: cached.sharedByYou} :
            cacheOnly ? {buckets: sharedBucketRecords, sharedByYou: sharedByYouRecords} :
            await filesAction("shared_buckets_list");
    if (!cacheOnly && (!hasCachedShares || force ||
        Date.now() - Number(cached?.metadataSavedAt || 0) >= workspaceCacheMaxAge))
      metadataCacheTimestamp = Date.now();
    sharedBucketRecords = result.buckets || [];
    sharedByYouRecords = result.sharedByYou || [];
    const sharedByYou = sharedByYouRecords;
    const signature = JSON.stringify({received: sharedBucketRecords, owned: sharedByYou});
    if (signature === renderedSharedBucketsSignature) return;
    renderedSharedBucketsSignature = signature;
    grid.replaceChildren();
    ownerGrid.replaceChildren();
    if (!sharedBucketRecords.length) {
      const empty = document.createElement("p");
      empty.className = "shared-bucket-empty";
      empty.textContent = "No buckets shared with you yet";
      grid.append(empty);
    }
    for (const bucket of sharedBucketRecords) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "shared-bucket-card";
      const icon = document.createElement("span");
      icon.innerHTML = bucketSvg;
      const svg = icon.firstElementChild;
      if (bucket.folder_color) svg.style.color = bucket.folder_color;
      const name = document.createElement("span");
      name.className = "shared-bucket-name";
      name.textContent = bucket.name;
      const owner = document.createElement("span");
      owner.className = "shared-bucket-owner";
      owner.textContent = "Shared by " + bucket.ownerUsername;
      card.append(svg, name, owner);
      card.addEventListener("click", () => openSharedBucket(bucket));
      grid.append(card);
    }
    ownerTitle.hidden = !sharedByYou.length;
    if (!sharedByYou.length) {
      const empty = document.createElement("p");
      empty.className = "shared-bucket-empty";
      empty.textContent = "You have not shared any buckets yet";
      ownerGrid.append(empty);
    }
    for (const bucket of sharedByYou) {
      const card = document.createElement("div");
      card.className = "shared-bucket-card-owner";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "shared-bucket-card-open";
      const icon = document.createElement("span");
      icon.innerHTML = bucketSvg;
      const svg = icon.firstElementChild;
      if (bucket.folder_color) svg.style.color = bucket.folder_color;
      const name = document.createElement("span");
      name.className = "shared-bucket-name";
      name.textContent = bucket.name;
      const status = document.createElement("span");
      status.className = "shared-bucket-owner-status";
      status.textContent = "You shared this";
      open.append(svg, name, status);
      open.addEventListener("click", () => { setBucketView("my-stuff"); openFolder(bucket.id); });
      const wrap = document.createElement("div");
      wrap.className = "shared-bucket-manage-wrap";
      const manage = document.createElement("button");
      manage.type = "button";
      manage.className = "shared-bucket-manage";
      manage.setAttribute("aria-label", "Manage sharing for " + bucket.name);
      manage.title = "Manage sharing";
      const menu = document.createElement("div");
      menu.className = "shared-bucket-menu";
      menu.hidden = true;
      manage.addEventListener("click", event => {
        event.stopPropagation();
        document.querySelectorAll(".shared-bucket-menu").forEach(other => {
          if (other !== menu) other.hidden = true;
        });
        menu.hidden = !menu.hidden;
      });
      const revoke = document.createElement("button");
      revoke.type = "button";
      revoke.textContent = "Revoke access";
      revoke.addEventListener("click", event => {
        event.stopPropagation();
        menu.hidden = true;
        openBucketSharePanel(bucket, "revoke");
      });

      const permission = document.createElement("button");
      permission.type = "button";
      permission.textContent = "Change permission";
      permission.addEventListener("click", event => {
        event.stopPropagation();
        menu.hidden = true;
        openBucketSharePanel(bucket, "permission");
      });

      menu.append(revoke, permission);
      wrap.append(manage, menu);
      card.append(open, wrap);
      ownerGrid.append(card);
    }
  } catch (error) {
    if (!silent && !sharedBucketRecords.length) {
      grid.replaceChildren();
      ownerGrid.replaceChildren();
      ownerTitle.hidden = true;
      const empty = document.createElement("p");
      empty.className = "shared-bucket-empty";
      empty.textContent = "Could not load shared buckets.";
      grid.append(empty);
    }
    if (!silent) document.getElementById("shared-buckets-feedback").textContent = error.message || "";
  }
}
// Share buckets and manage invitations.
const sharePanel = document.getElementById("bucket-share-panel");
const shareSearch = document.getElementById("bucket-share-search");
const shareUsers = document.getElementById("bucket-share-users");
const shareConfirmOverlay = document.getElementById("share-confirm-overlay");
let shareUserRecords = [], shareConfirmTarget = null, sharePanelMode = "share";
function closeBucketSharePanel() {
  sharePanel.hidden = true;
  currentShareBucket = null;
  shareSearch.value = "";
  shareUsers.replaceChildren();
  shareSearch.hidden = false;
  shareUsers.hidden = false;
  sharePanelMode = "share";
  document.getElementById("bucket-share-title").textContent = "Share bucket";
}
function renderShareUsers() {
  const query = shareSearch.value.trim().toLocaleLowerCase();
  const matches = shareUserRecords.filter(
      entry => String(entry.username || "").toLocaleLowerCase().includes(query));
  shareUsers.replaceChildren();
  if (!matches.length) {
    const empty = document.createElement("li");
    empty.className = "shared-bucket-empty";
    empty.textContent = query ? "No matching users." : "No other registered users found.";
    shareUsers.append(empty);
    return;
  }
  for (const entry of matches) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "share-user-choice";
    const name = document.createElement("span");
    name.className = "share-user-name";
    name.textContent = entry.username;
    button.append(name);
    button.addEventListener("click", () => openShareConfirmation(entry));
    li.append(button);
    shareUsers.append(li);
  }
}
async function refreshBucketShareAccess() {
  const accessList = document.getElementById("bucket-share-access-list");
  if (!currentShareBucket) return;
  try {
    const result = await filesAction("bucket_share_owner_list", {bucketId: currentShareBucket.id});
    accessList.replaceChildren();
    const entries = [...(result.shares || []), ...(result.invitations || [])];
    if (!entries.length) {
      const empty = document.createElement("li");
      empty.className = "shared-bucket-empty";
      empty.textContent = "Not shared with anyone yet.";
      accessList.append(empty);
    }
    for (const entry of entries) {
      const li = document.createElement("li");
      const text = document.createElement("span");
      text.className = "share-access-name";
      text.textContent = entry.username;
      const status = document.createElement("span");
      status.className = "share-access-status";
      status.textContent = entry.status === "pending" ?
          "Invitation pending" :
          (entry.permission === "view" ? "Can view only" : "Can view and download");

      text.append(status);
      if (entry.status === "accepted" && sharePanelMode === "permission") {
        const select = document.createElement("select");
        select.className = "share-permission-select";
        select.setAttribute("aria-label", "Permission for " + entry.username);
        const view = document.createElement("option");
        view.value = "view";
        view.textContent = "View only";
        const download = document.createElement("option");
        download.value = "view_download";
        download.textContent = "View and download";
        select.append(view, download);
        select.value = entry.permission || "view_download";
        select.addEventListener("change", async () => {
          select.disabled = true;
          try {
            await filesAction("bucket_share_permission_update", {
              bucketId: currentShareBucket.id,
              recipientId: entry.recipientId,
              permission: select.value
            });

            document.getElementById("bucket-share-feedback").textContent = "Permission updated.";
            await refreshBucketShareAccess();
            await refreshSharedBuckets();
          } catch (error) {
            document.getElementById("bucket-share-feedback").textContent =
                error.message || "Could not change permission.";
            select.disabled = false;
          }
        });
        li.append(text, select);
      } else if (sharePanelMode !== "permission") {
        const revoke = document.createElement("button");
        revoke.type = "button";
        revoke.className = "share-revoke";
        revoke.textContent = entry.status === "pending" ? "Cancel" : "Revoke access";
        revoke.addEventListener("click", async () => {
          if (!confirm(
                  (entry.status === "pending" ? "Cancel the invitation to " :
                                                "Revoke access for ") +
                  entry.username + "?"))
            return;
          revoke.disabled = true;
          try {
            await filesAction(
                "bucket_share_revoke",
                {bucketId: currentShareBucket.id, recipientId: entry.recipientId});
            await refreshBucketShareAccess();
            await refreshSharedBuckets();
            document.getElementById("bucket-share-feedback").textContent =
                "Sharing access updated.";
          } catch (error) {
            document.getElementById("bucket-share-feedback").textContent =
                error.message || "Could not revoke access.";
            revoke.disabled = false;
          }
        });
        li.append(text, revoke);
      } else {
        li.append(text);
      }
      accessList.append(li);
    }
  } catch (error) {
    accessList.replaceChildren();
    const empty = document.createElement("li");
    empty.className = "shared-bucket-empty";
    empty.textContent = error.message || "Could not load sharing settings.";
    accessList.append(empty);
  }
}
async function openBucketSharePanel(bucket, mode = "share") {
  currentShareBucket = bucket;
  sharePanelMode = mode;
  document.getElementById("bucket-share-name").textContent = bucket.name;
  document.getElementById("bucket-share-name").style.color = bucket.folder_color || "#555";
  document.getElementById("bucket-share-feedback").textContent = "";
  const titles = {
    share: "Share bucket",
    revoke: "Revoke bucket access",
    permission: "Change bucket permission"
  };
  document.getElementById("bucket-share-title").textContent = titles[mode] || titles.share;
  shareSearch.hidden = mode !== "share";
  shareUsers.hidden = mode !== "share";
  sharePanel.hidden = false;
  const accessList = document.getElementById("bucket-share-access-list");
  accessList.replaceChildren();
  if (mode === "share") {
    shareUsers.replaceChildren();
    const loading = document.createElement("li");
    loading.className = "shared-bucket-empty";
    loading.textContent = "Loading users…";
    shareUsers.append(loading);
    try {
      const result = await filesAction("bucket_share_users");
      shareUserRecords = result.users || [];
      renderShareUsers();
    } catch (error) {
      shareUsers.replaceChildren();
      const empty = document.createElement("li");
      empty.className = "shared-bucket-empty";
      empty.textContent = error.message || "Could not load users.";
      shareUsers.append(empty);
    }
  } else {
    shareUsers.replaceChildren();
  }
  await refreshBucketShareAccess();
}
function openShareConfirmation(entry) {
  if (!currentShareBucket) return;
  shareConfirmTarget = entry;
  const bucketSpan = document.createElement("span");
  bucketSpan.className = "share-confirm-bucket";
  bucketSpan.style.color = currentShareBucket.folder_color || "#2563eb";
  bucketSpan.textContent = currentShareBucket.name;
  const userSpan = document.createElement("span");
  userSpan.className = "share-confirm-user";
  userSpan.textContent = entry.username;
  const message = document.getElementById("share-confirm-message");
  message.replaceChildren(
      document.createTextNode("Are you sure you want to share “"), bucketSpan,
      document.createTextNode("” with “"), userSpan, document.createTextNode("”?"));

  shareConfirmOverlay.hidden = false;
}
document.getElementById("share-confirm-cancel").addEventListener("click", () => {
  shareConfirmOverlay.hidden = true;
  shareConfirmTarget = null;
});

shareConfirmOverlay.addEventListener("click", event => {
  if (event.target === shareConfirmOverlay) {
    shareConfirmOverlay.hidden = true;
    shareConfirmTarget = null;
  }
});
document.getElementById("share-confirm-submit").addEventListener("click", async () => {
  if (!currentShareBucket || !shareConfirmTarget) return;
  const button = document.getElementById("share-confirm-submit");
  button.disabled = true;
  try {
    await filesAction(
        "bucket_share_invite",
        {bucketId: currentShareBucket.id, recipientId: shareConfirmTarget.userId});
    document.getElementById("bucket-share-feedback").textContent =
        "Invitation sent to " + shareConfirmTarget.username + ".";
    shareConfirmOverlay.hidden = true;
    shareConfirmTarget = null;
    await refreshBucketShareAccess();
  } catch (error) {
    document.getElementById("bucket-share-feedback").textContent =
        error.message || "Could not send invitation.";
  } finally {
    button.disabled = false;
  }
});
document.getElementById("bucket-share-close").addEventListener("click", closeBucketSharePanel);
shareSearch.addEventListener("input", renderShareUsers);
document.addEventListener("click", event => {
  if (!sharePanel.hidden && !sharePanel.contains(event.target) &&
      !event.target.closest(".share-dot") && !shareConfirmOverlay.contains(event.target))
    closeBucketSharePanel();
});
// Load the current workspace contents.
async function refreshExhibitions({force = false, silent = false} = {}) {
  const cached = readWorkspaceCache();
  const previousSignature = JSON.stringify({
    exhibitions: exhibitionRecords, totalBytes: exhibitionTotalBytes,
    shared: sharedBucketRecords, sharedByYou: sharedByYouRecords
  });
  const cacheIsFresh = !force && cached && cached.rootId === exhibitionRootId &&
      Array.isArray(cached.exhibitions);
  if (cacheIsFresh) {
    exhibitionRecords = cached.exhibitions;
    exhibitionTotalBytes = Number(cached.totalBytes) || 0;
    sharedBucketRecords = Array.isArray(cached.sharedBuckets) ? cached.sharedBuckets : [];
    sharedByYouRecords = Array.isArray(cached.sharedByYou) ? cached.sharedByYou : [];
    metadataCacheTimestamp = Number(cached.metadataSavedAt) || 0;
    await refreshSharedBuckets({cacheOnly: true, silent});
  } else {
    const data = await filesAction("exhibitions_list");
    exhibitionRecords = data.exhibitions || [];
    exhibitionTotalBytes = Number(data.totalBytes) || 0;
    await refreshSharedBuckets({force: true, silent});
    workspaceCacheTimestamp = Date.now();
    metadataCacheTimestamp = workspaceCacheTimestamp;
  }
  const nextSignature = JSON.stringify({
    exhibitions: exhibitionRecords, totalBytes: exhibitionTotalBytes,
    shared: sharedBucketRecords, sharedByYou: sharedByYouRecords
  });
  writeWorkspaceCache();
  // Always resolve the storage heading, even when a silent refresh returns
  // the same empty result as the initial state.
  document.getElementById("bucket-title").textContent =
      "My Stuff • " + formatStorage(exhibitionTotalBytes);
  const atBucketLimit = exhibitionRecords.length >= 20;
  document.getElementById("exhibition-create-form").hidden = false;
  document.getElementById("exhibition-name").disabled = atBucketLimit;
  document.getElementById("exhibition-create-button").disabled = atBucketLimit;
  document.getElementById("exhibition-limit-note").hidden = !atBucketLimit;
  if (previousSignature !== nextSignature && !activeSharedBucket) renderItems();
}
let creatingBucket = false;
async function createBucketFromForm(event) {
  event.preventDefault();
  if (creatingBucket) return;
  const input = document.getElementById("exhibition-name");
  const error = document.getElementById("exhibition-error");
  const button = document.getElementById("exhibition-create-button");
  const name = input.value.trim();

  if (!name) {
    error.textContent = "Enter a name for this bucket.";
    input.focus();
    return;
  }
  error.textContent = "";
  creatingBucket = true;
  button.disabled = true;

  try {
    const result = await filesAction("create_exhibition", {name});
    if (!result?.item) throw new Error("The server did not return the new bucket.");
    upsertItem(result.item);
    input.value = "";
    await refreshExhibitions({force: true});
  } catch (err) {
    error.textContent = err.message || "Could not create bucket.";
  } finally {
    creatingBucket = false;
    const atBucketLimit = exhibitionRecords.length >= 20;
    input.disabled = atBucketLimit;
    button.disabled = atBucketLimit;
    document.getElementById("exhibition-limit-note").hidden = !atBucketLimit;
  }
}
const createBucketForm = document.getElementById("exhibition-create-form");
const createBucketButton = document.getElementById("exhibition-create-button");
createBucketForm.addEventListener("submit", createBucketFromForm);
createBucketButton.addEventListener("click", event => {
  // Handle the button's activation directly. Keyboard submission still uses
  // the form submit handler above.
  event.preventDefault();
  void createBucketFromForm(event);
});
const addToggle = addWrap.querySelector("#add-toggle");
const addMenu = addWrap.querySelector("#add-menu");
addToggle.addEventListener("click", event => {
  event.stopPropagation();
  addMenu.hidden = !addMenu.hidden;
  addToggle.setAttribute("aria-expanded", String(!addMenu.hidden));
});
document.addEventListener("click", event => {
  if (!event.target.closest(".add-wrap")) {
    addMenu.hidden = true;
    addToggle.setAttribute("aria-expanded", "false");
  }
});
addMenu.addEventListener("click", event => {
  const button = event.target.closest("#new-folder-option");
  if (!button) return;
  addMenu.hidden = true;
  addToggle.setAttribute("aria-expanded", "false");
  createFolderPrompt();
});
async function createFolderPrompt() {
  if (!currentFolderId || currentFolderId === exhibitionRootId || activeSharedBucket) return;
  const name = prompt("New folder name");
  if (!name || !name.trim()) return;
  try {
    const result =
        await filesAction("create_folder", {parentId: currentFolderId, name: name.trim()});
    upsertItem(result.item);
    renderItems();
  } catch (error) {
    alert(error.message);
  }
}
// Upload files and folders to Backblaze.
const retryableUploadStatuses = new Set([408, 429, 500, 502, 503, 504]);
function retryDelay(response, attempt) {
  const retryAfter = response.headers.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const requestedDelay =
        Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(requestedDelay) && requestedDelay > 0)
      return Math.min(requestedDelay, 30000);
  }
  return Math.min(1000 * 2 ** (attempt - 1) + Math.random() * 250, 15000);
}
async function waitForUploadRetry(delay, signal) {
  await new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Upload cancelled", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delay);
    signal?.addEventListener("abort", onAbort, {once:true});
  });
}
async function uploadToBackblaze(uploadUrl, contentType, file, signal) {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) throw new DOMException("Upload cancelled", "AbortError");
    let response;
    try {
      response = await fetch(uploadUrl, {
        method:"PUT",
        headers:{"Content-Type":contentType || "application/octet-stream"},
        body:file,
        signal,
        cache:"no-store",
        credentials:"omit",
        mode:"cors"
      });
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") throw error;
      if (attempt === maxAttempts) {
        throw new Error(
          "Could not connect to Backblaze after " + maxAttempts +
          " attempts. Check this device's connection and browser settings. (" +
          (error?.message || error?.name || "Network error") + ")");
      }
      await waitForUploadRetry(Math.min(1000 * 2 ** (attempt - 1), 12000), signal);
      continue;
    }
    if (response.ok) return;
    if (!retryableUploadStatuses.has(response.status) || attempt === maxAttempts) {
      if (response.status === 503)
        throw new Error("Backblaze is temporarily unavailable (HTTP 503). Please retry shortly.");
      if (response.status === 429)
        throw new Error("Backblaze is rate-limiting this upload (HTTP 429). Please retry shortly.");
      if (response.status === 403)
        throw new Error(
          "Backblaze denied this upload (HTTP 403). The signed request or bucket permissions need attention.");
      throw new Error("Backblaze rejected this file (HTTP " + response.status + ").");
    }
    await waitForUploadRetry(retryDelay(response, attempt), signal);
  }
  throw new Error("Upload failed. Please retry.");
}
async function saveFile(file, parentId, name = file.name, signal) {
  const created = await filesAction(
      "create_upload", {parentId, name, contentType: file.type || "application/octet-stream"});
  try {
    await uploadToBackblaze(created.uploadUrl, created.contentType, file, signal);
    await filesAction("finish_upload", {id: created.item.id});
    upsertItem(created.item);
  } catch (error) {
    try {
      await filesAction("delete", {id: created.item.id});
    } catch {
    }
    throw error;
  }
}
async function uploadEntries(entries, parentId = currentFolderId) {
  if (!parentId || parentId === exhibitionRootId) {
    alert("Open a bucket before adding files or folders.");
    return;
  }
  if (activeSharedBucket) {
    alert("Shared buckets are read-only.");
    return;
  }
  if (!entries.length) return;
  clearSelection();
  uploadTitle.textContent = "Uploading files";
  activeUploadController = new AbortController();
  uploadMinimised = false;
  uploadCancelled = false;
  uploadMini.hidden = true;
  let processed = 0, skipped = 0, completed = 0;
  const failed = [];
  const signal = activeUploadController.signal;
  setUploadProgress(0, entries.length, "Preparing " + entries.length + " item(s)…");
  const folderIds = new Map();
  try {
    const prepared = [];
    const plannedFolderFiles = new Set();
    for (let entryIndex = 0; entryIndex < entries.length; entryIndex++) {
      const entry = entries[entryIndex];
      if (signal.aborted) throw new DOMException("Upload cancelled", "AbortError");
      const displayName = entry.path || entry.file.name;
      if (entryIndex === 0 || (entryIndex + 1) % 5 === 0 || entryIndex + 1 === entries.length) {
        setUploadProgress(entryIndex, entries.length,
          "Preparing " + (entryIndex + 1) + " of " + entries.length + " · " + displayName);
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
      }
      const parts = (entry.path || entry.file.name).split("/").filter(Boolean);
      if (!parts.length) continue;
      let parent = parentId;
      for (let index = 0; index < parts.length - 1; index++) {
        const key = (parent || "root") + ":" + parts.slice(0, index + 1).join("/");
        if (!folderIds.has(key)) {
          let folder = items.find(
              item => item.item_type === "folder" && item.parent_id === parent &&
                  item.name === parts[index]);
          if (!folder) {
            setUploadProgress(entryIndex, entries.length,
                "Creating folder " + parts[index] + " · item " + (entryIndex + 1) + " of " + entries.length);
            const response = await filesAction(
                "create_folder", {parentId:parent,name:parts[index]});
            folder = response.item;
            upsertItem(folder);
          }
          folderIds.set(key, folder.id);
        }
        parent = folderIds.get(key);
      }
      const fileName = parts[parts.length - 1], isFolderImport = displayName.includes("/");
      const plannedKey = (parent || "root") + ":" + fileName;
      if (isFolderImport &&
          (items.some(item => item.item_type === "file" && item.parent_id === parent &&
              item.name === fileName) || plannedFolderFiles.has(plannedKey))) {
        skipped++;
        processed++;
        setUploadProgress(processed, entries.length, "Skipped existing file " + fileName);
        continue;
      }
      if (isFolderImport) plannedFolderFiles.add(plannedKey);
      prepared.push({file:entry.file,fileName,parentId:parent});
    }
    if (!prepared.length) {
      hideUploadProgress();
      if (skipped) alert(skipped + " existing file(s) skipped.");
      return;
    }

    let uploadCursor = 0;
    async function uploadWorker() {
      while (!signal.aborted) {
        const index = uploadCursor++;
        if (index >= prepared.length) return;
        const task = prepared[index];
        setUploadProgress(
            processed, entries.length,
            "Uploading " + (index + 1) + " of " + prepared.length + " · " + task.fileName);
        try {
          await saveFile(task.file, task.parentId, task.fileName, signal);
          completed++;
        } catch (error) {
          if (signal.aborted || error?.name === "AbortError") return;
          failed.push({name:task.fileName,error:error?.message || "Upload failed."});
        }
        processed++;
        setUploadProgress(
            processed, entries.length,
            failed.length ? completed + " uploaded · " + failed.length + " failed" :
              completed + " of " + prepared.length + " uploaded");
      }
    }
    await Promise.all(
        Array.from({length:Math.min(3,prepared.length)},()=>uploadWorker()));

    renderItems();
    if (currentFolderId !== exhibitionRootId) {
      refreshExhibitions().catch(
          error => console.warn("Storage usage refresh failed:", error.message));
    }
    if (signal.aborted) {
      alert(completed + " file(s) uploaded. The remaining files were cancelled.");
    } else if (failed.length) {
      const examples = failed.slice(0, 4)
          .map(item => item.name + ": " + item.error).join("\n");
      alert(completed + " of " + prepared.length + " file(s) uploaded. " + failed.length +
          " failed.\n\n" + examples +
          (failed.length > 4 ? "\nAnd " + (failed.length - 4) + " more." : "") +
          "\n\nSelect the failed files and retry.");
    } else {
      alert(completed + " file(s) uploaded successfully." +
          (skipped ? " " + skipped + " existing file(s) were skipped." : ""));
    }
  } catch (error) {
    if (error?.name === "AbortError" || signal.aborted) {
      alert(completed + " file(s) uploaded. The remaining files were cancelled.");
    } else {
      alert("Could not upload the files: " + (error?.message || error?.name || "Unknown upload error"));
    }
  } finally {
    hideUploadProgress();
  }
}
const picker = document.getElementById("file-picker");
const folderPicker = document.getElementById("folder-picker");
const uploadFilesOption = addWrap.querySelector("#upload-option");
const uploadFolderOption = addWrap.querySelector("#upload-folder-option");
uploadFilesOption?.addEventListener("click", event => {
  event.stopPropagation();
  addMenu.hidden = true;
  addToggle.setAttribute("aria-expanded", "false");
  if (!picker) {
    alert("The file picker is unavailable. Reload the page and try again.");
    return;
  }
  picker.click();
});
uploadFolderOption?.addEventListener("click", event => {
  event.stopPropagation();
  addMenu.hidden = true;
  addToggle.setAttribute("aria-expanded", "false");
  if (!folderPicker) {
    alert("The folder picker is unavailable. Reload the page and try again.");
    return;
  }
  folderPicker.click();
});
picker.addEventListener("change", async () => {
  addMenu.hidden = true;
  addToggle.setAttribute("aria-expanded", "false");
  if (activeSharedBucket) {
    picker.value = "";
    alert("Shared buckets are read-only.");
    return;
  }
  const entries = [...picker.files].map(file => ({file, path: file.name}));
  await uploadEntries(entries, currentFolderId);
  picker.value = "";
});
folderPicker.addEventListener("change", async () => {
  addMenu.hidden = true;
  addToggle.setAttribute("aria-expanded", "false");
  if (activeSharedBucket) {
    folderPicker.value = "";
    alert("Shared buckets are read-only.");
    return;
  }
  const entries =
      [...folderPicker.files].map(file => ({file, path: file.webkitRelativePath || file.name}));
  await uploadEntries(entries, currentFolderId);
  folderPicker.value = "";
});
async function readDirectoryEntry(entry, path, output) {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    output.push({file, path: path + entry.name});
    return;
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    while (true) {
      const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await readDirectoryEntry(child, path + entry.name + "/", output);
    }
  }
}
async function extractDroppedEntries(dataTransfer) {
  const output = [];
  const items = [...(dataTransfer.items || [])].filter(item => item.kind === "file");
  const entries = items.map(item => item.webkitGetAsEntry?.()).filter(Boolean);
  if (entries.length) {
    for (const entry of entries) await readDirectoryEntry(entry, "", output);
  } else {
    for (const file of [...(dataTransfer.files || [])]) output.push({file, path: file.name});
  }
  return output;
}
async function handleExternalDrop(dataTransfer, targetParentId = currentFolderId) {
  if (activeSharedBucket) return;
  try {
    const entries = await extractDroppedEntries(dataTransfer);
    await uploadEntries(entries, targetParentId);
  } catch (error) {
    alert("Could not read the dropped files: " + error.message);
  }
}
document.addEventListener("dragenter", event => {
  if (internalDragIds.length) return;
  if (event.dataTransfer?.types?.includes("Files")) {
    externalDragDepth++;
    // The My Stuff overview is not a drop target. Keep the hint hidden so
    // the browser displays its native prohibited (X) cursor instead.
    if (exhibitionRootId && currentFolderId === exhibitionRootId) {
      dropHint.hidden = true;
      event.dataTransfer.dropEffect = "none";
    }
  }
});
document.addEventListener("dragover", event => {
  if (internalDragIds.length) return;
  if (event.dataTransfer?.types?.includes("Files")) {
    if (exhibitionRootId && currentFolderId === exhibitionRootId) {
      event.dataTransfer.dropEffect = "none";
      dropHint.hidden = true;
      event.preventDefault();
      return;
    }
    // File drops are accepted only while viewing a bucket's contents.
    event.preventDefault();
  }
});
document.addEventListener("dragleave", event => {
  if (internalDragIds.length) return;
  if (event.dataTransfer?.types?.includes("Files")) {
    externalDragDepth = Math.max(0, externalDragDepth - 1);
    if (externalDragDepth === 0) dropHint.hidden = true;
  }
});
document.addEventListener("drop", async (event) => {
  if (internalDragIds.length) return;
  if (event.dataTransfer?.types?.includes("Files")) {
    event.preventDefault();
    externalDragDepth = 0;
    dropHint.hidden = true;
    if (exhibitionRootId && currentFolderId === exhibitionRootId) {
      event.dataTransfer.dropEffect = "none";
      return;
    }
    if (event.target.closest(".file-card")) return;
    await handleExternalDrop(event.dataTransfer, currentFolderId);
  }
});
// Move, reorder, preview, and download items.
async function topLevelIds(ids) {
  const selected = new Set(ids);
  return ids.filter(id => {
    let parent = items.find(item => item.id === id)?.parent_id;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = items.find(item => item.id === parent)?.parent_id || null;
    }
    return true;
  });
}
let internalFileClipboard = null;
let fileClipboardNoticeTimer = null;
function showFileClipboardNotice(message) {
  let notice = document.getElementById("file-clipboard-notice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "file-clipboard-notice";
    notice.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:11000;padding:10px 16px;border-radius:9px;background:#252525;color:#fff;box-shadow:0 6px 22px rgba(0,0,0,.2);font:14px/1.4 inherit;max-width:calc(100vw - 32px);text-align:center;";
    document.body.append(notice);
  }
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(fileClipboardNoticeTimer);
  fileClipboardNoticeTimer = setTimeout(() => { notice.hidden = true; }, 3200);
}
async function pasteInternalFileClipboard() {
  if (!internalFileClipboard) return;
  if (activeSharedBucket) {
    showFileClipboardNotice("This shared folder is read-only.");
    return;
  }
  if (!currentFolderId || currentFolderId === exhibitionRootId) {
    showFileClipboardNotice("Open a bucket or folder before pasting.");
    return;
  }
  const source = internalFileClipboard;
  const destination = items.find(entry => entry.id === currentFolderId);
  if (!destination || destination.item_type !== "folder") {
    showFileClipboardNotice("Select a valid destination folder first.");
    return;
  }
  // Insert a temporary card immediately so paste feels instant while the
  // backend copies the actual object and creates its permanent record.
  const extensionIndex = source.name.lastIndexOf(".");
  const baseName = extensionIndex > 0 ? source.name.slice(0, extensionIndex) : source.name;
  const extension = extensionIndex > 0 ? source.name.slice(extensionIndex) : "";
  const siblings = items.filter(entry => entry.parent_id === currentFolderId);
  const existing = new Set(siblings.map(entry => String(entry.name).toLocaleLowerCase()));
  let optimisticName = "";
  for (let suffix = 2; suffix < 100000; suffix++) {
    const candidate = baseName + " (" + suffix + ")" + extension;
    if (!existing.has(candidate.toLocaleLowerCase())) { optimisticName = candidate; break; }
  }
  const tempId = "pending-copy-" + crypto.randomUUID();
  const optimisticItem = {
    id:tempId, parent_id:currentFolderId, name:optimisticName || ("Copying " + source.name),
    item_type:"file", storage_path:source.storage_path, sort_order:Math.max(
      0,...siblings.map(entry=>Number(entry.sort_order)||0)
    )+10, folder_color:source.folder_color ?? null, tag:source.tag ?? null,
    _pendingCopy:true
  };
  upsertItem(optimisticItem);
  renderItems();
  showFileClipboardNotice("Pasting “" + source.name + "”…");
  try {
    const response = await filesAction("copy_file", {
      id:source.id,
      targetParentId:currentFolderId
    });
    if (!response?.item) throw new Error("The copied file was not returned.");
    items = items.filter(entry => entry.id !== tempId);
    upsertItem(response.item);
    renderItems();
    showFileClipboardNotice("Pasted “" + response.item.name + "” into " + destination.name + ".");
  } catch (error) {
    items = items.filter(entry => entry.id !== tempId);
    renderItems();
    showFileClipboardNotice("Could not paste file: " + (error.message || "Unknown error."));
  }
}
document.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  if (event.key.toLowerCase() !== "v" || !internalFileClipboard) return;
  const target = event.target;
  if (target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  event.preventDefault();
  void pasteInternalFileClipboard();
});
async function moveItems(ids, targetParentId) {
  const roots = (await topLevelIds(ids))
    .filter(id => items.find(entry => entry.id === id)?.parent_id !== targetParentId);
  if (!roots.length) return;

  // A move changes both database parent links and Backblaze object paths.
  // Run it immediately rather than queueing it as a metadata mutation; otherwise
  // a later background sync can fail and restore the old parent in the UI.
  const response = await filesAction("move", {ids: roots, targetParentId: targetParentId ?? null});
  if (!response?.success) throw new Error("The file service did not confirm the move.");

  let nextSortOrder = Math.max(
    0,
    ...items.filter(item => item.parent_id === targetParentId)
      .map(item => Number(item.sort_order) || 0)
  );
  for (const id of roots) {
    const item = items.find(entry => entry.id === id);
    if (item) {
      item.parent_id = targetParentId ?? null;
      item.sort_order = nextSortOrder += 10;
    }
  }
  clearSelection();
  renderItems();
  if (exhibitionRootId) {
    refreshExhibitions().catch(error =>
      console.warn("Storage usage refresh failed:", error.message));
  }
}
async function reorderBefore(ids, targetId) {
  const target = items.find(item => item.id === targetId);
  if (!target) return;
  const parentId = target.parent_id;
  const ordered = items.filter(item => item.parent_id === parentId)
                      .sort(
                          (a, b) => (Number(a.sort_order || 0) - Number(b.sort_order || 0)) ||
                              a.name.localeCompare(b.name));
  const moving = await topLevelIds(ids);
  if (!moving.length ||
      moving.some(id => items.find(item => item.id === id)?.parent_id !== parentId)) {
    return;
  }
  const remaining = ordered.filter(item => !moving.includes(item.id));
  const insertAt = remaining.findIndex(item => item.id === targetId);
  remaining.splice(
      Math.max(0, insertAt), 0,
      ...moving.map(id => items.find(item => item.id === id)).filter(Boolean));
  try {
    await filesAction("reorder", {ids: remaining.map(item => item.id), targetParentId: parentId});
    remaining.forEach((item, index) => {
      item.sort_order = (index + 1) * 10;
    });
    clearSelection();
    renderItems();
  } catch (error) {
    alert(error.message);
  }
}
let activeZipArchive = null;
let activeZipObjectUrl = null;
let activeZipItem = null;
let activeZipPath = "";

function clearZipObjectUrl() {
  if (activeZipObjectUrl) URL.revokeObjectURL(activeZipObjectUrl);
  activeZipObjectUrl = null;
}
function renderZipContents(path = "") {
  if (!activeZipArchive) return;
  activeZipPath = path;
  clearZipObjectUrl();
  viewerContent.replaceChildren();
  const shell = document.createElement("div");
  shell.className = "zip-browser";
  shell.style.cssText = "width:100%;height:100%;min-height:320px;display:flex;flex-direction:column;gap:12px;";
  const header = document.createElement("div");
  header.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--border-color,#ddd);";
  const back = document.createElement("button");
  back.type = "button";
  back.textContent = "← Back";
  back.disabled = !path;
  back.style.cssText = "border:1px solid #ddd;border-radius:9px;padding:7px 12px;background:var(--card-bg,#fff);color:inherit;cursor:pointer;";
  back.addEventListener("click", () => renderZipContents(path.includes("/") ? path.slice(0,path.lastIndexOf("/")) : ""));
  const crumb = document.createElement("strong");
  crumb.textContent = (activeZipItem?.name || "Archive") + (path ? " / " + path : "");
  crumb.style.cssText = "min-width:0;overflow-wrap:anywhere;";
  header.append(back,crumb);
  const list = document.createElement("div");
  list.style.cssText = "display:flex;flex-direction:column;gap:5px;overflow:auto;min-height:0;";
  const entries = new Map();
  const prefix = path ? path.replace(/\/$/,"") + "/" : "";
  Object.values(activeZipArchive.files).forEach(entry => {
    if (entry.name === path || !entry.name.startsWith(prefix)) return;
    const remainder = entry.name.slice(prefix.length);
    if (!remainder) return;
    const slash = remainder.indexOf("/");
    if (slash >= 0) {
      const folderName = remainder.slice(0,slash);
      if (!entries.has(folderName)) entries.set(folderName,{folder:true,name:folderName});
    } else if (remainder && remainder !== "__MACOSX" && !entry.dir) {
      entries.set(remainder,{folder:false,name:remainder,entry});
    }
  });
  const sorted = [...entries.values()].sort((a,b) => Number(b.folder)-Number(a.folder) || a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:"base"}));
  if (!sorted.length) {
    const empty = document.createElement("p");
    empty.textContent = "This folder is empty.";
    empty.style.cssText = "padding:20px;color:var(--muted,#888);text-align:center;";
    list.append(empty);
  }
  for (const item of sorted) {
    const row = document.createElement("button");
    row.type = "button";
    row.style.cssText = "display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:11px 13px;border:1px solid var(--border-color,#e5e5e5);border-radius:10px;background:var(--card-bg,#fff);color:inherit;cursor:pointer;";
    const glyph = document.createElement("span");
    glyph.textContent = item.folder ? "📁" : (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(item.name) ? "▧" : /\.pdf$/i.test(item.name) ? "PDF" : "▤");
    glyph.style.cssText = "width:30px;text-align:center;color:" + (item.folder ? "#d9ad00" : "var(--muted,#777)") + ";font-weight:700;";
    const name = document.createElement("span");
    name.textContent = item.name;
    name.style.cssText = "flex:1;min-width:0;overflow-wrap:anywhere;";
    const detail = document.createElement("span");
    detail.textContent = item.folder ? "Folder" : formatStorage(item.entry?._data?.uncompressedSize || 0);
    detail.style.cssText = "font-size:12px;color:var(--muted,#888);white-space:nowrap;";
    row.append(glyph,name,detail);
    row.addEventListener("click", async () => {
      if (item.folder) {
        renderZipContents(prefix + item.name);
        return;
      }
      const blob = await item.entry.async("blob");
      clearZipObjectUrl();
      activeZipObjectUrl = URL.createObjectURL(blob);
      viewerContent.replaceChildren();
      const previewable = /\.(png|jpe?g|gif|webp|avif|svg|bmp|pdf|txt|md|csv|json)$/i.test(item.name);
      if (previewable) {
        if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(item.name)) {
          const img = document.createElement("img"); img.alt = item.name; img.src = activeZipObjectUrl; viewerContent.append(img);
        } else if (/\.(txt|md|csv|json)$/i.test(item.name)) {
          const pre = document.createElement("pre"); pre.textContent = await blob.text(); pre.style.cssText = "white-space:pre-wrap;overflow:auto;text-align:left;width:100%;"; viewerContent.append(pre);
        } else {
          const frame = document.createElement("iframe"); frame.title = item.name; frame.src = activeZipObjectUrl; viewerContent.append(frame);
        }
      } else {
        const note = document.createElement("p"); note.textContent = "Preview is not available for this file type."; viewerContent.append(note);
      }
      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:center;padding:10px;";
      const download = document.createElement("a");
      download.href = activeZipObjectUrl;
      download.download = item.name.split("/").pop();
      download.textContent = "Download this file";
      download.style.cssText = "display:inline-block;padding:9px 14px;border-radius:9px;background:#2563eb;color:#fff;text-decoration:none;";
      const returnButton = document.createElement("button");
      returnButton.type = "button"; returnButton.textContent = "Back to archive";
      returnButton.style.cssText = "padding:9px 14px;border:1px solid #ddd;border-radius:9px;background:var(--card-bg,#fff);color:inherit;cursor:pointer;";
      returnButton.addEventListener("click", () => renderZipContents(path));
      actions.append(download,returnButton);
      viewerContent.append(actions);
    });
    list.append(row);
  }
  shell.append(header,list);
  viewerContent.append(shell);
}
async function openFile(item) {
  viewer.hidden = false;
  viewerTitle.textContent = item.name;
  viewerContent.textContent = "Loading preview…";
  const viewerDownload = document.getElementById("viewer-download");
  viewerDownload.hidden = true;
  viewerDownload.removeAttribute("href");
  viewerDownload.removeAttribute("download");
  if (item.forkedUrl) {
    viewerContent.replaceChildren();
    if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(item.name)) {
      const img=document.createElement("img");img.alt=item.name;img.src=item.forkedUrl;viewerContent.append(img);
    } else {
      const frame=document.createElement("iframe");frame.title=item.name;frame.src=item.forkedUrl;frame.referrerPolicy="no-referrer";viewerContent.append(frame);
    }
    viewerDownload.href=item.forkedUrl;viewerDownload.target="_blank";viewerDownload.rel="noopener";viewerDownload.hidden=false;
    return;
  }
  const downloadAllowed = !activeSharedBucket || activeSharedBucket.permission !== "view";
  try {
    if (/\\.zip$/i.test(item.name)) {
      if (!downloadAllowed) throw new Error("ZIP preview is unavailable for view-only shared files.");
      const result = await filesAction("download", {id:item.id});
      if (!result?.downloadUrl) throw new Error("Could not create a ZIP preview link.");
      const response = await fetch(result.downloadUrl);
      if (!response.ok) throw new Error("Could not load ZIP archive (" + response.status + ").");
      const imported = await import("https://esm.sh/jszip@3.10.1");
      const ZipConstructor = imported.default || imported;
      activeZipArchive = await ZipConstructor.loadAsync(await response.blob());
      activeZipItem = item;
      renderZipContents("");
      return;
    }
    // Keep file bytes on Backblaze. Fetching a signed URL as a Blob requires
    // B2 CORS to be configured for every browser origin; rendering the signed
    // inline URL directly avoids that cross-origin fetch entirely.
    const [previewResult, downloadResult] = await Promise.all([
      filesAction("file_preview", {id: item.id}),
      downloadAllowed ? filesAction("download", {id: item.id}) : Promise.resolve(null)
    ]);
    const previewUrl = previewResult?.downloadUrl;
    if (!previewUrl) throw new Error("Backblaze did not return a preview URL.");
    if (downloadResult?.downloadUrl) {
      viewerDownload.href = downloadResult.downloadUrl;
      viewerDownload.target = "_blank";
      viewerDownload.rel = "noopener";
      viewerDownload.removeAttribute("download");
      viewerDownload.hidden = false;
    }
    viewerContent.replaceChildren();
    if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(item.name)) {
      const img = document.createElement("img");
      img.alt = item.name;
      img.src = previewUrl;
      viewerContent.append(img);
    } else {
      const frame = document.createElement("iframe");
      frame.title = item.name;
      frame.src = /\.pdf(?:$|[?#])/i.test(item.name)
          ? previewUrl + (previewUrl.includes("#") ? "&" : "#") + "toolbar=0&navpanes=0"
          : previewUrl;
      frame.referrerPolicy = "no-referrer";
      viewerContent.append(frame);
    }
  } catch (error) {
    viewerContent.textContent = error.message || "Could not load this file from Backblaze.";
  }
}
function closeViewer() {
  viewer.hidden = true;
  clearZipObjectUrl();
  activeZipArchive = null;
  activeZipItem = null;
  activeZipPath = "";
  viewerContent.replaceChildren();
  const viewerDownload = document.getElementById("viewer-download");
  viewerDownload.hidden = true;
  viewerDownload.removeAttribute("href");
  viewerDownload.removeAttribute("download");
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  }
}
document.getElementById("viewer-close").addEventListener("click", closeViewer);
viewer.addEventListener("click", event => {
  if (event.target === viewer) closeViewer();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeNavPanels();
    closeBucketSharePanel();
    shareConfirmOverlay.hidden = true;
    clearSelection();
    closeCardSettings();
    closeDeleteConfirmation();
  }
});
// Paint the last known workspace immediately. Network checks happen silently
// in the background and only update the page when the data actually changes.
const startupCache = readWorkspaceCache();
const hasWorkspaceCache = Boolean(startupCache?.rootId);
if (hasWorkspaceCache) {
  exhibitionRootId = startupCache.rootId;
  currentFolderId = exhibitionRootId;
  items = Array.isArray(startupCache.items) ? startupCache.items : [];
  ownedItems = items;
  exhibitionRecords = Array.isArray(startupCache.exhibitions) ? startupCache.exhibitions : [];
  exhibitionTotalBytes = Number(startupCache.totalBytes) || 0;
  sharedBucketRecords = Array.isArray(startupCache.sharedBuckets) ? startupCache.sharedBuckets : [];
  sharedByYouRecords = Array.isArray(startupCache.sharedByYou) ? startupCache.sharedByYou : [];
  sharedFolderCache = startupCache.sharedFolderCache && typeof startupCache.sharedFolderCache === "object" ?
      startupCache.sharedFolderCache : {};
  workspaceCacheTimestamp = Number(startupCache.savedAt) || Date.now();
  metadataCacheTimestamp = Number(startupCache.metadataSavedAt) || 0;
  document.getElementById("bucket-title").textContent =
      "My Stuff • " + formatStorage(exhibitionTotalBytes);
  const atBucketLimit = exhibitionRecords.length >= 20;
  document.getElementById("exhibition-create-form").hidden = false;
  document.getElementById("exhibition-name").disabled = atBucketLimit;
  document.getElementById("exhibition-create-button").disabled = atBucketLimit;
  document.getElementById("exhibition-limit-note").hidden = !atBucketLimit;
  renderItems();
  void refreshSharedBuckets({cacheOnly: true, silent: true});
}
const migrationKey = "coolanas-prefix-migrated:" + user.id;
async function reconcileBucketWorkspace() {
  if (localStorage.getItem(migrationKey) !== "1") {
    try {
      await filesAction("migrate_prefix");
      localStorage.setItem(migrationKey, "1");
    } catch (error) {
      console.warn("Existing file prefix migration could not finish:", error.message);
    }
  }
  // Always resolve the authoritative exhibitions root before loading the
  // workspace. A stale cached root ID can leave the page showing storage usage
  // and Forked buckets while hiding every owned bucket.
  try {
    const accountStructure = await filesAction("ensure_structure");
    if (accountStructure?.exhibitionsId) {
      const nextRootId = accountStructure.exhibitionsId;
      if (exhibitionRootId !== nextRootId) {
        exhibitionRootId = nextRootId;
        currentFolderId = nextRootId;
      }
    }
  } catch (error) {
    console.warn("Your account folders could not be prepared:", error.message);
  }
  try {
    await loadItems({force: true});
    document.getElementById("exhibition-error").textContent = "";
  } catch (error) {
    console.error("Could not load the current bucket list:", error);
    document.getElementById("exhibition-error").textContent =
        "Could not load buckets: " + (error?.message || "Files service unavailable. Please retry.");
  }
  if (exhibitionRootId) {
    try {
      await refreshExhibitions({force: true});
    } catch (error) {
      console.warn("Bucket storage total could not be refreshed:", error.message);
      document.getElementById("bucket-title").textContent =
          "My Stuff • " + formatStorage(exhibitionTotalBytes);
    }
  } else {
    document.getElementById("bucket-title").textContent = "Bucket • Storage unavailable";
  }
  await flushPendingMutations().catch(error =>
    console.warn("Pending bucket changes could not be synced during startup:", error.message));
}
if (hasWorkspaceCache) {
  // A verified, account-scoped cache is already on screen. Never keep the
  // navigation overlay up while migrations or background freshness checks run.
  window.CoolanasLoading?.end(bucketsLoadingToken);
  void reconcileBucketWorkspace();
} else {
  await reconcileBucketWorkspace();
  window.CoolanasLoading?.end(bucketsLoadingToken);
}

async function checkForWorkspaceChanges() {
  // Mart must remain fully interactive: workspace polling must never rebuild
  // the file workspace while a Mart search/password field is being used.
  if (activeBucketView === "shop" || document.visibilityState !== "visible" || !exhibitionRootId) return;
  try {
    if (activeSharedBucket?.isFork) {
      return;
    } else if (activeSharedBucket) {
      const result = await filesAction("shared_bucket_open", {bucketId: activeSharedBucket.id});
      const nextItems = result.items || [];
      if (JSON.stringify(nextItems) !== JSON.stringify(items)) {
        items = nextItems;
        renderItems();
      }
      sharedFolderCache[activeSharedBucket.id] = {items: nextItems, savedAt: Date.now()};
    } else {
      const result = await filesAction("list");
      const nextItems = Array.isArray(result?.items) ? result.items : null;
      if (!nextItems) {
        throw new Error("The files service returned an invalid bucket list; keeping the last known workspace.");
      }
      // Keep the root ID aligned with the root row in this exact snapshot.
      const listedRoot = nextItems.find(item =>
        item.item_type === "folder" && item.parent_id == null && item.name === "exhibitions");
      if (listedRoot && listedRoot.id !== exhibitionRootId) {
        exhibitionRootId = listedRoot.id;
        currentFolderId = listedRoot.id;
      }
      if (!listedRoot && !nextItems.some(item => item.id === exhibitionRootId)) {
        throw new Error("The files service did not return the exhibitions root; keeping the last known workspace.");
      }
      if (JSON.stringify(nextItems) !== JSON.stringify(ownedItems)) {
        ownedItems = nextItems;
        items = ownedItems;
        renderItems();
      }
      workspaceCacheTimestamp = Date.now();
    }
    await refreshExhibitions({force: true, silent: true});
    writeWorkspaceCache();
  } catch (error) {
    console.warn("Background bucket check failed:", error.message);
  }
}
setInterval(() => {
  if (activeBucketView === "shop" || document.body.dataset.bucketView === "shop") return;
  void checkForWorkspaceChanges();
}, 30000);
supabase.channel("coolanas-bucket-workspace-" + user.id)
  .on("postgres_changes", {
    event:"*",schema:"public",table:"coolanas_files",
    filter:"owner_id=eq." + user.id
  }, () => {
    if (activeBucketView !== "shop" && document.body.dataset.bucketView !== "shop")
      void checkForWorkspaceChanges();
  })
  .subscribe(status => {
    if(status==="CHANNEL_ERROR"||status==="TIMED_OUT")
      console.warn("Bucket Realtime status:",status);
  });


// On desktop, consolidate navigation and account controls into a fixed
// top bar only after scrolling past the opening section.
const exhibitionsTopbar = document.querySelector(".site-topbar");
if (exhibitionsTopbar) {
  const updateExhibitionsTopbar = () => {
    const active = window.innerWidth >= 641 && window.scrollY > 80;
    exhibitionsTopbar.classList.toggle("is-scrolled", active);
    document.body.classList.toggle("site-nav-scrolled", active);
  };
  window.addEventListener("scroll", updateExhibitionsTopbar, {passive: true});
  window.addEventListener("resize", updateExhibitionsTopbar);
  updateExhibitionsTopbar();
}

