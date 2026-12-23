DROP TABLE IF EXISTS entry_details;
--> statement-breakpoint
DROP TABLE IF EXISTS entries;
--> statement-breakpoint
CREATE TABLE settings (
  id INTEGER PRIMARY KEY,
  annual_leave_days INTEGER,
  home_city TEXT NOT NULL DEFAULT '',
  home_code TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE plans (
  holiday_key TEXT PRIMARY KEY,
  leave_before INTEGER NOT NULL DEFAULT 0,
  leave_after INTEGER NOT NULL DEFAULT 0,
  destination TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE flights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  holiday_key TEXT NOT NULL DEFAULT '',
  airline TEXT NOT NULL DEFAULT '',
  flight_no TEXT NOT NULL DEFAULT '',
  from_city TEXT NOT NULL,
  from_code TEXT NOT NULL DEFAULT '',
  to_city TEXT NOT NULL,
  to_code TEXT NOT NULL DEFAULT '',
  depart_date TEXT NOT NULL,
  depart_time TEXT NOT NULL DEFAULT '',
  arrive_time TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  cabin TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  starred INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
