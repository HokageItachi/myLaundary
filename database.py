"""
My Laundry — Database Layer
SQLite database setup, schema, and helper functions.
"""

import sqlite3
import os
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'laundry.db')

DEFAULT_ITEMS = [
    ('Jeans', 'shirt', True),
    ('Pant', 'shirt', True),
    ('Pyjama', 'shirt', True),
    ('Shorts', 'shirt', True),
    ('Shirt', 'shirt', True),
    ('T-shirt', 'shirt', True),
    ('Kurta', 'shirt', True),
    ('Bedsheet', 'bed-double', True),
    ('Pillow Cover', 'pillow', True),
    ('Towel', 'bath', True),
    ('Lab Coat', 'shirt', True),
    ('Hand Towel', 'hand', True),
]


def get_db():
    """Get a database connection with row factory."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    """Initialize database schema and seed default items."""
    conn = get_db()
    cursor = conn.cursor()

    # Create tables
    cursor.executescript('''
        CREATE TABLE IF NOT EXISTS laundry_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            total_items INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'In Process',
            notes TEXT DEFAULT '',
            is_deleted INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS laundry_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            entry_id INTEGER NOT NULL,
            item_name TEXT NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (entry_id) REFERENCES laundry_entries(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS custom_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            icon TEXT DEFAULT 'package',
            is_default INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_entries_date ON laundry_entries(date);
        CREATE INDEX IF NOT EXISTS idx_entries_status ON laundry_entries(status);
        CREATE INDEX IF NOT EXISTS idx_entries_deleted ON laundry_entries(is_deleted);
        CREATE INDEX IF NOT EXISTS idx_items_entry ON laundry_items(entry_id);
    ''')

    # Seed default items if table is empty
    cursor.execute("SELECT COUNT(*) FROM custom_items")
    count = cursor.fetchone()[0]
    if count == 0:
        now = datetime.utcnow().isoformat()
        for name, icon, is_default in DEFAULT_ITEMS:
            cursor.execute(
                "INSERT INTO custom_items (name, icon, is_default, created_at) VALUES (?, ?, ?, ?)",
                (name, icon, int(is_default), now)
            )

    conn.commit()
    conn.close()


# ──────────────── Laundry Entry CRUD ────────────────

def create_entry(date, items, notes=''):
    """Create a laundry entry with items. items = [{'name': str, 'quantity': int}, ...]"""
    conn = get_db()
    now = datetime.utcnow().isoformat()
    total = sum(item['quantity'] for item in items if item['quantity'] > 0)

    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO laundry_entries (date, total_items, status, notes, is_deleted, created_at, updated_at) VALUES (?, ?, 'In Process', ?, 0, ?, ?)",
        (date, total, notes, now, now)
    )
    entry_id = cursor.lastrowid

    for item in items:
        if item['quantity'] > 0:
            cursor.execute(
                "INSERT INTO laundry_items (entry_id, item_name, quantity) VALUES (?, ?, ?)",
                (entry_id, item['name'], item['quantity'])
            )

    conn.commit()
    conn.close()
    return entry_id


def get_all_entries(include_deleted=False):
    """Get all laundry entries with their items."""
    conn = get_db()
    if include_deleted:
        entries = conn.execute(
            "SELECT * FROM laundry_entries ORDER BY date DESC, created_at DESC"
        ).fetchall()
    else:
        entries = conn.execute(
            "SELECT * FROM laundry_entries WHERE is_deleted = 0 ORDER BY date DESC, created_at DESC"
        ).fetchall()

    result = []
    for entry in entries:
        items = conn.execute(
            "SELECT * FROM laundry_items WHERE entry_id = ?", (entry['id'],)
        ).fetchall()
        result.append({
            **dict(entry),
            'items': [dict(i) for i in items]
        })

    conn.close()
    return result


def get_entry_by_id(entry_id):
    """Get a single entry by ID."""
    conn = get_db()
    entry = conn.execute(
        "SELECT * FROM laundry_entries WHERE id = ?", (entry_id,)
    ).fetchone()
    if not entry:
        conn.close()
        return None

    items = conn.execute(
        "SELECT * FROM laundry_items WHERE entry_id = ?", (entry_id,)
    ).fetchall()

    result = {**dict(entry), 'items': [dict(i) for i in items]}
    conn.close()
    return result


def update_entry(entry_id, status=None, notes=None):
    """Update entry status and/or notes."""
    conn = get_db()
    now = datetime.utcnow().isoformat()
    entry = conn.execute("SELECT * FROM laundry_entries WHERE id = ?", (entry_id,)).fetchone()
    if not entry:
        conn.close()
        return False

    new_status = status if status is not None else entry['status']
    new_notes = notes if notes is not None else entry['notes']

    conn.execute(
        "UPDATE laundry_entries SET status = ?, notes = ?, updated_at = ? WHERE id = ?",
        (new_status, new_notes, now, entry_id)
    )
    conn.commit()
    conn.close()
    return True


def soft_delete_entry(entry_id):
    """Soft delete an entry (move to recycle bin)."""
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        "UPDATE laundry_entries SET is_deleted = 1, updated_at = ? WHERE id = ?",
        (now, entry_id)
    )
    conn.commit()
    conn.close()
    return True


def restore_entry(entry_id):
    """Restore a soft-deleted entry."""
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        "UPDATE laundry_entries SET is_deleted = 0, updated_at = ? WHERE id = ?",
        (now, entry_id)
    )
    conn.commit()
    conn.close()
    return True


def hard_delete_entry(entry_id):
    """Permanently delete an entry and its items."""
    conn = get_db()
    conn.execute("DELETE FROM laundry_items WHERE entry_id = ?", (entry_id,))
    conn.execute("DELETE FROM laundry_entries WHERE id = ?", (entry_id,))
    conn.commit()
    conn.close()
    return True


def get_deleted_entries():
    """Get all soft-deleted entries."""
    conn = get_db()
    entries = conn.execute(
        "SELECT * FROM laundry_entries WHERE is_deleted = 1 ORDER BY updated_at DESC"
    ).fetchall()

    result = []
    for entry in entries:
        items = conn.execute(
            "SELECT * FROM laundry_items WHERE entry_id = ?", (entry['id'],)
        ).fetchall()
        result.append({
            **dict(entry),
            'items': [dict(i) for i in items]
        })

    conn.close()
    return result


# ──────────────── Analytics ────────────────

def get_analytics():
    """Get analytics data for dashboard and analytics page."""
    conn = get_db()
    now = datetime.utcnow()
    current_month = now.strftime('%Y-%m')

    # This month stats
    total_this_month = conn.execute(
        "SELECT COALESCE(SUM(total_items), 0) as total FROM laundry_entries WHERE date LIKE ? AND is_deleted = 0",
        (f'{current_month}%',)
    ).fetchone()['total']

    with_dhobi = conn.execute(
        "SELECT COALESCE(SUM(total_items), 0) as total FROM laundry_entries WHERE status = 'Given to Dhobi' AND is_deleted = 0"
    ).fetchone()['total']

    delivered_this_month = conn.execute(
        "SELECT COALESCE(SUM(total_items), 0) as total FROM laundry_entries WHERE status = 'Delivered' AND date LIKE ? AND is_deleted = 0",
        (f'{current_month}%',)
    ).fetchone()['total']

    pending = conn.execute(
        "SELECT COALESCE(SUM(total_items), 0) as total FROM laundry_entries WHERE status IN ('In Process', 'Given to Dhobi') AND is_deleted = 0"
    ).fetchone()['total']

    # Monthly data (last 6 months)
    monthly = conn.execute('''
        SELECT strftime('%Y-%m', date) as month, SUM(total_items) as total
        FROM laundry_entries
        WHERE is_deleted = 0
        GROUP BY month
        ORDER BY month DESC
        LIMIT 6
    ''').fetchall()

    # Item frequency
    item_freq = conn.execute('''
        SELECT item_name, SUM(quantity) as total
        FROM laundry_items li
        JOIN laundry_entries le ON li.entry_id = le.id
        WHERE le.is_deleted = 0
        GROUP BY item_name
        ORDER BY total DESC
        LIMIT 10
    ''').fetchall()

    # Average turnaround (given to dhobi → delivered)
    avg_turnaround = conn.execute('''
        SELECT AVG(julianday(updated_at) - julianday(created_at)) as avg_days
        FROM laundry_entries
        WHERE status = 'Delivered' AND is_deleted = 0
    ''').fetchone()['avg_days']

    # Lifetime stats
    total_pieces = conn.execute(
        "SELECT COALESCE(SUM(total_items), 0) as total FROM laundry_entries WHERE is_deleted = 0"
    ).fetchone()['total']

    total_trips = conn.execute(
        "SELECT COUNT(*) as total FROM laundry_entries WHERE is_deleted = 0"
    ).fetchone()['total']

    conn.close()

    return {
        'this_month': {
            'total': total_this_month,
            'with_dhobi': with_dhobi,
            'delivered': delivered_this_month,
            'pending': pending,
        },
        'monthly': [{'month': m['month'], 'total': m['total']} for m in reversed(list(monthly))],
        'item_frequency': [{'name': i['item_name'], 'total': i['total']} for i in item_freq],
        'avg_turnaround': round(avg_turnaround, 1) if avg_turnaround else 0,
        'lifetime': {
            'total_pieces': total_pieces,
            'total_trips': total_trips,
            'current_pending': pending,
        }
    }


# ──────────────── Custom Items ────────────────

def get_items():
    """Get all items (default + custom)."""
    conn = get_db()
    items = conn.execute(
        "SELECT * FROM custom_items ORDER BY is_default DESC, name ASC"
    ).fetchall()
    conn.close()
    return [dict(i) for i in items]


def add_custom_item(name, icon='package'):
    """Add a custom item."""
    conn = get_db()
    now = datetime.utcnow().isoformat()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO custom_items (name, icon, is_default, created_at) VALUES (?, ?, 0, ?)",
            (name, icon, now)
        )
        conn.commit()
        item_id = cursor.lastrowid
        conn.close()
        return item_id
    except sqlite3.IntegrityError:
        conn.close()
        return None


def delete_custom_item(item_id):
    """Delete a custom item (not default items)."""
    conn = get_db()
    item = conn.execute("SELECT * FROM custom_items WHERE id = ? AND is_default = 0", (item_id,)).fetchone()
    if not item:
        conn.close()
        return False
    conn.execute("DELETE FROM custom_items WHERE id = ?", (item_id,))
    conn.commit()
    conn.close()
    return True


# ──────────────── Bulk Sync ────────────────

def bulk_sync(operations):
    """
    Process bulk sync from IndexedDB offline queue.
    operations = [{'type': 'create'|'update'|'delete', 'data': {...}, 'timestamp': str}, ...]
    """
    results = []
    for op in operations:
        try:
            if op['type'] == 'create':
                entry_id = create_entry(
                    op['data']['date'],
                    op['data']['items'],
                    op['data'].get('notes', '')
                )
                results.append({'success': True, 'id': entry_id, 'type': 'create'})
            elif op['type'] == 'update':
                success = update_entry(
                    op['data']['id'],
                    status=op['data'].get('status'),
                    notes=op['data'].get('notes')
                )
                results.append({'success': success, 'type': 'update'})
            elif op['type'] == 'delete':
                success = soft_delete_entry(op['data']['id'])
                results.append({'success': success, 'type': 'delete'})
        except Exception as e:
            results.append({'success': False, 'error': str(e), 'type': op.get('type')})
    return results


if __name__ == '__main__':
    init_db()
    print(f"Database initialized at {DB_PATH}")
    print(f"Seeded {len(DEFAULT_ITEMS)} default items")
