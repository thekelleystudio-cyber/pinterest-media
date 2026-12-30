import React, { useState, useEffect } from 'react';
import { FolderType } from '../types';
import { Flame, AlertTriangle, X, Loader2, Tag } from 'lucide-react';

export interface WipeTargetBatch {
  batchId: string;
  batchName: string;
  itemCount: number;
}

interface WipeFolderModalProps {
  folder: FolderType;
  itemCount: number;
  targetBatch?: WipeTargetBatch | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmWipe: () => Promise<void>;
}

export const WipeFolderModal: React.FC<WipeFolderModalProps> = ({
  folder,
  itemCount,
  targetBatch,
  isOpen,
  onClose,
  onConfirmWipe,
}) => {
  const [isWiping, setIsWiping] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setConfirmText('');
      setIsWiping(false);
    }
  }, [isOpen, targetBatch]);

  if (!isOpen) return null;

  const isBatchWipe = Boolean(targetBatch);
  const effectiveCount = targetBatch ? targetBatch.itemCount : itemCount;
  const canConfirm = isBatchWipe || confirmText.toLowerCase() === 'wipe';

  const handleWipe = async () => {
    if (!canConfirm) return;
    setIsWiping(true);
    try {
      await onConfirmWipe();
      setConfirmText('');
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsWiping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-red-900/50 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden animate-in fade-in zoom-in duration-200">
        
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-red-600/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-start justify-between mb-4">
          <div className="w-12 h-12 rounded-2xl bg-red-950 border border-red-800/60 flex items-center justify-center text-red-400">
            <Flame className="w-6 h-6 animate-pulse" />
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 hover:text-slate-300 p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isBatchWipe && targetBatch ? (
          <>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-950/80 border border-red-800/50 text-red-300 text-[11px] font-semibold mb-2">
              <Tag className="w-3 h-3" />
              <span>Batch Purge</span>
            </div>
            <h3 className="text-lg font-bold text-slate-100">
              WIPE Batch <span className="font-mono text-red-400">"{targetBatch.batchName}"</span>?
            </h3>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              This will permanently delete all <strong className="text-red-300 font-semibold">{effectiveCount} asset{effectiveCount === 1 ? '' : 's'}</strong> in this batch from <code className="bg-slate-950 px-1 py-0.5 rounded text-red-400 font-mono">{folder}/</code>. Other uploaded batches will remain untouched.
            </p>
          </>
        ) : (
          <>
            <h3 className="text-lg font-bold text-slate-100">
              Purge All Assets in <span className="font-mono text-red-400">{folder}/</span>?
            </h3>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              This operation will <strong className="text-red-300 font-semibold">instantly and permanently delete all {effectiveCount} assets</strong> stored in the <code className="bg-slate-950 px-1 py-0.5 rounded text-red-400 font-mono">pinterest-staging</code> Netlify Blob store.
            </p>
          </>
        )}

        <div className="mt-4 p-3 bg-red-950/40 border border-red-900/60 rounded-xl text-xs text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>
            This action cannot be undone.
          </span>
        </div>

        {!isBatchWipe && (
          <div className="mt-5 space-y-2">
            <label className="block text-xs font-semibold text-slate-400">
              Type <span className="font-mono text-red-400 uppercase font-bold">WIPE</span> to confirm:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="WIPE"
              className="w-full bg-slate-950 border border-slate-800 focus:border-red-500 rounded-xl px-3.5 py-2.5 text-slate-100 font-mono text-xs uppercase outline-none"
              autoFocus
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isWiping}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            onClick={handleWipe}
            disabled={!canConfirm || isWiping}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 disabled:opacity-40 text-white text-xs font-bold transition-all shadow-lg shadow-red-600/20 flex items-center gap-1.5 cursor-pointer"
          >
            {isWiping ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Purging...
              </>
            ) : (
              <>
                <Flame className="w-3.5 h-3.5" /> {isBatchWipe ? `WIPE Batch (${effectiveCount})` : 'Instant Purge Store'}
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
