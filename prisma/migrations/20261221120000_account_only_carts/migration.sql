-- Giỏ hàng chỉ của Khách hàng đã đăng nhập (BR-CRT-01, ADR 0027, Ticket 105).
-- Giỏ vãng lai (user_id null, kể cả giỏ đã MERGED) bị xoá, không gán chủ; dòng giỏ xoá theo (ON DELETE CASCADE).
DO $$
DECLARE
  guest_carts integer;
BEGIN
  SELECT count(*) INTO guest_carts FROM "carts" WHERE "user_id" IS NULL;
  RAISE NOTICE 'account_only_carts: deleting % guest carts', guest_carts;
END $$;

DELETE FROM "carts" WHERE "user_id" IS NULL;

ALTER TABLE "carts" DROP CONSTRAINT "carts_owner_check";
DROP INDEX "carts_guest_expiry_idx";
DROP INDEX "carts_session_id_key";

ALTER TABLE "carts"
  DROP COLUMN "session_id",
  DROP COLUMN "expires_at",
  ALTER COLUMN "user_id" SET NOT NULL;

-- Bỏ giá trị MERGED (chỉ giỏ vãng lai dùng). Còn dòng MERGED thì phép ép kiểu dưới đây lỗi và migration dừng.
DROP INDEX "carts_user_id_active_unique";
ALTER TYPE "CartStatus" RENAME TO "CartStatus_old";
CREATE TYPE "CartStatus" AS ENUM ('ACTIVE', 'CHECKED_OUT');
ALTER TABLE "carts"
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "CartStatus" USING "status"::text::"CartStatus",
  ALTER COLUMN "status" SET DEFAULT 'ACTIVE';
DROP TYPE "CartStatus_old";

CREATE UNIQUE INDEX "carts_user_id_active_unique"
    ON "carts" ("user_id") WHERE "status" = 'ACTIVE';
