import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
// SOLQARYN dev only; no write, push, deployment or permission bypass.
export function reconcileText(base,candidate,head){
  if([base,candidate,head].some(s=>typeof s!=="string"||s.length>2_000_000||s.includes("\0")||/^(?:<{7}|={7}|>{7})(?:\s|$)/m.test(s)))throw Error("UNSAFE_TEXT");
  if(candidate===head||head===base)return candidate;if(candidate===base)return head;
  const src=base.split("\n");
  const span=s=>{const dst=s.split("\n");let i=0,j=0;while(i<src.length&&i<dst.length&&src[i]===dst[i])i++;while(j<src.length-i&&j<dst.length-i&&src[src.length-1-j]===dst[dst.length-1-j])j++;return {start:i,end:src.length-j,lines:dst.slice(i,dst.length-j)};};
  const a=span(candidate),b=span(head);
  const separated=(x,y)=>x.end<y.start||(x.end===y.start&&x.start<x.end&&y.start<y.end);
  if(!separated(a,b)&&!separated(b,a))throw Error("OVERLAPPING_EDIT_REQUIRES_REVIEW");
  const merged=[...src];for(const d of [a,b].sort((x,y)=>y.start-x.start))merged.splice(d.start,d.end-d.start,...d.lines);
  return merged.join("\n");
}
function selfTest(){
 assert.equal(reconcileText('a\nb\nc\n','A\nb\nc\n','a\nb\nC\n'),'A\nb\nC\n');
 assert.equal(reconcileText('a\nb','A\nb','a\nb'),'A\nb');
 assert.equal(reconcileText('a\nb','A\nb','A\nb'),'A\nb');
 assert.equal(reconcileText('a\nb','a\nb','a\nB'),'a\nB');
 assert.throws(()=>reconcileText('a\nb','A\nb','X\nb'),/OVERLAPPING/);
 assert.throws(()=>reconcileText('a\nb','a\nx\nb','a\ny\nb'),/OVERLAPPING/);
 assert.throws(()=>reconcileText('a','<<<<<<< HEAD\nx','b'),/UNSAFE/);
 console.log('DEV_PREPUBLISH_SELF_TEST=PASS');
}
function git(args){return execFileSync('git',args,{encoding:'utf8',maxBuffer:4_000_000}).trim();}
function prepublish(base){
 if(!/^[a-f0-9]{40}$/.test(base||''))throw Error('INVALID_BASE_SHA');
 const remote=git(['remote','get-url','origin']);
 if(!/^(?:https:\/\/github\.com\/|git@github\.com:)solqaryn\/Solqaryn(?:\.git)?$/.test(remote)||git(['branch','--show-current'])!=='dev')throw Error('WRONG_PROJECT_SCOPE');
 const live=git(['ls-remote','--exit-code','origin','refs/heads/dev']).split(/\s+/)[0];
 if(live!==base)throw Error('HEAD_CHANGED_RECONCILE');
 if(git(['ls-files','-u']))throw Error('UNMERGED_FILES');
 git(['diff','--check',base,'--']);
 const files=[...new Set([...git(['diff','--name-only','-z',base,'--']).split('\0'),...git(['ls-files','--others','--exclude-standard','-z']).split('\0')])].filter(Boolean);
 const cs=files.some(p=>p.startsWith('backend/')&&/\.(?:cs|csproj|sln|props|targets)$/.test(p));
 const ui=files.some(p=>p.startsWith('frontend/')&&/\.(?:ts|html|scss|css|json)$/.test(p));
 if(cs)execFileSync('dotnet',['build','backend/Solqaryn.sln','--configuration','Release'],{stdio:'inherit'});
 if(ui){if(!existsSync('frontend/node_modules'))throw Error('FRONTEND_TOOLCHAIN_UNAVAILABLE');execFileSync('npm',['run','build','--prefix','frontend'],{stdio:'inherit'});}
 console.log('PREPUBLISH_BUILD_CHECK=PASS_FOR_APPLICABLE_CHANGED_FILES; directed tests and A0-A5 remain mandatory');
}
if(process.argv[2]==='--self-test')selfTest();
else if(process.argv[2]==='--reconcile'){if(process.argv.length!==6)throw Error('Expected base, candidate, current text files');process.stdout.write(reconcileText(...process.argv.slice(3).map(p=>readFileSync(p,'utf8'))));}
else if(process.argv[2]==='--prepublish')prepublish(process.argv[3]);
