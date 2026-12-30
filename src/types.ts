export type FolderType = 'pinterest' | 'other';

export interface FileAsset {
  key: string;
  folder: FolderType;
  filename: string;
  size: number;
  contentType: string;
  lastModified: string;
  url: string;
  batchId?: string;
  batchName?: string;
}

export interface AssetBatch {
  batchId: string;
  batchName: string;
  items: FileAsset[];
  totalSize: number;
  lastModified: string;
}

export interface UploadQueueItem {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  status: 'queued' | 'presigning' | 'uploading' | 'completed' | 'error';
  progress: number; // 0 to 100
  error?: string;
  publicUrl?: string;
  fileKey?: string;
  batchId?: string;
  batchName?: string;
}

export interface StorageConfigStatus {
  isNetlifyBlobsConnected: boolean;
  isR2Connected?: boolean;
  storeName: string;
  bucketName?: string;
  publicDomain: string;
  hasCustomAdminPassword: boolean;
  activeFolders: FolderType[];
  storageEngine?: string;
  activeStore?: string;
}

// Backwards compatibility alias
export type R2ConfigStatus = StorageConfigStatus;

export interface FolderStats {
  pinterest: number;
  other: number;
}

