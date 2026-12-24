-- Customers' alerts: back in stock, a lower price, or new books by an author they follow. Sent by staff for now.

-- CreateEnum
CREATE TYPE "AlertKind" AS ENUM ('BACK_IN_STOCK', 'PRICE_DROP', 'NEW_BOOKS');

-- CreateEnum
CREATE TYPE "AlertChannel" AS ENUM ('WHATSAPP', 'EMAIL');

-- CreateTable
CREATE TABLE "Alert" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "AlertKind" NOT NULL,
    "editionId" UUID,
    "contributorId" UUID,
    "belowPaisa" INTEGER,
    "channel" "AlertChannel" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "notifiedAt" TIMESTAMPTZ(3),
    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Alert_editionId_idx" ON "Alert"("editionId");

-- CreateIndex
CREATE INDEX "Alert_contributorId_idx" ON "Alert"("contributorId");

-- CreateIndex
CREATE INDEX "Alert_kind_notifiedAt_idx" ON "Alert"("kind", "notifiedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_kind_editionId_key" ON "Alert"("userId", "kind", "editionId");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_kind_contributorId_key" ON "Alert"("userId", "kind", "contributorId");

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "Edition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "Contributor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written (Prisma can't express these; it leaves them alone).
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_target_check" CHECK (
  ("kind" IN ('BACK_IN_STOCK', 'PRICE_DROP') AND "editionId" IS NOT NULL AND "contributorId" IS NULL)
  OR ("kind" = 'NEW_BOOKS' AND "contributorId" IS NOT NULL AND "editionId" IS NULL)
),
  ADD CONSTRAINT "Alert_price_check" CHECK (("kind" = 'PRICE_DROP') = ("belowPaisa" IS NOT NULL) AND coalesce("belowPaisa", 1) > 0);

-- Customers' data: the Data API exposes nothing (no policies), as for every table.
ALTER TABLE "Alert" ENABLE ROW LEVEL SECURITY;
