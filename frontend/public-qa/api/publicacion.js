'use strict';
const { dispatch } = require('../server/public-edge');
const PROJECT = 'prj_z69NAWydOeWL05OAss4KqBfo9r7i';
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (process.env.VERCEL_PROJECT_ID !== PROJECT) return res.status(503).end();
  const result = await dispatch({method:req.method,headers:{host:req.headers.host},path:'/servicio-publicacion-direccion',query:{ruta:req.query?.ruta}}, {customHosts:(process.env.QA_PUBLIC_CUSTOM_HOSTS || '').split(',').map(host => host.trim()).filter(Boolean)});
  if(result.status !== 200) return res.status(result.status).end();
  return res.status(200).json({slug:result.slug,ambito:result.ambito,basePath:result.basePath,portada:result.portada,principal:result.principal});
};
