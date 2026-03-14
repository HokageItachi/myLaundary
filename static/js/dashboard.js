/**
 * My Laundry — Dashboard Page JS
 * Stats, recent activity, monthly chart
 */

let monthlyChart = null;

async function loadDashboard() {
    try {
        const data = await window.api.get('/api/analytics');
        renderStats(data.this_month);
        renderMonthlyChart(data.monthly);

        const laundryData = await window.api.get('/api/laundry');
        renderRecentActivity(laundryData.entries.slice(0, 5));
    } catch (error) {
        console.error('Dashboard load error:', error);
    }
}

function renderStats(stats) {
    animateCounter('stat-total-value', stats.total);
    animateCounter('stat-dhobi-value', stats.with_dhobi);
    animateCounter('stat-delivered-value', stats.delivered);
    animateCounter('stat-pending-value', stats.pending);
}

function animateCounter(elementId, target) {
    const el = document.getElementById(elementId);
    if (!el) return;
    const duration = 600;
    const start = parseInt(el.textContent) || 0;
    const diff = target - start;
    if (diff === 0) { el.textContent = target; return; }
    const startTime = performance.now();

    function step(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(start + diff * eased);
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

function renderRecentActivity(entries) {
    const container = document.getElementById('recent-activity');
    const emptyEl = document.getElementById('recent-empty');
    if (!container) return;

    if (!entries || entries.length === 0) {
        container.classList.add('hidden');
        emptyEl && emptyEl.classList.remove('hidden');
        window.refreshIcons();
        return;
    }

    emptyEl && emptyEl.classList.add('hidden');
    container.classList.remove('hidden');

    container.innerHTML = entries.map(entry => `
        <div class="glass-card-sm p-4 min-w-[200px] max-w-[240px]" style="flex-shrink:0;">
            <div class="flex items-center justify-between mb-2">
                <span class="font-mono text-xs" style="color: var(--text-secondary);">${window.formatDate(entry.date)}</span>
                <span class="status-badge" data-status="${entry.status}">${entry.status}</span>
            </div>
            <div class="flex items-center gap-2 mb-1">
                <i data-lucide="shirt" class="w-4 h-4" style="color: var(--accent);"></i>
                <span class="font-mono font-semibold text-lg" style="color: var(--text-primary);">${entry.total_items}</span>
                <span class="text-xs" style="color: var(--text-secondary);">items</span>
            </div>
            ${entry.notes ? `<p class="text-xs truncate mt-1" style="color: var(--text-muted);">${entry.notes}</p>` : ''}
        </div>
    `).join('');

    window.refreshIcons();
}

function renderMonthlyChart(monthly) {
    const canvas = document.getElementById('monthly-chart');
    const emptyEl = document.getElementById('chart-empty');
    if (!canvas) return;

    if (!monthly || monthly.length === 0) {
        canvas.style.display = 'none';
        emptyEl && emptyEl.classList.remove('hidden');
        return;
    }

    canvas.style.display = 'block';
    emptyEl && emptyEl.classList.add('hidden');

    const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim();
    const glassColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-glass').trim();

    if (monthlyChart) monthlyChart.destroy();

    monthlyChart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: monthly.map(m => {
                const [y, mon] = m.month.split('-');
                return new Date(y, mon - 1).toLocaleDateString('en-IN', { month: 'short' });
            }),
            datasets: [{
                label: 'Clothes',
                data: monthly.map(m => m.total),
                backgroundColor: accentColor + '40',
                borderColor: accentColor,
                borderWidth: 2,
                borderRadius: 8,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    titleFont: { family: 'Space Grotesk' },
                    bodyFont: { family: 'JetBrains Mono' },
                    cornerRadius: 10,
                    padding: 12,
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: glassColor },
                    ticks: {
                        color: textColor,
                        font: { family: 'JetBrains Mono', size: 11 }
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: {
                        color: textColor,
                        font: { family: 'Inter', size: 11 }
                    }
                }
            }
        }
    });
}

// Refresh function for sync
window.refreshPageData = loadDashboard;

document.addEventListener('DOMContentLoaded', loadDashboard);
