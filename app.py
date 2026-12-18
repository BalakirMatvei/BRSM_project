import os
import sqlite3

from flask import Flask, render_template, request, jsonify, send_from_directory

app = Flask(__name__)

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'brsm.db')
PUBLIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public')
FIELDS = ['full_name', 'course', 'group_name', 'specialty', 'brsm_ticket', 'phone']


def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS profiles (
                tg_id INTEGER PRIMARY KEY,
                full_name TEXT,
                course INTEGER,
                group_name TEXT,
                specialty TEXT,
                brsm_ticket TEXT,
                phone TEXT
            )
        """)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/register')
def register():
    return render_template('register.html')


@app.route('/cabinet')
def cabinet():
    return render_template('cabinet.html')


@app.route('/login')
def login():
    return render_template('login.html')


@app.route('/achievements')
def achievements():
    return render_template('achievements.html')


@app.route('/events')
def events():
    return render_template('events.html')


@app.route('/buttons.css')
def buttons_css():
    return send_from_directory(PUBLIC_DIR, 'buttons.css')


@app.route('/tokens.css')
def tokens_css():
    return send_from_directory(PUBLIC_DIR, 'tokens.css')


@app.route('/styles.css')
def styles_css():
    return send_from_directory(PUBLIC_DIR, 'styles.css')


@app.route('/app.js')
def app_js():
    return send_from_directory(PUBLIC_DIR, 'app.js')


@app.route('/debug.js')
def debug_js():
    return send_from_directory(PUBLIC_DIR, 'debug.js')


@app.route('/theme-init.js')
def theme_init_js():
    return send_from_directory(PUBLIC_DIR, 'theme-init.js')


@app.route('/config.js')
def config_js():
    return send_from_directory(PUBLIC_DIR, 'config.js')


@app.route('/support-faq.js')
def support_faq_js():
    return send_from_directory(PUBLIC_DIR, 'support-faq.js')


@app.route('/brsm-buttons-demo.html')
def buttons_demo():
    return send_from_directory(PUBLIC_DIR, 'brsm-buttons-demo.html')


@app.get('/api/profile/<int:tg_id>')
def get_profile(tg_id):
    with db() as conn:
        row = conn.execute('SELECT * FROM profiles WHERE tg_id = ?', (tg_id,)).fetchone()
    if row is None:
        return jsonify({})
    return jsonify({f: row[f] for f in FIELDS})


@app.post('/api/profile/<int:tg_id>')
def save_profile(tg_id):
    data = request.get_json(silent=True) or {}
    values = [str(data.get(f, '')).strip() for f in FIELDS]

    if not all(values):
        return jsonify({'ok': False, 'error': 'Заполните все поля'}), 400
    if not values[1].isdigit() or not 1 <= int(values[1]) <= 6:
        return jsonify({'ok': False, 'error': 'Курс должен быть от 1 до 6'}), 400

    with db() as conn:
        conn.execute(
            """
            INSERT INTO profiles (tg_id, full_name, course, group_name, specialty, brsm_ticket, phone)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(tg_id) DO UPDATE SET
                full_name = excluded.full_name,
                course = excluded.course,
                group_name = excluded.group_name,
                specialty = excluded.specialty,
                brsm_ticket = excluded.brsm_ticket,
                phone = excluded.phone
            """,
            (tg_id, *values),
        )
    return jsonify({'ok': True})


init_db()

if __name__ == '__main__':
    app.run(debug=True, port=5001)
