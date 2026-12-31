import 'dotenv/config';
import {
  hasMagicHourKey,
  magicHourRequest,
  withMagicHourKeyRotation,
  requestWithMagicHourFallback,
  uploadMagicHourAsset,
  rememberJobKey,
  getJobKey
} from './magichour.js';

const DEFAULT_MODEL = process.env.MAGICHOUR_VIDEO_MODEL || 'minimax-h3';
const DEFAULT_EDIT_MODEL = process.env.MAGICHOUR_VIDEO_EDIT_MODEL || 'ltx-2.5';
const DEFAULT_RESOLUTION = process.env.MAGICHOUR_VIDEO_RESOLUTION || '480p';

const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm'];
const MIME_TO_EXT = {
  'video/mp4': 'mp4',
  'video/x-m4v': 'm4v',
  'video/quicktime': 'mov',
  'video/webm': 'webm'
};
const EXT_TO_MIME = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm'
};
const ASPECT_RATIOS = ['16:9', '9:16', '1:1'];

export function isVideoConfigured() {
  return hasMagicHourKey();
}

export function resolveVideoExtension(filename, mimetype) {
  const name = String(filename || '');
  const dot = name.lastIndexOf('.');
  const fromName = dot > -1 ? name.slice(dot + 1).toLowerCase() : '';
  if (VIDEO_EXTENSIONS.includes(fromName)) return fromName;

  const fromMime = MIME_TO_EXT[String(mimetype || '').toLowerCase()];
  if (fromMime) return fromMime;

  throw Object.assign(
    new Error(`Unsupported video type. Supported: ${VIDEO_EXTENSIONS.join(', ')}`),
    { status: 400, code: 'unsupported_video_type' }
  );
}

function normalizeSeconds(value, { min = 1, max = 60, fallback = 5, integer = false } = {}) {
  let n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  n = Math.min(max, Math.max(min, n));
  return integer ? Math.round(n) : Number(n.toFixed(2));
}

function normalizeAspectRatio(value) {
  return ASPECT_RATIOS.includes(value) ? value : '16:9';
}

function normalizeJob(data) {
  const rawStatus = String(data.status || 'queued').toLowerCase();
  let status = rawStatus;
  if (rawStatus === 'complete' || rawStatus === 'completed' || rawStatus === 'success' || rawStatus === 'succeeded') {
    status = 'completed';
  } else if (rawStatus === 'error' || rawStatus === 'failed' || rawStatus === 'failure') {
    status = 'failed';
  } else if (rawStatus === 'rendering' || rawStatus === 'in_progress' || rawStatus === 'processing') {
    status = 'in_progress';
  } else if (rawStatus === 'queued' || rawStatus === 'pending' || rawStatus === 'draft') {
    status = 'queued';
  } else if (rawStatus === 'canceled' || rawStatus === 'cancelled') {
    status = 'canceled';
  }

  const progress = status === 'completed' ? 100 : status === 'in_progress' ? 50 : 10;

  const downloads = Array.isArray(data.downloads) ? data.downloads : [];
  const first = downloads[0] || null;
  const downloadUrl =
    first?.url ||
    data.download?.url ||
    (typeof data.download === 'string' ? data.download : null) ||
    data.url ||
    null;

  return {
    id: data.id || data.video_id || data.task_id,
    status,
    model: data.model || DEFAULT_MODEL,
    progress,
    creditsCharged: data.credits_charged ?? data.creditsCharged ?? null,
    downloadUrl,
    downloadUrlExpiresAt: first?.expires_at || data.expires_at || null,
    error: data.error?.message || data.error || null,
    raw: data
  };
}

