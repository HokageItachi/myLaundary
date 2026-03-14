/**
 * My Laundry — Status Page JS
 * List, filter, expand, status update, soft delete
 */

let allEntries = [];
let deleteTargetId = null;

async function initStatusPage() {
    // Bind filters
    document.getElementById('filter-date-from')?.addEventListener('change', applyFilters);
    document.getElementById('filter-date-to')?.addEventListener('change', applyFilters);
    document.getElementById('filter-status')?.addEventListener('change', applyFilters);
    document.getElementById('filter-search')?.addEventListener('input', debounce(applyFilters, 300));

    // Delete modal buttons
    document.getElementById('confirm-delete-btn')?.addEventListener('click', confirmDelete);
    document.getElementById('cancel-delete-btn')?.addEventListener('click', closeDeleteModal);
    document.getElementById('delete-modal')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-overlay')) closeDeleteModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeDeleteModal();
    });

    await loadEntries();
}

async function loadEntries() {
    try {
        const data = await window.api.get('/api/laundry');
        allEntries = data.entries || [];
        applyFilters();
    } catch (error) {
        console.error('Load entries error:', error);
        window.showToast('Failed to load entries', 'error');
    }
}

function applyFilters() {
    let filtered = [...allEntries];

    const dateFrom = document.getElementById('filter-date-from')?.value;
    const dateTo = document.getElementById('filter-date-to')?.value;
    const status = document.getElementById('filter-status')?.value;
    const search = document.getElementById('filter-search')?.value.trim().toLowerCase();

    if (dateFrom) filtered = filtered.filter(e => e.date >= dateFrom);
    if (dateTo) filtered = filtered.filter(e => e.date <= dateTo);
    if (status && status !== 'All') filtered = filtered.filter(e => e.status === status);
    if (search) {
        filtered = filtered.filter(e =>
            e.date.includes(search) || (e.notes || '').toLowerCase().includes(search)
        );
    }

    renderCards(filtered);
}

function renderCards(entries) {
    const container = document.getElementById('status-cards');
    const emptyEl = document.getElementById('status-empty');
    const countEl = document.getElementById('entry-count');

    if (!container) return;

    if (countEl) countEl.textContent = entries.length;

    if (entries.length === 0) {
        container.innerHTML = '';
        emptyEl?.classList.remove('hidden');
        window.refreshIcons();
        return;
    }

    emptyEl?.classList.add('hidden');

    container.innerHTML = entries.map((entry, idx) => `
        <div class="glass-card laundry-card p-5 animate-in" data-id="${entry.id}" style="animation-delay: ${idx * 0.05}s;">
            <div class="laundry-card-header" onclick="toggleCard(${entry.id})">
                <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                        <i data-lucide="calendar" class="w-4 h-4" style="color: var(--accent);"></i>
                        <span class="font-mono text-sm font-medium" style="color: var(--text-primary);">${window.formatDate(entry.date)}</span>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="font-mono text-lg font-bold" style="color: var(--accent);">${entry.total_items}</span>
                        <span class="text-xs" style="color: var(--text-muted);">items</span>
                        ${entry.notes ? `<span class="text-xs truncate" style="color: var(--text-muted); max-width: 150px;">— ${entry.notes}</span>` : ''}
                    </div>
                </div>
                <div class="flex items-center gap-2">
                    <span class="status-badge" data-status="${entry.status}" role="status">${entry.status}</span>
                    <i data-lucide="chevron-down" class="w-4 h-4 transition-transform" style="color: var(--text-muted);"></i>
                </div>
            </div>
            <div class="laundry-card-body">
                <!-- Item Breakdown -->
                <div class="item-breakdown mb-4">
                    ${(entry.items || []).map(item => `
                        <div class="item-breakdown-row">
                            <span style="color: var(--text-secondary);">${item.item_name}</span>
                            <span class="item-breakdown-qty">${item.quantity}</span>
                        </div>
                    `).join('')}
                </div>
                <!-- Actions -->
                <div class="flex items-center gap-3 flex-wrap">
                    <select class="neu-select text-xs" onchange="updateStatus(${entry.id}, this.value)" aria-label="Update status" style="min-width: 160px;">
                        <option value="In Process" ${entry.status === 'In Process' ? 'selected' : ''}>In Process</option>
                        <option value="Given to Dhobi" ${entry.status === 'Given to Dhobi' ? 'selected' : ''}>Given to Dhobi</option>
                        <option value="Delivered" ${entry.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
                    </select>
                    <button class="neu-btn neu-btn-sm" onclick="openDeleteModal(${entry.id})" aria-label="Delete entry">
                        <i data-lucide="trash-2" class="w-3 h-3" style="color: var(--danger);"></i>
                        Delete
                    </button>
                </div>
            </div>
        </div>
    `).join('');

    window.refreshIcons();
}

function toggleCard(id) {
    const card = document.querySelector(`.laundry-card[data-id="${id}"]`);
    if (card) {
        card.classList.toggle('expanded');
        const chevron = card.querySelector('[data-lucide="chevron-down"]');
        if (chevron) {
            chevron.style.transform = card.classList.contains('expanded') ? 'rotate(180deg)' : '';
        }
    }
}

async function updateStatus(id, newStatus) {
    try {
        await window.api.put(`/api/laundry/${id}`, { status: newStatus });
        // Update local data
        const entry = allEntries.find(e => e.id === id);
        if (entry) entry.status = newStatus;

        // Update badge in card
        const card = document.querySelector(`.laundry-card[data-id="${id}"]`);
        if (card) {
            const badge = card.querySelector('.status-badge');
            if (badge) {
                badge.setAttribute('data-status', newStatus);
                badge.textContent = newStatus;
            }
        }

        window.showToast(`Status updated to "${newStatus}"`, 'success');
    } catch (error) {
        window.showToast('Failed to update status', 'error');
    }
}

function openDeleteModal(id) {
    deleteTargetId = id;
    document.getElementById('delete-modal')?.classList.remove('hidden');
}

function closeDeleteModal() {
    deleteTargetId = null;
    document.getElementById('delete-modal')?.classList.add('hidden');
}

async function confirmDelete() {
    if (!deleteTargetId) return;
    try {
        await window.api.del(`/api/laundry/${deleteTargetId}`);
        allEntries = allEntries.filter(e => e.id !== deleteTargetId);
        applyFilters();
        closeDeleteModal();
        window.showToast('Moved to recycle bin', 'success');
    } catch (error) {
        window.showToast('Failed to delete', 'error');
    }
}

function debounce(fn, ms) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    };
}

window.refreshPageData = loadEntries;

document.addEventListener('DOMContentLoaded', initStatusPage);
