-- The shop's accounts for bank transfer, set by staff and shown to customers who pay that way.

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" UUID NOT NULL,
    "accountTitle" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "iban" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- Row-level security with no policies, like every table.
ALTER TABLE "BankAccount" ENABLE ROW LEVEL SECURITY;
