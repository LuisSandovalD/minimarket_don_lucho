'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

function valid(c){
  return c && typeof c==='object' && ['adminDb','appDb','auth','recoveryHash'].every(k=>typeof c[k]==='string' && /^[a-f0-9]{64}$/.test(c[k])) &&
    typeof c.seeded==='boolean' && (c.seeded || (typeof c.initialPassword==='string' && c.initialPassword.length>=12 && typeof c.recoveryKey==='string' && /^[a-f0-9]{64}$/.test(c.recoveryKey)));
}

function createConfigStore({safeStorage,config,data,makeConfig}){
  async function ensureAvailable(){
    if(!await safeStorage.isAsyncEncryptionAvailable())throw Error('El cifrado seguro de Windows no está disponible. Inicia con tu usuario habitual y vuelve a intentar.');
  }
  async function save(c){
    if(!valid(c))throw Error('Configuración local inválida. No se escribieron datos.');
    await ensureAvailable();
    const json=JSON.stringify(c);
    const cipher=await safeStorage.encryptStringAsync(json);
    if(!Buffer.isBuffer(cipher)||cipher.length===0)throw Error('El cifrado seguro no generó datos válidos.');
    const check=await safeStorage.decryptStringAsync(cipher);
    if(check.isTemporarilyUnavailable||check.result!==json)throw Error('No se pudo verificar la configuración cifrada. El archivo anterior se conserva.');
    const tmp=path.join(path.dirname(config),path.basename(config)+'.'+randomUUID()+'.tmp');
    try{
      await fs.writeFile(tmp,cipher,{flag:'wx',mode:0o600});
      await fs.rename(tmp,config);
    }finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
  }
  async function load(){
    await ensureAvailable();
    let cipher;
    try{cipher=await fs.readFile(config);}
    catch(e){if(e.code!=='ENOENT')throw e;}
    if(cipher!==undefined){
      let decrypted;
      try{decrypted=await safeStorage.decryptStringAsync(cipher);}
      catch{throw Error('No se pudo descifrar la configuración local. Usa la misma cuenta de Windows; los datos originales se conservan. Para una prueba vacía, usa --test-profile.');}
      if(decrypted.isTemporarilyUnavailable)throw Error('El cifrado de Windows no está disponible temporalmente. Intenta de nuevo sin cambiar tu perfil.');
      let c;
      try{c=JSON.parse(decrypted.result);}catch{throw Error('Configuración local ilegible. Se conserva el archivo original.');}
      if(!valid(c))throw Error('Configuración local inválida. Se conserva el archivo original.');
      if(decrypted.shouldReEncrypt)await save(c);
      return c;
    }
    let entries=[];
    try{entries=await fs.readdir(data);}
    catch(e){if(e.code!=='ENOENT')throw e;}
    if(entries.length)throw Error('Falta la configuración cifrada de esta base. No se creará otra sobre los datos existentes.');
    const c=makeConfig();await save(c);return c;
  }
  return {load,save};
}
module.exports={createConfigStore};
