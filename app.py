"""
My Laundry — Flask Application
Routes, API endpoints, and server configuration.
"""

from flask import Flask, render_template, request, jsonify, send_from_directory
import os
from database import init_db, get_db, create_entry, get_all_entries, get_entry_by_id, \
    update_entry, soft_delete_entry, restore_entry, hard_delete_entry, \
    get_deleted_entries, get_analytics, get_items, add_custom_item, \
    delete_custom_item, bulk_sync

app = Flask(__name__)
app.config['SECRET_KEY'] = 'my-laundry-secret-key-2024'

# Initialize database on startup
init_db()


# ──────────────── PWA Files ────────────────

@app.route('/manifest.json')
def manifest():
    return send_from_directory(app.root_path, 'manifest.json', mimetype='application/manifest+json')


@app.route('/sw.js')
def service_worker():
    return send_from_directory(os.path.join(app.root_path, 'static'), 'sw.js', mimetype='application/javascript')


# ──────────────── Page Routes ────────────────

@app.route('/')
def dashboard():
    return render_template('dashboard.html')


@app.route('/add')
def add_laundry():
    return render_template('add.html')


@app.route('/status')
def status_page():
    return render_template('status.html')


@app.route('/history')
def history_page():
    return render_template('history.html')


@app.route('/analytics')
def analytics_page():
    return render_template('analytics.html')


@app.route('/recycle')
def recycle_page():
    return render_template('recycle.html')


@app.route('/settings')
def settings_page():
    return render_template('settings.html')


# ──────────────── Laundry API ────────────────

@app.route('/api/laundry', methods=['GET'])
def api_get_laundry():
    """Get all laundry entries (non-deleted)."""
    status_filter = request.args.get('status')
    date_from = request.args.get('date_from')
    date_to = request.args.get('date_to')
    search = request.args.get('search', '').strip()

    entries = get_all_entries(include_deleted=False)

    # Apply filters
    if status_filter and status_filter != 'All':
        entries = [e for e in entries if e['status'] == status_filter]
    if date_from:
        entries = [e for e in entries if e['date'] >= date_from]
    if date_to:
        entries = [e for e in entries if e['date'] <= date_to]
    if search:
        search_lower = search.lower()
        entries = [e for e in entries if search_lower in e['date'].lower() or search_lower in (e['notes'] or '').lower()]

    return jsonify({'entries': entries})


@app.route('/api/laundry', methods=['POST'])
def api_create_laundry():
    """Create a new laundry entry."""
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No data provided'}), 400

    date = data.get('date')
    items = data.get('items', [])
    notes = data.get('notes', '')

    if not date:
        return jsonify({'error': 'Date is required'}), 400
    if not items or all(i.get('quantity', 0) == 0 for i in items):
        return jsonify({'error': 'At least one item with quantity > 0 required'}), 400

    entry_id = create_entry(date, items, notes)
    return jsonify({'success': True, 'id': entry_id}), 201


@app.route('/api/laundry/<int:entry_id>', methods=['PUT'])
def api_update_laundry(entry_id):
    """Update entry status or notes."""
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No data provided'}), 400

    success = update_entry(
        entry_id,
        status=data.get('status'),
        notes=data.get('notes')
    )
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Entry not found'}), 404


@app.route('/api/laundry/<int:entry_id>', methods=['DELETE'])
def api_delete_laundry(entry_id):
    """Soft delete an entry."""
    success = soft_delete_entry(entry_id)
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Entry not found'}), 404


@app.route('/api/laundry/<int:entry_id>/restore', methods=['POST'])
def api_restore_laundry(entry_id):
    """Restore a soft-deleted entry."""
    success = restore_entry(entry_id)
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Entry not found'}), 404


@app.route('/api/laundry/<int:entry_id>/permanent', methods=['DELETE'])
def api_permanent_delete(entry_id):
    """Permanently delete an entry."""
    success = hard_delete_entry(entry_id)
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Entry not found'}), 404


@app.route('/api/laundry/deleted', methods=['GET'])
def api_get_deleted():
    """Get all soft-deleted entries."""
    entries = get_deleted_entries()
    return jsonify({'entries': entries})


# ──────────────── Analytics API ────────────────

@app.route('/api/analytics', methods=['GET'])
def api_analytics():
    """Get analytics data."""
    data = get_analytics()
    return jsonify(data)


# ──────────────── Items API ────────────────

@app.route('/api/items', methods=['GET'])
def api_get_items():
    """Get all items (default + custom)."""
    items = get_items()
    return jsonify({'items': items})


@app.route('/api/items', methods=['POST'])
def api_add_item():
    """Add a custom item."""
    data = request.get_json()
    if not data or not data.get('name'):
        return jsonify({'error': 'Item name is required'}), 400

    item_id = add_custom_item(data['name'], data.get('icon', 'package'))
    if item_id:
        return jsonify({'success': True, 'id': item_id}), 201
    return jsonify({'error': 'Item already exists'}), 409


@app.route('/api/items/<int:item_id>', methods=['DELETE'])
def api_delete_item(item_id):
    """Delete a custom item (default items are protected)."""
    success = delete_custom_item(item_id)
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Cannot delete default item or item not found'}), 400


# ──────────────── Sync API ────────────────

@app.route('/api/sync', methods=['POST'])
def api_sync():
    """Bulk sync from IndexedDB offline queue."""
    data = request.get_json()
    if not data or 'operations' not in data:
        return jsonify({'error': 'No operations provided'}), 400

    results = bulk_sync(data['operations'])
    return jsonify({'success': True, 'results': results})


# ──────────────── Error Handlers ────────────────

@app.errorhandler(404)
def not_found(e):
    if request.path.startswith('/api/'):
        return jsonify({'error': 'Not found'}), 404
    return render_template('dashboard.html'), 404


@app.errorhandler(500)
def server_error(e):
    if request.path.startswith('/api/'):
        return jsonify({'error': 'Internal server error'}), 500
    return render_template('dashboard.html'), 500


if __name__ == '__main__':
    print('🧺 My Laundry server starting...')
    print('   http://127.0.0.1:5000  (PWA install works here!)')
    print('   http://localhost:5000')
    app.run(debug=True, host='0.0.0.0', port=5000)
