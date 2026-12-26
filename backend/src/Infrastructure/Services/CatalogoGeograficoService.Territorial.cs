using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Services;

public sealed partial class CatalogoGeograficoService
{
    private static GeoTerritorialPlataformaDto Vista(NivelDivisionAdministrativa x) =>
        new(new(x.Id,x.PaisId,null,null,null,x.Orden,x.Codigo,x.NombreSingular,x.NombrePlural),x.Activo,x.Revision,x.FuenteId);
    private static GeoTerritorialPlataformaDto Vista(DivisionAdministrativa x) =>
        new(new(x.Id,x.PaisId,x.NivelId,x.PadreId,null,null,x.CodigoOficial,x.Nombre,null),x.Activa,x.Revision,x.FuenteId);
    private static GeoTerritorialPlataformaDto Vista(LocalidadGeografica x) =>
        new(new(x.Id,x.PaisId,null,null,x.DivisionId,null,x.CodigoOficial,x.Nombre,null),x.Activa,x.Revision,x.FuenteId);

    private static void TipoValido(GeoTipoTerritorial tipo)
    {
        if (!Enum.IsDefined(tipo)) throw new BusinessRuleException("Tipo territorial no válido.");
    }
    private static string Normalizado(string valor) => valor.ToUpperInvariant().Normalize(System.Text.NormalizationForm.FormC);
    private static string? CodigoOpcional(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : Texto(valor,80,"código territorial");
    private static void Identidad(bool condicion)
    {
        if (!condicion) throw new BusinessRuleException("La identidad territorial no puede alterarse. Registra una nueva referencia si corresponde.");
    }
    private async Task PaisVigente(int id,CancellationToken ct)
    {
        if (id <= 0 || !await DbTerritorial.Paises.AnyAsync(x=>x.Id==id&&x.Activo,ct))
            throw new BusinessRuleException("El país no existe o no está vigente.");
    }
    private async Task<NivelDivisionAdministrativa> NivelVigente(int pais,int nivel,CancellationToken ct)
        => await DbTerritorial.NivelesDivisionAdministrativa.SingleOrDefaultAsync(x=>x.Id==nivel&&x.PaisId==pais&&x.Activo,ct)
           ?? throw new BusinessRuleException("El nivel no pertenece al país o no está vigente.");
    private async Task<DivisionAdministrativa> DivisionVigente(int pais,int division,CancellationToken ct)
        => await DbTerritorial.DivisionesAdministrativas.SingleOrDefaultAsync(x=>x.Id==division&&x.PaisId==pais&&x.Activa,ct)
           ?? throw new BusinessRuleException("La división no pertenece al país o no está vigente.");
    private async Task ValidarPadre(int pais,int nivel,int? padre,int? id,CancellationToken ct)
    {
        var n=await NivelVigente(pais,nivel,ct);
        if (n.Orden==1)
        {
            if (padre.HasValue) throw new BusinessRuleException("El primer nivel no admite padre.");
            return;
        }
        if (!padre.HasValue || padre==id) throw new BusinessRuleException("Selecciona una división padre válida.");
        var p=await DivisionVigente(pais,padre.Value,ct);
        var pn=await NivelVigente(pais,p.NivelId,ct);
        if (pn.Orden!=n.Orden-1) throw new BusinessRuleException("El padre debe pertenecer al nivel inmediatamente anterior del mismo país.");
        // Todo arco reduce el orden; orden y nivel de cada división son inmutables.
    }

    private async Task<GeoPaginaDto<GeoTerritorialPlataformaDto>> ConsultaTerritorial(GeoTipoTerritorial tipo,
        int paisId,int? nivelId,int? padreId,int? divisionId,string? buscar,bool? activo,int pagina,int tamano,CancellationToken ct)
    {
        TipoValido(tipo); Pagina(pagina,tamano);
        if (paisId<=0 || nivelId is <=0 || padreId is <0 || divisionId is <=0)
            throw new BusinessRuleException("Filtros territoriales no válidos.");
        var texto=string.IsNullOrWhiteSpace(buscar)?null:Normalizado(Texto(buscar,150,"búsqueda"));
        var offset=checked((pagina-1)*tamano);
        if (tipo==GeoTipoTerritorial.Nivel)
        {
            var q=DbTerritorial.NivelesDivisionAdministrativa.AsNoTracking().Where(x=>x.PaisId==paisId);
            if (activo.HasValue) q=q.Where(x=>x.Activo==activo.Value);
            if (texto!=null) q=q.Where(x=>x.NombreSingular.ToUpper().Contains(texto)||x.NombrePlural.ToUpper().Contains(texto)||x.Codigo.Contains(texto));
            var total=await q.CountAsync(ct);
            return new((await q.OrderBy(x=>x.Orden).ThenBy(x=>x.Id).Skip(offset).Take(tamano).ToListAsync(ct)).Select(Vista).ToList(),total,pagina,tamano);
        }
        if (tipo==GeoTipoTerritorial.Division)
        {
            var q=DbTerritorial.DivisionesAdministrativas.AsNoTracking().Where(x=>x.PaisId==paisId);
            if (activo.HasValue) q=q.Where(x=>x.Activa==activo.Value);
            if (nivelId.HasValue) q=q.Where(x=>x.NivelId==nivelId.Value);
            if (padreId.HasValue) q=q.Where(x=>x.PadreClave==padreId.Value);
            if (texto!=null) q=q.Where(x=>x.NombreNormalizado.Contains(texto)||(x.CodigoNormalizado!=null&&x.CodigoNormalizado.Contains(texto)));
            var total=await q.CountAsync(ct);
            return new((await q.OrderBy(x=>x.NombreNormalizado).ThenBy(x=>x.Id).Skip(offset).Take(tamano).ToListAsync(ct)).Select(Vista).ToList(),total,pagina,tamano);
        }
        else
        {
            var q=DbTerritorial.LocalidadesGeograficas.AsNoTracking().Where(x=>x.PaisId==paisId);
            if (activo.HasValue) q=q.Where(x=>x.Activa==activo.Value);
            if (divisionId.HasValue) q=q.Where(x=>x.DivisionId==divisionId.Value);
            if (texto!=null) q=q.Where(x=>x.NombreNormalizado.Contains(texto)||(x.CodigoNormalizado!=null&&x.CodigoNormalizado.Contains(texto)));
            var total=await q.CountAsync(ct);
            return new((await q.OrderBy(x=>x.NombreNormalizado).ThenBy(x=>x.Id).Skip(offset).Take(tamano).ToListAsync(ct)).Select(Vista).ToList(),total,pagina,tamano);
        }
    }

    public async Task<GeoPaginaDto<GeoTerritorialPlataformaDto>> ListarTerritorialPlataformaAsync(GeoTipoTerritorial tipo,
        int paisId,int? nivelId,int? padreId,int? divisionId,string? buscar,bool? activo,int pagina,int tamano,CancellationToken ct)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver,ct);
        return await ConsultaTerritorial(tipo,paisId,nivelId,padreId,divisionId,buscar,activo,pagina,tamano,ct);
    }
    public async Task<GeoPaginaDto<GeoTerritorialLecturaDto>> ListarTerritorialEmpresaAsync(int empresaId,GeoTipoTerritorial tipo,
        int paisId,int? nivelId,int? padreId,int? divisionId,string? buscar,int pagina,int tamano,CancellationToken ct)
    {
        await ExigirEmpresaAsync(empresaId,ct); await PaisVigente(paisId,ct);
        var result=await ConsultaTerritorial(tipo,paisId,nivelId,padreId,divisionId,buscar,true,pagina,tamano,ct);
        return new(result.Items.Select(x=>x.Registro).ToList(),result.Total,result.Pagina,result.Tamano);
    }
    private async Task<GeoTerritorialPlataformaDto> PersistirTerritorio(AccionPermiso accion, string entidad,
        GeoTerritorialPlataformaDto? anterior,Func<GeoTerritorialPlataformaDto> nuevo,CancellationToken ct)
    {
        await ExigirGlobalAsync(accion,ct); await DbTerritorial.SaveChangesAsync(ct);
        var resultado=nuevo();
        await AuditoriaTerritorial.RegistrarEstrictoAsync(Global,accion,"Catálogo territorial actualizado.",resultado.Registro.Id,entidad,anterior,resultado);
        return resultado;
    }

    public Task<GeoTerritorialPlataformaDto> GuardarTerritorialAsync(GeoTipoTerritorial tipo,int? id,GeoTerritorialGuardarDto dto,CancellationToken ct)
    {
        TipoValido(tipo); var accion=id.HasValue?AccionPermiso.Editar:AccionPermiso.Crear;
        return EscrituraAsync(accion,async () =>
        {
            await PaisVigente(dto.PaisId,ct); await ValidarFuenteAsync(dto.FuenteId,ct);
            var nombre=Texto(dto.Nombre,150,"nombre");
            if (tipo==GeoTipoTerritorial.Nivel)
            {
                if (dto.Orden is null or <1 or >50 || dto.NivelId.HasValue||dto.PadreId.HasValue||dto.DivisionId.HasValue)
                    throw new BusinessRuleException("Los datos del nivel no son válidos.");
                var codigo=Codigo(dto.Codigo,@"^[A-Z0-9][A-Z0-9_-]{0,39}$",40,"código de nivel",mayuscula:true);
                var singular=Texto(nombre,100,"denominación singular");var plural=Texto(dto.NombrePlural,100,"denominación plural");
                NivelDivisionAdministrativa x; GeoTerritorialPlataformaDto? anterior=null;
                if (id.HasValue)
                {
                    x=await DbTerritorial.NivelesDivisionAdministrativa.SingleOrDefaultAsync(v=>v.Id==id.Value,ct)??throw new ResourceNotFoundException("Nivel no encontrado.");
                    Revision(x.Revision,dto.Revision); Identidad(x.PaisId==dto.PaisId&&x.Orden==dto.Orden&&x.Codigo==codigo);
                    anterior=Vista(x);
                }
                else
                {
                    AltaSinRevision(dto.Revision);
                    if(dto.Orden>1&&!await DbTerritorial.NivelesDivisionAdministrativa.AnyAsync(v=>v.PaisId==dto.PaisId&&v.Orden==dto.Orden-1&&v.Activo,ct))
                        throw new BusinessRuleException("Registra primero el nivel anterior vigente.");
                    if(await DbTerritorial.NivelesDivisionAdministrativa.AnyAsync(v=>v.PaisId==dto.PaisId&&(v.Orden==dto.Orden||v.Codigo==codigo),ct))
                        throw new ConflictException("El nivel o su código ya existe en el país.");
                    x=new(){PaisId=dto.PaisId,Orden=dto.Orden.Value,Codigo=codigo};DbTerritorial.Add(x);
                }
                if(id.HasValue)x.Revision=checked(x.Revision+1);
                x.NombreSingular=singular;x.NombrePlural=plural;x.FuenteId=dto.FuenteId;
                return await PersistirTerritorio(accion,nameof(NivelDivisionAdministrativa),anterior,()=>Vista(x),ct);
            }
            if(tipo==GeoTipoTerritorial.Division)
            {
                if(dto.NivelId is not >0||dto.Orden.HasValue||dto.DivisionId.HasValue||dto.NombrePlural!=null)
                    throw new BusinessRuleException("Los datos de división no son válidos.");
                await ValidarPadre(dto.PaisId,dto.NivelId.Value,dto.PadreId,id,ct);
                var codigo=CodigoOpcional(dto.Codigo);var cn=codigo==null?null:Normalizado(codigo);var nn=Normalizado(nombre);
                DivisionAdministrativa x;GeoTerritorialPlataformaDto? anterior=null;
                if(id.HasValue)
                {
                    x=await DbTerritorial.DivisionesAdministrativas.SingleOrDefaultAsync(v=>v.Id==id.Value,ct)??throw new ResourceNotFoundException("División no encontrada.");
                    Revision(x.Revision,dto.Revision);Identidad(x.PaisId==dto.PaisId&&x.NivelId==dto.NivelId&&x.CodigoOficial==codigo&&x.PadreId==dto.PadreId);
                    anterior=Vista(x);
                }
                else {AltaSinRevision(dto.Revision);x=new(){PaisId=dto.PaisId,NivelId=dto.NivelId.Value,PadreId=dto.PadreId,PadreClave=dto.PadreId??0,CodigoOficial=codigo,CodigoNormalizado=cn};}
                if(await DbTerritorial.DivisionesAdministrativas.AnyAsync(v=>v.PaisId==dto.PaisId&&v.NivelId==dto.NivelId&&v.PadreClave==(dto.PadreId??0)&&(v.Id!=(id??0))&&(v.NombreNormalizado==nn||(cn!=null&&v.CodigoNormalizado==cn)),ct))
                    throw new ConflictException("Ya existe una división con ese nombre o código en el ámbito indicado.");
                if(!id.HasValue)DbTerritorial.Add(x);else x.Revision=checked(x.Revision+1);
                x.Nombre=nombre;x.NombreNormalizado=nn;x.FuenteId=dto.FuenteId;
                return await PersistirTerritorio(accion,nameof(DivisionAdministrativa),anterior,()=>Vista(x),ct);
            }
            else
            {
                if(dto.DivisionId is not >0||dto.Orden.HasValue||dto.NivelId.HasValue||dto.PadreId.HasValue||dto.NombrePlural!=null)
                    throw new BusinessRuleException("Los datos de localidad no son válidos.");
                await DivisionVigente(dto.PaisId,dto.DivisionId.Value,ct);
                var codigo=CodigoOpcional(dto.Codigo);var cn=codigo==null?null:Normalizado(codigo);var nn=Normalizado(nombre);
                LocalidadGeografica x;GeoTerritorialPlataformaDto? anterior=null;
                if(id.HasValue)
                {
                    x=await DbTerritorial.LocalidadesGeograficas.SingleOrDefaultAsync(v=>v.Id==id.Value,ct)??throw new ResourceNotFoundException("Localidad no encontrada.");
                    Revision(x.Revision,dto.Revision);Identidad(x.PaisId==dto.PaisId&&x.DivisionId==dto.DivisionId&&x.CodigoOficial==codigo);
                    anterior=Vista(x);
                }
                else {AltaSinRevision(dto.Revision);x=new(){PaisId=dto.PaisId,DivisionId=dto.DivisionId.Value,CodigoOficial=codigo,CodigoNormalizado=cn};}
                if(await DbTerritorial.LocalidadesGeograficas.AnyAsync(v=>v.PaisId==dto.PaisId&&v.DivisionId==dto.DivisionId&&(v.Id!=(id??0))&&(v.NombreNormalizado==nn||(cn!=null&&v.CodigoNormalizado==cn)),ct))
                    throw new ConflictException("Ya existe una localidad con ese nombre o código en la división.");
                if(!id.HasValue)DbTerritorial.Add(x);else x.Revision=checked(x.Revision+1);
                x.Nombre=nombre;x.NombreNormalizado=nn;x.FuenteId=dto.FuenteId;
                return await PersistirTerritorio(accion,nameof(LocalidadGeografica),anterior,()=>Vista(x),ct);
            }
        },ct);
    }

    public Task<GeoTerritorialPlataformaDto> CambiarEstadoTerritorialAsync(GeoTipoTerritorial tipo,int id,bool activo,long revision,CancellationToken ct)
    {
        TipoValido(tipo);var accion=activo?AccionPermiso.Activar:AccionPermiso.Desactivar;
        return EscrituraAsync(accion,async () =>
        {
            if(tipo==GeoTipoTerritorial.Nivel)
            {
                var x=await DbTerritorial.NivelesDivisionAdministrativa.SingleOrDefaultAsync(v=>v.Id==id,ct)??throw new ResourceNotFoundException("Nivel no encontrado.");
                Revision(x.Revision,revision);var anterior=Vista(x);if(x.Activo==activo)return anterior;
                if(activo)
                {
                    await PaisVigente(x.PaisId,ct);
                    if(x.Orden>1&&!await DbTerritorial.NivelesDivisionAdministrativa.AnyAsync(v=>v.PaisId==x.PaisId&&v.Orden==x.Orden-1&&v.Activo,ct))
                        throw new BusinessRuleException("Activa primero el nivel anterior.");
                }
                else if(await DbTerritorial.DivisionesAdministrativas.AnyAsync(v=>v.NivelId==x.Id&&v.Activa,ct)
                    ||await DbTerritorial.NivelesDivisionAdministrativa.AnyAsync(v=>v.PaisId==x.PaisId&&v.Orden>x.Orden&&v.Activo,ct))
                    throw new BusinessRuleException("El nivel tiene divisiones o niveles posteriores activos.");
                x.Activo=activo;x.Revision=checked(x.Revision+1);
                return await PersistirTerritorio(accion,nameof(NivelDivisionAdministrativa),anterior,()=>Vista(x),ct);
            }
            if(tipo==GeoTipoTerritorial.Division)
            {
                var x=await DbTerritorial.DivisionesAdministrativas.SingleOrDefaultAsync(v=>v.Id==id,ct)??throw new ResourceNotFoundException("División no encontrada.");
                Revision(x.Revision,revision);var anterior=Vista(x);if(x.Activa==activo)return anterior;
                if(activo){await PaisVigente(x.PaisId,ct);await ValidarPadre(x.PaisId,x.NivelId,x.PadreId,x.Id,ct);}
                else if(await DbTerritorial.DivisionesAdministrativas.AnyAsync(v=>v.PadreId==id&&v.Activa,ct)
                    ||await DbTerritorial.LocalidadesGeograficas.AnyAsync(v=>v.DivisionId==id&&v.Activa,ct))
                    throw new BusinessRuleException("La división tiene divisiones hijas o localidades activas.");
                x.Activa=activo;x.Revision=checked(x.Revision+1);
                return await PersistirTerritorio(accion,nameof(DivisionAdministrativa),anterior,()=>Vista(x),ct);
            }
            else
            {
                var x=await DbTerritorial.LocalidadesGeograficas.SingleOrDefaultAsync(v=>v.Id==id,ct)??throw new ResourceNotFoundException("Localidad no encontrada.");
                Revision(x.Revision,revision);var anterior=Vista(x);if(x.Activa==activo)return anterior;
                if(activo){await PaisVigente(x.PaisId,ct);await DivisionVigente(x.PaisId,x.DivisionId,ct);}
                x.Activa=activo;x.Revision=checked(x.Revision+1);
                return await PersistirTerritorio(accion,nameof(LocalidadGeografica),anterior,()=>Vista(x),ct);
            }
        },ct);
    }
}
