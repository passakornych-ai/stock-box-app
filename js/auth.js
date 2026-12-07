const AUTH_SESSION_KEY = 'stockbox_auth_session_v1';
const ADMIN_ONLY_PATHS = ['/stock-manage', '/receive-import', '/activity-log'];

function getAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session || !session.username || !session.role) return null;
    return session;
  } catch (e) {
    return null;
  }
}

function setAuthSession(userObj) {
  const session = {
    id: userObj.id || null,
    username: userObj.username,
    displayName: userObj.display_name || userObj.username,
    role: userObj.role === 'admin' ? 'admin' : 'user',
    loginAt: new Date().toISOString()
  };
  localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  return session;
}

function clearAuthSession() {
  localStorage.removeItem(AUTH_SESSION_KEY);
}

function isAdminUser() {
  const s = getAuthSession();
  return s?.role === 'admin';
}

function getCurrentActorName() {
  const s = getAuthSession();
  if (!s) return 'Guest';
  return `${s.displayName} (${s.username})`;
}

function isSubDirectoryPath() {
  const path = window.location.pathname.toLowerCase();
  return [
    '/receive/',
    '/issue/',
    '/move/',
    '/location/',
    '/receive-import/',
    '/stock-manage/',
    '/activity-log/',
    '/login/'
  ].some((seg) => path.includes(seg));
}

function getLoginPageUrl() {
  return isSubDirectoryPath() ? '../login/' : './login/';
}

function getHomePageUrl() {
  return isSubDirectoryPath() ? '../' : './';
}

function getServiceWorkerUrl() {
  return isSubDirectoryPath() ? '../sw.js' : './sw.js';
}

function registerStockBoxPWA() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(getServiceWorkerUrl()).catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

function enforceAuthAndRoleGuard() {
  const path = window.location.pathname.toLowerCase();
  const isLoginPage = path.includes('/login');
  const session = getAuthSession();

  if (isLoginPage) {
    if (session) {
      window.location.replace(getHomePageUrl());
    }
    return;
  }

  if (!session) {
    window.location.replace(getLoginPageUrl());
    return;
  }

  const isRestricted = ADMIN_ONLY_PATHS.some((p) => path.includes(p));
  if (isRestricted && session.role !== 'admin') {
    alert('หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น');
    window.location.replace(getHomePageUrl());
    return;
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyRoleUI(session);
    patchActivityLoggerActor();
  });
}

function escapeAuthHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyRoleUI(session) {
  if (!session) return;

  if (session.role !== 'admin') {
    document.querySelectorAll('[data-admin-only="true"]').forEach((el) => {
      el.style.display = 'none';
    });
  }

  const createdByInput = document.getElementById('importCreatedBy');
  if (createdByInput) {
    createdByInput.value = session.displayName;
  }

  const headerActions = document.querySelector('.header-actions');
  if (headerActions && !document.getElementById('authUserBadgeWrap')) {
    const badgeWrap = document.createElement('div');
    badgeWrap.id = 'authUserBadgeWrap';
    badgeWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';

    const roleColor = session.role === 'admin' ? 'var(--c-cyan)' : 'var(--c-emerald)';
    const safeName = escapeAuthHtml(session.displayName);
    const safeRole = escapeAuthHtml(session.role.toUpperCase());
    const icon = session.role === 'admin' ? '🛡️' : '👤';

    badgeWrap.innerHTML = `
      <span class="mono" style="padding:5px 10px;border-radius:8px;font-size:11.5px;font-weight:700;background:var(--bg-subtle);border:1px solid var(--border-subtle);color:${roleColor};">
        ${icon} ${safeName} [${safeRole}]
      </span>
      <button type="button" onclick="logoutStockBox()" class="btn btn-ghost"
        style="color:#e11d48;border-color:rgba(225,29,72,0.28);">
        <span>🚪</span>
        <span>ออก</span>
      </button>
    `;
    headerActions.appendChild(badgeWrap);
  }
}

async function logoutStockBox() {
  const session = getAuthSession();
  if (session && window.ActivityLogger?.log) {
    await window.ActivityLogger.log({
      page: 'Auth',
      action: 'LOGOUT',
      actor: getCurrentActorName(),
      summary: `ออกจากระบบ (${session.username} - ${session.role})`
    });
  }
  clearAuthSession();
  window.location.href = getLoginPageUrl();
}

function patchActivityLoggerActor() {
  if (!window.ActivityLogger || window.ActivityLogger.__authPatched) return;
  const origLog = window.ActivityLogger.log.bind(window.ActivityLogger);
  window.ActivityLogger.log = async (entry = {}) => {
    const actor = getCurrentActorName();
    return origLog({
      ...entry,
      actor: entry.actor && entry.actor !== 'Admin' ? entry.actor : actor
    });
  };
  window.ActivityLogger.__authPatched = true;
}

window.StockBoxAuth = {
  getSession: getAuthSession,
  setSession: setAuthSession,
  clearSession: clearAuthSession,
  isAdmin: isAdminUser,
  getActor: getCurrentActorName,
  logout: logoutStockBox
};

registerStockBoxPWA();
enforceAuthAndRoleGuard();