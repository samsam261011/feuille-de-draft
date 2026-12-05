-- Cloudflare D1: personal ranked history of players who looked themselves up
CREATE TABLE IF NOT EXISTS battles (
  tag TEXT NOT NULL, key TEXT NOT NULL, time TEXT NOT NULL, map TEXT NOT NULL, mode TEXT NOT NULL, brawler TEXT NOT NULL,
  win INTEGER NOT NULL, rank INTEGER, k REAL, d REAL, dd REAL, dt REAL, h REAL, ms REAL, mt TEXT,
  PRIMARY KEY (tag, key)
);
CREATE INDEX IF NOT EXISTS battles_tag_time ON battles (tag, time);
CREATE TABLE IF NOT EXISTS tracked (tag TEXT PRIMARY KEY, added TEXT NOT NULL, refreshed TEXT NOT NULL);
