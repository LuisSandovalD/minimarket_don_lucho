'use strict';
const {spawn}=require('node:child_process');
const path=require('node:path');
const {TextDecoder}=require('node:util');

const prefix=Buffer.from('MDL-DPAPI-1\0','ascii');
const limit=256*1024;
const decode=new TextDecoder('utf-8',{fatal:true});

// Fixed PowerShell code only. Configuration data is sent privately over stdin,
// never in command-line arguments, environment variables, logs or temporary files.
function invokeDpapi(operation,input){
  if(process.platform!=='win32')return Promise.reject(Error('El cifrado DPAPI requiere Windows.'));
  if(!Buffer.isBuffer(input)||!input.length||input.length>limit)return Promise.reject(Error('Datos de cifrado inválidos.'));
  const method=operation==='protect'?'Protect':operation==='unprotect'?'Unprotect':null;
  if(!method)return Promise.reject(Error('Operación de cifrado inválida.'));
  const powershell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=[
    "$ErrorActionPreference = 'Stop'",
    "try {",
    "Add-Type -AssemblyName System.Security",
    "[byte[]]$inputBytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())",
    "[byte[]]$outputBytes = [System.Security.Cryptography.ProtectedData]::"+method+"($inputBytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)",
    "[Console]::Out.Write([Convert]::ToBase64String($outputBytes))",
    "} catch { exit 1 }"
  ].join('\n');
  const encoded=Buffer.from(script,'utf16le').toString('base64');
  return new Promise((resolve,reject)=>{
    const child=spawn(powershell,['-NoLogo','-NoProfile','-NonInteractive','-EncodedCommand',encoded],{windowsHide:true,stdio:['pipe','pipe','ignore']});
    const chunks=[];let bytes=0,settled=false;
    const timer=setTimeout(()=>fail(),30000);
    const fail=()=>{if(settled)return;settled=true;clearTimeout(timer);child.kill();reject(Error('No se pudo completar el cifrado DPAPI de Windows.'));};
    child.on('error',fail);
    child.stdin.on('error',fail);
    child.stdout.on('error',fail);
    child.stdout.on('data',part=>{bytes+=part.length;if(bytes>limit*2){fail();return;}chunks.push(part);});
    child.on('close',code=>{
      if(settled)return;
      if(code!==0){fail();return;}
      const encodedResult=Buffer.concat(chunks).toString('ascii').trim();
      if(!encodedResult||!(/^[A-Za-z0-9+/]+={0,2}$/).test(encodedResult)||encodedResult.length%4!==0){fail();return;}
      const result=Buffer.from(encodedResult,'base64');
      if(!result.length||result.length>limit||result.toString('base64')!==encodedResult){fail();return;}
      settled=true;clearTimeout(timer);resolve(result);
    });
    child.stdin.end(input.toString('base64'));
  });
}

function withDeadline(task,ms=20000){
  let timer;
  return Promise.race([Promise.resolve().then(task),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Cifrado anterior no disponible.')),ms);})]).finally(()=>clearTimeout(timer));
}

function createWindowsCrypto({legacySafeStorage,run=invokeDpapi}={}){
  return {
    // Successful DPAPI encryption plus verification is required before the store writes anything.
    isAsyncEncryptionAvailable:async()=>true,
    async encryptStringAsync(value){
      const encrypted=await run('protect',Buffer.from(value,'utf8'));
      if(!Buffer.isBuffer(encrypted)||!encrypted.length)throw Error('DPAPI no devolvió datos.');
      return Buffer.concat([prefix,encrypted]);
    },
    async decryptStringAsync(value){
      if(!Buffer.isBuffer(value)||!value.length||value.length>limit)throw Error('Configuración cifrada inválida.');
      if(value.subarray(0,prefix.length).equals(prefix)){
        const clear=await run('unprotect',value.subarray(prefix.length));
        if(!Buffer.isBuffer(clear)||!clear.length)throw Error('DPAPI no devolvió datos.');
        return {result:decode.decode(clear),shouldReEncrypt:false};
      }
      // Legacy Electron profiles are migrated only after successful decryption.
      // A failed legacy decryption must never initialize a replacement database.
      if(!legacySafeStorage)throw Error('No se dispone del cifrado anterior.');
      const result=await withDeadline(async()=>{
        if(!await legacySafeStorage.isAsyncEncryptionAvailable())throw Error('Cifrado anterior no disponible.');
        return await legacySafeStorage.decryptStringAsync(value);
      });
      return {...result,shouldReEncrypt:!result.isTemporarilyUnavailable};
    }
  };
}
module.exports={createWindowsCrypto,invokeDpapi};
