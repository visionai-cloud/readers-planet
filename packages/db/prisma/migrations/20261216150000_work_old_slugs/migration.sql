-- Old web addresses of books, so renamed books keep their links (301 to the current address).

-- CreateTable
CREATE TABLE "WorkSlug" (
    "slug" TEXT NOT NULL,
    "workId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkSlug_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE INDEX "WorkSlug_workId_idx" ON "WorkSlug"("workId");

-- AddForeignKey
ALTER TABLE "WorkSlug" ADD CONSTRAINT "WorkSlug_workId_fkey" FOREIGN KEY ("workId") REFERENCES "Work"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-level security with no policies, like every table.
ALTER TABLE "WorkSlug" ENABLE ROW LEVEL SECURITY;
