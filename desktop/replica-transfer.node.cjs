'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {pack,unpack,getReplica,commitReplica}=require('./replica-transfer.cjs');

test('envío y recepción de más de 3.5 MB con confirmación de cada bloque',async()=>{
  const original={snapshot:{image:randomBytes(4_000_000).toString('base64'),name:'Perú 😃'},revision:'abc'};
  const {bytes,manifest}=pack(original);
  const stored=[];
  const call=async input=>{
    switch(input.action){
      case 'download':return {id:'download',manifest};
      case 'read':return {index:input.index,data:bytes.subarray(input.index*524288,(input.index+1)*524288).toString('base64')};
      case 'release':return {released:true};
      case 'upload':return {id:'upload',manifest:input.manifest};
      case 'write':stored[input.index]=Buffer.from(input.data,'base64');return {index:input.index};
      case 'commit':assert.deepEqual(unpack(manifest,stored),original);return {id:'receipt'};
      default:throw Error('unexpected');
    }
  };
  assert.ok(manifest.chunks>1);
  assert.deepEqual(await getReplica(call),original);
  assert.deepEqual(await commitReplica(call,original),{id:'receipt'});
});
test('si se pierde un bloque no se llama al commit; el pendiente comercial se conserva',async()=>{
  let committed=false;
  const call=async input=>{
    if(input.action==='upload')return {id:'test'};
    if(input.action==='write')throw Error('sin conexión');
    if(input.action==='commit'){committed=true;return {};}
    throw Error('unexpected');
  };
  const pending={id:'persistent-id',merged:{text:'prueba'}};
  await assert.rejects(commitReplica(call,pending),/sin conexión/);
  assert.equal(committed,false);
  assert.equal(pending.id,'persistent-id');
});
