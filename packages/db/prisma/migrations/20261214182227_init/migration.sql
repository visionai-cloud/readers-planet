-- CreateEnum
CREATE TYPE "WorkRelation" AS ENUM ('TRANSLATION', 'ADAPTATION', 'ABRIDGEMENT');

-- CreateEnum
CREATE TYPE "BookFormat" AS ENUM ('PAPERBACK', 'HARDCOVER', 'BOARD_BOOK', 'SPIRAL', 'BOX_SET', 'OTHER');

-- CreateEnum
CREATE TYPE "Supply" AS ENUM ('STOCKED', 'ON_ORDER', 'PREORDER', 'OUT_OF_PRINT');

-- CreateEnum
CREATE TYPE "ContributorRole" AS ENUM ('AUTHOR', 'TRANSLATOR', 'EDITOR', 'ILLUSTRATOR', 'COMPILER', 'FOREWORD');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CUSTOMER', 'ADMIN');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'AWAITING_VERIFICATION', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "FulfilmentStatus" AS ENUM ('UNFULFILLED', 'PARTIALLY_SHIPPED', 'SHIPPED', 'DELIVERED', 'RETURNED_TO_ORIGIN');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('COD', 'JAZZCASH', 'EASYPAISA', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('BOOKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED_TO_ORIGIN', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CouponKind" AS ENUM ('PERCENT', 'FIXED', 'FREE_DELIVERY');

-- CreateTable
CREATE TABLE "Work" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleUr" TEXT,
    "originalLanguage" VARCHAR(8) NOT NULL,
    "description" TEXT,
    "originalWorkId" UUID,
    "relationType" "WorkRelation",
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Work_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Edition" (
    "id" UUID NOT NULL,
    "workId" UUID NOT NULL,
    "isbn13" CHAR(13),
    "titleAsPrinted" TEXT NOT NULL,
    "titleAsPrintedUr" TEXT,
    "languageCode" VARCHAR(8) NOT NULL,
    "format" "BookFormat" NOT NULL,
    "publisherId" UUID,
    "editionStatement" TEXT,
    "publishedOn" DATE,
    "pages" INTEGER,
    "widthMm" INTEGER,
    "heightMm" INTEGER,
    "weightGrams" INTEGER,
    "coverPath" TEXT,
    "pricePaisa" INTEGER NOT NULL,
    "salePricePaisa" INTEGER,
    "stockQty" INTEGER NOT NULL DEFAULT 0,
    "supply" "Supply" NOT NULL DEFAULT 'STOCKED',
    "etaDays" INTEGER,
    "releaseDate" DATE,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Edition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contributor" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameUr" TEXT,
    "bio" TEXT,
    "photoPath" TEXT,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Contributor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkContributor" (
    "workId" UUID NOT NULL,
    "contributorId" UUID NOT NULL,
    "role" "ContributorRole" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkContributor_pkey" PRIMARY KEY ("workId","contributorId","role")
);

-- CreateTable
CREATE TABLE "EditionContributor" (
    "editionId" UUID NOT NULL,
    "contributorId" UUID NOT NULL,
    "role" "ContributorRole" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EditionContributor_pkey" PRIMARY KEY ("editionId","contributorId","role")
);

