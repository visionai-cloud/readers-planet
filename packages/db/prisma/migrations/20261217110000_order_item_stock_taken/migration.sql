-- Copies an order line took from the shelf (the rest are ordered in), so a cancelled order puts back exactly those.

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "stockTaken" INTEGER NOT NULL DEFAULT 0;
