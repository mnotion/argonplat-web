// Account settings, status messages, and theme.
const settingsLoadingToken = window.CoolanasLoading?.begin("settings");
const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {supabase} = await import("./supabase-client.js");

const $ = id => document.getElementById(id);
const tierOptions = ["Key Stage 2", "Key Stage 3", "Key Stage 4", "Key Stage 5"];
const tierDropdown = document.querySelector(".tier-dropdown");
const tierValue = $("account-tier-value");
const tierStatus = $("tier-select-status");
let selectedTier = null;
for (const option of tierDropdown.querySelectorAll("[data-tier]")) {
  option.addEventListener("click", async () => {
    const tier = option.dataset.tier;
    if (!tierOptions.includes(tier) || !user || option.disabled) return;
    for (const button of tierDropdown.querySelectorAll("[data-tier]")) button.disabled = true;
    tierStatus.textContent = "Saving…";
    try {
      const {error} = await supabase.from("profiles").update({tier}).eq("id", user.id);
      if (error) throw error;
      selectedTier = tier;
      tierValue.textContent = tier;
      saveProfileSettingsCache();
      for (const button of tierDropdown.querySelectorAll("[data-tier]")) {
        button.classList.toggle("selected", button.dataset.tier === tier);
        button.setAttribute("aria-pressed", String(button.dataset.tier === tier));
      }
      tierStatus.textContent = "Saved";
      tierDropdown.open = false;
    } catch (error) {
      tierStatus.textContent = error.message || "Could not save tier. Try again.";
    } finally {
      for (const button of tierDropdown.querySelectorAll("[data-tier]")) button.disabled = false;
    }
  });
}
$("settings-signout").addEventListener("click", async () => {
  const button = $("settings-signout");
  button.disabled = true;
  button.textContent = "Signing out…";
  try {
    const {error} = await supabase.auth.signOut({scope: "local"});
    if (error) throw error;
    location.replace("/");
  } catch (error) {
    button.disabled = false;
    button.textContent = "Sign out";
    setStatus("account-status", error.message || "Could not sign out.", "error");
  }
});
function setStatus(id, message, type = "") {
  const el = $(id);
  el.textContent = message;
  el.className = "status" + (type ? " " + type : "");
}
// Appearance is controlled from Personalisation and shared across Coolanas pages.
function applyTheme(mode) {
  const dark = mode === "dark";
  document.documentElement.classList.toggle("dark-mode", dark);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("theme-switch").setAttribute("aria-checked", String(dark));
  $("theme-label").textContent = dark ? "On" : "Off";
}
applyTheme(window.CoolanasTheme?.get() || "light");
window.addEventListener("coolanas:themechange", event => applyTheme(event.detail?.mode || "light"));
$("theme-switch").addEventListener("click", () => {
  const next = document.documentElement.classList.contains("dark-mode") ? "light" : "dark";
  window.CoolanasTheme?.set(next);
  applyTheme(next);
});
window.addEventListener("storage", event => {
  if (event.key === "coolanas-theme") applyTheme(event.newValue === "dark" ? "dark" : "light");
});
for (const button of document.querySelectorAll(".topic"))
  button.addEventListener("click", () => {
    for (const b of document.querySelectorAll(".topic")) {
      const active = b === button;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    }
    for (const section of document.querySelectorAll(".section"))
      section.classList.toggle("active", section.id === "section-" + button.dataset.section);
  });
