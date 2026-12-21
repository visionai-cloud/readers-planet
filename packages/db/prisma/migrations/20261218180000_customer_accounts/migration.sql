-- CreateTable
CREATE TABLE "WishlistItem" (
    "userId" UUID NOT NULL,
    "workId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("userId","workId")
);

-- CreateIndex
CREATE INDEX "WishlistItem_workId_idx" ON "WishlistItem"("workId");

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A customer has at most one default address (Account › Addresses; checkout starts from it).
CREATE UNIQUE INDEX "Address_one_default_per_user" ON "Address"("userId") WHERE "isDefault";

-- Prisma (the API) is the only way in: no Data API access (docs/ARCHITECTURE.md).
ALTER TABLE "WishlistItem" ENABLE ROW LEVEL SECURITY;
