import fs from "node:fs";
import crypto from "node:crypto";

const [input, output, keyHex] = process.argv.slice(2);
if (!input || !output || !keyHex || !/^[a-f0-9]{64}$/i.test(keyHex)) {
  throw new Error("Uso: node scripts/decrypt-backup.mjs <archivo.mdlbackup> <salida.dump> <clave-hex>");
}
const data = fs.readFileSync(input);
const magic = Buffer.from("MDL-BACKUP-GCM1\0", "latin1");
if (data.subarray(0, magic.length).compare(magic) !== 0) throw new Error("Formato de respaldo no reconocido.");
const iv = data.subarray(magic.length, magic.length + 12);
const tag = data.subarray(magic.length + 12, magic.length + 28);
const ciphertext = data.subarray(magic.length + 28);
const decipher = crypto.createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
decipher.setAuthTag(tag);
fs.writeFileSync(output, Buffer.concat([decipher.update(ciphertext), decipher.final()]));
console.log("Respaldo descifrado y autenticado.");
