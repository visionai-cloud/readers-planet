-- AlterTable
ALTER TABLE "PrintJob" ADD COLUMN     "userId" UUID;

-- CreateIndex
CREATE INDEX "PrintJob_userId_number_idx" ON "PrintJob"("userId", "number");

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