export async function createVideoJob({
  prompt,
  model,
  seconds,
  duration,
  resolution,
  aspectRatio,
  idempotencyKey,
  extra = {}
} = {}) {
  if (!prompt) {
    throw Object.assign(new Error('A video prompt is required'), { status: 400 });
  }

  const selectedModel = model || DEFAULT_MODEL;
  const selectedResolution = resolution || DEFAULT_RESOLUTION;
  const length = normalizeSeconds(seconds ?? duration, { integer: true });

  const body = {
    name: `Text to Video ${new Date().toISOString()}`,
    model: selectedModel,
    end_seconds: length,
    aspect_ratio: normalizeAspectRatio(aspectRatio),
    resolution: selectedResolution,
    style: { prompt },
    ...extra
  };

  const result = await withMagicHourKeyRotation(async (apiKey) => {
    const data = await magicHourRequest(
      '/v1/text-to-video',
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
    status: 'queued',
    model: selectedModel,
    resolution: selectedResolution,
    seconds: length,
    creditsCharged: result.data.credits_charged ?? result.data.creditsCharged ?? null,
    downloadUrl: null,
    progress: 10,
    error: null
  };
}

export async function editVideoFromBuffer({
  prompt,
  buffer,
  filename,
  mimetype,
  duration,
  model,
  resolution,
  idempotencyKey
} = {}) {
  if (!buffer || !buffer.length) {
    throw Object.assign(new Error('A video file is required for editing'), { status: 400 });
  }
  if (!prompt) {
    throw Object.assign(new Error('An edit instruction is required'), { status: 400 });
  }

  const extension = resolveVideoExtension(filename, mimetype);
  const selectedModel = model || DEFAULT_EDIT_MODEL;
  const selectedResolution = resolution || DEFAULT_RESOLUTION;
  const length = normalizeSeconds(duration, { min: 0.5, max: 60, fallback: 5 });

  const body = {
    name: `AI Video Edit ${new Date().toISOString()}`,
    start_seconds: 0,
    end_seconds: length,
    model: selectedModel,
    resolution: selectedResolution,
    style: { prompt }
  };

  const result = await withMagicHourKeyRotation(async (apiKey) => {
    const asset = await uploadMagicHourAsset({
      apiKey,
      type: 'video',
      extension,
      buffer,
      contentType: EXT_TO_MIME[extension] || 'application/octet-stream'
    });
    const data = await magicHourRequest(
      '/v1/ai-video-editor',
      {
        method: 'POST',
        body: JSON.stringify({ ...body, assets: { video_file_path: asset.filePath } }),
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}
      },
      apiKey
    );
    return { data, apiKey };
  });

  rememberJobKey(result.data.id, result.apiKey);
  return {
    id: result.data.id,
    status: 'queued',
    model: selectedModel,
    resolution: selectedResolution,
    seconds: length,
    creditsCharged: result.data.credits_charged ?? result.data.creditsCharged ?? null,
    downloadUrl: null,
    progress: 10,
    error: null
  };
}

export async function getVideoJob(id) {
  const data = await magicHourRequest(
    `/v1/video-projects/${encodeURIComponent(id)}`,
    { method: 'GET' },
    getJobKey(id)
  );
  const job = normalizeJob(data);
  if (!job.id) job.id = id;
  return job;
}

export async function waitForVideoJob(id, { timeoutMs = 600000, intervalMs = 3000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;

  while (Date.now() < deadline) {
    last = await getVideoJob(id);
    if (last.status === 'completed' || last.status === 'failed' || last.status === 'canceled') {
      return last;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return last;
}

export async function estimateVideo({ model, seconds = 5, resolution } = {}) {
  const length = normalizeSeconds(seconds, { integer: true });
  const params = new URLSearchParams({
    tool: 'text-to-video',
    end_seconds: String(length),
    model: model || DEFAULT_MODEL,
    resolution: resolution || DEFAULT_RESOLUTION
  });
  const data = await requestWithMagicHourFallback(`/v1/estimate/video?${params.toString()}`, {
    method: 'GET'
  });

  return {
    provider: 'magichour',
    tool: 'text-to-video',
    model: data.model || model || DEFAULT_MODEL,
    resolution: data.resolution || resolution || DEFAULT_RESOLUTION,
    seconds: length,
    estimated_credits: data.estimated_credits,
    note: 'No credits are charged for an estimate. Credits are charged when the video job is queued.'
  };
}

export async function getVideoContent(id) {
  const job = await getVideoJob(id);
  if (!job.downloadUrl) {
    throw Object.assign(
      new Error(job.status === 'failed' ? 'Video generation failed' : 'Video is not ready yet'),
      { status: job.status === 'failed' ? 404 : 409 }
    );
  }

  const upstream = await fetch(job.downloadUrl, {
    headers: { accept: 'video/*,*/*' }
  });
  if (!upstream.ok || !upstream.body) {
    const err = new Error(`Magic Hour video download failed (${upstream.status})`);
    err.status = upstream.status || 502;
    throw err;
  }
  return upstream;
}
