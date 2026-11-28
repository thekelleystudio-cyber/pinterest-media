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

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!verifyAuth(context.request, context.env)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const siteID = context.env.NETLIFY_SITE_ID;
  const token = context.env.NETLIFY_AUTH_TOKEN || context.env.NETLIFY_API_TOKEN;

  try {
    let store;
    if (siteID && token) {
      store = getStore({
        name: STORE_NAME,
        siteID,
        token,
      });
    } else {
      try {
        store = getStore(STORE_NAME);
      } catch {
        store = null;
      }
    }

    if (store) {
      const listResult = await store.list({ paginate: false });
      const blobs = listResult.blobs || [];

      const items = await Promise.all(
        blobs.map(async (blob, index) => {
          const filename = blob.key;
          let meta: any = null;
          try {
            meta = await store.getMetadata(blob.key);
          } catch {
            // ignore
          }

          const metadata = meta?.metadata || {};
          const version = metadata.version || blob.etag || `${Date.now()}_${index + 1}`;
          const contentType = metadata.contentType || "image/png";
          const size = metadata.size || 0;
          const lastModified = metadata.lastModified || new Date().toISOString();

          return {
            key: filename,
            folder: "pinterest",
            filename,
            size,
            contentType,
            lastModified,
            url: generatePublicBlobUrl(filename, version, context.env),
          };
        })
      );

      return new Response(
        JSON.stringify({
          folder: "pinterest",
          store: STORE_NAME,
          items,
          count: items.length,
          mode: "netlify-blobs",
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    } else {
      // Return sample list
      const sample = [
        {
          key: "pin_moodboard_01.jpg",
          folder: "pinterest",
          filename: "pin_moodboard_01.jpg",
          size: 452100,
          contentType: "image/jpeg",
          lastModified: new Date().toISOString(),
          url: generatePublicBlobUrl("pin_moodboard_01.jpg", "1001", context.env),
        },
      ];
      return new Response(
        JSON.stringify({
          folder: "pinterest",
          store: STORE_NAME,
          items: sample,
          count: sample.length,
          mode: "mock",
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Failed to list Netlify Blobs" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
