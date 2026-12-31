import { getBlobStore, STORE_NAME, corsHeaders, cleanFilename, getContentType, generatePublicBlobUrl } from "./_shared";

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);

  // 1. Handle Binary Upload via PUT /api/upload/file?filename=...
  if (request.method === "PUT") {
    const filenameParam = url.searchParams.get("filename") || `asset_${Date.now()}.png`;
    const displayFilenameParam = url.searchParams.get("displayFilename") || filenameParam;
    const versionParam = url.searchParams.get("version") || `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const contentTypeParam = url.searchParams.get("contentType") || getContentType(filenameParam);
    const folderParam = url.searchParams.get("folder") === "other" ? "other" : "pinterest";
    const batchIdParam = url.searchParams.get("batchId") || "unassigned";
    const batchNameParam = url.searchParams.get("batchName") || "Unlabeled Batch";

    try {
      const arrayBuffer = await request.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const store = getBlobStore();

      if (!store) {
        return new Response(
          JSON.stringify({
            error: "Netlify Blobs store not initialized. Verify NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN in Netlify Environment Variables and trigger a redeploy.",
          }),
          {
            status: 500,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          }
        );
      }

      await store.set(filenameParam, buffer, {
        metadata: {
          filename: displayFilenameParam,
          originalFilename: displayFilenameParam,
          contentType: contentTypeParam,
          size: buffer.length,
          version: versionParam,
          folder: folderParam,
          batchId: batchIdParam,
          batchName: batchNameParam,
          lastModified: new Date().toISOString(),
        },
      });

      const publicUrl = generatePublicBlobUrl(filenameParam, versionParam, request);

      return new Response(
        JSON.stringify({
          success: true,
          key: filenameParam,
          filename: displayFilenameParam,
          folder: folderParam,
          batchId: batchIdParam,
          batchName: batchNameParam,
          store: STORE_NAME,
          size: buffer.length,
          contentType: contentTypeParam,
          version: versionParam,
          publicUrl,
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
      console.error("Netlify Blobs PUT upload error:", err);
      return new Response(
        JSON.stringify({
          error: err.message || "Failed to write file to Netlify Blobs",
        }),
        {
          status: 500,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }
  }

  // 2. Handle Prepare Upload via POST /api/upload
  if (request.method === "POST") {
    try {
      const contentTypeHeader = request.headers.get("content-type") || "";

      // Handle direct multipart form upload if submitted as form data
      if (contentTypeHeader.includes("multipart/form-data")) {
        const formData = await request.formData();
        const file = formData.get("file") as File | null;
        if (!file) {
          return new Response(JSON.stringify({ error: "No file provided in form data" }), {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        const folder = (formData.get("folder") as string) === "other" ? "other" : "pinterest";
        const batchId = ((formData.get("batchId") as string) || "").trim() || "unassigned";
        const batchName = ((formData.get("batchName") as string) || "").trim() || "Unlabeled Batch";
        const cleanedFilename = cleanFilename(file.name, file.type);
        const version = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const buffer = Buffer.from(await file.arrayBuffer());
        const store = getBlobStore();

        if (store) {
          await store.set(cleanedFilename, buffer, {
            metadata: {
              filename: cleanedFilename,
              originalFilename: cleanedFilename,
              contentType: file.type || getContentType(cleanedFilename),
              size: buffer.length,
              version,
              folder,
              batchId,
              batchName,
              lastModified: new Date().toISOString(),
            },
          });
        }

        const publicUrl = generatePublicBlobUrl(cleanedFilename, version, request);

        return new Response(
          JSON.stringify({
            success: true,
            fileKey: cleanedFilename,
            filename: cleanedFilename,
            folder,
            batchId,
            batchName,
            store: STORE_NAME,
            publicUrl,
            version,
            size: buffer.length,
            storageEngine: "Netlify Blobs",
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Handle JSON payload: { filename, contentType, folder, batchId, batchName }
      const body = (await request.json().catch(() => ({}))) as {
        filename?: string;
        contentType?: string;
        folder?: string;
        batchId?: string;
        batchName?: string;
      };

      const filename = body.filename || `asset_${Date.now()}`;
      const cleanedFilename = cleanFilename(filename, body.contentType);
      const targetFolder = body.folder === "other" ? "other" : "pinterest";
      const targetBatchId = body.batchId?.trim() || "unassigned";
      const targetBatchName = body.batchName?.trim() || "Unlabeled Batch";
      const uniqueIndex = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const finalContentType = body.contentType && body.contentType.includes("/") ? body.contentType : getContentType(cleanedFilename);

      const publicUrl = generatePublicBlobUrl(cleanedFilename, uniqueIndex, request);
      const uploadUrl =
        `/api/upload/file?filename=${encodeURIComponent(cleanedFilename)}` +
        `&displayFilename=${encodeURIComponent(cleanedFilename)}` +
        `&version=${encodeURIComponent(uniqueIndex)}` +
        `&contentType=${encodeURIComponent(finalContentType)}` +
        `&folder=${encodeURIComponent(targetFolder)}` +
        `&batchId=${encodeURIComponent(targetBatchId)}` +
        `&batchName=${encodeURIComponent(targetBatchName)}`;

      return new Response(
        JSON.stringify({
          fileKey: cleanedFilename,
          filename: cleanedFilename,
          folder: targetFolder,
          batchId: targetBatchId,
          batchName: targetBatchName,
          store: STORE_NAME,
          uploadUrl,
          publicUrl,
          version: uniqueIndex,
          storageEngine: "Netlify Blobs",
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
      console.error("Netlify Blobs upload initialization error:", err);
      return new Response(
        JSON.stringify({
          error: err.message || "Failed to initialize upload",
        }),
        {
          status: 500,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }
  }

  return new Response(JSON.stringify({ error: `Method ${request.method} not allowed` }), {
    status: 405,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
