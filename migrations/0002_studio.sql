-- Фотостудия: версии фото товаров и то, какая из них показана на сайте.
CREATE TABLE photo_versions (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  prompt_ru TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX photo_versions_product ON photo_versions (product_id, created_at);

CREATE TABLE published_photos (
  product_id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES photo_versions (id)
);
