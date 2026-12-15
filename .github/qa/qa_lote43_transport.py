"""Read-only QA43 transport using the existing QA42 DB and public bindings."""
import json
import urllib.request
from qa_catalog_recovery import PROXY
from qa_ui01_live_identity import require
from qa_v9_transport import request_open
import importlib.util
from pathlib import Path
_spec=importlib.util.spec_from_file_location('qa42_readonly',Path(__file__).with_name('qa-lote42-public-residual.py'))
_mod=importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_mod)
public,sql,read,number,db_identity,owner_id,products,await_categories=(_mod.public,_mod.sql,_mod.read,_mod.number,_mod.db_identity,_mod.owner_id,_mod.products,_mod.await_categories)

def post_context(base,ids):
    from qa_catalog_recovery import BACKEND
    require(base in (BACKEND,PROXY) and len(ids)<=100 and all(type(i) is int and 0<i<=2147483647 for i in ids),'Read-only context scope')
    req=urllib.request.Request(base+'/tienda/productos/contexto',data=json.dumps({'productoIds':ids}).encode(),headers={'Accept':'application/json','Content-Type':'application/json','Cache-Control':'no-cache'},method='POST')
    with request_open(req,30) as r:
        require(r.status==200 and (base!=PROXY or r.headers.get('X-Solqaryn-Environment')=='QA'),'Public response identity')
        body=json.load(r)
    require(body.get('success') is True and isinstance(body.get('data'),list),'Public context envelope')
    return body['data']
