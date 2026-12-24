-- CreateTable
CREATE TABLE "ContributorDistinct" (
    "aId" UUID NOT NULL,
    "bId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContributorDistinct_pkey" PRIMARY KEY ("aId","bId")
);

-- CreateIndex
CREATE INDEX "ContributorDistinct_bId_idx" ON "ContributorDistinct"("bId");

-- AddForeignKey
ALTER TABLE "ContributorDistinct" ADD CONSTRAINT "ContributorDistinct_aId_fkey" FOREIGN KEY ("aId") REFERENCES "Contributor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContributorDistinct" ADD CONSTRAINT "ContributorDistinct_bId_fkey" FOREIGN KEY ("bId") REFERENCES "Contributor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: each pair once, in id order; and no Data API access (RLS on, no policies).
ALTER TABLE "ContributorDistinct" ADD CONSTRAINT "ContributorDistinct_order_check" CHECK ("aId" < "bId");
ALTER TABLE "ContributorDistinct" ENABLE ROW LEVEL SECURITY;
