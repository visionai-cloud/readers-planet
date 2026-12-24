-- Suppliers (staff only): where the shop buys an edition's copies. A publisher can be one (Supplier.publisherId), and a
-- new edition names one. Authors get a short line under their name (Contributor.tagline); their photo column exists.

-- AlterTable
ALTER TABLE "Contributor" ADD COLUMN     "tagline" TEXT;

-- AlterTable
ALTER TABLE "Edition" ADD COLUMN     "supplierId" UUID;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "publisherId" UUID,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "city" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_publisherId_key" ON "Supplier"("publisherId");

-- CreateIndex
CREATE INDEX "Edition_supplierId_idx" ON "Edition"("supplierId");

-- AddForeignKey
ALTER TABLE "Edition" ADD CONSTRAINT "Edition_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_publisherId_fkey" FOREIGN KEY ("publisherId") REFERENCES "Publisher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand-written (Prisma can't express these; it leaves them alone).
-- One supplier per name, whatever its case: imports and the editor find suppliers by name.
CREATE UNIQUE INDEX "Supplier_name_lower_key" ON "Supplier" (lower("name"));
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_name_check" CHECK (btrim("name") <> '');

-- Staff data: the Data API exposes nothing (no policies), as for every table.
ALTER TABLE "Supplier" ENABLE ROW LEVEL SECURITY;
