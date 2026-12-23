'use strict';
const {createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');

const CHUNK_BYTES=512*1024,MAX_WIRE_BYTES=97*1024*1024,MAX_RAW_BYTES=96*1024*1024+64000;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function checkManifest(m){
  if(!m||!Number.isInteger(m.size)||m.size<1||m.size>MAX_WIRE_BYTES||
    !/^[a-f0-9]{64}$/.test(m.hash)||m.chunks!==Math.ceil(m.size/CHUNK_BYTES))throw Error('Manifiesto de bloques inválido.');
  return m;
}
function chunkLength(m,i){return Math.min(CHUNK_BYTES,m.size-i*CHUNK_BYTES);}
function pack(value){
  const raw=Buffer.from(JSON.stringify(value),'utf8');
  if(raw.length>MAX_RAW_BYTES)throw Error('La réplica supera el límite de seguridad; no se modificaron registros.');
  const bytes=gzipSync(raw),manifest=checkManifest({size:bytes.length,hash:sha(bytes),chunks:Math.ceil(bytes.length/CHUNK_BYTES)});
  return {bytes,manifest};
}
function unpack(m,parts){
  checkManifest(m);
  if(parts.length!==m.chunks||parts.some((p,i)=>p.length!==chunkLength(m,i)))throw Error('La descarga de datos está incompleta.');
  const bytes=Buffer.concat(parts,m.size);
  if(sha(bytes)!==m.hash)throw Error('La integridad de los bloques descargados no coincide.');
  return JSON.parse(gunzipSync(bytes,{maxOutputLength:MAX_RAW_BYTES}).toString('utf8'));
}
async function getReplica(call,revision,progress=()=>{}){
  const start=await call({action:'download',...(revision?{revision}:{})});
  if(start.unchanged===true)return start;
  const m=checkManifest(start.manifest),parts=[];
  for(let i=0;i<m.chunks;i+=3){
    const batch=await Promise.all(Array.from({length:Math.min(3,m.chunks-i)},async(_,j)=>{
      const index=i+j,result=await call({action:'read',id:start.id,index});
      if(result.index!==index||typeof result.data!=='string')throw Error('Bloque de descarga inválido.');
      const data=Buffer.from(result.data,'base64');
      if(data.length!==chunkLength(m,index)||data.toString('base64')!==result.data)throw Error('Bloque de descarga incompleto.');
      return data;
    }));
    parts.push(...batch);
    progress('Descargando datos: '+parts.length+'/'+m.chunks+' bloques');
  }
  const remote=unpack(m,parts);
  await call({action:'release',id:start.id}).catch(()=>{});
  return remote;
}
async function commitReplica(call,pending,progress=()=>{}){
  const {bytes,manifest}=pack(pending);
  const transfer=await call({action:'upload',manifest});
  for(let i=0;i<manifest.chunks;i+=3){
    await Promise.all(Array.from({length:Math.min(3,manifest.chunks-i)},async(_,j)=>{
      const index=i+j;
      const result=await call({action:'write',id:transfer.id,index,data:bytes.subarray(index*CHUNK_BYTES,(index+1)*CHUNK_BYTES).toString('base64')});
      if(result.index!==index)throw Error('La nube no confirmó el bloque enviado.');
    }));
    progress('Enviando datos: '+Math.min(i+3,manifest.chunks)+'/'+manifest.chunks+' bloques');
  }
  progress('Verificando y conciliando los datos comerciales…');
  return call({action:'commit',id:transfer.id});
}
module.exports={getReplica,commitReplica,pack,unpack};
