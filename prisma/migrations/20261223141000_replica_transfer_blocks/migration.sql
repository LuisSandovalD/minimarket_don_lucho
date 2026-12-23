CREATE TABLE "BusinessReplicaTransfer" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "deviceId" TEXT NOT NULL,
  "direction" TEXT NOT NULL CHECK ("direction" IN ('DOWNLOAD', 'UPLOAD')),
  "size" INTEGER NOT NULL CHECK ("size" > 0 AND "size" <= 101711872),
  "hash" TEXT NOT NULL,
  "chunks" INTEGER NOT NULL CHECK ("chunks" > 0),
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "BusinessReplicaTransfer_deviceId_direction_key" ON "BusinessReplicaTransfer"("deviceId", "direction");
CREATE INDEX "BusinessReplicaTransfer_expiresAt_idx" ON "BusinessReplicaTransfer"("expiresAt");
CREATE TABLE "BusinessReplicaChunk" (
  "transferId" TEXT NOT NULL,
  "index" INTEGER NOT NULL CHECK ("index" >= 0),
  "data" BYTEA NOT NULL CHECK (octet_length("data") BETWEEN 1 AND 524288),
  PRIMARY KEY ("transferId", "index"),
  CONSTRAINT "BusinessReplicaChunk_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "BusinessReplicaTransfer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
