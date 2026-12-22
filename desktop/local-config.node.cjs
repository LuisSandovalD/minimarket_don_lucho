'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createConfigStore,newPendingConfig,completeSetup,finishSetup,ownerOf}=require('./local-config.cjs');
const configValue={adminDb:'a'.repeat(64),appDb:'b'.repeat(64),auth:'c'.repeat(64),recoveryHash:'d'.repeat(64),seeded:true};
const codec={
  isAsyncEncryptionAvailable:async()=>true,
  encryptStringAsync:async s=>Buffer.from('MOCK:'+s),
  decryptStringAsync:async b=>{const s=b.toString();if(!s.startsWith('MOCK:'))throw Error('decode failed');return {result:s.slice(5),shouldReEncrypt:false};}
};
async function fixture(t,overrides={}){
  const d=await fs.mkdtemp(path.join(os.tmpdir(),'mdl-config-unit-'));
  t.after(()=>fs.rm(d,{recursive:true,force:true}));
  const config=path.join(d,'local-config.bin'),data=path.join(d,'database');
  const store=createConfigStore({safeStorage:{...codec,...overrides},config,data,makeConfig:()=>({...configValue})});
  return {config,data,store};
}
test('writes a verified encrypted config and reads it again',async t=>{
  const {config,store}=await fixture(t);
  assert.deepEqual(await store.load(),configValue);
  assert.match((await fs.readFile(config)).toString(),/^MOCK:/);
  assert.deepEqual(await store.load(),configValue);
});
test('does not overwrite an unreadable existing config or database',async t=>{
  const {config,data,store}=await fixture(t);
  await fs.mkdir(data);await fs.writeFile(path.join(data,'PG_VERSION'),'17');await fs.writeFile(config,'damaged');
  await assert.rejects(store.load(),/No se pudo descifrar/);
  assert.equal(await fs.readFile(config,'utf8'),'damaged');
  assert.equal(await fs.readFile(path.join(data,'PG_VERSION'),'utf8'),'17');
});
test('refuses to initialize credentials over an existing data directory',async t=>{
  const {config,data,store}=await fixture(t);
  await fs.mkdir(data);await fs.writeFile(path.join(data,'PG_VERSION'),'17');
  await assert.rejects(store.load(),/Falta la configuración cifrada/);
  await assert.rejects(fs.access(config));
});
test('retains the previous encrypted file when verification fails',async t=>{
  const {config,store}=await fixture(t,{decryptStringAsync:async()=>({result:'different'})});
  await fs.writeFile(config,'old');
  await assert.rejects(store.save(configValue),/No se pudo verificar/);
  assert.equal(await fs.readFile(config,'utf8'),'old');
});
test('temporarily unavailable encryption does not create a config',async t=>{
  const {config,store}=await fixture(t,{isAsyncEncryptionAvailable:async()=>false});
  await assert.rejects(store.load(),/cifrado seguro/);
  await assert.rejects(fs.access(config));
});

const input={name:'  Luis  Sandoval ',email:'  Luis@Ejemplo.com ',password:'EjemploSeguro!42',confirmation:'EjemploSeguro!42',savedRecovery:true};
test('new profiles require an explicit admin identity; no default password',()=>{
  const pending=newPendingConfig();
  assert.equal(pending.setupPending,true);
  assert.equal(pending.seeded,false);
  assert.equal(pending.initialPassword,undefined);
  assert.equal(pending.adminEmail,undefined);
  assert.match(pending.recoveryKey,/^[a-f0-9]{64}$/);
});
test('setup validates and normalizes identity while preserving DB and recovery secrets',()=>{
  const pending=newPendingConfig();
  const result=completeSetup(pending,input);
  assert.equal(result.adminName,'Luis Sandoval');
  assert.equal(ownerOf(result),'luis@ejemplo.com');
  assert.equal(result.initialPassword,input.password);
  assert.equal(result.setupPending,undefined);
  assert.equal(pending.setupPending,true);
  for(const key of ['adminDb','appDb','auth','recoveryKey','recoveryHash'])assert.equal(result[key],pending[key]);
});
test('rejects weak password, mismatches, malformed email and unconfirmed recovery',()=>{
  const pending=newPendingConfig();
  assert.throws(()=>completeSetup(pending,{...input,password:'123456',confirmation:'123456'}),/12 a 128/);
  assert.throws(()=>completeSetup(pending,{...input,password:'a'.repeat(129)}),/12 a 128/);
  assert.throws(()=>completeSetup(pending,{...input,password:input.password+String.fromCharCode(0)}),/control/);
  assert.throws(()=>completeSetup(pending,{...input,confirmation:'different'}),/no coinciden/);
  assert.throws(()=>completeSetup(pending,{...input,email:'not an email'}),/correo/);
  assert.throws(()=>completeSetup(pending,{...input,name:'1234'}),/nombre/);
  assert.throws(()=>completeSetup(pending,{...input,savedRecovery:false}),/guardaste/);
  assert.throws(()=>completeSetup(pending,{...input,savedRecovery:'true'}),/guardaste/);
  assert.equal(completeSetup(pending,{...input,adminDb:'attacker'}).adminDb,pending.adminDb);
});
test('completed or legacy profiles cannot be reassigned through initial setup',()=>{
  assert.throws(()=>completeSetup(configValue,input),/ya se realizó/);
  assert.equal(ownerOf(configValue),'administrador@minimarket.local');
  assert.throws(()=>completeSetup(completeSetup(newPendingConfig(),input),input),/ya se realizó/);
});
test('initial secrets are removed after seeding while custom owner persists',()=>{
  const configured=completeSetup(newPendingConfig(),input);
  const done=finishSetup(configured);
  assert.equal(done.seeded,true);
  assert.equal(done.initialPassword,undefined);
  assert.equal(done.recoveryKey,undefined);
  assert.equal(done.recoveryHash,configured.recoveryHash);
  assert.equal(ownerOf(done),'luis@ejemplo.com');
  assert.throws(()=>completeSetup(done,input),/ya se realizó/);
  assert.throws(()=>finishSetup(newPendingConfig()),/aún no/);
});
test('setup state survives restart before and after seeding',async t=>{
  const {store}=await fixture(t);
  const pending=newPendingConfig();
  await store.save(pending);
  assert.deepEqual(await store.load(),pending);
  const configured=completeSetup(await store.load(),input);
  await store.save(configured);
  assert.deepEqual(await store.load(),configured);
  const done=finishSetup(await store.load());
  await store.save(done);
  assert.deepEqual(await store.load(),done);
});
test('rejects a corrupted pending recovery key without overwriting persisted config',async t=>{
  const {store}=await fixture(t);
  const pending=newPendingConfig();
  await store.save(pending);
  await assert.rejects(store.save({...pending,recoveryKey:'a'.repeat(64)}),/inválida/);
  assert.deepEqual(await store.load(),pending);
});
