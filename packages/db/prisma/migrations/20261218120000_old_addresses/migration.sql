-- Earlier addresses of people and categories, so pages staff rename or move redirect instead of breaking.

-- CreateTable
CREATE TABLE "ContributorSlug" (
    "slug" TEXT NOT NULL,
    "contributorId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContributorSlug_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "CategoryPath" (
    "path" TEXT NOT NULL,
    "categoryId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CategoryPath_pkey" PRIMARY KEY ("path")
);

-- CreateIndex
CREATE INDEX "ContributorSlug_contributorId_idx" ON "ContributorSlug"("contributorId");

-- CreateIndex
CREATE INDEX "CategoryPath_categoryId_idx" ON "CategoryPath"("categoryId");

-- AddForeignKey
ALTER TABLE "ContributorSlug" ADD CONSTRAINT "ContributorSlug_contributorId_fkey" FOREIGN KEY ("contributorId") REFERENCES "Contributor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CategoryPath" ADD CONSTRAINT "CategoryPath_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security with no policies, like every table.
ALTER TABLE "ContributorSlug" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CategoryPath" ENABLE ROW LEVEL SECURITY;
