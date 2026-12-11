-- Additive migration for existing MySQL 8 / MariaDB installations.
-- Creates bw_trial_reminder_emails scoped per business and trial period.
CREATE TABLE IF NOT EXISTS bw_trial_reminder_emails (
  id VARCHAR(36) PRIMARY KEY,
  business_id VARCHAR(36) NOT NULL,
  trial_ends_at VARCHAR(30) NOT NULL DEFAULT '',
  reminder_kind VARCHAR(20) NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  provider_message_id VARCHAR(120) NULL,
  status VARCHAR(20) NOT NULL,
  error_message VARCHAR(500) NULL,
  sent_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  UNIQUE KEY bw_trial_reminder_unique_period (business_id, trial_ends_at, reminder_kind),
  INDEX bw_trial_reminder_status (status, sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
