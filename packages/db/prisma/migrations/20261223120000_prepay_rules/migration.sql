-- Prepay-only is per phone number, set by itself after 2 refused parcels or by staff (PrepayRule). The column on
-- User was never used.
-- AlterTable
ALTER TABLE "User" DROP COLUMN "requiresPrepayment";

-- CreateTable
CREATE TABLE "PrepayRule" (
    "phone" TEXT NOT NULL,
    "prepayOnly" BOOLEAN NOT NULL,
    "refusedWhenSet" INTEGER NOT NULL,
    "setByUserId" UUID,
    "setAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PrepayRule_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE INDEX "PrepayRule_setByUserId_idx" ON "PrepayRule"("setByUserId");

-- AddForeignKey
ALTER TABLE "PrepayRule" ADD CONSTRAINT "PrepayRule_setByUserId_fkey" FOREIGN KEY ("setByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A Pakistani mobile in E.164, as orders keep it; a count of parcels.
ALTER TABLE "PrepayRule"
  ADD CONSTRAINT "PrepayRule_phone_check" CHECK ("phone" ~ '^\+923[0-9]{9}$'),
  ADD CONSTRAINT "PrepayRule_refused_check" CHECK ("refusedWhenSet" >= 0);

-- Prisma (the API) is the only way in: no Data API access (docs/ARCHITECTURE.md).
ALTER TABLE "PrepayRule" ENABLE ROW LEVEL SECURITY;
