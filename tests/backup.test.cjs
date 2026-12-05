const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const product='beauty-passport.products.v1',cycle='beauty-passport.cycle.v1',procedure='beauty-passport.procedures.v1';
const photo='data:image/png;base64,AAAA';
function setup(entries){const context={window:{},TextEncoder,TextDecoder,Blob,btoa,atob,crypto:webcrypto,BeautyStorage:{snapshot:async()=>entries},localStorage:{getItem:()=>JSON.stringify(['cycle'])}};vm.runInNewContext(fs.readFileSync('backup.js','utf8'),context);return context.window.BeautyBackup}
const password='test-password-123';
test('selected backup preserves photo and excludes cycle and license',async()=>{const b=setup([[product,[{id:'p',name:'Cream',photo}]],[cycle,[{id:'c',name:'Cycle',start:'2026-12-01'}]],['license','secret']]);const file=await b.create(password,[product]);const p=await b.read(file,password);assert.equal(p.entries.length,1);assert.equal(p.entries[0][0],product);assert.equal(p.entries[0][1][0].photo,photo);assert.equal(p.settings,null);assert.ok(!(await file.text()).includes('Cream'));await assert.rejects(b.read(file,'wrong-password'));const envelope=JSON.parse(await file.text());envelope.data=(envelope.data[0]==='A'?'B':'A')+envelope.data.slice(1);await assert.rejects(b.read(new Blob([JSON.stringify(envelope)]),password))});
test('full backup includes settings and excludes unknown keys',async()=>{const b=setup([['license','secret']]);const p=await b.read(await b.create(password),password);assert.equal(p.settings[0],'cycle');assert.ok(p.entries.every(([k])=>k!=='license'))});
test('malformed nested procedure and duplicate IDs rejected',async()=>{for(const rows of [[{id:'p',name:'Procedure',history:null,appointments:[]}],[{id:'p',name:'A',history:[],appointments:[]},{id:'p',name:'B',history:[],appointments:[]}]]){const b=setup([[procedure,rows]]);await assert.rejects(b.read(await b.create(password,[procedure]),password),/Некорректные данные/)}});
test('empty selection and unsupported version rejected',async()=>{const b=setup([]);await assert.rejects(b.create(password,[]));await assert.rejects(b.read(new Blob([JSON.stringify({format:'INAMORA Beauty Passport',version:2})]),password))});
