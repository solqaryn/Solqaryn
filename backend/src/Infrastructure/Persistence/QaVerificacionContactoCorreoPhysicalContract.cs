using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Contrato físico candidato del outbox privado de verificación. Sin habilitación efectiva.</summary>
public static class QaVerificacionContactoCorreoPhysicalContract
{
    public const string MigrationId="20261231162100_QaVerificacionContactoCorreoOutbox";
    public const string Tabla="VerificacionContactoCorreoOutbox";

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        string[] esperadas=["DesafioId:char(36):NO","UsuarioId:int:YES","EmpresaId:int:YES","CuentaClienteId:int:YES",
            "Estado:int:NO","Intentos:int:NO","Revision:bigint:NO","LeaseId:char(36):YES","LeaseHastaUtc:datetime(6):YES",
            "NoAntesUtc:datetime(6):NO","ExpiraUtc:datetime(6):NO","CerradoUtc:datetime(6):YES","ClaveVersion:int:YES",
            "Nonce:binary(12):YES","Cifrado:varbinary(6):YES","Tag:binary(16):YES"];
        var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='VerificacionContactoCorreoOutbox'").ToListAsync(ct);
        if(!columnas.ToHashSet(StringComparer.Ordinal).SetEquals(esperadas))
            throw new InvalidOperationException("AUTH-10: esquema privado de verificación incorrecto.");
        var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='VerificacionContactoCorreoOutbox' GROUP BY k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE").ToListAsync(ct);
        string[] referencias=["FK_VCCOutbox_UsuarioDesafio:UsuarioId,DesafioId->UsuarioDesafiosContacto:UsuarioId,Id:CASCADE",
            "FK_VCCOutbox_ClienteDesafio:EmpresaId,CuentaClienteId,DesafioId->CuentaClienteDesafiosContacto:EmpresaId,CuentaClienteId,Id:CASCADE"];
        if(!fks.ToHashSet(StringComparer.Ordinal).SetEquals(referencias))
            throw new InvalidOperationException("AUTH-10: referencias del outbox de verificación incorrectas.");
        var indices=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('UsuarioDesafiosContacto','CuentaClienteDesafiosContacto','VerificacionContactoCorreoOutbox') GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
        string[] idx=["UsuarioDesafiosContacto:AK_UDesafioContacto_Dueno:UsuarioId,Id:0","CuentaClienteDesafiosContacto:AK_CDesafioContacto_Dueno:EmpresaId,CuentaClienteId,Id:0",
            "VerificacionContactoCorreoOutbox:PRIMARY:DesafioId:0","VerificacionContactoCorreoOutbox:IX_VCCOutbox_Usuario:UsuarioId,DesafioId:1",
            "VerificacionContactoCorreoOutbox:IX_VCCOutbox_Cliente:EmpresaId,CuentaClienteId,DesafioId:1","VerificacionContactoCorreoOutbox:IX_VCCOutbox_Elegible:Estado,NoAntesUtc,ExpiraUtc:1","VerificacionContactoCorreoOutbox:IX_VCCOutbox_Lease:Estado,LeaseHastaUtc:1"];
        if(!idx.All(x=>indices.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("AUTH-10: índices privados de verificación incorrectos.");
        var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='VerificacionContactoCorreoOutbox' AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
        if(!checks.ToHashSet(StringComparer.Ordinal).SetEquals(new[]{"CK_VerificacionContactoCorreoOutbox_Datos","CK_VerificacionContactoCorreoOutbox_Estado","CK_VCCOutbox_Propietario","CK_VCCOutbox_Codigo"}))
            throw new InvalidOperationException("AUTH-10: restricciones privadas de verificación incompletas.");
    }

    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
    {
        var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM VerificacionContactoCorreoOutbox)) AS Value").SingleAsync(ct);
        if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))
            throw new InvalidOperationException("AUTH-10: adopción de cola sólo en esquema nuevo y vacío.");
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
