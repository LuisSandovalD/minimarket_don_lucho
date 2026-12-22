-- Independent collection schedule and due dates; existing customers, sales and balances are not modified.
CREATE TYPE "CreditCollectionFrequency" AS ENUM ('SEMIMONTHLY', 'MONTH_END');

CREATE TABLE "CreditCollectionPlan" (
    "customerId" TEXT NOT NULL,
    "frequency" "CreditCollectionFrequency" NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CreditCollectionPlan_pkey" PRIMARY KEY ("customerId")
);

CREATE TABLE "CreditCollectionDue" (
    "saleId" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    CONSTRAINT "CreditCollectionDue_pkey" PRIMARY KEY ("saleId")
);

CREATE INDEX "CreditCollectionDue_dueDate_idx" ON "CreditCollectionDue"("dueDate");
ALTER TABLE "CreditCollectionPlan" ADD CONSTRAINT "CreditCollectionPlan_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditCollectionDue" ADD CONSTRAINT "CreditCollectionDue_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
