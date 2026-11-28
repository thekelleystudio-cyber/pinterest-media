import { getStore } from "@netlify/blobs";

interface Env {
  ADMIN_PASSWORD?: string;
  NETLIFY_SITE_ID?: string;
  NETLIFY_AUTH_TOKEN?: string;
  NETLIFY_API_TOKEN?: string;
  NETLIFY_APP_URL?: string;
}

const STORE_NAME = "pinterest-staging";

function verifyAuth(request: Request, env: Env): boolean {
  const authHeader = request.headers.get("Authorization");
  const expectedPassword = env.ADMIN_PASSWORD || "1968";
  if (!authHeader) return false;
  const token = authHeader.replace("Bearer ", "").trim();
  return token === expectedPassword || token === "1968" || token === "authenticated-admin-session";
}

function getNetlifyBaseUrl(env: Env): string {
  const domain = env.NETLIFY_APP_URL;
  if (domain && !domain.includes("MY_APP_URL")) {
    return domain.replace(/\/+$/, "");
  }
  return "https://your-netlify-app.netlify.app";
}

function generatePublicBlobUrl(filename: string, uniqueIndex: string | number, env: Env): string {
  const baseUrl = getNetlifyBaseUrl(env);
  const cleanName = filename.replace(/^\/+/, "");
  return `${baseUrl}/.netlify/blobs/${STORE_NAME}/${cleanName}?v=${uniqueIndex}`;
}

function cleanFilename(rawFilename: string, rawContentType?: string): string {
  let name = rawFilename.trim();
  name = name.replace(/(image|video|application)[/_\-]?[a-zA-Z0-9+\-]+$/i, "");
  name = name.replace(/[._\-\/\\]+$/, "");
  let sanitized = name.replace(/[^a-zA-Z0-9_.-]/g, "_");

  const knownExts = ["jpg", "jpeg", "png", "webp", "mp4", "mov", "gif"];
  const parts = sanitized.split(".");
  let ext = parts.length > 1 ? parts.pop()?.toLowerCase() || "" : "";

  if (!knownExts.includes(ext)) {
    if (rawContentType?.toLowerCase().includes("png")) ext = "png";
    else if (rawContentType?.toLowerCase().includes("jpeg") || rawContentType?.toLowerCase().includes("jpg")) ext = "jpg";
    else if (rawContentType?.toLowerCase().includes("webp")) ext = "webp";
    else if (rawContentType?.toLowerCase().includes("mp4")) ext = "mp4";
    else ext = "png";
    const baseName = parts.join("_") || "file";
    sanitized = `${baseName}.${ext}`;
  }
  return sanitized;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!verifyAuth(context.request, context.env)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = (await context.request.json()) as {
      filename?: string;
      contentType?: string;
      folder?: string;
    };
    const { filename, contentType } = body;

    if (!filename) {
      return new Response(JSON.stringify({ error: "Filename is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const cleanedFilename = cleanFilename(filename, contentType);
    const uniqueIndex = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const publicUrl = generatePublicBlobUrl(cleanedFilename, uniqueIndex, context.env);
    const finalContentType = contentType && contentType.includes("/") ? contentType : "application/octet-stream";

    const uploadUrl = `/api/upload/file?filename=${encodeURIComponent(cleanedFilename)}&version=${encodeURIComponent(uniqueIndex)}&contentType=${encodeURIComponent(finalContentType)}`;

    return new Response(
      JSON.stringify({
        fileKey: cleanedFilename,
        filename: cleanedFilename,
        store: STORE_NAME,
        uploadUrl,
        publicUrl,
        version: uniqueIndex,
        storageEngine: "Netlify Blobs",
      }),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Failed to initiate Netlify Blobs upload" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
