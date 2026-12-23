-- Discount codes: a code may be limited to one category (and those below it). Its uses are counted from the orders
-- placed with it that weren't cancelled, so the stored counter (never kept up to date) goes. The limits check named
-- that column: it is dropped first and added again without it.
ALTER TABLE "Coupon" DROP CONSTRAINT "Coupon_limits_check";

-- AlterTable
ALTER TABLE "Coupon" DROP COLUMN "usedCount",
ADD COLUMN     "categoryId" UUID;

-- CreateIndex
CREATE INDEX "Coupon_categoryId_idx" ON "Coupon"("categoryId");

-- AddForeignKey
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_limits_check" CHECK (
    "minOrderPaisa" >= 0 AND coalesce("usageLimit", 1) > 0 AND coalesce("perCustomerLimit", 1) > 0
    AND ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt")
  ),
  -- What shoppers type: 3 to 30 upper-case letters, digits and hyphens, starting with a letter or digit.
  DROP CONSTRAINT "Coupon_code_check",
  ADD CONSTRAINT "Coupon_code_check" CHECK ("code" ~ '^[A-Z0-9][A-Z0-9-]{2,29}$');
