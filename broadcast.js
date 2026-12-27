// Live on-screen broadcast receiver + per-visitor presence & targeted admin composer (#admin or Shift+M)

const POLL_MS = 4000;
const ADMIN_POLL_MS = 4500;
const SESSION_PIN_KEY = 'rn_admin_pin';
const VISITOR_ID_KEY = 'rn_visitor_id';

function getOrCreateVisitorId() {
  let id = sessionStorage.getItem(VISITOR_ID_KEY);
  if (!id) {
    id = 'v_' + Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem(VISITOR_ID_KEY, id);
  }
  return id;
}

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  let os = 'Desktop';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = '';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return browser ? `${os} · ${browser}` : os;
}

const MY_VISITOR_ID = getOrCreateVisitorId();
const MY_DEVICE_LABEL = detectDeviceLabel();

let lastUpdatedAt = -1;
let dismissedUpdatedAt = 0;
let currentMessage = { text: '', style: 'banner', updatedAt: 0, scope: 'all' };
let selectedTargetId = 'all';
let adminPollTimer = null;

const liveBanner = document.getElementById('live-banner');
const liveBannerText = document.getElementById('live-banner-text');
const liveBannerClose = document.getElementById('live-banner-close');

const liveOverlay = document.getElementById('live-overlay');
const liveOverlayText = document.getElementById('live-overlay-text');
const liveOverlayClose = document.getElementById('live-overlay-close');

const adminModal = document.getElementById('admin-modal');
const adminClose = document.getElementById('admin-close');
const adminPinInput = document.getElementById('admin-pin');
const adminTextInput = document.getElementById('admin-text');
const adminStyleInputs = document.querySelectorAll('input[name="broadcast-style"]');
const adminSendBtn = document.getElementById('admin-send');
const adminClearBtn = document.getElementById('admin-clear');
const adminStatus = document.getElementById('admin-status');
const adminOnlineList = document.getElementById('admin-online-list');
const adminOnlineCount = document.getElementById('admin-online-count');
const adminRefreshBtn = document.getElementById('admin-refresh');

function renderLiveMessage(msg) {
  currentMessage = msg;
  const hasText = Boolean(msg.text && msg.text.trim().length > 0);
  const isDismissed = msg.updatedAt && msg.updatedAt === dismissedUpdatedAt;

  if (!hasText || isDismissed) {
    liveBanner.classList.add('hidden');
    liveOverlay.classList.add('hidden');
    return;
  }

  if (msg.style === 'overlay') {
    liveBanner.classList.add('hidden');
    liveOverlayText.textContent = msg.text;
    liveOverlay.classList.remove('hidden');
  } else {
    liveOverlay.classList.add('hidden');
    liveBannerText.textContent = msg.text;
    liveBanner.classList.remove('hidden');
  }
}

