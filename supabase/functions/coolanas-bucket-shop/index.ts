import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import {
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

function generateAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, value => alphabet[value % alphabet.length]).join("");
}
async function hashAccessCode(code: string): Promise<string> {
  return await sha256(new TextEncoder().encode(code.trim().toUpperCase()));
}
async function hashPassword(password: string): Promise<string> {
  return await sha256(new TextEncoder().encode(password.trim()));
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
      await deletePrefix("public/one-time/");
      // Catalog remains public, but use an optional valid session to mark the
      // viewer's own listings so the UI can disable self-forking.
      let viewerUit: string | null = null;
      let viewerUserId: string | null = null;
      const catalogAuthorization = req.headers.get("authorization") ?? "";
      const catalogToken = catalogAuthorization.startsWith("Bearer ") ? catalogAuthorization.slice(7) : "";
      if (catalogToken) {
        const viewerClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: "Bearer " + catalogToken } },
          auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
        });
        const { data: viewerData, error: viewerError } = await viewerClient.auth.getUser(catalogToken);
        if (!viewerError && viewerData.user) {
          viewerUserId = viewerData.user.id;
          const { data: viewerProfile } = await admin.from("profiles")
            .select("uit").eq("id", viewerData.user.id).maybeSingle();
          viewerUit = typeof viewerProfile?.uit === "string" ? viewerProfile.uit : null;
        }
      }
      let catalogQuery = admin.from("coolanas_bucket_shop_publications")
        .select("id,owner_id,owner_uit,bid,bucket_id,publication_type,bucket_name,owner_username,created_at,metadata,storage_prefix")
        .eq("status", "published");
      const { data, error } = await catalogQuery
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      // Public listings and password-protected listings are both discoverable:
      // the publishing UI explicitly promises that protected buckets can be found.
      // Only password-protected rows with a real password hash are discoverable
      // under private visibility. Their contents remain gated by verify_access.
      const discoverableRows = (data ?? []).filter((row: any) => {
        const visibility = row.metadata?.visibility ?? row.metadata?.config?.visibility ?? "public";
        const passwordHash = row.metadata?.passwordHash ?? row.metadata?.accessCodeHash;
        return visibility === "public" ||
          (visibility === "private" && typeof passwordHash === "string" && passwordHash.length > 0);
      });
      const liveBucketIds = discoverableRows
        .filter((row: any) => row.publication_type === "live" && typeof row.bucket_id === "string")
        .map((row: any) => row.bucket_id);
      const { data: bucketRows, error: bucketRowsError } = liveBucketIds.length
        ? await admin.from("coolanas_files")
            .select("id,owner_id,parent_id,item_type,folder_color").in("id", liveBucketIds)
        : { data: [] as any[], error: null };
      if (bucketRowsError) throw bucketRowsError;
      const bucketById = new Map((bucketRows ?? []).map((bucket: any) => [bucket.id, bucket]));
      // A live publication is valid only while its original bucket still exists
      // and remains owned by the account that published it. Deleted/moved buckets
      // are omitted instead of leaving stale, clickable cards in the catalogue.
      const visible = discoverableRows.filter((row: any) => {
        if (row.publication_type !== "live") return false;
        const bucket = bucketById.get(row.bucket_id);
        return Boolean(bucket && bucket.owner_id === row.owner_id && bucket.item_type === "folder");
      });
      // Resolve current username from the profile row. Custom profile
      // pictures are stored in B2 under the current username + account ID.
      const ownerIds = [...new Set(visible.map((row: any) => {
        const rootBucket = bucketById.get(row.bucket_id);
        return rootBucket?.owner_id ?? row.owner_id;
      }).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))];
      const { data: publicProfiles, error: profilesError } = ownerIds.length
        ? await admin.from("profiles").select("id,username").in("id", ownerIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;
      const profileById = new Map((publicProfiles ?? []).map((profile: any) => [profile.id, profile]));
      const listings = await Promise.all(visible.map(async (row: any) => {
        const visibility = row.metadata?.visibility ?? row.metadata?.config?.visibility ?? "public";
        const passwordProtected = visibility === "private";
        const thumbnailKey = passwordProtected ? null : (row.metadata?.thumbnailKey ?? row.metadata?.config?.thumbnail_key ?? null);
        let thumbnailUrl: string | null = null;
        if (typeof thumbnailKey === "string" && thumbnailKey.startsWith(row.storage_prefix)) {
          try {
            thumbnailUrl = await getSignedUrl(s3, new GetObjectCommand({Bucket: b2Bucket, Key: thumbnailKey}), {expiresIn: 900});
          } catch (error) { console.warn("Shop thumbnail signing failed:", error); }
        }

        // Resolve the publisher from the original root bucket owner, not the
        // currently signed-in viewer or a potentially stale publication label.
        const rootBucket = bucketById.get(row.bucket_id);
        const rootOwnerId = rootBucket?.owner_id ?? row.owner_id;
        const isListingOwner = Boolean(viewerUserId && (rootOwnerId === viewerUserId || row.owner_id === viewerUserId));
        const ownerProfile = profileById.get(rootOwnerId);
        const ownerUsername = typeof ownerProfile?.username === "string" && ownerProfile.username.trim()
          ? ownerProfile.username.trim()
          : (row.owner_username || "Coolanas user");
        let ownerAvatarUrl: string | null = null;
        if (ownerProfile?.id && ownerUsername !== "Coolanas user") {
          // Usernames can change, but account storage prefixes are deliberately
          // immutable. Resolve the real prefix through the same RPC used by
          // the account's profile-picture settings instead of reconstructing
          // it from the current username.
          const initialPrefix = "userdata/" + encodeURIComponent(ownerUsername) + "_" + ownerProfile.id;
          const {data: stableOwnerPrefix, error: prefixError} = await admin.rpc(
            "coolanas_get_storage_prefix",
            {p_initial_prefix: initialPrefix},
          );
          if (prefixError) console.warn("Mart profile storage prefix lookup failed:", prefixError);
          if (typeof stableOwnerPrefix === "string" && stableOwnerPrefix.startsWith("userdata/")) {
            for (const extension of ["gif", "png"]) {
              try {
                const avatarKey = stableOwnerPrefix.replace(/\/$/, "") + "/assets/settings/profile-picture." + extension;
                await s3.send(new HeadObjectCommand({Bucket: b2Bucket, Key: avatarKey}));
                ownerAvatarUrl = await getSignedUrl(s3, new GetObjectCommand({Bucket: b2Bucket, Key: avatarKey}), {expiresIn: 900});
                break;
              } catch { /* Try the next supported image format. */ }
            }
          }
        }

        return {
          id: row.id, ownerUit: row.owner_uit, bID: "#" + row.bid,
          type: "live",
          bucketName: row.bucket_name, ownerUsername, ownerAvatarUrl,
          description: passwordProtected ? "" : (typeof row.metadata?.description === "string" ? row.metadata.description : ""),
          folderColor: typeof rootBucket?.folder_color === "string" ? rootBucket.folder_color : null,
          createdAt: row.created_at, thumbnailUrl,
          isOwner: isListingOwner,
          passwordProtected,
          accessRequired: passwordProtected && !isListingOwner,
        };
      }));
      let ownedPublicationIds: string[] = [];
      if (viewerUserId) {
        const { data: ownedRoots } = await admin.from("coolanas_files")
          .select("id").eq("owner_id", viewerUserId).eq("item_type", "folder");
        const ownedBucketIds = (ownedRoots ?? []).map((item: any) => item.id).filter(Boolean);
        const [ownedByPublisher, ownedByRoot] = await Promise.all([
          admin.from("coolanas_bucket_shop_publications")
            .select("id").eq("status", "published").eq("owner_id", viewerUserId),
          ownedBucketIds.length
            ? admin.from("coolanas_bucket_shop_publications")
                .select("id").eq("status", "published").in("bucket_id", ownedBucketIds)
            : Promise.resolve({data: [] as any[]})
        ]);
        const ownedIds = new Set<string>();
        for (const row of [...(ownedByPublisher.data ?? []), ...(ownedByRoot.data ?? [])]) {
          if (typeof row.id === "string") ownedIds.add(row.id);
        }
        ownedPublicationIds = [...ownedIds];
      }
      return json(200, { listings, ownedPublicationIds }, origin);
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

    if (action === "revoke") {
      const publicationId = cleanUuid(body.publicationId);
      if (!publicationId) return json(400, {error:"Invalid listing."}, origin);
      const {data: publication, error: publicationError} = await admin
        .from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,status,storage_prefix")
        .eq("id", publicationId)
        .maybeSingle();
      if (publicationError || !publication) return json(404, {error:"This listing no longer exists."}, origin);
      let mayRevoke = publication.owner_id === userId;
      if (!mayRevoke && publication.bucket_id) {
        const {data: rootBucket} = await admin.from("coolanas_files")
          .select("owner_id").eq("id", publication.bucket_id).maybeSingle();
        mayRevoke = rootBucket?.owner_id === userId;
      }
      if (!mayRevoke) return json(403, {error:"Only the publisher or original bucket owner can revoke this listing."}, origin);

      // Remove the actual public objects as well as the database publication.
      // Merely changing status leaves the unique live-publication record behind,
      // preventing this same bucket from being published again.
      if (typeof publication.storage_prefix === "string" && publication.storage_prefix) {
        await deletePrefix(publication.storage_prefix);
      }
      const {error: forkDeleteError} = await admin.from("coolanas_bucket_shop_forks")
        .delete().eq("publication_id", publicationId);
      if (forkDeleteError) throw forkDeleteError;
      const {error: publicationDeleteError} = await admin.from("coolanas_bucket_shop_publications")
        .delete().eq("id", publicationId);
      if (publicationDeleteError) throw publicationDeleteError;
      return json(200, {success:true, publicationId, deleted:true}, origin);
    }

    if (action === "verify_access") {
      const publicationId = cleanUuid(body.publicationId);
      const password = typeof body.password === "string" ? body.password.trim() : "";
      if (!publicationId || password.length < 4 || password.length > 128) {
        return json(400, {error:"Enter a password with at least 4 characters."}, origin);
      }
      const {data: publication, error: publicationError} = await admin
        .from("coolanas_bucket_shop_publications")
        .select("id,metadata,status")
        .eq("id", publicationId).eq("status", "published").single();
      if (publicationError || !publication) return json(404, {error:"This listing is unavailable."}, origin);
      const visibility = publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public";
      const passwordHash = publication.metadata?.passwordHash ?? publication.metadata?.accessCodeHash;
      const valid = visibility === "private" && typeof passwordHash === "string" && (
        publication.metadata?.passwordHash
          ? await hashPassword(password) === passwordHash
          : await hashAccessCode(password) === passwordHash
      );
      if (!valid) return json(403, {error:"Incorrect password."}, origin);

      // Persist the authenticated account's access grant on this publication.
      // Future downloads and forks are authorized by account ID, not by
      // resubmitting or retaining the plaintext password in the browser.
      const allowedUserIds = Array.isArray(publication.metadata?.allowedUserIds)
        ? publication.metadata.allowedUserIds.filter((id: unknown) => typeof id === "string")
        : [];
      if (!allowedUserIds.includes(userId)) {
        const nextMetadata = {
          ...(publication.metadata ?? {}),
          allowedUserIds: [...allowedUserIds, userId],
        };
        const {error: grantError} = await admin.from("coolanas_bucket_shop_publications")
          .update({metadata:nextMetadata})
          .eq("id", publicationId).eq("status", "published");
        if (grantError) throw grantError;
      }
      return json(200, {success:true, granted:true}, origin);
    }

    if (action === "download_zip") {
      const publicationId = cleanUuid(body.publicationId);
      if (!publicationId) return json(400, {error:"Invalid publication."}, origin);
      const {data:publication,error:publicationError} = await admin.from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,publication_type,bucket_name,storage_prefix,status,metadata")
        .eq("id",publicationId).eq("status","published").single();
      if (publicationError || !publication) return json(404,{error:"This listing is unavailable."},origin);
      const visibility = publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public";
      const passwordProtected = Boolean(publication.metadata?.passwordHash || publication.metadata?.accessCodeHash);
      if (visibility === "private") {
        if (!passwordProtected && publication.owner_id !== userId) {
          return json(403,{error:"This bucket is private to its owner."},origin);
        }
        if (passwordProtected) {
          const allowedUserIds = Array.isArray(publication.metadata?.allowedUserIds)
            ? publication.metadata.allowedUserIds
            : [];
          if (!allowedUserIds.includes(userId)) {
            return json(403,{error:"Unlock this bucket with its password before downloading."},origin);
          }
        }
      }

      if (publication.publication_type !== "live" || !publication.bucket_id) return json(404,{error:"This listing is unavailable."},origin);
      const {data:sourceBucket,error:sourceError} = await admin.from("coolanas_files")
        .select("id,owner_id,parent_id,name,item_type,storage_path")
        .eq("id",publication.bucket_id).eq("owner_id",publication.owner_id).eq("item_type","folder").single();
      if (sourceError || !sourceBucket || typeof sourceBucket.storage_path !== "string") {
        return json(410,{error:"The original bucket is no longer available."},origin);
      }
      const prefix = sourceBucket.storage_path.endsWith("/") ? sourceBucket.storage_path : sourceBucket.storage_path + "/";
      const entries = await loadBucketTree(admin,publication.owner_id,sourceBucket.id,prefix);
      const files = entries.filter((entry:any) => entry.type === "file" && typeof entry.storagePath === "string")
        .map((entry:any) => ({Key:entry.storagePath,relativePath:entry.relativePath}));
      if (!files.length) {
        return json(409,{error:"This bucket currently contains no files to download."},origin);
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
              let response;
              try {
                response = await s3.send(new GetObjectCommand({Bucket:b2Bucket,Key:object.Key}));
              } catch (error) {
                const storageError = error as {name?: string; Code?: string; $metadata?: {httpStatusCode?: number}};
                // Database metadata can outlive a removed B2 object. Do not let
                // one stale reference abort the entire ZIP after HTTP 200 has
                // already been sent; skip it and finish the rest of the archive.
                if (storageError?.name === "NoSuchKey" || storageError?.Code === "NoSuchKey" ||
                    storageError?.$metadata?.httpStatusCode === 404) {
                  console.warn("Bucket Shop download skipped missing B2 object:", object.Key);
                  continue;
                }
                throw error;
              }
              const source = response.Body?.transformToWebStream?.() ??
                response.Body as unknown as ReadableStream<Uint8Array> | undefined;
              if (!source) {
                console.warn("Bucket Shop download skipped object with empty body:", object.Key);
                continue;
              }
              const entry = new ZipPassThrough(object.relativePath);
              archive.add(entry);
              const reader = source.getReader();
              try {
                while (true) {
                  const {value,done} = await reader.read();
                  if (done) break;
                  if (value?.byteLength) {
                    totalBytes += value.byteLength;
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
          ...corsHeaders(origin),
          "Content-Type":"application/zip",
          "Content-Disposition":"attachment; filename=\"" + safeName + ".zip\"",
          "Cache-Control":"no-store",
          "X-Content-Type-Options":"nosniff",
        },
      });
    }

    if (action === "fork_open") {
      const forkId=cleanUuid(body.forkId);
      if(!forkId)return json(400,{error:"Invalid fork."},origin);
      const {data:fork,error:forkError}=await admin.from("coolanas_bucket_shop_forks")
        .select("id,publication_id").eq("id",forkId).eq("owner_id",userId).single();
      if(forkError||!fork)return json(404,{error:"Fork not found in your account."},origin);
      const {data:publication,error:publicationError}=await admin.from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,bucket_name,publication_type,status,storage_prefix")
        .eq("id",fork.publication_id).eq("status","published").single();
      if(publicationError||!publication||publication.publication_type!=="live"||!publication.bucket_id)
        return json(404,{error:"This live fork is no longer available."},origin);
      const {data:sourceBucket,error:sourceError}=await admin.from("coolanas_files")
        .select("id,owner_id,item_type,storage_path").eq("id",publication.bucket_id)
        .eq("owner_id",publication.owner_id).eq("item_type","folder").single();
      if(sourceError||!sourceBucket||typeof sourceBucket.storage_path!=="string")
        return json(410,{error:"The original bucket is no longer available."},origin);
      const prefix=sourceBucket.storage_path.endsWith("/")?sourceBucket.storage_path:sourceBucket.storage_path+"/";
      // Forks must remain browsable even if legacy source data contains
      // duplicate relative names. Keep source IDs/parent IDs so each item
      // retains a unique virtual identity in the fork workspace.
      const sourceEntries:Array<{id:string;parentId:string;type:"file"|"folder";path:string;storagePath?:string}>=[];
      let frontier=[sourceBucket.id];
      const folderPaths=new Map<string,string>([[sourceBucket.id,""]]);
      while(frontier.length) {
        const next:string[]=[];
        for(let start=0;start<frontier.length;start+=100) {
          const parentIds=frontier.slice(start,start+100);
          let offset=0;
          while(true) {
            const {data,error}=await admin.from("coolanas_files")
              .select("id,parent_id,name,item_type,storage_path")
              .eq("owner_id",publication.owner_id).in("parent_id",parentIds)
              .order("id").range(offset,offset+999);
            if(error)throw error;
            const children=data??[];
            for(const child of children) {
              if(child.item_type!=="folder"&&child.item_type!=="file")continue;
              const parentPath=folderPaths.get(child.parent_id);
              if(parentPath===undefined)throw new Error("A fork folder path could not be resolved.");
              const path=parentPath?parentPath+"/"+child.name:child.name;
              if(child.item_type==="folder") {
                folderPaths.set(child.id,path);next.push(child.id);
                sourceEntries.push({id:child.id,parentId:child.parent_id,type:"folder",path});
              } else {
                if(typeof child.storage_path!=="string"||!child.storage_path.startsWith(prefix))
                  throw new Error("A file in this bucket has an invalid storage location.");
                sourceEntries.push({id:child.id,parentId:child.parent_id,type:"file",path,storagePath:child.storage_path});
              }
              if(sourceEntries.length>10000)throw new Error("This bucket contains too many items to display.");
            }
            if(children.length<1000)break;
            offset+=1000;
          }
        }
        frontier=next;
      }
      const entries=await Promise.all(sourceEntries.map(async entry=>{
        if(entry.type==="folder")return {type:"folder",sourceId:entry.id,parentSourceId:entry.parentId,path:entry.path};
        return {type:"file",sourceId:entry.id,parentSourceId:entry.parentId,path:entry.path,url:await getSignedUrl(s3,new GetObjectCommand({
          Bucket:b2Bucket,Key:entry.storagePath!,ResponseContentDisposition:"inline",
        }),{expiresIn:900})};
      }));
      return json(200,{bucketName:publication.bucket_name,sourceBucketId:sourceBucket.id,entries},origin);
    }

    if (action === "resolve") {
      const publicationId = cleanUuid(body.publicationId);
      if (!publicationId) return json(400, { error: "Invalid publication." }, origin);
      const { data: publication, error: publicationError } = await admin
        .from("coolanas_bucket_shop_publications")
        .select("id,owner_id,bucket_id,bid,publication_type,bucket_name,owner_username,owner_uit,storage_prefix,status,metadata")
        .eq("id", publicationId).eq("status", "published").single();
      if (publicationError || !publication) return json(404, { error: "This listing is unavailable." }, origin);
      const visibility = publication.metadata?.visibility ?? publication.metadata?.config?.visibility ?? "public";
      const passwordProtected = Boolean(publication.metadata?.passwordHash || publication.metadata?.accessCodeHash);
      // The publisher must retain access to their own private listing.
      // Password verification is for other viewers, not the account that owns it.
      if (visibility === "private" && publication.owner_id !== userId) {
        if (!passwordProtected) {
          return json(403, { error: "This bucket is private to its owner." }, origin);
        }
        const suppliedCode = typeof body.accessCode === "string" ? body.accessCode.trim() : "";
        const passwordHash = publication.metadata?.passwordHash ?? publication.metadata?.accessCodeHash;
        const validPassword = typeof passwordHash === "string" && (
          publication.metadata?.passwordHash
            ? await hashPassword(suppliedCode) === passwordHash
            : /^[A-Z0-9]{12}$/i.test(suppliedCode) && await hashAccessCode(suppliedCode) === passwordHash
        );
        if (!validPassword) return json(403, {error:"Incorrect password."}, origin);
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
        return json(404, { error: "This listing is unavailable." }, origin);
      }
      const files = await Promise.all(entries.filter(entry => entry.type === "file" && entry.storagePath).map(async entry => ({
        path: entry.relativePath,
        url: await getSignedUrl(s3, new GetObjectCommand({
          Bucket: b2Bucket, Key: entry.storagePath!, ResponseContentDisposition: "attachment",
        }), { expiresIn: 900 }),
      })));
      return json(200, {bucketName:publication.bucket_name,type:"live",live:true,files},origin);
    }

    if (action === "fork") {
      const publicationId=cleanUuid(body.publicationId);
      if(!publicationId)return json(400,{error:"Invalid listing."},origin);
      const {data:p,error:e}=await admin.from("coolanas_bucket_shop_publications").select("id,owner_id,publication_type,status,metadata,bucket_name,owner_username,bid").eq("id",publicationId).eq("status","published").single();
      if(e||!p)return json(404,{error:"This listing is unavailable."},origin);
      if(p.publication_type!=="live")return json(400,{error:"One-time uploads are fixed downloads, not live forks."},origin);
      const visibility = p.metadata?.visibility ?? p.metadata?.config?.visibility ?? "public";
      if (visibility === "private") {
        const passwordProtected = Boolean(p.metadata?.passwordHash || p.metadata?.accessCodeHash);
        if (passwordProtected) {
          const allowedUserIds = Array.isArray(p.metadata?.allowedUserIds)
            ? p.metadata.allowedUserIds
            : [];
          if (!allowedUserIds.includes(userId)) {
            return json(403,{error:"Unlock this bucket with its password before forking."},origin);
          }
        } else if (p.owner_id !== userId) {
          return json(403,{error:"This bucket is private to its owner."},origin);
        }
      }
      const {data:fork,error}=await admin.from("coolanas_bucket_shop_forks").upsert({publication_id:publicationId,owner_id:userId},{onConflict:"publication_id,owner_id"}).select("id,publication_id,created_at").single();
      if(error)throw error;
      return json(200,{success:true,fork:{...fork,bucketName:p.bucket_name,ownerUsername:p.owner_username,bID:"#"+p.bid}},origin);
    }
    if (action === "my_forks") {
      const {data,error}=await admin.from("coolanas_bucket_shop_forks").select("id,publication_id,created_at,publication:coolanas_bucket_shop_publications(id,owner_id,bucket_id,bucket_name,owner_username,bid,publication_type,status)").eq("owner_id",userId).order("created_at",{ascending:false});
      if(error)throw error;
      // Fork cards are catalogue metadata only. Do not walk the owner's B2
      // prefix just to calculate a card size: that enumerates every object in
      // the bucket before the user has opened, downloaded, or forked anything.
      const forks = (data??[]).filter((r:any)=>r.publication?.status==="published").map((r:any)=>{
        const publication = r.publication;
        const storedSize = Number(publication?.metadata?.sizeBytes);
        return {
          id:r.id, publicationId:r.publication_id, createdAt:r.created_at,
          bucketName:publication.bucket_name, ownerUsername:publication.owner_username,
          bID:"#"+publication.bid, type:publication.publication_type,
          sizeBytes:Number.isFinite(storedSize) && storedSize >= 0 ? storedSize : null,
        };
      });
      return json(200,{forks},origin);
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
            .select("bucket_id,bid,publication_type,status,created_at,metadata")
            .eq("owner_id", userId).order("created_at", { ascending: false }),
        ]);
      if (identityError) throw identityError;
      if (publicationError) throw publicationError;

      // Materialise the user's public directory prefixes in B2. These are logical
      // prefixes only; the existing B2 bucket remains private.
      const directoryPrefixes = [
        "public/",
        "public/live/",
        "public/live/" + profile.uit + "/",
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
      const visibility = body.visibility === "private" ? "private" : "public";
      const password = visibility === "private" && typeof body.password === "string" ? body.password.trim() : "";
      if (visibility === "private" && (password.length < 4 || password.length > 128)) {
        return json(400, {error:"Password must be at least 4 characters."}, origin);
      }
      const description = typeof body.description === "string" ? body.description.trim().slice(0, 500) : "";
      const passwordHash = visibility === "private" ? await hashPassword(password) : null;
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

        const { data: existingPublications, error: existingError } = await admin.from("coolanas_bucket_shop_publications")
          .select("id,owner_uit,bid,publication_type,bucket_name,owner_username,storage_prefix,created_at,status,metadata")
          .eq("owner_internal_number", internalUserNumber).eq("owner_id", userId).eq("bucket_id", bucketRow.id)
          .eq("publication_type", "live");
        if (existingError) throw existingError;
        const activePublication = (existingPublications ?? []).find((row: any) => row.status === "published");
        if (activePublication) {
          // Publishing an already-live bucket updates its access settings and
          // description instead of returning a misleading duplicate-publication
          // error. The owner is verified above through the bucket identity.
          const updatedMetadata = {
            visibility, passwordHash, description,
            config: {
              version: 1, type: "live", visibility,
              password_protected: visibility === "private",
              owner_uit: profile.uit,
              bucket_id: "#" + requestedBid, bucket_name: bucketRow.name,
              versioned: false, published_at: new Date().toISOString(),
            },
            directory: {
              version: 1, type: "live", visibility,
              source: { uit: profile.uit, bID: "#" + requestedBid },
            },
          };
          const { error: updateError } = await admin.from("coolanas_bucket_shop_publications")
            .update({
              bucket_name: bucketRow.name,
              owner_username: username,
              owner_uit: profile.uit,
              metadata: updatedMetadata,
            }).eq("id", activePublication.id).eq("owner_id", userId);
          if (updateError) throw updateError;

          if (typeof activePublication.storage_prefix === "string" && activePublication.storage_prefix) {
            for (const [name, value] of Object.entries({
              "config.json": updatedMetadata.config,
              "directory.json": updatedMetadata.directory,
            })) {
              await s3.send(new PutObjectCommand({
                Bucket: b2Bucket,
                Key: activePublication.storage_prefix + name,
                Body: JSON.stringify(value, null, 2),
                ContentType: "application/json; charset=utf-8",
              }));
            }
          }
          return json(200, { success: true, updated: true, listing: {
            bID: "#" + activePublication.bid, type: "live", bucketName: bucketRow.name,
            ownerUsername: username, createdAt: activePublication.created_at,
          } }, origin);
        }

        // Clean up records left behind by the previous status-only revoke flow.
        // Those unpublished rows still occupy the bucket's unique publication slot.
        for (const stalePublication of existingPublications ?? []) {
          if (stalePublication.status === "published") continue;
          if (typeof stalePublication.storage_prefix === "string" && stalePublication.storage_prefix) {
            await deletePrefix(stalePublication.storage_prefix);
          }
          const {error: staleForkDeleteError} = await admin.from("coolanas_bucket_shop_forks")
            .delete().eq("publication_id", stalePublication.id);
          if (staleForkDeleteError) throw staleForkDeleteError;
          const {error: stalePublicationDeleteError} = await admin.from("coolanas_bucket_shop_publications")
            .delete().eq("id", stalePublication.id);
          if (stalePublicationDeleteError) throw stalePublicationDeleteError;
        }

        const storagePrefix = "public/live/" + profile.uit + "/#" + requestedBid + "/";
        const metadata = {
          visibility, passwordHash, description,
          config: {
            version: 1, type: "live", visibility,
            password_protected: visibility === "private",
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
          storagePrefix, createdAt: new Date().toISOString(),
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
    const objects = await listObjects(prefix, 100000);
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
            // Legacy folders can contain same-named siblings. Preserve every
            // object in downloads/resolution by assigning deterministic, collision-free
            // archive paths instead of failing the entire request.
            let exportName = String(child.name ?? "unnamed");
            let relativePath = parentPath ? parentPath + "/" + exportName : exportName;
            let duplicateIndex = 2;
            while (seenPaths.has(relativePath)) {
              const dot = child.item_type === "file" ? exportName.lastIndexOf(".") : -1;
              const stem = dot > 0 ? exportName.slice(0, dot) : exportName;
              const extension = dot > 0 ? exportName.slice(dot) : "";
              const suffixName = stem + " (" + duplicateIndex + ")" + extension;
              relativePath = parentPath ? parentPath + "/" + suffixName : suffixName;
              duplicateIndex++;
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