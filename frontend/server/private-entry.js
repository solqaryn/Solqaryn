'use strict';
const { classifyStorefrontAddress } = require('./storefront-address');
const {QA}=require('./hosting-publication-binding');
const MODES=Object.freeze({slug:'slug',subdomain:'subdominio',custom:'dominio'});
const CODE=/^[0-9a-f]{64}$/;
const SCRIPT="document.getElementById('entrada').submit()";
const HASH=require('node:crypto').createHash('sha256').update(SCRIPT).digest('base64');
// No almacenamiento de credenciales, cookies ni tokens de recuperación.
const RECOVERY_SCRIPT=`(()=>{
 const q=id=>document.getElementById(id), login=q('login-form'), panel=q('recuperacion'), aviso=q('rec-aviso');
 let referencia='',token='',expira=0,nonce='',busy=false,canalesDisponibles=[];
 const puedeSolicitar=()=>!busy&&canalesDisponibles.includes(Number(q('rec-canal').value))&&q('rec-identificador').value.trim().length>0&&q('rec-identificador').value.length<=150;
 const sincronizarCanales=()=>{q('rec-canal').disabled=busy||canalesDisponibles.length===0;q('rec-enviar').disabled=!puedeSolicitar();};
 const show=etapa=>{for(const e of ['solicitar','confirmar','restablecer'])q('rec-'+e).hidden=e!==etapa;};
 const limpiar=()=>{referencia='';token='';expira=0;nonce='';for(const e of ['rec-identificador','rec-codigo','rec-clave','rec-repetir'])q(e).value='';};
 const abrir=(cargar=true)=>{login.hidden=true;q('rec-abrir').hidden=true;panel.hidden=false;show('solicitar');if(cargar)void canales();};
 const cerrar=()=>{limpiar();aviso.textContent='';panel.hidden=true;login.hidden=false;q('rec-abrir').hidden=false;};
 async function enviar(op,datos){
  if(busy)throw Error();busy=true;panel.setAttribute('aria-busy','true');
  for(const b of panel.querySelectorAll('button'))b.disabled=true;sincronizarCanales();
  try{const r=await fetch(location.pathname,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({operacion:op,datos})});
   const j=await r.json();if(!r.ok||j.success!==true)throw Error();return j.data;
  }finally{busy=false;panel.removeAttribute('aria-busy');for(const b of panel.querySelectorAll('button'))b.disabled=false;sincronizarCanales();}
 }
 async function canales(){const selector=q('rec-canal');canalesDisponibles=[];selector.replaceChildren();sincronizarCanales();try{const d=await enviar('canales',{});if(!Array.isArray(d?.canales)||d.canales.some(c=>![1,2,3].includes(c))||new Set(d.canales).size!==d.canales.length)throw Error();for(const c of d.canales){const o=document.createElement('option');o.value=String(c);o.textContent=c===1?'Correo electrónico':c===2?'SMS':'WhatsApp';selector.append(o);}canalesDisponibles=[...d.canales];if(!d.canales.length)aviso.textContent='No hay canales de recuperación disponibles en esta dirección.';}catch{error();}finally{sincronizarCanales();}}
 const error=()=>{aviso.textContent='No fue posible completar la recuperación. Comprueba los datos o vuelve a comenzar.';};
 async function comprobar(prueba){try{const d=await enviar('confirmar',{referencia,comprobante:prueba});
  if(typeof d?.tokenRecuperacion!=='string'||!(/^[a-f0-9]{32}\\.[a-f0-9]{64}$/).test(d.tokenRecuperacion)||!Number.isFinite(Date.parse(d.expiraUtc))||Date.parse(d.expiraUtc)<=Date.now())throw Error();
  token=d.tokenRecuperacion;expira=Date.parse(d.expiraUtc);referencia='';show('restablecer');aviso.textContent='';
 }catch{error();}}
 q('rec-abrir').addEventListener('click',()=>abrir());q('rec-cerrar').addEventListener('click',cerrar);
 q('rec-reinicio').addEventListener('click',()=>{limpiar();show('solicitar');aviso.textContent='';void canales();});
 q('rec-identificador').addEventListener('input',sincronizarCanales);q('rec-canal').addEventListener('change',sincronizarCanales);
 q('rec-solicitar').addEventListener('submit',async e=>{e.preventDefault();if(!puedeSolicitar())return;try{nonce=nonce||crypto.randomUUID();const d=await enviar('solicitar',{identificador:q('rec-identificador').value.trim(),canal:Number(q('rec-canal').value),nonce});
  if(typeof d?.referencia!=='string'||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i).test(d.referencia))throw Error();
  referencia=d.referencia;nonce='';q('rec-identificador').value='';show('confirmar');aviso.textContent='Si el acceso y el canal son válidos, recibirás instrucciones.';
 }catch{error();}});
 q('rec-confirmar').addEventListener('submit',e=>{e.preventDefault();if(busy)return;const prueba=q('rec-codigo').value;q('rec-codigo').value='';if(/^[0-9]{6}$/.test(prueba)&&referencia)void comprobar(prueba);else error();});
 q('rec-restablecer').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const clave=q('rec-clave').value;if(!token||Date.now()>=expira||clave!==q('rec-repetir').value)return error();
  q('rec-clave').value='';q('rec-repetir').value='';try{const d=await enviar('restablecer',{tokenRecuperacion:token,nuevaPassword:clave});if(d?.restablecida!==true)throw Error();cerrar();q('login-aviso').textContent='Contraseña actualizada. Inicia sesión nuevamente.';}
  catch{limpiar();show('solicitar');error();}});
 const fragmento=location.hash;if(fragmento.startsWith('#recuperar')||fragmento.startsWith('#prueba')){
  try{history.replaceState(history.state,'',location.pathname+location.search);}catch{return;}
  const m=/^#recuperar=([a-f0-9]{32})&prueba=([a-f0-9]{64})$/.exec(fragmento);if(m&&m[1]!=='0'.repeat(32)){abrir(false);const id=m[1];referencia=id.slice(0,8)+'-'+id.slice(8,12)+'-'+id.slice(12,16)+'-'+id.slice(16,20)+'-'+id.slice(20);show('confirmar');void comprobar(m[2]);}
 }
})();`;
const RECOVERY_HASH=require('node:crypto').createHash('sha256').update(RECOVERY_SCRIPT).digest('base64');
const RECOVERY_HTML='<button id="rec-abrir" type="button">¿Olvidaste tu contraseña?</button><section id="recuperacion" hidden aria-label="Recuperación de contraseña"><h2>Olvidaste tu contraseña</h2><form id="rec-solicitar"><label for="rec-identificador">Usuario</label><input id="rec-identificador" maxlength="150" autocomplete="username" required><label for="rec-canal">Canal</label><select id="rec-canal" required disabled></select><small>Únicamente se envían instrucciones a canales habilitados y verificados.</small><button id="rec-enviar" type="submit" disabled>Enviar instrucciones</button></form><form id="rec-confirmar" hidden><p>Abre el enlace del correo o ingresa el código de seis dígitos.</p><label for="rec-codigo">Código de recuperación</label><input id="rec-codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required><button type="submit">Comprobar código</button></form><form id="rec-restablecer" hidden><label for="rec-clave">Nueva contraseña</label><input id="rec-clave" type="password" autocomplete="new-password" minlength="10" maxlength="128" required><label for="rec-repetir">Repite la contraseña</label><input id="rec-repetir" type="password" autocomplete="new-password" minlength="10" maxlength="128" required><small>Usa al menos 10 caracteres, mayúsculas, minúsculas, número y símbolo.</small><button type="submit">Restablecer contraseña</button></form><p id="rec-aviso" role="status" aria-live="polite"></p><button id="rec-reinicio" type="button">Volver a comenzar</button><button id="rec-cerrar" type="button">Volver al inicio de sesión</button></section>';

