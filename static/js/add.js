/**
 * My Laundry — Add Laundry Page JS
 * Item counters, custom items, save to API/IndexedDB
 */

let items = [];
let counts = {};

async function initAddPage() {
    // Set default date to today
    const dateInput = document.getElementById('laundry-date');
    if (dateInput) {
        dateInput.value = new Date().toISOString().split('T')[0];
        dateInput.addEventListener('change', updateDisplayDate);
        updateDisplayDate();
    }

    // Load items
    await loadItems();

    // Bind buttons
    document.getElementById('save-btn')?.addEventListener('click', saveEntry);
    document.getElementById('reset-btn')?.addEventListener('click', resetForm);
    document.getElementById('add-custom-item-btn')?.addEventListener('click', openCustomModal);
    document.getElementById('cancel-custom-item-btn')?.addEventListener('click', closeCustomModal);
    document.getElementById('save-custom-item-btn')?.addEventListener('click', saveCustomItem);

    // Modal ESC key
    document.getElementById('custom-item-modal')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-overlay')) closeCustomModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeCustomModal();
    });
}

async function loadItems() {
    try {
        const data = await window.api.get('/api/items');
        items = data.items || [];
    } catch {
        items = [
            { name: 'Jeans' }, { name: 'Pant' }, { name: 'Pyjama' },
            { name: 'Shorts' }, { name: 'Shirt' }, { name: 'T-shirt' },
            { name: 'Kurta' }, { name: 'Bedsheet' }, { name: 'Pillow Cover' },
            { name: 'Towel' }, { name: 'Lab Coat' }, { name: 'Hand Towel' }
        ];
    }

    // Initialize counts
    items.forEach(item => {
        if (!(item.name in counts)) counts[item.name] = 0;
    });

    renderItems();
}

function renderItems() {
    const grid = document.getElementById('items-grid');
    if (!grid) return;

    grid.innerHTML = items.map(item => `
        <div class="flex items-center justify-between p-3 rounded-xl" 
             style="background: var(--bg-glass); border: 1px solid var(--border-glass);">
            <div class="flex items-center gap-2">
                <i data-lucide="shirt" class="w-4 h-4" style="color: var(--accent); flex-shrink:0;"></i>
                <span class="text-sm font-medium" style="color: var(--text-primary);">${item.name}</span>
            </div>
            <div class="counter-group">
                <button class="counter-btn" onclick="changeCount('${item.name}', -1)" aria-label="Decrease ${item.name}">−</button>
                <span class="counter-value" id="count-${item.name.replace(/\s+/g, '-')}">${counts[item.name] || 0}</span>
                <button class="counter-btn" onclick="changeCount('${item.name}', 1)" aria-label="Increase ${item.name}">+</button>
            </div>
        </div>
    `).join('');

    window.refreshIcons();
}

function changeCount(name, delta) {
    counts[name] = Math.max(0, (counts[name] || 0) + delta);
    const el = document.getElementById(`count-${name.replace(/\s+/g, '-')}`);
    if (el) {
        el.textContent = counts[name];
        el.classList.remove('pop');
        // Force reflow
        void el.offsetWidth;
        el.classList.add('pop');
    }
    updateTotal();
}

function updateTotal() {
    const total = Object.values(counts).reduce((sum, v) => sum + v, 0);
    const el = document.getElementById('total-count');
    if (el) el.textContent = total;
}

function updateDisplayDate() {
    const dateInput = document.getElementById('laundry-date');
    const displayEl = document.getElementById('display-date');
    if (dateInput && displayEl) {
        displayEl.textContent = dateInput.value ? window.formatDate(dateInput.value) : 'Select a date';
    }
}

async function saveEntry() {
    const date = document.getElementById('laundry-date')?.value;
    const notes = document.getElementById('laundry-notes')?.value || '';

    if (!date) {
        window.showToast('Please select a date', 'error');
        return;
    }

    const itemsList = Object.entries(counts)
        .filter(([_, qty]) => qty > 0)
        .map(([name, quantity]) => ({ name, quantity }));

    if (itemsList.length === 0) {
        window.showToast('Please add at least one item', 'error');
        return;
    }

    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<i data-lucide="loader" class="w-5 h-5 animate-spin"></i> Saving...';
        window.refreshIcons();
    }

    try {
        const result = await window.api.post('/api/laundry', { date, items: itemsList, notes });

        if (result.queued) {
            window.showToast('Saved offline — will sync when connected', 'info');
        } else {
            window.showToast('Laundry entry saved!', 'success');
        }
        resetForm();
    } catch (error) {
        window.showToast('Failed to save: ' + error.message, 'error');
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<i data-lucide="save" class="w-5 h-5"></i> Save Entry';
            window.refreshIcons();
        }
    }
}

function resetForm() {
    Object.keys(counts).forEach(key => counts[key] = 0);
    const dateInput = document.getElementById('laundry-date');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];
    document.getElementById('laundry-notes').value = '';
    renderItems();
    updateTotal();
    updateDisplayDate();
}

function openCustomModal() {
    document.getElementById('custom-item-modal')?.classList.remove('hidden');
    document.getElementById('custom-item-name')?.focus();
}

function closeCustomModal() {
    document.getElementById('custom-item-modal')?.classList.add('hidden');
    document.getElementById('custom-item-name').value = '';
}

async function saveCustomItem() {
    const nameInput = document.getElementById('custom-item-name');
    const name = nameInput?.value.trim();
    if (!name) {
        window.showToast('Please enter an item name', 'error');
        return;
    }

    try {
        await window.api.post('/api/items', { name });
        window.showToast(`"${name}" added!`, 'success');
        closeCustomModal();
        await loadItems();
    } catch (error) {
        window.showToast('Failed to add item', 'error');
    }
}

document.addEventListener('DOMContentLoaded', initAddPage);
