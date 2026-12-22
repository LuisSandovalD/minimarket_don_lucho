'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

const {secret,digest}=require('./security.cjs');
const hex64=v=>typeof v==='string' && /^[a-f0-9]{64}$/.test(v);
const legacyOwner='administrador@minimarket.local';
function validName(v){return typeof v==='string' && v.length>=2 && v.length<=120 && /^[\p{L}\p{M} .’'-]+$/u.test(v) && /\p{L}/u.test(v);}
function validEmail(v){return typeof v==='string' && v.length<=254 && /^(?!\.)(?!.*\.\.)[a-z0-9_+'\-.]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i.test(v);}
function validPassword(v){return typeof v==='string' && v.length>=12 && v.length<=128 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v) && /[^A-Za-z0-9]/.test(v) && !/[\x00-\x1f\x7f]/.test(v);}
function valid(c){
  if(!c || typeof c!=='object' || !['adminDb','appDb','auth','recoveryHash'].every(k=>hex64(c[k])) || typeof c.seeded!=='boolean')return false;
  if(c.backupKey!==undefined&&!hex64(c.backupKey))return false;
  if(c.setupPending===true)return !c.seeded && !('initialPassword' in c) && !('adminEmail' in c) && !('adminName' in c) && hex64(c.recoveryKey) && digest(c.recoveryKey)===c.recoveryHash;
  if(c.setupPending!==undefined)return false;
  if('adminEmail' in c || 'adminName' in c){
    if(!validEmail(c.adminEmail)||c.adminEmail!==c.adminEmail.toLowerCase()||!validName(c.adminName))return false;
    return c.seeded ? !('initialPassword' in c) && !('recoveryKey' in c) : validPassword(c.initialPassword) && hex64(c.recoveryKey) && digest(c.recoveryKey)===c.recoveryHash;
  }
  // Legacy profiles keep the original owner and are never automatically reset.
  return c.seeded || (typeof c.initialPassword==='string' && c.initialPassword.length>=12 && hex64(c.recoveryKey));
}
function newPendingConfig(){
  const recoveryKey=secret();
  return {adminDb:secret(),appDb:secret(),auth:secret(),backupKey:secret(),recoveryKey,recoveryHash:digest(recoveryKey),seeded:false,setupPending:true};
}
function completeSetup(c,input){
  if(!valid(c)||c.setupPending!==true)throw Error('La configuración inicial ya se realizó.');
  if(!input || typeof input!=='object')throw Error('Completa tus datos.');
  const name=typeof input.name==='string'?input.name.trim().replace(/ +/g,' '):'';
  const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
  const {password,confirmation,savedRecovery}=input;
  if(!validName(name))throw Error('Introduce un nombre válido de 2 a 120 caracteres.');
  if(!validEmail(email))throw Error('Introduce un correo electrónico válido.');
  if(!validPassword(password))throw Error('Usa de 12 a 128 caracteres, con mayúscula, minúscula, número y símbolo, sin caracteres de control.');
  if(password!==confirmation)throw Error('Las contraseñas no coinciden.');
  if(savedRecovery!==true)throw Error('Confirma que guardaste la clave de recuperación.');
  const next={...c,adminName:name,adminEmail:email,initialPassword:password};
  delete next.setupPending;
  return next;
}
function ownerOf(c){return c.adminEmail || legacyOwner;}
function finishSetup(c){
  if(!valid(c)||c.seeded||c.setupPending)throw Error('La inicialización aún no está completa.');
  const next={...c,seeded:true};delete next.initialPassword;delete next.recoveryKey;
  return next;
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
      catch{throw Error('No se pudo descifrar la configuración local anterior. Los datos originales se conservan. Inicia con la misma cuenta de Windows; si es una instalación de prueba sin datos reales, respalda el perfil antes de crear uno nuevo.');}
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
module.exports={createConfigStore,newPendingConfig,completeSetup,finishSetup,ownerOf};
