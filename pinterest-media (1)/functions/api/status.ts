interface Env {
  ADMIN_PASSWORD?: string;
  NETLIFY_SITE_ID?: string;
  NETLIFY_AUTH_TOKEN?: string;
  NETLIFY_API_TOKEN?: string;
  NETLIFY_APP_URL?: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const env = context.env;
  const isNetlifyBlobsConnected = !!(
    (env.NETLIFY_SITE_ID && (env.NETLIFY_AUTH_TOKEN || env.NETLIFY_API_TOKEN)) ||
    env.NETLIFY_SITE_ID
  );

  const publicDomain = env.NETLIFY_APP_URL || "https://your-netlify-app.netlify.app";

  return new Response(
    JSON.stringify({
      isNetlifyBlobsConnected,
      isR2Connected: isNetlifyBlobsConnected,
      storeName: "pinterest-staging",
      bucketName: "pinterest-staging",
      publicDomain,
      hasCustomAdminPassword: !!env.ADMIN_PASSWORD,
      activeFolders: ["pinterest", "zuri-alexander", "other"],
      storageEngine: "Netlify Blobs",
      activeStore: "pinterest-staging",
    }),
    { headers: { "Content-Type": "application/json" } }
  );
};
