import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function validUsername(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const length = [...value].length;
  if (length < 4 || length > 100 || /\s/u.test(value)) return false;
  if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u.test(value)) return false;
  return true;
}

async function usernameEmail(username: string) {
  const bytes = new TextEncoder().encode(username);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return "u-" + hex + "@auth.coolanas.com";
}

const styles = [
  "adventurer", "adventurer-neutral", "avataaars", "avataaars-neutral",
  "big-ears", "big-ears-neutral", "big-smile", "bottts", "bottts-neutral",
  "croodles", "croodles-neutral", "fun-emoji", "lorelei", "lorelei-neutral",
  "micah", "miniavs", "notionists", "notionists-neutral", "open-peeps",
  "personas", "pixel-art", "pixel-art-neutral", "rings", "shapes", "thumbs"
];

const recentAttempts = new Map<string, { count: number; resetAt: number }>();
function allowedAttempt(ip: string) {
  const now = Date.now();
  const entry = recentAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    recentAttempts.set(ip, { count: 1, resetAt: now + 10 * 60_000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count++;
  return true;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowedAttempt(ip)) return json(429, { error: "Too many signup attempts. Try again later." });

  try {
    const body = await req.json();
    const username = body?.username;
    const password = body?.password;
    if (body?.action !== "signup") return json(400, { error: "Unsupported account action." });
    if (!validUsername(username)) {
      return json(400, { error: "Usernames must be 4–100 characters, with no spaces or emojis." });
    }
    if (typeof password !== "string" || password.length < 6) {
      return json(400, { error: "Passwords must be at least 6 characters." });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Account creation is not configured.");

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });

    // Exact comparison is intentional: "John" and "john" are separate usernames.
    const { data: existing, error: lookupError } = await admin
      .from("profiles").select("id").eq("username", username).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) return json(409, { error: "That username is already taken." });

    const email = await usernameEmail(username);
    const avatarStyle = crypto.getRandomValues(new Uint32Array(1))[0] % 100;
    const style = styles[avatarStyle % styles.length];
    const seed = "coolanas-" + avatarStyle + "-" +
      Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join("");
    const avatarUrl = "https://api.dicebear.com/9.x/" + style + "/svg?seed=" + encodeURIComponent(seed);

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        avatar_url: avatarUrl,
        avatar_style: avatarStyle,
        account_type: "coolanas_username"
      }
    });

    if (error) {
      if (/duplicate key|profiles_username_key|users_email_key|already been registered/i.test(error.message)) {
        return json(409, { error: "That username is already taken." });
      }
      console.error("Coolanas username signup failed:", error.message);
      return json(400, { error: "Could not create the account. Check the details and try again." });
    }

    if (!data.user) return json(500, { error: "Account creation did not return a user." });
    return json(200, { success: true });
  } catch (error) {
    console.error("Coolanas auth signup error:", error);
    return json(500, { error: "Account creation is temporarily unavailable." });
  }
});
