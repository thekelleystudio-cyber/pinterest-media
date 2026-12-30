import { getBlobStore, STORE_NAME, corsHeaders, getBaseUrl } from "./_shared";

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const store = getBlobStore();
  const publicDomain = getBaseUrl(request);

  return new Response(
    JSON.stringify({
      isNetlifyBlobsConnected: !!store,
      isR2Connected: !!store,
      storeName: STORE_NAME,
      bucketName: STORE_NAME,
      publicDomain,
      hasCustomAdminPassword: !!process.env.ADMIN_PASSWORD,
      activeFolders: ["pinterest", "other"],
      storageEngine: "Netlify Blobs",
      activeStore: STORE_NAME,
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
