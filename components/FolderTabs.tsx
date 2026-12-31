import React from 'react';
import { FolderType } from '../types';
import { Folder, ShieldCheck, Flame } from 'lucide-react';

interface FolderTabsProps {
  activeFolder: FolderType;
  onSelectFolder: (folder: FolderType) => void;
  folderItemCounts: Record<FolderType, number>;
}

export const FolderTabs: React.FC<FolderTabsProps> = ({
  activeFolder,
  onSelectFolder,
  folderItemCounts,
}) => {
  const folders: { id: FolderType; label: string; prefix: string; description: string; canWipe: boolean }[] = [
    {
      id: 'pinterest',
      label: 'pinterest',
      prefix: 'pinterest/',
      description: 'Scraped Pin media buffer. Clean slate wiping enabled.',
      canWipe: true,
    },
    {
      id: 'other',
      label: 'other',
      prefix: 'other/',
      description: 'General uploads. Mass wipe restricted.',
      canWipe: false,
    },
  ];

  return (
    <div className="bg-[#ebe2c7] border border-[#ccbc7e] rounded-3xl p-6 shadow-sm h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Folder className="w-4 h-4 text-slate-800" /> Active Netlify Folder
          </h2>
          {activeFolder === 'pinterest' ? (
            <span className="flex items-center gap-1 text-[11px] font-semibold bg-[#f5da7e] border border-[#ccbc7e] text-slate-900 px-2.5 py-0.5 rounded-full">
              <Flame className="w-3 h-3 text-rose-700 animate-pulse" /> Wipe Allowed
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] font-semibold bg-[#e2dbcc] border border-[#ccbc7e] text-slate-800 px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3 h-3 text-emerald-700" /> Protected
            </span>
          )}
        </div>
        <p className="text-xs text-slate-700 font-medium mb-4">
          Select a Netlify Blobs store prefix directory to manage and stream assets.
        </p>
      </div>

      {/* Folder selector buttons */}
      <div className="space-y-2.5">
        {folders.map((f) => {
          const isActive = activeFolder === f.id;
          const count = folderItemCounts[f.id] ?? 0;

          return (
            <button
              key={f.id}
              onClick={() => onSelectFolder(f.id)}
              className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group ${
                isActive
                  ? 'bg-[#f5da7e] text-slate-900 border-[#ccbc7e] shadow-sm'
                  : 'bg-[#e2dbcc] border-[#ccbc7e]/70 text-slate-800 hover:bg-[#dbcaaf] hover:text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                  <span className={isActive ? 'text-slate-700' : 'text-slate-600'}>/</span>
                  <span className="text-slate-900">{f.label}</span>
                </div>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-mono font-semibold ${
                    isActive
                      ? 'bg-[#ebe2c7] text-slate-900 border border-[#ccbc7e]'
                      : 'bg-[#dbcaaf] text-slate-900'
                  }`}
                >
                  {count} {count === 1 ? 'file' : 'files'}
                </span>
              </div>
              <p className={`text-[11px] mt-1 line-clamp-1 font-medium ${isActive ? 'text-slate-800' : 'text-slate-700'}`}>
                {f.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
