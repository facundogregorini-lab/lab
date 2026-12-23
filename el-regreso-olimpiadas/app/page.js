'use client';
import {useEffect,useState,useRef,useCallback} from 'react';
import {createAuthClient} from '@neon/auth/next';
import InstallApp from './install-app.js';
import PushNotifications,{stopDevicePush} from './push-notifications.js';
import {rankedMarks,competitionMode,allowsKind,crownChallengeMessage,VIDEO_LIMIT,VIDEO_CHUNK,videoMime,isCup,championNames,validateNewOfficial,COMMENT_LIMIT,threadComments,canAcceptChallenge,challengeStatus,challengeLink,currentCrownChallenges,isoDay} from '../lib/rules.js';
const auth=createAuthClient();
const fmt=(v,unit='')=>v===null||v===undefined?'—':(Number(v).toLocaleString('es-AR',{maximumFractionDigits:3})+(unit?' '+unit:''));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const statusLabel={pending:'Pendiente del Comité',approved:'Validado',rejected:'Rechazado',revoked:'Rectificado / anulado'};
function Icon({name,size=20}) {
 const paths={trophy:<><path d="M8 21h8M12 17v4M7 4h10v7a5 5 0 0 1-10 0zM7 6H3v3a4 4 0 0 0 4 4M17 6h4v3a4 4 0 0 1-4 4"/></>, crown:<><path d="m2 7 5 5 5-8 5 8 5-5-3 12H5L2 7zM5 22h14"/></>,medal:<><circle cx="12" cy="15" r="5"/><path d="m7 12-4-9h6l3 7 3-7h6l-4 9"/></>,person:<><circle cx="12" cy="7" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/></>,plus:<path d="M12 5v14M5 12h14"/>,clock:<><circle cx="12" cy="14" r="8"/><path d="M12 14V9M9 2h6M12 2v4M18 6l2-2"/></>,shield:<><path d="m12 3 8 3v6a9 9 0 0 1-8 9 9 9 0 0 1-8-9V6z"/><path d="m8 12 3 3 5-6"/></>,cross:<path d="m6 6 12 12M18 6 6 18"/>,comment:<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 3V11.5A7.5 7.5 0 0 1 10.5 4h2a7.5 7.5 0 0 1 7.5 7.5Z"/>,camera:<><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></>};
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
async function api(data){const r=await fetch('/api/olympics',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});const j=await r.json().catch(()=>({error:r.status===413?'La prueba es demasiado grande.':'No se pudo completar la operación.'}));if(!r.ok)throw Object.assign(new Error(j.error||'No se pudo completar la operación.'),{status:r.status});return j;}
function Hero(){return <section className="hero"><div className="hero-text"><span className="overline">OLIMPIADAS MUNDIALES</span><h1>El Regreso</h1><p>Récords, coronas y desafíos.</p></div><div className="hero-art"><img src="/el-regreso.jpeg" alt="Pintura de El Regreso, su casa y su gran árbol" /></div></section>}
function Login({onSuccess}) {
 const [step,S]=useState('email'),[email,E]=useState(''),[name,N]=useState(''),[otp,O]=useState(''),[busy,B]=useState(false),[err,X]=useState('');
 async function send(e){e.preventDefault();B(true);X('');try{const r=await auth.emailOtp.sendVerificationOtp({email:email.trim().toLowerCase(),type:'sign-in'});if(r.error)throw new Error(r.error.message);S('otp')}catch(e){X(e.message||'No se pudo enviar el código.')}finally{B(false)}}
 async function verify(e){e.preventDefault();B(true);X('');try{const r=await auth.signIn.emailOtp({email:email.trim().toLowerCase(),otp});if(r.error)throw new Error(r.error.message);const dashboard=await api();if(!dashboard.user.name&&name.trim())await api({action:'profile',name});await onSuccess()}catch(e){X(e.message||'No se pudo ingresar.')}finally{B(false)}}
 return <section className="login-panel"><h2>{step==='email'?'Entrá a las olimpiadas':'Revisá tu correo'}</h2><p>{step==='email'?'Te enviamos un código a tu correo para ingresar o registrarte. No necesitás contraseña.':'Ingresá el código de 6 dígitos que te enviamos a '+email+'.'}</p><form onSubmit={step==='email'?send:verify}>{step==='email'?<><label>Correo electrónico<input autoComplete="email" type="email" required value={email} onChange={e=>E(e.target.value)} placeholder="tu@email.com"/></label><label>Nombre <small>(si es tu primera vez)</small><input autoComplete="name" maxLength="60" value={name} onChange={e=>N(e.target.value)} placeholder="Tu nombre o apodo"/></label></>:<label>Código de acceso<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={otp} onChange={e=>O(e.target.value)} placeholder="000000"/></label>}{err&&<div className="error" role="alert">{err}</div>}<button className="primary wide" disabled={busy}>{busy?'Un momento…':step==='email'?'Enviar código':'Ingresar'}</button></form>{step==='otp'&&<button className="text-button" onClick={()=>{S('email');O('');X('')}}>Usar otro correo o reenviar código</button>}</section>
}
function Stopwatch({d,useTime}){
 const [base,setBase]=useState(0),[started,setStarted]=useState(null),[tick,setTick]=useState(0),[finished,F]=useState(false);
 const total=base+(started!==null?Math.max(0,tick-started):0);
 useEffect(()=>{if(started===null)return;const t=setInterval(()=>setTick(performance.now()),25);return()=>clearInterval(t)},[started]);
 function toggle(){if(started===null){const t=performance.now();setTick(t);setStarted(t)}else{setBase(base+performance.now()-started);setStarted(null)}}
 function finish(){if(started!==null){setBase(base+performance.now()-started);setStarted(null)}F(true)}
 return <div className="stopwatch">
 <div className="timer-label"><Icon name="clock" size={16}/> Cronómetro · {d.name}</div>
 <div className="timer" aria-label="Tiempo en segundos">{(total/1000).toFixed(2).replace('.',',')}<span> s</span></div>
 {finished?<><p className="timer-result">Tiempo finalizado</p><button className="primary wide" onClick={()=>useTime((total/1000).toFixed(2))}>Cargar registro</button></>:<div className="timer-actions"><button className="primary" onClick={toggle}>{started!==null?'Pausar':base>0?'Reanudar':'Iniciar'}</button><button className="secondary" disabled={total<=0} onClick={finish}>Finalizar</button></div>}
 <button className="text-button" disabled={total<=0} onClick={()=>{setBase(0);setStarted(null);setTick(0);F(false)}}>Reiniciar cronómetro</button>
 </div>
}
function Modal({title,children,close}) {
 const ref=useRef(null);
 useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
 useEffect(()=>{ref.current?.scrollTo({top:0})},[title]);
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}><div className="modal"><header><h2>{title}</h2><button className="icon-only" onClick={close} aria-label="Cerrar"><Icon name="cross"/></button></header>{children}</div></dialog>;
}
async function photoData(file){
 if(!file||!file.type.startsWith('image/'))throw Error('Elegí una foto.');
 if(file.size>30_000_000)throw Error('La foto es demasiado grande.');
 let bitmap,url;try{try{bitmap=await createImageBitmap(file)}catch{url=URL.createObjectURL(file);bitmap=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('No pudimos abrir la foto. Usá JPG, PNG o WebP.'));image.src=url;})}
 const canvas=document.createElement('canvas'),scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);for(let q=.85;q>=.25;q-=.15){const b=canvas.toDataURL('image/jpeg',q);if(b.length<790000)return b}throw Error('No pudimos comprimir la foto. Elegí otra.')}finally{bitmap?.close?.();if(url)URL.revokeObjectURL(url)}
}
function fileBase64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('No se pudo leer el video.'));reader.readAsDataURL(file)})}
async function uploadProof(proof,progress){
 if(!proof)throw Error('Adjuntá una foto o un video como prueba.');
 if(!proof.file)return {evidence:proof.src};
 const {file,mime}=proof;
 const {id}=await api({action:'video_start',mime,total:file.size});
 for(let offset=0;offset<file.size;offset+=VIDEO_CHUNK){
   const chunk=await fileBase64(file.slice(offset,offset+VIDEO_CHUNK));
   await api({action:'video_chunk',id,offset,chunk});
   progress(Math.round(Math.min(offset+VIDEO_CHUNK,file.size)/file.size*100));
 }
 return {video_upload_id:id};
}
function Evidence({r,src,video=false,className='evidence-large',alt='Prueba del registro'}){
 if(r?.manual_no_evidence&&!src)return <div className="manual-proof"><Icon name="shield" size={19}/><span>Registro oficial del Comité · sin foto ni video adjunto</span></div>;
 const url=src||('/api/olympics?evidence='+r.id+'&v='+encodeURIComponent(r.reviewed_at||r.created_at||''));
 return video||r?.video_mime?<video className={className} src={url} controls playsInline preload="metadata"/>:<img className={className} src={url} alt={alt} loading="lazy"/>;
}
function MediaPicker({proof,setProof,busy,setBusy,onError,optional=false}){
 const objectUrl=useRef(null);
 useEffect(()=>()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current)},[]);
 async function select(e){
   const file=e.target.files?.[0];e.target.value='';if(!file)return;
   onError('');setBusy(true);
   try{
     let next;
     if(file.type.startsWith('image/'))next={src:await photoData(file)};
     else{const mime=videoMime(file.type,file.name);if(!mime)throw Error('Elegí una foto o un video MP4, MOV o WebM.');if(file.size>VIDEO_LIMIT)throw Error('El video supera los 20 MB. Recortalo a un clip más corto.');next={src:URL.createObjectURL(file),file,mime};}
     if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);
     objectUrl.current=next.file?next.src:null;setProof(next);
   }catch(err){onError(err.message)}finally{setBusy(false)}
 }
 return <div className="media-picker">
  {proof&&<div className="media-preview"><Evidence src={proof.src} video={!!proof.file} alt="Prueba seleccionada"/><button type="button" className="text-button" onClick={()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=null;setProof(null)}} disabled={busy}>{optional?'Conservar prueba actual':'Quitar prueba'}</button></div>}
  <div className="media-options">
  <label className="media-option"><Icon name="camera"/><b>Sacar foto</b><input type="file" accept="image/*" capture="environment" disabled={busy} onChange={select}/></label>
  <label className="media-option"><span aria-hidden="true">▶</span><b>Grabar video</b><input type="file" accept="video/*" capture="environment" disabled={busy} onChange={select}/></label>
  <label className="media-option"><Icon name="plus"/><b>Galería</b><input type="file" accept="image/*,video/*" disabled={busy} onChange={select}/></label>
  </div><p className="small-note">Foto o video de hasta 20 MB (MP4, MOV o WebM).</p>
 </div>;
}
function SubmitForm({disciplines,d,initialValue='',kindDefault='mark',onlyKind,challenges,done,admin=false}){
 disciplines=disciplines.filter(x=>!onlyKind||allowsKind(x,onlyKind));
 const [sport,S]=useState(d?.id||disciplines[0]?.id),[selectedKind,K]=useState(kindDefault),[value,V]=useState(initialValue),[evidence,F]=useState(null),[progress,PG]=useState(null),[athleteName,AN]=useState(''),[team,TM]=useState(''),[note,N]=useState(''),[date,D]=useState(today()),[challenge,C]=useState(''),[busy,B]=useState(false),[err,X]=useState('');
 const disc=disciplines.find(x=>x.id===Number(sport));
 const kind=onlyKind|| (allowsKind(disc,selectedKind)?selectedKind:allowsKind(disc,'mark')?'mark':'crown');
 const open=challenges.filter(c=>c.discipline_id===disc?.id&&c.status==='open');
 useEffect(()=>{C('');AN('');TM('')},[sport]);
 async function submit(e){e.preventDefault();B(true);PG(null);X('');try{const proof=await uploadProof(evidence,PG);await api({action:'submit',discipline_id:Number(sport),kind,value,event_at:date,note,...proof,...(kind==='crown'&&isCup(disc)?{co_champions:team,...(admin&&athleteName.trim()?{athlete_name:athleteName}:{})}:{}),...(challenge&&kind==='crown'?{challenge_id:challenge}:{})});done('¡Registro enviado al Comité Olímpico! Quedó pendiente de validación.')}catch(e){X(e.message)}finally{B(false);PG(null)}}

 if(!disc)return <div className="empty">No hay disciplinas habilitadas para este tipo de registro.</div>;
 return <form onSubmit={submit}><label>Disciplina<select value={sport} disabled={!!d} onChange={e=>S(Number(e.target.value))}>{disciplines.map(x=><option key={x.id} value={x.id}>{x.icon} {x.name}</option>)}</select></label>{!onlyKind&&competitionMode(disc)==='both'&&<label>Tipo de registro<select value={kind} onChange={e=>K(e.target.value)}><option value="mark">Marca personal / récord histórico</option><option value="crown">Campeonato / corona conquistada</option></select></label>}{kind==='crown'&&open.length>0&&<label>Desafío<select value={challenge} onChange={e=>C(e.target.value)}><option value="">Campeonato (sin desafío)</option>{open.map(x=><option key={x.id} value={x.id}>Contra {x.champion_name}</option>)}</select></label>}{kind==='crown'&&isCup(disc)&&<>{admin&&<label>Campeón principal <small>(si registrás a otra persona)</small><input value={athleteName} onChange={e=>AN(e.target.value)} placeholder="Dejá vacío si sos vos" maxLength={60}/></label>}<label>Otros campeones <small>(opcional)</small><input value={team} onChange={e=>TM(e.target.value)} placeholder="Nombres separados por coma" maxLength={650}/></label></>}{disc?.direction!=='match'&&<label>Resultado {disc?.unit&&'('+disc.unit+')'}{kind==='crown'&&<small> opcional</small>}<input type="number" step="0.001" min="0" value={value} onChange={e=>V(e.target.value)} required={kind==='mark'} placeholder="0"/></label>}<label>Fecha<input type="date" required max={today()} value={date} onChange={e=>D(e.target.value)}/></label><div className="proof-instruction"><Icon name="camera"/><div><b>Foto o video obligatorio</b><p>{kind==='crown'?'Si destronaste a alguien, inmortalizá al campeón con la corona y el destronado arrodillado a su lado.':'Adjuntá una foto o video que demuestre el resultado o la marca personal.'}</p></div></div><MediaPicker proof={evidence} setProof={F} busy={busy} setBusy={B} onError={X}/><label>Comentario <small>opcional</small><textarea value={note} maxLength={400} onChange={e=>N(e.target.value)} placeholder="Detalles de la prueba"/></label>{err&&<div className="error">{err}</div>}<button className="primary wide" disabled={busy||!evidence}>{busy?(progress!==null?'Subiendo video '+progress+'%…':'Procesando…'):'Enviar al Comité Olímpico'}</button></form>
}
const modeLabel={record:'Récord',crown:'Corona',both:'Récord y corona'};
function DisciplineForm({d,hasHistory=false,done}){
 const [busy,B]=useState(false),[err,X]=useState(''),[direction,S]=useState(d?.direction||'higher'),[mode,M]=useState(d?competitionMode(d):'record'),[metric,G]=useState(d?.metric||'');
 function changeMode(next){
   M(next);
   if(!hasHistory){
      if(next==='crown'){S('match');if(!metric||metric==='Mayor resultado'||metric==='Menor tiempo')G('Último ganador')}
      else if(direction==='match'){S('higher');if(!metric||metric==='Último ganador')G('Mayor resultado')}
   }
 }
 return <form onSubmit={async e=>{e.preventDefault();B(true);X('');try{await api({action:d?'edit_discipline':'discipline',id:d?.id,...Object.fromEntries(new FormData(e.target)),competition_mode:mode,direction,metric,unit:hasHistory?d.unit:direction==='match'?'':new FormData(e.target).get('unit')||''});done(d?'Disciplina actualizada.':'Disciplina agregada.')}catch(e){X(e.message)}finally{B(false)}}}>
 <label>Nombre<input name="name" defaultValue={d?.name||''} required maxLength={80}/></label>
 <label>Emoji<input name="icon" defaultValue={d?.icon||'🏅'} maxLength={12}/></label>
 <fieldset className="mode-field"><legend>Tipo de competencia</legend>
 <div className="mode-options">{[['record','trophy','Récord','Se mide una marca'],['crown','crown','Corona','Se desafía al campeón'],['both','medal','Ambas','Récord y corona por separado']].map(([v,ic,label,desc])=><label key={v} className={'mode-option'+(mode===v?' chosen':'')}><input type="radio" name="competition_type" value={v} checked={mode===v} onChange={()=>changeMode(v)}/><Icon name={ic} size={19}/><span><b>{label}</b><small>{desc}</small></span></label>)}</div>
 </fieldset>
 <label>{mode==='crown'?'Cómo se define el ganador':'Cómo se mide'}<input name="metric" value={metric} onChange={e=>G(e.target.value)} required maxLength={100} placeholder={mode==='crown'?'Último ganador':'Mayor puntaje, menor tiempo…'}/></label>
 {(mode!=='crown'||hasHistory||direction!=='match')&&<label>Forma de medición<select value={direction} disabled={hasHistory} onChange={e=>S(e.target.value)}><option value="higher">Mayor resultado</option><option value="lower">Menor resultado</option>{mode==='crown'&&<option value="match">Solo ganador</option>}</select></label>}
 {direction!=='match'&&<label>Unidad<input name="unit" defaultValue={d?.unit||''} disabled={hasHistory} maxLength={25} placeholder="s, pts, goles"/></label>}
 {hasHistory&&<p className="small-note">La forma de medición y la unidad se mantienen para no alterar las marcas históricas. Podés cambiar el tipo de competencia sin borrar el historial.</p>}
 {err&&<div className="error" role="alert">{err}</div>}<button className="primary wide" disabled={busy}>{busy?'Guardando…':d?'Guardar cambios':'Agregar disciplina'}</button></form>
}
function ReviewForm({r,disc,disciplines,participants,done}){
 const [reason,R]=useState(''),[value,V]=useState(r.value??''),[date,D]=useState(r.event_at),[note,N]=useState(r.note||''),[editing,E]=useState(false),[busy,B]=useState(false),[err,X]=useState('');
 const [athlete,A]=useState(r.athlete_id),[athleteName,AN]=useState(''),[submitter,U]=useState(r.submitted_by),[submitterName,UN]=useState(''),[defeated,F]=useState(r.defeated_id||''),[defeatedName,FN]=useState(''),[sport,S]=useState(r.discipline_id),[kind,K]=useState(r.kind),[photo,P]=useState(null),[team,TM]=useState((r.co_champion_names||[]).join(', ')),[progress,PG]=useState(null),[detach,DE]=useState(false);
 const current=disciplines.find(d=>d.id===Number(sport));
 const editable=['pending','approved'].includes(r.status);
 const personFields=(id,name,key)=>id==='new'?{[key==='athlete_id'?'athlete_name':key==='submitted_by'?'submitter_name':'defeated_name']:name}:{[key]:id||null};
 async function act(action,status,revoke=false){B(true);X('');PG(null);try{const replacement=photo&&action==='rectify'&&!revoke?await uploadProof(photo,PG):{};await api({action,id:r.id,status,revoke,reason,value,event_at:date,note,...(action==='rectify'&&!revoke?{discipline_id:Number(sport),kind,...personFields(athlete,athleteName,'athlete_id'),...personFields(submitter,submitterName,'submitted_by'),...(kind==='crown'?personFields(defeated,defeatedName,'defeated_id'):{defeated_id:null}),detach_challenge:detach,co_champions:kind==='crown'&&isCup(current)?team:'',...replacement}:{})});done(action==='rectify'?(revoke?'Registro anulado.':'Registro rectificado. Las tablas se actualizaron.'):'Decisión del Comité registrada.')}catch(e){X(e.message)}finally{B(false);PG(null)}}
 function personSelect(label,id,setId,name,setName,optional=false){return <><label>{label}<select value={id} required={!optional} onChange={e=>setId(e.target.value)}>{optional&&<option value="">Sin rival registrado</option>}{participants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value="new">+ Escribir otro nombre</option></select></label>{id==='new'&&<label>Nombre<input required maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="Nombre o apodo"/></label>}</>}
 return <div className="review-form">
 <Evidence r={r}/>
 <div className="review-summary"><span className={'status '+r.status}>{statusLabel[r.status]}</span><h3>{r.kind==='crown'?championNames(r):r.athlete_name} · {disc?.name}</h3><p>{r.kind==='crown'?'👑 Corona':fmt(r.value,disc?.unit)} · {r.event_at}</p>{r.defeated_name&&<p>Campeón destronado: {r.defeated_name}</p>}<p className="muted">Cargado por: {r.submitter_name||r.athlete_name}</p>{r.note&&<p>{r.note}</p>}{r.review_note&&<p>Última decisión: {r.review_note}</p>}</div>
 {editing&&editable?<form onSubmit={e=>{e.preventDefault();act('rectify')}}>
 <h3>Rectificar registro</h3>
 {personSelect('Participante / titular de la marca',athlete,A,athleteName,AN)}
 {personSelect('Cargado por',submitter,U,submitterName,UN)}
 <label>Disciplina<select value={sport} onChange={e=>{const id=Number(e.target.value);S(id);const next=disciplines.find(d=>d.id===id);if(!allowsKind(next,kind))K(allowsKind(next,'mark')?'mark':'crown')}}>{disciplines.map(d=><option key={d.id} value={d.id}>{d.icon} {d.name}</option>)}</select></label>
 <label>Tipo de registro<select value={kind} onChange={e=>K(e.target.value)}>{(allowsKind(current,'mark')||(Number(sport)===r.discipline_id&&r.kind==='mark'))&&<option value="mark">Récord / marca</option>}{(allowsKind(current,'crown')||(Number(sport)===r.discipline_id&&r.kind==='crown'))&&<option value="crown">Corona</option>}</select></label>
 {kind==='crown'&&isCup(current)&&<label>Otros campeones<input value={team} onChange={e=>TM(e.target.value)} placeholder="Nombres separados por coma" maxLength={650}/></label>}{kind==='crown'&&personSelect('Campeón destronado',defeated,F,defeatedName,FN,true)}
 {current?.direction!=='match'&&<label>Resultado {current?.unit&&'('+current.unit+')'}<input type="number" min="0" step="0.001" required={kind==='mark'} value={value} onChange={e=>V(e.target.value)}/></label>}
 {r.challenge_id&&<label className="inline-check"><input type="checkbox" checked={detach} onChange={e=>DE(e.target.checked)}/> Desvincular el desafío si estoy corrigiendo la disciplina, el tipo o los participantes</label>}
 <label>Fecha<input type="date" required max={today()} min="1900-01-01" value={date} onChange={e=>D(e.target.value)}/></label>
 <label>Comentario del resultado<textarea value={note} maxLength={400} onChange={e=>N(e.target.value)}/></label>
 <p><b>Reemplazar prueba (opcional)</b></p><MediaPicker proof={photo} setProof={P} busy={busy} setBusy={B} onError={X} optional/>
 <label>Motivo de la rectificación <small>(obligatorio)</small><textarea required value={reason} onChange={e=>R(e.target.value)} maxLength={400} placeholder="Por qué se modifica esta marca"/></label>
 <p className="small-note">La prueba actual se conserva si no elegís otra. La rectificación queda auditada. {r.status==='pending'?'La solicitud seguirá pendiente hasta que la apruebes.':'Las tablas se recalculan automáticamente.'}</p>
 {err&&<div className="error" role="alert">{err}</div>}<div className="review-actions"><button type="submit" disabled={busy||!reason.trim()} className="primary">{progress!==null?'Subiendo video '+progress+'%…':'Guardar rectificación'}</button><button type="button" className="secondary" disabled={busy} onClick={()=>{E(false);X('');R('');V(r.value??'');D(r.event_at);N(r.note||'');A(r.athlete_id);U(r.submitted_by);F(r.defeated_id||'');S(r.discipline_id);K(r.kind);P(null);TM((r.co_champion_names||[]).join(', '));DE(false);AN('');UN('');FN('')}}>Cancelar</button></div></form>:<>
 {editable&&<label>{r.status==='pending'?'Comentario del Comité (opcional)':'Motivo para anular (obligatorio)'}<textarea value={reason} onChange={e=>R(e.target.value)} maxLength={400}/></label>}
 {err&&<div className="error" role="alert">{err}</div>}<div className="review-actions">{r.status==='pending'&&<>{!allowsKind(disc,r.kind)&&<p className="small-note">Este tipo de competencia está deshabilitado. Habilitalo o rectificá el registro antes de aprobar.</p>}<button disabled={busy||!allowsKind(disc,r.kind)} className="primary" onClick={()=>act('review','approved')}>Aprobar</button><button disabled={busy} className="secondary" onClick={()=>act('review','rejected')}>Rechazar</button></>}{editable&&<button disabled={busy} className="secondary" onClick={()=>{E(true);X('')}}>Editar registro</button>}{r.status==='approved'&&<button disabled={busy||!reason.trim()} className="danger" onClick={()=>{if(window.confirm('¿Anular definitivamente este registro? Dejará de contar como marca oficial.'))act('rectify',null,true)}}>Anular registro</button>}</div></>}
 </div>
}
function OfficialForm({d,kind,r,participants,done}){
 const [athlete,A]=useState(r?.athlete_id||''),[name,N]=useState(''),[value,V]=useState(r?.value??''),[date,D]=useState(r?.event_at||today()),[team,TM]=useState((r?.co_champion_names||[]).join(', ')),[note,NT]=useState(r?.note||''),[proof,P]=useState(null),[detach,DE]=useState(false),[busy,B]=useState(false),[err,X]=useState(''),[progress,PG]=useState(null);
 const current=kind==='mark'?d.record:d.lastCrown;
 async function save(e){
   e.preventDefault();B(true);PG(null);X('');
   try{
     if(!r)validateNewOfficial(kind,value,date,d,current);
     const media=proof?await uploadProof(proof,PG):{};
     await api({action:r?'official_edit':'official_create',...(r?{id:r.id,detach_challenge:detach}:{discipline_id:d.id,kind}),...(athlete==='new'?{athlete_name:name}:{athlete_id:athlete}),value,event_at:date,note,co_champions:kind==='crown'&&isCup(d)?team:'',...media});
     done(r?'Titular actualizado.':'Registro oficial publicado. No requiere aprobación.');
   }catch(e){X(e.message)}finally{B(false);PG(null)}
 }
 const changeLinked=r?.challenge_id&&(athlete!==r.athlete_id);
 return <form className="official-form" onSubmit={save}>
 <div className="official-context"><span className="sport-icon">{d.icon}</span><div><b>{d.name}</b><p>{kind==='mark'?'Récord oficial':'Corona oficial'}</p></div><span className="official-tag"><Icon name="shield" size={14}/> Comité</span></div>
 <label>{kind==='mark'?'Poseedor del récord':'Campeón principal'}<select value={athlete} onChange={e=>{A(e.target.value);DE(false)}} required><option value="">Elegí a la persona</option>{participants.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}<option value="new">+ Agregar otro nombre</option></select></label>
 {athlete==='new'&&<label>Nombre del participante<input required value={name} onChange={e=>N(e.target.value)} placeholder="Nombre o apodo" maxLength={60}/></label>}
 {kind==='crown'&&isCup(d)&&<label>Otros campeones <small>opcional</small><input value={team} onChange={e=>TM(e.target.value)} placeholder="Nombres separados por coma" maxLength={650}/></label>}
 {d.direction!=='match'&&<label>{kind==='mark'?'Marca del récord':'Resultado (opcional)'} {d.unit&&'· '+d.unit}<input type="number" inputMode="decimal" min={d.direction==='lower'?'.001':'0'} step="0.001" required={kind==='mark'} value={value} onChange={e=>V(e.target.value)} placeholder="0"/></label>}
 <label>Fecha de la prueba<input type="date" required min="1900-01-01" max={today()} value={date} onChange={e=>D(e.target.value)}/></label>
 {!r&&current&&<p className="small-note">{kind==='mark'?'Récord actual: '+fmt(current.value,d.unit)+' · '+current.athlete_name+'. La nueva marca debe superarlo.':'Último campeonato: '+championNames(current)+' · '+formatDate(current.event_at)+'. La nueva corona conserva el historial anterior.'}</p>}
 {kind==='crown'&&<p className="small-note">La corona vence 365 días después de la fecha registrada.</p>}
 {r&&kind==='mark'&&<p className="small-note">Si cambiás la marca, se recalcula el récord según los resultados históricos.</p>}
 {changeLinked&&<label className="inline-check"><input type="checkbox" checked={detach} onChange={e=>DE(e.target.checked)} required/> Desvincular el desafío original para corregir el titular.</label>}
 <details className="official-details"><summary>Agregar comentario o prueba (opcional)</summary><label>Comentario<textarea value={note} onChange={e=>NT(e.target.value)} maxLength={400} placeholder="Detalles de la prueba"/></label><MediaPicker proof={proof} setProof={P} busy={busy} setBusy={B} onError={X} optional/>{r&&!r.manual_no_evidence&&<p className="small-note">Se conserva la prueba anterior si no adjuntás otra.</p>}</details>
 <p className="official-approval"><Icon name="shield" size={18}/> Se publica directamente como registro oficial del Comité.</p>
 {err&&<div className="error" role="alert">{err}</div>}
 <button className="primary wide" type="submit" disabled={busy||!athlete||(athlete==='new'&&!name.trim())||(changeLinked&&!detach)}>{busy?(progress!==null?'Subiendo video '+progress+'%…':'Guardando…'):r?'Guardar cambios':'Publicar '+(kind==='mark'?'récord':'corona')}</button>
 </form>;
}
function OfficialHolders({disciplines,openModal}){
 return <section className="official-holders" aria-label="Gestión de titulares">
 <div className="committee-heading"><div><h3>Titulares oficiales</h3><p>Asigná o editá un récord o una corona directamente.</p></div></div>
 {['mark','crown'].map(kind=><section key={kind} className="official-group"><h4><Icon name={kind==='mark'?'trophy':'crown'} size={19}/> {kind==='mark'?'Récords':'Coronas'}</h4>{disciplines.filter(d=>allowsKind(d,kind)).map(d=>{
 const r=kind==='mark'?d.record:d.lastCrown;
 return <article className="official-holder" key={d.id}><div className="official-holder-head"><span className="sport-icon">{d.icon}</span><div className="grow"><b>{d.name}</b><p>{r?(kind==='mark'?r.athlete_name:championNames(r)):(kind==='mark'?'Sin récord todavía':'Sin campeón todavía')}{r&&kind==='crown'&&!d.crown&&<span className="expired-holder"> · Último campeón</span>}</p></div>{r&&kind==='mark'&&<span className="holder-value">{fmt(r.value)}<small>{d.unit}</small></span>}</div>
 <div className="holder-actions">{r&&<button className="secondary" onClick={()=>openModal({type:'official',d,kind,r})}>Editar titular</button>}<button className="primary" onClick={()=>openModal({type:'official',d,kind})}><Icon name="plus" size={15}/>{r?(kind==='mark'?'Nuevo récord':'Nueva corona'):'Asignar '+(kind==='mark'?'récord':'corona')}</button></div>
 </article>
 })}{!disciplines.some(d=>allowsKind(d,kind))&&<p className="muted">No hay disciplinas habilitadas.</p>}</section>)}
 </section>
}
function commentDate(value){
 const date=new Date(value);
 return Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'}).format(date);
}
function CommentEntry({comment}){
 const initial=comment.author_name?.trim().charAt(0).toUpperCase()||'·';
 return <div className="comment-entry"><span className="comment-avatar" aria-hidden="true">{initial}</span><div className="comment-content"><div className="comment-meta"><b>{comment.author_name}</b><time dateTime={comment.created_at}>{commentDate(comment.created_at)}</time></div><p>{comment.body}</p></div></div>;
}
function CommentThread({d,kind,comments,onPost,onRefresh,collapsible=false,initialOpen=false}){
 const [open,O]=useState(!collapsible||initialOpen),[body,B]=useState(''),[busy,W]=useState(false),[err,X]=useState('');
 const entries=threadComments(comments,d.id,kind);
 const threadId='comments-'+kind+'-'+d.id;
 async function post(e){
   e.preventDefault();if(!body.trim()||busy)return;W(true);X('');
   try{await onPost({discipline_id:d.id,kind,body});B('')}catch(e){X(e.message)}finally{W(false)}
 }
 return <section className={'comment-thread'+(collapsible?' collapsible':'')} aria-label={'Comentarios de '+d.name}>
 {collapsible?<button type="button" className="comment-toggle" aria-expanded={open} aria-controls={threadId} onClick={()=>{O(!open);if(!open)onRefresh()}}><Icon name="comment" size={18}/><b>Comentarios</b><span className="comment-count">{entries.length}</span><span className="comment-chevron" aria-hidden="true">{open?'⌃':'⌄'}</span></button>:<h4 className="comment-heading"><Icon name="comment" size={18}/> Comentarios <span className="comment-count">{entries.length}</span></h4>}
 {open&&<div className="comment-panel" id={threadId}>
 <form className="comment-form" onSubmit={post}><textarea required maxLength={COMMENT_LIMIT} value={body} onChange={e=>B(e.target.value)} placeholder="Escribí un comentario…" aria-label="Escribí un comentario" rows={2}/><div className="comment-submit"><small>{body.length}/{COMMENT_LIMIT}</small><button type="submit" className="primary" disabled={busy||!body.trim()}>{busy?'Publicando…':'Comentar'}</button></div>{err&&<div className="error" role="alert">{err}</div>}</form>
 <div className="comment-feed" aria-live="polite">{entries.length?entries.map(c=><CommentEntry key={c.id} comment={c}/>):<p className="comment-empty">Todavía no hay comentarios. ¡Abrí la conversación!</p>}</div>
 </div>}
 </section>;
}
function CommentModeration({comments,onModerate}){
 const [filter,F]=useState('all'),[busy,B]=useState(null),[err,X]=useState('');
 const entries=comments.filter(c=>filter==='all'||(filter==='hidden'?c.hidden:!c.hidden));
 async function moderate(c){B(c.id);X('');try{await onModerate(c.id,!c.hidden)}catch(e){X(e.message)}finally{B(null)}}
 return <section className="moderation-section"><div className="committee-heading"><div><h3>Moderación de comentarios</h3><p>Los comentarios se publican directamente. Ocultá o restaurá los que necesites.</p></div></div>
 <div className="moderation-filters" aria-label="Filtrar comentarios">{[['all','Todos'],['visible','Visibles'],['hidden','Ocultos']].map(([v,label])=><button key={v} type="button" className={filter===v?'primary':'secondary'} onClick={()=>F(v)} aria-pressed={filter===v}>{label}</button>)}</div>
 {err&&<div className="error" role="alert">{err}</div>}
 {entries.length?entries.map(c=><article className={'moderation-card'+(c.hidden?' hidden-comment':'')} key={c.id}><div className="moderation-context"><span>{c.kind==='mark'?'Récord':'Corona'} · {c.discipline_name}</span><span className={'status '+(c.hidden?'revoked':'approved')}>{c.hidden?'Oculto':'Publicado'}</span></div><CommentEntry comment={c}/><button type="button" className="secondary small" disabled={busy!==null} onClick={()=>moderate(c)}>{busy===c.id?'Guardando…':c.hidden?'Restaurar comentario':'Ocultar comentario'}</button></article>):<div className="empty">No hay comentarios {filter==='hidden'?'ocultos':filter==='visible'?'visibles':''}.</div>}
 </section>;
}
function Committee({data,pending,recordRow,openModal,section,setSection,onModerate}){
 const [sport,S]=useState('all'),[query,Q]=useState(''),[status,T]=useState('all');
 const official=data.results.filter(r=>r.status==='approved');
 const archived=data.results.filter(r=>['rejected','revoked'].includes(r.status));
 const results=(section==='pending'?pending:section==='records'?[...official,...archived]:[]).filter(r=>(sport==='all'||r.discipline_id===Number(sport))&&(section!=='records'||status==='all'||r.status===status)&&(!query.trim()||[r.athlete_name,r.defeated_name,data.disciplines.find(d=>d.id===r.discipline_id)?.name].some(x=>x?.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')))));
 return <div className="committee-panel">
 <div className="committee-tabs" aria-label="Gestión del Comité">{[['holders','Titulares',null],['pending','Solicitudes',pending.length],['records','Registros',official.length+archived.length],['disciplines','Disciplinas',data.disciplines.length],['comments','Comentarios',data.comments?.filter(c=>!c.hidden).length||0]].map(([key,label,count])=><button key={key} className={section===key?'active':''} aria-pressed={section===key} onClick={()=>{setSection(key);S('all');Q('');T('all')}}><span>{label}</span>{count!==null&&<b>{count}</b>}</button>)}</div>
 {section==='comments'?<CommentModeration comments={data.comments||[]} onModerate={onModerate}/>:section==='holders'?<OfficialHolders disciplines={data.disciplines} openModal={openModal}/>:section==='disciplines'?<><div className="committee-heading"><div><h3>Disciplinas olímpicas</h3><p>Definí sus reglas de medición.</p></div><button className="primary" onClick={()=>openModal({type:'discipline'})}><Icon name="plus" size={17}/> Nueva disciplina</button></div>{data.disciplines.map(d=><article className="history-row" key={d.id}><span className="sport-icon">{d.icon}</span><div className="grow"><b>{d.name}</b><div className="muted">{d.metric}{d.unit?' · '+d.unit:''}</div><span className={'mode-tag '+competitionMode(d)}>{modeLabel[competitionMode(d)]}</span></div><button className="secondary small" onClick={()=>openModal({type:'discipline',d})}>Editar</button></article>)}</>:<>
 <div className="committee-heading"><div><h3>{section==='pending'?'Solicitudes pendientes':'Registros del Comité'}</h3><p>{section==='pending'?'Revisá la prueba y aprobá o rechazá cada solicitud.':'Consultá y rectificá las marcas y coronas ya registradas.'}</p></div></div>
 <div className="committee-filters"><label>Buscar<input type="search" placeholder="Nombre o disciplina" value={query} onChange={e=>Q(e.target.value)}/></label><label>Disciplina<select value={sport} onChange={e=>S(e.target.value)}><option value="all">Todas</option>{data.disciplines.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>{section==='records'&&<label>Estado<select value={status} onChange={e=>T(e.target.value)}><option value="all">Todos</option><option value="approved">Validados</option><option value="rejected">Rechazados</option><option value="revoked">Anulados</option></select></label>}</div>
 {results.length?results.map(r=>recordRow(r,true)):<div className="empty">{section==='pending'&&!pending.length?'No hay solicitudes pendientes.':'No se encontraron registros.'}</div>}
 </>}
 </div>
}
function formatDate(value){return value?String(value).slice(0,10).split('-').reverse().join('/'):'—'}
function RecordList({disciplines,results,onRegister,onTime,onProof,comments,onPost,onRefresh,initialDiscipline}){
 const [expanded,E]=useState(initialDiscipline||null),[history,H]=useState(null);
 const records=disciplines.filter(d=>allowsKind(d,'mark'));
 return <section className="record-list" aria-label="Disciplinas con récords">{records.map(d=>{
 const r=d.record,open=expanded===d.id,tableOpen=history===d.id,commentCount=threadComments(comments,d.id,'mark').length;
 const ranking=tableOpen?rankedMarks(results.filter(item=>item.discipline_id===d.id),d.direction):[];
 return <article id={'discipline-mark-'+d.id} className={'record-item'+(open?' expanded':'')} key={d.id}>
 <button className="record-trigger" aria-expanded={open} aria-controls={'record-detail-'+d.id} onClick={()=>{E(open?null:d.id);H(null);if(!open)onRefresh()}}>
 <span className="sport-icon">{d.icon}</span><span className="record-name"><b>{d.name}</b><small>{r?<><span className="holder-label">Récord de </span>{r.athlete_name}</>:'Sin récord todavía'}</small>{commentCount>0&&<small className="record-comment-count"><Icon name="comment" size={12}/> {commentCount} {commentCount===1?'comentario':'comentarios'}</small>}</span>
 <strong className="record-value">{r?<>{fmt(r.value)}{d.unit&&<small>{d.unit}</small>}</>:'—'}</strong><span className="record-chevron" aria-hidden="true">{open?'⌃':'⌄'}</span></button>
 {open&&<div className="record-detail" id={'record-detail-'+d.id}>
 {r?<div className="record-detail-head"><div><small>POSEEDOR DEL RÉCORD</small><h3>{r.athlete_name}</h3><p>{d.metric} · {formatDate(r.event_at)}</p></div><strong className="record-value">{fmt(r.value)}{d.unit&&<small>{d.unit}</small>}</strong></div>:<p className="record-no-mark">{d.metric}. Sé la primera persona en registrar una marca.</p>}
 <div className="record-cta-row"><button className="primary" onClick={()=>d.stopwatch?onTime(d):onRegister(d)}>{d.stopwatch?<><Icon name="clock" size={17}/>{r?'Desafiar récord':'Medir mi marca'}</>:<><Icon name="plus" size={17}/> Crear registro</>}</button><button className="secondary" aria-expanded={tableOpen} onClick={()=>H(tableOpen?null:d.id)}>{tableOpen?'Ocultar tabla':'Tabla histórica'}</button></div>
 {tableOpen&&<section className="record-history"><h4>Tabla histórica · {d.name}</h4>{ranking.length?<table><thead><tr><th scope="col">#</th><th scope="col">Participante</th><th scope="col">Marca</th><th scope="col">Fecha</th></tr></thead><tbody>{ranking.map((item,index)=><tr key={item.id}><td>{index+1}</td><td><button className="table-person" onClick={()=>onProof(item,d)}>{item.athlete_name}</button></td><td>{fmt(item.value,d.unit)}</td><td>{formatDate(item.event_at)}</td></tr>)}</tbody></table>:<p className="muted">Todavía no hay marcas aprobadas.</p>}</section>}
  {r&&<figure className="record-picture"><figcaption><Icon name="camera" size={15}/>{r.manual_no_evidence?'Registro oficial':r.video_mime?'Video oficial del récord':'Foto oficial del récord'}</figcaption>{r.video_mime||r.manual_no_evidence?<Evidence r={r}/>:<button className="photo-open" aria-label={'Ver prueba del récord de '+r.athlete_name} onClick={()=>onProof(r,d)}><Evidence r={r} alt={'Prueba del récord de '+r.athlete_name}/></button>}{r.note&&<p>{r.note}</p>}</figure>}
 <CommentThread d={d} kind="mark" comments={comments} onPost={onPost} onRefresh={onRefresh}/>
 </div>}
 </article>
 })}{!records.length&&<div className="empty">Todavía no hay disciplinas con marcas medibles.</div>}</section>
}
function ChallengeBoard({d,challenges,user,onAccept,focusChallenge}){
 const [busy,B]=useState(null),[error,X]=useState('');
 const current=currentCrownChallenges(d,challenges);
 if(!current.length)return null;
 async function accept(ch){
   if(!window.confirm(user.id===ch.champion_id?'¿Aceptás el desafío de '+ch.challenger_name+'?':'¿Confirmás que '+ch.champion_name+' aceptó el desafío de '+ch.challenger_name+' fuera de la app?'))return;
   B(ch.id);X('');try{await onAccept(ch.id)}catch(e){X(e.message)}finally{B(null)}
 }
 return <section className="challenge-board" aria-label={'Desafíos vigentes de '+d.name}>
 <h4><span aria-hidden="true">⚔️</span> {current.length===1?'1 desafío vigente':current.length+' desafíos vigentes'}</h4>
 <div className="challenge-entries">{current.map(ch=>{
   const state=ch.status==='submitted'?'submitted':ch.accepted_at?'accepted':'open';
   const date=ch.accepted_at||ch.created_at;
   return <div key={ch.id} id={'challenge-'+ch.id} className={'challenge-row '+state+(focusChallenge===ch.id?' focused':'')}>
    <div className="challenge-players"><span className={'challenge-state is-'+state}>{state==='accepted'&&<span aria-hidden="true">✓ </span>}{challengeStatus(ch)}</span><b>{ch.challenger_name} <span className="challenge-versus">vs.</span> {ch.champion_name}</b>
    {date&&<time dateTime={date}>{ch.accepted_at?'Aceptado':'Registrado'} el {formatDate(isoDay(new Date(date)))}</time>}</div>
    {canAcceptChallenge(ch,user)&&<button className="secondary small" disabled={busy!==null} onClick={()=>accept(ch)}>{busy===ch.id?'Confirmando…':user.id===ch.champion_id?'Aceptar desafío':'Confirmar aceptación'}</button>}
   </div>
 })}</div>{error&&<p className="error" role="alert">{error}</p>}</section>
}
function CrownList({disciplines,openModal,comments,onPost,onRefresh,initialDiscipline,initialComments,challenges,user,onAccept,focusChallenge}){
 disciplines=disciplines.filter(d=>allowsKind(d,'crown'));
 if(!disciplines.length)return <div className="empty">Todavía no hay disciplinas habilitadas para coronas.</div>;
 return <div className="sport-grid crown-list">{disciplines.map(d=>{
 const c=d.crown,action=d.eligibility?.action;
 const own=c&&action==='own';
 return <article id={'discipline-crown-'+d.id} className="sport-card" key={d.id}>
 <header><span className="sport-icon">{d.icon}</span><div><h3>{d.name}</h3><p>Campeonato</p></div></header>
 <div className={'crown'+(c?' has-holder':'')}><Icon name="crown" size={24}/><div className="grow"><small>CORONA {c?'VIGENTE':'VACANTE'}</small><b>{c?championNames(c):d.lastCrown?championNames(d.lastCrown):'Por conquistar'}</b><p className={c?.days<=7?'soon':''}>{c?'Vence en '+c.days+' días':d.lastCrown?'Últimos campeones · corona vencida':'Nadie la ganó aún'}</p></div>
 {c&&<ChallengeBoard d={d} challenges={challenges} user={user} onAccept={onAccept} focusChallenge={focusChallenge}/>}
 {c?(own?<span className="own-crown">Tu corona</span>:<button className="challenge crown-challenge" onClick={()=>openModal({type:'challenge',d})}>{action==='resend'?'Reenviar mi desafío':action==='accepted'||action==='pending'?'Ver mi desafío':'⚔️ Desafiar'}</button>):<button className="challenge" onClick={()=>openModal({type:'submit',d,kind:'crown',onlyKind:'crown'})}>Conquistar</button>}
 </div><div className="sport-actions"><button className="text-button" onClick={()=>openModal({type:'submit',d,kind:'crown',onlyKind:'crown'})}>+ Registrar corona</button><button className="text-button" onClick={()=>openModal({type:'history',d,kind:'crown'})}>Historial →</button></div><CommentThread d={d} kind="crown" comments={comments} onPost={onPost} onRefresh={onRefresh} collapsible initialOpen={initialComments&&initialDiscipline===d.id}/></article>
 })}</div>
}
function App(){
 const [data,D]=useState(null),[loading,L]=useState(true),[error,X]=useState(''),[tab,T]=useState('records'),[committeeSection,CS]=useState('holders'),[modal,M]=useState(null),[toast,Q]=useState(''),[pushSettings,PS]=useState(false),[target,Target]=useState(null);
 const refresh=useCallback(async()=>{try{D(await api());X('')}catch(e){if(e.status===401){D(null);X('')}else X(e.message)}finally{L(false)}},[]);
 useEffect(()=>{
   const q=new URLSearchParams(location.search),next=q.get('tab'),id=Number(q.get('discipline'));
   if(next==='records'||next==='crowns'){T(next);if(Number.isInteger(id)&&id>0)Target({id,kind:next==='crowns'?'crown':'mark',comments:q.get('comments')==='1',challenge:q.get('challenge')});}
   if(q.has('invitacion'))history.replaceState(null,'',location.pathname);
   refresh()
 },[refresh]);useEffect(()=>{if(!toast)return;const t=setTimeout(()=>Q(''),4500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{if(!data?.user?.name||!target)return;const t=setTimeout(()=>(document.getElementById('challenge-'+target.challenge)||document.getElementById('discipline-'+target.kind+'-'+target.id))?.scrollIntoView({block:'start',behavior:'smooth'}),250);return()=>clearTimeout(t)},[data?.user?.name,target]);
 async function postComment(fields){
   const {comment}=await api({action:'comment_add',...fields});
   if(comment)D(prev=>prev?{...prev,comments:[comment,...(prev.comments||[]).filter(c=>c.id!==comment.id)]}:prev);
 }
 async function moderateComment(id,hidden){
   const {comment}=await api({action:'comment_moderate',id,hidden});
   D(prev=>prev?{...prev,comments:(prev.comments||[]).map(c=>c.id===id?{...c,...comment,hidden}:c)}:prev);
 }
 useEffect(()=>{const onVisible=()=>{if(document.visibilityState==='visible')refresh()};document.addEventListener('visibilitychange',onVisible);return()=>document.removeEventListener('visibilitychange',onVisible)},[refresh]);
 useEffect(()=>{if(tab!=='crowns'||!data?.user?.name)return;const tick=setInterval(()=>{if(document.visibilityState==='visible')refresh()},30000);return()=>clearInterval(tick)},[tab,data?.user?.name,refresh]);
 const done=async(msg)=>{M(null);Q(msg);await refresh()};
 const showMark=(d,v)=>M({type:'submit',d,v,kind:'mark',onlyKind:'mark'});
 async function challenge(d){try{const r=await api({action:'challenge',discipline_id:d.id});const text=crownChallengeMessage({champion:r.champion,sport:d.name,challenger:data.user.name,url:challengeLink(location.origin,d.id,r.id)});M({type:'share',d,champion:r.champion,text,existing:r.existing});await refresh()}catch(e){Q(e.message)}}
 async function acceptChallenge(id){await api({action:'challenge_accept',id});Q('¡Desafío aceptado! Notificación registrada.');await refresh()}
 const pending=data?.user?.admin?data.results.filter(r=>r.status==='pending'):[];
 const openCommittee=()=>{CS('holders');T('committee');window.scrollTo({top:0,behavior:'smooth'})};
 function recordRow(r,admin=false){const d=data.disciplines.find(x=>x.id===r.discipline_id);return <article className="history-row" key={r.id}><span className="sport-icon">{d?.icon}</span><div className="grow"><b>{r.kind==='crown'?championNames(r):r.athlete_name} · {d?.name}</b><div className="muted">{r.kind==='crown'?'👑 Corona':fmt(r.value,d?.unit)} · {r.event_at}</div><span className={'status '+r.status}>{statusLabel[r.status]}</span></div><button className="secondary small" onClick={()=>M({type:admin?'review':'proof',r,d})}>{admin?(r.status==='pending'?'Revisar':r.status==='approved'?'Editar / ver':'Ver'):r.manual_no_evidence?'Ver registro':'Ver prueba'}</button></article>}

 return <div className="shell"><header className="topbar"><div className="brand"><div className="logo"><Icon name="trophy" size={24}/></div><div><b>EL REGRESO</b><small>OLIMPIADAS MUNDIALES</small></div></div><div className="topbar-actions"><InstallApp/>{data?.user?.name&&<button className="user-button" onClick={()=>M({type:'profile'})}><span>{data.user.name.slice(0,1).toUpperCase()}</span><b>{data.user.name}</b></button>}</div></header><Hero/>
 {loading?<div className="empty">Cargando olimpiadas…</div>:!data?<><Login onSuccess={refresh}/>{error&&<div className="error">{error} <button className="text-button" onClick={refresh}>Reintentar</button></div>}</>:!data.user.name?<section className="login-panel"><h2>¡Bienvenido a El Regreso!</h2><p>Elegí cómo querés aparecer en las tablas de récords.</p><form onSubmit={async e=>{e.preventDefault();try{await api({action:'profile',name:new FormData(e.target).get('name')});refresh()}catch(e){Q(e.message)}}}><label>Nombre<input name="name" autoComplete="name" required maxLength={60}/></label><button className="primary wide">Guardar mi nombre</button></form></section>:<>
 <PushNotifications user={data.user} settings={pushSettings} onCloseSettings={()=>PS(false)}/>
 {data.user.admin&&<button className={"committee-cta"+(tab==="committee"?" current":"")} onClick={openCommittee}><span className="committee-symbol"><Icon name="shield" size={25}/></span><span className="grow"><b>Comité Olímpico</b><small>{pending.length?pending.length+" "+(pending.length===1?"solicitud pendiente":"solicitudes pendientes"):"Administrar marcas y disciplinas"}</small></span><span className="committee-arrow">{pending.length>0&&<em>{pending.length}</em>}<span>→</span></span></button>}
 <nav className="nav" aria-label="Secciones">{[['records','trophy','Récords'],['crowns','crown','Coronas'],['personal','person','Mis marcas'],['hall','medal','Salón de la Fama'],...(data.user.admin?[['committee','shield','Comité']]:[])].map(([k,ic,label])=><button key={k} className={tab===k?'selected':''} aria-current={tab===k?'page':undefined} onClick={()=>k==='committee'?openCommittee():(T(k),k==='crowns'&&refresh())}><Icon name={ic} size={17}/><span>{label}</span>{k==='committee'&&pending.length>0&&<em>{pending.length}</em>}</button>)}</nav>
 <main><div className="section-head"><div><h2>{{records:'Récords olímpicos',crowns:'Coronas vigentes',personal:'Mis marcas personales',hall:'Salón de la Fama',committee:'Comité Olímpico'}[tab]}</h2><p>{{records:'Las mejores marcas de El Regreso',crowns:'La gloria dura 365 días.',personal:'Superá tus propias marcas.',hall:'Los tres mayores conquistadores de coronas',committee:'Validaciones, pruebas y disciplinas'}[tab]}</p></div>{tab==='committee'?null:tab!=='hall'&&<button className="primary" onClick={()=>M({type:'submit',kind:tab==='crowns'?'crown':'mark',onlyKind:tab==='crowns'?'crown':tab==='records'?'mark':undefined})}><Icon name="plus" size={17}/> {tab==='crowns'?'Registrar corona':'Registrar marca'}</button>}</div>
 {tab==='records'&&<RecordList disciplines={data.disciplines} results={data.results} onRegister={showMark} onTime={d=>M({type:'timer',d})} onProof={(r,d)=>M({type:'proof',r,d})} comments={data.comments||[]} onPost={postComment} onRefresh={refresh} initialDiscipline={target?.kind==='mark'?target.id:null}/>}
 {tab==='crowns'&&<CrownList disciplines={data.disciplines} openModal={M} comments={data.comments||[]} onPost={postComment} onRefresh={refresh} initialDiscipline={target?.kind==='crown'?target.id:null} initialComments={target?.comments} challenges={data.challenges} user={data.user} onAccept={acceptChallenge} focusChallenge={target?.challenge}/>}
 {tab==='hall'&&<><div className="podium">{[0,1,2].map((i)=>{const h=data.hall[i];return <div className={'podium-card rank-'+i} key={i}><span className="rank">{['🥇','🥈','🥉'][i]}</span><h3>{h?.name||'Por conquistar'}</h3><strong>{h?.wins||0}</strong><small>coronas históricas</small></div>})}</div><p className="foot-note">Se cuentan todas las coronas aprobadas, incluso las que ya vencieron.</p></>}
 {tab==='personal'&&<><div className="personal-grid">{data.disciplines.map(d=><div key={d.id} className="personal-card"><span>{d.icon} {d.name}</span><b>{allowsKind(d,'mark')?fmt(d.personal?.value,d.unit):data.results.filter(r=>r.discipline_id===d.id&&(r.athlete_id===data.user.id||r.co_champion_ids?.includes(data.user.id))&&r.kind==='crown'&&r.status==='approved').length+' coronas'}</b>{competitionMode(d)==='both'&&<small>{data.results.filter(r=>r.discipline_id===d.id&&(r.athlete_id===data.user.id||r.co_champion_ids?.includes(data.user.id))&&r.kind==='crown'&&r.status==='approved').length} coronas</small>}</div>)}</div><h3 className="subheading">Mi historial</h3>{data.results.filter(r=>r.athlete_id===data.user.id||r.co_champion_ids?.includes(data.user.id)).map(r=>recordRow(r))}{!data.results.some(r=>r.athlete_id===data.user.id||r.co_champion_ids?.includes(data.user.id))&&<div className="empty">Todavía no tenés marcas. ¡Registrá la primera!</div>}{data.challenges.filter(c=>c.challenger_id===data.user.id).length>0&&<><h3 className="subheading">Mis desafíos</h3>{data.challenges.filter(c=>c.challenger_id===data.user.id).map(c=><div key={c.id} className="history-row"><div className="grow"><b>{data.disciplines.find(d=>d.id===c.discipline_id)?.name} · {c.champion_name}</b><p className="muted">{challengeStatus(c)}</p></div>{c.status==='open'&&allowsKind(data.disciplines.find(d=>d.id===c.discipline_id),'crown')&&<button className="secondary" onClick={()=>M({type:'submit',d:data.disciplines.find(d=>d.id===c.discipline_id),kind:'crown',onlyKind:'crown'})}>Registrar victoria</button>}</div>)}</>}</>}
 {tab==='committee'&&data.user.admin&&<Committee data={data} pending={pending} recordRow={recordRow} openModal={M} section={committeeSection} setSection={CS} onModerate={moderateComment}/>}
 </main><footer><Icon name="shield" size={15}/> Todas las marcas requieren aprobación del Comité Olímpico.</footer>
 </>}
 {toast&&<div role="status" className="toast">{toast}</div>}
 {modal&&data&&<Modal title={{official:modal.r?'Editar titular':modal.kind==='crown'?'Asignar corona':'Asignar récord',submit:modal.kind==='crown'?'Registrar corona':'Registrar marca',timer:'Desafiar récord · '+modal.d?.name,challenge:'Desafiar por la corona',share:modal.existing?'Reenviar desafío':'Desafío registrado',history:modal.d?.name,proof:'Prueba del resultado',review:'Revisión del Comité',discipline:modal.d?'Editar disciplina':'Nueva disciplina',profile:'Mi perfil'}[modal.type]} close={()=>M(null)}>
 {modal.type==='official'&&data.user.admin&&<OfficialForm key={(modal.r?.id||modal.d.id)+'-'+modal.kind} d={modal.d} kind={modal.kind} r={modal.r} participants={data.participants} done={done}/>}
 {modal.type==='submit'&&<SubmitForm key={(modal.d?.id||'all')+'-'+(modal.kind||'any')+'-'+(modal.v||'')} disciplines={data.disciplines} d={modal.d} initialValue={modal.v} kindDefault={modal.kind} onlyKind={modal.onlyKind} challenges={data.challenges.filter(c=>c.challenger_id===data.user.id)} admin={data.user.admin} done={done}/>}
 {modal.type==='timer'&&<><p>Récord actual: <b>{modal.d.record?fmt(modal.d.record.value,modal.d.unit):'Sin récord'}</b></p><Stopwatch d={modal.d} useTime={v=>showMark(modal.d,v)}/></>}
 {modal.type==='challenge'&&<><p>Corona de <b>{championNames(modal.d.crown)}</b> · {modal.d.name}</p>{modal.d.eligibility.action==='resend'?<><p>Ya tenés un desafío abierto contra este campeón. Podés reenviarlo por WhatsApp sin crear otro desafío.</p><button className="primary wide" onClick={()=>challenge(modal.d)}>Reenviar desafío por WhatsApp</button></>:modal.d.eligibility.action==='accepted'?<><p>¡Este desafío ya fue aceptado! Cuando se juegue, registrá el resultado para validarlo con el Comité.</p><button className="secondary wide" onClick={()=>M(null)}>Entendido</button></>:modal.d.eligibility.action==='pending'?<><p>Ya registraste el resultado de este desafío. El Comité tiene que validarlo antes de continuar.</p><button className="secondary wide" onClick={()=>M(null)}>Entendido</button></>:modal.d.eligibility.ok?<><p>¡Que gane el mejor! El desafío se registrará y podrás mandarle el mensaje por WhatsApp.</p><button className="primary wide" onClick={()=>challenge(modal.d)}>Confirmar y preparar WhatsApp</button></>:<><p>{modal.d.eligibility.reason} {modal.d.eligibility.days&&'Podrás registrar otro en '+modal.d.eligibility.days+' días.'}</p><button className="secondary wide" onClick={()=>M(null)}>Entendido</button></>}</>}
 {modal.type==='share'&&<><p>{modal.existing?'Este desafío ya está registrado. Elegí a ':'Elegí a '}<b>{modal.champion}</b> en WhatsApp para {modal.existing?'reenviarle':'enviarle'} esta invitación:</p><blockquote className="challenge-message">{modal.text}</blockquote><a className="primary wide" target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent(modal.text)}>{modal.existing?'Reenviar desafío por WhatsApp':'Enviar desafío por WhatsApp'}</a><button className="text-button" onClick={()=>M(null)}>Cerrar</button></>}

 {modal.type==='history'&&<><p>{modal.kind==='crown'?'Coronas oficiales':'Marcas oficiales'}</p>{data.results.filter(r=>r.discipline_id===modal.d.id&&r.status==='approved'&&(!modal.kind||r.kind===modal.kind)).map(r=>recordRow(r))}{!data.results.some(r=>r.discipline_id===modal.d.id&&r.status==='approved'&&(!modal.kind||r.kind===modal.kind))&&<div className="empty">Todavía no hay resultados.</div>}</>}
  {modal.type==='proof'&&<><Evidence r={modal.r}/><p><b>{modal.r.kind==='crown'?championNames(modal.r):modal.r.athlete_name}</b> · {modal.r.event_at} · {statusLabel[modal.r.status]}</p>{modal.r.note&&<p>{modal.r.note}</p>}</>}
 {modal.type==='review'&&<ReviewForm key={modal.r.id} r={modal.r} disc={modal.d} disciplines={data.disciplines} participants={data.participants} done={done}/>}
 {modal.type==='discipline'&&<DisciplineForm key={modal.d?.id||'new'} d={modal.d} hasHistory={!!modal.d?.has_measured_history} done={done}/>}
 {modal.type==='profile'&&<><p>{data.user.email} {data.user.admin&&'· Comité Olímpico'}</p>{data.user.admin&&<button className="secondary wide" onClick={async()=>{await navigator.clipboard.writeText(location.origin);Q('Enlace de las Olimpiadas copiado.')}}>Copiar enlace de las Olimpiadas</button>}<form onSubmit={async e=>{e.preventDefault();try{await api({action:'profile',name:new FormData(e.target).get('name')});done('Nombre actualizado.')}catch(e){Q(e.message)}}}><label>Nombre<input name="name" defaultValue={data.user.name} required maxLength={60}/></label><button className="primary wide">Guardar nombre</button></form><button className="secondary wide" onClick={()=>{M(null);PS(true);window.scrollTo({top:0,behavior:'smooth'})}}>Configurar notificaciones</button><button className="text-button" onClick={async()=>{await stopDevicePush();await auth.signOut();M(null);D(null);T('records')}}>Cerrar sesión</button></>}
 </Modal>}
 </div>
}
export default App;


