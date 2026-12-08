-- Safe, additive migration for existing VianEasy MySQL/MariaDB installations.
-- Creates only the business-owned catalog table; it does not modify existing data.
CREATE TABLE IF NOT EXISTS bw_products (
  id VARCHAR(36) PRIMARY KEY,
  business_id VARCHAR(36) NOT NULL,
  name VARCHAR(180) NOT NULL,
  data TEXT NOT NULL,
  archived_at VARCHAR(30),
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_products_business_name (business_id, name),
  INDEX bw_products_business_archived (business_id, archived_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
