import React, { useState } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  Terminal, 
  Cloud, 
  Key, 
  FileCode, 
  Server, 
  Layers
} from 'lucide-react';

interface DeploymentGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeploymentGuideModal: React.FC<DeploymentGuideModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'troubleshooting' | 'netlify' | 'edge' | 'express'>('troubleshooting');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyToClipboard = (code: string, key: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const netlifyTomlCode = `# netlify.toml (Netlify Blobs Configuration)
[build]
  command = "npm run build"
  publish = "dist"
  functions = "netlify/functions"

[build.environment]
  NODE_VERSION = "20"

# Redirects /api routes to Netlify Serverless Functions
[[redirects]]
  from = "/api/upload/file"
  to = "/.netlify/functions/upload"
  status = 200

[[redirects]]
  from = "/api/upload"
  to = "/.netlify/functions/upload"
  status = 200

[[redirects]]
  from = "/api/list"
  to = "/.netlify/functions/list"
  status = 200

[[redirects]]
  from = "/api/delete"
  to = "/.netlify/functions/delete"
  status = 200

[[redirects]]
  from = "/api/wipe-folder"
  to = "/.netlify/functions/wipe-folder"
  status = 200

[[redirects]]
  from = "/api/status"
  to = "/.netlify/functions/status"
  status = 200

[[redirects]]
  from = "/api/download"
  to = "/.netlify/functions/blob"
  status = 200

# Route /api/blobs/* to Netlify Functions (Public, Safe Blob Serving)
[[redirects]]
  from = "/api/blobs/status"
  to = "/.netlify/functions/status"
  status = 200

[[redirects]]
  from = "/api/blobs/list"
  to = "/.netlify/functions/list"
  status = 200

[[redirects]]
  from = "/api/blobs/download"
  to = "/.netlify/functions/blob"
  status = 200

[[redirects]]
  from = "/api/blobs/*"
  to = "/.netlify/functions/blob"
  status = 200

# Transparently rewrite /pins/* to /api/blobs/:splat
[[redirects]]
  from = "/pins/*"
  to = "/api/blobs/:splat"
  status = 200

# Route /pin and /p to Serverless Function for Social Media Open Graph Scrapers
[[redirects]]
  from = "/pin/*"
  to = "/.netlify/functions/pin"
  status = 200

[[redirects]]
  from = "/pin"
  to = "/.netlify/functions/pin"
  status = 200

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
`;

  const edgeBlobsCode = `// netlify/functions/upload.ts (Netlify Serverless Function with @netlify/blobs)
import { getStore } from '@netlify/blobs';

export default async (req: Request) => {
  const store = getStore({
    name: 'pinterest-staging',
    siteID: process.env.NETLIFY_SITE_ID,
    token: process.env.NETLIFY_AUTH_TOKEN,
  });

  if (req.method === 'PUT') {
    const url = new URL(req.url);
    const filename = url.searchParams.get('filename') || 'document.pdf';
    const buffer = Buffer.from(await req.arrayBuffer());

    await store.set(filename, buffer, {
      metadata: { filename, size: buffer.length }
    });

    return new Response(JSON.stringify({ success: true, filename }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const { filename, contentType } = await req.json();
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const uniqueIndex = Date.now().toString(36);
  const netlifyHost = process.env.NETLIFY_APP_URL || 'https://your-netlify-app.netlify.app';
  const publicUrl = \`\${netlifyHost}/pins/\${cleanName}\`;

  return new Response(JSON.stringify({
    uploadUrl: \`/api/upload/file?filename=\${encodeURIComponent(cleanName)}&version=\${uniqueIndex}\`,
    fileKey: cleanName,
    publicUrl,
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
};
`;

  const purgeBlobsCode = `// netlify/functions/wipe-folder.ts (Instant Store Purge)
import { getStore } from '@netlify/blobs';

export default async (req: Request) => {
  const store = getStore({
    name: 'pinterest-staging',
    siteID: process.env.NETLIFY_SITE_ID,
    token: process.env.NETLIFY_AUTH_TOKEN,
  });

  const list = await store.list();
  for (const blob of list.blobs) {
    await store.delete(blob.key);
  }

  return new Response(JSON.stringify({
    success: true,
    message: 'Store pinterest-staging purged successfully'
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
};
`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 shadow-2xl relative my-8">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">
                Netlify Deployment & Blobs Configuration
              </h3>
              <p className="text-xs text-slate-400">
                Direct temporary file hosting in <code className="font-mono text-teal-300">pinterest-staging</code> for images, videos, and documents
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-800 mt-4 font-medium text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab('troubleshooting')}
            className={`px-4 py-2.5 border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'troubleshooting'
                ? 'border-amber-500 text-amber-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Key className="w-4 h-4" /> Troubleshooting & Environment
          </button>
          <button
            onClick={() => setActiveTab('netlify')}
            className={`px-4 py-2.5 border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'netlify'
                ? 'border-teal-500 text-teal-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-4 h-4" /> netlify.toml
          </button>
          <button
            onClick={() => setActiveTab('edge')}
            className={`px-4 py-2.5 border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'edge'
                ? 'border-teal-500 text-teal-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCode className="w-4 h-4" /> Upload & Public URL
          </button>
          <button
            onClick={() => setActiveTab('express')}
            className={`px-4 py-2.5 border-b-2 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'express'
                ? 'border-rose-500 text-rose-400 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server className="w-4 h-4" /> Instant Purge Routine
          </button>
        </div>

        {/* Content Body */}
        <div className="py-5 space-y-5 text-xs text-slate-300 max-h-[60vh] overflow-y-auto custom-scrollbar pr-1">
          
          {activeTab === 'troubleshooting' && (
            <div className="space-y-4">
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-200">
                <h4 className="font-bold text-amber-300 text-xs mb-1">Why Document / File Uploads May Fail on Netlify:</h4>
                <p className="text-[11px] text-amber-200/90 leading-relaxed">
                  Netlify is a serverless platform. When you deploy the frontend to Netlify, file uploads need Netlify Functions to process requests and write data to Netlify Blobs storage.
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="font-bold text-slate-100 text-xs">Steps to Ensure 100% Successful Uploads on Netlify:</h4>
                
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-teal-400 font-bold">
                    <span className="w-5 h-5 rounded-full bg-teal-500/20 flex items-center justify-center text-[10px]">1</span>
                    <span>Set Netlify Environment Variables</span>
                  </div>
                  <p className="text-slate-400 pl-7 text-[11px]">
                    Go to <strong>Netlify Dashboard &rarr; Your Site &rarr; Site Configuration &rarr; Environment variables</strong> and add:
                  </p>
                  <ul className="list-disc list-inside pl-7 text-[11px] text-slate-300 space-y-1 font-mono">
                    <li><strong className="text-teal-300">NETLIFY_SITE_ID</strong>: Your Netlify Site ID (found in Site details)</li>
                    <li><strong className="text-teal-300">NETLIFY_AUTH_TOKEN</strong>: Personal access token from User Settings &rarr; Applications</li>
                    <li><strong className="text-teal-300">NETLIFY_APP_URL</strong>: e.g. <code className="text-slate-400">https://your-site.netlify.app</code></li>
                  </ul>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-teal-400 font-bold">
                    <span className="w-5 h-5 rounded-full bg-teal-500/20 flex items-center justify-center text-[10px]">2</span>
                    <span>Netlify Functions & netlify.toml are Ready</span>
                  </div>
                  <p className="text-slate-400 pl-7 text-[11px]">
                    This project already includes <code className="text-teal-300 font-mono">netlify.toml</code> and serverless functions in <code className="text-teal-300 font-mono">netlify/functions/</code> which handle binary streaming directly into the <code className="text-teal-300 font-mono">pinterest-staging</code> store.
                  </p>
                </div>

                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                  <div className="flex items-center gap-2 text-teal-400 font-bold">
                    <span className="w-5 h-5 rounded-full bg-teal-500/20 flex items-center justify-center text-[10px]">3</span>
                    <span>Document File Types Supported</span>
                  </div>
                  <p className="text-slate-400 pl-7 text-[11px]">
                    All documents (PDF, CSV, TXT, DOCX, XLSX, JSON, XML, ZIP, SVG) and media files (JPG, PNG, WEBP, MP4, MOV) are fully accepted, preserving original file extensions.
                  </p>
                </div>

              </div>
            </div>
          )}

          {activeTab === 'netlify' && (
            <div className="space-y-4">
              <ol className="list-decimal list-inside space-y-3 font-sans leading-relaxed">
                <li className="font-semibold text-slate-200">
                  Zero Configuration on Netlify:
                  <p className="font-normal text-slate-400 mt-1 ml-5">
                    When running on Netlify, <code className="text-teal-400 font-mono">@netlify/blobs</code> automatically acquires the environment token and binds to your site's store named <code className="text-teal-400 font-mono">pinterest-staging</code>.
                  </p>
                </li>
                <li className="font-semibold text-slate-200">
                  Required URL Output Format:
                  <p className="font-normal text-slate-400 mt-1 ml-5">
                    Direct public blob asset URLs are generated as: <br />
                    <code className="text-emerald-400 font-mono bg-slate-950 px-2 py-1 rounded inline-block mt-1">
                      https://your-netlify-app.netlify.app/pins/[filename].jpg
                    </code>
                  </p>
                </li>
              </ol>

              <div className="relative bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-200">
                <button
                  onClick={() => copyToClipboard(netlifyTomlCode, 'toml')}
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  {copiedCode === 'toml' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <pre className="overflow-x-auto">{netlifyTomlCode}</pre>
              </div>
            </div>
          )}

          {activeTab === 'edge' && (
            <div className="space-y-4">
              <p className="text-slate-400">
                Serverless function using the official <code className="text-teal-400 font-mono">@netlify/blobs</code> SDK to upload files and generate clean public URLs:
              </p>

              <div className="relative bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-200 max-h-72 overflow-y-auto">
                <button
                  onClick={() => copyToClipboard(edgeBlobsCode, 'upload')}
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  {copiedCode === 'upload' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <pre>{edgeBlobsCode}</pre>
              </div>
            </div>
          )}

          {activeTab === 'express' && (
            <div className="space-y-4">
              <p className="text-slate-400">
                Instant Purge function using <code className="text-red-400 font-mono">store.delete(key)</code> to wipe all keys/files within <code className="text-teal-400 font-mono">'pinterest-staging'</code>:
              </p>

              <div className="relative bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-200 max-h-72 overflow-y-auto">
                <button
                  onClick={() => copyToClipboard(purgeBlobsCode, 'purge')}
                  className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                >
                  {copiedCode === 'purge' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <pre>{purgeBlobsCode}</pre>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="pt-4 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
          >
            Close Guide
          </button>
        </div>

      </div>
    </div>
  );
};

