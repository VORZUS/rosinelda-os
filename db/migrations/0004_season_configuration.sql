CREATE TABLE season_configuration (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  configuration TEXT NOT NULL CHECK (json_valid(configuration)),
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id)
);
