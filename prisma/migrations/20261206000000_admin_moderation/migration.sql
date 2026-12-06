-- Admin moderation: block users, hide reviews. Both nullable, existing rows are unaffected.
ALTER TABLE "users" ADD COLUMN "blocked_at" TIMESTAMPTZ(6);
ALTER TABLE "reviews" ADD COLUMN "hidden_at" TIMESTAMPTZ(6);
