-- BR-AUTH-07, ADR 0022: no account lockout after failed logins; brute force is
-- throttled per IP only. Counter and lock state are dropped (data not needed).
ALTER TABLE "users" DROP COLUMN "failed_login_count",
DROP COLUMN "failed_login_started_at",
DROP COLUMN "lock_cycles_24h",
DROP COLUMN "lock_cycles_started_at",
DROP COLUMN "locked_until";
