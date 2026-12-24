-- AlterTable
ALTER TABLE "Edition" ADD COLUMN     "videoUrl" TEXT;

-- CreateTable
CREATE TABLE "SamplePage" (
    "id" UUID NOT NULL,
    "editionId" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "caption" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SamplePage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SamplePage_editionId_position_idx" ON "SamplePage"("editionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "SamplePage_editionId_path_key" ON "SamplePage"("editionId", "path");

-- AddForeignKey
ALTER TABLE "SamplePage" ADD CONSTRAINT "SamplePage_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "Edition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written: the video link as the API keeps it, sensible pages, and no Data API access (RLS on, no policies).
ALTER TABLE "Edition" ADD CONSTRAINT "Edition_videoUrl_check" CHECK (
  "videoUrl" ~ '^https://www\.youtube\.com/(watch\?v=|shorts/)[A-Za-z0-9_-]{11}$'
);
ALTER TABLE "SamplePage"
  ADD CONSTRAINT "SamplePage_position_check" CHECK ("position" >= 0),
  ADD CONSTRAINT "SamplePage_path_check" CHECK ("path" <> ''),
  ADD CONSTRAINT "SamplePage_caption_check" CHECK (char_length("caption") BETWEEN 1 AND 60);
ALTER TABLE "SamplePage" ENABLE ROW LEVEL SECURITY;
