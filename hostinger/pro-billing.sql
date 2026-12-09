-- Additive migration. Apply subscription-billing.sql first on existing installs.
-- No customer documents, numbering or quotas are changed.
CREATE TABLE IF NOT EXISTS bw_pro_orders (
  id VARCHAR(36) PRIMARY KEY,
  business_id VARCHAR(36) NOT NULL,
  provider_name VARCHAR(15) NOT NULL DEFAULT 'razorpay',
  gateway_environment VARCHAR(15) NOT NULL DEFAULT 'sandbox',
  request_key VARCHAR(64) NOT NULL UNIQUE,
  provider_order_id VARCHAR(100) NULL UNIQUE,
  payment_id VARCHAR(100) NULL UNIQUE,
  cadence VARCHAR(10) NOT NULL,
  status VARCHAR(15) NOT NULL,
  total_paise INT NOT NULL,
  refunded_paise INT NOT NULL DEFAULT 0,
  snapshot TEXT NOT NULL,
  service_start VARCHAR(30) NULL,
  service_end VARCHAR(30) NULL,
  captured_at VARCHAR(30) NULL,
  created_at VARCHAR(30) NOT NULL,
  checked_at VARCHAR(30) NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_pro_orders_business (business_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_pro_events (
  id VARCHAR(100) PRIMARY KEY,
  body_hash VARCHAR(64) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  processed_at VARCHAR(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
