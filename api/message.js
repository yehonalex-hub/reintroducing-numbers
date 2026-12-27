import { list, put } from '@vercel/blob';

const BLOB_PATH = 'live-message.json';

function setNoCacheHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

export default async function handler(req, res) {
  setNoCacheHeaders(res);

  if (req.method === 'GET') {
    try {
      const { blobs } = await list({ prefix: BLOB_PATH, limit: 1 });
      const blob = blobs.find((b) => b.pathname === BLOB_PATH) || blobs[0];
      if (!blob) {
        return res.status(200).json({ text: '', style: 'banner', updatedAt: 0 });
      }

      const fetchRes = await fetch(`${blob.url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!fetchRes.ok) {
        return res.status(200).json({ text: '', style: 'banner', updatedAt: 0 });
      }
      const data = await fetchRes.json();
      return res.status(200).json({
        text: typeof data.text === 'string' ? data.text : '',
        style: data.style === 'overlay' ? 'overlay' : 'banner',
        updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
      });
    } catch (err) {
      return res.status(200).json({ text: '', style: 'banner', updatedAt: 0 });
    }
  }

  if (req.method === 'POST') {
    try {
      const expectedPin = process.env.ADMIN_PIN || '';
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const providedPin = String(body.pin || '').trim();

      if (!expectedPin || providedPin !== expectedPin) {
        return res.status(401).json({ ok: false, error: 'Invalid PIN' });
      }

      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      const text = rawText.slice(0, 280);
      const style = body.style === 'overlay' ? 'overlay' : 'banner';
      const payload = {
        text,
        style,
        updatedAt: Date.now(),
      };

      await put(BLOB_PATH, JSON.stringify(payload), {
        access: 'public',
        allowOverwrite: true,
        addRandomSuffix: false,
        cacheControlMaxAge: 0,
        contentType: 'application/json',
      });

      return res.status(200).json({ ok: true, message: payload });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to save message' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
