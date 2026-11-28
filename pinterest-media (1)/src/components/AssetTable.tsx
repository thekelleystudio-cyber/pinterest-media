import React, { useState, useMemo } from 'react';
import { AssetBatch, FileAsset, FolderType } from '../types';
import { 
  Copy, 
  Check, 
  Trash2, 
  ExternalLink, 
  Search, 
  Flame, 
  Lock, 
  FileText, 
  Eye, 
  RefreshCw,
  FileVideo,
  Download,
  FileSpreadsheet,
  ArrowDownToLine,
  Loader2,
  Tag,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronsUpDown,
  ChevronsDownUp
} from 'lucide-react';
import { copyTextToClipboard, downloadAsset, exportUrlsList } from '../utils/download';
import { WipeTargetBatch } from './WipeFolderModal';

interface AssetTableProps {
  folder: FolderType;
  items: FileAsset[];
  isLoading: boolean;
  onRefresh: () => void;
  onDeleteSingle: (key: string) => Promise<void>;
  onOpenWipeModal: () => void;
  onOpenWipeBatch: (batch: WipeTargetBatch) => void;
  onPreviewMedia: (asset: FileAsset) => void;
}

const BATCH_PAGE_SIZE = 50;

export const AssetTable: React.FC<AssetTableProps> = ({
  folder,
  items,
  isLoading,
  onRefresh,
  onDeleteSingle,
  onOpenWipeModal,
  onOpenWipeBatch,
  onPreviewMedia,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedBatchId, setCopiedBatchId] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadingBatchId, setDownloadingBatchId] = useState<string | null>(null);
  const [collapsedBatches, setCollapsedBatches] = useState<Record<string, boolean>>({});
  const [batchPages, setBatchPages] = useState<Record<string, number>>({});

  // Filter items by search query (supports filename, key, or batch name)
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.filename.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        (item.batchName || '').toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  // Group filtered items into named batches
  const batches: AssetBatch[] = useMemo(() => {
    const map = new Map<string, AssetBatch>();

    for (const item of filteredItems) {
      const bId = item.batchId || 'unassigned';
      const bName = item.batchName || 'Unlabeled Batch';
      const existing = map.get(bId);

      if (existing) {
        existing.items.push(item);
        existing.totalSize += item.size || 0;
        if (new Date(item.lastModified).getTime() > new Date(existing.lastModified).getTime()) {
          existing.lastModified = item.lastModified;
        }
      } else {
        map.set(bId, {
          batchId: bId,
          batchName: bName,
          items: [item],
          totalSize: item.size || 0,
          lastModified: item.lastModified,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime()
    );
  }, [filteredItems]);

  // Format bytes
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // Format date
  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  // Copy single link
  const handleCopySingle = async (url: string, key: string) => {
    const success = await copyTextToClipboard(url);
    if (success) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Copy all visible links as a line-separated list
  const handleCopyAllLinks = async () => {
    if (filteredItems.length === 0) return;
    const linksList = filteredItems.map((item) => item.url).join('\n');
    const success = await copyTextToClipboard(linksList);
    if (success) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2500);
    }
  };

  // Copy all links in a specific batch
  const handleCopyBatchLinks = async (batch: AssetBatch) => {
    if (batch.items.length === 0) return;
    const linksList = batch.items.map((item) => item.url).join('\n');
    const success = await copyTextToClipboard(linksList);
    if (success) {
      setCopiedBatchId(batch.batchId);
      setTimeout(() => setCopiedBatchId(null), 2500);
    }
  };

  // Download single asset
  const handleDownloadSingle = async (item: FileAsset) => {
    setDownloadingKey(item.key);
    try {
      await downloadAsset(item.url, item.filename);
    } finally {
      setTimeout(() => setDownloadingKey(null), 800);
    }
  };

  // Download all files sequentially
  const handleDownloadAllFiles = async () => {
    if (filteredItems.length === 0 || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      for (const item of filteredItems) {
        await downloadAsset(item.url, item.filename);
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally {
      setIsDownloadingAll(false);
    }
  };

  // Download all files in a batch
  const handleDownloadBatchFiles = async (batch: AssetBatch) => {
    if (batch.items.length === 0 || downloadingBatchId) return;
    setDownloadingBatchId(batch.batchId);
    try {
      for (const item of batch.items) {
        await downloadAsset(item.url, item.filename);
        await new Promise((r) => setTimeout(r, 400));
      }
    } finally {
      setDownloadingBatchId(null);
    }
  };

  // Single item deletion (inline 2-step confirm, no window.confirm)
  const handleDeleteItem = async (key: string) => {
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      setTimeout(() => {
        setConfirmDeleteKey((prev) => (prev === key ? null : prev));
      }, 3500);
      return;
    }

    setConfirmDeleteKey(null);
    setDeletingKey(key);
    try {
      await onDeleteSingle(key);
    } finally {
      setDeletingKey(null);
    }
  };

  const toggleBatchCollapse = (batchId: string) => {
    setCollapsedBatches((prev) => ({
      ...prev,
      [batchId]: !prev[batchId],
    }));
  };

  const allBatchesCollapsed =
    batches.length > 0 && batches.every((b) => !!collapsedBatches[b.batchId]);
  const expandedBatchCount = batches.filter((b) => !collapsedBatches[b.batchId]).length;

  const handleToggleAllBatches = () => {
    const nextCollapsedState = !allBatchesCollapsed;
    const updated: Record<string, boolean> = {};
    for (const b of batches) {
      updated[b.batchId] = nextCollapsedState;
    }
    setCollapsedBatches((prev) => ({
      ...prev,
      ...updated,
    }));
  };

  const setBatchPage = (batchId: string, page: number) => {
    setBatchPages((prev) => ({
      ...prev,
      [batchId]: page,
    }));
  };

  return (
    <div className="bg-white border border-slate-200/80 rounded-3xl shadow-sm overflow-hidden mb-8">
      
      {/* Table Header Controls */}
      <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white">
        
        {/* Search Input */}
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${items.length} files or batch labels in ${folder}/...`}
              className="w-full bg-slate-50 border border-slate-200 focus:border-teal-500 focus:bg-white rounded-xl pl-9 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none transition-all font-medium"
            />
          </div>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-teal-600' : ''}`} />
          </button>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          
          <button
            onClick={handleCopyAllLinks}
            disabled={filteredItems.length === 0}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
              copiedAll
                ? 'bg-emerald-600 text-white'
                : 'bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200/80 active:bg-teal-200/80'
            }`}
            title="Copy all visible links as a line-separated list for spreadsheets or scrapers"
          >
            {copiedAll ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied {filteredItems.length} Links!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-teal-600" />
                <span>Copy All URLs ({filteredItems.length})</span>
              </>
            )}
          </button>

          <button
            onClick={() => exportUrlsList(filteredItems, 'txt', folder)}
            disabled={filteredItems.length === 0}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs border border-slate-200/70"
            title="Download text file with all direct public URLs"
          >
            <FileText className="w-4 h-4 text-slate-500" />
            <span>.TXT List</span>
          </button>

          <button
            onClick={() => exportUrlsList(filteredItems, 'csv', folder)}
            disabled={filteredItems.length === 0}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs border border-slate-200/70"
            title="Export spreadsheet CSV with filenames, sizes, and direct URLs"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-600" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleDownloadAllFiles}
            disabled={filteredItems.length === 0 || isDownloadingAll}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
            title="Download all listed files to your computer"
          >
            {isDownloadingAll ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Downloading...</span>
              </>
            ) : (
              <>
                <ArrowDownToLine className="w-4 h-4" />
                <span>Download All</span>
              </>
            )}
          </button>

          {folder === 'pinterest' ? (
            <button
              onClick={onOpenWipeModal}
              disabled={items.length === 0}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200/80 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs group disabled:opacity-50"
              title="Wipe entire Pinterest directory"
            >
              <Flame className="w-4 h-4 text-rose-600 group-hover:text-white" />
              <span>Purge Store</span>
            </button>
          ) : (
            <div
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 text-xs font-medium flex items-center gap-1.5 cursor-not-allowed opacity-75"
              title={`Full folder wipe is disabled for "${folder}", though individual batches can still be wiped below.`}
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">Store Purge Locked</span>
            </div>
          )}

        </div>
      </div>

      {/* Batches Summary Strip */}
      {batches.length > 0 && (
        <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600 font-semibold">
            <Tag className="w-3.5 h-3.5 text-teal-600" />
            <span>
              {batches.length} Named Upload Batch{batches.length === 1 ? '' : 'es'} in <code className="font-mono text-teal-700">{folder}/</code>
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Each batch includes its own dedicated <strong className="text-rose-600">WIPE / PURGE</strong> button.
          </span>
        </div>
      )}

      {/* Toggle All Uploads Control Bar */}
      {batches.length > 0 && (
        <div className="px-5 py-2.5 bg-[#ebe2c7]/60 border-b border-[#ccbc7e]/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-medium text-slate-800">
            {expandedBatchCount} of {batches.length} upload batch{batches.length === 1 ? '' : 'es'} expanded ({filteredItems.length} total assets)
          </span>
          <button
            onClick={handleToggleAllBatches}
            className="px-3.5 py-1.5 rounded-xl bg-[#f5da7e] hover:bg-[#ccbc7e] text-slate-900 border border-[#ccbc7e] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title={allBatchesCollapsed ? 'Expand all uploaded batches at once' : 'Collapse all uploaded batches at once'}
          >
            {allBatchesCollapsed ? (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5 text-slate-900" />
                <span>Expand All Uploads ({batches.length})</span>
              </>
            ) : (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5 text-slate-900" />
                <span>Collapse All Uploads ({batches.length})</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Batch Sections */}
      {isLoading ? (
        <div className="py-12 text-center text-slate-500 text-xs">
          <div className="inline-flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
            <span>Fetching assets in {folder}/ store...</span>
          </div>
        </div>
      ) : batches.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-xs">
          <div className="flex flex-col items-center gap-2">
            <FileText className="w-8 h-8 text-slate-300" />
            <p className="text-slate-600 font-medium">
              No assets found in <code className="text-teal-600 font-mono font-bold">{folder}/</code>
            </p>
            <p className="text-xs text-slate-400">
              Upload new named batches above to view, export, or purge each batch independently.
            </p>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/80">
          {batches.map((batch, batchIndex) => {
            const isCollapsed = !!collapsedBatches[batch.batchId];
            const totalBatchPages = Math.max(1, Math.ceil(batch.items.length / BATCH_PAGE_SIZE));
            const currentPage = Math.min(batchPages[batch.batchId] || 1, totalBatchPages);
            const startIdx = (currentPage - 1) * BATCH_PAGE_SIZE;
            const visibleBatchItems = batch.items.slice(startIdx, startIdx + BATCH_PAGE_SIZE);

            const batchHeadingPalette = [
              'bg-[#ebe2c7] border-[#ccbc7e]',
              'bg-[#dbcaaf] border-[#ccbc7e]',
              'bg-[#f5da7e] border-[#ccbc7e]',
              'bg-[#ccbc7e] border-[#b8a768]',
              'bg-[#e2dbcc] border-[#ccbc7e]',
            ];
            const headingColorClass = batchHeadingPalette[batchIndex % batchHeadingPalette.length];

            return (
              <div key={batch.batchId} className="bg-white">
                {/* Batch Header Bar with Per-Batch WIPE / PURGE Button */}
                <div className={`px-5 py-3.5 border-b flex flex-col md:flex-row md:items-center justify-between gap-3 ${headingColorClass}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => toggleBatchCollapse(batch.batchId)}
                      className="p-1.5 rounded-lg bg-white/85 border border-[#ccbc7e] text-slate-800 hover:text-slate-950 hover:bg-white transition-colors cursor-pointer shrink-0"
                      title={isCollapsed ? 'Expand batch files' : 'Collapse batch files'}
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 truncate">
                          <Tag className="w-3.5 h-3.5 text-slate-800 shrink-0" />
                          <span className="truncate">{batch.batchName}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/80 border border-[#ccbc7e] text-slate-900 font-mono text-[11px] font-bold">
                          {batch.items.length} {batch.items.length === 1 ? 'file' : 'files'}
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-slate-800">
                          {formatSize(batch.totalSize)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-700 font-mono font-medium mt-0.5">
                        Batch ID: {batch.batchId} · Updated {formatDate(batch.lastModified)}
                      </p>
                    </div>
                  </div>

                  {/* Per-Batch Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleCopyBatchLinks(batch)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer border ${
                        copiedBatchId === batch.batchId
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white hover:bg-teal-50 text-slate-700 hover:text-teal-800 border-slate-200'
                      }`}
                      title={`Copy all ${batch.items.length} URLs in this batch`}
                    >
                      {copiedBatchId === batch.batchId ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-teal-600" />
                          <span>Copy URLs ({batch.items.length})</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() =>
                        exportUrlsList(
                          batch.items,
                          'txt',
                          batch.batchName.replace(/[^a-zA-Z0-9_-]/g, '_')
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200 flex items-center gap-1 cursor-pointer"
                      title="Export batch URLs as .TXT"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>.TXT</span>
                    </button>

                    <button
                      onClick={() =>
                        exportUrlsList(
                          batch.items,
                          'csv',
                          batch.batchName.replace(/[^a-zA-Z0-9_-]/g, '_')
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold border border-slate-200 flex items-center gap-1 cursor-pointer"
                      title="Export batch as .CSV"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                      <span>CSV</span>
                    </button>

                    <button
                      onClick={() => handleDownloadBatchFiles(batch)}
                      disabled={downloadingBatchId === batch.batchId}
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-teal-50 text-teal-800 text-[11px] font-bold border border-teal-200/80 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Download all files in this batch"
                    >
                      {downloadingBatchId === batch.batchId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowDownToLine className="w-3.5 h-3.5 text-teal-600" />
                      )}
                      <span>Download</span>
                    </button>

                    {/* Dedicated Batch WIPE / PURGE Button */}
                    <button
                      onClick={() =>
                        onOpenWipeBatch({
                          batchId: batch.batchId,
                          batchName: batch.batchName,
                          itemCount: batch.items.length,
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-[11px] font-extrabold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shadow-rose-600/20"
                      title={`Purge / Wipe all ${batch.items.length} files in "${batch.batchName}"`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>WIPE / PURGE</span>
                    </button>
                  </div>
                </div>

                {/* Batch Table Content */}
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700">
                      <thead className="bg-slate-50/50 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-100">
                        <tr>
                          <th className="py-2.5 px-4 w-14">Preview</th>
                          <th className="py-2.5 px-4">Filename</th>
                          <th className="py-2.5 px-4">Size / Format</th>
                          <th className="py-2.5 px-4">Direct Public Netlify Blob URL (with ?v= index)</th>
                          <th className="py-2.5 px-4">Modified</th>
                          <th className="py-2.5 px-4 text-right">Actions &amp; Download</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {visibleBatchItems.map((item) => {
                          const isVideo =
                            item.contentType.includes('video') ||
                            item.filename.endsWith('.mp4') ||
                            item.filename.endsWith('.mov');

                          const urlParts = item.url.split('?v=');
                          const baseUrlPart = urlParts[0];
                          const versionPart = urlParts[1] ? `?v=${urlParts[1]}` : '';

                          return (
                            <tr key={item.key} className="hover:bg-teal-50/30 transition-colors group">
                              
                              {/* Media Thumbnail */}
                              <td className="py-2.5 px-4">
                                <button
                                  onClick={() => onPreviewMedia(item)}
                                  className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center relative group/thumb cursor-pointer shrink-0 shadow-xs"
                                  title="Click to preview"
                                >
                                  {isVideo ? (
                                    <div className="relative w-full h-full flex items-center justify-center bg-slate-900 text-purple-400">
                                      <FileVideo className="w-5 h-5" />
                                      <span className="absolute bottom-0 right-0 bg-purple-600 text-white text-[8px] font-bold px-1 rounded-tl">MP4</span>
                                    </div>
                                  ) : (
                                    <img
                                      src={item.url}
                                      alt={item.filename}
                                      className="w-full h-full object-cover group-hover/thumb:scale-110 transition-transform"
                                      loading="lazy"
                                      onError={(e) => {
                                        (e.target as HTMLElement).style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <div className="absolute inset-0 bg-teal-600/40 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center text-white transition-opacity">
                                    <Eye className="w-4 h-4" />
                                  </div>
                                </button>
                              </td>

                              {/* Filename */}
                              <td className="py-2.5 px-4 max-w-[200px]">
                                <div className="font-bold text-slate-900 truncate">{item.filename}</div>
                                <div className="text-[10px] text-slate-400 font-mono truncate">{item.key}</div>
                              </td>

                              {/* Format & Size */}
                              <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-slate-700 font-semibold uppercase text-[10px]">
                                    {item.filename.split('.').pop() || 'file'}
                                  </span>
                                  <span className="text-slate-500 font-medium">{formatSize(item.size)}</span>
                                </div>
                              </td>

                              {/* Direct Public Netlify Blob URL */}
                              <td className="py-2.5 px-4 min-w-[300px] max-w-[440px]">
                                <div className="flex items-center gap-2 bg-slate-50 hover:bg-white border border-slate-200/90 rounded-xl px-2.5 py-1.5 font-mono text-[11px] transition-colors shadow-2xs">
                                  <div className="truncate flex-1 text-slate-700" title={item.url}>
                                    <span>{baseUrlPart}</span>
                                    {versionPart && (
                                      <span className="text-teal-700 font-bold bg-teal-50 px-1 rounded ml-0.5">
                                        {versionPart}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    onClick={() => handleCopySingle(item.url, item.key)}
                                    className={`p-1 rounded-lg border text-xs transition-colors shrink-0 cursor-pointer ${
                                      copiedKey === item.key
                                        ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                        : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                                    }`}
                                    title="Copy direct URL"
                                  >
                                    {copiedKey === item.key ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors shrink-0"
                                    title="Open URL in new tab"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </div>
                              </td>

                              {/* Modified Date */}
                              <td className="py-2.5 px-4 text-slate-500 text-[11px] whitespace-nowrap">
                                {formatDate(item.lastModified)}
                              </td>

                              {/* Actions & Download */}
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  
                                  <button
                                    onClick={() => handleDownloadSingle(item)}
                                    disabled={downloadingKey === item.key}
                                    className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-600 text-teal-800 hover:text-white border border-teal-200/90 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-2xs group/dl"
                                    title={`Download ${item.filename} directly to your device`}
                                  >
                                    {downloadingKey === item.key ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Download className="w-3.5 h-3.5 text-teal-600 group-hover/dl:text-white" />
                                    )}
                                    <span className="hidden sm:inline">Download</span>
                                  </button>

                                  <button
                                    onClick={() => onPreviewMedia(item)}
                                    className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200/80 text-slate-700 transition-colors cursor-pointer"
                                    title="Preview asset modal"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    onClick={() => handleDeleteItem(item.key)}
                                    disabled={deletingKey === item.key}
                                    className={`px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                                      confirmDeleteKey === item.key
                                        ? 'bg-rose-600 border-rose-600 text-white'
                                        : 'bg-slate-100 hover:bg-rose-50 border-slate-200/80 hover:border-rose-200 text-slate-500 hover:text-rose-600'
                                    }`}
                                    title={confirmDeleteKey === item.key ? 'Click again to confirm deletion' : 'Delete from Netlify Blobs'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    {confirmDeleteKey === item.key && <span>Confirm</span>}
                                  </button>

                                </div>
                              </td>

                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Per-Batch Pagination when > 50 files */}
                    {batch.items.length > BATCH_PAGE_SIZE && (
                      <div className="px-5 py-2.5 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 font-mono">
                        <span>
                          Showing {startIdx + 1}–{Math.min(startIdx + BATCH_PAGE_SIZE, batch.items.length)} of {batch.items.length} assets in "{batch.batchName}"
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setBatchPage(batch.batchId, Math.max(1, currentPage - 1))}
                            disabled={currentPage <= 1}
                            className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-bold px-2">
                            {currentPage} / {totalBatchPages}
                          </span>
                          <button
                            onClick={() => setBatchPage(batch.batchId, Math.min(totalBatchPages, currentPage + 1))}
                            disabled={currentPage >= totalBatchPages}
                            className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Table Footer info */}
      <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
        <span>Showing {filteredItems.length} of {items.length} assets across {batches.length} batch{batches.length === 1 ? '' : 'es'}</span>
        <span>Store: <strong className="text-teal-800 font-bold">pinterest-staging</strong> | Prefix: <strong className="text-slate-700">{folder}/</strong></span>
      </div>

    </div>
  );
};
