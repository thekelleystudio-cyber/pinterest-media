import React, { useState } from 'react';
import { FileAsset } from '../types';
import { X, ExternalLink, Download, Copy, Check, Loader2 } from 'lucide-react';
import { copyTextToClipboard, downloadAsset } from '../utils/download';

interface MediaLightboxProps {
  asset: FileAsset | null;
  onClose: () => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({ asset, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  if (!asset) return null;

  const isVideo =
    asset.contentType.includes('video') ||
    asset.filename.endsWith('.mp4') ||
    asset.filename.endsWith('.mov');

  const handleCopy = async () => {
    const success = await copyTextToClipboard(asset.url);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadAsset(asset.url, asset.filename);
    } finally {
      setTimeout(() => setIsDownloading(false), 600);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative max-w-4xl w-full bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        
        {/* Top Header */}
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="truncate pr-2">
            <h4 className="text-sm font-bold text-slate-100 truncate">{asset.filename}</h4>
            <p className="text-xs text-slate-400 font-mono truncate">{asset.key}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Download Button */}
            <button
              onClick={handleDownload}
              disabled={isDownloading}
              className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
              title="Download file to computer"
            >
              {isDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Download</span>
            </button>

            {/* Copy URL */}
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copy Public URL"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-teal-400" />}
              <span>{copied ? 'Copied' : 'Copy URL'}</span>
            </button>

            {/* Open in new tab */}
            <a
              href={asset.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1 transition-colors"
              title="Open URL in new tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>

            {/* Close */}
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer ml-1"
              title="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Media Preview Stage */}
        <div className="p-6 flex-1 flex items-center justify-center bg-black/60 overflow-hidden min-h-[300px]">
          {isVideo ? (
            <video
              src={asset.url}
              controls
              autoPlay
              className="max-h-[55vh] max-w-full rounded-xl shadow-lg"
            />
          ) : asset.filename.endsWith('.pdf') || asset.contentType.includes('pdf') ? (
            <div className="flex flex-col items-center justify-center text-center p-8 bg-slate-900/90 rounded-2xl border border-slate-800 max-w-md w-full">
              <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-4">
                <span className="text-xl font-bold font-mono">PDF</span>
              </div>
              <h3 className="text-base font-bold text-slate-100 mb-1 truncate max-w-full">{asset.filename}</h3>
              <p className="text-xs text-slate-400 mb-6">Portable Document Format</p>
              <div className="flex items-center gap-3">
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" /> Open PDF in New Tab
                </a>
                <button
                  onClick={handleDownload}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" /> Download
                </button>
              </div>
            </div>
          ) : asset.contentType.includes('image') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(asset.filename) ? (
            <img
              src={asset.url}
              alt={asset.filename}
              className="max-h-[55vh] max-w-full object-contain rounded-xl shadow-lg"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-8 bg-slate-900/90 rounded-2xl border border-slate-800 max-w-md w-full">
              <div className="w-16 h-16 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-400 flex items-center justify-center mb-4">
                <span className="text-sm font-bold font-mono uppercase">{asset.filename.split('.').pop() || 'DOC'}</span>
              </div>
              <h3 className="text-base font-bold text-slate-100 mb-1 truncate max-w-full">{asset.filename}</h3>
              <p className="text-xs text-slate-400 mb-6 font-mono">{asset.contentType}</p>
              <div className="flex items-center gap-3">
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" /> Open File in Browser
                </a>
                <button
                  onClick={handleDownload}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" /> Download File
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Visible URL Bar & OG Tag Info in Footer */}
        <div className="p-3.5 bg-slate-950 border-t border-slate-800 flex flex-col gap-2.5 text-xs text-slate-300 font-mono">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate flex-1">
              <span className="text-[10px] uppercase font-bold text-teal-400 bg-teal-950/80 px-2 py-0.5 rounded border border-teal-800 shrink-0">
                Direct Blob URL
              </span>
              <span className="truncate select-all text-slate-200 text-[11px]" title={asset.url}>
                {asset.url}
              </span>
            </div>

            <div className="text-[11px] text-slate-400 shrink-0 font-sans font-medium flex items-center gap-2">
              <span>Format: <strong className="font-mono text-slate-300">{asset.contentType}</strong></span>
              <a
                href={`/pin/${encodeURIComponent(asset.filename)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-teal-300 text-[10px] font-bold transition-colors flex items-center gap-1 font-sans"
                title="View social bot Open Graph pin page"
              >
                <ExternalLink className="w-3 h-3" /> Pin OG Page
              </a>
            </div>
          </div>

          {/* Social Media Bot Preview Box */}
          <div className="bg-slate-900/90 rounded-xl p-2.5 border border-slate-800/80 text-[10px] font-mono text-slate-400 flex flex-col gap-1">
            <div className="flex items-center justify-between text-teal-400 font-bold font-sans text-[10px]">
              <span>Social Bot Open Graph Output:</span>
              <span className="text-slate-500 font-mono text-[9px]">Scanned by Pinterest / Facebook / Twitter</span>
            </div>
            <div className="text-slate-300 space-y-0.5 select-all overflow-x-auto whitespace-nowrap py-1">
              <div>&lt;meta property="og:title" content="{asset.filename.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ')}" /&gt;</div>
              <div>&lt;meta property="og:description" content="View high-resolution pin media staged on Netlify Blobs ({asset.filename})." /&gt;</div>
              <div>&lt;meta property="og:image" content="{asset.url}" /&gt;</div>
              <div>&lt;meta property="og:url" content="{window.location.origin}/pin/{asset.filename}" /&gt;</div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
