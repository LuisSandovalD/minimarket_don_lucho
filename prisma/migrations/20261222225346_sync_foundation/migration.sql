-- CreateEnum
CREATE TYPE "SyncDeviceStatus" AS ENUM ('PENDING', 'AUTHORIZED', 'REVOKED');

-- CreateEnum
CREATE TYPE "SyncPlatform" AS ENUM ('WINDOWS', 'WEB', 'ANDROID', 'IOS', 'IPADOS', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SyncDeviceType" AS ENUM ('DESKTOP', 'LAPTOP', 'PHONE', 'TABLET', 'BROWSER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SyncOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'ACKNOWLEDGED', 'FAILED', 'CONFLICT');

-- CreateEnum
CREATE TYPE "SyncConflictStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- AlterTable
ALTER TABLE "CashMovement" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "CashSession" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "CreditMovement" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "CreditPayment" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "InventoryMovement" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "originDeviceId" TEXT,
ADD COLUMN     "syncVersion" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "SyncDevice" (
    "id" TEXT NOT NULL,
    "installationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" "SyncPlatform" NOT NULL,
    "deviceType" "SyncDeviceType" NOT NULL,
    "userId" TEXT,
    "appVersion" TEXT NOT NULL,
    "protocolVersion" INTEGER NOT NULL DEFAULT 1,
    "status" "SyncDeviceStatus" NOT NULL DEFAULT 'PENDING',
    "authorizedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncDeviceCredential" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncDeviceCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncPairingCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "deviceId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncPairingCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncOperation" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncChange" (
    "sequence" BIGSERIAL NOT NULL,
    "eventId" TEXT NOT NULL,
    "operationId" TEXT,
    "sourceDeviceId" TEXT,
    "userId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityVersion" INTEGER NOT NULL DEFAULT 1,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncChange_pkey" PRIMARY KEY ("sequence")
);

-- CreateTable
CREATE TABLE "SyncOutboxEvent" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "baseVersion" INTEGER,
    "payload" JSONB NOT NULL,
    "status" "SyncOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncOutboxEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncConflict" (
    "id" TEXT NOT NULL,
    "operationId" TEXT,
    "deviceId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "baseVersion" INTEGER,
    "serverVersion" INTEGER,
    "localPayload" JSONB NOT NULL,
    "serverPayload" JSONB,
    "reason" TEXT NOT NULL,
    "status" "SyncConflictStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" JSONB,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncConflict_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncCursor" (
    "deviceId" TEXT NOT NULL,
    "lastPulledSequence" BIGINT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyncCursor_pkey" PRIMARY KEY ("deviceId")
);

-- CreateTable
CREATE TABLE "SyncIdentityMap" (
    "id" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "legacyId" TEXT NOT NULL,
    "globalId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncIdentityMap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SyncDevice_installationId_key" ON "SyncDevice"("installationId");

-- CreateIndex
CREATE INDEX "SyncDevice_status_lastSeenAt_idx" ON "SyncDevice"("status", "lastSeenAt");

-- CreateIndex
CREATE INDEX "SyncDevice_userId_idx" ON "SyncDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SyncDeviceCredential_tokenHash_key" ON "SyncDeviceCredential"("tokenHash");

-- CreateIndex
CREATE INDEX "SyncDeviceCredential_deviceId_expiresAt_idx" ON "SyncDeviceCredential"("deviceId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "SyncPairingCode_codeHash_key" ON "SyncPairingCode"("codeHash");

-- CreateIndex
CREATE INDEX "SyncPairingCode_expiresAt_usedAt_idx" ON "SyncPairingCode"("expiresAt", "usedAt");

-- CreateIndex
CREATE UNIQUE INDEX "SyncOperation_operationId_key" ON "SyncOperation"("operationId");

-- CreateIndex
CREATE INDEX "SyncOperation_deviceId_createdAt_idx" ON "SyncOperation"("deviceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SyncChange_eventId_key" ON "SyncChange"("eventId");

-- CreateIndex
CREATE INDEX "SyncChange_entityType_entityId_sequence_idx" ON "SyncChange"("entityType", "entityId", "sequence");

-- CreateIndex
CREATE INDEX "SyncChange_sourceDeviceId_sequence_idx" ON "SyncChange"("sourceDeviceId", "sequence");

-- CreateIndex
CREATE INDEX "SyncChange_operationId_idx" ON "SyncChange"("operationId");

-- CreateIndex
CREATE UNIQUE INDEX "SyncOutboxEvent_operationId_key" ON "SyncOutboxEvent"("operationId");

-- CreateIndex
CREATE INDEX "SyncOutboxEvent_deviceId_status_nextAttemptAt_idx" ON "SyncOutboxEvent"("deviceId", "status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "SyncConflict_status_createdAt_idx" ON "SyncConflict"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SyncConflict_deviceId_status_idx" ON "SyncConflict"("deviceId", "status");

-- CreateIndex
CREATE INDEX "SyncConflict_entityType_entityId_idx" ON "SyncConflict"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "SyncIdentityMap_entityType_globalId_idx" ON "SyncIdentityMap"("entityType", "globalId");

-- CreateIndex
CREATE UNIQUE INDEX "SyncIdentityMap_deviceId_entityType_legacyId_key" ON "SyncIdentityMap"("deviceId", "entityType", "legacyId");

-- AddForeignKey
ALTER TABLE "SyncDevice" ADD CONSTRAINT "SyncDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncDeviceCredential" ADD CONSTRAINT "SyncDeviceCredential_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncPairingCode" ADD CONSTRAINT "SyncPairingCode_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncPairingCode" ADD CONSTRAINT "SyncPairingCode_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncOperation" ADD CONSTRAINT "SyncOperation_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncChange" ADD CONSTRAINT "SyncChange_sourceDeviceId_fkey" FOREIGN KEY ("sourceDeviceId") REFERENCES "SyncDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncOutboxEvent" ADD CONSTRAINT "SyncOutboxEvent_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncConflict" ADD CONSTRAINT "SyncConflict_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncCursor" ADD CONSTRAINT "SyncCursor_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyncIdentityMap" ADD CONSTRAINT "SyncIdentityMap_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "SyncDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Versions are server-authoritative. A caller cannot silently keep the same
-- version after changing a mutable row.
CREATE OR REPLACE FUNCTION "mdl_increment_sync_version"()
RETURNS trigger AS $$
BEGIN
  NEW."syncVersion" := OLD."syncVersion" + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- The change log is written by the same database transaction as the business
-- row. SET LOCAL mdl.sync_suppress = '1' is reserved for applying a cloud
-- change to a local replica and prevents replication loops.
CREATE OR REPLACE FUNCTION "mdl_capture_sync_change"()
RETURNS trigger AS $$
DECLARE
  row_data jsonb;
  row_id text;
  row_version integer;
  configured_device text;
  valid_device text;
BEGIN
  IF current_setting('mdl.sync_suppress', true) = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  row_id := row_data ->> 'id';
  row_version := COALESCE((row_data ->> 'syncVersion')::integer, 1);
  configured_device := COALESCE(NULLIF(current_setting('mdl.device_id', true), ''), row_data ->> 'originDeviceId');
  SELECT "id" INTO valid_device FROM "SyncDevice" WHERE "id" = configured_device;

  INSERT INTO "SyncChange" (
    "sequence", "eventId", "operationId", "sourceDeviceId", "userId",
    "entityType", "entityId", "action", "entityVersion", "payload", "createdAt"
  ) VALUES (
    nextval(pg_get_serial_sequence('"SyncChange"', 'sequence')),
    gen_random_uuid()::text,
    NULLIF(current_setting('mdl.operation_id', true), ''),
    valid_device,
    NULLIF(current_setting('mdl.user_id', true), ''),
    TG_TABLE_NAME,
    row_id,
    TG_OP,
    row_version,
    row_data,
    CURRENT_TIMESTAMP
  );
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'Product', 'Supplier', 'Purchase', 'InventoryMovement', 'Customer',
    'CreditMovement', 'CreditPayment', 'Sale', 'CashSession', 'CashMovement'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION "mdl_increment_sync_version"()', 'mdl_sync_version_' || table_name, table_name);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION "mdl_capture_sync_change"()', 'mdl_sync_change_' || table_name, table_name);
  END LOOP;
END;
$$;
