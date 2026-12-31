import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { orchestrateChat, isConfigured, chooseModel, getOrchestratorInfo } from './orchestrator.js';
import { generateImage, createImageJob, getImageJob, isImageConfigured } from './image.js';
import {
  createVideoJob,
  getVideoJob,
  waitForVideoJob,
  estimateVideo,
  getVideoContent,
  isVideoConfigured
} from './video.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3000;

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const IMAGE_UPLOAD_EXTENSIONS = new Set([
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
]);
const VIDEO_UPLOAD_EXTENSIONS = new Set(['mp4', 'm4v', 'mov', 'webm']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
});

function handleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large. Maximum size is 100 MB.'
        : err.message || 'Upload failed';
    res.status(status).json({ error: message, ...(err.code ? { code: err.code } : {}) });
  });
}

function parseHistory(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function buildAttachment(file, duration) {
  if (!file) return null;

  const mimetype = String(file.mimetype || '').toLowerCase();
  const filename = String(file.originalname || '');
  const dot = filename.lastIndexOf('.');
  const ext = dot > -1 ? filename.slice(dot + 1).toLowerCase() : '';
  const parsedDuration = Number(duration);
  const mediaDuration = Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : null;

  if (mimetype.startsWith('image/') || IMAGE_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      kind: 'image',
      buffer: file.buffer,
      mimetype,
      filename,
      size: file.size,
      duration: null
    };
  }
  if (mimetype.startsWith('video/') || VIDEO_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      kind: 'video',
      buffer: file.buffer,
      mimetype,
      filename,
      size: file.size,
      duration: mediaDuration
    };
  }

  throw Object.assign(new Error('Unsupported file type. Attach a photo or a video.'), {
    status: 400,
    code: 'unsupported_file_type'
  });
}

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

function handleError(res, err) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(err.code ? { code: err.code } : {}),
    ...(err.details && status < 500 ? { details: err.details } : {})
  });
}

app.get('/api', (req, res) => {
  res.json({ message: 'Hello from backend', ...getOrchestratorInfo() });
});

app.get('/api/models', (req, res) => {
  res.json({
    ...getOrchestratorInfo(),
    image: {
      provider: 'fal',
      configured: isImageConfigured(),
      model: process.env.FAL_IMAGE_MODEL || 'fal-ai/z-image/turbo',
      editModel: process.env.FAL_IMAGE_EDIT_MODEL || 'fal-ai/z-image/turbo/image-to-image'
    },
    video: {
      provider: 'fal',
      configured: isVideoConfigured(),
      model: process.env.FAL_VIDEO_MODEL || 'minimax/h3/text-to-video',
      editModel: process.env.FAL_VIDEO_EDIT_MODEL || 'minimax/h3/reference-to-video'
    }
  });
});

app.post('/api/chat', handleUpload, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  let attachment;
  try {
    attachment = buildAttachment(req.file, req.body?.duration);
  } catch (err) {
    return handleError(res, err);
  }

  if (!message && !attachment) {
    return res.status(400).json({ error: 'Message or attachment is required' });
  }

  try {
    const result = await orchestrateChat({
      message,
      history: parseHistory(req.body?.history),
      model: req.body?.model,
      task: req.body?.task,
      attachment
    });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/image/generate', async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

  const options = {
    prompt,
    model: req.body?.model,
    aspectRatio: req.body?.aspectRatio || req.body?.aspect_ratio,
    resolution: req.body?.resolution,
    imageCount: req.body?.imageCount ?? req.body?.image_count,
    tool: req.body?.tool,
    idempotencyKey: req.body?.idempotencyKey || req.headers['idempotency-key']
  };

  try {
    if (req.body?.wait === false) {
      const job = await createImageJob(options);
      return res.json({ status: 'queued', ...job });
    }
    const result = await generateImage({ ...options, timeoutMs: req.body?.timeoutMs });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/image/:id', async (req, res) => {
  try {
    const job = await getImageJob(req.params.id);
    res.json(job);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/image/:id/content', async (req, res) => {
  try {
    const job = await getImageJob(req.params.id);
    const item = job.images && job.images[0];
    if (!item || !item.url) {
      return res.status(404).json({ error: 'Image is not ready' });
    }

    const upstream = await fetch(item.url);
    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).json({ error: `Image download failed (${upstream.status})` });
    }

    const contentType = upstream.headers.get('content-type') || 'image/png';
    const ext = contentType.includes('jpeg')
      ? 'jpg'
      : contentType.includes('webp')
        ? 'webp'
        : contentType.includes('png')
          ? 'png'
          : 'png';
    const safeId = String(req.params.id).replace(/[^\w.-]/g, '');

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="gostudio-image-${safeId}.${ext}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/video/estimate', async (req, res) => {
  try {
    const result = await estimateVideo({
      model: req.query.model,
      seconds: req.query.seconds,
      resolution: req.query.resolution
    });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
});

app.post('/api/video/generate', async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

  const options = {
    prompt,
    model: req.body?.model,
    seconds: req.body?.seconds ?? req.body?.duration,
    resolution: req.body?.resolution,
    aspectRatio: req.body?.aspectRatio || req.body?.aspect_ratio,
    imageUrl: req.body?.imageUrl || req.body?.image_url,
    idempotencyKey: req.body?.idempotencyKey || req.headers['idempotency-key'],
    extra: req.body?.extra && typeof req.body.extra === 'object' ? req.body.extra : {}
  };

  try {
    const job = await createVideoJob(options);
    if (req.body?.wait === true) {
      const result = await waitForVideoJob(job.id, { timeoutMs: req.body?.timeoutMs });
      return res.json(result);
    }
    res.json(job);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/video/:id', async (req, res) => {
  try {
    const job = await getVideoJob(req.params.id);
    res.json(job);
  } catch (err) {
    handleError(res, err);
  }
});

app.get('/api/video/:id/content', async (req, res) => {
  try {
    const upstream = await getVideoContent(req.params.id);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    if (req.query.download === '1' || req.query.download === 'true') {
      const safeId = String(req.params.id).replace(/[^\w.-]/g, '');
      res.setHeader('Content-Disposition', `attachment; filename="gostudio-video-${safeId}.mp4"`);
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    handleError(res, err);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`AI configured: ${isConfigured()} (provider: ${process.env.AI_PROVIDER || 'freeai'})`);
  console.log(`Image configured: ${isImageConfigured()} | Video configured: ${isVideoConfigured()}`);
});