// Username and profile-picture actions.
async function profileAction(action, payload = {}) {
  const {data, error} =
      await supabase.functions.invoke("coolanas-files-b2", {body: {action, ...payload}});
  if (error) throw new Error(error.message || "Profile request failed.");
  if (data?.error) throw new Error(data.error);
  return data;
}
let user = null, googleAvatar = "", hasCustomPicture = false;
async function showPicture(url) {
  const img = $("profile-picture"), fallback = $("picture-fallback");
  $("remove-picture-row").hidden = !hasCustomPicture;
  if (!url) {
    img.onload = null;
    img.onerror = null;
    img.removeAttribute("src");
    img.hidden = true;
    fallback.hidden = false;
    return true;
  }
  img.hidden = false;
  fallback.hidden = true;
  const loaded = await new Promise(resolve => {
    let settled = false;
    const finish = success => {
      if (settled) return;
      settled = true;
      img.onload = null;
      img.onerror = null;
      resolve(success);
    };
    img.onload = () => finish(img.naturalWidth > 0);
    img.onerror = () => finish(false);
    img.src = url;
    if (img.complete) finish(img.naturalWidth > 0);
  });
  if (!loaded) {
    img.hidden = true;
    fallback.hidden = false;
  }
  return loaded;
}
async function refreshPicture() {
  const result = await profileAction("profile_picture_get");
  hasCustomPicture = Boolean(result.exists && result.url);
  const loaded = await showPicture(hasCustomPicture ? result.url : googleAvatar);
  saveProfileSettingsCache();
  if (hasCustomPicture && !loaded) {
    throw new Error("The picture was uploaded, but the image URL could not be loaded. The saved file may be inaccessible.");
  }
}
async function convertPicture(file) {
  if (file.size > 20 * 1024 * 1024) throw new Error("Choose an image smaller than 20 MB.");
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, {imageOrientation: "from-image"});
  } catch {
    throw new Error("This image format cannot be opened by this browser.");
  }
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (!side) throw new Error("This image has invalid dimensions.");
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(
        bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 512, 512);
    const blob = await new Promise(
        (resolve, reject) => canvas.toBlob(
            v => v ? resolve(v) : reject(new Error("Could not convert image.")), "image/png"));

    if (blob.size > 5 * 1024 * 1024) throw new Error("The converted image is larger than 5 MB.");
    return blob;
  } finally {
    bitmap.close?.();
  }
}
$("change-picture").addEventListener("click", () => $("picture-input").click());
$("picture-input").addEventListener("change", async () => {
  const file = $("picture-input").files?.[0];
  $("picture-input").value = "";
  if (!file) return;
  const button = $("change-picture");
  button.disabled = true;
  try {
    const png = await convertPicture(file);
    const uploadForm = new FormData();
    uploadForm.append("action", "profile_picture_upload");
    uploadForm.append("contentType", "image/png");
    uploadForm.append("file", png, "profile-picture.png");
    const {data: uploadResult, error: uploadError} =
        await supabase.functions.invoke("coolanas-files-b2", {body: uploadForm});
    if (uploadError) throw new Error(uploadError.message || "Profile picture upload failed.");
    if (uploadResult?.error) throw new Error(uploadResult.error);
    if (!uploadResult?.success || !uploadResult?.exists) {
      throw new Error("Storage did not confirm the profile picture upload.");
    }
    await refreshPicture();
    setStatus("account-status", "Profile picture updated.", "success");
  } catch (error) {
    setStatus("account-status", error.message || "Could not update profile picture.", "error");
  } finally {
    button.disabled = false;
  }
});
$("remove-picture").addEventListener("click", async () => {
  const button = $("remove-picture");
  button.disabled = true;
  try {
    await profileAction("profile_picture_delete");
    hasCustomPicture = false;
    showPicture(googleAvatar);
    saveProfileSettingsCache();
    setStatus("account-status", "Profile picture removed.", "success");
  } catch (error) {
    setStatus("account-status", error.message || "Could not remove profile picture.", "error");
  } finally {
    button.disabled = false;
  }
});
$("username-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = $("username").value;
  const length = Array.from(value).length;
  if (length < 4 || length > 100 || /\s/u.test(value) ||
      /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u.test(value)) {
    setStatus("username-status", "Use 4–100 characters, with no spaces or emojis.", "error");
    return;
  }
  const button = $("save-username");
  button.disabled = true;
  setStatus("username-status", "Saving username…");
  try {
    const result = await profileAction("username_update", {username: value});
    $("username").value = result.username;
    // Refresh Auth metadata/email after a username-password account changes its login name.
    await supabase.auth.refreshSession();
    saveProfileSettingsCache();
    setStatus("username-status", "Username updated.", "success");
  } catch (error) {
    const message = error.message || "Could not update username.";
    setStatus(
        "username-status",
        /duplicate|unique/i.test(message) ? "That username is already taken." : message, "error");
  } finally {
    button.disabled = false;
  }
});
const {data: {session}, error: sessionError} = await supabase.auth.getSession();
if (sessionError || !session?.user) {
  location.replace("/");
  throw new Error("Sign in required.");
}
// Paint cached account data immediately; remote refreshes happen in the background.
user = session.user;
googleAvatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || "";
const settingsCacheKey = "coolanas-settings-profile-v1:" + user.id;
function saveProfileSettingsCache() {
  if (!user) return;
  try {
    localStorage.setItem(settingsCacheKey, JSON.stringify({
      userId: user.id,
      username: $("username").value || "",
      tier: selectedTier,
      pictureUrl: hasCustomPicture ? $("profile-picture").src : ""
    }));
  } catch (error) {
    console.warn("Could not cache settings profile:", error);
  }
}
let cachedProfile = null;
try {
  cachedProfile = JSON.parse(localStorage.getItem(settingsCacheKey) || "null");
} catch {}
if (cachedProfile && cachedProfile.userId === user.id) {
  $("username").value = cachedProfile.username || "";
  selectedTier = tierOptions.includes(cachedProfile.tier) ? cachedProfile.tier : null;
  tierValue.textContent = selectedTier || "Not set";
  for (const button of tierDropdown.querySelectorAll("[data-tier]")) {
    button.classList.toggle("selected", button.dataset.tier === selectedTier);
    button.setAttribute("aria-pressed", String(button.dataset.tier === selectedTier));
  }
  hasCustomPicture = Boolean(cachedProfile.pictureUrl);
  showPicture(cachedProfile.pictureUrl || googleAvatar);
}
const cachedTheme = (() => {
  try { return localStorage.getItem("coolanas-theme:" + user.id) || localStorage.getItem("coolanas-theme"); }
  catch { return null; }
})();
if (cachedTheme) applyTheme(cachedTheme);
window.CoolanasLoading?.end(settingsLoadingToken);
void window.CoolanasTheme?.loadForSession(session).catch(error => console.warn("Appearance sync deferred:", error));

