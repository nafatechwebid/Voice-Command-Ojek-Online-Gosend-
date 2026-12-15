-- Tabel catatan order GoSend (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS orders (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  tanggal  TEXT    NOT NULL,            -- YYYY-MM-DD (waktu Jakarta)
  mulai    TEXT    NOT NULL,            -- HH:MM (jam ditugaskan)
  selesai  TEXT    NOT NULL,            -- HH:MM
  zona     TEXT    NOT NULL,            -- harus sama dengan nama di zones.json
  km       REAL    NOT NULL,
  ongkos   INTEGER NOT NULL,            -- rupiah
  bayar    TEXT,                        -- GoPay / Tunai / GoPay + Tunai
  trx_id   TEXT UNIQUE,                 -- ID transaksi Gojek (opsional, mencegah catat dobel)
  catatan  TEXT,
  dibuat   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_tanggal_mulai ON orders (tanggal, mulai);
