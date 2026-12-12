import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const allowedOrigins = new Set([
  "https://argonplat.com",
  "https://www.argonplat.com",
  "https://coolanas.com",
  "https://www.coolanas.com"
]);
const baseHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const json = (status: number, body: Record<string, unknown>, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...baseHeaders,
      ...(origin && allowedOrigins.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
      "Content-Type": "application/json"
    }
  });

const recent = new Map<string, { count: number; resetAt: number }>();
function allowSubmission(ip: string) {
  const now = Date.now();
  const entry = recent.get(ip);
  if (!entry || entry.resetAt <= now) {
    recent.set(ip, { count: 1, resetAt: now + 10 * 60_000 });
    return true;
  }
  if (entry.count >= 4) return false;
  entry.count++;
  return true;
}
const htmlEscape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[ch]!));
const clip = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    return json(403, { error: "Origin not allowed." }, null);
  }
  if (req.method === "OPTIONS") return new Response("ok", {
    headers: {
      ...baseHeaders,
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {})
    }
  });
  if (req.method !== "POST") return json(405, { error: "POST required." }, origin);

  const ip = req.headers.get("cf-connecting-ip")
    || req.headers.get("x-real-ip")
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unavailable";
  if (!allowSubmission(ip)) {
    return json(429, { error: "Too many feedback submissions. Try again in a few minutes." }, origin);
  }

  try {
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!resendKey || !supabaseUrl || !anonKey || !serviceKey) {
      return json(503, { error: "Feedback email is not configured yet." }, origin);
    }

    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json(401, { error: "Sign in before sending feedback." }, origin);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return json(401, { error: "Your session has expired. Sign in again." }, origin);

    const body = await req.json();
    const category = body?.category;
    const message = clip(body?.message, 3000).trim();
    const displayName = clip(body?.display_name, 40).trim() || null;
    if (!["criticism", "bug_report"].includes(category)) {
      return json(400, { error: "Choose a valid feedback category." }, origin);
    }
    if (message.length < 5 || message.length > 3000) {
      return json(400, { error: "Feedback must be between 5 and 3000 characters." }, origin);
    }

    const attachmentPaths = Array.isArray(body?.attachment_paths)
      ? body.attachment_paths.slice(0, 4)
      : [];
    const uuidFile = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;
    if (attachmentPaths.some((path: unknown) =>
      typeof path !== "string" || !path.startsWith(user.id + "/") ||
      !uuidFile.test(path.slice(user.id.length + 1))
    )) {
      return json(400, { error: "One or more attachments are invalid." }, origin);
    }

    const [{ data: profile }, { data: internalIds }] = await Promise.all([
      admin.from("profiles")
        .select("id,username,plan,tier,created_at,uit")
        .eq("id", user.id).maybeSingle(),
      admin.from("coolanas_user_internal_ids")
        .select("uit,internal_user_number,created_at")
        .eq("user_id", user.id).maybeSingle()
    ]);

    const signedAttachments: Array<{ path: string; url: string }> = [];
    if (attachmentPaths.length) {
      const { data: signed, error: signedError } = await admin.storage
        .from("feedback-attachments")
        .createSignedUrls(attachmentPaths, 60 * 60 * 24 * 7);
      if (signedError) throw signedError;
      for (let i = 0; i < attachmentPaths.length; i++) {
        const signedUrl = signed?.[i]?.signedUrl;
        if (signedUrl) signedAttachments.push({ path: attachmentPaths[i], url: signedUrl });
      }
    }

    const headerNames = [
      "user-agent", "accept-language", "referer", "origin", "host",
      "x-forwarded-for", "x-real-ip", "cf-connecting-ip", "cf-ipcountry",
      "cf-ray", "x-forwarded-host", "x-forwarded-proto",
      "sec-ch-ua", "sec-ch-ua-mobile", "sec-ch-ua-platform"
    ];
    const requestHeaders: Record<string, string> = {};
    for (const name of headerNames) {
      const value = req.headers.get(name);
      if (value) requestHeaders[name] = value;
    }

    const report = {
      submitted_at_utc: new Date().toISOString(),
      category,
      message,
      sender: {
        display_name: displayName,
        auth_email: user.email ?? null,
        auth_user_id: user.id,
        username: profile?.username ?? user.user_metadata?.username ?? null,
        profile: profile ?? null,
        internal_ids: internalIds ?? null,
        auth_created_at: user.created_at ?? null,
        last_sign_in_at: user.last_sign_in_at ?? null,
        email_confirmed_at: user.email_confirmed_at ?? null,
        app_metadata: {
          provider: user.app_metadata?.provider ?? null,
          providers: user.app_metadata?.providers ?? null
        },
        user_metadata: user.user_metadata ?? {}
      },
      network: {
        client_ip: ip,
        forwarded_for: req.headers.get("x-forwarded-for"),
        cloudflare_country: req.headers.get("cf-ipcountry"),
        request_headers: requestHeaders
      },
      browser_metadata: body?.browser_metadata ?? {},
      attachments: signedAttachments.map(file => ({ path: file.path, url: file.url }))
    };

    const pretty = JSON.stringify(report, null, 2);
    const attachmentHtml = signedAttachments.length
      ? "<h2>Attachments (links expire in 7 days)</h2><ul>" +
        signedAttachments.map((file, i) =>
          '<li><a href="' + htmlEscape(file.url) + '">Image ' + (i + 1) +
          " (" + htmlEscape(file.path.split("/").pop()) + ")</a></li>"
        ).join("") + "</ul>"
      : "<p>No image attachments.</p>";
    const html = "<h1>Coolanas feedback: " + htmlEscape(category === "bug_report" ? "Bug report" : "Criticism") +
      "</h1><p><strong>From:</strong> " + htmlEscape(displayName || profile?.username || "Name not provided") +
      "</p><h2>Message</h2><pre style=\"white-space:pre-wrap;font:14px/1.5 sans-serif\">" +
      htmlEscape(message) + "</pre>" + attachmentHtml +
      "<h2>Sender and request metadata</h2><pre style=\"white-space:pre-wrap;font:12px/1.5 monospace\">" +
      htmlEscape(pretty) + "</pre>";
    const text = "Coolanas feedback: " + category + "\n\n" + message +
      "\n\nSender and request metadata:\n" + pretty +
      (signedAttachments.length ? "\n\nAttachments (links expire in 7 days):\n" +
        signedAttachments.map((file, i) => "Image " + (i + 1) + ": " + file.url).join("\n") : "");

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + resendKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "Coolanas Feedback <feedback@argonplat.com>",
        to: ["argonplat@gmail.com"],
        subject: "[" + (category === "bug_report" ? "Bug report" : "Criticism") + "] " +
          (displayName || profile?.username || "Feedback"),
        html,
        text
      })
    });
    const resendBody = await resendResponse.json().catch(() => ({}));
    if (!resendResponse.ok) {
      console.error("Resend feedback delivery failed:", resendResponse.status, resendBody?.message || "unknown error");
      return json(502, { error: "Email delivery failed. Please try again later." }, origin);
    }
    return json(200, { success: true, email_id: resendBody?.id ?? null }, origin);
  } catch (error) {
    console.error("Feedback email function failed:", error instanceof Error ? error.message : "unknown error");
    return json(500, { error: "Could not send feedback. Please try again." }, origin);
  }
});
