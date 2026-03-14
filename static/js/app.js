/**
 * My Laundry — Global App Logic
 * Service worker registration, PWA install, online/offline, Lucide init, toast
 */

// ──────── Service Worker Registration ────────
if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            const reg = await navigator.serviceWorker.register('/sw.js');
            console.log('SW registered:', reg.scope);
        } catch (err) {
            console.warn('SW registration failed:', err);
        }
    });

    // Listen for sync complete messages
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'SYNC_COMPLETE') {
            window.showToast('All changes synced!', 'success');
            window.syncManager && window.syncManager.updateSyncBadge();
            // Refresh page data if applicable
            if (typeof window.refreshPageData === 'function') {
                window.refreshPageData();
            }
        }
    });
}

// ──────── PWA Install Prompt ────────
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.querySelectorAll('[id^="pwa-install"]').forEach(btn => {
        btn.classList.remove('hidden');
        btn.addEventListener('click', async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                console.log('PWA install:', outcome);
                deferredPrompt = null;
                btn.classList.add('hidden');
            }
        });
    });
});

// ──────── Online / Offline Status ────────
function updateOnlineStatus() {
    const banner = document.getElementById('offline-banner');
    if (!banner) return;

    if (navigator.onLine) {
        banner.classList.add('hidden');
        // Try to sync when coming online
        window.syncManager && window.syncManager.syncNow();
    } else {
        banner.classList.remove('hidden');
    }
}

window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
document.addEventListener('DOMContentLoaded', updateOnlineStatus);

// ──────── Lucide Icons Init ────────
document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) {
        lucide.createIcons();
    }
});

// Re-create icons after dynamic content changes
window.refreshIcons = function() {
    if (window.lucide) {
        lucide.createIcons();
    }
};

// ──────── Toast Notifications ────────
window.showToast = function(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconName = type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : 'info';
    toast.innerHTML = `
        <i data-lucide="${iconName}" class="w-5 h-5" style="flex-shrink:0;"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);
    window.refreshIcons();

    setTimeout(() => {
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), 300);
    }, duration);
};

// ──────── API Helper ────────
window.api = {
    async get(url) {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
    },

    async post(url, data) {
        return window.syncManager.sendRequest(url, 'POST', data);
    },

    async put(url, data) {
        return window.syncManager.sendRequest(url, 'PUT', data);
    },

    async del(url) {
        return window.syncManager.sendRequest(url, 'DELETE');
    }
};

// ──────── Utility: Format Date ────────
window.formatDate = function(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

window.formatMonth = function(monthStr) {
    if (!monthStr) return '';
    const [y, m] = monthStr.split('-');
    const d = new Date(parseInt(y), parseInt(m) - 1);
    return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

// ──────── Init IndexedDB ────────
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await window.offlineDB.init();
    } catch (e) {
        console.warn('IndexedDB init failed:', e);
    }
});
