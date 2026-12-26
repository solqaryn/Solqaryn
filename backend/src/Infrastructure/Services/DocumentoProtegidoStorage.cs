using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using System.Security.Cryptography;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Borrador GEO04 interno. Consumidores explícitos deben verificar autoridad y transacción antes de acceder.</summary>
internal sealed class DocumentoProtegidoStorage(AppDbContext db,DocumentoClavesProvider claves)
{
    public async Task<DocumentoIdentidadResumenDto?> AplicarAsync<T>(T entidad,int propietarioId,int empresaId,
        string clase,DocumentoEntradaDto? entrada,CancellationToken ct=default) where T:class
    {
        if(db.Database.CurrentTransaction is null||propietarioId<=0)
            throw new InvalidOperationException("El documento requiere propietario persistido y operación transaccional.");
        var entry=db.Entry(entidad);
        if(entry.State is EntityState.Detached or EntityState.Deleted)
            throw new ForbiddenAccessException("Propietario no disponible.");
        if(entrada is null)return await ResumenAsync(entidad,propietarioId,empresaId,clase,ct);
        if(entrada.Eliminar)
        {
            if(entrada.ReglaId.HasValue||entrada.Revision.HasValue||!string.IsNullOrWhiteSpace(entrada.Valor))
                throw new BusinessRuleException("Confirma el retiro sin proporcionar otro documento.");
            entry.Property<int?>("DocumentoTipoId").CurrentValue=null;
            entry.Property<int?>("DocumentoReglaId").CurrentValue=null;
            entry.Property<int?>("DocumentoVersionClave").CurrentValue=null;
            foreach(var property in new[]{"DocumentoNonce","DocumentoCifrado","DocumentoTag","DocumentoHuella"})
                entry.Property<byte[]?>(property).CurrentValue=null;
            return null;
        }
        if(entrada.ReglaId is not >0||entrada.Revision is not >0||string.IsNullOrWhiteSpace(entrada.Valor))
            throw new BusinessRuleException("Selecciona una regla vigente y escribe el documento.");
        // Lock exact rule row, so deactivation cannot race a newly accepted value.
        var bloqueada=(await db.ReglasDocumentoPais.FromSqlInterpolated($"SELECT * FROM ReglasDocumentoPais WHERE Id={entrada.ReglaId.Value} FOR UPDATE").ToListAsync(ct)).SingleOrDefault();
        if(bloqueada is null||!bloqueada.Activa||bloqueada.Revision!=entrada.Revision)
            throw new ConflictException("La regla documental cambió. Recarga antes de guardar.");
        var fila=await (from regla in db.Set<ReglaDocumentoPais>().AsNoTracking()
                        join tipo in db.Set<TipoDocumentoPais>().AsNoTracking() on regla.TipoDocumentoId equals tipo.Id
                        join pais in db.Paises.AsNoTracking() on tipo.PaisId equals pais.Id
                        where regla.Id==entrada.ReglaId&&regla.Activa&&pais.Activo
                        select new { Regla=regla,Tipo=tipo,Pais=pais.Nombre }).SingleOrDefaultAsync(ct)
            ??throw new BusinessRuleException("La regla documental ya no está vigente.");
        if(fila.Regla.Revision!=entrada.Revision)throw new ConflictException("La regla documental cambió. Recarga antes de guardar.");
        if(clase=="usuario"&&!fila.Tipo.Personal||(clase is "empresa" or "plataforma")&&!fila.Tipo.Fiscal)
            throw new BusinessRuleException("El tipo de documento no corresponde al propósito.");
        var canonico=NormalizacionDocumentoPais.Normalizar(entrada.Valor,fila.Regla.LongitudMin,fila.Regla.LongitudMax,
            fila.Regla.MascaraCanonica,fila.Regla.Separadores,fila.Regla.AlgoritmoChecksum,true)!;
        if (clase == "cliente" && await db.Clientes.AnyAsync(x => x.Id != propietarioId &&
            x.IdentidadORTNNormalizada != null && x.IdentidadORTNNormalizada.Replace(".", "").ToUpper() == canonico,ct) ||
            clase == "proveedor" && await db.Proveedores.AnyAsync(x => x.Id != propietarioId &&
            x.DocumentoNormalizado != null && x.DocumentoNormalizado.Replace(".", "").ToUpper() == canonico,ct))
            throw new ConflictException("Existe una coincidencia histórica sin tipo confirmado. Revisa el registro antes de continuar.");
        var version=claves.VersionActiva();var key=claves.Cifrado(version);byte[]? hmac=null;
        try
        {
            hmac=claves.Huella();
            var protegido=DocumentoPrivadoCrypto.Cifrar(canonico,empresaId,fila.Tipo.Id,propietarioId,clase,version,key,hmac);
            entry.Property<int?>("DocumentoTipoId").CurrentValue=fila.Tipo.Id;
            entry.Property<int?>("DocumentoReglaId").CurrentValue=fila.Regla.Id;
            entry.Property<int?>("DocumentoVersionClave").CurrentValue=version;
            entry.Property<byte[]?>("DocumentoNonce").CurrentValue=protegido.Nonce;
            entry.Property<byte[]?>("DocumentoCifrado").CurrentValue=protegido.TextoCifrado;
            entry.Property<byte[]?>("DocumentoTag").CurrentValue=protegido.Tag;
            entry.Property<byte[]?>("DocumentoHuella").CurrentValue=protegido.Huella;
            // El índice único por EmpresaId+Tipo+Huella resuelve la carrera; la transacción
            // propietaria debe traducir duplicidad específica sin revelar documento o tercero.
            return new(fila.Tipo.Id,fila.Tipo.PaisId,fila.Pais,fila.Tipo.Nombre,"****",false,false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
            if(hmac is not null)CryptographicOperations.ZeroMemory(hmac);
        }
    }

    public async Task<DocumentoIdentidadResumenDto?> ResumenAsync<T>(T entidad,int propietarioId,int empresaId,string clase,CancellationToken ct=default) where T:class
    {
        var entry=db.Entry(entidad);
        if(entry.State==EntityState.Detached)throw new ForbiddenAccessException("Propietario no disponible.");
        var tipoId=entry.Property<int?>("DocumentoTipoId").CurrentValue;
        if(!tipoId.HasValue)return null;
        var t=await (from tipo in db.Set<TipoDocumentoPais>().AsNoTracking()
                     join pais in db.Paises.AsNoTracking() on tipo.PaisId equals pais.Id
                     where tipo.Id==tipoId.Value
                     select new{Tipo=tipo,Pais=pais.Nombre}).SingleAsync(ct);
        // La lista/consulta muestra máscara opaca sin descifrar documento ni recuperar cuatros dígitos.
        return new(t.Tipo.Id,t.Tipo.PaisId,t.Pais,t.Tipo.Nombre,"****",false,false);
    }

    public async Task<string?> LeerFiscalInternoAsync<T>(T entidad,int propietarioId,int empresaId,string clase,CancellationToken ct=default) where T:class
    {
        if(db.Database.CurrentTransaction is null)throw new ForbiddenAccessException("La emisión requiere operación transaccional.");
        var entry=db.Entry(entidad);
        if(entry.State==EntityState.Detached)throw new ForbiddenAccessException("Propietario no disponible.");
        var tipoId=entry.Property<int?>("DocumentoTipoId").CurrentValue;
        if(!tipoId.HasValue)return null;
        if(!await db.Set<TipoDocumentoPais>().AsNoTracking().AnyAsync(x=>x.Id==tipoId.Value&&x.Fiscal,ct))
            return null;
        var version=entry.Property<int?>("DocumentoVersionClave").CurrentValue??throw new CryptographicException("Documento protegido incompleto.");
        byte[] Leer(string name)=>entry.Property<byte[]?>(name).CurrentValue??throw new CryptographicException("Documento protegido incompleto.");
        var dato=new DocumentoPrivadoCrypto.Protegido(version,Leer("DocumentoNonce"),Leer("DocumentoCifrado"),Leer("DocumentoTag"),Leer("DocumentoHuella"));
        var key=claves.Cifrado(version);
        try{return DocumentoPrivadoCrypto.Descifrar(dato,empresaId,tipoId.Value,propietarioId,clase,key);}
        finally{CryptographicOperations.ZeroMemory(key);}
    }
}
