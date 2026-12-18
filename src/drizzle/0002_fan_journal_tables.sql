DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  birthday TEXT,
  color TEXT NOT NULL DEFAULT '#e75480',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  favorite_id INTEGER,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '其他',
  date TEXT NOT NULL,
  time TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE merch (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  favorite_id INTEGER,
  name TEXT NOT NULL,
  price REAL,
  acquired_date TEXT,
  photo_blob_key TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE diary (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  favorite_id INTEGER,
  date TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '开心',
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
