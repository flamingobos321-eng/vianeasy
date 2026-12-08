-- Run once on a NEW empty MySQL 8 / MariaDB database. No destructive SQL.
-- Existing installations: also apply hostinger/subscription-billing.sql and
-- hostinger/product-catalog.sql.
CREATE TABLE IF NOT EXISTS bw_businesses (
  id VARCHAR(36) PRIMARY KEY, owner_id VARCHAR(191) NOT NULL UNIQUE,
  data TEXT NOT NULL, next_invoice INT NOT NULL DEFAULT 1,
  next_quotation INT NOT NULL DEFAULT 1, created_at VARCHAR(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_customers (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL, data TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_customers_business (business_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_products (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  name VARCHAR(180) NOT NULL, data TEXT NOT NULL, archived_at VARCHAR(30),
  created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_products_business_name (business_id, name),
  INDEX bw_products_business_archived (business_id, archived_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_documents (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  customer_id VARCHAR(36) NOT NULL, kind VARCHAR(15) NOT NULL,
  number VARCHAR(40) NOT NULL, date VARCHAR(10) NOT NULL,
  due_date VARCHAR(10) NOT NULL, state VARCHAR(20) NOT NULL DEFAULT 'active',
  total_paise BIGINT NOT NULL, paid_paise BIGINT NOT NULL DEFAULT 0,
  token VARCHAR(64) NOT NULL UNIQUE, converted_id VARCHAR(36),
  sent_at VARCHAR(30), data TEXT NOT NULL, created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  FOREIGN KEY (customer_id) REFERENCES bw_customers(id),
  UNIQUE KEY bw_documents_number (business_id, number),
  INDEX bw_documents_date (business_id, date),
  INDEX bw_documents_customer (business_id, customer_id),
  INDEX bw_documents_created (business_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_payments (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  document_id VARCHAR(36) NOT NULL, amount_paise BIGINT NOT NULL,
  date VARCHAR(10) NOT NULL, data TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  FOREIGN KEY (document_id) REFERENCES bw_documents(id),
  INDEX bw_payments_document (business_id, document_id),
  INDEX bw_payments_date (business_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_activity (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  text VARCHAR(250) NOT NULL, type VARCHAR(30) NOT NULL, date VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_activity_date (business_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_subscription_sequences (
  financial_year VARCHAR(4) PRIMARY KEY, next_number INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_subscription_invoices (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  number VARCHAR(16) NOT NULL UNIQUE, payment_id VARCHAR(100) NOT NULL UNIQUE,
  issued_at VARCHAR(30) NOT NULL, snapshot TEXT NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_subscription_invoices_business (business_id, issued_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
