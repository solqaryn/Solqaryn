#!/usr/bin/env python3
"""Root-owned QA operator proof producer; never modify DNS or disclose a token."""
import datetime as dt
import ipaddress
import json
import os
import pathlib
import re
import socket
import ssl
import stat
import sys
import tempfile
import urllib.parse
import urllib.request

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def trusted_file(path):
    p = pathlib.Path(path)
    s = p.lstat()
    require(p.is_absolute() and stat.S_ISREG(s.st_mode) and s.st_uid == 0
            and not s.st_mode & 0o077, "private operator file")
    return p

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def read_json(url, headers):
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=8) as response:
        require(response.status == 200, "HTTP response")
        raw = response.read(262145)
        require(len(raw) <= 262144, "response size")
    return json.loads(raw)

def doh(origin, name, typ):
    query = urllib.parse.urlencode({"name": name, "type": typ})
    d = read_json(origin + "?" + query, {"Accept":"application/dns-json"})
    require(d.get("Status") == 0 and not d.get("TC"), "DNS status")
    records = d.get("Answer", [])
    require(isinstance(records,list) and len(records)<=64, "DNS answer")
    values = set()
    for r in records:
        require(r.get("type") != 5, "unexpected alias")
        if r.get("type") != typ:
            continue
        require(r.get("name","").rstrip(".").lower() == name, "DNS exact name")
        values.add(r["data"])
    return values

def tls(host, ip, context):
    with socket.create_connection((str(ip),443),timeout=6) as connection:
        with context.wrap_socket(connection,server_hostname=host) as secure:
            require(secure.version() in ("TLSv1.2","TLSv1.3") and bool(secure.getpeercert()), "TLS verification")

def prove(cfg, domain, target):
    require(re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}",domain), "exact hostname")
    require(cfg.get("environment")=="QA","QA only")
    reserved=cfg["reservedHosts"]
    require(isinstance(reserved,list) and len(reserved)>=2 and all(isinstance(h,str) and h for h in reserved),"reserved hosts")
    require(all(domain!=host and not domain.endswith("."+host) for host in reserved),"reserved hostname")
    challenge = cfg["challenge"]
    require(isinstance(challenge,str) and 16 <= len(challenge) <= 256, "challenge")
    zone = cfg["zoneId"]
    require(re.fullmatch(r"[a-f0-9]{32}",zone), "zone identity")
    expected = {ipaddress.ip_address(x) for x in cfg["ingressIps"]}
    require(1 <= len(expected) <= 4 and all(x.is_global for x in expected), "ingress addresses")
    cdn = [ipaddress.ip_network(c) for c in cfg["cloudflareCidrs"]]
    require(1 <= len(cdn) <= 64 and all(c.is_global for c in cdn), "managed edge ranges")
    token = trusted_file(cfg["tokenFile"]).read_text().strip()
    require(20 <= len(token) <= 512, "token format")
    api = "https://api.cloudflare.com/client/v4/zones/" + zone + "/dns_records?"
    result = read_json(api+urllib.parse.urlencode({"name":domain,"per_page":100}),{"Authorization":"Bearer "+token})
    require(result.get("success") is True and result.get("result_info",{}).get("total_pages",1)<=1, "zone result")
    records = result["result"]
    require(isinstance(records,list) and 1<=len(records)<=100, "zone records")
    actual = set()
    for r in records:
        require(r.get("name","").lower().rstrip(".")==domain, "zone exact hostname")
        typ = r.get("type")
        require(typ != "CNAME", "unexpected CNAME")
        if typ not in ("A","AAAA"):
            continue
        ip = ipaddress.ip_address(r["content"])
        require(ip.is_global and r.get("proxied") is True and (ip.version==4)==(typ=="A") and ip not in actual, "proxied origin")
        actual.add(ip)
    require(actual==expected,"origin matches platform")
    views=("https://cloudflare-dns.com/dns-query","https://dns.google/resolve")
    all_edge=set()
    for view in views:
        txt = doh(view,"_solqaryn-verificacion."+domain,16)
        require(challenge in txt or '"'+challenge+'"' in txt, "ownership TXT")
        edge4={ipaddress.ip_address(x) for x in doh(view,domain,1)}
        edge6={ipaddress.ip_address(x) for x in doh(view,domain,28)}
        edge=edge4|edge6
        require(1<=len(edge)<=16 and all(any(ip in n for n in cdn) for ip in edge), "public proxy DNS")
        require(all(ip.version==4 for ip in edge4) and all(ip.version==6 for ip in edge6), "DNS family")
        all_edge|=edge
    public_ctx=ssl.create_default_context()
    public_ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    # Verify public TLS on at least one IPv4 from each verified set and all
    # distinct IPv4 edge addresses. On IPv6-only zones verify IPv6 instead.
    v4={x for x in all_edge if x.version==4}
    for ip in sorted(v4 or all_edge):
        tls(domain,ip,public_ctx)
    origin=ssl.create_default_context(cafile=cfg["originCaFile"])
    origin.minimum_version=ssl.TLSVersion.TLSv1_2
    tls(domain,ipaddress.ip_address("127.0.0.1"),origin)
    now=dt.datetime.now(dt.timezone.utc)
    payload={"domain":domain,"challenge":challenge,"ingressIps":sorted(str(i) for i in expected),
        "dnsVerified":True,"httpsVerified":True,"verifiedAtUtc":now.isoformat(),
        "validUntilUtc":(now+dt.timedelta(minutes=4)).isoformat()}
    fd, temp=tempfile.mkstemp(prefix=".proof-",dir=target.parent)
    try:
        with os.fdopen(fd,"w") as f:
            json.dump(payload,f,separators=(",",":")); f.flush(); os.fsync(f.fileno())
        os.chmod(temp,0o644)
        os.replace(temp,target)
    finally:
        if os.path.exists(temp): os.unlink(temp)

def main():
    require(os.geteuid()==0 and len(sys.argv)==2,"root operator")
    cfg=json.loads(trusted_file(sys.argv[1]).read_text())
    domain=cfg["domain"]
    require(re.fullmatch(r"[a-z0-9.-]{1,253}",domain) and ".." not in domain,"hostname")
    directory=pathlib.Path(cfg["proofDirectory"])
    s=directory.lstat()
    require(directory.is_absolute() and stat.S_ISDIR(s.st_mode) and s.st_uid==0 and not s.st_mode & 0o022,"proof volume")
    target=directory/(domain+".json")
    try:
        prove(cfg,domain,target)
        print("QA_MANAGED_DOMAIN_PROOF=PASS")
    except Exception as error:
        target.unlink(missing_ok=True)
        # Fail closed without URL, DNS contents, tokens or raw response logging.
        print("QA_MANAGED_DOMAIN_PROOF=FAIL "+type(error).__name__,file=sys.stderr)
        return 1
    return 0

if __name__=="__main__":
    try: sys.exit(main())
    except Exception as error:
        print("QA_MANAGED_DOMAIN_CONFIGURATION=FAIL "+type(error).__name__,file=sys.stderr)
        sys.exit(1)

