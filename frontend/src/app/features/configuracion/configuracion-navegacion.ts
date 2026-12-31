export type PanelConfiguracion = 'general' | 'contacto' | 'redes' | 'textos' | 'facturacion' | 'seguridad' | 'geografia' | 'automatizacion' | 'identidad' | 'empresa' | 'publicacion' | 'plantillas' | 'whatsapp' | 'correo' | 'suscripcion' | 'respaldos' | 'numeraciones';
export interface TarjetaConfiguracion { id: PanelConfiguracion; titulo: string; icono: string; descripcion: string; etiquetas: readonly string[]; }
export interface GrupoConfiguracion { titulo: string; tarjetas: readonly TarjetaConfiguracion[]; }
const tarjeta = (id: PanelConfiguracion, titulo: string, icono: string, descripcion: string, ...etiquetas: string[]): TarjetaConfiguracion => ({id,titulo,icono,descripcion,etiquetas});
const seguridad = tarjeta('seguridad','Seguridad de acceso','shield','Intentos, ventanas y duración de bloqueo.','Políticas de acceso');
const geografia = tarjeta('geografia','Catálogo geográfico','public','Países, territorios y referencias autorizadas.','Catálogos');
export const GRUPOS_PLATAFORMA: readonly GrupoConfiguracion[] = [
 {titulo:'Identidad y comunicación',tarjetas:[
  tarjeta('general','Información general','badge','Marca global, razón social, descripción y logotipo.','Identidad','Logo'),
  tarjeta('contacto','Datos de contacto','contact_mail','Documento, correo, teléfono, sitio y dirección.','Contacto','Dirección'),
  tarjeta('redes','Redes sociales','public','Perfiles oficiales y WhatsApp institucional.','4 canales'),
  tarjeta('textos','Encabezado, pie y copyright','view_agenda','Textos y visibilidad institucionales.','Textos','Visibilidad'),
  tarjeta('identidad','Identidad visual','palette','Paletas, contraste, vistas previas y calendario.','Tema','Calendario')]},
 {titulo:'Operación y seguridad',tarjetas:[
  tarjeta('facturacion','Facturación y textos del sistema','description','Moneda, localización, fecha y textos institucionales.','Preferencias','Textos'),
  seguridad,geografia,tarjeta('automatizacion','Automatización transversal','notifications','Recordatorios, sugerencias y panel de seguimiento.','3 grupos')]}
];
export const GRUPOS_EMPRESA: readonly GrupoConfiguracion[] = [
 {titulo:'Identidad y configuración',tarjetas:[
  tarjeta('empresa','Datos y preferencias de empresa','business','Identidad, logo, redes, tema, fiscal, correo y localización.','8 secciones'),
  tarjeta('publicacion','Modalidades de publicación','link','Slug, subdominio y dominio propio contratados.','Solo consulta'),
  tarjeta('plantillas','Plantillas de correo','description','Lista, asunto, cuerpo y estado de cada plantilla.','Editor'),
  tarjeta('whatsapp','WhatsApp Business','chat','Estado de conexión, número y QR cuando esté disponible.','Canal','Estado'),
  tarjeta('correo','Correo empresarial','mail','Nuevo envío, cola y seguimiento.','Envíos','Seguimiento')]},
 {titulo:'Operación y seguridad',tarjetas:[
  tarjeta('suscripcion','Plan y suscripción','credit_card','Plan, vigencia, módulos y límites contratados.','Consulta'),
  tarjeta('respaldos','Respaldos de la empresa','cloud_download','Agenda semanal UTC e historial.','Agenda','Historial'),
  tarjeta('numeraciones','Numeraciones de documentos','tag','Consultar secuencia por documento y sucursal.','Numeración'),
  seguridad,geografia]}
];
export interface AccesoConfiguracion { plataforma: boolean; autenticada: boolean; verGlobal: boolean; empresaVerificada: boolean; verEmpresa: boolean; editarEmpresa: boolean; revisionPlataforma: boolean; verRespaldos: boolean; }
export function gruposPermitidos(a: AccesoConfiguracion): GrupoConfiguracion[] {
 if(!a.autenticada) return [];
 const puede = (id: PanelConfiguracion): boolean => {
  if(a.plataforma) return a.verGlobal;
  if(!a.empresaVerificada) return false;
  if(id==='respaldos') return a.verRespaldos && !a.revisionPlataforma;
  if(id==='seguridad'||id==='geografia') return a.verEmpresa && !a.revisionPlataforma;
  if(id==='whatsapp') return a.verEmpresa || a.editarEmpresa;
  return a.verEmpresa;
 };
 return (a.plataforma?GRUPOS_PLATAFORMA:GRUPOS_EMPRESA).map(g=>({...g,tarjetas:g.tarjetas.filter(t=>puede(t.id))})).filter(g=>g.tarjetas.length>0);
}
export function buscarConfiguracion(grupos: readonly GrupoConfiguracion[], texto: string): GrupoConfiguracion[] {
 const normalizar=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').trim();
 const consulta=normalizar(texto);
 if(!consulta) return grupos.map(g=>({...g}));
 return grupos.map(g=>({...g,tarjetas:g.tarjetas.filter(t=>normalizar([t.titulo,t.descripcion,...t.etiquetas].join(' ')).includes(consulta))})).filter(g=>g.tarjetas.length>0);
}
export const SECCIONES_VISUALES_EMPRESA = [
 {id:'datos',titulo:'Datos de empresa'}, {id:'redes',titulo:'Redes sociales'}, {id:'tema',titulo:'Identidad visual'}, {id:'textos',titulo:'Pie de página público'}, {id:'localizacion',titulo:'Localización y moneda'}, {id:'impuestos',titulo:'Impuestos y emisión'}, {id:'correo',titulo:'Correo'}, {id:'plantillas',titulo:'Plantillas de correo (resumen)'}
] as const;
export type SeccionVisualEmpresa = typeof SECCIONES_VISUALES_EMPRESA[number]['id'];

