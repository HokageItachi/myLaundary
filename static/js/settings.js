/**
 * My Laundry — Settings Page JS
 * Items management, sync, data clearing
 */

async function initSettings() {
    await loadSettingsItems();
    updateSyncStatus();

    // Bind buttons
    document.getElementById('add-item-btn')?.addEventListener('click', addNewItem);
    document.getElementById('new-item-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addNewItem();
    });
    document.getElementById('sync-now-btn')?.addEventListener('click', manualSync);
    document.getElementById('clear-all-btn')?.addEventListener('click', () => {
        document.getElementById('clear-data-modal')?.classList.remove('hidden');
    });
    document.getElementById('cancel-clear-btn')?.addEventListener('click', () => {
        document.getElementById('clear-data-modal')?.classList.add('hidden');
    });
    document.getElementById('clear-data-modal')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-overlay')) {
            document.getElementById('clear-data-modal')?.classList.add('hidden');
        }
    });
    document.getElementById('confirm-clear-btn')?.addEventListener('click', clearAllData);

    // PWA status
    if (window.matchMedia('(display-mode: standalone)').matches) {
        document.getElementById('pwa-status').textContent = 'Installed';
    }
}

async function loadSettingsItems() {
    try {
        const data = await window.api.get('/api/items');
        renderItemsList(data.items || []);
    } catch (error) {
        console.error('Load items error:', error);
    }
}

function renderItemsList(items) {
    const container = document.getElementById('items-list');
    if (!container) return;

    container.innerHTML = items.map(item => `
        <div class="item-row">
            <div class="item-row-name">
                <i data-lucide="shirt" class="w-4 h-4" style="color: var(--accent);"></i>
                <span>${item.name}</span>
                ${item.is_default ? '<span class="item-row-badge">Default</span>' : ''}
            </div>
            ${!item.is_default ? `
                <button class="neu-btn neu-btn-sm" onclick="deleteItem(${item.id}, '${item.name}')" aria-label="Delete ${item.name}">
                    <i data-lucide="x" class="w-3 h-3" style="color: var(--danger);"></i>
                </button>
            ` : ''}
        </div>
    `).join('');

    window.refreshIcons();
}

async function addNewItem() {
    const input = document.getElementById('new-item-input');
    const name = input?.value.trim();
    if (!name) {
        window.showToast('Enter an item name', 'error');
        return;
    }

    try {
        const result = await window.api.post('/api/items', { name });
        if (result.success || result.queued) {
            window.showToast(`"${name}" added!`, 'success');
            input.value = '';
            await loadSettingsItems();
        }
    } catch (error) {
        window.showToast('Item already exists or failed to add', 'error');
    }
}

async function deleteItem(id, name) {
    try {
        await window.api.del(`/api/items/${id}`);
        window.showToast(`"${name}" removed`, 'success');
        await loadSettingsItems();
    } catch (error) {
        window.showToast('Failed to delete item', 'error');
    }
}

async function updateSyncStatus() {
    try {
        const count = await window.offlineDB.getQueueCount();
        const countEl = document.getElementById('sync-count');
        const labelEl = document.getElementById('sync-label');
        const dotEl = document.getElementById('sync-dot');

        if (count > 0) {
            countEl.textContent = count;
            countEl.style.display = 'inline';
            labelEl.textContent = ` pending operation${count > 1 ? 's' : ''}`;
            dotEl?.classList.add('pending');
        } else {
            countEl.style.display = 'none';
            labelEl.textContent = 'All synced';
            dotEl?.classList.remove('pending');
        }
    } catch (e) { /* ignore */ }
}

async function manualSync() {
    const btn = document.getElementById('sync-now-btn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Syncing...';
        window.refreshIcons();
    }

    try {
        await window.syncManager.syncNow();
        await updateSyncStatus();
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i data-lucide="refresh-cw" class="w-4 h-4"></i> Sync Now';
            window.refreshIcons();
        }
    }
}

async function clearAllData() {
    try {
        // Clear via API — re-initialize DB
        const response = await fetch('/api/laundry', { method: 'GET' });
        const data = await response.json();

        // Delete all entries permanently
        for (const entry of (data.entries || [])) {
            await fetch(`/api/laundry/${entry.id}/permanent`, { method: 'DELETE' });
        }

        // Clear deleted entries too
        const deletedResp = await fetch('/api/laundry/deleted');
        const deletedData = await deletedResp.json();
        for (const entry of (deletedData.entries || [])) {
            await fetch(`/api/laundry/${entry.id}/permanent`, { method: 'DELETE' });
        }

        // Clear IndexedDB
        await window.offlineDB.clearQueue();

        document.getElementById('clear-data-modal')?.classList.add('hidden');
        window.showToast('All data cleared!', 'success');
        await updateSyncStatus();
    } catch (error) {
        window.showToast('Failed to clear data', 'error');
    }
}

document.addEventListener('DOMContentLoaded', initSettings);
