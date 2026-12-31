import 'dotenv/config';
import { isFalConfigured, uploadFalBuffer, submitFalJob, readFalJob, decodeFalJobId } from './fal.js';

const GENERATE_MODEL = process.env.FAL_IMAGE_MODEL || 'fal-ai/z-image/turbo';
const EDIT_MODEL = process.env.FAL_IMAGE_EDIT_MODEL || 'fal-ai/z-image/turbo/image-to-image';
const JOB_ENDPOINTS = new Map();

const IMAGE_EXTENSIONS = [
  'png', 'jpg', 'jpeg', 'jpe', 'jfif', 'heic', 'heif', 'webp',
  'avif', 'jp2', 'tiff', 'tif', 'bmp'
];

const MIME_TO_EXT = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg',
  'image/pjpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif',
  'image/heic': 'heic', 'image/heif': 'heif', 'image/tiff': 'tif',
  'image/bmp': 'bmp', 'image/x-ms-bmp': 'bmp', 'image/jp2': 'jp2'
};

const EXT_TO_MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  jpe: 'image/jpeg', jfif: 'image/jpeg', heic: 'image/heic',
  heif: 'image/heif', webp: 'image/webp', avif: 'image/avif',
  jp2: 'image/jp2', tiff: 'image/tiff', tif: 'image/tiff', bmp: 'image/bmp'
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
  return isFalConfigured();
}

function falImageSize(aspectRatio) {
  if (aspectRatio === '9:16') return 'portrait_16_9';
  if (aspectRatio === '16:9') return 'landscape_16_9';
  if (aspectRatio === '4:3') return 'landscape_4_3';
  if (aspectRatio === '3:4') return 'portrait_4_3';
  return 'square';
}

function rememberEndpoint(id, endpoint) {
  JOB_ENDPOINTS.set(String(id), endpoint);
  if (JOB_ENDPOINTS.size > 2000) JOB_ENDPOINTS.delete(JOB_ENDPOINTS.keys().next().value);
}

export async function createImageJob({
  prompt, model, aspectRatio, resolution, imageCount = 1, tool = 'general', name, idempotencyKey
} = {}) {
  if (!prompt) throw Object.assign(new Error('An image prompt is required'), { status: 400 });
  const endpoint = model?.includes('/') ? model : GENERATE_MODEL;
  const submitted = await submitFalJob(endpoint, {
    prompt,
    image_size: falImageSize(aspectRatio || '1:1'),
    num_images: Math.max(1, Math.min(4, Number(imageCount) || 1)),
    output_format: 'png'
  });
  rememberEndpoint(submitted.id, endpoint);
  return { id: submitted.id, status: 'queued', model: endpoint, creditsCharged: null };
}

export async function editImageFromBuffer({
  prompt, buffer, filename, mimetype, model, resolution, imageCount = 1, name, idempotencyKey
} = {}) {
  if (!buffer?.length) throw Object.assign(new Error('An image file is required for editing'), { status: 400 });
  if (!prompt) throw Object.assign(new Error('An edit instruction is required'), { status: 400 });
  const extension = resolveImageExtension(filename, mimetype);
  const imageUrl = await uploadFalBuffer(buffer, filename || `upload.${extension}`, EXT_TO_MIME[extension] || mimetype);
  const endpoint = model?.includes('/') ? model : EDIT_MODEL;
  const submitted = await submitFalJob(endpoint, {
    prompt,
    image_url: imageUrl,
    num_images: Math.max(1, Math.min(4, Number(imageCount) || 1)),
    output_format: 'png',
    strength: 0.6
  });
  rememberEndpoint(submitted.id, endpoint);
  return { id: submitted.id, status: 'queued', model: endpoint, creditsCharged: null };
}

export async function getImageJob(id) {
  const decoded = decodeFalJobId(id);
  const candidates = [...new Set([decoded?.endpoint, JOB_ENDPOINTS.get(String(id)), GENERATE_MODEL, EDIT_MODEL].filter(Boolean))];
  let lastError;
  for (const endpoint of candidates) {
    try {
      const job = await readFalJob(endpoint, id);
      if (job.status === 'completed') {
        const images = Array.isArray(job.data.images)
          ? job.data.images.map((item) => ({ url: item.url, expiresAt: null }))
          : [];
        return { id, status: 'complete', error: null, creditsCharged: null, images, model: endpoint, raw: job.data };
      }
      return {
        id,
        status: job.status === 'failed' ? 'error' : job.status,
        error: job.error || null,
        creditsCharged: null,
        images: [],
        model: endpoint,
        raw: job.rawStatus
      };
    } catch (err) {
      lastError = err;
      if (![400, 404].includes(Number(err.status))) throw err;
    }
  }
  throw lastError || new Error('Image job not found');
}

export async function waitForImageJob(id, { timeoutMs = 180000, intervalMs = 2000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await getImageJob(id);
    if (['complete', 'error', 'canceled'].includes(last.status)) return last;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return last;
}

export async function generateImage(options = {}) {
  const job = await createImageJob(options);
  return waitForImageJob(job.id, { timeoutMs: options.timeoutMs });
}
