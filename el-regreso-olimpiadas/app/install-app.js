'use client';
import {useEffect,useState} from 'react';

export default function InstallApp(){
 const [prompt,P]=useState(null),[installed,I]=useState(false),[guidance,G]=useState(false),[ios,S]=useState(false);
 useEffect(()=>{
  const display=window.matchMedia('(display-mode: standalone)');
  const update=()=>I(display.matches||window.navigator.standalone===true);
  const available=event=>{event.preventDefault();P(event)};
  const complete=()=>{P(null);G(false);I(true)};
  S(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
  update();display.addEventListener?.('change',update);
  window.addEventListener('beforeinstallprompt',available);
  window.addEventListener('appinstalled',complete);
  if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'}).catch(()=>{});
  return()=>{display.removeEventListener?.('change',update);window.removeEventListener('beforeinstallprompt',available);window.removeEventListener('appinstalled',complete)};
 },[]);
 async function install(){
  if(!prompt){G(v=>!v);return}
  try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted')I(true);else G(true)}catch{G(true)}finally{P(null)}
 }
 if(installed)return null;
 return <div className="install-wrap"><button type="button" className="install-button" onClick={install} aria-expanded={guidance}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M9 10l3 3 3-3M12 6v7M11 18h2"/></svg><span>Instalar app</span></button>{guidance&&<div className="install-help" role="status">{ios?<><b>En iPhone o iPad</b><p>Abrí esta página en Safari, tocá Compartir y elegí «Agregar a inicio». Si aparece, activá «Abrir como app web».</p></>:<><b>Instalación en el dispositivo</b><p>En Android, abrí el menú de Chrome (⋮) y elegí «Instalar aplicación» o «Agregar a pantalla principal». En una computadora, usá el botón de instalación de Chrome o Edge.</p></>}<button type="button" className="text-button" onClick={()=>G(false)}>Entendido</button></div>}</div>
}
