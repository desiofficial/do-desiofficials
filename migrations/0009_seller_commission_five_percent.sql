-- 0009: Standardise DO seller pricing at ₹999 per month and 5% commission.
-- Listing fee remains ₹0. Safe to re-run.

UPDATE sellers SET commission_pct = 5 WHERE commission_pct <> 5;
