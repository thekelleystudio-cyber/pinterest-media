import { getStore } from "@netlify/blobs";

export const STORE_NAME = "pinterest-staging";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Length, X-Requested-With",
};

export function getBlobStore() {
  const siteID = process.env.NETLIFY_SITE_ID;
  const token = process.env.NETLIFY_AUTH_TOKEN || process.env.NETLIFY_API_TOKEN;

  if (siteID && token) {
    return getStore({
      name: STORE_NAME,
      siteID,
      token,
    });
  }

  try {
    return getStore(STORE_NAME);
  } catch (err) {
    console.warn("Netlify Blobs automatic initialization fallback:", err);
    return null;
  }
}

export function getContentType(filename: string): string {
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
  if (lower.endsWith(".mp3")) return "audio/mpeg";
  if (lower.endsWith(".wav")) return "audio/wav";
  return "application/octet-stream";
}

export function cleanFilename(rawFilename: string, rawContentType?: string): string {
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

export function getBaseUrl(request: Request): string {
  const envUrl = process.env.NETLIFY_APP_URL || process.env.URL || process.env.DEPLOY_URL;
  if (envUrl && !envUrl.includes("MY_APP_URL")) {
    return envUrl.replace(/\/+$/, "");
  }
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  if (host && !host.includes("localhost")) {
    return `${proto}://${host}`;
  }
  return "https://your-netlify-app.netlify.app";
}

export function generatePublicBlobUrl(filename: string, uniqueIndex: string | number, request: Request): string {
  const baseUrl = getBaseUrl(request);
  const cleanName = filename.replace(/^\/+/, "");
  return `${baseUrl}/api/blobs/${cleanName}?v=${uniqueIndex}`;
}

export async function mapWithConcurrency<T, R>(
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
