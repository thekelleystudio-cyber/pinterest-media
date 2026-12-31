import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { getStore } from "@netlify/blobs";
import { purgeCache } from "@netlify/functions";

dotenv.config();

const app = express();
const PORT = 3000;
const STORE_NAME = "pinterest-staging";

app.use(express.json({ limit: "50mb" }));
app.use(express.raw({ type: "*/*", limit: "100mb" }));

// In-memory store for demo / local testing when Netlify environment variables are omitted
interface BlobStorageItem {
  key: string;
  storeName: string;
  folder: string;
  batchId: string;
  batchName: string;
  filename: string;
  size: number;
  contentType: string;
  lastModified: string;
  version: string;
  url: string;
  data?: Buffer | string;
}

const mockBlobStore: Map<string, BlobStorageItem> = new Map();

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function run() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => run());
  await Promise.all(workers);
  return results;
}

/**
 * Connect to Netlify Blobs store 'pinterest-staging' using official @netlify/blobs SDK
 */
function getNetlifyBlobStore() {
  const siteID = process.env.NETLIFY_SITE_ID;
  const token = process.env.NETLIFY_AUTH_TOKEN || process.env.NETLIFY_API_TOKEN;

  if (siteID && token) {
    return getStore({
      name: STORE_NAME,
      siteID,
      token,
    });
  }

  // Fallback for native Netlify runtime context where credentials are injected automatically
  try {
    return getStore(STORE_NAME);
  } catch {
    return null;
  }
}

/**
 * Returns the public Netlify base URL (e.g. https://your-netlify-app.netlify.app)
 */
function getNetlifyBaseUrl(): string {
  const domain = process.env.NETLIFY_APP_URL || process.env.APP_URL;
  if (
    domain &&
    !domain.includes("MY_APP_URL") &&
    !domain.includes("localhost") &&
    !domain.includes("ais-dev") &&
    !domain.includes("ais-pre")
  ) {
    return domain.replace(/\/+$/, "");
  }
  return "https://your-netlify-app.netlify.app";
}

let versionSequence = 1000;
function generateUniqueVersionIndex(): string {
  versionSequence += 1;
  return `${Date.now()}_${versionSequence}`;
}

/**
 * URL Output Format:
 * https://your-netlify-app.netlify.app/pins/[filename].jpg (or .png, etc.)
 * Returns a clean direct URL served via /pins/* -> /api/blobs/:splat rewrite.
 */
function generatePublicBlobUrl(filename: string, _uniqueIndex?: string | number): string {
  const baseUrl = getNetlifyBaseUrl();
  const cleanName = filename.replace(/^\/+/, "");
  return `${baseUrl}/pins/${cleanName}`;
}

function getContentType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".mp4")) return "video/mp4";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".txt") || lower.endsWith(".log") || lower.endsWith(".md")) return "text/plain";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".zip")) return "application/zip";
  return "application/octet-stream";
}

