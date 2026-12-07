/**
 * Triggers a browser file download for an exported .zip archive.
 */
export function downloadZipBlob(zipBytes: Uint8Array, fileName: string): void {
  const blobBytes = new Uint8Array(zipBytes);
  const blob = new Blob([blobBytes], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
