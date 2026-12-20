-- 0011 is retained as a migration-history compatibility marker.
-- Razorpay columns and indexes are already created by 0009_razorpay_checkout.sql.
-- Repeating ALTER TABLE here makes a fresh D1 migration sequence fail with duplicate columns.
SELECT 1;
