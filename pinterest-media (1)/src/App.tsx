/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { FolderType, FileAsset, StorageConfigStatus } from './types';
import { Header } from './components/Header';
import { FolderTabs } from './components/FolderTabs';
import { BulkUploader } from './components/BulkUploader';
import { AssetTable } from './components/AssetTable';
import { WipeFolderModal, WipeTargetBatch } from './components/WipeFolderModal';
import { MediaLightbox } from './components/MediaLightbox';
import { DeploymentGuideModal } from './components/DeploymentGuideModal';
import { ShieldCheck, Database, AlertCircle } from 'lucide-react';

export default function App() {
  const [adminToken] = useState<string>('open-session');

  const [activeFolder, setActiveFolder] = useState<FolderType>('pinterest');
  const [storageStatus, setStorageStatus] = useState<StorageConfigStatus | null>(null);
  const [items, setItems] = useState<FileAsset[]>([]);
  const [isLoadingItems, setIsLoadingItems] = useState(false);

  // Folder counts for tabs
  const [folderCounts, setFolderCounts] = useState<Record<FolderType, number>>({
    pinterest: 0,
    other: 0,
  });

  // Modal states
  const [isWipeModalOpen, setIsWipeModalOpen] = useState(false);
  const [wipeTargetBatch, setWipeTargetBatch] = useState<WipeTargetBatch | null>(null);
  const [wipeError, setWipeError] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<FileAsset | null>(null);

  // Fetch Storage Config Status
  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/status');
      if (res.ok) {
        const data = await res.json();
        setStorageStatus(data);
      }
    } catch (err) {
      console.error('Failed to fetch storage status:', err);
    }
  }, []);

  // Fetch Items for active folder
  const fetchItems = useCallback(
    async (folderToFetch: FolderType, token: string) => {
      setIsLoadingItems(true);
      try {
        const res = await fetch(`/api/list?folder=${folderToFetch}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const data = (await res.json()) as { items?: FileAsset[] };
          setItems(data.items || []);
          
          // Update item count for current folder
          setFolderCounts((prev) => ({
            ...prev,
            [folderToFetch]: (data.items || []).length,
          }));
        }
      } catch (err) {
        console.error(`Failed to list ${folderToFetch} items:`, err);
      } finally {
        setIsLoadingItems(false);
      }
    },
    []
  );

  // Fetch item counts across all folders for tabs
  const fetchAllFolderCounts = useCallback(async (token: string) => {
    const folders: FolderType[] = ['pinterest', 'other'];
    const newCounts: Record<FolderType, number> = { pinterest: 0, other: 0 };

    await Promise.all(
      folders.map(async (f) => {
        try {
          const res = await fetch(`/api/list?folder=${f}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = (await res.json()) as { items?: FileAsset[] };
            newCounts[f] = (data.items || []).length;
          }
        } catch {
          // ignore error for background count
        }
      })
    );

    setFolderCounts(newCounts);
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    fetchItems(activeFolder, adminToken);
    fetchAllFolderCounts(adminToken);
  }, [adminToken, activeFolder, fetchItems, fetchAllFolderCounts]);

  const handleSelectFolder = (folder: FolderType) => {
    setActiveFolder(folder);
  };

  const handleDeleteSingle = async (key: string) => {
    try {
      const res = await fetch('/api/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ key }),
      });

      if (res.ok) {
        // Refresh active list and counts
        fetchItems(activeFolder, adminToken);
        fetchAllFolderCounts(adminToken);
      }
    } catch (err) {
      console.error('Delete single error:', err);
    }
  };

  const handleOpenWipeStore = () => {
    setWipeTargetBatch(null);
    setWipeError(null);
    setIsWipeModalOpen(true);
  };

  const handleOpenWipeBatch = (batch: WipeTargetBatch) => {
    setWipeTargetBatch(batch);
    setWipeError(null);
    setIsWipeModalOpen(true);
  };

  const handleConfirmWipe = async () => {
    if (!wipeTargetBatch && activeFolder !== 'pinterest') return;

    setWipeError(null);
    const res = await fetch('/api/wipe-folder', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        folder: activeFolder,
        batchId: wipeTargetBatch?.batchId,
      }),
    });

    if (res.ok) {
      fetchItems(activeFolder, adminToken);
      fetchAllFolderCounts(adminToken);
    } else {
      const errData = (await res.json()) as { error?: string };
      setWipeError(errData.error || 'Failed to purge assets');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-teal-600 selection:text-white">
      
      {/* Header Bar */}
      <Header
        storageStatus={storageStatus}
        onOpenGuide={() => setIsGuideOpen(true)}
      />

      {/* Main Workspace - Bento Grid Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        
        {/* Bento Grid Top Row: Folders, Status, Metrics */}
        <div className="grid grid-cols-12 gap-6">
          
          {/* Bento Card 1: Active Directory Selector */}
          <div className="col-span-12 lg:col-span-5">
            <FolderTabs
              activeFolder={activeFolder}
              onSelectFolder={handleSelectFolder}
              folderItemCounts={folderCounts}
            />
          </div>

          {/* Bento Card 2: Netlify Blobs Connection Status */}
          <div className="col-span-12 md:col-span-6 lg:col-span-4 bg-[#dbcaaf] border border-[#ccbc7e] rounded-3xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Database className="w-4 h-4 text-slate-800" /> Storage Engine
                </h3>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#ccbc7e] text-slate-900 border border-slate-700/20">
                  {storageStatus?.isNetlifyBlobsConnected ? 'Netlify Blobs SDK' : 'Local Staging Store'}
                </span>
              </div>
              <p className="text-xs text-slate-800 font-medium mb-4">
                High-throughput temporary blob storage designed to prevent Pinterest scraper blocks.
              </p>
            </div>

            <div className="space-y-3 font-mono text-xs bg-[#e2dbcc] border border-[#ccbc7e] rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-slate-700 font-sans font-semibold">Blob Store:</span>
                <span className="font-bold text-slate-900">{storageStatus?.storeName || 'pinterest-staging'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-700 font-sans font-semibold">App Host:</span>
                <span className="font-bold text-slate-900 truncate max-w-[140px]">{storageStatus?.publicDomain}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-700 font-sans font-semibold">Status:</span>
                <span className={`font-bold ${storageStatus?.isNetlifyBlobsConnected ? 'text-emerald-800' : 'text-amber-900'}`}>
                  {storageStatus?.isNetlifyBlobsConnected ? '● Live Netlify Store' : '● Local Staging Fallback'}
                </span>
              </div>
            </div>
          </div>

          {/* Bento Card 3: Dark Metric Accent Card */}
          <div className="col-span-12 md:col-span-6 lg:col-span-3 bg-slate-900 text-white rounded-3xl p-6 shadow-md border border-slate-800 flex flex-col justify-between relative overflow-hidden">
            <div className="absolute -bottom-10 -right-10 w-36 h-36 bg-teal-600/20 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-800 px-2.5 py-1 rounded-full border border-slate-700">
                  Store Metrics
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-4">
                <span className="text-3xl font-extrabold text-white font-mono tracking-tight">
                  {folderCounts[activeFolder]}
                </span>
                <span className="text-xs text-slate-400 ml-2">Blobs Listed</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Folder: <span className="font-mono text-teal-400 font-semibold">{activeFolder}/</span>
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>Instant Purge Ready</span>
              <span className="font-mono text-emerald-400 font-bold">Enabled</span>
            </div>
          </div>

        </div>

        {/* Drag & Drop Bulk Uploader Bento Card */}
        <BulkUploader
          activeFolder={activeFolder}
          adminToken={adminToken}
          onUploadSuccess={() => {
            fetchItems(activeFolder, adminToken);
            fetchAllFolderCounts(adminToken);
          }}
        />

        {wipeError && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-center justify-between gap-2 font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{wipeError}</span>
            </div>
            <button onClick={() => setWipeError(null)} className="text-rose-600 hover:text-rose-800 font-bold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Asset Table & Clipboard Tools Bento Card */}
        <AssetTable
          folder={activeFolder}
          items={items}
          isLoading={isLoadingItems}
          onRefresh={() => fetchItems(activeFolder, adminToken)}
          onDeleteSingle={handleDeleteSingle}
          onOpenWipeModal={handleOpenWipeStore}
          onOpenWipeBatch={handleOpenWipeBatch}
          onPreviewMedia={(asset) => setPreviewAsset(asset)}
        />

      </main>

      {/* Modals & Overlays */}
      <WipeFolderModal
        folder={activeFolder}
        itemCount={items.length}
        targetBatch={wipeTargetBatch}
        isOpen={isWipeModalOpen}
        onClose={() => {
          setIsWipeModalOpen(false);
          setWipeTargetBatch(null);
        }}
        onConfirmWipe={handleConfirmWipe}
      />

      <MediaLightbox
        asset={previewAsset}
        onClose={() => setPreviewAsset(null)}
      />

      <DeploymentGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {/* Subtle Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-4 text-center text-xs text-slate-500 font-medium mt-auto">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 Netlify Blobs Staging Asset Dashboard.</p>
          <div className="flex items-center gap-4 text-[11px]">
            <button
              onClick={() => setIsGuideOpen(true)}
              className="hover:text-teal-600 transition-colors cursor-pointer"
            >
              Netlify Setup Guide
            </button>
            <span className="text-slate-300">•</span>
            <span>Store: <code className="text-slate-700 font-mono">{storageStatus?.storeName || 'pinterest-staging'}</code></span>
          </div>
        </div>
      </footer>

    </div>
  );
}

