/**
 * My Laundry — Analytics Page JS
 * Charts and lifetime stats
 */

let analyticsMonthlyChart = null;
let analyticsItemChart = null;

async function loadAnalytics() {
    try {
        const data = await window.api.get('/api/analytics');
        renderLifetimeStats(data);
        renderMonthlyChart(data.monthly);
        renderItemChart(data.item_frequency);
    } catch (error) {
        console.error('Analytics load error:', error);
    }
}

function renderLifetimeStats(data) {
    document.getElementById('lifetime-pieces').textContent = data.lifetime.total_pieces;
    document.getElementById('lifetime-trips').textContent = data.lifetime.total_trips;
    document.getElementById('avg-turnaround').textContent = data.avg_turnaround;
    document.getElementById('current-pending').textContent = data.lifetime.current_pending;
}

function renderMonthlyChart(monthly) {
    const canvas = document.getElementById('analytics-monthly-chart');
    if (!canvas) return;

    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim();
    const glassColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-glass').trim();

    if (analyticsMonthlyChart) analyticsMonthlyChart.destroy();

    const labels = monthly.map(m => {
        const [y, mon] = m.month.split('-');
        return new Date(y, mon - 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
    });

    analyticsMonthlyChart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Clothes',
                data: monthly.map(m => m.total),
                backgroundColor: accent + '50',
                borderColor: accent,
                borderWidth: 2,
                borderRadius: 8,
                borderSkipped: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: glassColor },
                    ticks: { color: textColor, font: { family: 'JetBrains Mono', size: 11 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: textColor, font: { family: 'Inter', size: 11 } }
                }
            }
        }
    });
}

function renderItemChart(items) {
    const canvas = document.getElementById('analytics-item-chart');
    if (!canvas || !items || items.length === 0) return;

    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim();

    if (analyticsItemChart) analyticsItemChart.destroy();

    const colors = [
        accent,
        '#38bdf8', '#34d399', '#fb923c', '#a78bfa',
        '#f472b6', '#fbbf24', '#22d3ee', '#e879f9', '#f87171'
    ];

    analyticsItemChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: items.map(i => i.name),
            datasets: [{
                data: items.map(i => i.total),
                backgroundColor: items.map((_, idx) => colors[idx % colors.length] + '80'),
                borderColor: items.map((_, idx) => colors[idx % colors.length]),
                borderWidth: 2,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: textColor,
                        font: { family: 'Inter', size: 11 },
                        padding: 12,
                        usePointStyle: true,
                        pointStyleWidth: 10,
                    }
                }
            }
        }
    });
}

window.refreshPageData = loadAnalytics;
document.addEventListener('DOMContentLoaded', loadAnalytics);
