'use strict';
const {chromium}=require('playwright');
const {writeFileSync,mkdirSync}=require('node:fs');
const path=require('node:path');
const out=process.env.PHY03_VISUAL_EVIDENCE;
if(!out)throw Error('EVIDENCE_PATH');
mkdirSync(out,{recursive:true});
const widths=[320,360,390,768,1280];
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const result=[];
 try {
  for(const width of widths){
   const page=await browser.newPage({viewport:{width,height:900}});
   await page.route('**/*',rt=>{const u=new URL(rt.request().url());return u.origin==='http://127.0.0.1:4173'||(u.protocol==='https:'&&['fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname)&&rt.request().method()==='GET')?rt.continue():rt.abort();});
   await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});
   const box=page.locator('app-lote-expediente');
   await box.getByLabel('Evento documentado',{exact:true}).click();
   await page.getByRole('option',{name:/Entrada · #6/}).click();
   await box.getByRole('button',{name:'Seleccionar archivo de evidencia',exact:true}).waitFor();
   await page.evaluate(async()=>{await document.fonts.load('24px "Material Icons"');await document.fonts.ready;});
   const geometry=await box.evaluate(el=>{
    const rect=q=>{const n=el.querySelector(q);if(!n)throw Error('FIELD_MISSING');return n.getBoundingClientRect()};
    const hint=rect('mat-hint'),file=rect('.archivo'),button=rect('.archivo button');
    const labels=[...el.querySelectorAll('.campo-etiqueta')].map(x=>({text:x.textContent.trim(),scroll:x.scrollWidth,client:x.clientWidth}));
    const root=el.getBoundingClientRect(),viewport=document.documentElement.clientWidth;
    const c=document.createElement('canvas').getContext('2d');c.font='24px "Material Icons"';
    return {hintBottom:hint.bottom,fileTop:file.top,buttonHeight:button.height,labels,componentWidth:root.width,overflow:document.documentElement.scrollWidth-viewport,fonts:c.measureText('attachment').width<28};
   });
   if(geometry.fileTop-geometry.hintBottom<3||geometry.overflow>2||geometry.buttonHeight<44||geometry.labels.some(l=>l.scroll>l.client+1)||!geometry.fonts)throw Error('LAYOUT_'+width+' '+JSON.stringify(geometry));
   const chooserPromise=page.waitForEvent('filechooser');
   await box.getByRole('button',{name:'Seleccionar archivo de evidencia',exact:true}).click();
   const chooser=await chooserPromise;await chooser.setFiles({name:'qa-visual.png',mimeType:'image/png',buffer:Buffer.from([1,2,3,4])});
   await box.getByText('Archivo seleccionado: 4 bytes.',{exact:true}).waitFor();
   await page.mouse.move(0,0);
   await page.screenshot({path:path.join(out,'visual-'+width+'.png'),fullPage:true,animations:'disabled'});
   result.push({width,geometry,fileChooser:true});
   await page.close();
  }
  const reader=await browser.newPage({viewport:{width:320,height:900}});
  await reader.goto('http://127.0.0.1:4173/?modo=lector',{waitUntil:'domcontentloaded'});
  await reader.getByLabel('Evento documentado',{exact:true}).click();
  await reader.getByRole('option',{name:/Entrada · #6/}).click();
  await reader.getByRole('button',{name:'Descargar evidencia',exact:true}).waitFor();
  if(await reader.getByRole('button',{name:'Seleccionar archivo de evidencia',exact:true}).count()||await reader.getByRole('button',{name:'Retirar evidencia',exact:true}).count())throw Error('READER_MUTATION');
  await reader.screenshot({path:path.join(out,'lector-320.png'),fullPage:true,animations:'disabled'});
  await reader.close();
  writeFileSync(path.join(out,'result.json'),JSON.stringify({mode:'isolated-real-angular-material-geometry',widths:result,reader:true},null,2));
  console.log('QA_PHY03_VISUAL=PASS widths='+widths.join(',')+' hint/file separated, labels complete, chooser accessible, reader read-only');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
