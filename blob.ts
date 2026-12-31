import { getBlobStore, STORE_NAME, corsHeaders, getContentType } from "./_shared";

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  let filename = url.searchParams.get("filename") || url.searchParams.get("key") || "";

  // Extract from path if routed from /api/blobs/:filename, /api/blobs/raw/:filename, /pins/:filename, or /api/download
  if (!filename) {
    const parts = url.pathname.split("/").filter(Boolean);
    // e.g. ["api", "blobs", "image.png"], ["api", "blobs", "raw", "image.png"], or ["pins", "image.png"]
    if (parts.length >= 2 && parts[0] === "api" && parts[1] === "blobs") {
      filename = parts.slice(2).join("/");
      if (filename.startsWith("raw/")) {
        filename = filename.replace(/^raw\//, "");
      }
    } else if (parts.length >= 2 && parts[0] === "pins") {
      filename = parts.slice(1).join("/");
    } else if (parts.length >= 1) {
      filename = parts[parts.length - 1];
    }
  }

  if (!filename || filename === "blob" || filename === "blobs" || filename === "pins") {
    return new Response(JSON.stringify({ error: "Filename is required" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const store = getBlobStore();
  const isDownload = url.searchParams.get("download") === "true" || url.pathname.includes("/download");

  if (store) {
    try {
      const result = await store.getWithMetadata(filename, { type: "arrayBuffer" });
      if (result?.data) {
        const metadata = (result.metadata || {}) as Record<string, unknown>;
        const contentType =
          typeof metadata.contentType === "string" && metadata.contentType.length > 0
            ? metadata.contentType
            : getContentType(filename);
        const contentLength = String(result.data.byteLength);

        const headers: Record<string, string> = {
          ...corsHeaders,
          "Content-Type": contentType,
          "Content-Length": contentLength,
          "Cache-Control": "public, max-age=2592000",
          "Netlify-CDN-Cache-Control": "public, max-age=2592000, durable",
          "Cache-Tag": "pin-blobs",
        };

        if (isDownload) {
          const cleanName = filename.replace(/^.*[\\/]/, "");
          headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(cleanName)}"`;
        }

        return new Response(result.data, {
          status: 200,
          headers,
        });
      }
    } catch (err) {
      console.warn(`Netlify Blob stream error for '${filename}':`, err);
    }
  }

  // If item is not found or not in store, redirect to fallback asset or return 404
  if (filename.toLowerCase().endsWith(".mp4") || filename.toLowerCase().endsWith(".mov")) {
    return Response.redirect("https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4", 302);
  }

  return Response.redirect("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop", 302);
}
