import 'dotenv/config';
import {
  hasMagicHourKey,
  magicHourRequest,
  withMagicHourKeyRotation,
  uploadMagicHourAsset,
  rememberJobKey,
  getJobKey,
  magicHourReadWithKeyFallback
} from './magichour.js';

const IMAGE_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'heic',
  'heif',
  'webp',
  'avif',
  'jp2',
  'tiff',
  'tif',
  'bmp'
];

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/pjpeg': 'jpg',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tif',
  'image/bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/jp2': 'jp2'
};

const EXT_TO_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
  heic: 'image/heic',
  heif: 'image/heif',
  webp: 'image/webp',
  avif: 'image/avif',
  jp2: 'image/jp2',
  tiff: 'image/tiff',
  tif: 'image/tiff',
  bmp: 'image/bmp'
};

export function resolveImageExtension(filename, mimetype) {
  const name = String(filename || '');
  const dot = name.lastIndexOf('.');
  const fromName = dot > -1 ? name.slice(dot + 1).toLowerCase() : '';
  if (IMAGE_EXTENSIONS.includes(fromName)) return fromName;

  const fromMime = MIME_TO_EXT[String(mimetype || '').toLowerCase()];
  if (fromMime) return fromMime;

  throw Object.assign(
    new Error(`Unsupported image type. Supported: ${IMAGE_EXTENSIONS.join(', ')}`),
    { status: 400, code: 'unsupported_image_type' }
  );
}

export function isImageConfigured() {
  return hasMagicHourKey();
}

export async function createImageJob({
  prompt,
  model,
  aspectRatio,
  resolution,
  imageCount = 1,
  tool = 'general',
  name,
  idempotencyKey
} = {}) {
  if (!prompt) {
    throw Object.assign(new Error('An image prompt is required'), { status: 400 });
  }

  const body = {
    image_count: imageCount,
    model: model || process.env.MAGICHOUR_IMAGE_MODEL || 'z-image-turbo',
    aspect_ratio: aspectRatio || '1:1',
    resolution: resolution || '640px',
    style: { prompt, tool },
    name: name || `AI Image ${new Date().toISOString()}`
  };

  const result = await withMagicHourKeyRotation(async (apiKey) => {
    const data = await magicHourRequest(
      '/v1/ai-image-generator',
      {
        method: 'POST',
        body: JSON.stringify(body),
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
      },
      apiKey
    );
    return { data, apiKey };
  });

  rememberJobKey(result.data.id, result.apiKey);
  return {
    id: result.data.id,
    creditsCharged: result.data.credits_charged ?? result.data.creditsCharged ?? null
  };
}

export async function editImageFromBuffer({
  prompt,
  buffer,
  filename,
  mimetype,
  model,
  resolution,
  imageCount = 1,
  name,
  idempotencyKey
} = {}) {
  if (!buffer || !buffer.length) {
    throw Object.assign(new Error('An image file is required for editing'), { status: 400 });
  }
  if (!prompt) {
    throw Object.assign(new Error('An edit instruction is required'), { status: 400 });
  }

  const extension = resolveImageExtension(filename, mimetype);
  const body = {
    image_count: imageCount,
    model: model || process.env.MAGICHOUR_EDIT_MODEL || 'flux-2-klein',
    resolution: resolution || '640px',
    style: { prompt },
    assets: {},
    name: name || `AI Image Edit ${new Date().toISOString()}`
  };

  const result = await withMagicHourKeyRotation(async (apiKey) => {
    const asset = await uploadMagicHourAsset({
      apiKey,
      type: 'image',
      extension,
      buffer,
      contentType: EXT_TO_MIME[extension] || 'application/octet-stream'
    });
    const data = await magicHourRequest(
      '/v1/ai-image-editor',
      {
        method: 'POST',
        body: JSON.stringify({ ...body, assets: { image_file_paths: [asset.filePath] } }),
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
      },
      apiKey
    );
    return { data, apiKey };
  });

  rememberJobKey(result.data.id, result.apiKey);
  return {
    id: result.data.id,
    creditsCharged: result.data.credits_charged ?? result.data.creditsCharged ?? null
  };
}

export async function getImageJob(id) {
  const data = await magicHourReadWithKeyFallback(
    `/v1/image-projects/${encodeURIComponent(id)}`,
    { method: 'GET' },
    getJobKey(id)
  );

  return {
    id: data.id,
    status: data.status,
    error: data.error || null,
    creditsCharged: data.credits_charged ?? data.creditsCharged ?? null,
    images: Array.isArray(data.downloads)
      ? data.downloads.map((d) => ({ url: d.url, expiresAt: d.expires_at || d.expiresAt || null }))
      : [],
    raw: data
  };
}

export async function waitForImageJob(id, { timeoutMs = 180000, intervalMs = 2000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;

  while (Date.now() < deadline) {
    last = await getImageJob(id);
    if (last.status === 'complete' || last.status === 'error' || last.status === 'canceled') {
      return last;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return last;
}

export async function generateImage(options = {}) {
  const job = await createImageJob(options);
  const result = await waitForImageJob(job.id, { timeoutMs: options.timeoutMs });
  return result;
}
