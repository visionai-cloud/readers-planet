-- Sessions remember whether they passed the authenticator step (admin routes require it).

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "twoFactorVerified" BOOLEAN NOT NULL DEFAULT false;