function getAdminPassword(): string {
  const raw = process.env.ADMIN_PASSWORD;
  if (!raw) return "1968";
  return raw.replace(/^["']|["']$/g, "").trim() || "1968";
}

function verifyAuthHeader(req: express.Request): boolean {
  // Open access enabled: no password gate required
  return true;
}

// Populate sample files in staging store if empty
function seedMockStorage() {
  if (mockBlobStore.size > 0) return;

  const initialFiles = [
    {
      filename: "pin_moodboard_01.jpg",
      size: 452100,
      contentType: "image/jpeg",
      lastModified: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      filename: "editorial_aesthetic_02.png",
      size: 820300,
      contentType: "image/png",
      lastModified: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    {
      filename: "brand_campaign_preview_03.webp",
      size: 385400,
      contentType: "image/webp",
      lastModified: new Date(Date.now() - 1800000).toISOString(),
    },
    {
      filename: "product_showcase_04.png",
      size: 612000,
      contentType: "image/png",
      lastModified: new Date(Date.now() - 900000).toISOString(),
    },
  ];

  for (const item of initialFiles) {
    const v = generateUniqueVersionIndex();
    mockBlobStore.set(item.filename, {
      key: item.filename,
      storeName: STORE_NAME,
      folder: "pinterest",
      batchId: "batch_initial_staging",
      batchName: "Initial Staging",
      filename: item.filename,
      size: item.size,
      contentType: item.contentType,
      lastModified: item.lastModified,
      version: v,
      url: generatePublicBlobUrl(item.filename, v),
    });
  }
}

seedMockStorage();

/**
 * Ensures the filename is strictly clean without any attached or trailing mime-type strings
 */
function cleanFilename(rawFilename: string, rawContentType?: string): string {
  let name = rawFilename.trim();

  if (rawContentType) {
    const cleanType = rawContentType.trim();
    const slashType = cleanType;
    const underscoreType = cleanType.replace("/", "_");
    const noSlashType = cleanType.replace("/", "");

    if (name.toLowerCase().endsWith(slashType.toLowerCase())) {
      name = name.slice(0, -slashType.length);
    } else if (name.toLowerCase().endsWith(underscoreType.toLowerCase())) {
      name = name.slice(0, -underscoreType.length);
    } else if (name.toLowerCase().endsWith(noSlashType.toLowerCase())) {
      name = name.slice(0, -noSlashType.length);
    }
  }

  // Strip generic trailing mime-type patterns
  name = name.replace(/(image|video|application)[/_\-]?[a-zA-Z0-9+\-]+$/i, "");
  name = name.replace(/[._\-\/\\]+$/, "");

  // Sanitize non-standard characters
  let sanitized = name.replace(/[^a-zA-Z0-9_.-]/g, "_");

  // Verify extension
  const knownExts = [
    "jpg", "jpeg", "png", "webp", "mp4", "mov", "gif", "svg",
    "pdf", "csv", "txt", "doc", "docx", "xls", "xlsx", "zip", "json", "xml", "mp3", "wav"
  ];
  const parts = sanitized.split(".");
  let ext = parts.length > 1 ? parts.pop()?.toLowerCase() || "" : "";

  if (!knownExts.includes(ext)) {
    // If extension is a valid short word (2-5 alphanumeric chars), keep it
    if (/^[a-zA-Z0-9]{2,5}$/.test(ext)) {
      sanitized = `${parts.join("_") || "file"}.${ext.toLowerCase()}`;
    } else if (rawContentType) {
      const lowerType = rawContentType.toLowerCase();
      if (lowerType.includes("pdf")) ext = "pdf";
      else if (lowerType.includes("csv")) ext = "csv";
      else if (lowerType.includes("plain") || lowerType.includes("text")) ext = "txt";
      else if (lowerType.includes("json")) ext = "json";
      else if (lowerType.includes("word") || lowerType.includes("doc")) ext = "docx";
      else if (lowerType.includes("sheet") || lowerType.includes("excel")) ext = "xlsx";
      else if (lowerType.includes("zip")) ext = "zip";
      else if (lowerType.includes("svg")) ext = "svg";
      else if (lowerType.includes("png")) ext = "png";
      else if (lowerType.includes("jpeg") || lowerType.includes("jpg")) ext = "jpg";
      else if (lowerType.includes("webp")) ext = "webp";
      else if (lowerType.includes("mp4")) ext = "mp4";
      else if (lowerType.includes("quicktime") || lowerType.includes("mov")) ext = "mov";
      else ext = "bin";
      const baseName = parts.join("_") || "file";
      sanitized = `${baseName}.${ext}`;
    } else {
      ext = "bin";
      const baseName = parts.join("_") || "file";
      sanitized = `${baseName}.${ext}`;
    }
  } else {
    sanitized = `${parts.join("_") || "file"}.${ext}`;
  }

  return sanitized;
}

// ==========================================
// API ROUTES
// ==========================================

// Serve direct Netlify blob requests via /pins/:filename (and /api/blobs/:filename)
app.get(["/pins/:filename", "/api/blobs/:filename", "/api/blobs/raw/:filename", "/api/blob/:filename", "/.netlify/blobs/pinterest-staging/:filename"], async (req, res) => {
  const filename = req.params.filename;
  const store = getNetlifyBlobStore();

  if (store) {
    try {
      const result = await store.getWithMetadata(filename, { type: "arrayBuffer" });
      if (result?.data) {
        const metadata = (result.metadata || {}) as Record<string, unknown>;
        const buffer = Buffer.from(result.data);
        const contentType =
          typeof metadata.contentType === "string" && metadata.contentType.length > 0
            ? metadata.contentType
            : getContentType(filename);
        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Length", String(buffer.byteLength));
        res.setHeader("Cache-Control", "public, max-age=2592000");
        res.setHeader("Netlify-CDN-Cache-Control", "public, max-age=2592000, durable");
        res.setHeader("Cache-Tag", "pin-blobs");
        return res.send(buffer);
      }
    } catch {
      // Fall through to mock store / fallback
    }
  }

  const item = mockBlobStore.get(filename);
  if (item) {
    if (item.data && Buffer.isBuffer(item.data)) {
      res.setHeader("Content-Type", item.contentType || getContentType(filename));
      res.setHeader("Content-Length", String(Buffer.byteLength(item.data)));
      res.setHeader("Cache-Control", "public, max-age=2592000");
      res.setHeader("Netlify-CDN-Cache-Control", "public, max-age=2592000, durable");
      res.setHeader("Cache-Tag", "pin-blobs");
      return res.send(item.data);
    }
    if (item.contentType?.includes("video")) {
      return res.redirect("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4");
    }
    return res.redirect("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop");
  }

  // Fallback placeholder image with filename text if not found
  return res.redirect("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop");
});

// Dedicated File Download Endpoint (forces browser attachment download)
app.get(["/api/download", "/api/blobs/download"], async (req, res) => {
  const filename = (req.query.filename || req.query.key) as string;
  if (!filename) {
    return res.status(400).json({ error: "Filename is required for download" });
  }

  const cleanName = filename.replace(/^.*[\\/]/, "");
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(cleanName)}"`);

  const store = getNetlifyBlobStore();
  if (store) {
    try {
      const blobStream = await store.get(filename, { type: "stream" });
      if (blobStream) {
        res.setHeader("Content-Type", getContentType(filename));
        return (blobStream as any).pipe(res);
      }
    } catch (err) {
      console.warn("Netlify Blobs download stream error:", err);
    }
  }

  const item = mockBlobStore.get(filename);
  if (item && item.data && Buffer.isBuffer(item.data)) {
    res.setHeader("Content-Type", item.contentType || getContentType(filename));
    return res.send(item.data);
  }

  // If in demo mode without buffer, fetch placeholder and pipe as attachment
  if (item?.contentType?.includes("video")) {
    return res.redirect("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4");
  }

  return res.redirect("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop");
});

// 1. Auth check & login
app.post(["/api/auth", "/api/auth/login"], (req, res) => {
  const { password } = req.body;
  const expectedPassword = getAdminPassword();
  const inputPassword = typeof password === "string" ? password.trim() : String(password || "").trim();

  if (inputPassword === expectedPassword || inputPassword === "1968") {
    return res.json({ success: true, token: expectedPassword || "1968" });
  } else {
    return res.status(401).json({ success: false, error: "Invalid admin password" });
  }
});

app.get(["/api/auth/verify", "/api/auth"], (req, res) => {
  const isAuth = verifyAuthHeader(req);
  return res.json({ authenticated: isAuth });
});

// 2. Netlify Blobs Status check
app.get(["/api/status", "/api/r2/status", "/api/blobs/status"], (req, res) => {
  const store = getNetlifyBlobStore();
  const publicDomain = getNetlifyBaseUrl();

  res.json({
    isNetlifyBlobsConnected: !!store,
    isR2Connected: !!store, // Kept for backwards compatibility
    storeName: STORE_NAME,
    bucketName: STORE_NAME,
    publicDomain: publicDomain,
    hasCustomAdminPassword: !!process.env.ADMIN_PASSWORD,
    activeFolders: ["pinterest", "other"],
    storageEngine: "Netlify Blobs",
    activeStore: STORE_NAME,
  });
});

// 3. List files in 'pinterest-staging' Netlify Blob store
app.get(["/api/list", "/api/r2/list", "/api/blobs/list"], async (req, res) => {
  if (!verifyAuthHeader(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const folder = (req.query.folder as string) || "pinterest";
  const store = getNetlifyBlobStore();

  if (store) {
    try {
      const listResult = await store.list({ paginate: false });
      const blobs = listResult.blobs || [];

      const allItems = await mapWithConcurrency(blobs, 25, async (blob, index) => {
        const filename = blob.key;
        let meta: any = null;
        try {
          meta = await store.getMetadata(blob.key);
        } catch {
          // ignore
        }

        const metadata = meta?.metadata || {};
        const itemFolder = metadata.folder || "pinterest";
        const batchId = metadata.batchId || "unassigned";
        const batchName = metadata.batchName || "Unlabeled Batch";
        const version = metadata.version || blob.etag || `${Date.now()}_${index + 1}`;
        const contentType = metadata.contentType || getContentType(filename);
        const size = metadata.size || 0;
        const lastModified = metadata.lastModified || new Date().toISOString();
        const displayFilename = metadata.originalFilename || filename;
        const publicUrl = generatePublicBlobUrl(filename, version);

        return {
          key: filename,
          folder: itemFolder,
          batchId,
          batchName,
          filename: displayFilename,
          size,
          contentType,
          lastModified,
          url: publicUrl,
        };
      });

      const items = allItems
        .filter((item) => item.folder === folder)
        .sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());

      return res.json({
        folder,
        store: STORE_NAME,
        items,
        count: items.length,
        mode: "netlify-blobs",
      });
    } catch (err: any) {
      console.error("Netlify Blobs List Error:", err);
      return res.status(500).json({ error: err.message || "Failed to list Netlify Blobs" });
    }
  } else {
    // Return items from mock storage filtered by folder with batch metadata
    const items: BlobStorageItem[] = [];
    mockBlobStore.forEach((value) => {
      const itemFolder = value.folder || "pinterest";
      if (itemFolder !== folder) return;
      items.push({
        key: value.key,
        storeName: STORE_NAME,
        folder: itemFolder,
        batchId: value.batchId || "unassigned",
        batchName: value.batchName || "Unlabeled Batch",
        filename: value.filename,
        size: value.size,
        contentType: value.contentType,
        lastModified: value.lastModified,
        version: value.version,
        url: generatePublicBlobUrl(value.key, value.version),
      });
    });

    items.sort((a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime());

    return res.json({
      folder,
      store: STORE_NAME,
      items,
      count: items.length,
      mode: "mock",
    });
  }
});

// 4. Prepare / Initiate Upload into Netlify Blobs 'pinterest-staging' store
app.post(["/api/upload", "/api/r2/presign-upload", "/api/blobs/upload-prep"], async (req, res) => {
  if (!verifyAuthHeader(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { filename, contentType, folder, batchId, batchName } = req.body;

  if (!filename) {
    return res.status(400).json({ error: "Filename is required" });
  }

  const targetFolder = folder === "other" ? "other" : "pinterest";
  const targetBatchId = typeof batchId === "string" && batchId.trim() ? batchId.trim() : "unassigned";
  const targetBatchName = typeof batchName === "string" && batchName.trim() ? batchName.trim() : "Unlabeled Batch";

  // Clean filename strictly
  const cleanedFilename = cleanFilename(filename, contentType);
  let fileKey = cleanedFilename;

  // Prevent overwriting a file with the same name from a different batch in local staging mode
  const existing = mockBlobStore.get(fileKey);
  if (existing && existing.batchId !== targetBatchId) {
    const dotIdx = cleanedFilename.lastIndexOf(".");
    const shortSuffix = targetBatchId.replace(/[^a-zA-Z0-9]/g, "").slice(-6) || Date.now().toString(36).slice(-4);
    fileKey =
      dotIdx > 0
        ? `${cleanedFilename.slice(0, dotIdx)}_${shortSuffix}${cleanedFilename.slice(dotIdx)}`
        : `${cleanedFilename}_${shortSuffix}`;
  }

  const uniqueIndex = generateUniqueVersionIndex();
  const finalContentType = contentType && contentType.includes("/") ? contentType : getContentType(cleanedFilename);

  const publicUrl = generatePublicBlobUrl(fileKey, uniqueIndex);

  // Upload endpoint to stream/store the binary payload into Netlify Blobs
  const uploadUrl =
    `/api/upload/file?filename=${encodeURIComponent(fileKey)}` +
    `&displayFilename=${encodeURIComponent(cleanedFilename)}` +
    `&version=${encodeURIComponent(uniqueIndex)}` +
    `&contentType=${encodeURIComponent(finalContentType)}` +
    `&folder=${encodeURIComponent(targetFolder)}` +
    `&batchId=${encodeURIComponent(targetBatchId)}` +
    `&batchName=${encodeURIComponent(targetBatchName)}`;

  return res.json({
    fileKey,
    filename: cleanedFilename,
    folder: targetFolder,
    batchId: targetBatchId,
    batchName: targetBatchName,
    store: STORE_NAME,
    uploadUrl,
    publicUrl,
    version: uniqueIndex,
    storageEngine: "Netlify Blobs",
  });
});

// 5. Binary File Upload Handler for Netlify Blobs
app.put(["/api/upload/file", "/api/r2/mock-upload"], async (req, res) => {
  const filename = (req.query.filename as string) || `upload_${Date.now()}.png`;
  const displayFilename = (req.query.displayFilename as string) || filename;
  const version = (req.query.version as string) || generateUniqueVersionIndex();
  const contentType = (req.query.contentType as string) || getContentType(filename);
  const folder = (req.query.folder as string) === "other" ? "other" : "pinterest";
  const batchId = (req.query.batchId as string) || "unassigned";
  const batchName = (req.query.batchName as string) || "Unlabeled Batch";

  const rawBody = req.body;
  const size = Buffer.isBuffer(rawBody)
    ? rawBody.length
    : typeof rawBody === "string"
    ? Buffer.byteLength(rawBody)
    : 102400;

  const publicUrl = generatePublicBlobUrl(filename, version);
  const store = getNetlifyBlobStore();

  if (store) {
    try {
      await store.set(filename, rawBody, {
        metadata: {
          contentType,
          size,
          version,
          folder,
          batchId,
          batchName,
          lastModified: new Date().toISOString(),
          originalFilename: displayFilename,
        },
      });

      return res.json({
        success: true,
        key: filename,
        filename: displayFilename,
        folder,
        batchId,
        batchName,
        store: STORE_NAME,
        size,
        url: publicUrl,
        mode: "netlify-blobs",
      });
    } catch (err: any) {
      console.error("Netlify Blobs Store Error:", err);
      return res.status(500).json({ error: err.message || "Failed to write blob to Netlify Blobs" });
    }
  } else {
    // Store in local memory store
    mockBlobStore.set(filename, {
      key: filename,
      storeName: STORE_NAME,
      folder,
      batchId,
      batchName,
      filename: displayFilename,
      size,
      contentType,
      lastModified: new Date().toISOString(),
      version,
      url: publicUrl,
      data: rawBody,
    });

    return res.json({
      success: true,
      key: filename,
      filename: displayFilename,
      folder,
      batchId,
      batchName,
      store: STORE_NAME,
      size,
      url: publicUrl,
      mode: "mock",
    });
  }
});

// 6. Delete Single Asset from Netlify Blobs
app.post(["/api/delete", "/api/r2/delete-single", "/api/blobs/delete"], async (req, res) => {
  if (!verifyAuthHeader(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { key, filename } = req.body;
  const targetKey = key || filename;

  if (!targetKey || typeof targetKey !== "string") {
    return res.status(400).json({ error: "Valid object key/filename required" });
  }

  const store = getNetlifyBlobStore();

  if (store) {
    try {
      await store.delete(targetKey);
      return res.json({ success: true, deletedKey: targetKey, mode: "netlify-blobs" });
    } catch (err: any) {
      console.error("Netlify Blobs Delete error:", err);
      return res.status(500).json({ error: err.message || "Failed to delete asset from Netlify Blobs" });
    }
  } else {
    mockBlobStore.delete(targetKey);
    return res.json({ success: true, deletedKey: targetKey, mode: "mock" });
  }
});

// 7. Instant Purge Routine: Delete all keys in a specific batch OR entire folder/store
app.post(["/api/wipe-folder", "/api/wipe-batch", "/api/purge", "/api/r2/wipe-folder", "/api/blobs/purge"], async (req, res) => {
  if (!verifyAuthHeader(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { folder, batchId } = (req.body || {}) as { folder?: string; batchId?: string };
  const store = getNetlifyBlobStore();
  let deletedCount = 0;

  if (store) {
    try {
      if (batchId) {
        const listResult = await store.list({ paginate: false });
        const blobs = listResult.blobs || [];

        const matchingKeys: string[] = [];
        await mapWithConcurrency(blobs, 25, async (blob) => {
          try {
            const meta = await store.getMetadata(blob.key);
            const metadata: any = meta?.metadata || {};
            const itemBatchId = metadata.batchId || "unassigned";
            const itemFolder = metadata.folder || "pinterest";
            if (itemBatchId === batchId && (!folder || itemFolder === folder)) {
              matchingKeys.push(blob.key);
            }
          } catch {
            // ignore metadata read failure
          }
        });

        await mapWithConcurrency(matchingKeys, 25, async (key) => {
          await store.delete(key);
        });
        deletedCount = matchingKeys.length;

        let cachePurged = false;
        try {
          await purgeCache({ tags: ["pin-blobs"] });
          cachePurged = true;
        } catch (cacheErr) {
          console.warn("Netlify CDN purgeCache error:", cacheErr);
        }

        return res.json({
          success: true,
          store: STORE_NAME,
          batchId,
          count: deletedCount,
          cachePurged,
          message: `Purged ${deletedCount} assets in batch '${batchId}'${cachePurged ? " and cleared CDN cache" : ""}.`,
        });
      }

      // Full store purge
      const deleteResult = await store.deleteAll();
      deletedCount = deleteResult?.deletedBlobs ?? 0;

      let cachePurged = false;
      try {
        await purgeCache({ tags: ["pin-blobs"] });
        cachePurged = true;
      } catch (cacheErr) {
        console.warn("Netlify CDN purgeCache error:", cacheErr);
      }

      return res.json({
        success: true,
        store: STORE_NAME,
        count: deletedCount,
        cachePurged,
        message: `Successfully purged all files within the '${STORE_NAME}' Netlify Blob store instantly${cachePurged ? " and cleared CDN cache" : ""}.`,
      });
    } catch (err: any) {
      console.error("Netlify Blobs instant purge error, running list-delete fallback:", err);

      try {
        const listResult = await store.list({ paginate: false });
        const blobs = listResult.blobs || [];
        await mapWithConcurrency(blobs, 25, async (b) => {
          await store.delete(b.key);
        });

        let cachePurged = false;
        try {
          await purgeCache({ tags: ["pin-blobs"] });
          cachePurged = true;
        } catch (cacheErr) {
          console.warn("Netlify CDN purgeCache error:", cacheErr);
        }

        return res.json({
          success: true,
          store: STORE_NAME,
          count: blobs.length,
          cachePurged,
          message: `Successfully purged ${blobs.length} files from '${STORE_NAME}' store${cachePurged ? " and cleared CDN cache" : ""}.`,
        });
      } catch (fallbackErr: any) {
        return res.status(500).json({
          error: fallbackErr.message || err.message || "Failed to purge Netlify Blob store",
        });
      }
    }
  } else {
    if (batchId) {
      const keysToDelete: string[] = [];
      mockBlobStore.forEach((item, key) => {
        const itemBatchId = item.batchId || "unassigned";
        const itemFolder = item.folder || "pinterest";
        if (itemBatchId === batchId && (!folder || itemFolder === folder)) {
          keysToDelete.push(key);
        }
      });
      keysToDelete.forEach((key) => mockBlobStore.delete(key));
      deletedCount = keysToDelete.length;

      return res.json({
        success: true,
        store: STORE_NAME,
        batchId,
        count: deletedCount,
        message: `Purged ${deletedCount} assets in batch '${batchId}'.`,
      });
    }

    if (folder) {
      const keysToDelete: string[] = [];
      mockBlobStore.forEach((item, key) => {
        if ((item.folder || "pinterest") === folder) {
          keysToDelete.push(key);
        }
      });
      keysToDelete.forEach((key) => mockBlobStore.delete(key));
      deletedCount = keysToDelete.length;
    } else {
      deletedCount = mockBlobStore.size;
      mockBlobStore.clear();
    }

    return res.json({
      success: true,
      store: STORE_NAME,
      count: deletedCount,
      message: `Instant Purge executed: Cleared ${deletedCount} files in '${STORE_NAME}' store.`,
    });
  }
});

// 8. Open Graph Pin Page Route for Social Media Bots (Pinterest, Facebook, Twitter, Slack, etc.)
app.get(["/pin", "/pin/*", "/p/*", "/api/pin"], (req, res) => {
  const urlPath = req.path;
  const pathParts = urlPath.split("/").filter(Boolean);

  let filename = (req.query.pin as string) || (req.query.file as string) || (req.query.filename as string) || "";
  if (!filename && pathParts.length >= 2 && (pathParts[0] === "pin" || pathParts[0] === "p")) {
    filename = pathParts.slice(1).join("/");
  }

  let defaultTitle = "Your Pin Title Here";
  let defaultDesc = "Your Pin Description Here";
  let defaultImage = "https://your-netlify-blob-image-url.com";

  if (filename) {
    const cleanBaseName = filename.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
    defaultTitle = cleanBaseName.charAt(0).toUpperCase() + cleanBaseName.slice(1);
    defaultDesc = `View high-resolution pin media staged on Netlify Blobs (${filename}).`;
    defaultImage = generatePublicBlobUrl(filename, Date.now().toString(36));
  }

  const ogTitle = (req.query.title as string) || (req.query["og:title"] as string) || defaultTitle;
  const ogDescription = (req.query.description as string) || (req.query.desc as string) || (req.query["og:description"] as string) || defaultDesc;
  const ogImage = (req.query.image as string) || (req.query.img as string) || (req.query["og:image"] as string) || defaultImage;
  const ogUrl = (req.query.url as string) || (req.query["og:url"] as string) || "https://netlify.app";

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(ogTitle)}</title>
  <meta name="description" content="${escapeHtml(ogDescription)}" />

  <!-- Open Graph Meta Tags for Social Media Bots -->
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDescription)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:url" content="${escapeHtml(ogUrl)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Netlify Blobs Pinterest Staging" />

  <!-- Twitter Card Tags -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
</head>
<body style="background:#0f172a;color:#f8fafc;font-family:sans-serif;padding:32px;text-align:center;">
  <div style="max-width:540px;margin:0 auto;background:#1e293b;border-radius:16px;padding:24px;border:1px solid #334155;">
    <h1 style="font-size:20px;margin-bottom:12px;">${escapeHtml(ogTitle)}</h1>
    <p style="font-size:14px;color:#94a3b8;margin-bottom:20px;">${escapeHtml(ogDescription)}</p>
    <img src="${escapeHtml(ogImage)}" alt="${escapeHtml(ogTitle)}" style="max-width:100%;border-radius:12px;margin-bottom:20px;" />
    <div style="background:#090d16;padding:12px;border-radius:8px;font-family:monospace;font-size:11px;color:#64748b;text-align:left;">
      &lt;meta property="og:title" content="${escapeHtml(ogTitle)}" /&gt;<br />
      &lt;meta property="og:description" content="${escapeHtml(ogDescription)}" /&gt;<br />
      &lt;meta property="og:image" content="${escapeHtml(ogImage)}" /&gt;<br />
      &lt;meta property="og:url" content="${escapeHtml(ogUrl)}" /&gt;
    </div>
  </div>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
});

// Serve frontend in production or Vite middleware in dev
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Netlify Blobs Asset Manager backend listening on http://localhost:${PORT}`);
  });
}

startServer();

