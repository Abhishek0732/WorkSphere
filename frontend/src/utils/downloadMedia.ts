const MIME_EXTENSION_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const resolveFilename = (rawName: string | undefined, mimeType?: string): string => {
  const cleaned = (rawName || 'attachment')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim() || 'attachment';

  if (/\.[a-z0-9]{2,5}$/i.test(cleaned)) {
    return cleaned;
  }

  const ext = (mimeType && MIME_EXTENSION_MAP[mimeType.toLowerCase()]) || 'jpg';
  return `${cleaned}.${ext}`;
};

const extractDataUrlMime = (src: string): string | undefined => {
  const match = src.match(/^data:([^;]+);/i);
  return match?.[1];
};

const triggerAnchorDownload = (href: string, filename: string, openInNewTab = false) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  if (openInNewTab) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Downloads an attached data-URL or HTTP(S) media file with an appropriate filename and extension.
 */
export const downloadMediaFile = async (src: string, preferredName?: string): Promise<void> => {
  if (
    !src ||
    (!SAFE_RASTER_DATA_IMAGE_RE.test(src) && !src.startsWith('http://') && !src.startsWith('https://'))
  ) {
    return;
  }

  const mimeHint = src.startsWith('data:') ? extractDataUrlMime(src) : undefined;
  const fallbackName = resolveFilename(preferredName, mimeHint);

  try {
    const response = await fetch(src);
    if (!response.ok) {
      throw new Error('Failed to fetch media');
    }
    const blob = await response.blob();
    const finalName = resolveFilename(preferredName, blob.type || mimeHint);
    const objectUrl = URL.createObjectURL(blob);
    try {
      triggerAnchorDownload(objectUrl, finalName);
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  } catch {
    // Fallback for cross-origin URLs without CORS headers
    triggerAnchorDownload(src, fallbackName, true);
  }
};
