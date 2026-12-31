import 'dotenv/config';
import { fal } from '@fal-ai/client';

const API_KEY = String(process.env.FAL_KEY || '').trim();

if (API_KEY) {
  fal.config({ credentials: API_KEY });
}

export function isFalConfigured() {
  return Boolean(API_KEY);
}

export function getFalClient() {
  if (!API_KEY) {
    throw Object.assign(new Error('FAL_KEY is not configured'), { status: 503, code: 'fal_not_configured' });
  }
  return fal;
}

export async function uploadFalBuffer(buffer, filename, mimetype = 'application/octet-stream') {
  if (!buffer || !buffer.length) {
    throw Object.assign(new Error('File is empty'), { status: 400 });
  }
  const blob = new Blob([buffer], { type: mimetype });
  return getFalClient().storage.upload(blob);
}

export function encodeFalJobId(endpoint, requestId) {
  return `fal_${Buffer.from(endpoint).toString('base64url')}_${requestId}`;
}

export function decodeFalJobId(id) {
  const match = /^fal_([A-Za-z0-9_-]+)_(.+)$/.exec(String(id || ''));
  if (!match) return null;
  try { return { endpoint: Buffer.from(match[1], 'base64url').toString('utf8'), requestId: match[2] }; }
  catch { return null; }
}

export async function submitFalJob(endpoint, input) {
  const client = getFalClient();
  const result = await client.queue.submit(endpoint, { input });
  if (!result?.request_id) throw new Error('fal.ai did not return a request ID');
  return { id: encodeFalJobId(endpoint, result.request_id), requestId: result.request_id, endpoint };
}

export async function readFalJob(endpoint, id) {
  const client = getFalClient();
  const decoded = decodeFalJobId(id);
  if (decoded) { endpoint = decoded.endpoint; id = decoded.requestId; }
  const status = await client.queue.status(endpoint, { requestId: id, logs: false });
  const normalized = String(status?.status || '').toUpperCase();
  if (normalized === 'COMPLETED') {
    const result = await client.queue.result(endpoint, { requestId: id });
    return { status: 'completed', data: result?.data || {}, rawStatus: status };
  }
  if (normalized === 'IN_PROGRESS') return { status: 'in_progress', data: null, rawStatus: status };
  if (normalized === 'IN_QUEUE') return { status: 'queued', data: null, rawStatus: status };
  if (normalized === 'FAILED' || normalized === 'ERROR') {
    return { status: 'failed', data: null, error: status?.error || 'fal.ai job failed', rawStatus: status };
  }
  return { status: normalized.toLowerCase() || 'queued', data: null, rawStatus: status };
}
