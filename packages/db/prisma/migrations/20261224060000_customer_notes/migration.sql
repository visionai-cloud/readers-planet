-- CreateTable
CREATE TABLE "CustomerNote" (
    "phone" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "updatedById" UUID,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CustomerNote_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE INDEX "CustomerNote_updatedById_idx" ON "CustomerNote"("updatedById");

-- AddForeignKey
ALTER TABLE "CustomerNote" ADD CONSTRAINT "CustomerNote_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Hand-written: a phone number as orders keep it, a note of sensible length, and no Data API access (RLS on).
ALTER TABLE "CustomerNote"
  ADD CONSTRAINT "CustomerNote_phone_check" CHECK ("phone" ~ '^\+923[0-9]{9}$'),
  ADD CONSTRAINT "CustomerNote_note_check" CHECK (char_length("note") BETWEEN 1 AND 1000);
ALTER TABLE "CustomerNote" ENABLE ROW LEVEL SECURITY;
