import { buscarConfiguracion, gruposPermitidos, SECCIONES_VISUALES_EMPRESA, AccesoConfiguracion } from './configuracion-navegacion';
const base:AccesoConfiguracion={plataforma:false,autenticada:true,verGlobal:false,empresaVerificada:true,verEmpresa:true,editarEmpresa:true,revisionPlataforma:false,verRespaldos:true};
const ids=(a:Partial<AccesoConfiguracion>={})=>gruposPermitidos({...base,...a}).flatMap(g=>g.tarjetas.map(t=>t.id));
describe('Navegación premium de configuración',()=>{
 it('mantiene exactamente nueve bloques globales y ninguna tarjeta empresarial',()=>{
  expect(ids({plataforma:true,verGlobal:true})).toEqual(['general','contacto','redes','textos','identidad','facturacion','seguridad','geografia','automatizacion']);
 });
 it('mantiene diez bloques de empresa y ocho subsecciones',()=>{
  expect(ids()).toEqual(['empresa','publicacion','plantillas','whatsapp','correo','suscripcion','respaldos','numeraciones','seguridad','geografia']);
  expect(SECCIONES_VISUALES_EMPRESA.map(s=>s.id)).toEqual(['datos','redes','tema','textos','localizacion','impuestos','correo','plantillas']);
 });
 it('no abre tarjetas de otro ámbito, sin sesión o tenant no verificado',()=>{
  expect(ids({plataforma:true,verGlobal:false})).toEqual([]);
  expect(ids({autenticada:false})).toEqual([]);
  expect(ids({empresaVerificada:false})).toEqual([]);
 });
 it('protege el permiso específico de respaldos y las restricciones de revisión',()=>{
  expect(ids({verRespaldos:false})).not.toContain('respaldos');
  expect(ids({revisionPlataforma:true})).not.toContain('respaldos');
  expect(ids({revisionPlataforma:true})).not.toContain('seguridad');
  expect(ids({revisionPlataforma:true})).not.toContain('geografia');
  expect(ids({verEmpresa:false,editarEmpresa:false,verRespaldos:false})).toEqual([]);
 });
 it('filtra de forma local, tolera acentos y no cambia alcance',()=>{
  const g=gruposPermitidos(base);
  expect(buscarConfiguracion(g,'numeracion').flatMap(x=>x.tarjetas.map(y=>y.id))).toEqual(['numeraciones']);
  expect(buscarConfiguracion(g,'inexistente')).toEqual([]);
  expect(ids()).toHaveLength(10);
 });
});