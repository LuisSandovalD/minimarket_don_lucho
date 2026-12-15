import { randomBytes, createHash } from "node:crypto";
const key = randomBytes(32).toString("base64url");
console.log("Clave privada del navegador (entregar solo al trabajador autorizado): " + key);
console.log("Hash SHA-256 para PRIVATE_DEVICE_HASHES: " + createHash("sha256").update(key).digest("hex"));
