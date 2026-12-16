-- The time a bank-transfer order must be paid by; after it, the worker cancels the order and puts its stock back.

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "payBy" TIMESTAMPTZ(3);

-- Bank-transfer orders already waiting get the full 48 hours from now, so none is cancelled the moment this ships.
UPDATE "Order"
SET "payBy" = GREATEST("placedAt", now()) + interval '48 hours'
WHERE "paymentMethod" = 'BANK_TRANSFER' AND "status" = 'PENDING_CONFIRMATION';

-- CreateIndex
CREATE INDEX "Order_payBy_idx" ON "Order"("payBy");
