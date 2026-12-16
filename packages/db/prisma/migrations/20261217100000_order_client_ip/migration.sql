-- Where an order came from, so orders per address can be limited (fake cash-on-delivery orders).

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "clientIp" TEXT;

-- CreateIndex
CREATE INDEX "Order_clientIp_placedAt_idx" ON "Order"("clientIp", "placedAt");
