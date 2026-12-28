'use strict';
const fs=require('node:fs');
const path=require('node:path');
const valid=theme=>['light','dark','system'].includes(theme);

// The local HTTP server's port changes every launch. Chromium storage is
// intentionally ephemeral, so save only the UI preference in the app profile,
// independently of the encrypted configuration, database and login cookies.
function createThemeStore(profile){
  const file=path.join(profile,'theme-preference.txt');
  return {
    load(){
      try{const theme=fs.readFileSync(file,'utf8').trim();return valid(theme)?theme:'system';}
      catch{return 'system';}
    },
    save(theme){
      if(!valid(theme))return false;
      const temporary=file+'.tmp';
      try{fs.writeFileSync(temporary,theme,{mode:0o600});fs.renameSync(temporary,file);return true;}
      catch{try{fs.rmSync(temporary,{force:true});}catch{}return false;}
    }
  };
}
module.exports={createThemeStore};
