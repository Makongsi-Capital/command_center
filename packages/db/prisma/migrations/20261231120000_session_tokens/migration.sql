-- AlterTable
ALTER TABLE "user_sessions" ADD COLUMN "access_token" TEXT,
ADD COLUMN "access_token_expires_at" TIMESTAMPTZ(6),
ADD COLUMN "refresh_token" TEXT;
