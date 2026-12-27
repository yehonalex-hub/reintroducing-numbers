import { list, put } from '@vercel/blob';

const STATE_PATH = 'live-state.json';
const ACTIVE_WINDOW_MS = 35000;
const HEARTBEAT_WRITE_MS = 12000;

function setNoCacheHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function emptyState() {
  return {
    broadcast: { text: '', style: 'banner', updatedAt: 0 },
    targeted: {},
    visitors: {},
  };
}

async function readState() {
  try {
    const { blobs } = await list({ prefix: STATE_PATH, limit: 1 });
    const blob = blobs.find((b) => b.pathname === STATE_PATH) || blobs[0];
    if (!blob) return emptyState();
    const res = await fetch(`${blob.url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return emptyState();
    const data = await res.json();
    return {
      broadcast: data.broadcast || { text: '', style: 'banner', updatedAt: 0 },
      targeted: data.targeted && typeof data.targeted === 'object' ? data.targeted : {},
      visitors: data.visitors && typeof data.visitors === 'object' ? data.visitors : {},
    };
  } catch {
    return emptyState();
  }
}

async function writeState(state) {
  await put(STATE_PATH, JSON.stringify(state), {
    access: 'public',
    allowOverwrite: true,
    addRandomSuffix: false,
    cacheControlMaxAge: 0,
    contentType: 'application/json',
  });
}

function pruneVisitors(state, now) {
  let changed = false;
  for (const [id, v] of Object.entries(state.visitors)) {
    if (!v || now - (v.lastSeen || 0) > ACTIVE_WINDOW_MS) {
      delete state.visitors[id];
      changed = true;
    }
  }
  // Keep targeted map clean for long-gone visitors (> 10 min)
  for (const [id, m] of Object.entries(state.targeted)) {
    if (!state.visitors[id] && now - (m?.updatedAt || 0) > 600000) {
      delete state.targeted[id];
      changed = true;
    }
  }
  return changed;
}

function safeDecode(val) {
  if (!val) return '';
  try {
    return decodeURIComponent(String(val));
  } catch {
    return String(val);
  }
}

function getLocationLabel(req) {
  const city = safeDecode(req.headers['x-vercel-ip-city'] || '');
  const country = safeDecode(req.headers['x-vercel-ip-country'] || '');
  if (city && country) return `${city}, ${country}`;
  if (country) return country;
  return '';
}

function pickMessageForVisitor(state, vid) {
  const globalMsg = state.broadcast || { text: '', style: 'banner', updatedAt: 0 };
  const personalMsg = vid && state.targeted[vid] ? state.targeted[vid] : null;

  if (personalMsg && personalMsg.updatedAt >= (globalMsg.updatedAt || 0)) {
    return { ...personalMsg, scope: 'personal' };
  }
  return { ...globalMsg, scope: 'all' };
}

export default async function handler(req, res) {
  setNoCacheHeaders(res);
  const now = Date.now();

  if (req.method === 'GET') {
    const vid = String(req.query.vid || '').trim().slice(0, 32);
    const device = String(req.query.device || '').trim().slice(0, 48);
    const wantAdmin = req.query.admin === '1';

    const state = await readState();
    const pruned = pruneVisitors(state, now);

    // Record visitor presence heartbeat (throttled writes)
    let dirty = pruned;
    if (vid) {
      const existing = state.visitors[vid];
      if (!existing || now - existing.lastSeen >= HEARTBEAT_WRITE_MS) {
        const loc = getLocationLabel(req);
        state.visitors[vid] = {
          id: vid,
          device: device || existing?.device || 'Browser',
          location: loc || existing?.location || '',
          lastSeen: now,
        };
        dirty = true;
      }
    }

    if (dirty) {
      try {
        await writeState(state);
      } catch {
        // Non-fatal if concurrent heartbeat write fails
      }
    }

    // Admin online visitors list request
    if (wantAdmin) {
      const expectedPin = process.env.ADMIN_PIN || '';
      const providedPin = String(req.headers['x-admin-pin'] || req.query.pin || '').trim();
      if (!expectedPin || providedPin !== expectedPin) {
        return res.status(401).json({ ok: false, error: 'Invalid PIN' });
      }

      const online = Object.values(state.visitors)
        .filter((v) => now - v.lastSeen <= ACTIVE_WINDOW_MS)
        .sort((a, b) => b.lastSeen - a.lastSeen)
        .map((v) => ({
          id: v.id,
          device: v.device,
          location: v.location,
          secondsAgo: Math.max(0, Math.round((now - v.lastSeen) / 1000)),
          activeMessage: state.targeted[v.id]?.text || '',
        }));

      return res.status(200).json({
        ok: true,
        online,
        broadcast: state.broadcast,
      });
    }

    const msg = pickMessageForVisitor(state, vid);
    return res.status(200).json({
      text: typeof msg.text === 'string' ? msg.text : '',
      style: msg.style === 'overlay' ? 'overlay' : 'banner',
      updatedAt: typeof msg.updatedAt === 'number' ? msg.updatedAt : 0,
      scope: msg.scope || 'all',
    });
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
      const targetId = String(body.targetId || 'all').trim().slice(0, 32) || 'all';

      const state = await readState();
      pruneVisitors(state, now);

      const payload = { text, style, updatedAt: now };

      if (targetId === 'all') {
        state.broadcast = payload;
        if (!text) {
          // Clearing global also clears stale personal messages if desired? Keep personal separate unless specified
        }
      } else {
        state.targeted[targetId] = payload;
      }

      await writeState(state);

      return res.status(200).json({
        ok: true,
        targetId,
        message: { ...payload, scope: targetId === 'all' ? 'all' : 'personal' },
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to save message' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
