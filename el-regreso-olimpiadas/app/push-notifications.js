'use client';
import {useEffect,useState,useRef} from 'react';

const CHOICE='er-push-choice-v1';
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;
function keyBytes(value){
 const padding='='.repeat((4-value.length%4)%4);
 const raw=atob((value+padding).replace(/-/g,'+').replace(/_/g,'/'));
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function pushRequest(body){
 const r=await fetch('/api/push',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.error||'No pudimos conectar las notificaciones.');
 return j;
}
export async function stopDevicePush(remember=false){
 if(remember)try{localStorage.setItem(CHOICE,'off')}catch{}
 if(!('serviceWorker' in navigator))return;
 try{
   const reg=await navigator.serviceWorker.getRegistration('/');
   const sub=await reg?.pushManager?.getSubscription();
   if(sub){
     try{await pushRequest({action:'unsubscribe',endpoint:sub.endpoint})}catch{}
     await sub.unsubscribe().catch(()=>{});
   }
 }catch{}
}
export default function PushNotifications({user,settings=false,onCloseSettings}){
 const [state,S]=useState('checking'),[busy,B]=useState(false),[error,E]=useState(''),[message,M]=useState('');
 const registration=useRef(null),key=useRef(null),subscription=useRef(null);
 useEffect(()=>{
   if(!user?.id)return;
   let cancelled=false;
   async function initialize(){
     if(!standalone()){if(!cancelled)S('not-installed');return;}
     if(!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator)){if(!cancelled)S('unsupported');return;}
     const choice=(()=>{try{return localStorage.getItem(CHOICE)}catch{return null}})();
     if(choice==='off'&&!cancelled)S('off');
     try{
       const config=await pushRequest();
       if(!config.configured||!config.publicKey)throw new Error('Las notificaciones no están configuradas todavía.');
       const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
       await navigator.serviceWorker.ready;
       if(cancelled)return;
       registration.current=reg;key.current=config.publicKey;
       const sub=await reg.pushManager.getSubscription();subscription.current=sub;
       if(choice==='off')return;
       if(Notification.permission==='granted'&&sub){
         await pushRequest({action:'subscribe',subscription:sub.toJSON()});
         if(!cancelled)S('active');
       }else if(!cancelled)S(Notification.permission==='denied'?'denied':'prompt');
     }catch(e){if(!cancelled&&choice!=='off'){E(e.message);S('prompt')}}
   }
   initialize();
   return()=>{cancelled=true};
 },[user?.id]);
 async function enable(){
   if(busy)return;
   B(true);E('');M('');
   try{
     // On iOS, requesting permission/subscribing must be initiated by a tap.
     // Registration and the key are prepared ahead of time whenever possible.
     if(!registration.current||!key.current){
       const config=await pushRequest();
       if(!config.configured||!config.publicKey)throw new Error('Las notificaciones no están configuradas todavía.');
       registration.current=await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});
       await navigator.serviceWorker.ready;key.current=config.publicKey;
       if(Notification.permission==='default'){S('prompt');M('¡Todo listo! Tocá Activar notificaciones una vez más.');return;}
     }
     // Subscribe directly in the button's user-activation context.
     let sub=subscription.current;
     if(!sub)sub=await registration.current.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(key.current)});
     subscription.current=sub;
     await pushRequest({action:'subscribe',subscription:sub.toJSON()});
     try{localStorage.setItem(CHOICE,'on')}catch{}
     S('active');M('Notificaciones activadas.');
   }catch(e){
     S(Notification.permission==='denied'?'denied':'prompt');
     E(Notification.permission==='denied'?'El permiso está bloqueado. Podés habilitarlo desde los ajustes de notificaciones del dispositivo.':(e.message||'No pudimos activar las notificaciones.'));
   }finally{B(false)}
 }
 async function disable(){
   B(true);E('');M('');
   try{await stopDevicePush(true);subscription.current=null;S('off');onCloseSettings?.()}finally{B(false)}
 }
 async function test(){
   B(true);E('');M('');
   try{
     const sub=await registration.current?.pushManager?.getSubscription();
     if(!sub)throw new Error('Volvé a activar las notificaciones.');
     await pushRequest({action:'test',endpoint:sub.endpoint});M('Prueba enviada. Revisá las notificaciones de tu celular.');
   }catch(e){E(e.message);if(e.message.includes('venció')){try{await stopDevicePush(false)}catch{}subscription.current=null;S('prompt')}}finally{B(false)}
 }
 if(!user?.id||state==='checking')return null;
 const showPrompt=['prompt','denied'].includes(state);
 if(!showPrompt&&!settings)return null;
 return <section className="push-panel" role="region" aria-label="Notificaciones">
 <span className="push-symbol" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg></span>
 <div className="push-copy"><b>{state==='active'?'Notificaciones activadas':state==='off'?'Notificaciones desactivadas':'¡No te pierdas ninguna novedad!'}</b>
 <p>{state==='not-installed'?'Instalá El Regreso en la pantalla de inicio y abrilo desde su ícono para activar las notificaciones.':state==='unsupported'?'Este dispositivo o navegador no admite las notificaciones de la aplicación instalada.':state==='denied'?'El permiso está bloqueado. Habilitalo en los ajustes de notificaciones del dispositivo o elegí no recibirlas.':state==='active'?'Vas a recibir avisos de las nuevas marcas, coronas, desafíos y comentarios.':state==='off'?'Podés volver a activarlas cuando quieras.':'Recibí un aviso cuando alguien consiga un récord, una corona, desafíe o comente.'}</p>
 {message&&<p role="status" className="push-message">{message}</p>}{error&&<p role="alert" className="push-error">{error}</p>}
 </div>
 {state==='active'?<div className="push-actions"><button className="primary" disabled={busy} onClick={test}>Enviar prueba</button><button className="secondary" disabled={busy} onClick={disable}>Desactivar</button><button className="text-button" onClick={onCloseSettings}>Cerrar</button></div>:
 ['not-installed','unsupported'].includes(state)?<button className="text-button" onClick={onCloseSettings}>Entendido</button>:
 <div className="push-actions"><button className="primary" disabled={busy||state==='denied'} onClick={enable}>{busy?'Un momento…':state==='denied'?'Permiso bloqueado':'Activar notificaciones'}</button><button className="secondary" disabled={busy} onClick={disable}>No quiero notificaciones</button>{settings&&<button className="text-button" onClick={onCloseSettings}>Cerrar</button>}</div>}
 </section>
}
