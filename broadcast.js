// Live on-screen broadcast receiver + secret admin composer (#admin or Shift+M)

const POLL_MS = 3500;
const SESSION_PIN_KEY = 'rn_admin_pin';

let lastUpdatedAt = -1;
let dismissedUpdatedAt = 0;
let currentMessage = { text: '', style: 'banner', updatedAt: 0 };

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
    const res = await fetch(`/api/message?t=${Date.now()}`, { cache: 'no-store' });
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

function openAdminModal() {
  const savedPin = sessionStorage.getItem(SESSION_PIN_KEY);
  if (savedPin && !adminPinInput.value) {
    adminPinInput.value = savedPin;
  }
  if (currentMessage.text && !adminTextInput.value) {
    adminTextInput.value = currentMessage.text;
  }
  adminStatus.textContent = '';
  adminStatus.className = 'admin-status';
  adminModal.classList.remove('hidden');
  setTimeout(() => {
    (adminPinInput.value ? adminTextInput : adminPinInput).focus();
  }, 50);
}

function closeAdminModal() {
  adminModal.classList.add('hidden');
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
  adminStatus.textContent = 'משדר…';
  adminStatus.className = 'admin-status';

  try {
    const res = await fetch('/api/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin, text, style }),
    });
    const data = await res.json();

    if (!res.ok || !data.ok) {
      adminStatus.textContent = res.status === 401 ? 'קוד PIN שגוי' : (data.error || 'שגיאה בשליחה');
      adminStatus.className = 'admin-status error';
      return;
    }

    sessionStorage.setItem(SESSION_PIN_KEY, pin);
    dismissedUpdatedAt = 0;
    lastUpdatedAt = data.message.updatedAt;
    renderLiveMessage(data.message);

    if (text) {
      adminStatus.textContent = 'ההודעה שודרה ומופיעה עכשיו לכולם על המסך ✓';
      adminStatus.className = 'admin-status success';
    } else {
      adminTextInput.value = '';
      adminStatus.textContent = 'ההודעה נוקתה מכל המסכים ✓';
      adminStatus.className = 'admin-status success';
    }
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
