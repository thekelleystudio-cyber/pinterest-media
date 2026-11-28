import { getBlobStore, STORE_NAME, corsHeaders } from "./_shared";

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== "POST" && request.method !== "DELETE") {
    return new Response(JSON.stringify({ error: `Method ${request.method} not allowed` }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      key?: string;
      filename?: string;
    };

    const key = body.key || body.filename;
    if (!key) {
      return new Response(JSON.stringify({ error: "Key/filename is required for deletion" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const store = getBlobStore();
    if (store) {
      await store.delete(key);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Deleted '${key}' from Netlify Blobs store '${STORE_NAME}'`,
        deletedKey: key,
        store: STORE_NAME,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (err: any) {
    console.error("Netlify Blobs delete error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Failed to delete item from Netlify Blobs" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
}
