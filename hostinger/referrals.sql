-- Additive referral tracking tables for existing MySQL installations.
CREATE TABLE IF NOT EXISTS bw_referral_codes (
  business_id VARCHAR(36) PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  created_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (business_id) REFERENCES bw_businesses(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bw_referrals (
  id VARCHAR(36) PRIMARY KEY,
  referrer_business_id VARCHAR(36) NOT NULL,
  referred_business_id VARCHAR(36) NOT NULL UNIQUE,
  referrer_owner_id VARCHAR(191) NOT NULL,
  referred_owner_id VARCHAR(191) NOT NULL,
  referral_code VARCHAR(24) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  referee_discount_inr INT NOT NULL DEFAULT 0,
  referrer_credit_inr INT NOT NULL DEFAULT 0,
  reward_expires_at VARCHAR(30) NULL,
  credit_issued TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  FOREIGN KEY (referrer_business_id) REFERENCES bw_businesses(id),
  FOREIGN KEY (referred_business_id) REFERENCES bw_businesses(id),
  INDEX bw_referrals_referrer (referrer_business_id, created_at),
  INDEX bw_referrals_referred_owner (referred_owner_id),
  INDEX bw_referrals_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
