-- Store details, help pages, book requests, and Goodreads ratings typed by staff.

-- CreateEnum
CREATE TYPE "BookRequestStatus" AS ENUM ('NEW', 'FOUND', 'UNAVAILABLE');

-- AlterTable
ALTER TABLE "Work" ADD COLUMN     "goodreadsCount" INTEGER,
ADD COLUMN     "goodreadsRating" INTEGER;

-- CreateTable
CREATE TABLE "StoreSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "legalName" TEXT,
    "ntn" TEXT,
    "supportEmail" TEXT,
    "address" TEXT,
    "supportHours" TEXT,
    "returnDays" INTEGER,
    "instagram" TEXT,
    "facebook" TEXT,
    "tiktok" TEXT,
    "youtube" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "StoreSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HelpPage" (
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "HelpPage_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "BookRequest" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "isbn" TEXT,
    "language" TEXT NOT NULL DEFAULT 'any',
    "format" TEXT NOT NULL DEFAULT 'any',
    "copies" INTEGER NOT NULL DEFAULT 1,
    "phone" TEXT NOT NULL,
    "replyBy" TEXT NOT NULL DEFAULT 'whatsapp',
    "email" TEXT,
    "note" TEXT,
    "status" "BookRequestStatus" NOT NULL DEFAULT 'NEW',
    "staffNote" TEXT,
    "clientIp" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "BookRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookRequest_status_createdAt_idx" ON "BookRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "BookRequest_phone_createdAt_idx" ON "BookRequest"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "BookRequest_clientIp_createdAt_idx" ON "BookRequest"("clientIp", "createdAt");

-- One settings row; ratings within Goodreads' 0–5; requests for 1 to 500 copies.
ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_single_row" CHECK ("id" = 1);
ALTER TABLE "Work" ADD CONSTRAINT "Work_goodreads_check"
  CHECK ("goodreadsRating" IS NULL OR "goodreadsRating" BETWEEN 0 AND 500) NOT VALID;
ALTER TABLE "Work" VALIDATE CONSTRAINT "Work_goodreads_check";
ALTER TABLE "BookRequest" ADD CONSTRAINT "BookRequest_copies_check" CHECK ("copies" BETWEEN 1 AND 500);

-- Row-level security with no policies, like every table.
ALTER TABLE "StoreSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HelpPage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BookRequest" ENABLE ROW LEVEL SECURITY;
