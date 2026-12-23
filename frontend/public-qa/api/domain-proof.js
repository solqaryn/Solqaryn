'use strict';
const { createHmac } = require('node:crypto');
const PROJECT = 'prj_z69NAWydOeWL05OAss4KqBfo9r7i';
const HEX = /^[0-9a-f]{64}$/;
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function proof(req, env=process.env) {
  if (req.method !== 'GET') return {status:405};
  const host = req.headers?.host, nonce = req.query?.nonce;
  const key = env.QA_EDGE_DOMAIN_PROOF_KEY;
  const allow = (env.QA_PUBLIC_CUSTOM_HOSTS || '').split(',').map(x=>x.trim()).filter(Boolean);
  if (env.VERCEL_PROJECT_ID !== PROJECT || typeof key !== 'string' || key.length !== 64 || !HEX.test(key)) return {status:503};
  if (typeof host !== 'string' || host.length>253 || !HOST.test(host) || !allow.includes(host) ||
      typeof nonce !== 'string' || nonce.length !== 64 || !HEX.test(nonce)) return {status:404};
  const message = ['SOLQARYN-QA-DOMAIN-V1',PROJECT,host,nonce].join('\n');
  return {status:200,signature:createHmac('sha256',Buffer.from(key,'hex')).update(message).digest('hex')};
}
module.exports = (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('X-Content-Type-Options','nosniff');
  const result=proof(req);
  if(result.status!==200)return res.status(result.status).end();
  return res.status(200).send(result.signature);
};
module.exports.proof=proof;
