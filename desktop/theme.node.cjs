'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createThemeStore}=require('./theme.cjs');
test('theme defaults to system, persists all choices, and rejects invalid input',t=>{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'mdl-theme-'));
  t.after(()=>fs.rmSync(profile,{recursive:true,force:true}));
  const store=createThemeStore(profile);
  assert.equal(store.load(),'system');
  for(const theme of ['dark','light','system']){
    assert.equal(store.save(theme),true);
    assert.equal(createThemeStore(profile).load(),theme);
  }
  assert.equal(store.save('../invalid'),false);
  assert.equal(store.load(),'system');
  fs.writeFileSync(path.join(profile,'theme-preference.txt'),'invalid');
  assert.equal(store.load(),'system');
});
