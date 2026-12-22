import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requirePermission } from "@/lib/auth";
import { apiError } from "@/lib/http";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { desktopMode } from "@/lib/private-access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!desktopMode()) return new Response(null, { status: 404 });
  let folder: string | undefined;
  try {
    const actor = await requirePermission("settings.update");
    if (!actor.roles.includes("ADMINISTRADOR")) throw new AppError("FORBIDDEN", "Solo un administrador puede exportar la base completa.", 403);
    if (!process.env.MDL_PG_DUMP || !process.env.DATABASE_URL) throw new AppError("BACKUP_UNAVAILABLE","Herramienta local de respaldo no disponible.",503);
    const db = new URL(process.env.DATABASE_URL);
    if (db.protocol !== "postgresql:" || db.hostname !== "127.0.0.1") throw new AppError("BACKUP_UNAVAILABLE", "La base debe ser local.", 503);
    folder = await mkdtemp(join(tmpdir(),"mdl-backup-"));
    const target = join(folder,"database.dump");
    await promisify(execFile)(process.env.MDL_PG_DUMP,["-Fc","--no-owner","--no-acl","-f",target],{env:{...process.env,PGHOST:db.hostname,PGPORT:db.port,PGUSER:decodeURIComponent(db.username),PGPASSWORD:decodeURIComponent(db.password),PGDATABASE:db.pathname.slice(1)},windowsHide:true,timeout:300000});
    const data = await readFile(target);
    await audit({userId:actor.id,action:"EXPORT",module:"settings",resource:"Backup"});
    return new Response(new Uint8Array(data),{headers:{"Content-Type":"application/octet-stream","Content-Disposition":`attachment; filename="minimarket-${new Date().toISOString().slice(0,10)}.dump"`,"Cache-Control":"private, no-store"}});
  } catch(error) { return apiError(error); }
  finally { if (folder) await rm(folder,{recursive:true,force:true}).catch(()=>{}); }
}
