CREATE TABLE IF NOT EXISTS auto_rooms (
 code TEXT PRIMARY KEY NOT NULL,
 rev INTEGER NOT NULL,
 host_hash TEXT NOT NULL,
 state TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS auto_rooms_updated_at ON auto_rooms (updated_at);
