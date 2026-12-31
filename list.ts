import { getBlobStore, STORE_NAME, corsHeaders, getContentType, generatePublicBlobUrl, mapWithConcurrency } from "./_shared";

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const folder = url.searchParams.get("folder") || "pinterest";
  const store = getBlobStore();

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
          // ignore metadata errors
        }

        const metadata = meta?.metadata || {};
        const itemFolder = metadata.folder || "pinterest";
        const batchId = metadata.batchId || "unassigned";
        const batchName = metadata.batchName || "Unlabeled Batch";
        const version = metadata.version || blob.etag || `${Date.now()}_${index + 1}`;
        const contentType = metadata.contentType || getContentType(filename);
        const size = metadata.size || 0;
        const lastModified = metadata.lastModified || new Date().toISOString();
        const displayFilename = metadata.filename || metadata.originalFilename || filename;
        const publicUrl = generatePublicBlobUrl(filename, version, request);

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

      return new Response(
        JSON.stringify({
          folder,
          store: STORE_NAME,
          items,
          count: items.length,
          mode: "netlify-blobs",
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
      console.error("Netlify Blobs list error:", err);
      return new Response(
        JSON.stringify({
          folder,
          store: STORE_NAME,
          items: [],
          count: 0,
          error: err.message || "Failed to list Netlify Blobs",
          mode: "empty-fallback",
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }
  }

  return new Response(
    JSON.stringify({
      folder,
      store: STORE_NAME,
      items: [],
      count: 0,
      mode: "unconfigured",
      warning: "Netlify Blobs store not initialized. Please verify NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN in Netlify Site Configuration.",
    }),
    {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    }
  );
}
