'use strict';

const {spawn}=require('node:child_process');

const TRANSIENT_CODES=new Set(['ETIMEDOUT','ECONNRESET','ENFILE','EMFILE','ESRCH']);

function sanitize(text){
  return String(text||'')
    .replace(/postgres(?:ql):\/\/[^@\s]+@/gi,'postgresql://[credenciales]@')
    .replace(/(password|pwd|token|secret|api[_-]?key|authorization)\s*[=:]\s*[^\s,;]+/gi,'$1=[redactado]')
    .slice(0,12000);
}

async function runLocal(file,args,opts={}){
  const retries=opts.retryTransient?2:0;
  let lastError;
  for(let attempt=0;attempt<=retries;attempt++){
    try{return await execute(file,args,opts);}
    catch(error){
      lastError=error;
      if(!opts.retryTransient || !TRANSIENT_CODES.has(error.code) || attempt===retries)throw error;
      await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
    }
  }
  throw lastError;
}

function execute(file,args,opts){
  return new Promise((resolve,reject)=>{
    const child=spawn(file,args,{cwd:opts.cwd,env:opts.env,windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='',settled=false;
    const timer=setTimeout(()=>{
      child.kill();
      finish(Object.assign(new Error('Operación local agotó el tiempo.'),{code:'ETIMEDOUT',syscall:'spawn',file,stdout:sanitize(stdout),stderr:sanitize(stderr)}));
    },opts.timeout||180000);
    function finish(error,result){
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      if(error)reject(error);else resolve(result);
    }
    child.stdout.on('data',chunk=>{stdout+=(chunk.toString());if(stdout.length>4*1024*1024)stdout=stdout.slice(-4*1024*1024);});
    child.stderr.on('data',chunk=>{stderr+=(chunk.toString());if(stderr.length>4*1024*1024)stderr=stderr.slice(-4*1024*1024);});
    child.on('error',error=>finish(Object.assign(error,{syscall:error.syscall||'spawn',file,stdout:sanitize(stdout),stderr:sanitize(stderr)})));
    child.on('exit',(code,signal)=>{
      if(code===0)finish(null,{stdout,sanitize:()=>sanitize(stdout),stderr,sanitizeError:()=>sanitize(stderr)});
      else finish(Object.assign(new Error(`Proceso local terminó con código ${code}${signal?` (${signal})`:''}.`),{code:code??signal??'error',syscall:'spawn',file,stdout:sanitize(stdout),stderr:sanitize(stderr),exitCode:code,signal}));
    });
  });
}

module.exports={runLocal,sanitize};
