-- Existing installs only: apply once after pro-billing.sql.
-- Check SHOW COLUMNS first; skip a column if the explicit Node migration has
-- already added it. Do not run the fresh-install schema to upgrade old tables.
-- Retain the original provider for every existing order and invoice.
ALTER TABLE bw_pro_orders
  ADD COLUMN provider_name VARCHAR(15) NOT NULL DEFAULT 'razorpay',
  ADD COLUMN gateway_environment VARCHAR(15) NOT NULL DEFAULT 'sandbox';
