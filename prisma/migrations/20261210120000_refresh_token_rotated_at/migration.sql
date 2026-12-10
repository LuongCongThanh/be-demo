-- Ticket 100: only a rotated refresh token counts as reuse. Before this column existed every revoked token
-- was either rotated or logged out, and the two cannot be told apart, so the backfill marks every revoked
-- token as rotated: presenting one keeps triggering reuse detection, as it did before this migration.
-- Tokens revoked from now on set rotated_at only when they are rotated.
ALTER TABLE "refresh_tokens" ADD COLUMN "rotated_at" TIMESTAMPTZ(6);

UPDATE "refresh_tokens" SET "rotated_at" = "revoked_at" WHERE "revoked_at" IS NOT NULL;
