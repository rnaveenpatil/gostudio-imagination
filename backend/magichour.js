import 'dotenv/config';

const BASE_URL = (process.env.MAGICHOUR_BASE_URL || 'https://api.magichour.ai').replace(/\/+$/, '');
const KEY_ENV_NAMES = [
  'MAGICHOUR_API_KEY',
  'MAGICHOUR_API_KEY_2',
  'MAGICHOUR_API_KEY_3',
  'MAGICHOUR_API_KEY_4'
];

function loadKeys() {
  const seen = new Set();
  const keys = [];
  for (const name of KEY_ENV_NAMES) {
    const value = String(process.env[name] || '').trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    keys.push(value);
  }
  return keys;
}

const KEYS = loadKeys();
const JOB_KEYS = new Map();

export function hasMagicHourKey() {
  return KEYS.length > 0;
}

export function getMagicHourKeyCount() {
  return KEYS.length;
}

export function rememberJobKey(id, apiKey) {
  if (!id || !apiKey) return;
  JOB_KEYS.set(String(id), apiKey);
  if (JOB_KEYS.size > 1000) {
    const oldest = JOB_KEYS.keys().next().value;
    JOB_KEYS.delete(oldest);
  }
}

export function getJobKey(id) {
  return JOB_KEYS.get(String(id)) || KEYS[0] || null;
}

export function isInsufficientCreditsError(err) {
  if (!err) return false;
  const code = String(err.code || '').toLowerCase();
  if (code === 'insufficient_credits' || code === 'insufficient credits') return true;
  if (err.status === 402) return true;
  const message = String(err.message || '').toLowerCase();
  return /insufficient\s+credits|not enough\s+credits|no credits|credit balance|out of credits/.test(message);
}

// Retry only explicit account-level rejections. A timeout, connection loss,
// HTTP 408/409 or 5xx may happen after a paid job was accepted.
export function shouldRotateMagicHourKey(err) {
  if (!err) return false;
  const code = String(err.code || '').toLowerCase();
  const message = String(err.message || '').toLowerCase();
  if (code === 'insufficient_credits' || code === 'insufficient credits' ||
      /insufficient\\s+credits|not enough\\s+credits|no credits|credit balance|out of credits/.test(message)) return true;
  return [401, 402, 403, 429].includes(Number(err.status));
}

function allKeysOutOfCreditsError(lastErr) {
  const err = new Error('All configured Magic Hour API keys are out of credits. Add credits or another API key.');
  err.status = 402;
  err.code = 'insufficient_credits';
  err.details = { keysTried: KEYS.length, lastError: lastErr?.details || null };
  return err;
}

export async function magicHourRequest(path, options = {}, apiKey) {
  if (!apiKey) {
    throw Object.assign(new Error('MAGICHOUR_API_KEY is not configured'), { status: 503 });
  }

  const url = /^https?:\/\//i.test(path) ? path : `${BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${apiKey}`,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });

  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  if (!res.ok) {
    const err = new Error(
      data.error?.message ||
        data.message ||
        data.detail ||
        data.error ||
        `Magic Hour request failed (${res.status})`
    );
    err.status = res.status;
    err.code = data.error?.code || data.code;
    err.details = data;
    throw err;
  }

  return data;
}

export async function withMagicHourKeyRotation(operation) {
  if (!KEYS.length) {
    throw Object.assign(new Error('MAGICHOUR_API_KEY is not configured'), { status: 503 });
  }

  let lastErr;
  for (const apiKey of KEYS) {
    try {
      return await operation(apiKey);
    } catch (err) {
      lastErr = err;
      if (!shouldRotateMagicHourKey(err)) throw err;
    }
  }

  const exhausted = allKeysOutOfCreditsError(lastErr);
  exhausted.message = `All configured Magic Hour API keys failed. Last error: ${lastErr?.message || 'unknown error'}`;
  exhausted.code = lastErr?.code || 'all_keys_failed';
  exhausted.status = lastErr?.status || 502;
  exhausted.details = { keysTried: KEYS.length, lastStatus: lastErr?.status || null, lastCode: lastErr?.code || null };
  throw exhausted;
}

export async function requestWithMagicHourFallback(path, options = {}) {
  return withMagicHourKeyRotation((apiKey) => magicHourRequest(path, options, apiKey));
}

// Read-only lookups can safely try other keys after a restart loses JOB_KEYS.
export async function magicHourReadWithKeyFallback(path, options = {}, preferredKey = null) {
  const candidates = [...new Set([preferredKey, ...KEYS].filter(Boolean))];
  if (!candidates.length) throw Object.assign(new Error('MAGICHOUR_API_KEY is not configured'), { status: 503 });
  let lastErr;
  for (const apiKey of candidates) {
    try {
      return await magicHourRequest(path, options, apiKey);
    } catch (err) {
      lastErr = err;
      if (![401, 403, 404].includes(Number(err.status))) throw err;
    }
  }
  throw lastErr;
}

export async function uploadMagicHourAsset({
  apiKey,
  type,
  extension,
  buffer,
  contentType
}) {
  if (!apiKey) {
    throw Object.assign(new Error('MAGICHOUR_API_KEY is not configured'), { status: 503 });
  }
  if (!buffer || !buffer.length) {
    throw Object.assign(new Error('File is empty'), { status: 400 });
  }

  const data = await magicHourRequest(
    '/v1/files/upload-urls',
    {
      method: 'POST',
      body: JSON.stringify({ items: [{ type, extension }] })
    },
    apiKey
  );

  const item = data.items && data.items[0];
  if (!item || !item.upload_url || !item.file_path) {
    throw new Error('Magic Hour did not return an upload URL');
  }

  const res = await fetch(item.upload_url, {
    method: 'PUT',
    headers: { 'content-type': contentType || 'application/octet-stream' },
    body: buffer
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Magic Hour upload failed (${res.status})${text ? `: ${text.slice(0, 200)}` : ''}`);
    err.status = res.status >= 500 ? 502 : 400;
    throw err;
  }

  return {
    filePath: item.file_path,
    expiresAt: item.expires_at || null
  };
}
