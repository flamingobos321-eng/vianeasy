-- Additive migration for existing MySQL 8 / MariaDB installations.
-- Apply before exposing subscription billing history; never changes customer invoices.
CREATE TABLE IF NOT EXISTS bw_subscription_sequences (
  financial_year VARCHAR(4) PRIMARY KEY,
  next_number INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_subscription_invoices (
  id VARCHAR(36) PRIMARY KEY,
  business_id VARCHAR(36) NOT NULL,
  number VARCHAR(16) NOT NULL UNIQUE,
  payment_id VARCHAR(100) NOT NULL UNIQUE,
  issued_at VARCHAR(30) NOT NULL,
  snapshot TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_subscription_invoices_business (business_id, issued_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
