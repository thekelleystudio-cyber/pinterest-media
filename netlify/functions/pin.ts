import { getBlobStore, STORE_NAME, corsHeaders, getBaseUrl, generatePublicBlobUrl } from "./_shared";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default async function handler(request: Request) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const pathParts = url.pathname.split("/").filter(Boolean);
  
  // Extract filename or pin key from path /pin/:filename or /p/:filename
  let filename = url.searchParams.get("pin") || url.searchParams.get("file") || url.searchParams.get("filename") || "";
  if (!filename && pathParts.length >= 2 && (pathParts[0] === "pin" || pathParts[0] === "p")) {
    filename = pathParts.slice(1).join("/");
  }

  const baseUrl = getBaseUrl(request);
  const requestedUrl = url.searchParams.get("url") || url.searchParams.get("og:url") || (filename ? `${baseUrl}/pin/${encodeURIComponent(filename)}` : "https://netlify.app");

  let defaultTitle = "Your Pin Title Here";
  let defaultDesc = "Your Pin Description Here";
  let defaultImage = "https://your-netlify-blob-image-url.com";

  if (filename) {
    // Generate clean human-readable title from filename
    const cleanBaseName = filename.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
    defaultTitle = cleanBaseName.charAt(0).toUpperCase() + cleanBaseName.slice(1);
    defaultDesc = `View high-resolution pin media staged on Netlify Blobs (${filename}).`;
    defaultImage = generatePublicBlobUrl(filename, Date.now().toString(36), request);
  }

  // Allow explicit query parameter overrides
  const ogTitle = url.searchParams.get("title") || url.searchParams.get("og:title") || defaultTitle;
  const ogDescription = url.searchParams.get("description") || url.searchParams.get("desc") || url.searchParams.get("og:description") || defaultDesc;
  const ogImage = url.searchParams.get("image") || url.searchParams.get("img") || url.searchParams.get("og:image") || defaultImage;
  const ogUrl = requestedUrl;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(ogTitle)}</title>
  <meta name="description" content="${escapeHtml(ogDescription)}" />

  <!-- Open Graph Meta Tags for Social Media Bots -->
  <meta property="og:title" content="${escapeHtml(ogTitle)}" />
  <meta property="og:description" content="${escapeHtml(ogDescription)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:url" content="${escapeHtml(ogUrl)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Netlify Blobs Pinterest Staging" />

  <!-- Twitter Card Tags -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(ogDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />

  <!-- Styles for direct user inspection -->
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 20px;
      max-width: 540px;
      width: 100%;
      overflow: hidden;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5);
    }
    .media-container {
      background: #090d16;
      width: 100%;
      min-height: 280px;
      max-height: 460px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .media-container img {
      width: 100%;
      height: 100%;
      max-height: 460px;
      object-fit: contain;
      display: block;
    }
    .content {
      padding: 24px;
    }
    .badge {
      display: inline-block;
      background: rgba(20, 184, 166, 0.15);
      border: 1px solid rgba(20, 184, 166, 0.3);
      color: #2dd4bf;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 9999px;
      margin-bottom: 12px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    h1 {
      font-size: 20px;
      font-weight: 700;
      color: #f1f5f9;
      margin-bottom: 8px;
      line-height: 1.3;
    }
    p {
      font-size: 13px;
      color: #94a3b8;
      line-height: 1.6;
      margin-bottom: 20px;
    }
    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }
    .btn {
      flex: 1;
      min-width: 130px;
      padding: 10px 16px;
      border-radius: 12px;
      font-size: 12px;
      font-weight: 700;
      text-align: center;
      text-decoration: none;
      transition: all 0.2s;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .btn-primary {
      background: #0d9488;
      color: white;
      border: none;
    }
    .btn-primary:hover {
      background: #0f766e;
    }
    .btn-secondary {
      background: #334155;
      color: #e2e8f0;
      border: 1px solid #475569;
    }
    .btn-secondary:hover {
      background: #475569;
    }
    .og-raw {
      margin-top: 20px;
      padding: 12px;
      background: #090d16;
      border-radius: 10px;
      border: 1px solid #1e293b;
      font-family: monospace;
      font-size: 10px;
      color: #64748b;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="media-container">
      <img src="${escapeHtml(ogImage)}" alt="${escapeHtml(ogTitle)}" onerror="this.src='https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop';" />
    </div>
    <div class="content">
      <span class="badge">Open Graph Ready</span>
      <h1>${escapeHtml(ogTitle)}</h1>
      <p>${escapeHtml(ogDescription)}</p>
      <div class="actions">
        <a href="${escapeHtml(ogImage)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Open Full Asset</a>
        <a href="/" class="btn btn-secondary">Open Dashboard</a>
      </div>
      <div class="og-raw">
        <strong>Scanned OG Tags:</strong><br />
        &lt;meta property="og:title" content="${escapeHtml(ogTitle)}" /&gt;<br />
        &lt;meta property="og:image" content="${escapeHtml(ogImage)}" /&gt;<br />
        &lt;meta property="og:url" content="${escapeHtml(ogUrl)}" /&gt;
      </div>
    </div>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
