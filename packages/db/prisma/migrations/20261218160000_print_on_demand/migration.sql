-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM ('RECEIVED', 'NEEDS_FIX', 'AWAITING_PAYMENT', 'PRINTING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "PrintSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "isOpen" BOOLEAN NOT NULL DEFAULT false,
    "rates" JSONB,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PrintSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintJob" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "requestId" UUID NOT NULL,
    "accessTokenHash" CHAR(64) NOT NULL,
    "title" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "city" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "note" TEXT,
    "pages" INTEGER NOT NULL,
    "size" TEXT NOT NULL,
    "binding" TEXT NOT NULL,
    "interior" TEXT NOT NULL,
    "paper" TEXT NOT NULL,
    "finish" TEXT NOT NULL,
    "copies" INTEGER NOT NULL,
    "quotedPaisa" INTEGER NOT NULL,
    "finalPaisa" INTEGER,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'RECEIVED',
    "message" TEXT,
    "staffNote" TEXT,
    "interiorPath" TEXT,
    "coverPath" TEXT,
    "paidAt" TIMESTAMPTZ(3),
    "clientIp" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrintJob_number_key" ON "PrintJob"("number");

-- CreateIndex
CREATE UNIQUE INDEX "PrintJob_requestId_key" ON "PrintJob"("requestId");

-- CreateIndex
CREATE INDEX "PrintJob_status_createdAt_idx" ON "PrintJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PrintJob_phone_createdAt_idx" ON "PrintJob"("phone", "createdAt");

-- CreateIndex
CREATE INDEX "PrintJob_clientIp_createdAt_idx" ON "PrintJob"("clientIp", "createdAt");


-- Job numbers start at PJ-2001, like order numbers at RP-10001: a first job isn't "number 1".
ALTER SEQUENCE "PrintJob_number_seq" RESTART WITH 2001;

-- One settings row; a job's sizes and money within sense.
ALTER TABLE "PrintSettings" ADD CONSTRAINT "PrintSettings_single_row" CHECK ("id" = 1);
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_amounts_check" CHECK (
  "pages" BETWEEN 1 AND 2000 AND "copies" BETWEEN 1 AND 1000 AND "quotedPaisa" >= 0
  AND ("finalPaisa" IS NULL OR "finalPaisa" >= 0)
);

-- Prisma (the API) is the only way in: no Data API access (docs/ARCHITECTURE.md).
ALTER TABLE "PrintSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrintJob" ENABLE ROW LEVEL SECURITY;
