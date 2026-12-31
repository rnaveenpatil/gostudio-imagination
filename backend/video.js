import 'dotenv/config';
import { isFalConfigured, uploadFalBuffer, submitFalJob, readFalJob, decodeFalJobId } from './fal.js';

const DEFAULT_MODEL = process.env.FAL_VIDEO_MODEL || 'minimax/h3/text-to-video';
const DEFAULT_EDIT_MODEL = process.env.FAL_VIDEO_EDIT_MODEL || 'kling/v4/video-to-video/edit';
const DEFAULT_RESOLUTION = process.env.FAL_VIDEO_RESOLUTION || '1080p';
const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm'];
const MIME_TO_EXT = {
  'video/mp4': 'mp4', 'video/x-m4v': 'm4v',
  'video/quicktime': 'mov', 'video/webm': 'webm'
};
const EXT_TO_MIME = {
  mp4: 'video/mp4', m4v: 'video/x-m4v',
  mov: 'video/quicktime', webm: 'video/webm'
};
const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '21:9', '4:3', '3:4'];
const JOB_ENDPOINTS = new Map();

export function isVideoConfigured() {
  return isFalConfigured();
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

function normalizeSeconds(value, { min = 5, max = 15, fallback = 5, integer = true } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  const clamped = Math.min(max, Math.max(min, number));
  return integer ? Math.round(clamped) : Number(clamped.toFixed(2));
}

function normalizeAspectRatio(value) {
  return ASPECT_RATIOS.includes(value) ? value : '16:9';
}

function rememberEndpoint(id, endpoint) {
  JOB_ENDPOINTS.set(String(id), endpoint);
  if (JOB_ENDPOINTS.size > 2000) JOB_ENDPOINTS.delete(JOB_ENDPOINTS.keys().next().value);
}

function normalizeJob(id, endpoint, job) {
  const data = job.data || {};
  const video = data.video || {};
  const status = job.status;
  return {
    id,
    status: status === 'completed' ? 'completed' : status === 'failed' ? 'failed' : status,
    model: endpoint,
    progress: status === 'completed' ? 100 : status === 'in_progress' ? 50 : 10,
    creditsCharged: null,
    downloadUrl: video.url || null,
    downloadUrlExpiresAt: null,
    error: job.error || null,
    raw: data
  };
}

export async function createVideoJob({
  prompt, model, seconds, duration, resolution, aspectRatio, idempotencyKey, extra = {}
} = {}) {
  if (!prompt) throw Object.assign(new Error('A video prompt is required'), { status: 400 });
  const selectedModel = model?.includes('/') ? model : DEFAULT_MODEL;
  const length = normalizeSeconds(seconds ?? duration);
  const submitted = await submitFalJob(selectedModel, {
    prompt,
    duration: length,
    aspect_ratio: normalizeAspectRatio(aspectRatio),
    resolution: DEFAULT_RESOLUTION,
    ...extra
  });
  rememberEndpoint(submitted.id, selectedModel);
  return {
    id: submitted.id,
    status: 'queued',
    model: selectedModel,
    resolution: DEFAULT_RESOLUTION,
    seconds: length,
    creditsCharged: null,
    downloadUrl: null,
    progress: 10,
    error: null
  };
}

export async function editVideoFromBuffer({
  prompt, buffer, filename, mimetype, duration, model, resolution, idempotencyKey
} = {}) {
  if (!buffer?.length) throw Object.assign(new Error('A video file is required for editing'), { status: 400 });
  if (!prompt) throw Object.assign(new Error('An edit instruction is required'), { status: 400 });
  const extension = resolveVideoExtension(filename, mimetype);
  const length = normalizeSeconds(duration, { min: 3, max: 30, fallback: 5, integer: true });
  if (Number(duration) > 30) {
    throw Object.assign(new Error('Video editing supports source clips up to 30 seconds. Trim the video and try again.'), {
      status: 400, code: 'video_edit_duration_limit'
    });
  }
  const videoUrl = await uploadFalBuffer(buffer, filename || `upload.${extension}`, EXT_TO_MIME[extension] || mimetype);
  const selectedModel = model?.includes('/') ? model : DEFAULT_EDIT_MODEL;
  const submitted = await submitFalJob(selectedModel, {
    prompt: `Edit @Video1 according to these instructions: ${prompt}. Preserve the original subject, scene, and all elements not explicitly requested to change.`,
    video_url: videoUrl,
    duration: length,
    resolution: EDIT_RESOLUTION,
    keep_audio: true
  });
  rememberEndpoint(submitted.id, selectedModel);
  return {
    id: submitted.id,
    status: 'queued',
    model: selectedModel,
    resolution: EDIT_RESOLUTION,
    seconds: length,
    creditsCharged: null,
    downloadUrl: null,
    progress: 10,
    error: null
  };
}

export async function getVideoJob(id) {
  const decoded = decodeFalJobId(id);
  const candidates = [...new Set([decoded?.endpoint, JOB_ENDPOINTS.get(String(id)), DEFAULT_MODEL, DEFAULT_EDIT_MODEL].filter(Boolean))];
  let lastError;
  for (const endpoint of candidates) {
    try {
      const job = await readFalJob(endpoint, id);
      return normalizeJob(id, endpoint, job);
    } catch (err) {
      lastError = err;
      if (![400, 404].includes(Number(err.status))) throw err;
    }
  }
  throw lastError || new Error('Video job not found');
}

export async function waitForVideoJob(id, { timeoutMs = 600000, intervalMs = 3000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await getVideoJob(id);
    if (['completed', 'failed', 'canceled'].includes(last.status)) return last;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return last;
}

export async function estimateVideo({ model, seconds = 5, resolution } = {}) {
  const length = normalizeSeconds(seconds);
  const endpoint = model?.includes('/') ? model : DEFAULT_MODEL;
  const ratePerSecond = DEFAULT_RESOLUTION.toUpperCase() === '4K' ? 0.16 : DEFAULT_RESOLUTION.toUpperCase() === '768P' ? 0.06 : DEFAULT_RESOLUTION.toUpperCase() === '480P' ? 0.05 : 0.13;
  const estimatedCostUsd = length * ratePerSecond;
  return {
    provider: 'fal',
    tool: 'text-to-video',
    model: endpoint,
    resolution: DEFAULT_RESOLUTION,
    seconds: length,
    estimated_credits: null,
    estimated_cost_usd: Number(estimatedCostUsd.toFixed(2)),
    note: 'Estimate uses the published MiniMax H3 rate of ${ratePerSecond}/second. Actual cost depends on the selected fal endpoint and current pricing.'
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
  const upstream = await fetch(job.downloadUrl, { headers: { accept: 'video/*,*/*' } });
  if (!upstream.ok || !upstream.body) {
    const error = new Error(`fal.ai video download failed (${upstream.status})`);
    error.status = upstream.status || 502;
    throw error;
  }
  return upstream;
}
