import React, { useState, useRef, useMemo } from 'react';
import { FolderType, UploadQueueItem } from '../types';
import { 
  Upload, 
  FileImage, 
  FileVideo, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  UploadCloud, 
  Trash2, 
  Loader2,
  Play,
  Layers,
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  ArrowDownToLine,
  Tag,
  PlusCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { copyTextToClipboard, downloadAsset, exportUrlsList } from '../utils/download';

interface BulkUploaderProps {
  activeFolder: FolderType;
  adminToken: string;
  onUploadSuccess: () => void;
}

const MAX_FILES_LIMIT = 600;
const CONCURRENT_UPLOADS = 6; // Chunked concurrency to handle up to 600 assets cleanly
const QUEUE_PAGE_SIZE = 50;

export const BulkUploader: React.FC<BulkUploaderProps> = ({
  activeFolder,
  adminToken,
  onUploadSuccess,
}) => {
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [batchName, setBatchName] = useState<string>('');
  const [batchEditedAfterComplete, setBatchEditedAfterComplete] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [isDownloadingAllBatch, setIsDownloadingAllBatch] = useState(false);
  const [queuePage, setQueuePage] = useState(1);

  const batchNumberRef = useRef(1);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeUploadXhrs = useRef<Map<string, XMLHttpRequest>>(new Map());

  // Helper to format file size
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // Process incoming files
  const handleFilesAdded = (filesList: FileList | File[]) => {
    setWarningMsg(null);
    const filesArray = Array.from(filesList);

    if (filesArray.length === 0) return;

    const validFiles = filesArray.filter((file) => file.size > 0);

    if (validFiles.length < filesArray.length) {
      setWarningMsg('Some empty files (0 bytes) were skipped.');
    }

    const allCompleted = queue.length > 0 && queue.every((i) => i.status === 'completed');

    if (allCompleted) {
      if (!batchEditedAfterComplete) {
        setBatchName('');
      }
      setBatchEditedAfterComplete(false);
      setQueuePage(1);
    }

    setQueue((prev) => {
      const baseQueue = prev.length > 0 && prev.every((i) => i.status === 'completed') ? [] : prev;
      const remainingSlots = MAX_FILES_LIMIT - baseQueue.length;
      if (remainingSlots <= 0) {
        setWarningMsg(`Queue full! Maximum ${MAX_FILES_LIMIT} assets per batch.`);
        return baseQueue;
      }

      if (validFiles.length > remainingSlots) {
        setWarningMsg(
          `Selected ${validFiles.length} files. Capped at remaining limit of ${remainingSlots} (Max ${MAX_FILES_LIMIT}).`
        );
      }

      const filesToTake = validFiles.slice(0, remainingSlots);

      const newItems: UploadQueueItem[] = filesToTake.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 9)}`,
        file,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        status: 'queued',
        progress: 0,
      }));

      return [...baseQueue, ...newItems];
    });
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const handleRemoveFromQueue = (id: string) => {
    const xhr = activeUploadXhrs.current.get(id);
    if (xhr) {
      xhr.abort();
      activeUploadXhrs.current.delete(id);
    }
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearQueue = () => {
    activeUploadXhrs.current.forEach((xhr) => xhr.abort());
    activeUploadXhrs.current.clear();
    setQueue([]);
    setIsUploading(false);
    setQueuePage(1);
    setBatchEditedAfterComplete(false);
  };

  const handleClearCompleted = () => {
    setQueue((prev) => prev.filter((item) => item.status !== 'completed'));
    setQueuePage(1);
    setBatchEditedAfterComplete(false);
  };

  const handleStartNextBatch = () => {
    setQueue([]);
    setBatchName('');
    setBatchEditedAfterComplete(false);
    setWarningMsg(null);
    setQueuePage(1);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Upload single item into Netlify Blobs 'pinterest-staging' store with batch metadata
  const uploadSingleItem = async (
    item: UploadQueueItem,
    resolvedBatchId: string,
    resolvedBatchName: string
  ): Promise<boolean> => {
    setQueue((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? {
              ...i,
              status: 'presigning',
              progress: 5,
              batchId: resolvedBatchId,
              batchName: resolvedBatchName,
            }
          : i
      )
    );

    try {
      const prepRes = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          filename: item.name,
          contentType: item.type,
          folder: activeFolder,
          batchId: resolvedBatchId,
          batchName: resolvedBatchName,
        }),
      });

      if (!prepRes.ok) {
        const text = await prepRes.text();
        let errMsg = `Upload init failed (HTTP ${prepRes.status})`;
        try {
          const errData = JSON.parse(text) as { error?: string };
          if (errData?.error) errMsg = errData.error;
        } catch {
          if (text && text.trim().startsWith('<')) {
            errMsg = `HTTP ${prepRes.status}: Endpoint returned HTML instead of API JSON (ensure Netlify Functions are deployed).`;
          }
        }
        throw new Error(errMsg);
      }

      const prepContentType = prepRes.headers.get('content-type') || '';
      if (!prepContentType.includes('application/json')) {
        throw new Error('API returned HTML instead of JSON. Redeploy site with Netlify Functions enabled.');
      }

      const { uploadUrl, fileKey, publicUrl } = (await prepRes.json()) as {
        uploadUrl: string;
        fileKey: string;
        publicUrl: string;
      };

      setQueue((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, status: 'uploading', progress: 10, fileKey, publicUrl }
            : i
        )
      );

      return new Promise<boolean>((resolve) => {
        const xhr = new XMLHttpRequest();
        activeUploadXhrs.current.set(item.id, xhr);
        let lastReportedPercent = 10;

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round(10 + (event.loaded / event.total) * 88);
            if (percent - lastReportedPercent >= 5 || percent >= 98) {
              lastReportedPercent = percent;
              setQueue((prev) =>
                prev.map((i) => (i.id === item.id ? { ...i, progress: percent } : i))
              );
            }
          }
        };

        xhr.onload = () => {
          activeUploadXhrs.current.delete(item.id);
          if (xhr.status >= 200 && xhr.status < 300) {
            setQueue((prev) =>
              prev.map((i) =>
                i.id === item.id
                  ? { ...i, status: 'completed', progress: 100, publicUrl, fileKey }
                  : i
              )
            );
            // Warm Netlify CDN edge cache immediately in the background
            if (fileKey) {
              const cleanKey = fileKey.replace(/^\/+/, '');
              fetch(`/api/blobs/${cleanKey}`, { method: 'GET', cache: 'default' }).catch(() => {});
            }
            resolve(true);
          } else {
            let errDetail = `Server error HTTP ${xhr.status}`;
            try {
              const parsed = JSON.parse(xhr.responseText || '{}') as { error?: string };
              if (parsed?.error) errDetail = parsed.error;
            } catch {
              // ignore non-json
            }
            setQueue((prev) =>
              prev.map((i) =>
                i.id === item.id
                  ? { ...i, status: 'error', error: errDetail }
                  : i
              )
            );
            resolve(false);
          }
        };

        xhr.onerror = () => {
          activeUploadXhrs.current.delete(item.id);
          setQueue((prev) =>
            prev.map((i) =>
              i.id === item.id ? { ...i, status: 'error', error: 'Network upload error' } : i
            )
          );
          resolve(false);
        };

        xhr.onabort = () => {
          activeUploadXhrs.current.delete(item.id);
          resolve(false);
        };

        xhr.open('PUT', uploadUrl, true);
        if (item.type) {
          xhr.setRequestHeader('Content-Type', item.type);
        }
        xhr.setRequestHeader('Authorization', `Bearer ${adminToken}`);
        xhr.send(item.file);
      });
    } catch (err: any) {
      setQueue((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, status: 'error', error: err.message || 'Upload failed' } : i
        )
      );
      return false;
    }
  };

  // Start Batch Upload with Concurrent Workers (Chunked execution for up to 600 files)
  const startBatchUpload = async () => {
    if (isUploading) return;
    setIsUploading(true);
    setWarningMsg(null);

    const queuedItems = queue.filter((i) => i.status === 'queued' || i.status === 'error');
    if (queuedItems.length === 0) {
      setIsUploading(false);
      return;
    }

    const trimmedLabel = batchName.trim();
    const resolvedBatchName = trimmedLabel || `Batch #${batchNumberRef.current}`;
    if (!trimmedLabel) {
      setBatchName(resolvedBatchName);
    }
    batchNumberRef.current += 1;

    const resolvedBatchId = `batch_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    let index = 0;

    const runWorker = async () => {
      while (index < queuedItems.length) {
        const itemToUpload = queuedItems[index];
        index++;
        await uploadSingleItem(itemToUpload, resolvedBatchId, resolvedBatchName);
      }
    };

    const workers = Array.from({ length: Math.min(CONCURRENT_UPLOADS, queuedItems.length) }, () =>
      runWorker()
    );

    await Promise.all(workers);

    setIsUploading(false);
    setBatchEditedAfterComplete(false);
    onUploadSuccess();
  };

  // Copy single URL
  const handleCopySingleUrl = async (url: string, id: string) => {
    const success = await copyTextToClipboard(url);
    if (success) {
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // Copy all completed URLs
  const handleCopyAllCompletedUrls = async () => {
    const completedItems = queue.filter((i) => i.status === 'completed' && i.publicUrl);
    if (completedItems.length === 0) return;

    const urls = completedItems.map((i) => i.publicUrl!).join('\n');
    const success = await copyTextToClipboard(urls);
    if (success) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2500);
    }
  };

  // Download single uploaded item
  const handleDownloadSingle = async (item: UploadQueueItem) => {
    if (!item.publicUrl) return;
    setDownloadingId(item.id);
    try {
      await downloadAsset(item.publicUrl, item.name, item.file);
    } finally {
      setTimeout(() => setDownloadingId(null), 600);
    }
  };

  // Download all completed items in batch
  const handleDownloadAllCompleted = async () => {
    const completedItems = queue.filter((i) => i.status === 'completed' && i.publicUrl);
    if (completedItems.length === 0 || isDownloadingAllBatch) return;

    setIsDownloadingAllBatch(true);
    try {
      for (const item of completedItems) {
        await downloadAsset(item.publicUrl!, item.name, item.file);
        await new Promise((r) => setTimeout(r, 350));
      }
    } finally {
      setIsDownloadingAllBatch(false);
    }
  };

  // Calculate stats for global progress bar
  const totalItems = queue.length;
  const completedItemsList = useMemo(
    () => queue.filter((i) => i.status === 'completed' && i.publicUrl),
    [queue]
  );
  const completedCount = completedItemsList.length;
  const errorCount = useMemo(() => queue.filter((i) => i.status === 'error').length, [queue]);
  const inProgressCount = useMemo(
    () => queue.filter((i) => i.status === 'uploading' || i.status === 'presigning').length,
    [queue]
  );
  const pendingCount = useMemo(
    () => queue.filter((i) => i.status !== 'completed').length,
    [queue]
  );

  const totalProgressPercent =
    totalItems > 0
      ? Math.round(
          queue.reduce((acc, curr) => acc + (curr.progress || 0), 0) / totalItems
        )
      : 0;

  const totalQueuePages = Math.max(1, Math.ceil(queue.length / QUEUE_PAGE_SIZE));
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const visibleQueueItems = useMemo(() => {
    const start = (safeQueuePage - 1) * QUEUE_PAGE_SIZE;
    return queue.slice(start, start + QUEUE_PAGE_SIZE);
  }, [queue, safeQueuePage]);

  const handleBatchNameChange = (val: string) => {
    setBatchName(val);
    if (queue.length > 0 && queue.every((i) => i.status === 'completed')) {
      setBatchEditedAfterComplete(true);
    }
  };

  return (
    <div className="bg-[#e2dbcc] border border-[#ccbc7e] rounded-3xl p-6 shadow-sm">
      
      {/* Title bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#ccbc7e]/70">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-[#ccbc7e] border border-slate-700/20 flex items-center justify-center text-slate-900 shadow-sm">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Netlify Blobs Batch Uploader
            </h3>
            <p className="text-xs text-slate-700 font-medium">
              Target Blob Store: <span className="font-mono text-slate-900 font-bold">pinterest-staging</span> (Up to {MAX_FILES_LIMIT} assets per named batch)
            </p>
          </div>
        </div>

        {queue.length > 0 && (
          <div className="flex items-center gap-2">
            {completedCount > 0 && (
              <button
                onClick={handleClearCompleted}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
              >
                Clear Completed ({completedCount})
              </button>
            )}
            <button
              onClick={handleClearQueue}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear All
            </button>
          </div>
        )}
      </div>

      {/* Drag & Drop Dropzone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-7 text-center transition-all cursor-pointer relative ${
          isDragging
            ? 'border-slate-900 bg-[#f5da7e] scale-[0.99]'
            : 'border-[#ccbc7e] hover:border-slate-700 bg-[#f5da7e]/65 hover:bg-[#f5da7e]/85'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,.jpg,.png,.webp,.mp4,.mov,.gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              handleFilesAdded(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="flex flex-col items-center justify-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#ccbc7e] border border-slate-700/20 text-slate-900 flex items-center justify-center shadow-xs">
            <Upload className="w-6 h-6" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              Drag & Drop up to {MAX_FILES_LIMIT} media assets here, or{' '}
              <span className="text-slate-900 underline decoration-2 underline-offset-2">browse files</span>
            </p>
            <p className="text-xs text-slate-800 font-medium mt-1">
              Name each batch below so every group gets its own dedicated <span className="font-mono text-rose-800 font-bold">WIPE / PURGE</span> control and clean <span className="font-mono text-slate-900 font-bold">.jpg / .png</span> URLs
            </p>
          </div>

          {/* Batch Label Input inside selected dropzone area */}
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="mt-1 w-full max-w-lg bg-[#ebe2c7] border border-[#ccbc7e] focus-within:bg-[#fffdf6] focus-within:border-slate-800 focus-within:ring-2 focus-within:ring-slate-900/10 rounded-xl px-3 py-2 flex items-center gap-2 shadow-2xs transition-all cursor-default"
          >
            <Tag className="w-4 h-4 text-slate-800 shrink-0" />
            <input
              type="text"
              value={batchName}
              onChange={(e) => handleBatchNameChange(e.target.value)}
              disabled={isUploading}
              placeholder="Optional Batch Label (e.g. Summer Kitchen - 20 Pins)..."
              className="flex-1 bg-transparent text-xs font-semibold text-slate-900 placeholder-slate-600 outline-none disabled:opacity-60"
            />
            <span className="text-[10px] font-mono font-bold text-slate-900 bg-[#ccbc7e] border border-slate-700/20 px-2 py-0.5 rounded-lg shrink-0">
              Max {MAX_FILES_LIMIT}
            </span>
          </div>
        </div>
      </div>

      {/* Warning Alert */}
      {warningMsg && (
        <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800 text-xs flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{warningMsg}</span>
        </div>
      )}

      {/* Queue Progress Bar & Control */}
      {queue.length > 0 && (
        <div className="mt-6 space-y-4">
          
          {/* Global Progress bar container */}
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2">
              <span className="flex items-center gap-2 flex-wrap">
                <span>Batch Upload Progress</span>
                <span className="font-mono text-slate-500 font-normal">
                  ({completedCount}/{totalItems} Completed)
                </span>
                {batchName.trim() && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                    <Tag className="w-3 h-3 text-teal-600" />
                    {batchName.trim()}
                  </span>
                )}
              </span>
              <span className="font-mono text-teal-600">{totalProgressPercent}%</span>
            </div>

            <div className="w-full h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300 rounded-full"
                style={{ width: `${totalProgressPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 font-medium">
              <span>
                {inProgressCount > 0 ? (
                  <span className="text-teal-600 flex items-center gap-1 font-semibold">
                    <Loader2 className="w-3 h-3 animate-spin" /> Uploading {inProgressCount} file(s) concurrently to Netlify Blobs...
                  </span>
                ) : completedCount === totalItems ? (
                  <span className="text-emerald-600 flex items-center gap-1 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Batch Upload Complete! Named batch &amp; WIPE button added below.
                  </span>
                ) : (
                  <span>Ready to process {pendingCount} queued asset{pendingCount === 1 ? '' : 's'}</span>
                )}
              </span>

              {errorCount > 0 && (
                <span className="text-rose-600 font-semibold">{errorCount} error(s)</span>
              )}
            </div>
          </div>

          {/* Upload Button & Quick Batch Rename */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-teal-600" />
              <span>
                Batch Target: <code className="font-mono text-slate-800 font-semibold">{activeFolder}/</code>
                {' · '}
                <strong className="text-teal-700">{batchName.trim() || `Batch #${batchNumberRef.current}`}</strong>
              </span>
            </span>

            <div className="flex items-center gap-2">
              {completedCount === totalItems && (
                <button
                  onClick={handleStartNextBatch}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <PlusCircle className="w-4 h-4 text-teal-400" />
                  <span>Start Next Batch</span>
                </button>
              )}

              <button
                onClick={startBatchUpload}
                disabled={isUploading || queue.every((i) => i.status === 'completed')}
                className="bg-teal-600 hover:bg-teal-700 active:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow-md shadow-teal-600/20 flex items-center gap-2 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Uploading Queue ({inProgressCount} active)...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Upload All ({pendingCount} Pending)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Queue Pagination Bar when queue > 50 */}
          {queue.length > QUEUE_PAGE_SIZE && (
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2 text-xs text-slate-600">
              <span className="font-mono text-[11px]">
                Showing {(safeQueuePage - 1) * QUEUE_PAGE_SIZE + 1}–{Math.min(safeQueuePage * QUEUE_PAGE_SIZE, queue.length)} of {queue.length} queued assets
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setQueuePage((p) => Math.max(1, p - 1))}
                  disabled={safeQueuePage <= 1}
                  className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] font-bold px-2">
                  {safeQueuePage} / {totalQueuePages}
                </span>
                <button
                  onClick={() => setQueuePage((p) => Math.min(totalQueuePages, p + 1))}
                  disabled={safeQueuePage >= totalQueuePages}
                  className="p-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Queue File Grid/List with VISIBLE URLs and DOWNLOAD buttons */}
          <div className="max-h-80 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {visibleQueueItems.map((item) => {
              const isVideo = item.type.includes('video') || item.name.endsWith('.mp4') || item.name.endsWith('.mov');
              const isCompleted = item.status === 'completed' && item.publicUrl;

              return (
                <div
                  key={item.id}
                  className={`border rounded-2xl p-3 text-xs transition-all ${
                    isCompleted
                      ? 'bg-emerald-50/40 border-emerald-200/90 shadow-2xs'
                      : 'bg-slate-50 border-slate-200/80'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    
                    {/* File info */}
                    <div className="flex items-center gap-3 truncate min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-500 shadow-xs">
                        {isVideo ? <FileVideo className="w-4.5 h-4.5 text-purple-600" /> : <FileImage className="w-4.5 h-4.5 text-teal-600" />}
                      </div>

                      <div className="truncate min-w-0">
                        <p className="font-bold text-slate-900 truncate">{item.name}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{formatSize(item.size)}</p>
                      </div>
                    </div>

                    {/* Status & Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      
                      {item.status === 'queued' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-mono text-[10px] font-semibold">
                          Queued
                        </span>
                      )}

                      {item.status === 'presigning' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono text-[10px] flex items-center gap-1 font-semibold">
                          <Loader2 className="w-3 h-3 animate-spin" /> Preparing
                        </span>
                      )}

                      {item.status === 'uploading' && (
                        <div className="flex items-center gap-2">
                          <div className="w-20 bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-teal-600 h-full transition-all"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-teal-600 font-bold">
                            {item.progress}%
                          </span>
                        </div>
                      )}

                      {isCompleted && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleCopySingleUrl(item.publicUrl!, item.id)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                              copiedKey === item.id
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                            title="Copy direct Netlify Blob URL"
                          >
                            {copiedKey === item.id ? (
                              <>
                                <Check className="w-3 h-3 text-white" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-teal-600" />
                                <span>Copy URL</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => handleDownloadSingle(item)}
                            disabled={downloadingId === item.id}
                            className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-600 text-teal-800 hover:text-white border border-teal-200/90 text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer group/btn"
                            title="Download uploaded file to your computer"
                          >
                            {downloadingId === item.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3 text-teal-600 group-hover/btn:text-white" />
                            )}
                            <span>Download</span>
                          </button>

                          <a
                            href={item.publicUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors"
                            title="Open URL in new tab"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}

                      {item.status === 'error' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-mono text-[10px] flex items-center gap-1 font-semibold" title={item.error}>
                          <AlertCircle className="w-3 h-3 text-rose-600" /> Failed
                        </span>
                      )}

                      <button
                        onClick={() => handleRemoveFromQueue(item.id)}
                        className="p-1 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer ml-1"
                        title="Remove"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* VISIBLE ERROR MESSAGE IF FAILED */}
                  {item.status === 'error' && item.error && (
                    <div className="mt-2 pt-1.5 border-t border-rose-200/70 text-[11px] text-rose-700 font-mono break-all">
                      {item.error}
                    </div>
                  )}

                  {/* VISIBLE URL DISPLAY BOX IF COMPLETED */}
                  {isCompleted && item.publicUrl && (
                    <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center gap-2 bg-white/80 rounded-xl px-3 py-1.5 font-mono text-[11px] text-slate-700">
                      <span className="text-[10px] uppercase font-bold text-teal-700 tracking-wider shrink-0 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                        Live URL
                      </span>
                      <span className="truncate select-all text-slate-800 font-medium" title={item.publicUrl}>
                        {item.publicUrl}
                      </span>
                    </div>
                  )}

                </div>
              );
            })}
          </div>

          {/* BULK EXPORT & DOWNLOAD PANEL FOR COMPLETED ASSETS */}
          {completedCount > 0 && (
            <div className="mt-4 bg-teal-900 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    {completedCount} Asset URL{completedCount > 1 ? 's' : ''} Ready
                  </h4>
                </div>
                <p className="text-[11px] text-teal-200 mt-0.5">
                  Direct Netlify Blob URLs ending with each file&apos;s original extension.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleCopyAllCompletedUrls}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    copiedAll
                      ? 'bg-emerald-500 text-slate-950 font-extrabold'
                      : 'bg-teal-700 hover:bg-teal-600 text-white border border-teal-500'
                  }`}
                  title="Copy all uploaded URLs to clipboard"
                >
                  {copiedAll ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedAll ? `Copied ${completedCount} URLs!` : `Copy All (${completedCount})`}</span>
                </button>

                <button
                  onClick={() =>
                    exportUrlsList(
                      completedItemsList.map((i) => ({
                        filename: i.name,
                        url: i.publicUrl!,
                        size: i.size,
                      })),
                      'txt',
                      activeFolder
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-700 text-teal-100 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer border border-teal-600"
                  title="Download .txt list of uploaded URLs"
                >
                  <FileText className="w-3.5 h-3.5 text-teal-300" />
                  <span>.TXT List</span>
                </button>

                <button
                  onClick={() =>
                    exportUrlsList(
                      completedItemsList.map((i) => ({
                        filename: i.name,
                        url: i.publicUrl!,
                        size: i.size,
                      })),
                      'csv',
                      activeFolder
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-700 text-teal-100 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer border border-teal-600"
                  title="Export spreadsheet CSV"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>CSV</span>
                </button>

                <button
                  onClick={handleDownloadAllCompleted}
                  disabled={isDownloadingAllBatch}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-slate-950 text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                  title="Download all uploaded files to disk"
                >
                  {isDownloadingAllBatch ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                  )}
                  <span>Download All Files</span>
                </button>
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
};
