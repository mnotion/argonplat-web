import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  HeadObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "npm:@aws-sdk/client-s3@3.1164.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.1164.0";
import { Zip, ZipPassThrough } from "npm:fflate@0.8.2";

const allowedOrigins = new Set([
  "https://argonplat.com",
  "https://coolanas.com",
]);

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://argonplat.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json; charset=utf-8",
});

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}

function cleanUuid(value: unknown): string | null {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value : null;
}

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim();
  if (!result || result.length > 180 || result === "." || result === ".." ||
      /[\/\\\u0000-\u001f\u007f]/.test(result)) return null;
  return result;
}

function token6(): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
}

function snapshot20(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(20)), value => String(value % 10)).join("");
}

function suffix4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const value = (((bytes[0] << 24) >>> 0) + (bytes[1] << 16) + (bytes[2] << 8) + bytes[3]) % 10000;
  return String(value).padStart(4, "0");
}

function generateAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
}
async function hashAccessCode(code: string): Promise<string> {
  return await sha256(new TextEncoder().encode(code.trim().toUpperCase()));
}
function safeBucketSegment(value: string): string {
  return value.normalize("NFKC")
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}._-]+/gu, "_")
    .replace(/^[_\.]+|[_\.]+$/g, "")
    .slice(0, 100) || "bucket";
}

function copySource(bucketName: string, key: string): string {
  return "/" + bucketName + "/" + key.split("/").map(encodeURIComponent).join("/");
}

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");

