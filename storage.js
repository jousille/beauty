'use strict';
window.BeautyStorage=(()=>{
let db;
function open(){return new Promise((resolve,reject)=>{const req=indexedDB.open('beauty-passport',1);req.onupgradeneeded=()=>{req.result.createObjectStore('data')};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Закройте другие вкладки приложения'));req.onsuccess=()=>{db=req.result;db.onversionchange=()=>db.close();resolve()}})}
function run(mode,action){return new Promise((resolve,reject)=>{const tx=db.transaction('data',mode);const req=action(tx.objectStore('data'));tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error||req.error||new Error('Ошибка хранилища'))})}
const get=k=>run('readonly',s=>s.get(k));
const set=(k,v)=>run('readwrite',s=>s.put(v,k));
const remove=k=>run('readwrite',s=>s.delete(k));
async function init(){await open();await set('__probe',1);if(await get('__probe')!==1)throw new Error('Проверка записи не пройдена');await remove('__probe')}
function snapshot(){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readonly'),req=tx.objectStore('data').openCursor(),entries=[];req.onsuccess=()=>{const c=req.result;if(c){if(c.key!=='__probe')entries.push([c.key,c.value]);c.continue()}};tx.oncomplete=()=>resolve(entries);tx.onabort=tx.onerror=()=>reject(tx.error)})}
function restore(entries){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readwrite'),s=tx.objectStore('data');s.clear();for(const [k,v] of entries)s.put(v,k);tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error)})}
function batch(entries){return new Promise((resolve,reject)=>{const tx=db.transaction('data','readwrite'),s=tx.objectStore('data');for(const [k,v] of entries)s.put(v,k);tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error)})}
return {init,get,set,remove,snapshot,restore,batch};
})();