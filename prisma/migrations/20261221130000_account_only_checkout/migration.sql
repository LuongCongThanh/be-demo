-- Tính thử và đặt đơn chỉ cho Khách hàng đã đăng nhập (BR-ORD-12, ADR 0027, Ticket 105).

-- Tính thử mới phải có chủ. NOT VALID: không kiểm dòng cũ, vì Tính thử chưa gắn của Đơn hàng lịch sử
-- (orders.quote_id, ON DELETE RESTRICT) được giữ nguyên, không gán chủ. orders.user_id vẫn nullable.
ALTER TABLE "checkout_quotes"
  ADD CONSTRAINT "checkout_quotes_user_required" CHECK ("user_id" IS NOT NULL) NOT VALID;

-- Checkout không xin đồng ý (CMP-01): bỏ kênh CHECKOUT. Bằng chứng đồng ý chỉ thêm, không xoá (CMP-02),
-- nên còn dòng CHECKOUT thì dừng migration thay vì xoá hoặc đổi kênh của nó.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "consents" WHERE "channel" = 'CHECKOUT') THEN
    RAISE EXCEPTION 'account_only_checkout: consents with channel CHECKOUT exist; decide how to keep them first';
  END IF;
END $$;

ALTER TYPE "ConsentChannel" RENAME TO "ConsentChannel_old";
CREATE TYPE "ConsentChannel" AS ENUM ('SIGNUP', 'ACCOUNT');
ALTER TABLE "consents"
  ALTER COLUMN "channel" TYPE "ConsentChannel" USING "channel"::text::"ConsentChannel";
DROP TYPE "ConsentChannel_old";
