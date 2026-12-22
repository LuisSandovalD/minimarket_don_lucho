'use strict';
const { randomBytes, createHash } = require('node:crypto');
const secret = () => randomBytes(32).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
function localUrl(value, origin) { try {const url=new URL(value);return url.protocol==='http:' && url.origin===origin && !url.username && !url.password;}catch{return false;} }
function rendererUrl(value, origin) {return localUrl(value,origin)||value==='about:blank'||value.startsWith('blob:'+origin+'/')||value.startsWith('data:image/');}
function headersFor(value, origin, headers, token) {
  const clean=Object.fromEntries(Object.entries(headers).filter(([k])=>k.toLowerCase()!=='x-mdl-desktop'));
  if(localUrl(value,origin))clean['X-MDL-Desktop']=token;
  return clean;
}
module.exports={secret,digest,localUrl,rendererUrl,headersFor};
