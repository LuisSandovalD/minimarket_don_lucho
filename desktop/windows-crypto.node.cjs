'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createWindowsCrypto,invokeDpapi}=require('./windows-crypto.cjs');
const {createConfigStore,newPendingConfig,completeSetup,finishSetup}=require('./local-config.cjs');

const mockPrefix=Buffer.from('TEST:');
const mockDpapi=async(operation,input)=>{
  if(operation==='protect')return Buffer.concat([mockPrefix,input]);
  if(operation==='unprotect' && input.subarray(0,mockPrefix.length).equals(mockPrefix))return input.subarray(mockPrefix.length);
  throw Error('Failed to decrypt');
};
const legacyCodec={
  isAsyncEncryptionAvailable:async()=>true,
  decryptStringAsync:async input=>{
    if(!input.toString().startsWith('LEGACY:'))throw Error('Cannot decrypt');
    return {result:input.toString().slice(7),shouldReEncrypt:false};
  }
};
async function fixture(t,crypto){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mdl-dpapi-unit-'));
  t.after(()=>fs.rm(dir,{force:true,recursive:true}));
  const config=path.join(dir,'local-config.bin'),data=path.join(dir,'database');
  const makeStore=codec=>createConfigStore({safeStorage:codec,config,data,makeConfig:newPendingConfig});
  return {config,data,makeStore,store:makeStore(crypto)};
}
const input={name:'Administrador local',email:'admin@example.com',password:'UnEjemplo!1234',confirmation:'UnEjemplo!1234',savedRecovery:true};
test('new Windows ciphertext is versioned and independent of the Electron key store',async()=>{
  const a=createWindowsCrypto({run:mockDpapi,legacySafeStorage:{isAsyncEncryptionAvailable:async()=>{throw Error('must not access Electron');}}});
  const b=createWindowsCrypto({run:mockDpapi});
  const clear='Configuración con ñ y símbolos !';
  const ciphertext=await a.encryptStringAsync(clear);
  assert.match(ciphertext.toString('utf8',0,12),/^MDL-DPAPI-1/);
  assert.deepEqual(await b.decryptStringAsync(ciphertext),{result:clear,shouldReEncrypt:false});
});
test('retains the same chosen admin across configuration reloads',async t=>{
  const a=createWindowsCrypto({run:mockDpapi});
  const {store,makeStore}=await fixture(t,a);
  const pending=await store.load();
  await store.save(completeSetup(pending,input));
  const reopened=makeStore(createWindowsCrypto({run:mockDpapi}));
  const configured=await reopened.load();
  assert.equal(configured.adminEmail,input.email);
  assert.equal(configured.initialPassword,input.password);
  const final=finishSetup(configured);
  await reopened.save(final);
  assert.deepEqual(await store.load(),final);
});
test('legacy ciphertext that decrypts is migrated without changing credentials',async t=>{
  const codec=createWindowsCrypto({run:mockDpapi,legacySafeStorage:legacyCodec});
  const {config,store}=await fixture(t,codec);
  const value=finishSetup(completeSetup(newPendingConfig(),input));
  await fs.writeFile(config,'LEGACY:'+JSON.stringify(value));
  assert.deepEqual(await store.load(),value);
  const newBytes=await fs.readFile(config);
  assert.equal(newBytes.subarray(0,11).toString(),'MDL-DPAPI-1');
});
test('an unreadable old profile is never overwritten',async t=>{
  const {config,data,store}=await fixture(t,createWindowsCrypto({run:mockDpapi,legacySafeStorage:legacyCodec}));
  await fs.mkdir(data);await fs.writeFile(path.join(data,'PG_VERSION'),'17');
  await fs.writeFile(config,'unreadable');
  await assert.rejects(store.load(),/No se pudo descifrar/);
  assert.equal(await fs.readFile(config,'utf8'),'unreadable');
  assert.equal(await fs.readFile(path.join(data,'PG_VERSION'),'utf8'),'17');
});
test('failed native encryption does not overwrite a readable legacy profile',async t=>{
  const {config,store}=await fixture(t,createWindowsCrypto({run:async()=>{throw Error('DPAPI unavailable');},legacySafeStorage:legacyCodec}));
  const old='LEGACY:'+JSON.stringify(finishSetup(completeSetup(newPendingConfig(),input)));
  await fs.writeFile(config,old);
  await assert.rejects(store.load(),/DPAPI unavailable/);
  assert.equal(await fs.readFile(config,'utf8'),old);
});
test('actual Windows DPAPI round trip across separate PowerShell processes',{skip:process.platform!=='win32'},async()=>{
  const value=Buffer.from('Prueba local con unicode ñ');
  const encrypted=await invokeDpapi('protect',value);
  assert.notDeepEqual(encrypted,value);
  assert.deepEqual(await invokeDpapi('unprotect',encrypted),value);
});
