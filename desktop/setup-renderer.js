'use strict';
const byId=id=>document.getElementById(id);
const message=byId('message');
const fields=['name','email','password','confirmation'];
let busy=false;
async function initialize(){
  try{
    const key=await window.initialSetup.getRecoveryKey();
    if(!key)throw Error('Clave no disponible.');
    byId('recoveryKey').value=key;
    byId('copy').disabled=false;
    byId('submit').disabled=false;
  }catch{message.textContent='No se pudo iniciar la configuración. Cierra la aplicación y vuelve a abrirla.';}
}
byId('copy').addEventListener('click',async()=>{
  try{
    if(!await window.initialSetup.copyRecoveryKey())throw Error();
    byId('copy').textContent='Copiada';
  }catch{message.textContent='No se pudo copiar. Selecciona la clave y usa Ctrl+C.';}
});
byId('toggle').addEventListener('click',()=>{
  const show=byId('password').type==='password';
  for(const id of ['password','confirmation'])byId(id).type=show?'text':'password';
  byId('toggle').textContent=show?'Ocultar':'Mostrar';
});
byId('form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;busy=true;message.textContent='';byId('submit').disabled=true;
  const input=Object.fromEntries(fields.map(id=>[id,byId(id).value]));
  input.savedRecovery=byId('savedRecovery').checked;
  try{
    const result=await window.initialSetup.submit(input);
    if(!result?.ok){message.textContent=result?.message||'No se pudo crear el administrador.';return;}
    for(const id of [...fields,'recoveryKey'])byId(id).value='';
    byId('setup').hidden=true;byId('progress').hidden=false;
  }catch{message.textContent='No se pudo completar la configuración. Intenta de nuevo.';}
  finally{busy=false;byId('submit').disabled=false;}
});
void initialize();
