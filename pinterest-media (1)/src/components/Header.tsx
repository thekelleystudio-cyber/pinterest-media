import React from 'react';
import { StorageConfigStatus } from '../types';
import { 
  Cloud, 
  BookOpen, 
  LogOut, 
  CheckCircle2, 
  AlertTriangle,
  Layers
} from 'lucide-react';

interface HeaderProps {
  storageStatus: StorageConfigStatus | null;
  onOpenGuide: () => void;
}

export const Header: React.FC<HeaderProps> = ({ storageStatus, onOpenGuide }) => {
  const isConnected = storageStatus?.isNetlifyBlobsConnected;
  const storeName = storageStatus?.storeName || 'pinterest-staging';

  return (
    <header className="bg-white/90 border-b border-slate-200/80 sticky top-0 z-30 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Left branding */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-600 font-bold shadow-sm">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-slate-900 tracking-tight">
                Pinterest Staging Asset Hub
              </h1>
              <span className="text-[10px] font-semibold bg-teal-50 text-teal-700 px-2.5 py-0.5 rounded-full border border-teal-200/60 font-mono">
                Netlify Blobs
              </span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">
              Temporary file hosting & instant purge store: <code className="font-mono text-teal-700 font-bold">{storeName}</code>
            </p>
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-3">
          
          {/* Connection badge */}
          {storageStatus ? (
            isConnected ? (
              <div className="hidden md:flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-emerald-700 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[170px]">Blobs: {storeName}</span>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl text-amber-700 text-xs font-semibold" title="Running in local fallback staging mode. Set NETLIFY_SITE_ID & NETLIFY_AUTH_TOKEN to link live Netlify site.">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Local Staging Mode</span>
              </div>
            )
          ) : (
            <div className="hidden md:block w-24 h-6 bg-slate-100 animate-pulse rounded-xl" />
          )}

          {/* Deployment Guide button */}
          <button
            onClick={onOpenGuide}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 active:bg-slate-100 text-slate-700 border border-slate-200/80 text-xs font-semibold px-3.5 py-2 rounded-xl transition-all cursor-pointer shadow-sm"
          >
            <BookOpen className="w-3.5 h-3.5 text-teal-600" />
            <span className="hidden sm:inline">Netlify Guide</span>
          </button>

        </div>

      </div>
    </header>
  );
};

