-- 0010: Optional rear product image for seller front/back product previews.
-- Existing product photos remain the primary image; this adds a second angle.

ALTER TABLE products ADD COLUMN back_image_url TEXT;
