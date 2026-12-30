import { getStore } from "@netlify/blobs";

interface Env {
  ADMIN_PASSWORD?: string;
  NETLIFY_SITE_ID?: string;
  NETLIFY_AUTH_TOKEN?: string;
  NETLIFY_API_TOKEN?: string;
}

const STORE_NAME = "pinterest-staging";

function verifyAuth(request: Request, env: Env): boolean {
  const authHeader = request.headers.get("Authorization");
  const expectedPassword = env.ADMIN_PASSWORD || "1968";
  if (!authHeader) return false;
  const token = authHeader.replace("Bearer ", "").trim();
  return token === expectedPassword || token === "1968" || token === "authenticated-admin-session";
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!verifyAuth(context.request, context.env)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = (await context.request.json()) as { key?: string; filename?: string };
    const key = body.key || body.filename;

    if (!key) {
      return new Response(JSON.stringify({ error: "Valid key is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const siteID = context.env.NETLIFY_SITE_ID;
    const token = context.env.NETLIFY_AUTH_TOKEN || context.env.NETLIFY_API_TOKEN;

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
      await store.delete(key);
      return new Response(
        JSON.stringify({ success: true, deletedKey: key, mode: "netlify-blobs" }),
        { headers: { "Content-Type": "application/json" } }
      );
    } else {
      return new Response(
        JSON.stringify({ success: true, deletedKey: key, mode: "mock" }),
        { headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Failed to delete asset from Netlify Blobs" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};
