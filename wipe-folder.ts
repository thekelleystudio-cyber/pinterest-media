import { purgeCache } from "@netlify/functions";
import { getBlobStore, STORE_NAME, corsHeaders, mapWithConcurrency } from "./_shared";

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
    const body = (await request.json().catch(() => ({}))) as { folder?: string; batchId?: string };
    const { folder, batchId } = body;
    const store = getBlobStore();
    let deletedCount = 0;

    if (store) {
      const listResult = await store.list({ paginate: false });
      const blobs = listResult.blobs || [];

      if (batchId) {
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
            // ignore metadata failure
          }
        });

        await mapWithConcurrency(matchingKeys, 25, async (key) => {
          try {
            await store.delete(key);
            deletedCount++;
          } catch {
            // ignore individual delete failures
          }
        });
      } else {
        await mapWithConcurrency(blobs, 25, async (blob) => {
          try {
            await store.delete(blob.key);
            deletedCount++;
          } catch {
            // ignore individual delete failures
          }
        });
      }
    }

    let cachePurged = false;
    try {
      await purgeCache({ tags: ["pin-blobs"] });
      cachePurged = true;
    } catch (cacheErr) {
      console.warn("Netlify CDN purgeCache error:", cacheErr);
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: batchId
          ? `Purged ${deletedCount} files in batch '${batchId}' from '${STORE_NAME}'${cachePurged ? " and cleared CDN cache" : ""}`
          : `Purged ${deletedCount} files from Netlify Blobs store '${STORE_NAME}'${cachePurged ? " and cleared CDN cache" : ""}`,
        deletedCount,
        count: deletedCount,
        batchId,
        folder: folder || "pinterest",
        store: STORE_NAME,
        cachePurged,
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
    console.error("Netlify Blobs wipe error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Failed to purge Netlify Blobs store" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
}