-- CreateTable
CREATE TABLE "Publisher" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameUr" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Publisher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Series" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameUr" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeriesWork" (
    "seriesId" UUID NOT NULL,
    "workId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "SeriesWork_pkey" PRIMARY KEY ("seriesId","workId")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "parentId" UUID,
    "slug" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "depth" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "nameUr" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkCategory" (
    "workId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WorkCategory_pkey" PRIMARY KEY ("workId","categoryId")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'CUSTOMER',
    "requiresPrepayment" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Address" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "label" TEXT,
    "recipientName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "landmark" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Address_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "userId" UUID,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "shipCity" TEXT NOT NULL,
    "shipArea" TEXT NOT NULL,
    "shipLine1" TEXT NOT NULL,
    "shipLandmark" TEXT,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "fulfilmentStatus" "FulfilmentStatus" NOT NULL DEFAULT 'UNFULFILLED',
    "paymentMethod" "PaymentMethod" NOT NULL,
    "subtotalPaisa" INTEGER NOT NULL,
    "shippingPaisa" INTEGER NOT NULL,
    "discountPaisa" INTEGER NOT NULL DEFAULT 0,
    "totalPaisa" INTEGER NOT NULL,
    "couponId" UUID,
    "giftWrap" BOOLEAN NOT NULL DEFAULT false,
    "customerNote" TEXT,
    "placedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "shipmentId" UUID,
    "title" TEXT NOT NULL,
    "formatLabel" TEXT NOT NULL,
    "isbn13" CHAR(13),
    "unitPricePaisa" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotalPaisa" INTEGER NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT,
    "actorUserId" UUID,
    "data" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'PENDING',
    "amountPaisa" INTEGER NOT NULL,
    "providerRef" TEXT,
    "rawPayload" JSONB,
    "receiptPath" TEXT,
    "verifiedByUserId" UUID,
    "verifiedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "courier" TEXT NOT NULL,
    "trackingNo" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'BOOKED',
    "codAmountPaisa" INTEGER NOT NULL DEFAULT 0,
    "bookedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShippingZone" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "firstKgPaisa" INTEGER NOT NULL,
    "extraKgPaisa" INTEGER NOT NULL,
    "freeOverPaisa" INTEGER,
    "codAllowed" BOOLEAN NOT NULL DEFAULT true,
    "etaMinDays" INTEGER NOT NULL,
    "etaMaxDays" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ShippingZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "CouponKind" NOT NULL,
    "percentOff" INTEGER,
    "amountOffPaisa" INTEGER,
    "minOrderPaisa" INTEGER NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMPTZ(3),
    "endsAt" TIMESTAMPTZ(3),
    "usageLimit" INTEGER,
    "perCustomerLimit" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Work_slug_key" ON "Work"("slug");

-- CreateIndex
CREATE INDEX "Work_originalWorkId_idx" ON "Work"("originalWorkId");

-- CreateIndex
CREATE UNIQUE INDEX "Edition_isbn13_key" ON "Edition"("isbn13");

-- CreateIndex
CREATE INDEX "Edition_workId_idx" ON "Edition"("workId");

-- CreateIndex
CREATE INDEX "Edition_publisherId_idx" ON "Edition"("publisherId");

-- CreateIndex
CREATE UNIQUE INDEX "Contributor_slug_key" ON "Contributor"("slug");

-- CreateIndex
CREATE INDEX "WorkContributor_contributorId_idx" ON "WorkContributor"("contributorId");

-- CreateIndex
CREATE INDEX "EditionContributor_contributorId_idx" ON "EditionContributor"("contributorId");

-- CreateIndex
CREATE UNIQUE INDEX "Publisher_slug_key" ON "Publisher"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Series_slug_key" ON "Series"("slug");

-- CreateIndex
CREATE INDEX "SeriesWork_workId_idx" ON "SeriesWork"("workId");

-- CreateIndex
CREATE UNIQUE INDEX "SeriesWork_seriesId_position_key" ON "SeriesWork"("seriesId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Category_path_key" ON "Category"("path");

-- CreateIndex
CREATE INDEX "Category_parentId_idx" ON "Category"("parentId");

-- CreateIndex
CREATE INDEX "WorkCategory_categoryId_idx" ON "WorkCategory"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Address_userId_idx" ON "Address"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_number_key" ON "Order"("number");

-- CreateIndex
CREATE INDEX "Order_status_placedAt_idx" ON "Order"("status", "placedAt");

-- CreateIndex
CREATE INDEX "Order_userId_idx" ON "Order"("userId");

-- CreateIndex
CREATE INDEX "Order_phone_idx" ON "Order"("phone");

-- CreateIndex
CREATE INDEX "Order_couponId_idx" ON "Order"("couponId");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE INDEX "OrderItem_editionId_idx" ON "OrderItem"("editionId");

-- CreateIndex
CREATE INDEX "OrderItem_shipmentId_idx" ON "OrderItem"("shipmentId");

-- CreateIndex
CREATE INDEX "OrderEvent_orderId_createdAt_idx" ON "OrderEvent"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_orderId_idx" ON "Payment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_method_providerRef_key" ON "Payment"("method", "providerRef");

-- CreateIndex
CREATE INDEX "Shipment_orderId_idx" ON "Shipment"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_courier_trackingNo_key" ON "Shipment"("courier", "trackingNo");

-- CreateIndex
CREATE UNIQUE INDEX "ShippingZone_name_key" ON "ShippingZone"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");

-- AddForeignKey
ALTER TABLE "Work" ADD CONSTRAINT "Work_originalWorkId_fkey" FOREIGN KEY ("originalWorkId") REFERENCES "Work"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Edition" ADD CONSTRAINT "Edition_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Edition" ADD CONSTRAINT "Edition_publisherId_fkey" FOREIGN KEY ("publisherId") REFERENCES "Publisher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkContributor" ADD CONSTRAINT "WorkContributor_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkContributor" ADD CONSTRAINT "WorkContributor_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "Contributor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditionContributor" ADD CONSTRAINT "EditionContributor_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "Edition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditionContributor" ADD CONSTRAINT "EditionContributor_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "Contributor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeriesWork" ADD CONSTRAINT "SeriesWork_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeriesWork" ADD CONSTRAINT "SeriesWork_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkCategory" ADD CONSTRAINT "WorkCategory_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkCategory" ADD CONSTRAINT "WorkCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Address" ADD CONSTRAINT "Address_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "Edition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Rules Prisma can't express. Covered by packages/db/test/schema.test.ts ───

-- Order numbers start at 10001 (shown as RP-10001).
ALTER SEQUENCE "Order_number_seq" RESTART WITH 10001;

-- Catalog
ALTER TABLE "Work"
  ADD CONSTRAINT "Work_not_its_own_original" CHECK ("originalWorkId" IS NULL OR "originalWorkId" <> "id");

ALTER TABLE "Edition"
  ADD CONSTRAINT "Edition_price_check" CHECK ("pricePaisa" >= 0),
  ADD CONSTRAINT "Edition_sale_price_check" CHECK ("salePricePaisa" IS NULL OR ("salePricePaisa" >= 0 AND "salePricePaisa" < "pricePaisa")),
  ADD CONSTRAINT "Edition_stock_check" CHECK ("stockQty" >= 0),
  ADD CONSTRAINT "Edition_isbn13_check" CHECK ("isbn13" IS NULL OR "isbn13" ~ '^97[89][0-9]{10}$'),
  ADD CONSTRAINT "Edition_measures_check" CHECK (
    coalesce("pages", 1) > 0 AND coalesce("widthMm", 1) > 0 AND coalesce("heightMm", 1) > 0 AND coalesce("weightGrams", 1) > 0
  ),
  ADD CONSTRAINT "Edition_eta_check" CHECK ("etaDays" IS NULL OR "etaDays" >= 0);
CREATE UNIQUE INDEX "Edition_one_default_per_work" ON "Edition" ("workId") WHERE "isDefault";

ALTER TABLE "Category"
  ADD CONSTRAINT "Category_depth_check" CHECK ("depth" >= 0 AND (("parentId" IS NULL) = ("depth" = 0)));
CREATE UNIQUE INDEX "WorkCategory_one_primary_per_work" ON "WorkCategory" ("workId") WHERE "isPrimary";

ALTER TABLE "SeriesWork" ADD CONSTRAINT "SeriesWork_position_check" CHECK ("position" > 0);

-- Customers: phones are stored normalized, as from normalizePakistaniMobile() in @rp/shared.
ALTER TABLE "User" ADD CONSTRAINT "User_phone_check" CHECK ("phone" IS NULL OR "phone" ~ '^\+923[0-9]{9}$');

-- Orders
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_phone_check" CHECK ("phone" ~ '^\+923[0-9]{9}$'),
  ADD CONSTRAINT "Order_amounts_check" CHECK ("subtotalPaisa" >= 0 AND "shippingPaisa" >= 0 AND "discountPaisa" >= 0 AND "totalPaisa" >= 0),
  ADD CONSTRAINT "Order_total_check" CHECK ("totalPaisa" = "subtotalPaisa" + "shippingPaisa" - "discountPaisa");

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "OrderItem_price_check" CHECK ("unitPricePaisa" >= 0),
  ADD CONSTRAINT "OrderItem_line_total_check" CHECK ("lineTotalPaisa" = "unitPricePaisa" * "quantity"),
  ADD CONSTRAINT "OrderItem_isbn13_check" CHECK ("isbn13" IS NULL OR "isbn13" ~ '^97[89][0-9]{10}$');

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_check" CHECK ("amountPaisa" > 0);
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_cod_check" CHECK ("codAmountPaisa" >= 0);

-- Delivery and discounts
ALTER TABLE "ShippingZone"
  ADD CONSTRAINT "ShippingZone_fees_check" CHECK ("firstKgPaisa" >= 0 AND "extraKgPaisa" >= 0 AND ("freeOverPaisa" IS NULL OR "freeOverPaisa" >= 0)),
  ADD CONSTRAINT "ShippingZone_eta_check" CHECK ("etaMinDays" >= 0 AND "etaMinDays" <= "etaMaxDays");

ALTER TABLE "Coupon"
  ADD CONSTRAINT "Coupon_code_check" CHECK ("code" <> '' AND "code" = upper("code")),
  ADD CONSTRAINT "Coupon_kind_check" CHECK (
    -- IS NOT NULL matters: a CHECK that evaluates to NULL passes.
    ("kind" = 'PERCENT' AND "percentOff" IS NOT NULL AND "percentOff" BETWEEN 1 AND 100 AND "amountOffPaisa" IS NULL) OR
    ("kind" = 'FIXED' AND "amountOffPaisa" IS NOT NULL AND "amountOffPaisa" > 0 AND "percentOff" IS NULL) OR
    ("kind" = 'FREE_DELIVERY' AND "percentOff" IS NULL AND "amountOffPaisa" IS NULL)
  ),
  ADD CONSTRAINT "Coupon_limits_check" CHECK (
    "minOrderPaisa" >= 0 AND "usedCount" >= 0 AND coalesce("usageLimit", 1) > 0 AND coalesce("perCustomerLimit", 1) > 0
    AND ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" < "endsAt")
  );

-- Row-level security on every table, with no policies. Browsers never use Supabase's Data API; the API
-- connects through Prisma as the table owner, which RLS doesn't restrict. New tables need the same line
-- in their migration (a test fails otherwise).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
