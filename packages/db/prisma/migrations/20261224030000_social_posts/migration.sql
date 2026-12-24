-- CreateTable
CREATE TABLE "SocialPost" (
    "id" UUID NOT NULL,
    "imagePath" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SocialPost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SocialPost_position_idx" ON "SocialPost"("position");

-- Hand-written: a stored picture, an https link, a short label, and no Data API access (RLS on, no policies).
ALTER TABLE "SocialPost"
  ADD CONSTRAINT "SocialPost_imagePath_check" CHECK ("imagePath" ~ '^social/[0-9a-f]{16}\.(jpg|png|webp)$'),
  ADD CONSTRAINT "SocialPost_url_check" CHECK ("url" ~ '^https://\S+$' AND char_length("url") <= 500),
  ADD CONSTRAINT "SocialPost_label_check" CHECK (char_length("label") BETWEEN 1 AND 80),
  ADD CONSTRAINT "SocialPost_position_check" CHECK ("position" >= 0);
ALTER TABLE "SocialPost" ENABLE ROW LEVEL SECURITY;
