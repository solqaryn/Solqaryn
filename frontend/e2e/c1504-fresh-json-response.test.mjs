import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { waitForJsonResponse } from './c1504-fresh-json-response.mjs';

// Deterministic observer unit tests only. Browser, JWT and SQL evidence still
// comes from the unchanged real native-zoom workflow steps.
function harness() {
  const page = new EventEmitter();
  let path = '/old';
  const main = {url:()=> 'http://127.0.0.1:4200'+path};
  page.mainFrame = () => main;
  page.waitForEvent = (name,{predicate}) => new Promise((resolve,reject)=>{
    const handler = async value => {
      try {
        if (await predicate(value)) {
          page.off(name,handler);
          resolve(value);
        }
      } catch (error) {
        page.off(name,handler);
        reject(error);
      }
    };
    page.on(name,handler);
  });
  return {page,main,navigate:p=>{path=p;}};
}
function request(frame, body, fail=false) {
  let reads=0;
  const response={url:()=> 'http://127.0.0.1:5005/empresa-configuracion/tenant/1',
    json:async()=>{reads++;if(fail)throw Error('body unavailable');return body;}};
  return {value:{frame:()=>frame,response:async()=>response},response,reads:()=>reads};
}
const matching = r => new URL(r.url()).pathname==='/empresa-configuracion/tenant/1';
test('ignores a matching completion that started before the observer',async()=>{
  const {page,main}=harness();
  const stale=request(main,{stale:true}),fresh=request(main,{fresh:true});
  page.emit('request',stale.value);
  const pending=waitForJsonResponse(page,matching);
  page.emit('requestfinished',stale.value);
  page.emit('request',fresh.value);
  page.emit('requestfinished',fresh.value);
  const result=await pending;
  assert.equal(result.response,fresh.response);
  assert.deepEqual(result.body,{fresh:true});
  assert.equal(stale.reads(),0);
  assert.equal(page.listenerCount('request'),0);
});
test('origin is captured at request start and scoped to the main document',async()=>{
  const {page,main,navigate}=harness();
  const old=request(main,{wrong:true}),child=request({url:()=> 'http://127.0.0.1:4200/new'},{child:true});
  const fresh=request(main,{empresaId:1});
  const pending=waitForJsonResponse(page,matching,'/new');
  page.emit('request',old.value);
  navigate('/new');
  page.emit('requestfinished',old.value);
  page.emit('request',child.value);
  page.emit('requestfinished',child.value);
  page.emit('request',fresh.value);
  page.emit('requestfinished',fresh.value);
  assert.deepEqual((await pending).body,{empresaId:1});
  assert.equal(old.reads(),0);
  assert.equal(child.reads(),0);
  assert.equal(page.listenerCount('request'),0);
});
test('a fresh matching response with an unreadable body still fails',async()=>{
  const {page,main}=harness(), fresh=request(main,null,true);
  const pending=waitForJsonResponse(page,matching);
  page.emit('request',fresh.value);
  page.emit('requestfinished',fresh.value);
  await assert.rejects(pending,/body unavailable/);
  assert.equal(fresh.reads(),1);
  assert.equal(page.listenerCount('request'),0);
});
