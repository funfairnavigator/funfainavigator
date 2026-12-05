PRAGMA foreign_keys = ON;

-- Table 1: users (staff and admin only; visitors never log in)
CREATE TABLE users (
  user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name      TEXT NOT NULL,
  username       TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  role           TEXT NOT NULL CHECK (role IN ('staff','admin')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','disabled')),
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Table 2: locations = graph VERTICES
CREATE TABLE locations (
  location_id       TEXT PRIMARY KEY CHECK (length(location_id) BETWEEN 1 AND 10),
  location_name     TEXT NOT NULL,
  category          TEXT NOT NULL CHECK (category IN
                    ('Entrance','Facility','Attraction','Food','Shop','Storage','Safety','Exit')),
  description       TEXT NOT NULL DEFAULT '',
  x_coordinate      REAL NOT NULL DEFAULT 0,
  y_coordinate      REAL NOT NULL DEFAULT 0,
  image_path        TEXT,
  attraction_status TEXT NOT NULL DEFAULT 'open' CHECK (attraction_status IN ('open','closed','maintenance')),
  access_level      TEXT NOT NULL DEFAULT 'public' CHECK (access_level IN ('public','staff')),
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Table 3: paths = graph EDGES (stored once, treated as undirected by the Graph class)
CREATE TABLE paths (
  path_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id      TEXT NOT NULL REFERENCES locations(location_id) ON DELETE CASCADE ON UPDATE CASCADE,
  destination_id TEXT NOT NULL REFERENCES locations(location_id) ON DELETE CASCADE ON UPDATE CASCADE,
  distance       REAL NOT NULL CHECK (distance > 0),
  path_status    TEXT NOT NULL DEFAULT 'open' CHECK (path_status IN ('open','closed')),
  access_level   TEXT NOT NULL DEFAULT 'public' CHECK (access_level IN ('public','staff')),
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (source_id <> destination_id)
);
-- Blocks duplicates in EITHER direction (A-B and B-A are the same edge)
CREATE UNIQUE INDEX idx_paths_pair ON paths (MIN(source_id, destination_id), MAX(source_id, destination_id));
CREATE INDEX idx_paths_source ON paths (source_id);
CREATE INDEX idx_paths_destination ON paths (destination_id);

-- Table 4: items
CREATE TABLE items (
  item_id     INTEGER PRIMARY KEY AUTOINCREMENT,
  item_name   TEXT NOT NULL UNIQUE,
  category    TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_path  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Table 5: inventory_stock (one item can exist in many locations)
CREATE TABLE inventory_stock (
  stock_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id           INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
  location_id       TEXT NOT NULL REFERENCES locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  quantity          INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  minimum_stock     INTEGER NOT NULL DEFAULT 0 CHECK (minimum_stock >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (item_id, location_id),
  CHECK (reserved_quantity <= quantity)
);
CREATE INDEX idx_stock_location ON inventory_stock (location_id);

-- Table 6: stock_transactions
CREATE TABLE stock_transactions (
  transaction_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id                 INTEGER NOT NULL REFERENCES items(item_id),
  user_id                 INTEGER NOT NULL REFERENCES users(user_id),
  source_location_id      TEXT REFERENCES locations(location_id) ON UPDATE CASCADE,
  destination_location_id TEXT REFERENCES locations(location_id) ON UPDATE CASCADE,
  transaction_type        TEXT NOT NULL CHECK (transaction_type IN ('STOCK_IN','STOCK_OUT','STOCK_TRANSFER')),
  quantity                INTEGER NOT NULL CHECK (quantity > 0),
  transaction_status      TEXT NOT NULL DEFAULT 'completed' CHECK (transaction_status IN ('completed','pending','cancelled')),
  remarks                 TEXT NOT NULL DEFAULT '',
  transaction_date        TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (
    (transaction_type = 'STOCK_IN'  AND destination_location_id IS NOT NULL) OR
    (transaction_type = 'STOCK_OUT' AND source_location_id IS NOT NULL) OR
    (transaction_type = 'STOCK_TRANSFER' AND source_location_id IS NOT NULL
        AND destination_location_id IS NOT NULL AND source_location_id <> destination_location_id)
  )
);
CREATE INDEX idx_tx_item ON stock_transactions (item_id);
CREATE INDEX idx_tx_date ON stock_transactions (transaction_date);

-- Table 7: user_settings
CREATE TABLE user_settings (
  setting_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  selected_avatar     TEXT NOT NULL DEFAULT 'avatar_1',
  master_volume       REAL NOT NULL DEFAULT 0.8 CHECK (master_volume BETWEEN 0 AND 1),
  music_volume        REAL NOT NULL DEFAULT 0.5 CHECK (music_volume BETWEEN 0 AND 1),
  sound_effect_volume REAL NOT NULL DEFAULT 0.8 CHECK (sound_effect_volume BETWEEN 0 AND 1),
  footstep_volume     REAL NOT NULL DEFAULT 0.5 CHECK (footstep_volume BETWEEN 0 AND 1),
  theme               TEXT NOT NULL DEFAULT 'day' CHECK (theme IN ('day','night')),
  animation_speed     REAL NOT NULL DEFAULT 1 CHECK (animation_speed > 0),
  camera_follow       INTEGER NOT NULL DEFAULT 1 CHECK (camera_follow IN (0,1)),
  reduced_motion      INTEGER NOT NULL DEFAULT 0 CHECK (reduced_motion IN (0,1))
);

-- Table 8: restock_missions
CREATE TABLE restock_missions (
  mission_id              INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id                 INTEGER NOT NULL REFERENCES items(item_id),
  source_location_id      TEXT NOT NULL REFERENCES locations(location_id) ON UPDATE CASCADE,
  destination_location_id TEXT NOT NULL REFERENCES locations(location_id) ON UPDATE CASCADE,
  quantity                INTEGER NOT NULL CHECK (quantity > 0),
  status                  TEXT NOT NULL DEFAULT 'pending' CHECK (status IN
                          ('pending','accepted','navigating_to_warehouse','collecting','delivering','completed','cancelled')),
  assigned_user_id        INTEGER REFERENCES users(user_id),
  created_at              TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at              TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at            TEXT,
  CHECK (source_location_id <> destination_location_id)
);
