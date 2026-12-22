'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createConfigStore}=require('./local-config.cjs');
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
