'use strict';
// Local demonstration only. This file never calls the real API or opens a socket.
(()=>{
 const script=new URL(document.currentScript.src),base=new URL('../',script),prefix='ryokan-pages:'+base.pathname;
 const key=prefix+'state-v1',generationKey=prefix+'generation';
 const wrap=storage=>({getItem:k=>storage.getItem(prefix+k),setItem:(k,v)=>storage.setItem(prefix+k,String(v)),removeItem:k=>storage.removeItem(prefix+k)});
 const preferences=wrap(localStorage),session=wrap(sessionStorage);
 function load(){const text=localStorage.getItem(key);return window.createRyokanDemo(text?JSON.parse(text):undefined);}
 let engine=load();
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
 if(engine.read().sampleCreatedOn!==today){engine.reset();localStorage.setItem(generationKey,crypto.randomUUID());}
 if(!localStorage.getItem(key)||engine.read().sampleCreatedOn===today)localStorage.setItem(key,JSON.stringify(engine.read()));
 const listeners=new Set();
 function principal(auth){
  const data=engine.read();
  if(auth.session===generation()+':front'||auth.session===generation()+':driver')return {role:auth.session.endsWith(':front')?'front':'driver',terminal:{id:preferences.getItem('terminalId')||'demo-front',name:preferences.getItem('terminalName')||'フロント端末'}};
  const r=data.rooms.find(r=>r.active&&r.roomId===auth.roomId&&r.token===auth.token);
  if(r)return {role:'room',roomId:r.roomId,stayId:r.stayId};
  const error=Error('デモの利用コードまたはPINを入力してください');error.status=401;throw error;
 }
 function generation(){let value=localStorage.getItem(generationKey);if(!value){value=crypto.randomUUID();localStorage.setItem(generationKey,value);}return value;}
 function refresh(){engine=load();for(const fn of listeners)fn();}
 function save(){localStorage.setItem(key,JSON.stringify(engine.read()));queueMicrotask(refresh);}
 const transaction=fn=>navigator.locks?navigator.locks.request(prefix,fn):Promise.resolve().then(fn);
 async function api(url,body,auth={}){return transaction(()=>{
  engine=load();const data=engine.read();
  if(url==='/api/config')return {sample:true,roomMode:data.roomMode,vapidPublicKey:''};
  if(url==='/api/login'){
   if(!['front','driver'].includes(body.role)||body.pin!==data.frontPin)throw Error('デモPINが違います');
   if(body.terminalId)preferences.setItem('terminalId',body.terminalId);if(body.terminalName)preferences.setItem('terminalName',body.terminalName);return {session:generation()+':'+body.role};
  }
  if(url==='/api/room-auth'){
   const r=data.rooms.find(r=>r.roomId===body.roomId&&r.active&&r.accessCode===body.code);
   if(!r)throw Error('デモの利用コードが無効です。スタッフ側でチェックインするか初期化してください。');
   return {token:r.token,roomId:r.roomId};
  }
  if(url==='/api/entrance'){const result=engine.arrival(body.party);save();return result;}
  const p=principal(auth);
  if(url==='/api/state')return engine.state(p);
  if(url==='/api/action'){const result=engine.run(p,body);save();return result;}
  if(url==='/api/logout')return {ok:true};
  if(url==='/api/sample/reset'){
   if(p.role!=='front')throw Error('フロントから初期化してください');
   engine.reset();localStorage.setItem(generationKey,crypto.randomUUID());save();return {ok:true};
  }
  throw Error('この操作は本体サーバーでご利用ください');
 });}
 function connect(options){
  const handlers=new Map(),auth=options.auth,client={connected:true,on:(name,fn)=>{handlers.set(name,fn);return client;},emit:(name,value,ack)=>{if(ack)ack({ok:true});return client;},timeout:()=>({emit:(name,value,ack)=>{ack(null,name==='availability'?{ok:true}:{error:'GitHub Pagesでは実際の通話はできません'});}}),disconnect:()=>{client.connected=false;listeners.delete(update);}};
  function update(){if(!client.connected)return;try{engine=load();const data=engine.state(principal(auth));handlers.get('state')?.(data);}catch{handlers.get('revoked')?.();client.disconnect();}}
  listeners.add(update);queueMicrotask(()=>{handlers.get('connect')?.();update();});return client;
 }
 window.addEventListener('storage',event=>{if(event.key===key||event.key===generationKey)refresh();});
 window.PagesDemo={api,connect,preferences,session,base:base.pathname};
 document.addEventListener('DOMContentLoaded',()=>{
  const code=document.getElementById('sampleRoomCode');if(code){const room=engine.read().rooms.find(r=>r.roomId==='101');code.textContent=room.active?room.accessCode:'チェックアウト済み';}
  const pin=document.getElementById('samplePin');if(pin)pin.textContent=engine.read().frontPin;
  document.querySelectorAll('[data-copy]').forEach(button=>button.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(document.getElementById(button.dataset.copy).textContent);document.getElementById('sampleStatus').textContent='コピーしました';}catch{document.getElementById('sampleStatus').textContent='コードを選択してコピーしてください';}}));
  document.getElementById('sampleReset')?.addEventListener('click',async()=>{if(!confirm('このブラウザ内のデモを初期状態に戻します。よろしいですか？'))return;const auth=await api('/api/login',{role:'front',pin:engine.read().frontPin});await api('/api/sample/reset',{},auth);location.reload();});
 });
})();
