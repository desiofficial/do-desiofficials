-- Optional public shop-map pin. Sellers explicitly opt in and choose the public shop entrance;
-- never derive or expose a seller's private pickup/home address.
ALTER TABLE sellers ADD COLUMN store_latitude REAL;
ALTER TABLE sellers ADD COLUMN store_longitude REAL;
ALTER TABLE sellers ADD COLUMN map_location_public INTEGER NOT NULL DEFAULT 0;
