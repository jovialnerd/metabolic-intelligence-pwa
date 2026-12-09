/**
 * Said whenever the phone hands over something other than the file's content. A file
 * that is still only in iCloud Drive, Google Drive or another cloud folder can arrive
 * empty, as a placeholder, or unreadable; the browser cannot fetch it from the cloud.
 */
export const CLOUD_HINT =
  'If it is in iCloud Drive, Google Drive or another cloud folder, download it to the phone first (in Files or Drive: Download, or Make available offline), then choose the downloaded copy.';

/** A read error from the browser that means the file's content was not available. */
export function isUnreadable(err: unknown): boolean {
  const name = typeof err === 'object' && err !== null && 'name' in err ? String((err as { name: unknown }).name) : '';
  return name === 'NotReadableError' || name === 'NotFoundError' || name === 'SecurityError';
}
