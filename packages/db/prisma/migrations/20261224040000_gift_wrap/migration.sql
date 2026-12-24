-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "giftWrapPaisa" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StoreSettings" ADD COLUMN     "giftWrapPaisa" INTEGER;

-- Hand-written: the order's total now counts gift wrap; a fee only with gift wrap; the shop's fee from Rs 0.
ALTER TABLE "Order" DROP CONSTRAINT "Order_amounts_check", DROP CONSTRAINT "Order_total_check";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_amounts_check" CHECK ("subtotalPaisa" >= 0 AND "shippingPaisa" >= 0 AND "giftWrapPaisa" >= 0 AND "discountPaisa" >= 0 AND "totalPaisa" >= 0),
  ADD CONSTRAINT "Order_total_check" CHECK ("totalPaisa" = "subtotalPaisa" + "shippingPaisa" + "giftWrapPaisa" - "discountPaisa"),
  ADD CONSTRAINT "Order_giftWrap_check" CHECK ("giftWrap" OR "giftWrapPaisa" = 0);
ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_giftWrapPaisa_check" CHECK ("giftWrapPaisa" >= 0);