const ICONOS_CONFIGURACION:Record<string,string>={"badge":"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h8M8 12h8M8 16h4","contact_mail":"M3 5h18v14H3zM3 7l9 6 9-6","public":"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-6 6-6 12 0 18M12 3c6 6 6 12 0 18","view_agenda":"M3 3h18v18H3zM3 8h18M3 16h18","palette":"M12 3a9 9 0 1 0 0 18c2 0 3-2 3-3s-1-2 0-3 6 0 6-5c0-4-4-7-9-7zM8 8h.01M13 7h.01M6 12h.01M13 12h.01","description":"M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6","shield":"M12 3l8 3v6c0 4-3 7-8 9-5-2-8-5-8-9V6zM8 12l3 3 5-6","notifications":"M4 17h16l-3-4V9a5 5 0 0 0-10 0v4zM10 20h4","business":"M4 3h16v18H4zM8 7h2M14 7h2M8 11h2M14 11h2M10 21v-5h4v5","link":"M9 15l6-6M9 7l3-3a5 5 0 0 1 7 7l-3 3M15 17l-3 3a5 5 0 0 1-7-7l3-3","chat":"M4 4h16v13H9l-5 4zM8 9h8M8 13h6","mail":"M3 5h18v14H3zM3 7l9 6 9-6","credit_card":"M3 5h18v14H3zM3 10h18M7 15h5","cloud_download":"M6 17H5a5 5 0 0 1 1-10 6 6 0 0 1 12 2 4 4 0 0 1 1 8h-2M12 10v11M8 17l4 4 4-4","tag":"M9 3L7 21M17 3l-2 18M4 9h17M3 15h17"};
export function trazoIconoConfiguracion(nombre:string):string { return ICONOS_CONFIGURACION[nombre]??ICONOS_CONFIGURACION['description']; }
