-- Additive migration for existing Hostinger MySQL/MariaDB installations.
-- Drafts are kept separately so unfinished documents do not receive final numbers.
CREATE TABLE IF NOT EXISTS bw_document_drafts (
  id VARCHAR(36) PRIMARY KEY,
  business_id VARCHAR(36) NOT NULL,
  kind VARCHAR(15) NOT NULL,
  data MEDIUMTEXT NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id),
  INDEX bw_document_drafts_business_updated (business_id, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