async function sha256(bytes: BufferSource): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) return json(403, { error: "Origin not allowed." }, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json(405, { error: "POST required." }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const keyId = Deno.env.get("B2_KEY_ID") ?? "";
  const appKey = Deno.env.get("B2_APPLICATION_KEY") ?? "";
  const b2Bucket = Deno.env.get("COOLANAS_FILES_B2_BUCKET") ?? "";
  const endpoint = Deno.env.get("B2_ENDPOINT") ?? "";

  if (![supabaseUrl, anonKey, serviceKey, keyId, appKey, b2Bucket, endpoint].every(Boolean)) {
    return json(503, { error: "Bucket Shop storage is not fully configured." }, origin);
  }

  let endpointUrl: URL;
  try {
    endpointUrl = new URL(endpoint);
  } catch {
    return json(503, { error: "B2 endpoint is invalid." }, origin);
  }
  if (endpointUrl.protocol !== "https:" ||
      endpointUrl.hostname !== "s3.eu-central-003.backblazeb2.com") {
    return json(503, { error: "B2 endpoint does not match the configured region." }, origin);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const s3 = new S3Client({
    region: "eu-central-003",
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: keyId, secretAccessKey: appKey },
  });

  try {
    const requestType = req.headers.get("content-type") || "";
    const body = requestType.includes("application/x-www-form-urlencoded")
      ? Object.fromEntries(new URLSearchParams(await req.text()).entries())
      : await req.json();
    const action = typeof body?.action === "string" ? body.action : "";

    // The catalog is deliberately public. All account-specific operations below
    // require a separately verified Supabase access token.
    if (action === "catalog") {
      // Catalog remains public, but use an optional valid session to mark the
      // viewer's own listings so the UI can disable self-forking.
      let viewerUit: string | null = null;
      const catalogAuthorization = req.headers.get("authorization") ?? "";
      const catalogToken = catalogAuthorization.startsWith("Bearer ") ? catalogAuthorization.slice(7) : "";
      if (catalogToken) {
        const viewerClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: "Bearer " + catalogToken } },
          auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
        });
        const { data: viewerData, error: viewerError } = await viewerClient.auth.getUser(catalogToken);
        if (!viewerError && viewerData.user) {
          const { data: viewerProfile } = await admin.from("profiles")
            .select("uit").eq("id", viewerData.user.id).maybeSingle();
          viewerUit = typeof viewerProfile?.uit === "string" ? viewerProfile.uit : null;
        }
      }
      const { data, error } = await admin.from("coolanas_bucket_shop_publications")
        .select("id,owner_uit,bid,bucket_id,publication_type,snapshot_id,bucket_name,owner_username,created_at,metadata,storage_prefix")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const visible = (data ?? []).filter((row: any) => {
        const visibility = row.metadata?.visibility ?? row.metadata?.config?.visibility ?? "public";
        return visibility === "public" || (visibility === "private" && (row.metadata?.privateMode ?? row.metadata?.config?.private_mode) === "code");
      });
      const liveBucketIds = visible
        .filter((row: any) => row.publication_type === "live" && typeof row.bucket_id === "string")
        .map((row: any) => row.bucket_id);
      const { data: bucketColorRows } = liveBucketIds.length
        ? await admin.from("coolanas_files").select("id,folder_color").in("id", liveBucketIds)
        : { data: [] as any[] };
      const bucketColors = new Map((bucketColorRows ?? []).map((bucket: any) => [bucket.id, bucket.folder_color]));
      const listings = await Promise.all(visible.map(async (row: any) => {
        const thumbnailKey = row.metadata?.thumbnailKey ?? row.metadata?.config?.thumbnail_key ?? null;
        let thumbnailUrl: string | null = null;
        if (typeof thumbnailKey === "string" && thumbnailKey.startsWith(row.storage_prefix)) {
          try {
            thumbnailUrl = await getSignedUrl(s3, new GetObjectCommand({Bucket: b2Bucket, Key: thumbnailKey}), {expiresIn: 900});
          } catch (error) { console.warn("Shop thumbnail signing failed:", error); }
        }
        return {
          id: row.id, ownerUit: row.owner_uit, bID: "#" + row.bid,
          type: row.publication_type, snapshotId: row.snapshot_id?.trim() || null,
          bucketName: row.bucket_name, ownerUsername: row.owner_username,
          description: typeof row.metadata?.description === "string" ? row.metadata.description : "",
          folderColor: typeof bucketColors.get(row.bucket_id) === "string" ? bucketColors.get(row.bucket_id) : null,
          createdAt: row.created_at, thumbnailUrl,
          isOwner: Boolean(viewerUit && row.owner_uit === viewerUit),
          downloadAvailable: row.publication_type === "live" || (
            row.publication_type === "one-time" &&
            row.metadata?.contentHash !== "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
          ),
          accessRequired: (row.metadata?.visibility === "private" && (row.metadata?.privateMode ?? row.metadata?.config?.private_mode) === "code"),
        };
      }));
      return json(200, { listings }, origin);
    }

    const authorization = req.headers.get("authorization") ?? "";
    const headerToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    const formDownloadToken = action === "download_zip" && body?.transport === "browser-download" &&
      typeof body?.accessToken === "string" ? body.accessToken : "";
    const accessToken = headerToken || formDownloadToken;
    if (!accessToken) return json(401, { error: "Sign-in required." }, origin);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + accessToken } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) return json(401, { error: "Your session is invalid. Sign in again." }, origin);
    const userId = authData.user.id;

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("username,uit").eq("id", userId).single();
    if (profileError || !profile) return json(409, { error: "Your account identity is not ready yet." }, origin);
    const {data: internalIdentity, error: internalIdentityError} = await admin
      .from("coolanas_user_internal_ids")
      .select("internal_user_number")
      .eq("user_id", userId)
      .single();
    if (internalIdentityError || !internalIdentity?.internal_user_number) {
      return json(409, { error: "Your internal account identity is not ready yet." }, origin);
    }
    const internalUserNumber = String(internalIdentity.internal_user_number).trim();

    if (action === "download_zip") {
      const publicationId = cleanUuid(body.publicationId);
      if (!publicationId) return json(400, {error:"Invalid publication."}, origin);
      const {data:publication,error:publicationError} = await admin.from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,publication_type,snapshot_id,bucket_name,storage_prefix,status,metadata")
        .eq("id",publicationId).eq("status","published").single();
      if (publicationError || !publication) return json(404,{error:"This listing is unavailable."},origin);
      const visibility = publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public";
      const privateMode = publication.metadata?.privateMode ?? publication.metadata?.config?.private_mode ?? "only-me";
      if (visibility === "private") {
        if (privateMode === "only-me" && publication.owner_id !== userId) {
          return json(403,{error:"This bucket is private to its owner."},origin);
        }
        if (privateMode === "code") {
          const supplied = typeof body.accessCode === "string" ? body.accessCode.trim() : "";
          if (!/^[A-Z0-9]{12}$/i.test(supplied) || !publication.metadata?.accessCodeHash ||
              await hashAccessCode(supplied) !== publication.metadata.accessCodeHash) {
            return json(403,{error:"The access code is incorrect."},origin);
          }
        }
      }

      let files: Array<{Key:string;relativePath:string}> = [];
      if (publication.publication_type === "live") {
        if (!publication.bucket_id) return json(410,{error:"The original bucket is no longer available."},origin);
        const {data:sourceBucket,error:sourceError} = await admin.from("coolanas_files")
          .select("id,owner_id,parent_id,name,item_type,storage_path")
          .eq("id",publication.bucket_id).eq("owner_id",publication.owner_id).eq("item_type","folder").single();
        if (sourceError || !sourceBucket || typeof sourceBucket.storage_path !== "string") {
          return json(410,{error:"The original bucket is no longer available."},origin);
        }
        const prefix = sourceBucket.storage_path.endsWith("/") ? sourceBucket.storage_path : sourceBucket.storage_path + "/";
        const entries = await loadBucketTree(admin,publication.owner_id,sourceBucket.id,prefix);
        files = entries.filter((entry:any) => entry.type === "file" && typeof entry.storagePath === "string")
          .map((entry:any) => ({Key:entry.storagePath,relativePath:entry.relativePath}));
      } else if (publication.publication_type === "one-time") {
        const prefix = publication.storage_prefix + "content/";
        const objects = await listObjects(prefix,10000);
        files = objects.filter((object:any) => typeof object.Key === "string" &&
          object.Key.startsWith(prefix) && object.Key !== prefix && !object.Key.endsWith("/"))
          .map((object:any) => ({Key:object.Key,relativePath:object.Key.slice(prefix.length)}));
      } else {
        return json(400,{error:"Unsupported publication type."},origin);
      }

      if (!files.length) {
        return json(409,{error:publication.publication_type === "live"
          ? "This bucket currently contains no files to download."
          : "This published snapshot contains no files to download. Publish the bucket again after adding files."},origin);
      }
      const safeName = String(publication.bucket_name || "bucket").replace(/[^\p{L}\p{N}._-]+/gu,"_").slice(0,80) || "bucket";
      const validFiles = files.filter((object:any) => {
        const path = object.relativePath;
        return typeof path === "string" && path.length > 0 &&
          !path.split("/").some((part:string) => part === "." || part === "..");
      });
      if (!validFiles.length) return json(409,{error:"No downloadable files were found."},origin);

      // Stream the ZIP directly to the browser. The browser receives the
      // attachment headers immediately; file bytes are read and archived
      // incrementally instead of buffering the entire bucket in Edge memory.
      const zipStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const archive = new Zip((error, chunk, final) => {
            if (error) { controller.error(error); return; }
            if (chunk?.length) controller.enqueue(chunk);
            if (final) controller.close();
          });
          try {
            let totalBytes = 0;
            for (const object of validFiles) {
              const response = await s3.send(new GetObjectCommand({Bucket:b2Bucket,Key:object.Key}));
              const source = response.Body?.transformToWebStream?.() ??
                response.Body as unknown as ReadableStream<Uint8Array> | undefined;
              if (!source) continue;
              const entry = new ZipPassThrough(object.relativePath);
              archive.add(entry);
              const reader = source.getReader();
              try {
                while (true) {
                  const {value,done} = await reader.read();
                  if (done) break;
                  if (value?.byteLength) {
                    totalBytes += value.byteLength;
                    if (totalBytes > 500 * 1024 * 1024) {
                      throw new Error("This bucket exceeds the 500 MB download limit.");
                    }
                    entry.push(value,false);
                  }
                }
              } finally {
                reader.releaseLock();
              }
              entry.push(new Uint8Array(0),true);
            }
            archive.end();
          } catch (error) {
            controller.error(error);
          }
        },
      });
      return new Response(zipStream,{
        status:200,
        headers:{
          "Content-Type":"application/zip",
          "Content-Disposition":"attachment; filename=\"" + safeName + ".zip\"",
          "Cache-Control":"no-store",
          "X-Content-Type-Options":"nosniff",
        },
      });
    }

    if (action === "resolve") {
      const publicationId = cleanUuid(body.publicationId);
      if (!publicationId) return json(400, { error: "Invalid publication." }, origin);
      const { data: publication, error: publicationError } = await admin
        .from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,bid,publication_type,snapshot_id,bucket_name,owner_username,owner_uit,storage_prefix,status,metadata")
        .eq("id", publicationId).eq("status", "published").single();
      if (publicationError || !publication) return json(404, { error: "This listing is unavailable." }, origin);
      const visibility = publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public";
      const privateMode = publication.metadata?.privateMode ?? publication.metadata?.config?.private_mode ?? "only-me";
      if (visibility === "private") {
        if (privateMode === "only-me") {
          if (publication.owner_id !== userId) return json(403, { error: "This bucket is private to its owner." }, origin);
        } else {
          const suppliedCode = typeof body.accessCode === "string" ? body.accessCode.trim() : "";
          if (!/^[A-Z0-9]{12}$/i.test(suppliedCode) || !publication.metadata?.accessCodeHash ||
              await hashAccessCode(suppliedCode) !== publication.metadata.accessCodeHash) {
            return json(403, { error: "The access code is incorrect." }, origin);
          }
        }
      }
      let entries: Array<{type:"file"|"folder";relativePath:string;storagePath?:string}> = [];
      if (publication.publication_type === "live") {
        if (!publication.bucket_id) return json(410, { error: "The original bucket is no longer available." }, origin);
        const { data: sourceBucket, error: sourceError } = await admin.from("coolanas_files")
          .select("id,owner_id,parent_id,name,item_type,storage_path")
          .eq("id", publication.bucket_id).eq("owner_id", publication.owner_id).eq("item_type", "folder").single();
        if (sourceError || !sourceBucket || typeof sourceBucket.storage_path !== "string") {
          return json(410, { error: "The original bucket is no longer available." }, origin);
        }
        const prefix = sourceBucket.storage_path.endsWith("/") ? sourceBucket.storage_path : sourceBucket.storage_path + "/";
        entries = await loadBucketTree(admin, publication.owner_id, sourceBucket.id, prefix);
      } else {
        const objects = await listObjects(publication.storage_prefix + "content/", 10000);
        const prefix = publication.storage_prefix + "content/";
        entries = objects.filter((object: any) => typeof object.Key === "string" &&
          object.Key !== prefix && !object.Key.endsWith("/")).map((object: any) => ({
            type: "file" as const, relativePath: object.Key.slice(prefix.length), storagePath: object.Key,
          })).filter((entry: any) => entry.relativePath && !entry.relativePath.split("/").some((part: string) => part === "." || part === ".."));
      }
      const files = await Promise.all(entries.filter(entry => entry.type === "file" && entry.storagePath).map(async entry => ({
        path: entry.relativePath,
        url: await getSignedUrl(s3, new GetObjectCommand({
          Bucket: b2Bucket, Key: entry.storagePath!, ResponseContentDisposition: "attachment",
        }), { expiresIn: 900 }),
      })));
      return json(200, {bucketName:publication.bucket_name,type:publication.publication_type,
        snapshotId:publication.snapshot_id?.trim()||null,live:publication.publication_type==="live",files},origin);
    }

    if (action === "fork") {
      const publicationId=cleanUuid(body.publicationId);
      if(!publicationId)return json(400,{error:"Invalid listing."},origin);
      const {data:p,error:e}=await admin.from("coolanas_bucket_shop_publications").select("id,owner_id,publication_type,status,metadata,bucket_name,owner_username,bid,snapshot_id").eq("id",publicationId).eq("status","published").single();
      if(e||!p)return json(404,{error:"This listing is unavailable."},origin);
      if(p.publication_type!=="live")return json(400,{error:"One-time uploads are fixed downloads, not live forks."},origin);
      if((p.metadata?.visibility??"public")!=="public")return json(403,{error:"Only public listings can be forked."},origin);
      const {data:fork,error}=await admin.from("coolanas_bucket_shop_forks").upsert({publication_id:publicationId,owner_id:userId},{onConflict:"publication_id,owner_id"}).select("id,publication_id,created_at").single();
      if(error)throw error;
      return json(200,{success:true,fork:{...fork,bucketName:p.bucket_name,ownerUsername:p.owner_username,bID:"#"+p.bid}},origin);
    }
    if (action === "my_forks") {
      const {data,error}=await admin.from("coolanas_bucket_shop_forks").select("id,publication_id,created_at,publication:coolanas_bucket_shop_publications(id,bucket_name,owner_username,bid,publication_type,snapshot_id,status)").eq("owner_id",userId).order("created_at",{ascending:false});
      if(error)throw error;
      return json(200,{forks:(data??[]).filter((r:any)=>r.publication?.status==="published").map((r:any)=>({id:r.id,publicationId:r.publication_id,createdAt:r.created_at,bucketName:r.publication.bucket_name,ownerUsername:r.publication.owner_username,bID:"#"+r.publication.bid,type:r.publication.publication_type,snapshotId:r.publication.snapshot_id?.trim()||null}))},origin);
    }
    if (action === "unfork") {
      const forkId=cleanUuid(body.forkId);if(!forkId)return json(400,{error:"Invalid fork."},origin);
      const {error}=await admin.from("coolanas_bucket_shop_forks").delete().eq("id",forkId).eq("owner_id",userId);
      if(error)throw error;return json(200,{success:true},origin);
    }

    if (action === "lookup_uit") {
      const lookupUsername = typeof body.username === "string" ? body.username.trim() : "";
      if (!lookupUsername || lookupUsername.length > 100 || /[\\u0000-\\u001f\\u007f]/.test(lookupUsername)) {
        return json(400, { error: "Enter a valid username." }, origin);
      }
      const { data: uit, error } = await admin.rpc("coolanas_lookup_uit_by_username", {
        p_username: lookupUsername,
      });
      if (error) throw error;
      return json(200, { uit: typeof uit === "string" ? uit : null }, origin);
    }

    if (action === "ensure_bucket_identity") {
      const bucketId = cleanUuid(body.bucketId);
      if (!bucketId) return json(400, {error:"Invalid bucket."}, origin);
      const {data:bucket,error:bucketError}=await admin.from("coolanas_files")
        .select("id,name,parent_id,item_type").eq("id",bucketId).eq("owner_id",userId).single();
      if(bucketError||!bucket||bucket.item_type!=="folder")return json(404,{error:"Bucket not found in your account."},origin);
      const {data:root,error:rootError}=await admin.from("coolanas_files")
        .select("id").eq("owner_id",userId).eq("item_type","folder").eq("name","exhibitions").is("parent_id",null).single();
      if(rootError||!root||bucket.parent_id!==root.id)return json(403,{error:"This folder is not a My Stuff bucket."},origin);
      const {data:existing,error:existingError}=await admin.from("coolanas_bucket_identities")
        .select("bucket_id,bid").eq("bucket_id",bucketId).eq("owner_id",userId).maybeSingle();
      if(existingError)throw existingError;
      if(existing)return json(200,{bucketId:bucket.id,name:bucket.name,bID:"#"+existing.bid},origin);
      let created:any=null;
      for(let attempt=0;attempt<30&&!created;attempt++){
        const bid=token6();
        const {data,error}=await admin.from("coolanas_bucket_identities").insert({
          bucket_id:bucket.id,owner_id:userId,owner_internal_number:internalUserNumber,bid,
        }).select("bucket_id,bid").single();
        if(!error)created=data;
        else if(error.code!=="23505")throw error;
      }
      if(!created)return json(500,{error:"Could not assign a publishing identity to this bucket."},origin);
      return json(200,{bucketId:bucket.id,name:bucket.name,bID:"#"+created.bid},origin);
    }

    if (action === "bootstrap") {
      const { data: root, error: rootError } = await admin.from("coolanas_files")
        .select("id").eq("owner_id", userId).eq("item_type", "folder")
        .eq("name", "exhibitions").is("parent_id", null).maybeSingle();
      if (rootError) throw rootError;

      let bucketRows: any[] = [];
      if (root?.id) {
        const { data, error } = await admin.from("coolanas_files")
          .select("id,name,created_at")
          .eq("owner_id", userId).eq("parent_id", root.id).eq("item_type", "folder")
          .order("created_at", { ascending: true });
        if (error) throw error;
        bucketRows = data ?? [];
      }

      const [{ data: identities, error: identityError }, { data: publications, error: publicationError }] =
        await Promise.all([
          admin.from("coolanas_bucket_identities").select("bucket_id,bid").eq("owner_id", userId),
          admin.from("coolanas_bucket_shop_publications")
            .select("bucket_id,bid,publication_type,snapshot_id,status,created_at,metadata")
            .eq("owner_id", userId).order("created_at", { ascending: false }),
        ]);
      if (identityError) throw identityError;
      if (publicationError) throw publicationError;

      // Materialise the user's public directory prefixes in B2. These are logical
      // prefixes only; the existing B2 bucket remains private.
      const directoryPrefixes = [
        "public/",
        "public/live/",
        "public/one-time/",
        "public/live/" + profile.uit + "/",
        ...(typeof profile.username === "string" && profile.username
          ? ["public/one-time/" + encodeURIComponent(profile.username) + "/"]
          : []),
      ];
      await Promise.all(directoryPrefixes.map(async (key: string) => {
        try {
          await s3.send(new HeadObjectCommand({Bucket: b2Bucket, Key: key}));
        } catch (error: any) {
          const missing = error?.$metadata?.httpStatusCode === 404 ||
            error?.name === "NotFound" || error?.name === "NoSuchKey";
          if (!missing) throw error;
          await s3.send(new PutObjectCommand({
            Bucket: b2Bucket, Key: key, Body: new Uint8Array(0),
            ContentType: "application/x-directory",
          }));
        }
      }));

      const identityByBucket = new Map((identities ?? []).map((row: any) => [row.bucket_id, row.bid]));
      // Every My Stuff bucket must have its own stable bID before it can appear in
      // the publishing selector. Older buckets may predate identity assignment.
      for (const bucket of bucketRows) {
        if (identityByBucket.has(bucket.id)) continue;
        let created: any = null;
        for (let attempt = 0; attempt < 30 && !created; attempt++) {
          const bid = token6();
          const { data, error } = await admin.from("coolanas_bucket_identities").insert({
            bucket_id: bucket.id, owner_id: userId, owner_internal_number: internalUserNumber, bid,
          }).select("bucket_id,bid").single();
          if (!error) created = data;
          else if (error.code !== "23505") throw error;
        }
        if (!created) throw new Error("Could not assign a unique bID to bucket " + bucket.name + ".");
        identityByBucket.set(bucket.id, created.bid);
      }
      const publicationsByBucket = new Map<string, any[]>();
      for (const publication of publications ?? []) {
        if (!publication.bucket_id) continue;
        const existing = publicationsByBucket.get(publication.bucket_id) ?? [];
        existing.push({
          type: publication.publication_type,
          snapshotId: publication.snapshot_id?.trim() || null,
          status: publication.status,
          visibility: publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public",
          privateMode: publication.metadata?.privateMode ?? publication.metadata?.config?.private_mode ?? null,
          createdAt: publication.created_at,
        });
        publicationsByBucket.set(publication.bucket_id, existing);
      }

      return json(200, {
        profile: { username: profile.username, uit: profile.uit },
        buckets: bucketRows.map((row: any) => ({
          bucketId: row.id,
          name: row.name,
          bID: identityByBucket.has(row.id) ? "#" + identityByBucket.get(row.id) : null,
          publications: publicationsByBucket.get(row.id) ?? [],
        })),
        debug: { rootFound: Boolean(root?.id), bucketCount: bucketRows.length, identityCount: identityByBucket.size },
      }, origin);
    }

    if (action === "publish") {
      const requestedBid = typeof body.bID === "string" ? body.bID.replace(/^#/, "") :
        (typeof body.bid === "string" ? body.bid.replace(/^#/, "") : "");
      if (!/^[A-Za-z0-9]{6}$/.test(requestedBid)) {
        return json(400, { error: "A valid six-character bID is required." }, origin);
      }
      const publicationType = body.type;
      if (publicationType !== "live" && publicationType !== "one-time") {
        return json(400, { error: "Choose live or one-time publishing." }, origin);
      }
      const visibility = body.visibility === "private" ? "private" : "public";
      const privateMode = body.privateMode === "code" ? "code" : "only-me";
      const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
      const accessCode = visibility === "private" && privateMode === "code" ? generateAccessCode() : null;
      const accessCodeHash = accessCode ? await hashAccessCode(accessCode) : null;
      let thumbnailInput: { contentType: string; bytes: Uint8Array; extension: string } | null = null;
      if (body.thumbnail != null) {
        const thumbnail = body.thumbnail;
        const match = typeof thumbnail?.dataUrl === "string"
          ? thumbnail.dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+=*)$/)
          : null;
        if (!match || typeof thumbnail.type !== "string" || match[1] !== thumbnail.type) {
          return json(400, { error: "Thumbnail must be a valid PNG, JPEG, WebP or GIF image." }, origin);
        }
        const binary = atob(match[2]);
        if (binary.length > 2 * 1024 * 1024) return json(413, { error: "Thumbnail must be no larger than 2 MB." }, origin);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        const extension = match[1] === "image/jpeg" ? "jpg" : match[1].slice(6);
        thumbnailInput = { contentType: match[1], bytes, extension };
      }
      const username = profile.username;
      if (typeof username !== "string" || !username.trim()) {
        return json(409, { error: "Choose a username before publishing a bucket." }, origin);
      }

      const { data: identity, error: identityError } = await admin.from("coolanas_bucket_identities")
        .select("bucket_id,bid").eq("owner_internal_number", internalUserNumber).eq("owner_id", userId).eq("bid", requestedBid).single();
      if (identityError || !identity) return json(404, { error: "That bID is not assigned to one of your buckets." }, origin);

      const { data: bucketRow, error: bucketError } = await admin.from("coolanas_files")
        .select("id,owner_id,parent_id,name,item_type,storage_path")
        .eq("id", identity.bucket_id).eq("owner_id", userId).eq("item_type", "folder").single();
      if (bucketError || !bucketRow || typeof bucketRow.storage_path !== "string") {
        return json(404, { error: "The source bucket could not be found." }, origin);
      }
      const { data: root, error: rootError } = await admin.from("coolanas_files")
        .select("id").eq("id", bucketRow.parent_id).eq("owner_id", userId)
        .eq("name", "exhibitions").is("parent_id", null).single();
      if (rootError || !root) return json(409, { error: "Only top-level My Stuff buckets can be published." }, origin);

      const bucketPrefix = bucketRow.storage_path.endsWith("/") ? bucketRow.storage_path : bucketRow.storage_path + "/";

      if (publicationType === "live") {
        const { data: existing, error: existingError } = await admin.from("coolanas_bucket_shop_publications")
          .select("owner_uit,bid,publication_type,bucket_name,owner_username,storage_prefix,created_at,status")
          .eq("owner_internal_number", internalUserNumber).eq("owner_id", userId).eq("bucket_id", bucketRow.id)
          .eq("publication_type", "live").eq("status", "published").maybeSingle();
        if (existingError) throw existingError;
        if (existing) {
          return json(409, { error: "This bucket is already published live.", listing: {
            bID: "#" + existing.bid, type: "live", bucketName: existing.bucket_name,
            ownerUsername: existing.owner_username, createdAt: existing.created_at,
          } }, origin);
        }

        const storagePrefix = "public/live/" + profile.uit + "/#" + requestedBid + "/";
        const thumbnailKey = thumbnailInput ? storagePrefix + "thumbnail." + thumbnailInput.extension : null;
        const metadata = {
          visibility, privateMode: visibility === "private" ? privateMode : null, accessCodeHash, thumbnailKey, description,
          config: {
            version: 1, type: "live", visibility,
            private_mode: visibility === "private" ? privateMode : null,
            owner_uit: profile.uit,
            bucket_id: "#" + requestedBid, bucket_name: bucketRow.name,
            versioned: false, published_at: new Date().toISOString(),
          },
          directory: {
            version: 1, type: "live", visibility,
            source: { uit: profile.uit, bID: "#" + requestedBid },
          },
        };

        const { data: publication, error: insertError } = await admin.from("coolanas_bucket_shop_publications")
          .insert({
            owner_id: userId, bucket_id: bucketRow.id, bid: requestedBid,
            publication_type: "live", bucket_name: bucketRow.name,
            owner_username: username, owner_uit: profile.uit,
            storage_prefix: storagePrefix, metadata,
          }).select("id").single();
        if (insertError) {
          if (insertError.code === "23505") return json(409, { error: "A live listing already exists for this bucket." }, origin);
          throw insertError;
        }

        try {
          await s3.send(new PutObjectCommand({
            Bucket: b2Bucket, Key: storagePrefix, Body: new Uint8Array(0),
            ContentType: "application/x-directory",
          }));
          if (thumbnailInput && thumbnailKey) {
            await s3.send(new PutObjectCommand({
              Bucket: b2Bucket, Key: thumbnailKey, Body: thumbnailInput.bytes,
              ContentType: thumbnailInput.contentType,
            }));
          }
          const jsonFiles: Record<string, unknown> = {
            "config.json": metadata.config,
            "directory.json": metadata.directory,
            "payments.json": { version: 1, enabled: false, status: "not_implemented" },
            "statistics.json": { version: 1, views: 0, downloads: 0, forks: 0 },
          };
          for (const [name, value] of Object.entries(jsonFiles)) {
            await s3.send(new PutObjectCommand({
              Bucket: b2Bucket, Key: storagePrefix + name,
              Body: JSON.stringify(value, null, 2),
              ContentType: "application/json; charset=utf-8",
            }));
          }
        } catch (error) {
          await deletePrefix(storagePrefix);
          await admin.from("coolanas_bucket_shop_publications").delete().eq("id", publication.id);
          throw error;
        }

        return json(200, { success: true, listing: {
          bID: "#" + requestedBid, type: "live", bucketName: bucketRow.name,
          storagePrefix, createdAt: new Date().toISOString(), accessCode,
        } }, origin);
      }

      // Build a canonical logical tree from the bucket records. The B2 object
      // keys contain internal file IDs, so they must not affect duplicate detection.
      const contentEntries = await loadBucketTree(admin, userId, bucketRow.id, bucketPrefix);
      const snapshotFileCount = contentEntries.filter(entry => entry.type === "file").length;
      if (snapshotFileCount === 0) {
        return json(409, { error: "This bucket has no files to include in a one-time snapshot. Add files, then publish it again." }, origin);
      }
      const contentHash = await hashBucketContent(contentEntries);
      const { data: duplicate, error: duplicateError } = await admin.from("coolanas_bucket_shop_publications")
        .select("snapshot_id").eq("owner_internal_number", internalUserNumber).eq("owner_id", userId).eq("publication_type", "one-time")
        .eq("content_hash", contentHash).eq("status", "published").maybeSingle();
      if (duplicateError) throw duplicateError;
      if (duplicate) {
        return json(409, { error: "This exact bucket content has already been published.", snapshotId: duplicate.snapshot_id?.trim() }, origin);
      }

      let storagePrefix = "";
      for (let attempt = 0; attempt < 30; attempt++) {
        const folderName = safeBucketSegment(bucketRow.name) + "_" + suffix4();
        const candidate = "public/one-time/" + encodeURIComponent(username) + "/" + folderName + "/";
        const { data: collision, error: collisionError } = await admin.from("coolanas_bucket_shop_publications")
          .select("id").eq("storage_prefix", candidate).maybeSingle();
        if (collisionError) throw collisionError;
        if (collision) continue;
        const existingObjects = await s3.send(new ListObjectsV2Command({
          Bucket: b2Bucket, Prefix: candidate, MaxKeys: 1,
        }));
        if ((existingObjects.Contents ?? []).length) continue;
        storagePrefix = candidate;
        break;
      }
      if (!storagePrefix) throw new Error("Could not allocate a unique one-time listing folder.");

      let snapshotId = "";
      let publication: any = null;
      for (let attempt = 0; attempt < 30; attempt++) {
        snapshotId = snapshot20();
        const { data, error } = await admin.from("coolanas_bucket_shop_publications")
          .insert({
            owner_id: userId, bucket_id: bucketRow.id, bid: requestedBid,
            publication_type: "one-time", snapshot_id: snapshotId,
            content_hash: contentHash, bucket_name: bucketRow.name,
            owner_username: username, owner_uit: profile.uit,
            storage_prefix: storagePrefix,
            metadata: {
            version: 1, versioned: true, contentHash, visibility, description,
            privateMode: visibility === "private" ? privateMode : null, accessCodeHash,
            thumbnailKey: thumbnailInput ? storagePrefix + "thumbnail." + thumbnailInput.extension : null,
          },
          }).select("id").single();
        if (!error) {
          publication = data;
          break;
        }
        if (error.code === "23505") {
          if (String(error.message || "").includes("coolanas_shop_prevent_duplicate_snapshots")) {
            return json(409, { error: "This exact bucket content has already been published." }, origin);
          }
          continue;
        }
        throw error;
      }
      if (!publication) throw new Error("Could not allocate a unique snapshot identity.");

      try {
        if (thumbnailInput) {
          await s3.send(new PutObjectCommand({
            Bucket: b2Bucket, Key: storagePrefix + "thumbnail." + thumbnailInput.extension,
            Body: thumbnailInput.bytes, ContentType: thumbnailInput.contentType,
          }));
        }
        await s3.send(new PutObjectCommand({
          Bucket: b2Bucket, Key: storagePrefix + "content/",
          Body: new Uint8Array(0), ContentType: "application/x-directory",
        }));
        for (const entry of contentEntries) {
          const destinationKey = storagePrefix + "content/" + entry.relativePath;
          if (entry.type === "folder") {
            await s3.send(new PutObjectCommand({
              Bucket: b2Bucket, Key: destinationKey + "/",
              Body: new Uint8Array(0), ContentType: "application/x-directory",
            }));
            continue;
          }
          await s3.send(new CopyObjectCommand({
            Bucket: b2Bucket,
            CopySource: copySource(b2Bucket, entry.storagePath),
            Key: destinationKey,
          }));
        }

        const publishedAt = new Date().toISOString();
        const jsonFiles: Record<string, unknown> = {
          "config.json": {
            version: 1, type: "one-time", versioned: true, visibility,
            private_mode: visibility === "private" ? privateMode : null,
            snapshot_id: snapshotId, owner_uit: profile.uit,
            bucket_id: "#" + requestedBid, bucket_name: bucketRow.name,
            content_sha256: contentHash, published_at: publishedAt,
          },
          "payments.json": { version: 1, enabled: false, status: "not_implemented" },
          "statistics.json": { version: 1, views: 0, downloads: 0, forks: 0 },
          "style.json": { version: 1, layout: "default" },
          "legal.json": { version: 1, owner_uit: profile.uit, license_status: "not_set" },
        };
        for (const [name, value] of Object.entries(jsonFiles)) {
          await s3.send(new PutObjectCommand({
            Bucket: b2Bucket, Key: storagePrefix + name,
            Body: JSON.stringify(value, null, 2),
            ContentType: "application/json; charset=utf-8",
          }));
        }
      } catch (error) {
        await deletePrefix(storagePrefix);
        await admin.from("coolanas_bucket_shop_publications").delete().eq("id", publication.id);
        throw error;
      }

      const fileCount = contentEntries.filter(entry => entry.type === "file").length;
      return json(200, { success: true, listing: {
        bID: "#" + requestedBid, type: "one-time", snapshotId,
        bucketName: bucketRow.name, storagePrefix, contentHash, fileCount, accessCode,
      } }, origin);
    }

    return json(400, { error: "Unsupported Bucket Shop action." }, origin);
  } catch (error) {
    console.error("Bucket Shop error:", error);
    return json(500, { error: "Bucket Shop request failed.", details: error instanceof Error ? error.message : String(error) }, origin);
  }

  async function listObjects(prefix: string, limit = 10000): Promise<any[]> {
    const result: any[] = [];
    let continuationToken: string | undefined;
    do {
      const remaining = limit - result.length;
      if (remaining <= 0) {
        throw new Error("This bucket contains too many objects for the current publisher.");
      }
      const page = await s3.send(new ListObjectsV2Command({
        Bucket: b2Bucket, Prefix: prefix, ContinuationToken: continuationToken,
        MaxKeys: Math.min(1000, remaining),
      }));
      result.push(...(page.Contents ?? []));
      if (result.length > limit || (result.length >= limit && page.IsTruncated)) {
        throw new Error("This bucket contains too many objects for the current publisher.");
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
    return result;
  }

  async function deletePrefix(prefix: string): Promise<void> {
    const objects = await listObjects(prefix, 10000);
    for (let offset = 0; offset < objects.length; offset += 1000) {
      const batch = objects.slice(offset, offset + 1000)
        .map(item => ({ Key: item.Key }))
        .filter(item => typeof item.Key === "string");
      if (batch.length) {
        await s3.send(new DeleteObjectsCommand({
          Bucket: b2Bucket, Delete: { Objects: batch, Quiet: true },
        }));
      }
    }
  }

  async function loadBucketTree(
    adminClient: ReturnType<typeof createClient>,
    ownerId: string,
    rootBucketId: string,
    bucketPrefix: string,
  ): Promise<Array<{type: "file" | "folder"; relativePath: string; storagePath?: string}>> {
    const entries: Array<{type: "file" | "folder"; relativePath: string; storagePath?: string}> = [];
    const folderPaths = new Map<string, string>([[rootBucketId, ""]]);
    const seenPaths = new Set<string>();
    let frontier = [rootBucketId];

    while (frontier.length) {
      const nextFrontier: string[] = [];
      for (let batchStart = 0; batchStart < frontier.length; batchStart += 100) {
        const parentIds = frontier.slice(batchStart, batchStart + 100);
        let offset = 0;
        while (true) {
          const {data, error} = await adminClient.from("coolanas_files")
            .select("id,parent_id,name,item_type,storage_path")
            .eq("owner_id", ownerId)
            .in("parent_id", parentIds)
            .order("id")
            .range(offset, offset + 999);
          if (error) throw error;
          const children = data ?? [];
          for (const child of children) {
            if (child.item_type !== "file" && child.item_type !== "folder") continue;
            const parentPath = folderPaths.get(child.parent_id);
            if (parentPath === undefined) throw new Error("A bucket folder path could not be resolved.");
            const relativePath = parentPath ? parentPath + "/" + child.name : child.name;
            if (seenPaths.has(relativePath)) {
              throw new Error("This bucket contains duplicate paths and cannot be published yet.");
            }
            seenPaths.add(relativePath);

            if (child.item_type === "folder") {
              folderPaths.set(child.id, relativePath);
              nextFrontier.push(child.id);
              entries.push({type: "folder", relativePath});
            } else {
              if (typeof child.storage_path !== "string" ||
                  !child.storage_path.startsWith(bucketPrefix)) {
                throw new Error("A file in this bucket has an invalid storage location.");
              }
              entries.push({
                type: "file",
                relativePath,
                storagePath: child.storage_path,
              });
            }

            if (entries.length > 10000) {
              throw new Error("This bucket contains too many items for the current publisher.");
            }
          }
          if (children.length < 1000) break;
          offset += 1000;
        }
      }
      frontier = nextFrontier;
    }

    entries.sort((a, b) =>
      a.relativePath.localeCompare(b.relativePath) || a.type.localeCompare(b.type));
    return entries;
  }

  async function hashBucketContent(
    entries: Array<{type: "file" | "folder"; relativePath: string; storagePath?: string}>,
  ): Promise<string> {
    const canonicalEntries: string[] = [];
    for (const entry of entries) {
      if (entry.type === "folder") {
        canonicalEntries.push(JSON.stringify(["folder", entry.relativePath]));
        continue;
      }
      if (!entry.storagePath) throw new Error("A file is missing its storage location.");
      const response = await s3.send(new GetObjectCommand({
        Bucket: b2Bucket, Key: entry.storagePath,
      }));
      const bytes = await response.Body?.transformToByteArray() ?? new Uint8Array();
      const digest = await sha256(bytes);
      canonicalEntries.push(JSON.stringify(["file", entry.relativePath, bytes.length, digest]));
    }
    canonicalEntries.sort();
    return await sha256(new TextEncoder().encode(canonicalEntries.join("\n")));
  }
});