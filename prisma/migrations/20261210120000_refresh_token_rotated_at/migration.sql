-- Ticket 100: only a rotated refresh token counts as reuse. Tokens revoked before this column existed keep
-- rotated_at NULL, so presenting one is rejected as invalid without revoking the other sessions; they expire
-- within REFRESH_TOKEN_TTL.
ALTER TABLE "refresh_tokens" ADD COLUMN "rotated_at" TIMESTAMPTZ(6);
