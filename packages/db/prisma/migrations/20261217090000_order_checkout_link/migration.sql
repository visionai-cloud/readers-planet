-- Checkout: one order per checkout page (checkoutId), and a secret link for the customer's order page (its hash).

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "accessTokenHash" CHAR(64),
ADD COLUMN     "checkoutId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "Order_checkoutId_key" ON "Order"("checkoutId");
