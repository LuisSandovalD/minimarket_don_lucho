-- Keep existing installations aligned with the administrator permissions in seed.ts.
-- This migration does not modify business data or grant the permission to other roles.
INSERT INTO "Permission" ("id", "key", "module", "description")
VALUES (gen_random_uuid()::text, 'sync.devices.manage', 'sync', 'Administrar la vinculación de dispositivos')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" AS r
CROSS JOIN "Permission" AS p
WHERE r."name" = 'ADMINISTRADOR' AND r."system" = true
  AND p."key" = 'sync.devices.manage'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
