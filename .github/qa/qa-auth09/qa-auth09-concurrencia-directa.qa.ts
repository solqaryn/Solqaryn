import {expect,test,request as apiRequest} from '@playwright/test';
import {QA_CLOSURE_READER} from './qa-closure-reader';
import {writeFileSync,mkdirSync} from 'node:fs';
const api='http://127.0.0.1:5005';
if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||
 process.env.GITHUB_REF!=='refs/heads/qa'||process.env.PHASE7_API_URL!==api||
 !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||''))throw Error('QA local only');
const budget={loginP95Ms:2500,journeyMaxMs:5000};
test('AUTH09 tres recorridos concurrentes y contención por titular',async()=>{
 test.setTimeout(120000);
 const password=process.env.PHASE7_ADMIN_PASSWORD!,browser=process.env.PHASE7_BROWSER_ADMIN_USERNAME!;
 expect(password.length>0&&browser.length>0).toBe(true);
 async function journey(nombreUsuario:string){
   const ctx=await apiRequest.newContext({baseURL:api});
   try{
      const a=performance.now();const login=await ctx.post('/auth/login',{data:{nombreUsuario,password,accesoDirecto:true},maxRedirects:0,timeout:15000});
      const loginMs=Math.round(performance.now()-a);
      if(!login.ok())return {loginStatus:login.status(),loginMs,contextStatus:null,contextMs:null,verified:false};
      const j=await login.json();const token=j?.data?.token;
      if(j?.success!==true||j?.data?.empresaEntradaId!==1||typeof token!=='string')return {loginStatus:login.status(),loginMs,contextStatus:null,contextMs:null,verified:false};
      const b=performance.now();const context=await ctx.get('/tenant-context/1',{headers:{Authorization:'Bearer '+token,'X-Empresa-Id':'1'},maxRedirects:0,timeout:15000});
      const contextMs=Math.round(performance.now()-b);const d=context.ok()?await context.json():null;
      return {loginStatus:login.status(),loginMs,contextStatus:context.status(),contextMs,verified:d?.success===true&&d?.data?.empresaId===1&&d?.data?.rolId>0};
   }finally{await ctx.dispose();}
 }
 const result=[];
 // Different authorized actors, then same-owner lock. Avoid any external
 // destinations and keep the default 60/min shared IP limit.
 for(const [scenario,actors] of [['mixto',[browser,QA_CLOSURE_READER,browser]],['mismo_titular',[browser,browser,browser]]] as const){
   const samples=await Promise.all(actors.map(u=>journey(u)));
   const login=samples.map(x=>x.loginMs).sort((a,b)=>a-b);
   const p95=login[Math.ceil(login.length*.95)-1]!;
   const max=Math.max(...samples.map(x=>x.loginMs+(x.contextMs??0)));
   result.push({scenario,samples,p95,max,passed:samples.every(x=>x.verified)&&p95<=budget.loginP95Ms&&max<=budget.journeyMaxMs});
 }
 mkdirSync('test-results',{recursive:true});
 const reporte={budget,rateLimitPerMinute:60,result};
 writeFileSync('test-results/qa-auth09-candidato.json',JSON.stringify(reporte,null,2));
 console.log('QA_AUTH09_CANDIDATO_READBACK='+JSON.stringify(reporte));
 expect(result.every(x=>x.passed)).toBe(true);
});
