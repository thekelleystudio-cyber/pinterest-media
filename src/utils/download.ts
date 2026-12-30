/**
 * Utility functions for clipboard copying and direct file downloads
 */

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.error('Copy fallback failed:', err);
    return false;
  }
}

/**
 * Downloads an asset to the user's local disk
 */
export async function downloadAsset(
  url: string,
  filename: string,
  localBlob?: Blob | File
): Promise<void> {
  // If we already have a local File or Blob in memory, download directly
  if (localBlob) {
    const blobUrl = URL.createObjectURL(localBlob);
    triggerDownload(blobUrl, filename);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    return;
  }

  // Try downloading via the dedicated backend download endpoint first
  const downloadApiUrl = `/api/download?filename=${encodeURIComponent(filename)}&url=${encodeURIComponent(url)}`;
  
  try {
    const response = await fetch(downloadApiUrl);
    if (response.ok) {
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerDownload(blobUrl, filename);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      return;
    }
  } catch (err) {
    console.warn('Backend download proxy failed, falling back to direct URL fetch:', err);
  }

  // Fallback: Fetch directly or trigger <a> download
  try {
    const directRes = await fetch(url, { mode: 'cors' });
    if (directRes.ok) {
      const blob = await directRes.blob();
      const blobUrl = URL.createObjectURL(blob);
      triggerDownload(blobUrl, filename);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      return;
    }
  } catch {
    // If CORS prevents fetch, use standard anchor download trigger
  }

  triggerDownload(url, filename);
}

function triggerDownload(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Downloads a list of URLs as a .txt or .csv file
 */
export function exportUrlsList(
  items: { filename: string; url: string; size?: number; lastModified?: string }[],
  format: 'txt' | 'csv',
  folderName: string = 'pinterest'
) {
  if (items.length === 0) return;

  let content = '';
  let filename = `urls-${folderName}-${Date.now()}`;
  let mimeType = 'text/plain;charset=utf-8';

  if (format === 'txt') {
    content = items.map((i) => i.url).join('\n');
    filename += '.txt';
    mimeType = 'text/plain;charset=utf-8';
  } else {
    // CSV format
    const header = 'Filename,Direct Netlify Blob URL,Size (bytes),Last Modified\n';
    const rows = items.map(
      (i) =>
        `"${i.filename.replace(/"/g, '""')}","${i.url.replace(/"/g, '""')}",${i.size || 0},"${i.lastModified || new Date().toISOString()}"`
    );
    content = header + rows.join('\n');
    filename += '.csv';
    mimeType = 'text/csv;charset=utf-8';
  }

  const blob = new Blob([content], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  triggerDownload(blobUrl, filename);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}
