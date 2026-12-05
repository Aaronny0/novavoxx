-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "adminCodeAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "adminCodeExpiresAt" TIMESTAMPTZ,
ADD COLUMN     "adminCodeHash" TEXT,
ADD COLUMN     "adminVerifiedAt" TIMESTAMPTZ;