(async () => {
  const profileRequest = supabase.from("profiles").select("username, tier").eq("id", user.id).maybeSingle();
  const pictureRequest = refreshPicture();
  const [profileResult] = await Promise.allSettled([profileRequest, pictureRequest]);
  if (profileResult.status === "fulfilled") {
    const {data: profile, error: profileError} = profileResult.value;
    if (profileError) {
      setStatus("username-status", "Could not refresh your profile.", "error");
    } else {
      $("username").value = profile?.username || "";
      selectedTier = tierOptions.includes(profile?.tier) ? profile.tier : null;
      tierValue.textContent = selectedTier || "Not set";
      for (const button of tierDropdown.querySelectorAll("[data-tier]")) {
        button.classList.toggle("selected", button.dataset.tier === selectedTier);
        button.setAttribute("aria-pressed", String(button.dataset.tier === selectedTier));
      }
      try {
        localStorage.setItem(settingsCacheKey, JSON.stringify({
          userId: user.id,
          username: profile?.username || "",
          tier: selectedTier,
          pictureUrl: hasCustomPicture ? $("profile-picture").src : ""
        }));
      } catch {}
    }
  } else {
    setStatus("username-status", "Could not refresh your profile.", "error");
  }
  if (profileResult.status === "fulfilled" && profileResult.value.error) return;
  try {
    await pictureRequest;
    try {
      localStorage.setItem(settingsCacheKey, JSON.stringify({
        userId: user.id,
        username: $("username").value,
        tier: selectedTier,
        pictureUrl: hasCustomPicture ? $("profile-picture").src : ""
      }));
    } catch {}
  } catch (error) {
    setStatus("account-status", error.message || "Could not refresh profile picture.", "error");
  }
})().catch(error => console.warn("Background settings refresh failed:", error));
