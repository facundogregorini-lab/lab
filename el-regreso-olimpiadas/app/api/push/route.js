import {after} from 'next/server';
import {createHash} from 'node:crypto';
import {authenticatedUser} from '../../../lib/auth.js';
import {db} from '../../../lib/db.js';
import {pushConfigured,sendPush,dispatchPending} from '../../../lib/push.js';
import {validPushSubscription,validPushEndpoint} from '../../../lib/notification-rules.js';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
const out=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function member(){
 const user=await authenticatedUser();
 if(!user)return null;
 const p=(await db().query('SELECT id FROM er_profiles WHERE id=$1',[user.id])).rows[0];
 return p?user:null;
}
export async function GET(req){
 try{
  const dispatch=new URL(req.url).searchParams.get('dispatch');
  // A high-entropy, hashed, expiring, one-time capability can only drain an already-authorized acceptance event; it cannot read or create anything.
  if(dispatch!==null){
    if(!/^[a-f0-9]{64}$/.test(dispatch))return out({error:'Inválido.'},404);
    const hash=createHash('sha256').update(dispatch).digest('hex');
    const event=(await db().query("UPDATE er_activity SET dispatch_key_hash=NULL WHERE dispatch_key_hash=$1 AND action='challenge_accept' AND created_at>now()-interval '20 minutes' RETURNING id",[hash])).rows[0];
    if(!event)return out({error:'No disponible.'},404);
    await dispatchPending(event.id);return out({ok:true});
  }
  if(!await member())return out({error:'Ingresá con tu correo.'},401);
  return out({configured:pushConfigured(),publicKey:pushConfigured()?process.env.VAPID_PUBLIC_KEY:null});
 }catch{ return out({error:'No pudimos conectar las notificaciones.'},500); }
}
export async function POST(req){
 try{
  const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return out({error:'Origen inválido.'},403);
  const user=await member();if(!user)return out({error:'Ingresá con tu correo.'},401);
  const b=await req.json();
  if(b.action==='unsubscribe'){
    if(!validPushEndpoint(b.endpoint))return out({error:'Suscripción inválida.'},400);
    await db().query('UPDATE er_push_subscriptions SET enabled=false,updated_at=now() WHERE endpoint=$1 AND profile_id=$2',[b.endpoint,user.id]);
    return out({ok:true});
  }
  if(!pushConfigured())return out({error:'Notificaciones pendientes de configuración.'},503);
  if(b.action==='subscribe'){
    let sub;try{sub=validPushSubscription(b.subscription)}catch(e){return out({error:e.message},400)}
    await db().query('INSERT INTO er_push_subscriptions(profile_id,endpoint,p256dh,auth_key) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET profile_id=EXCLUDED.profile_id,p256dh=EXCLUDED.p256dh,auth_key=EXCLUDED.auth_key,enabled=true,updated_at=now()',[user.id,sub.endpoint,sub.p256dh,sub.auth]);
    after(()=>dispatchPending().catch(()=>console.warn('Olympics push retry failed')));
    return out({ok:true});
  }
  if(b.action==='test'){
    if(!validPushEndpoint(b.endpoint))return out({error:'Suscripción inválida.'},400);
    const sub=(await db().query('SELECT id,endpoint,p256dh,auth_key FROM er_push_subscriptions WHERE endpoint=$1 AND profile_id=$2 AND enabled',[b.endpoint,user.id])).rows[0];
    if(!sub)return out({error:'Activá las notificaciones de este dispositivo primero.'},400);
    try{await sendPush(sub,{title:'🏆 El Regreso',body:'¡Las notificaciones están habilitadas!',url:'/',tag:'er-test-'+Date.now()})}
    catch(e){if([404,410].includes(e.statusCode)){await db().query('UPDATE er_push_subscriptions SET enabled=false WHERE id=$1',[sub.id]);return out({error:'La suscripción venció. Volvé a activarla.'},409)}return out({error:'No pudimos enviar la prueba. Intentá nuevamente.'},502)}
    return out({ok:true});
  }
  return out({error:'Acción inválida.'},400);
 }catch(e){console.warn('Olympics push API failed');return out({error:'No pudimos completar la operación.'},500)}
}