const headers=Object.freeze({'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Type':'text/html; charset=utf-8'});
function address(host,path,customHosts,binding=QA) {
  const ROOT=new URL(binding.publicOrigin).hostname;
  if(typeof host!=='string'||typeof path!=='string'||host!==host.toLowerCase())return null;
  const a=classifyStorefrontAddress({host,pathname:path},{platformHost:ROOT,subdomainRoot:ROOT});
  if(!a||a.mode==='custom'&&!customHosts.includes(a.host))return null;
  if(path!==(a.basePath||'')+'/acceso')return null;
  return {modalidad:MODES[a.mode],direccion:a.slug||a.host};
}
function body(req){
  if(!/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(req.headers?.['content-type']||''))return null;
  let v=req.body;
  if(Buffer.isBuffer(v))v=v.toString('utf8');
  if(typeof v==='string'){
     if(Buffer.byteLength(v)>1024)return null;
     const x=new URLSearchParams(v);if(x.getAll('usuario').length!==1||x.getAll('clave').length!==1||[...x.keys()].length!==2)return null;
     v={usuario:x.get('usuario'),clave:x.get('clave')};
  }
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||typeof v.usuario!=='string'||typeof v.clave!=='string'||!v.usuario.trim()||v.usuario.length>150||!v.clave||v.clave.length>128)return null;
  return {usuario:v.usuario,clave:v.clave};
}
function page(fallo=false){
  return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso empresarial</title><style>body{font:16px system-ui;margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f8;color:#152235}main{max-width:360px;width:calc(100% - 48px);padding:24px;box-sizing:border-box;background:#fff;border:1px solid #ced5df;border-radius:12px}[hidden]{display:none!important}label,input,select,button{display:block;width:100%;box-sizing:border-box}label{margin:12px 0 4px}input,select,button{padding:10px;border:1px solid #8996a8;border-radius:6px;font:inherit}button{margin-top:20px;background:#173d65;color:white;cursor:pointer}p{overflow-wrap:anywhere}</style><main><h1>Acceso empresarial</h1><p>Ingreso privado autorizado para el personal.</p>'+(fallo?'<p role="alert">No fue posible validar el acceso. Comprueba tus credenciales.</p>':'')+'<p id="login-aviso" role="status"></p><form id="login-form" method="post"><label for="usr">Usuario</label><input id="usr" name="usuario" maxlength="150" autocomplete="username" required><label for="pw">Contraseña</label><input id="pw" name="clave" type="password" maxlength="128" autocomplete="current-password" required><button type="submit">Ingresar</button></form>'+RECOVERY_HTML+'</main><script>'+RECOVERY_SCRIPT+'</script></html>';
}
async function handle(req,{customHosts=[],fetchImpl=fetch,binding=QA}={}){
  const UPSTREAM=binding.apiUpstream,ADMIN=binding.adminOrigin;
  const deny=status=>({status,headers:{...headers,'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"},html:''});
  const host=req.headers?.host;
  if(req.headers?.authorization!==undefined||req.headers?.['x-empresa-id']!==undefined||req.headers?.['x-solqaryn-public-mode']!==undefined||req.headers?.['x-solqaryn-public-address']!==undefined||req.headers?.['x-storefront-session']!==undefined||req.headers?.['x-storefront-scope']!==undefined)return deny(403);
  const ruta=req.query?.ruta;
  if(Object.keys(req.query||{}).some(k=>k!=='ruta'))return deny(404);
  const scope=address(host,ruta,customHosts,binding);if(!scope)return deny(404);
  const pageHeaders={...headers,'Referrer-Policy':'strict-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-"+RECOVERY_HASH+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
  try{
    if(req.method==='GET'||req.method==='HEAD'){
      const url=new URL('/tiendas-publicadas/entrada-privada',UPSTREAM);url.searchParams.set('modalidad',scope.modalidad);url.searchParams.set('direccion',scope.direccion);
      const res=await fetchImpl(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(14000)});
      if(res.status!==204)return deny(res.status===404?404:503);
      return {status:200,headers:pageHeaders,html:req.method==='HEAD'?'':page()};
    }
    if(req.method!=='POST')return deny(405);
    if(req.headers?.origin!=='https://'+host)return deny(403);
    if(/^application\/json(?:\s*;|$)/i.test(req.headers?.['content-type']||'')){
      let v=req.body;if(Buffer.isBuffer(v))v=v.toString('utf8');if(typeof v==='string'){if(Buffer.byteLength(v)>4096)return deny(413);try{v=JSON.parse(v);}catch{return deny(400);}}
      if(!v||Array.isArray(v)||Object.keys(v).length!==2||!['canales','solicitar','confirmar','restablecer'].includes(v.operacion)||!v.datos||Array.isArray(v.datos)||typeof v.datos!=='object')return deny(400);
      const campos={canales:[],solicitar:['identificador','canal','nonce'],confirmar:['referencia','comprobante'],restablecer:['tokenRecuperacion','nuevaPassword']}[v.operacion];
      if(Object.keys(v.datos).length!==campos.length||campos.some(k=>!Object.hasOwn(v.datos,k))||Buffer.byteLength(JSON.stringify(v.datos))>4096)return deny(400);
      const clave={solicitar:'solicitud',confirmar:'confirmacion',restablecer:'restablecimiento'}[v.operacion];
      const res=await fetchImpl(UPSTREAM+'/auth/entrada-privada/recuperacion/'+v.operacion,{method:'POST',headers:{'Content-Type':'application/json',accept:'application/json'},body:JSON.stringify(v.operacion==='canales'?scope:{...scope,[clave]:v.datos}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
      if(![200,202,401,429].includes(res.status))return deny(503);
      let payload={success:false};
      if(res.status===200||res.status===202){
        const json=await res.text();if(Buffer.byteLength(json)>4096)return deny(503);
        const parsed=JSON.parse(json),d=parsed?.data;
        if(parsed?.success!==true||!d||typeof d!=='object'||Array.isArray(d))return deny(503);
        if(v.operacion==='canales'&&Array.isArray(d.canales)&&d.canales.every(c=>[1,2,3].includes(c))&&new Set(d.canales).size===d.canales.length)payload={success:true,data:{canales:d.canales}};
        else if(v.operacion==='solicitar'&&typeof d.referencia==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(d.referencia))payload={success:true,data:{referencia:d.referencia}};
        else if(v.operacion==='confirmar'&&typeof d.tokenRecuperacion==='string'&&/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(d.tokenRecuperacion)&&typeof d.expiraUtc==='string'&&Number.isFinite(Date.parse(d.expiraUtc)))payload={success:true,data:{tokenRecuperacion:d.tokenRecuperacion,expiraUtc:d.expiraUtc}};
        else if(v.operacion==='restablecer'&&d.restablecida===true)payload={success:true,data:{restablecida:true}};
        else return deny(503);
      }
      return {status:res.status,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"},html:JSON.stringify(payload)};
    }
    const payload=body(req);if(!payload)return deny(400);
    const res=await fetchImpl(UPSTREAM+'/auth/entrada-privada/iniciar',{method:'POST',headers:{'Content-Type':'application/json',accept:'application/json'},body:JSON.stringify({...scope,...payload}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
    if(res.status===401)return {status:401,headers:pageHeaders,html:page(true)};
    if(!res.ok)return deny(res.status===429?429:503);
    const data=(await res.json())?.data;
    if(!data||typeof data.codigo!=='string'||!CODE.test(data.codigo))return deny(503);
    return {status:200,headers:{...headers,'Referrer-Policy':'strict-origin','Content-Security-Policy':"default-src 'none'; script-src 'sha256-"+HASH+"'; form-action "+ADMIN+"; frame-ancestors 'none'; base-uri 'none'"},
      html:'<!doctype html><html lang="es"><meta charset="utf-8"><title>Acceso seguro</title><form id="entrada" method="post" action="'+ADMIN+'/entrada-empresa"><input type="hidden" name="codigo" value="'+data.codigo+'"><button type="submit">Continuar al administrativo</button></form><script>'+SCRIPT+'</script></html>'};
  }catch{return deny(503);}
}
module.exports={handle,address};
