-- Run once on a NEW empty MySQL 8 / MariaDB database. No destructive SQL.
-- Existing installations: also apply hostinger/subscription-billing.sql,
-- hostinger/product-catalog.sql, hostinger/pro-billing.sql, hostinger/admin-config.sql,
-- hostinger/referrals.sql, hostinger/trial-reminders.sql, and
-- hostinger/pro-productivity-suite.sql.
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
CREATE TABLE IF NOT EXISTS bw_document_drafts (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  kind VARCHAR(15) NOT NULL, data MEDIUMTEXT NOT NULL,
  created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_document_drafts_business_updated (business_id, updated_at)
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
CREATE TABLE IF NOT EXISTS bw_pro_orders (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  provider_name VARCHAR(15) NOT NULL DEFAULT 'razorpay',
  gateway_environment VARCHAR(15) NOT NULL DEFAULT 'sandbox',
  request_key VARCHAR(64) NOT NULL UNIQUE, provider_order_id VARCHAR(100) NULL UNIQUE,
  payment_id VARCHAR(100) NULL UNIQUE, cadence VARCHAR(10) NOT NULL,
  status VARCHAR(15) NOT NULL, total_paise INT NOT NULL,
  refunded_paise INT NOT NULL DEFAULT 0, snapshot TEXT NOT NULL,
  service_start VARCHAR(30) NULL, service_end VARCHAR(30) NULL, captured_at VARCHAR(30) NULL,
  created_at VARCHAR(30) NOT NULL, checked_at VARCHAR(30) NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_pro_orders_business (business_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_pro_events (
  id VARCHAR(100) PRIMARY KEY, body_hash VARCHAR(64) NOT NULL,
  event_type VARCHAR(80) NOT NULL, processed_at VARCHAR(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_platform_config (
  id VARCHAR(36) PRIMARY KEY, data TEXT NOT NULL,
  updated_at VARCHAR(30) NOT NULL, updated_by VARCHAR(191) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_admin_audit_logs (
  id VARCHAR(36) PRIMARY KEY, actor_id VARCHAR(191) NOT NULL,
  action VARCHAR(64) NOT NULL, summary VARCHAR(255) NOT NULL,
  before_data TEXT NULL, after_data TEXT NULL, created_at VARCHAR(30) NOT NULL,
  INDEX bw_admin_audit_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_referral_codes (
  business_id VARCHAR(36) PRIMARY KEY, code VARCHAR(24) NOT NULL UNIQUE,
  created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_referrals (
  id VARCHAR(36) PRIMARY KEY, referrer_business_id VARCHAR(36) NOT NULL,
  referred_business_id VARCHAR(36) NOT NULL UNIQUE,
  referrer_owner_id VARCHAR(191) NOT NULL, referred_owner_id VARCHAR(191) NOT NULL,
  referral_code VARCHAR(24) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending',
  referee_discount_inr INT NOT NULL DEFAULT 0, referrer_credit_inr INT NOT NULL DEFAULT 0,
  reward_expires_at VARCHAR(30) NULL, credit_issued TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL, updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (referrer_business_id) REFERENCES bw_businesses(id),
  FOREIGN KEY (referred_business_id) REFERENCES bw_businesses(id),
  INDEX bw_referrals_referrer (referrer_business_id, created_at),
  INDEX bw_referrals_referred_owner (referred_owner_id),
  INDEX bw_referrals_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS bw_trial_reminder_emails (
  id VARCHAR(36) PRIMARY KEY, business_id VARCHAR(36) NOT NULL,
  trial_ends_at VARCHAR(30) NOT NULL DEFAULT '',
  reminder_kind VARCHAR(20) NOT NULL, recipient_email VARCHAR(255) NOT NULL,
  provider_message_id VARCHAR(120) NULL, status VARCHAR(20) NOT NULL,
  error_message VARCHAR(500) NULL, sent_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  UNIQUE KEY bw_trial_reminder_unique_period (business_id, trial_ends_at, reminder_kind),
  INDEX bw_trial_reminder_status (status, sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
