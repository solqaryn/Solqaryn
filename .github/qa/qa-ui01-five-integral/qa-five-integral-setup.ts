import { execFileSync } from 'node:child_process';
import setup from './qa-responsive-setup';

export const profiles = {
  lector: ['Dashboard:Ver', 'MetodosPago:Ver'],
  crear: ['Dashboard:Ver', 'MetodosPago:Ver', 'MetodosPago:Crear'],
  editar: ['Dashboard:Ver', 'MetodosPago:Ver', 'MetodosPago:Editar'],
  activar: ['Dashboard:Ver', 'MetodosPago:Ver', 'MetodosPago:Activar'],
  desactivar: ['Dashboard:Ver', 'MetodosPago:Ver', 'MetodosPago:Desactivar'],
  eliminar: ['Dashboard:Ver', 'MetodosPago:Ver', 'MetodosPago:EliminarLogico'],
  sinacceso: ['Dashboard:Ver']
} as const;
export type Profile = keyof typeof profiles;
export const fiveQaUser = (profile:Profile) => 'e2e_qa_metodo_'+profile.toLowerCase();

export default async function prepare(){
  const db=/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/.exec(process.env.ConnectionStrings__DefaultConnection||'');
  if(process.env.CI!=='true'||process.env.GITHUB_REPOSITORY!=='solqaryn/Solqaryn'||process.env.GITHUB_REF!=='refs/heads/qa'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.PHASE7_API_URL!=='http://127.0.0.1:5005'||process.env.PLAYWRIGHT_TEST_BASE_URL!=='http://127.0.0.1:4200'||process.env.E2E_TENANT_ID!=='1'||process.env.PHASE7_ADMIN_USERNAME!=='e2e_admin'||!db)throw Error('QA isolated fixture required');
  await setup();
  const execute=(input:string)=>execFileSync('mysql',['--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root','--batch','--skip-column-names','solqaryn_qa_route_audit'],{input,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:db[1]}}).trim();
  if(execute("SELECT DATABASE(), SUBSTRING_INDEX(CURRENT_USER(),'@',1);")!=='solqaryn_qa_route_audit\troot')throw Error('Wrong disposable database');
  for(const [profile,permissions] of Object.entries(profiles)){
    const user=fiveQaUser(profile as Profile),tenant=profile==='empresaB'?2:1;
    const codes=permissions.map(p=>"'"+p.replace(':','.').toUpperCase()+"'").join(',');
    const predicate="Codigo IN ("+codes+") AND Ambito=1 AND Activo=1 AND Eliminado=0";
    if(execute("SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE "+predicate+";")!==String(permissions.length))throw Error('Missing canonical permissions '+profile);
    const result=execute(`
START TRANSACTION;
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES ('${user}','${user.toUpperCase()}','Fixture QA descartable de métodos de pago',0,0,1,${tenant},1,0,UTC_TIMESTAMP());
SET @role=LAST_INSERT_ID();
INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT '${user}','QA permiso métodos de pago',PasswordHash,@role,1,0,0,UTC_TIMESTAMP() FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
SET @created=ROW_COUNT();
SET @user=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
SELECT @user,${tenant},@role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @created=1;
INSERT INTO RolPermisos (RolId,PermisoId) SELECT @role,Id FROM Permisos WHERE ${predicate};
COMMIT;
SELECT CONCAT(@created,':',COUNT(*)) FROM RolPermisos WHERE RolId=@role;
`);
    if(result!=='1:'+permissions.length)throw Error('Fixture granular invalid '+profile);
  }
  console.log('QA_UI01_METODOS_RBAC_FIXTURES=PASS roles=7 isolated=YES');
}
