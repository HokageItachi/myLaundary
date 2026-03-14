/**
 * My Laundry — Background Sync Logic
 * Syncs offline IndexedDB queue with Flask backend
 */

class SyncManager {
    constructor() {
        this.isSyncing = false;
    }

    /**
     * Send data to server, fallback to IndexedDB if offline
     */
    async sendRequest(url, method, data) {
        try {
            const response = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: data ? JSON.stringify(data) : undefined
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            return await response.json();
        } catch (error) {
            // Offline — queue the operation
            console.warn('Request failed, queuing for sync:', error.message);
            await this.queueOperation(url, method, data);
            this.registerSync();
            return { queued: true, offline: true };
        }
    }

    async queueOperation(url, method, data) {
        const opType = method === 'POST' ? 'create' : method === 'PUT' ? 'update' : 'delete';
        await window.offlineDB.addToQueue({
            type: opType,
            url: url,
            method: method,
            data: data
        });
        this.updateSyncBadge();
    }

    /**
     * Register for Background Sync API
     */
    async registerSync() {
        if ('serviceWorker' in navigator && 'SyncManager' in window) {
            try {
                const registration = await navigator.serviceWorker.ready;
                await registration.sync.register('laundry-sync');
            } catch (error) {
                console.warn('Background sync registration failed:', error);
            }
        }
    }

    /**
     * Manual sync trigger
     */
    async syncNow() {
        if (this.isSyncing) return;
        this.isSyncing = true;

        try {
            const queue = await window.offlineDB.getQueue();
            if (queue.length === 0) {
                this.isSyncing = false;
                return { synced: 0 };
            }

            const response = await fetch('/api/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ operations: queue })
            });

            if (response.ok) {
                await window.offlineDB.clearQueue();
                this.updateSyncBadge();
                window.showToast && window.showToast('Sync complete!', 'success');
                return { synced: queue.length };
            } else {
                throw new Error('Sync failed');
            }
        } catch (error) {
            console.error('Manual sync failed:', error);
            window.showToast && window.showToast('Sync failed — will retry when online', 'error');
            return { synced: 0, error: error.message };
        } finally {
            this.isSyncing = false;
        }
    }

    async updateSyncBadge() {
        try {
            const count = await window.offlineDB.getQueueCount();
            const badge = document.getElementById('sync-count');
            if (badge) {
                badge.textContent = count;
                badge.style.display = count > 0 ? 'inline-flex' : 'none';
            }
            const dot = document.getElementById('sync-dot');
            if (dot) {
                dot.classList.toggle('pending', count > 0);
            }
        } catch (e) { /* ignore */ }
    }
}

// Global instance
window.syncManager = new SyncManager();
