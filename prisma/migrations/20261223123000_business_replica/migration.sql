CREATE TABLE "BusinessReplicaState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "deviceId" TEXT NOT NULL,
  "base" JSONB,
  "pending" JSONB,
  "lastSyncAt" TIMESTAMP(3),
  "lastError" TEXT,
  "conflictCount" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "BusinessReplicaReceipt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "deviceId" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "revision" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "BusinessReplicaReceipt_deviceId_createdAt_idx" ON "BusinessReplicaReceipt"("deviceId", "createdAt");

-- Dedicated business-replication permission; never grant it to ordinary staff.
INSERT INTO "Permission" ("id","key","module","description")
VALUES (gen_random_uuid()::text,'sync.replica.manage','sync','Conciliar los datos comerciales de dispositivos autorizados')
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "RolePermission" ("roleId","permissionId")
SELECT r."id", p."id" FROM "Role" r CROSS JOIN "Permission" p
WHERE r."name" = 'ADMINISTRADOR' AND r."system" = true AND p."key" = 'sync.replica.manage'
ON CONFLICT ("roleId","permissionId") DO NOTHING;

-- The business rows are applied in a single transaction. Defer only their
-- foreign keys; unique constraints remain enforced and cause a full rollback.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname, rel.relname
    FROM pg_constraint con JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    WHERE ns.nspname = current_schema() AND con.contype = 'f'
      AND rel.relname = ANY(ARRAY[
      'ProductCategory','Brand','UnitOfMeasure','Supplier','Customer','CustomerCredit',
      'Product','ProductBarcode','ProductUnitConversion','ProductPriceHistory','ProductBatch',
      'Purchase','PurchaseItem','InventoryMovement','StockCount','StockCountItem','CreditMovement',
      'CreditPayment','Sale','SaleItem','SalePayment','SaleRefund','SaleRefundItem',
      'CashRegister','CashSession','CashMovement','ExpenseCategory','Expense','Promotion',
      'PromotionProduct','ImportJob','ImportError','AuditLog','CreditPaymentAllocation',
      'SaleBatchAllocation','CreditCollectionPlan','CreditCollectionDue'
      ])
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE', c.relname, c.conname);
  END LOOP;
END $$;

-- Suppressed replica application must preserve the incoming version.
CREATE OR REPLACE FUNCTION "mdl_increment_sync_version"()
RETURNS trigger AS $$
BEGIN
  IF current_setting('mdl.sync_suppress', true) IS DISTINCT FROM '1' THEN
    NEW."syncVersion" := OLD."syncVersion" + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
