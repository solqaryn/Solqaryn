import { execFileSync } from 'node:child_process';
import setup from './qa-responsive-setup';
import { exigirQA, lector, editor, permisosLectura, permisosEdicion } from './qa-priority54-contract';

export default async function prepare(): Promise<void> {
  exigirQA();
  await setup();
  const match=/Password=([^;]+);/.exec(process.env.ConnectionStrings__DefaultConnection||'');
  if(!match) throw Error('Identidad MySQL descartable no acreditada.');
  const ejecutar=(sql:string)=>execFileSync('mysql',[
    '--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root',
    '--batch','--skip-column-names','solqaryn_qa_route_audit'
  ],{input:sql,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:match[1]}}).trim();
  for(const [user,permissions] of [[lector,permisosLectura],[editor,permisosEdicion]] as const){
    const codes=permissions.map(p=>"'"+p.replace(':','.').toUpperCase()+"'").join(',');
    if(ejecutar(`SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;`)!==String(permissions.length)) {
      throw Error('Permisos de la cohorte no acreditados: '+user);
    }
    const result=ejecutar(`
      START TRANSACTION;
      INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
      VALUES ('${user}','${user.toUpperCase()}','Actor aislado de cierre QA 54',0,0,1,1,1,0,UTC_TIMESTAMP());
      SET @priority_role=LAST_INSERT_ID();
      INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
      SELECT '${user}','QA prioridad 54',PasswordHash,@priority_role,1,0,0,UTC_TIMESTAMP()
      FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
      SET @priority_created=ROW_COUNT();
      SET @priority_user=LAST_INSERT_ID();
      INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
      SELECT @priority_user,1,@priority_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @priority_created=1;
      INSERT INTO RolPermisos (RolId,PermisoId)
      SELECT @priority_role,Id FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
      COMMIT;
      SELECT CONCAT(@priority_created,':',COUNT(*)) FROM RolPermisos WHERE RolId=@priority_role;`);
    if(result!=='1:'+permissions.length) throw Error('Actor QA no acreditado: '+user);
  }
}
