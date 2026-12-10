-- Additive admin subscription configuration and audit log tables for existing MySQL installations.
CREATE TABLE IF NOT EXISTS bw_platform_config (
  id VARCHAR(36) PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  updated_by VARCHAR(191) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bw_admin_audit_logs (
  id VARCHAR(36) PRIMARY KEY,
  actor_id VARCHAR(191) NOT NULL,
  action VARCHAR(64) NOT NULL,
  summary VARCHAR(255) NOT NULL,
  before_data TEXT NULL,
  after_data TEXT NULL,
  created_at VARCHAR(30) NOT NULL,
  INDEX bw_admin_audit_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