async function fetchLiveMessage() {
  if (document.visibilityState === 'hidden') return;
  try {
    const qs = new URLSearchParams({
      vid: MY_VISITOR_ID,
      device: MY_DEVICE_LABEL,
      t: String(Date.now()),
    });
    const res = await fetch(`/api/message?${qs.toString()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.updatedAt !== lastUpdatedAt) {
      lastUpdatedAt = data.updatedAt;
      renderLiveMessage(data);
    }
  } catch {
    // Silent fallback when running locally without Vercel serverless functions
  }
}

function renderOnlineList(visitors) {
  adminOnlineCount.textContent = `${visitors.length}`;
  adminOnlineList.innerHTML = '';

  // Option 0: Broadcast to Everyone
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'visitor-item' + (selectedTargetId === 'all' ? ' selected' : '');
  allBtn.innerHTML = `
    <span class="visitor-main">
      <span class="visitor-dot all"></span>
      <span class="visitor-name">כולם (שידור לכל המחוברים)</span>
    </span>
    <span class="visitor-meta">${visitors.length} מחוברים</span>
  `;
  allBtn.addEventListener('click', () => {
    selectedTargetId = 'all';
    renderOnlineList(visitors);
  });
  adminOnlineList.appendChild(allBtn);

  // Specific online visitors
  for (const v of visitors) {
    const isMe = v.id === MY_VISITOR_ID;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'visitor-item' + (selectedTargetId === v.id ? ' selected' : '');
    const place = v.location ? ` · ${v.location}` : '';
    const meTag = isMe ? ' (אתה)' : '';
    const ago = v.secondsAgo <= 5 ? 'עכשיו' : `לפני ${v.secondsAgo} שנ׳`;
    btn.innerHTML = `
      <span class="visitor-main">
        <span class="visitor-dot"></span>
        <span class="visitor-name">${v.device}${place}${meTag}</span>
      </span>
      <span class="visitor-meta">${ago}</span>
    `;
    btn.addEventListener('click', () => {
      selectedTargetId = v.id;
      renderOnlineList(visitors);
    });
    adminOnlineList.appendChild(btn);
  }
}

async function fetchOnlineVisitors() {
  const pin = adminPinInput.value.trim();
  if (!pin) {
    adminOnlineCount.textContent = '—';
    adminOnlineList.innerHTML = `<div class="visitor-empty">הזן קוד PIN כדי לראות מי מחובר כרגע</div>`;
    return;
  }

  try {
    const qs = new URLSearchParams({
      admin: '1',
      vid: MY_VISITOR_ID,
      device: MY_DEVICE_LABEL,
      t: String(Date.now()),
    });
    const res = await fetch(`/api/message?${qs.toString()}`, {
      cache: 'no-store',
      headers: { 'x-admin-pin': pin },
    });

    if (res.status === 401) {
      adminOnlineCount.textContent = '—';
      adminOnlineList.innerHTML = `<div class="visitor-empty">קוד PIN שגוי</div>`;
      return;
    }
    if (!res.ok) return;

    const data = await res.json();
    sessionStorage.setItem(SESSION_PIN_KEY, pin);
    const list = data.online || [];

    // If previously selected visitor disconnected, fall back to 'all'
    if (selectedTargetId !== 'all' && !list.some((v) => v.id === selectedTargetId)) {
      selectedTargetId = 'all';
    }
    renderOnlineList(list);
  } catch {
    // Ignore transient network errors
  }
}

function openAdminModal() {
  const savedPin = sessionStorage.getItem(SESSION_PIN_KEY);
  if (savedPin && !adminPinInput.value) {
    adminPinInput.value = savedPin;
  }
  adminStatus.textContent = '';
  adminStatus.className = 'admin-status';
  adminModal.classList.remove('hidden');

  fetchOnlineVisitors();
  clearInterval(adminPollTimer);
  adminPollTimer = setInterval(fetchOnlineVisitors, ADMIN_POLL_MS);

  setTimeout(() => {
    (adminPinInput.value ? adminTextInput : adminPinInput).focus();
  }, 50);
}

function closeAdminModal() {
  adminModal.classList.add('hidden');
  clearInterval(adminPollTimer);
  adminPollTimer = null;
  if (window.location.hash === '#admin') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

function getSelectedStyle() {
  for (const input of adminStyleInputs) {
    if (input.checked) return input.value;
  }
  return 'banner';
}

async function sendBroadcast(textOverride = null) {
  const pin = adminPinInput.value.trim();
  const text = textOverride !== null ? textOverride : adminTextInput.value.trim();
  const style = getSelectedStyle();

  if (!pin) {
    adminStatus.textContent = 'יש להזין קוד PIN';
    adminStatus.className = 'admin-status error';
    adminPinInput.focus();
    return;
  }

  adminSendBtn.disabled = true;
  adminClearBtn.disabled = true;
  adminStatus.textContent = 'שולח…';
  adminStatus.className = 'admin-status';

  try {
    const res = await fetch('/api/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, text, style, targetId: selectedTargetId }),
    });
    const data = await res.json();

    if (!res.ok || !data.ok) {
      adminStatus.textContent = res.status === 401 ? 'קוד PIN שגוי' : (data.error || 'שגיאה בשליחה');
      adminStatus.className = 'admin-status error';
      return;
    }

    sessionStorage.setItem(SESSION_PIN_KEY, pin);

    // Immediately reflect on our own screen if we sent to all or to ourselves
    if (selectedTargetId === 'all' || selectedTargetId === MY_VISITOR_ID) {
      dismissedUpdatedAt = 0;
      lastUpdatedAt = data.message.updatedAt;
      renderLiveMessage(data.message);
    }

    const targetDesc = selectedTargetId === 'all' ? 'לכל המחוברים' : 'למבקר הנבחר בלבד';
    if (text) {
      adminStatus.textContent = `ההודעה נשלחה ${targetDesc} ✓`;
      adminStatus.className = 'admin-status success';
    } else {
      adminTextInput.value = '';
      adminStatus.textContent = `ההודעה נוקתה (${targetDesc}) ✓`;
      adminStatus.className = 'admin-status success';
    }

    fetchOnlineVisitors();
  } catch {
    adminStatus.textContent = 'שגיאת תקשורת מול השרת';
    adminStatus.className = 'admin-status error';
  } finally {
    adminSendBtn.disabled = false;
    adminClearBtn.disabled = false;
  }
}

// ── Event Wiring ────────────────────────────────────────────────────────
liveBannerClose.addEventListener('click', () => {
  dismissedUpdatedAt = currentMessage.updatedAt;
  liveBanner.classList.add('hidden');
});

liveOverlayClose.addEventListener('click', () => {
  dismissedUpdatedAt = currentMessage.updatedAt;
  liveOverlay.classList.add('hidden');
});

adminClose.addEventListener('click', closeAdminModal);
adminModal.addEventListener('click', (e) => {
  if (e.target === adminModal) closeAdminModal();
});

adminPinInput.addEventListener('input', () => {
  if (adminPinInput.value.trim().length >= 4) {
    fetchOnlineVisitors();
  }
});
adminRefreshBtn.addEventListener('click', fetchOnlineVisitors);

adminSendBtn.addEventListener('click', () => sendBroadcast());
adminClearBtn.addEventListener('click', () => sendBroadcast(''));

adminTextInput.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    sendBroadcast();
  }
});

window.addEventListener('hashchange', () => {
  if (window.location.hash === '#admin') openAdminModal();
});

window.addEventListener('keydown', (e) => {
  if (e.shiftKey && e.key.toLowerCase() === 'm' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    openAdminModal();
  } else if (e.key === 'Escape' && !adminModal.classList.contains('hidden')) {
    closeAdminModal();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') fetchLiveMessage();
});

// ── Boot ────────────────────────────────────────────────────────────────
fetchLiveMessage();
setInterval(fetchLiveMessage, POLL_MS);

if (window.location.hash === '#admin') {
  openAdminModal();
}
