const SUPABASE_URL = "https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const loginPageLoadingToken = window.CoolanasLoading?.begin("account");
const status = document.getElementById("login-status");
const modeToggle = document.getElementById("auth-mode-toggle");
const loginForm = document.getElementById("login-form");
const signupForm = document.getElementById("signup-form");
const loginButton = document.getElementById("login-submit");
const signupButton = document.getElementById("signup-submit");
const googleButton = document.getElementById("google-login");
const discordButton = document.getElementById("discord-login");

// Roll the "o" digit up by one with a small bounce once per second.
const counterReel = document.querySelector(".argon-counter-reel");
if (counterReel && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  let counterValue = 0;
  counterReel.addEventListener("transitionend", event => {
    if (event.propertyName !== "transform" || counterValue !== 10) return;
    counterReel.classList.add("is-resetting");
    counterReel.style.transform = "translateY(0)";
    counterValue = 0;
    void counterReel.offsetHeight;
    counterReel.classList.remove("is-resetting");
  });
  window.setInterval(() => {
    if (counterValue >= 10) return;
    counterValue += 1;
    counterReel.style.transform = `translateY(-${counterValue}em)`;
  }, 1000);
}
let supabase;
async function getClient() {
  if (!supabase) {
    const {createClient} = await import("https://esm.sh/@supabase/supabase-js@2.119.0");
    supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}
    });
  }
  return supabase;
}
function setStatus(message, type = "error") {
  status.hidden = !message;
  status.textContent = message;
  status.className = "status" + (type ? " " + type : "");
}
function validUsername(username) {
  const length = Array.from(username).length;
  return length >= 4 && length <= 100 && !/\s/u.test(username) &&
    !/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u.test(username);
}
async function usernameEmail(username) {
  const bytes = new TextEncoder().encode(username.toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,"0")).join("");
  return "u-" + hex + "@auth.coolanas.com";
}
function setBusy(button, busy, label) {
  button.disabled = busy;
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.textContent = label;
  } else if (button.dataset.originalLabel) {
    button.textContent = button.dataset.originalLabel;
    delete button.dataset.originalLabel;
  }
}
async function finishLogin(username, password) {
  const client = await getClient();
  const email = await usernameEmail(username);
  const {error} = await client.auth.signInWithPassword({email,password});
  if (error) throw error;
  location.replace("/dashboard/");
}
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const username = document.getElementById("login-username").value;
  const password = document.getElementById("login-password").value;
  if (!validUsername(username)) {
    setStatus("Enter a valid username (4–100 characters, no spaces or emojis).");
    return;
  }
  if (!password) {
    setStatus("Enter your password.");
    return;
  }
  setBusy(loginButton,true,"Logging in…");
  setStatus("Checking your account…","success");
  let redirecting = false;
  const loadingToken = window.CoolanasLoading?.begin("account");
  try {
    await finishLogin(username,password);
    redirecting = true;
  } catch (error) {
    setStatus(/invalid login credentials/i.test(error.message || "")
      ? "Incorrect username or password."
      : error.message || "Could not log in. Try again.");
  } finally {
    setBusy(loginButton,false);
    if (!redirecting) window.CoolanasLoading?.end(loadingToken);
  }
});
signupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const username = document.getElementById("signup-username").value;
  const password = document.getElementById("signup-password").value;
  if (!validUsername(username)) {
    setStatus("Usernames must be 4–100 characters, with no spaces or emojis.");
    return;
  }
  if (password.length < 6) {
    setStatus("Passwords must be at least 6 characters.");
    return;
  }
  setBusy(signupButton,true,"Creating account…");
  setStatus("Creating your Coolanas account…","success");
  let redirecting = false;
  const loadingToken = window.CoolanasLoading?.begin("account");
  try {
    const client = await getClient();
    const {data,error} = await client.functions.invoke("coolanas-auth", {
      body:{action:"signup",username,password}
    });
    if (error) {
      let detail = "";
      const context = error.context;
      if (context && typeof context.clone === "function") {
        const response = context.clone();
        try {
          const payload = await response.json();
          detail = payload?.error || payload?.message || "";
        } catch {
          try { detail = (await response.text()).trim(); } catch {}
        }
      }
      if (!detail && Number(context?.status) === 409)
        detail = "That username is already taken. Choose another username.";
      throw new Error(detail || data?.error || error.message || "Signup failed.");
    }
    if (data?.error) throw new Error(data.error);
    await finishLogin(username,password);
    redirecting = true;
  } catch (error) {
    const message = error.message || "Could not create your account.";
    setStatus(message);
  } finally {
    setBusy(signupButton,false);
    if (!redirecting) window.CoolanasLoading?.end(loadingToken);
  }
});
modeToggle.addEventListener("change", () => {
  setStatus("");
  const active = modeToggle.checked;
  document.getElementById(active ? "signup-username" : "login-username").focus();
});
const socialLoginButtons = [googleButton,discordButton];

async function startSocialLogin(button, provider, providerName) {
  socialLoginButtons.forEach(item => { item.disabled = true; });
  button.classList.add("is-loading");
  button.setAttribute("aria-busy","true");
  setStatus("");
  const loadingToken = window.CoolanasLoading?.begin("account");
  try {
    const client = await getClient();
    const options = {redirectTo:"https://argonplat.com/dashboard/"};
    if (provider === "google") options.queryParams = {prompt:"select_account"};
    if (provider === "discord") {
      // Discord accounts must remain separate Coolanas accounts. Do not send
      // the email scope: Supabase automatically links OAuth identities that
      // return the same verified email address.
      options.scopes = "identify";
      // Never let an already-authenticated local account carry into this flow.
      const {error: signOutError} = await client.auth.signOut({scope:"local"});
      if (signOutError) throw signOutError;
    }
    const {error} = await client.auth.signInWithOAuth({provider,options});
    if (error) throw error;
  } catch (error) {
    setStatus(error.message || providerName + " sign-in could not start.");
    socialLoginButtons.forEach(item => {
      item.disabled = false;
      item.classList.remove("is-loading");
      item.removeAttribute("aria-busy");
    });
    window.CoolanasLoading?.end(loadingToken);
  }
}

googleButton.addEventListener("click",() => startSocialLogin(googleButton,"google","Google"));
discordButton.addEventListener("click",() => startSocialLogin(discordButton,"discord","Discord"));

(async () => {
  let redirecting = false;
  try {
    const client = await getClient();
    const {data:{session},error} = await client.auth.getSession();
    if (error) throw error;
    if (session) {
      redirecting = true;
      location.replace("/dashboard/");
    }
  } catch (error) {
    setStatus(error.message || "Could not check your sign-in session.");
  } finally {
    if (!redirecting) window.CoolanasLoading?.end(loginPageLoadingToken);
  }
})();
