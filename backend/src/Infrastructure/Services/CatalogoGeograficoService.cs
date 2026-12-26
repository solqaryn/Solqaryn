using System.Data;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed partial class CatalogoGeograficoService(AppDbContext db, ICurrentUserService current,
    IUsuarioScopeService scope, IPermisoService permisos, IAuditoriaService auditoria) : ICatalogoGeograficoService
{
    private AppDbContext DbTerritorial => db;
    private IAuditoriaService AuditoriaTerritorial => auditoria;
    private const ModuloSistema Global = ModuloSistema.ConfiguracionPlataforma;
    private async Task ExigirGlobalAsync(AccionPermiso accion, CancellationToken ct)
    {
        if (!current.EstaAutenticado || !current.EsSesionPlataforma || current.EmpresaEntradaId.HasValue ||
            current.RevisionPlataformaId is not null || current.UsuarioId is not > 0 ||
            db.AuthorizedEmpresaId.HasValue || !await scope.TienePermisoPlataformaAsync(Global, accion, ct))
            throw new ForbiddenAccessException("Se requiere autorización explícita de plataforma para el catálogo geográfico.");
    }

    private async Task ExigirEmpresaAsync(int empresaId, CancellationToken ct)
    {
        if (!current.EstaAutenticado || empresaId <= 0 || db.AuthorizedEmpresaId != empresaId ||
            current.RevisionPlataformaId is not null ||
            await scope.ObtenerActualAsync(empresaId, ct) is null)
            throw new ForbiddenAccessException("Se requiere empresa autorizada para consultar el catálogo geográfico.");
        await permisos.VerificarPermisoAsync(empresaId, ModuloSistema.Configuracion, AccionPermiso.Ver);
    }

    private static string Texto(string? valor, int max, string campo)
    {
        var s = (valor ?? "").Trim();
        if (s.Length == 0 || s.Length > max || s.Any(char.IsControl))
            throw new BusinessRuleException($"El campo {campo} es obligatorio y debe tener hasta {max} caracteres.");
        return s.Normalize(NormalizationForm.FormC);
    }
    private static string Codigo(string? valor, string patron, int max, string campo, bool mayuscula = false, bool minuscula = false)
    {
        var s = Texto(valor, max, campo);
        if (mayuscula) s = s.ToUpperInvariant();
        if (minuscula) s = s.ToLowerInvariant();
        if (!Regex.IsMatch(s, patron, RegexOptions.CultureInvariant))
            throw new BusinessRuleException($"El formato de {campo} no es válido.");
        return s;
    }
    private static void Pagina(int pagina, int tamano)
    {
        if (pagina < 1 || pagina > 1_000_000 || tamano is < 1 or > 100)
            throw new BusinessRuleException("Página o tamaño fuera de rango.");
    }
    private static void Revision(long actual, long? solicitada)
    {
        if (solicitada is null || solicitada != actual)
            throw new ConflictException("El registro cambió. Recarga antes de guardar.");
    }
    private static void AltaSinRevision(long? revision)
    {
        if (revision.HasValue) throw new BusinessRuleException("Una alta no admite revisión de otro registro.");
    }
    private static IReadOnlyList<GeoVinculoDto> ValidarVinculos(IReadOnlyList<GeoVinculoDto>? datos, string campo)
    {
        if (datos is null || datos.Count is < 1 or > 100 || datos.Any(x => x is null || x.ReferenciaId <= 0 || x.FuenteId <= 0) ||
            datos.Select(x => x.ReferenciaId).Distinct().Count() != datos.Count)
            throw new BusinessRuleException($"Selecciona referencias vigentes y no duplicadas de {campo}.");
        return datos;
    }

    private async Task<T> EscrituraAsync<T>(AccionPermiso accion, Func<Task<T>> ejecutar, CancellationToken ct)
    {
        await ExigirGlobalAsync(accion, ct);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            await ExigirGlobalAsync(accion, ct);
            var resultado = await ejecutar();
            await ExigirGlobalAsync(accion, ct);
            await tx.CommitAsync(ct);
            return resultado;
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("El registro cambió. Recarga antes de guardar.");
        }
        catch (DbUpdateException ex) when (ex.GetBaseException() is MySqlException { Number: 1062 or 1451 or 1452 or 1213 or 1205 })
        {
            throw new ConflictException("Conflicto de código, referencia o edición concurrente. Recarga antes de guardar.");
        }
        catch (MySqlException ex) when (ex.Number is 1213 or 1205)
        {
            throw new ConflictException("Conflicto de edición concurrente. Recarga antes de guardar.");
        }
    }

    private async Task ValidarFuenteAsync(int id, CancellationToken ct)
    {
        if (id <= 0 || !await db.FuentesCatalogoGeografico.AnyAsync(x => x.Id == id, ct))
            throw new BusinessRuleException("La fuente registrada no existe.");
    }

    private IQueryable<Pais> ConsultaPaises(string? buscar, bool? activo)
    {
        var q = db.Paises.AsNoTracking();
        if (activo.HasValue) q = q.Where(x => x.Activo == activo.Value);
        if (!string.IsNullOrWhiteSpace(buscar))
        {
            var s = Texto(buscar, 150, "búsqueda");
            q = q.Where(x => x.Nombre.Contains(s) || x.IsoAlfa2.Contains(s) || x.IsoAlfa3.Contains(s));
        }
        return q.OrderBy(x => x.Nombre).ThenBy(x => x.Id);
    }
    private static GeoFuenteDto Fuente(FuenteCatalogoGeografico x) => new(x.Id, x.Proveedor, x.Version, x.Documento, x.Licencia, x.Sha256, x.FechaRegistroUtc);

    private sealed record RelacionConsulta(int PaisId, GeoReferenciaDto Ref, GeoVinculoDto V);

    private async Task<IReadOnlyList<GeoPaisPlataformaDto>> DetallesAsync(IReadOnlyList<Pais> paises, bool soloActivas, CancellationToken ct)
    {
        if (paises.Count == 0) return Array.Empty<GeoPaisPlataformaDto>();
        var ids = paises.Select(p => p.Id).ToArray();
        var regionesIds = paises.Select(p => p.RegionId).Distinct().ToArray();
        var regiones = await db.RegionesGeograficas.AsNoTracking().Where(x => regionesIds.Contains(x.Id))
            .ToDictionaryAsync(x => x.Id, ct);
        var prefijos = await (from v in db.PaisPrefijos.AsNoTracking() join r in db.PrefijosInternacionales.AsNoTracking() on v.PrefijoId equals r.Id
            where ids.Contains(v.PaisId) && (!soloActivas || r.Activo) orderby r.Codigo
            select new RelacionConsulta(v.PaisId, new GeoReferenciaDto(r.Id, r.Codigo, r.Codigo), new GeoVinculoDto(r.Id, v.FuenteId))).ToListAsync(ct);
        var idiomas = await (from v in db.PaisIdiomas.AsNoTracking() join r in db.Idiomas.AsNoTracking() on v.IdiomaId equals r.Id
            where ids.Contains(v.PaisId) && (!soloActivas || r.Activo) orderby r.Codigo
            select new RelacionConsulta(v.PaisId, new GeoReferenciaDto(r.Id, r.Codigo, r.Nombre), new GeoVinculoDto(r.Id, v.FuenteId))).ToListAsync(ct);
        var monedas = await (from v in db.PaisMonedas.AsNoTracking() join r in db.Monedas.AsNoTracking() on v.MonedaId equals r.Id
            where ids.Contains(v.PaisId) && (!soloActivas || r.Activa) orderby r.Codigo
            select new RelacionConsulta(v.PaisId, new GeoReferenciaDto(r.Id, r.Codigo, r.Nombre), new GeoVinculoDto(r.Id, v.FuenteId))).ToListAsync(ct);
        var zonas = await (from v in db.PaisZonasHorarias.AsNoTracking() join r in db.ZonasHorarias.AsNoTracking() on v.ZonaHorariaId equals r.Id
            where ids.Contains(v.PaisId) && (!soloActivas || r.Activa) orderby r.Codigo
            select new RelacionConsulta(v.PaisId, new GeoReferenciaDto(r.Id, r.Codigo, r.Codigo), new GeoVinculoDto(r.Id, v.FuenteId))).ToListAsync(ct);
        var gp = prefijos.ToLookup(x => x.PaisId);
        var gi = idiomas.ToLookup(x => x.PaisId);
        var gm = monedas.ToLookup(x => x.PaisId);
        var gz = zonas.ToLookup(x => x.PaisId);
        return paises.Select(pais =>
        {
            var region = regiones[pais.RegionId];
            var lectura = new GeoPaisLecturaDto(pais.Id, pais.IsoAlfa2, pais.IsoAlfa3, pais.Nombre, new(region.Id, region.Codigo, region.Nombre),
                gp[pais.Id].Select(x => x.Ref).ToList(), gi[pais.Id].Select(x => x.Ref).ToList(),
                gm[pais.Id].Select(x => x.Ref).ToList(), gz[pais.Id].Select(x => x.Ref).ToList());
            return new GeoPaisPlataformaDto(lectura, pais.Activo, pais.Revision, pais.FuenteId,
                gp[pais.Id].Select(x => x.V).ToList(), gi[pais.Id].Select(x => x.V).ToList(),
                gm[pais.Id].Select(x => x.V).ToList(), gz[pais.Id].Select(x => x.V).ToList());
        }).ToList();
    }
    private async Task<GeoPaisPlataformaDto> DetalleAsync(Pais pais, bool soloActivas, CancellationToken ct)
        => (await DetallesAsync([pais], soloActivas, ct)).Single();

    public async Task<GeoPaginaDto<GeoPaisPlataformaDto>> ListarPlataformaAsync(string? buscar, bool? activo, int pagina, int tamano, CancellationToken ct)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver, ct);
        Pagina(pagina, tamano);
        var q = ConsultaPaises(buscar, activo);
        var total = await q.CountAsync(ct);
        var rows = await q.Skip((pagina - 1) * tamano).Take(tamano).ToListAsync(ct);
        var items = await DetallesAsync(rows, false, ct);
        return new(items, total, pagina, tamano);
    }
    public async Task<GeoPaginaDto<GeoPaisLecturaDto>> ListarEmpresaAsync(int empresaId, string? buscar, int pagina, int tamano, CancellationToken ct)
    {
        await ExigirEmpresaAsync(empresaId, ct);
        Pagina(pagina, tamano);
        var q = ConsultaPaises(buscar, true).Where(x => db.RegionesGeograficas.Any(r => r.Id == x.RegionId && r.Activa))
            .OrderBy(x => x.Nombre).ThenBy(x => x.Id);
        var total = await q.CountAsync(ct);
        var rows = await q.Skip((pagina - 1) * tamano).Take(tamano).ToListAsync(ct);
        var items = (await DetallesAsync(rows, true, ct)).Select(x => x.Pais).ToList();
        return new(items, total, pagina, tamano);
    }

    private async Task ValidarRelacionesAsync(int regionId, int fuenteId, IReadOnlyList<GeoVinculoDto> prefijos,
        IReadOnlyList<GeoVinculoDto> idiomas, IReadOnlyList<GeoVinculoDto> monedas, IReadOnlyList<GeoVinculoDto> zonas, CancellationToken ct)
    {
        if (regionId <= 0 || !await db.RegionesGeograficas.AnyAsync(x => x.Id == regionId && x.Activa, ct))
            throw new BusinessRuleException("La región seleccionada no está activa.");
        var fuentes = prefijos.Concat(idiomas).Concat(monedas).Concat(zonas).Select(x => x.FuenteId).Append(fuenteId).Distinct().ToArray();
        if (fuentes.Any(x => x <= 0) || await db.FuentesCatalogoGeografico.CountAsync(x => fuentes.Contains(x.Id), ct) != fuentes.Length)
            throw new BusinessRuleException("Hay fuentes no registradas.");
        var p = prefijos.Select(x => x.ReferenciaId).ToArray();
        var i = idiomas.Select(x => x.ReferenciaId).ToArray();
        var m = monedas.Select(x => x.ReferenciaId).ToArray();
        var z = zonas.Select(x => x.ReferenciaId).ToArray();
        if (await db.PrefijosInternacionales.CountAsync(x => p.Contains(x.Id) && x.Activo, ct) != p.Length ||
            await db.Idiomas.CountAsync(x => i.Contains(x.Id) && x.Activo, ct) != i.Length ||
            await db.Monedas.CountAsync(x => m.Contains(x.Id) && x.Activa, ct) != m.Length ||
            await db.ZonasHorarias.CountAsync(x => z.Contains(x.Id) && x.Activa, ct) != z.Length)
            throw new BusinessRuleException("Hay referencias no disponibles o inactivas.");
    }
    private async Task ConciliarAsync<T>(int paisId, IReadOnlyList<GeoVinculoDto> deseados, string propiedadId, CancellationToken ct) where T : class, new()
    {
        var existentes = await db.Set<T>().Where(x => EF.Property<int>(x, "PaisId") == paisId).ToListAsync(ct);
        var mapa = deseados.ToDictionary(x => x.ReferenciaId);
        foreach (var e in existentes)
        {
            var entry = db.Entry(e);
            var id = entry.Property<int>(propiedadId).CurrentValue;
            if (!mapa.Remove(id, out var nuevo)) db.Remove(e);
            else entry.Property<int>("FuenteId").CurrentValue = nuevo.FuenteId;
        }
        foreach (var nuevo in mapa.Values)
        {
            var e = new T();
            var entry = db.Entry(e);
            entry.Property<int>("PaisId").CurrentValue = paisId;
            entry.Property<int>(propiedadId).CurrentValue = nuevo.ReferenciaId;
            entry.Property<int>("FuenteId").CurrentValue = nuevo.FuenteId;
            db.Add(e);
        }
    }

    public Task<GeoPaisPlataformaDto> GuardarPaisAsync(int? id, GeoPaisGuardarDto dto, CancellationToken ct)
        => EscrituraAsync(id.HasValue ? AccionPermiso.Editar : AccionPermiso.Crear, async () =>
    {
        var iso2 = Codigo(dto.IsoAlfa2, "^[A-Z]{2}$", 2, "ISO alfa-2", mayuscula: true);
        var iso3 = Codigo(dto.IsoAlfa3, "^[A-Z]{3}$", 3, "ISO alfa-3", mayuscula: true);
        var nombre = Texto(dto.Nombre, 150, "nombre");
        var p = ValidarVinculos(dto.Prefijos, "prefijos");
        var i = ValidarVinculos(dto.Idiomas, "idiomas");
        var m = ValidarVinculos(dto.Monedas, "monedas");
        var z = ValidarVinculos(dto.ZonasHorarias, "zonas horarias");
        await ValidarRelacionesAsync(dto.RegionId, dto.FuenteId, p, i, m, z, ct);
        if (await db.Paises.AnyAsync(x => x.Id != (id ?? 0) && (x.IsoAlfa2 == iso2 || x.IsoAlfa3 == iso3), ct))
            throw new ConflictException("El código ISO ya está registrado.");
        Pais pais;
        GeoPaisPlataformaDto? anterior = null;
        var accion = id.HasValue ? AccionPermiso.Editar : AccionPermiso.Crear;
        if (id.HasValue)
        {
            pais = await db.Paises.SingleOrDefaultAsync(x => x.Id == id.Value, ct) ?? throw new ResourceNotFoundException("País no encontrado.");
            Revision(pais.Revision, dto.Revision);
            if (pais.IsoAlfa2 != iso2 || pais.IsoAlfa3 != iso3)
                throw new BusinessRuleException("Los códigos ISO de un país registrado no se pueden reutilizar ni alterar.");
            anterior = await DetalleAsync(pais, false, ct);
            pais.Revision = checked(pais.Revision + 1);
        }
        else
        {
            AltaSinRevision(dto.Revision);
            pais = new Pais { IsoAlfa2 = iso2, IsoAlfa3 = iso3, Activo = true, Revision = 1 };
            db.Paises.Add(pais);
        }
        pais.Nombre = nombre;
        pais.RegionId = dto.RegionId;
        pais.FuenteId = dto.FuenteId;
        await ExigirGlobalAsync(accion, ct);
        await db.SaveChangesAsync(ct);
        var prefijosSolicitados=p.Select(x=>x.ReferenciaId).ToArray();
        if(await db.ReglasTelefonicasPais.AnyAsync(x=>x.PaisId==pais.Id&&!prefijosSolicitados.Contains(x.PrefijoId),ct))
            throw new BusinessRuleException("No se retira un prefijo con versiones de numeración históricas.");
        await ConciliarAsync<PaisPrefijo>(pais.Id, p, nameof(PaisPrefijo.PrefijoId), ct);
        await ConciliarAsync<PaisIdioma>(pais.Id, i, nameof(PaisIdioma.IdiomaId), ct);
        var monedasSolicitadas=m.Select(x=>x.ReferenciaId).ToArray();
        if(await db.Set<ConfigEmpresa>().IgnoreQueryFilters().AnyAsync(x=>x.PaisMonedaBaseId==pais.Id&&x.MonedaCatalogoId.HasValue&&!monedasSolicitadas.Contains(x.MonedaCatalogoId.Value),ct)||
            await db.EmpresaConfiguraciones.AnyAsync(x=>x.PaisMonedaBaseId==pais.Id&&x.MonedaCatalogoId.HasValue&&!monedasSolicitadas.Contains(x.MonedaCatalogoId.Value),ct))
            throw new ConflictException("No se retira una moneda vinculada a una configuración.");
        await ConciliarAsync<PaisMoneda>(pais.Id, m, nameof(PaisMoneda.MonedaId), ct);
        await ConciliarAsync<PaisZonaHoraria>(pais.Id, z, nameof(PaisZonaHoraria.ZonaHorariaId), ct);
        await db.SaveChangesAsync(ct);
        var nuevo = await DetalleAsync(pais, false, ct);
        await auditoria.RegistrarEstrictoAsync(Global, accion, "País del catálogo geográfico guardado.", pais.Id, nameof(Pais), anterior, nuevo);
        return nuevo;
    }, ct);

    public Task<GeoPaisPlataformaDto> CambiarEstadoPaisAsync(int id, bool activo, long revision, CancellationToken ct)
        => EscrituraAsync(activo ? AccionPermiso.Activar : AccionPermiso.Desactivar, async () =>
    {
        var pais = await db.Paises.SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new ResourceNotFoundException("País no encontrado.");
        Revision(pais.Revision, revision);
        var anterior = await DetalleAsync(pais, false, ct);
        if (pais.Activo == activo) return anterior;
        if (activo)
            await ValidarRelacionesAsync(pais.RegionId, pais.FuenteId, ValidarVinculos(anterior.Prefijos, "prefijos"),
                ValidarVinculos(anterior.Idiomas, "idiomas"), ValidarVinculos(anterior.Monedas, "monedas"), ValidarVinculos(anterior.ZonasHorarias, "zonas horarias"), ct);
        if (!activo && await db.NivelesDivisionAdministrativa.AnyAsync(x => x.PaisId == id && x.Activo, ct))
            throw new BusinessRuleException("Desactiva primero los niveles territoriales vigentes del país.");
        if(!activo&&await db.ReglasDocumentoPais.AnyAsync(x=>x.Activa&&db.TiposDocumentoPais.Any(t=>t.Id==x.TipoDocumentoId&&t.PaisId==id),ct))
            throw new ConflictException("Desactiva primero las reglas documentales vigentes del país.");
        if(!activo&&await db.ReglasTelefonicasPais.AnyAsync(x=>x.PaisId==id&&x.Activa,ct))
            throw new BusinessRuleException("Desactiva primero las reglas de numeración vigentes del país.");
        if(!activo&&(await db.Set<ConfigEmpresa>().IgnoreQueryFilters().AnyAsync(x=>x.PaisMonedaBaseId==id,ct)||
            await db.EmpresaConfiguraciones.AnyAsync(x=>x.Activa&&x.PaisMonedaBaseId==id,ct)))
            throw new ConflictException("El país tiene monedas base vinculadas.");
        pais.Activo = activo;
        pais.Revision = checked(pais.Revision + 1);
        var accion = activo ? AccionPermiso.Activar : AccionPermiso.Desactivar;
        await ExigirGlobalAsync(accion, ct);
        await db.SaveChangesAsync(ct);
        var nuevo = await DetalleAsync(pais, false, ct);
        await auditoria.RegistrarEstrictoAsync(Global, accion, "Estado del país actualizado.", pais.Id, nameof(Pais), anterior, nuevo);
        return nuevo;
    }, ct);

    public async Task<GeoPaginaDto<GeoFuenteDto>> ListarFuentesAsync(string? buscar, int pagina, int tamano, CancellationToken ct)
    {
        await ExigirGlobalAsync(AccionPermiso.Ver, ct);
        Pagina(pagina, tamano);
        var q = db.FuentesCatalogoGeografico.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(buscar))
        {
            var s = Texto(buscar, 150, "búsqueda");
            q = q.Where(x => x.Proveedor.Contains(s) || x.Documento.Contains(s) || x.Version.Contains(s));
        }
        var total = await q.CountAsync(ct);
        var rows = await q.OrderBy(x => x.Proveedor).ThenBy(x => x.Id).Skip((pagina - 1) * tamano).Take(tamano).ToListAsync(ct);
        return new(rows.Select(Fuente).ToList(), total, pagina, tamano);
    }

    public Task<GeoFuenteDto> RegistrarFuenteAsync(GeoFuenteRegistroDto dto, CancellationToken ct)
        => EscrituraAsync(AccionPermiso.Crear, async () =>
    {
        var e = new FuenteCatalogoGeografico
        {
            Proveedor = Texto(dto.Proveedor, 120, "proveedor"),
            Version = Texto(dto.Version, 80, "versión"),
            Documento = Texto(dto.Documento, 240, "documento"),
            Licencia = Texto(dto.Licencia, 120, "licencia"),
            Sha256 = Codigo(dto.Sha256, "^[0-9a-f]{64}$", 64, "SHA-256", minuscula: true),
            FechaRegistroUtc = DateTime.UtcNow
        };
        if (await db.FuentesCatalogoGeografico.AnyAsync(x => x.Proveedor == e.Proveedor && x.Version == e.Version && x.Documento == e.Documento, ct))
            throw new ConflictException("La fuente y versión de ese documento ya existen y son inmutables.");
        await ExigirGlobalAsync(AccionPermiso.Crear, ct);
        db.FuentesCatalogoGeografico.Add(e);
        await db.SaveChangesAsync(ct);
        var nuevo = Fuente(e);
        await auditoria.RegistrarEstrictoAsync(Global, AccionPermiso.Crear, "Procedencia del catálogo registrada.", e.Id, nameof(FuenteCatalogoGeografico), valoresNuevos: nuevo);
        return nuevo;
    }, ct);

    private static (string codigo, string nombre) ValidarReferencia(GeoTipoReferencia tipo, GeoReferenciaGuardarDto dto)
        => tipo switch
        {
            GeoTipoReferencia.Region => (Codigo(dto.Codigo, "^[0-9]{3}$", 3, "código M49"), Texto(dto.Nombre, 150, "nombre")),
            GeoTipoReferencia.Prefijo => (Codigo(dto.Codigo, "^[1-9][0-9]{0,2}$", 3, "prefijo internacional"), ""),
            GeoTipoReferencia.Idioma => (Codigo(dto.Codigo, "^[a-z]{2,3}(-[a-z0-9]{2,8})*$", 35, "código de idioma", minuscula: true), Texto(dto.Nombre, 150, "nombre")),
            GeoTipoReferencia.Moneda => (Codigo(dto.Codigo, "^[A-Z]{3}$", 3, "código ISO 4217", mayuscula: true), Texto(dto.Nombre, 150, "nombre")),
            GeoTipoReferencia.ZonaHoraria => (Codigo(dto.Codigo, "^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+)+$", 100, "zona IANA"), ""),
            _ => throw new BusinessRuleException("Tipo de referencia desconocido.")
        };
    private GeoReferenciaPlataformaDto Referencia<T>(T e, string estado, bool tieneNombre) where T : class
    {
        var entry = db.Entry(e);
        var codigo = entry.Property<string>("Codigo").CurrentValue!;
        return new(entry.Property<int>("Id").CurrentValue, codigo,
            tieneNombre ? entry.Property<string>("Nombre").CurrentValue! : codigo, entry.Property<bool>(estado).CurrentValue,
            entry.Property<long>("Revision").CurrentValue, entry.Property<int>("FuenteId").CurrentValue);
    }
    private async Task<GeoPaginaDto<GeoReferenciaPlataformaDto>> ListarAsync<T>(string estado, bool tieneNombre, string? buscar,
        bool? activo, int pagina, int tamano, CancellationToken ct) where T : class
    {
        await ExigirGlobalAsync(AccionPermiso.Ver, ct);
        Pagina(pagina, tamano);
        var q = db.Set<T>().AsNoTracking();
        if (activo.HasValue) q = q.Where(x => EF.Property<bool>(x, estado) == activo.Value);
        if (!string.IsNullOrWhiteSpace(buscar))
        {
            var s = Texto(buscar, 150, "búsqueda");
            q = tieneNombre ? q.Where(x => EF.Property<string>(x, "Codigo").Contains(s) || EF.Property<string>(x, "Nombre").Contains(s))
                : q.Where(x => EF.Property<string>(x, "Codigo").Contains(s));
        }
        var total = await q.CountAsync(ct);
        var rows = await q.OrderBy(x => EF.Property<string>(x, "Codigo")).ThenBy(x => EF.Property<int>(x, "Id"))
            .Skip((pagina - 1) * tamano).Take(tamano).ToListAsync(ct);
        return new(rows.Select(x => Referencia(x, estado, tieneNombre)).ToList(), total, pagina, tamano);
    }

    private Task<GeoReferenciaPlataformaDto> GuardarRefAsync<T>(GeoTipoReferencia tipo, string estado, bool tieneNombre, int? id,
        GeoReferenciaGuardarDto dto, CancellationToken ct) where T : class, new()
        => EscrituraAsync(id.HasValue ? AccionPermiso.Editar : AccionPermiso.Crear, async () =>
    {
        var (codigo, nombre) = ValidarReferencia(tipo, dto);
        await ValidarFuenteAsync(dto.FuenteId, ct);
        if (await db.Set<T>().AnyAsync(x => EF.Property<int>(x, "Id") != (id ?? 0) && EF.Property<string>(x, "Codigo") == codigo, ct))
            throw new ConflictException("El código ya está registrado.");
        var accion = id.HasValue ? AccionPermiso.Editar : AccionPermiso.Crear;
        T e;
        GeoReferenciaPlataformaDto? anterior = null;
        if (id.HasValue)
        {
            e = await db.Set<T>().SingleOrDefaultAsync(x => EF.Property<int>(x, "Id") == id.Value, ct) ??
                throw new ResourceNotFoundException("Referencia no encontrada.");
            anterior = Referencia(e, estado, tieneNombre);
            Revision(anterior.Revision, dto.Revision);
            if (anterior.Codigo != codigo) throw new BusinessRuleException("El código de identidad de una referencia registrada no se altera.");
            db.Entry(e).Property<long>("Revision").CurrentValue = checked(anterior.Revision + 1);
        }
        else
        {
            AltaSinRevision(dto.Revision);
            e = new T();
            db.Entry(e).Property<string>("Codigo").CurrentValue = codigo;
            db.Entry(e).Property<long>("Revision").CurrentValue = 1;
            db.Entry(e).Property<bool>(estado).CurrentValue = true;
            db.Add(e);
        }
        var entry = db.Entry(e);
        if (tieneNombre) entry.Property<string>("Nombre").CurrentValue = nombre;
        entry.Property<int>("FuenteId").CurrentValue = dto.FuenteId;
        await ExigirGlobalAsync(accion, ct);
        await db.SaveChangesAsync(ct);
        var nuevo = Referencia(e, estado, tieneNombre);
        await auditoria.RegistrarEstrictoAsync(Global, accion, "Referencia geográfica guardada.", nuevo.Id, typeof(T).Name, anterior, nuevo);
        return nuevo;
    }, ct);

    private Task<bool> ReferenciaEnUsoAsync(GeoTipoReferencia tipo, int id, CancellationToken ct) => tipo switch
    {
        GeoTipoReferencia.Region => db.Paises.AnyAsync(x => x.RegionId == id && x.Activo, ct),
        GeoTipoReferencia.Prefijo => db.PaisPrefijos.AnyAsync(x => x.PrefijoId == id && db.Paises.Any(p => p.Id == x.PaisId && p.Activo), ct),
        GeoTipoReferencia.Idioma => db.PaisIdiomas.AnyAsync(x => x.IdiomaId == id && db.Paises.Any(p => p.Id == x.PaisId && p.Activo), ct),
        GeoTipoReferencia.Moneda => db.PaisMonedas.AnyAsync(x => x.MonedaId == id && db.Paises.Any(p => p.Id == x.PaisId && p.Activo), ct),
        GeoTipoReferencia.ZonaHoraria => db.PaisZonasHorarias.AnyAsync(x => x.ZonaHorariaId == id && db.Paises.Any(p => p.Id == x.PaisId && p.Activo), ct),
        _ => throw new BusinessRuleException("Tipo de referencia desconocido.")
    };

    private Task<GeoReferenciaPlataformaDto> CambiarRefAsync<T>(GeoTipoReferencia tipo,string estado,bool tieneNombre,int id,bool activo,long revision,CancellationToken ct) where T : class
        => EscrituraAsync(activo ? AccionPermiso.Activar : AccionPermiso.Desactivar, async () =>
    {
        var e = await db.Set<T>().SingleOrDefaultAsync(x => EF.Property<int>(x, "Id") == id, ct) ?? throw new ResourceNotFoundException("Referencia no encontrada.");
        var anterior = Referencia(e, estado, tieneNombre);
        Revision(anterior.Revision, revision);
        if (anterior.Activo == activo) return anterior;
        if (!activo && await ReferenciaEnUsoAsync(tipo, id, ct))
            throw new ConflictException("La referencia está asociada a un país activo; no se puede desactivar.");
        if(!activo&&tipo==GeoTipoReferencia.Moneda&&await db.MonedaEspecificaciones.AnyAsync(x=>x.MonedaId==id&&x.Activa,ct))
            throw new ConflictException("Desactiva primero las especificaciones monetarias vigentes.");
        var entry = db.Entry(e);
        entry.Property<bool>(estado).CurrentValue = activo;
        entry.Property<long>("Revision").CurrentValue = checked(anterior.Revision + 1);
        var accion = activo ? AccionPermiso.Activar : AccionPermiso.Desactivar;
        await ExigirGlobalAsync(accion, ct);
        await db.SaveChangesAsync(ct);
        var nuevo = Referencia(e, estado, tieneNombre);
        await auditoria.RegistrarEstrictoAsync(Global, accion, "Estado de referencia geográfica actualizado.", id, typeof(T).Name, anterior, nuevo);
        return nuevo;
    }, ct);

    public Task<GeoPaginaDto<GeoReferenciaPlataformaDto>> ListarReferenciasAsync(GeoTipoReferencia tipo, string? buscar, bool? activo, int pagina, int tamano, CancellationToken ct) => tipo switch
    {
        GeoTipoReferencia.Region => ListarAsync<RegionGeografica>("Activa", true, buscar, activo, pagina, tamano, ct),
        GeoTipoReferencia.Prefijo => ListarAsync<PrefijoInternacional>("Activo", false, buscar, activo, pagina, tamano, ct),
        GeoTipoReferencia.Idioma => ListarAsync<Idioma>("Activo", true, buscar, activo, pagina, tamano, ct),
        GeoTipoReferencia.Moneda => ListarAsync<Moneda>("Activa", true, buscar, activo, pagina, tamano, ct),
        GeoTipoReferencia.ZonaHoraria => ListarAsync<ZonaHoraria>("Activa", false, buscar, activo, pagina, tamano, ct),
        _ => throw new BusinessRuleException("Tipo de referencia desconocido.")
    };
    public Task<GeoReferenciaPlataformaDto> GuardarReferenciaAsync(GeoTipoReferencia tipo, int? id, GeoReferenciaGuardarDto dto, CancellationToken ct) => tipo switch
    {
        GeoTipoReferencia.Region => GuardarRefAsync<RegionGeografica>(tipo, "Activa", true, id, dto, ct),
        GeoTipoReferencia.Prefijo => GuardarRefAsync<PrefijoInternacional>(tipo, "Activo", false, id, dto, ct),
        GeoTipoReferencia.Idioma => GuardarRefAsync<Idioma>(tipo, "Activo", true, id, dto, ct),
        GeoTipoReferencia.Moneda => GuardarRefAsync<Moneda>(tipo, "Activa", true, id, dto, ct),
        GeoTipoReferencia.ZonaHoraria => GuardarRefAsync<ZonaHoraria>(tipo, "Activa", false, id, dto, ct),
        _ => throw new BusinessRuleException("Tipo de referencia desconocido.")
    };
    public Task<GeoReferenciaPlataformaDto> CambiarEstadoReferenciaAsync(GeoTipoReferencia tipo, int id, bool activo, long revision, CancellationToken ct) => tipo switch
    {
        GeoTipoReferencia.Region => CambiarRefAsync<RegionGeografica>(tipo, "Activa", true, id, activo, revision, ct),
        GeoTipoReferencia.Prefijo => CambiarRefAsync<PrefijoInternacional>(tipo, "Activo", false, id, activo, revision, ct),
        GeoTipoReferencia.Idioma => CambiarRefAsync<Idioma>(tipo, "Activo", true, id, activo, revision, ct),
        GeoTipoReferencia.Moneda => CambiarRefAsync<Moneda>(tipo, "Activa", true, id, activo, revision, ct),
        GeoTipoReferencia.ZonaHoraria => CambiarRefAsync<ZonaHoraria>(tipo, "Activa", false, id, activo, revision, ct),
        _ => throw new BusinessRuleException("Tipo de referencia desconocido.")
    };
}
