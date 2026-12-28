using System.Text.Json;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.Services;

public class EmpresaConfiguracionService : IEmpresaConfiguracionService
{
    private static readonly HashSet<string> ExtensionesPermitidas = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp"
    };

    private static readonly HashSet<string> MimePermitidos = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg", "image/png", "image/webp"
    };

    private const long MaxLogoBytes = 5 * 1024 * 1024;

    private readonly IEmpresaConfiguracionRepository _repository;
    private readonly IImageStorageService _imageStorage;
    private readonly IAuditoriaService _auditoria;
    private readonly IEmpresaRepository? _empresaRepository;
    private readonly IUsuarioScopeService? _usuarioScopeService;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly IUnitOfWork? _unidad;
    private readonly IMonedaBaseService? _monedaBase;
    private readonly IDireccionGeograficaService? _direcciones;
    private readonly ILocalizacionRegionalService? _regional;
    private readonly ITemaVisualService? _temaVisual;

    // Constructor histórico conservado para compatibilidad con pruebas y consumidores legacy.
    public EmpresaConfiguracionService(
        IEmpresaConfiguracionRepository repository,
        IImageStorageService imageStorage,
        IAuditoriaService auditoria)
    {
        _repository = repository;
        _imageStorage = imageStorage;
        _auditoria = auditoria;
    }

    // ASP.NET Core selecciona este constructor cuando todas las dependencias tenant-first están registradas.
    public EmpresaConfiguracionService(
        IEmpresaConfiguracionRepository repository,
        IImageStorageService imageStorage,
        IAuditoriaService auditoria,
        IEmpresaRepository empresaRepository,
        IUsuarioScopeService usuarioScopeService, IContactoTelefonicoService? telefonia = null,IDocumentoIdentidadService? documentos=null,IUnitOfWork? unidad=null,IMonedaBaseService? monedaBase=null,IDireccionGeograficaService? direcciones=null,ILocalizacionRegionalService? regional=null,ITemaVisualService? temaVisual=null)
        : this(repository, imageStorage, auditoria)
    {
        _empresaRepository = empresaRepository;
        _usuarioScopeService = usuarioScopeService;
        _telefonia = telefonia;_documentos=documentos;_unidad=unidad;_monedaBase=monedaBase;_direcciones=direcciones;_regional=regional;_temaVisual=temaVisual;
    }

    public async Task<EmpresaConfiguracionDto> GetActivaAsync()
    {
        var config = await GetActivaEntidadAsync();
        var resultado=ToDto(config);
        if(_regional is not null)resultado.Localizacion=await _regional.ResumenAsync(config,config.ZonaHoraria);
        if(_monedaBase is not null)resultado.MonedaBase=await _monedaBase.ResumenReferenciaAsync(config.PaisMonedaBaseId,config.MonedaEspecificacionId,config.Moneda);
        if (_documentos is not null && config.DocumentoTipoId.HasValue)
            resultado.DocumentoResumen=await _documentos.ResumenConfiguracionPlataformaAsync(config);
        return resultado;
    }

    public async Task<EmpresaConfiguracion> GetActivaEntidadAsync()
    {
        return await GetOrCreateAsync();
    }

    public async Task<EmpresaConfiguracionDto> UpdateAsync(UpdateEmpresaConfiguracionDto dto)
    {
        if(dto.LocalizacionEntrada is not null)
        {
            if(dto.Seccion!="facturacion"||dto.DocumentoEntrada is not null||dto.DireccionEntrada is not null||_regional is null||_unidad is null)
                throw new BusinessRuleException("Gestiona la localización únicamente en su tarjeta.");
            if(dto.MonedaBaseEntrada is not null&&_monedaBase is null)throw new BusinessRuleException("La selección monetaria no está disponible.");
            EmpresaConfiguracionDto? conLocalizacion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conLocalizacion=await UpdateGlobalInternoAsync(dto));
            return conLocalizacion!;
        }
        if(dto.DireccionEntrada is not null)
        {
            if(dto.Seccion is not (null or "contacto")||dto.MonedaBaseEntrada is not null||_unidad is null)
                throw new BusinessRuleException("Gestiona la dirección únicamente en su tarjeta.");
            if(dto.DocumentoEntrada is not null)
            {
                ExigirDocumentos();
                if(!string.IsNullOrWhiteSpace(dto.RTN))throw new BusinessRuleException("Gestiona únicamente el documento tipado.");
            }
            EmpresaConfiguracionDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await UpdateGlobalInternoAsync(dto));
            return conDireccion!;
        }
        if(dto.MonedaBaseEntrada is not null)
        {
            if(dto.Seccion!="facturacion"||dto.DocumentoEntrada is not null||_monedaBase is null||_unidad is null)
                throw new BusinessRuleException("Gestiona la moneda únicamente en su tarjeta de configuración.");
            EmpresaConfiguracionDto? actualizada=null;
            await _unidad.ExecuteSerializableAsync(async()=>actualizada=await UpdateGlobalInternoAsync(dto));
            return actualizada!;
        }
        if(dto.DocumentoEntrada is null)return await UpdateGlobalInternoAsync(dto);
        ExigirDocumentos();
        if(dto.Seccion is not (null or "contacto")||!string.IsNullOrWhiteSpace(dto.RTN))
            throw new BusinessRuleException("Gestiona el documento protegido solamente en su tarjeta.");
        EmpresaConfiguracionDto? resultado=null;
        await _unidad!.ExecuteInTransactionAsync(async()=>resultado=await UpdateGlobalInternoAsync(dto));
        return resultado!;
    }

    private async Task<EmpresaConfiguracionDto> UpdateGlobalInternoAsync(UpdateEmpresaConfiguracionDto dto)
    {
        var config = await GetOrCreateAsync();
        var seccion = dto.Seccion;
        if (seccion is not null && seccion is not ("general" or "contacto" or "redes" or "textos" or "facturacion"))
            throw new BusinessRuleException("Sección de configuración no válida.");
        if (seccion is not null && dto.Revision != Revision(config))
            throw new ConflictException("La configuración cambió desde la última lectura. Recarga antes de guardar.");
        var anterior = ToDto(config);
        if (seccion is null or "general")
        {
            if (string.IsNullOrWhiteSpace(dto.NombreComercial) || string.IsNullOrWhiteSpace(dto.NombreVisibleSistema))
                throw new BusinessRuleException("El nombre comercial y el nombre visible son obligatorios.");
            config.NombreComercial = dto.NombreComercial.Trim();
            config.RazonSocial = Limpiar(dto.RazonSocial);
            config.Eslogan = dto.Eslogan?.Trim() ?? string.Empty;
            config.NombreVisibleSistema = dto.NombreVisibleSistema.Trim();
            config.DescripcionSistema = string.IsNullOrWhiteSpace(dto.DescripcionSistema)
                ? "Administrativo"
                : dto.DescripcionSistema.Trim();
        }
        if (seccion is null or "contacto")
        {
            if(config.DocumentoTipoId.HasValue&&!string.IsNullOrWhiteSpace(dto.RTN))
                throw new BusinessRuleException("Gestiona el documento protegido con su tipo y país.");
            if(dto.DocumentoEntrada is null&&!config.DocumentoTipoId.HasValue&&!string.IsNullOrWhiteSpace(dto.RTN))config.RTN=Limpiar(dto.RTN);
            var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,dto.Telefono,config.Telefono,config.TelefonoE164,config.TelefonoReglaId);
            config.Telefono=contacto.Valor;config.TelefonoE164=contacto.E164;config.TelefonoReglaId=contacto.ReglaId;
            config.Correo = Limpiar(dto.Correo);
            config.Direccion = Limpiar(dto.Direccion);
            await DireccionGeograficaEdicion.AplicarAsync(_direcciones,config,dto.DireccionEntrada);
            config.SitioWeb = IdentidadVisualEmpresaCodec.SitioWebSeguro(dto.SitioWeb);
            if (config.SitioWeb?.Length > 250) throw new BusinessRuleException("El sitio web admite hasta 250 caracteres.");
        }
        if (seccion is null or "redes")
        {
            var whatsapp=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.WhatsAppEntrada,dto.WhatsApp,config.WhatsApp,config.WhatsAppE164,config.WhatsAppReglaId);
            var redes=IdentidadVisualEmpresaCodec.Leer(IdentidadVisualEmpresaCodec.Guardar(new IdentidadVisualEmpresaDto {
                Facebook=dto.Facebook,Instagram=dto.Instagram,WhatsApp=whatsapp.Valor,TikTok=dto.TikTok
            }))!;
            if(redes.Facebook?.Length>250||redes.Instagram?.Length>250)throw new BusinessRuleException("Facebook e Instagram admiten hasta 250 caracteres.");
            config.Facebook=redes.Facebook; config.Instagram=redes.Instagram; config.WhatsApp=whatsapp.Valor; config.WhatsAppE164=whatsapp.E164; config.WhatsAppReglaId=whatsapp.ReglaId; config.TikTok=redes.TikTok;
        }
        if (seccion is null or "textos")
        {
            config.Copyright = string.IsNullOrWhiteSpace(dto.Copyright)
                ? $"© {DateTime.UtcNow.Year} {config.NombreVisibleSistema}. Todos los derechos reservados."
                : dto.Copyright.Trim();
            config.MostrarCopyright = dto.MostrarCopyright;
            config.UsarAnioAutomaticoCopyright = dto.UsarAnioAutomaticoCopyright;
            config.EncabezadoActivo = dto.EncabezadoActivo;
            config.EncabezadoTexto = Limpiar(dto.EncabezadoTexto);
            config.PiePaginaActivo = dto.PiePaginaActivo;
            config.PiePaginaTexto = Limpiar(dto.PiePaginaTexto);
        }
        if (seccion is null or "facturacion")
        {
            config.MensajeLogin = string.IsNullOrWhiteSpace(dto.MensajeLogin)
                ? $"Inicia sesión para administrar {config.NombreVisibleSistema}"
                : dto.MensajeLogin.Trim();
            if(dto.MonedaBaseEntrada is not null)
                await _monedaBase!.AplicarPlataformaAsync(config,dto.MonedaBaseEntrada);
            else CambioMonedaBase.ExigirSinCambioLibre(config.Moneda,string.IsNullOrWhiteSpace(dto.Moneda)?config.Moneda:dto.Moneda.Trim());
            if(dto.LocalizacionEntrada is not null)
                config.ZonaHoraria=(await _regional!.AplicarAsync(config,dto.LocalizacionEntrada)).ZonaHoraria!;
            else if(!string.IsNullOrWhiteSpace(dto.ZonaHoraria)&&dto.ZonaHoraria.Trim()!=config.ZonaHoraria)
            {
                if(_regional is not null||config.PaisLocalizacionId.HasValue)throw new BusinessRuleException("Selecciona país, idioma y zona de referencia.");
                config.ZonaHoraria=dto.ZonaHoraria.Trim();
            }
            if(!string.IsNullOrWhiteSpace(dto.FormatoFecha))
            {
                var formato=dto.FormatoFecha.Trim();
                if(formato!=config.FormatoFecha&&formato is not ("dd/MM/yyyy" or "MM/dd/yyyy" or "yyyy-MM-dd" or "regional"))
                    throw new BusinessRuleException("Formato de fecha no admitido.");
                config.FormatoFecha=formato;
            }
            config.InformacionFiscal = Limpiar(dto.InformacionFiscal);
            config.TextoLegal = Limpiar(dto.TextoLegal);
            config.TextoFactura = Limpiar(dto.TextoFactura);
            config.TextoReportes = Limpiar(dto.TextoReportes);
        }
        config.FechaActualizacion = NuevaRevision();

        if(dto.DocumentoEntrada is not null)
            await _documentos!.AplicarConfiguracionPlataformaAsync(config,dto.DocumentoEntrada);
        else
        {
            _repository.Update(config);
            await _repository.SaveChangesAsync();
        }

        var nueva = ToDto(config);
        if(_regional is not null)nueva.Localizacion=await _regional.ResumenAsync(config,config.ZonaHoraria);
        if(_monedaBase is not null)nueva.MonedaBase=await _monedaBase.ResumenReferenciaAsync(config.PaisMonedaBaseId,config.MonedaEspecificacionId,config.Moneda);
        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Editar,
            "Configuración de plataforma actualizada.",
            config.Id,
            entidad: "EmpresaConfiguracion",
            valoresAnteriores: AuditarSinTelefonos(anterior),
            valoresNuevos: AuditarSinTelefonos(nueva));

        return nueva;
    }

    public async Task<EmpresaConfiguracionDto> UpdateLogoAsync(IFormFile logo)
    {
        ValidarLogo(logo);

        var config = await GetOrCreateAsync();
        var anterior = ToDto(config);
        var publicIdAnterior = config.LogoPublicId;

        var (url, publicId) = await _imageStorage.UploadPlataformaLogoAsync(logo);
        config.LogoUrl = url;
        config.LogoPublicId = publicId;
        config.FechaActualizacion = NuevaRevision();

        _repository.Update(config);
        if (!await _repository.SaveChangesAsync())
            throw new BusinessRuleException("No se pudo guardar la identidad de plataforma.");

        // El locator previo puede ser legado o pertenecer a una empresa.
        // No se elimina ningún recurso que no sea inequívocamente de plataforma.
        if (!string.IsNullOrWhiteSpace(publicIdAnterior) &&
            _imageStorage.EsLogoPlataformaAdministrado(publicIdAnterior))
            await _imageStorage.DeletePlataformaLogoAsync(publicIdAnterior);

        var nueva = ToDto(config);
        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Editar,
            "Logo de plataforma actualizado.",
            config.Id,
            entidad: "EmpresaConfiguracion",
            valoresAnteriores: AuditarSinTelefonos(anterior),
            valoresNuevos: AuditarSinTelefonos(nueva));

        return nueva;
    }

    public async Task<EmpresaConfiguracionDto> RestaurarLogoAsync()
    {
        var config = await GetOrCreateAsync();
        var anterior = ToDto(config);
        var publicIdAnterior = config.LogoPublicId;

        config.LogoUrl = null;
        config.LogoPublicId = null;
        config.FechaActualizacion = NuevaRevision();
        _repository.Update(config);
        if (!await _repository.SaveChangesAsync())
            throw new BusinessRuleException("No se pudo guardar la identidad de plataforma.");

        // El locator previo puede ser legado o pertenecer a una empresa.
        // No se elimina ningún recurso que no sea inequívocamente de plataforma.
        if (!string.IsNullOrWhiteSpace(publicIdAnterior) &&
            _imageStorage.EsLogoPlataformaAdministrado(publicIdAnterior))
            await _imageStorage.DeletePlataformaLogoAsync(publicIdAnterior);

        var nueva = ToDto(config);
        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Editar,
            "Logo de plataforma restaurado al valor predeterminado.",
            config.Id,
            entidad: "EmpresaConfiguracion",
            valoresAnteriores: AuditarSinTelefonos(anterior),
            valoresNuevos: AuditarSinTelefonos(nueva));

        return nueva;
    }

    public async Task<ConfigEmpresaTenantDto> GetTenantAsync(int empresaId, CancellationToken cancellationToken = default)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        var empresa=await GetEmpresaAsync(empresaRepository,empresaId,cancellationToken);
        var resultado=await BuildTenantDtoAsync(empresaRepository,empresaId,cancellationToken,empresa);
        if(_documentos is not null&&empresa.DocumentoTipoId.HasValue)
            resultado.DocumentoResumen=await _documentos.ResumenEmpresaAsync(empresa,cancellationToken);
        return resultado;
    }

    public async Task<ConfigEmpresaTenantDto> UpdateTenantAsync(
        int empresaId,
        UpdateConfigEmpresaTenantDto dto,
        CancellationToken cancellationToken = default)
    {
        if(dto.LocalizacionEntrada is not null)
        {
            if(dto.Seccion!="localizacion"||dto.DocumentoEntrada is not null||dto.DireccionEntrada is not null||_regional is null||_unidad is null)
                throw new BusinessRuleException("Gestiona la localización únicamente en su tarjeta.");
            if(dto.MonedaBaseEntrada is not null&&_monedaBase is null)throw new BusinessRuleException("La selección monetaria no está disponible.");
            ConfigEmpresaTenantDto? conLocalizacion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conLocalizacion=await UpdateTenantInternoAsync(empresaId,dto,cancellationToken));
            return conLocalizacion!;
        }
        if(dto.DireccionEntrada is not null)
        {
            if(dto.Seccion is not (null or "datos")||dto.MonedaBaseEntrada is not null||_unidad is null)
                throw new BusinessRuleException("Gestiona la dirección únicamente en su tarjeta.");
            if(dto.DocumentoEntrada is not null)
            {
                ExigirDocumentos();
                if(!string.IsNullOrWhiteSpace(dto.Rtn))throw new BusinessRuleException("Gestiona únicamente el documento tipado.");
            }
            ConfigEmpresaTenantDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await UpdateTenantInternoAsync(empresaId,dto,cancellationToken));
            return conDireccion!;
        }
        if(dto.MonedaBaseEntrada is not null)
        {
            if(dto.Seccion!="localizacion"||dto.DocumentoEntrada is not null||_monedaBase is null||_unidad is null)
                throw new BusinessRuleException("Gestiona la moneda únicamente en su tarjeta de configuración.");
            ConfigEmpresaTenantDto? actualizada=null;
            await _unidad.ExecuteSerializableAsync(async()=>actualizada=await UpdateTenantInternoAsync(empresaId,dto,cancellationToken));
            return actualizada!;
        }
        if(dto.DocumentoEntrada is null)return await UpdateTenantInternoAsync(empresaId,dto,cancellationToken);
        ExigirDocumentos();
        if(dto.Seccion is not (null or "datos")||!string.IsNullOrWhiteSpace(dto.Rtn))
            throw new BusinessRuleException("Gestiona el documento protegido solamente en su tarjeta.");
        ConfigEmpresaTenantDto? resultado=null;
        await _unidad!.ExecuteInTransactionAsync(async()=>resultado=await UpdateTenantInternoAsync(empresaId,dto,cancellationToken));
        return resultado!;
    }

    private async Task<ConfigEmpresaTenantDto> UpdateTenantInternoAsync(int empresaId,UpdateConfigEmpresaTenantDto dto,CancellationToken cancellationToken)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        if (dto.Seccion is not null && dto.Seccion is not ("datos" or "redes" or "tema" or "textos" or "localizacion" or "impuestos" or "correo"))
            throw new BusinessRuleException("Sección de configuración no válida.");
        ValidarTenant(dto);

        var empresa = await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);
        var config = await GetOrCreateTenantConfigAsync(empresaId, cancellationToken);
        if (dto.Version != config.Version)
            throw new ConflictException("La configuración cambió desde la última lectura. Recarga e intenta nuevamente.");

        var anterior = await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, empresa, config);

        if (dto.Seccion is null or "datos")
        {
            empresa.CambiarNombre(dto.Nombre);
            empresa.ActualizarDatosAlta(dto.RazonSocial,dto.CorreoContacto);
            if(empresa.DocumentoTipoId.HasValue&&!string.IsNullOrWhiteSpace(dto.Rtn))
                throw new BusinessRuleException("Gestiona el documento protegido con su tipo y país.");
            empresa.ActualizarIdentidadLegal(dto.DocumentoEntrada is not null?empresa.Rtn:empresa.DocumentoTipoId.HasValue?null:(string.IsNullOrWhiteSpace(dto.Rtn)?empresa.Rtn:dto.Rtn), dto.Direccion, empresa.LogoUrl, empresa.LogoPublicId);
            var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,null,empresa.TelefonoE164,empresa.TelefonoE164,empresa.TelefonoReglaId,cancellationToken);
            empresa.ActualizarTelefono(contacto.E164,contacto.ReglaId,dto.TelefonoPublico??empresa.TelefonoPublico);
            await DireccionGeograficaEdicion.AplicarAsync(_direcciones,empresa,dto.DireccionEntrada,cancellationToken);
            empresaRepository.Update(empresa);
        }
        if (dto.Seccion is null or "localizacion")
        {
            if(dto.MonedaBaseEntrada is not null)
                await _monedaBase!.AplicarEmpresaAsync(config,dto.MonedaBaseEntrada,cancellationToken);
            else CambioMonedaBase.ExigirSinCambioLibre(config.Moneda,dto.Moneda.Trim());
            if(dto.LocalizacionEntrada is not null)
                config.ZonaHoraria=(await _regional!.AplicarAsync(config,dto.LocalizacionEntrada,cancellationToken)).ZonaHoraria!;
            else if(dto.ZonaHoraria.Trim()!=config.ZonaHoraria)
            {
                if(_regional is not null||config.PaisLocalizacionId.HasValue)throw new BusinessRuleException("Selecciona país, idioma y zona de referencia.");
                config.ZonaHoraria=dto.ZonaHoraria.Trim();
            }
        }
        if (dto.Seccion is null or "impuestos")
        {
            config.ImpuestosJson = dto.ImpuestosJson.Trim();
            config.EmisionJson = dto.EmisionJson.Trim();
        }
        if (dto.Seccion is null or "correo")
        {
            config.CorreoRemitente = Limpiar(dto.CorreoRemitente);
            config.CorreoNombreRemitente = Limpiar(dto.CorreoNombreRemitente);
        }
        if (dto.IdentidadVisual is { } visual && (dto.Seccion is null or "redes" or "tema" or "textos"))
        {
            var actual = IdentidadVisualEmpresaCodec.LeerConfig(config) ?? new IdentidadVisualEmpresaDto();
            if (dto.Seccion is "tema" or "textos")
            {
                visual.Facebook = actual.Facebook; visual.Instagram = actual.Instagram;
                visual.TikTok = actual.TikTok; visual.WhatsApp = actual.WhatsApp; visual.SitioWeb = actual.SitioWeb;
            }
            if (dto.Seccion is "redes" or "textos") visual.Tema = actual.Tema;
            if (dto.Seccion is "redes" or "tema") {
                visual.PiePaginaActivo=actual.PiePaginaActivo; visual.PiePaginaTexto=actual.PiePaginaTexto;
                visual.MostrarCopyright=actual.MostrarCopyright; visual.Copyright=actual.Copyright;
                visual.UsarAnioAutomaticoCopyright=actual.UsarAnioAutomaticoCopyright;
            } else {
                visual.PiePaginaActivo ??= actual.PiePaginaActivo; visual.PiePaginaTexto ??= actual.PiePaginaTexto;
                visual.MostrarCopyright ??= actual.MostrarCopyright; visual.Copyright ??= actual.Copyright;
                visual.UsarAnioAutomaticoCopyright ??= actual.UsarAnioAutomaticoCopyright;
            }
            if(dto.Seccion is null or "redes")
            {
                var whatsapp=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.WhatsAppEntrada,visual.WhatsApp,config.WhatsApp,config.WhatsAppE164,config.WhatsAppReglaId,cancellationToken);
                visual.WhatsApp=whatsapp.Valor;config.WhatsAppE164=whatsapp.E164;config.WhatsAppReglaId=whatsapp.ReglaId;
            }
            var visualValidada=IdentidadVisualEmpresaCodec.Guardar(visual);
            if(dto.Seccion=="tema" || (dto.Seccion is null && JsonSerializer.Serialize(visual.Tema)!=JsonSerializer.Serialize(actual.Tema)))
            {
                if(_temaVisual is null) throw new BusinessRuleException("No se pudo confirmar el tema de plataforma para validar contraste.");
                var tema=IdentidadVisualEmpresaCodec.CombinarTema(IdentidadVisualEmpresaCodec.Leer(visualValidada)?.Tema, await _temaVisual.GetAsync());
                TemaContrastePolicy.Validar(tema);
            }
            IdentidadVisualEmpresaCodec.AplicarConfig(config, visualValidada);
        }
        config.Version++;

        _repository.UpdateTenant(config);
        if(dto.DocumentoEntrada is not null)
            await _documentos!.AplicarEmpresaAsync(empresa,dto.DocumentoEntrada,AccionPermiso.Editar,cancellationToken);
        else if (!await _repository.SaveChangesAsync())
            throw new BusinessRuleException("No se pudo guardar la configuración tenant.");

        var nueva = await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, empresa, config);
        await _auditoria.RegistrarAsync(
            ModuloSistema.Configuracion,
            AccionPermiso.Editar,
            $"Configuración tenant de empresa {empresaId} actualizada.",
            empresaId,
            entidad: "ConfigEmpresa",
            valoresAnteriores: AuditarSinTelefonos(anterior),
            valoresNuevos: AuditarSinTelefonos(nueva));

        return nueva;
    }

    public async Task<ConfigEmpresaTenantDto> UpdateTenantLogoAsync(
        int empresaId,
        IFormFile logo,
        CancellationToken cancellationToken = default)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        var tenantScope = await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        var storageTenant = StorageTenantContext.Desde(tenantScope);
        ValidarLogo(logo);

        var empresa = await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);
        var publicIdAnterior = empresa.LogoPublicId;
        var (url, publicId) = await _imageStorage.UploadAsync(storageTenant, logo, cancellationToken);

        empresa.ActualizarIdentidadLegal(empresa.Rtn, empresa.Direccion, url, publicId);
        empresaRepository.Update(empresa);
        if (!await empresaRepository.SaveChangesAsync(cancellationToken))
            throw new BusinessRuleException("No se pudo guardar el logo tenant.");

        if (!string.IsNullOrWhiteSpace(publicIdAnterior))
            await _imageStorage.DeleteAsync(storageTenant, publicIdAnterior, cancellationToken);

        await _auditoria.RegistrarAsync(
            ModuloSistema.Configuracion,
            AccionPermiso.Editar,
            $"Logo tenant de empresa {empresaId} actualizado.",
            empresaId,
            entidad: "Empresa");

        return await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, empresa);
    }

    public async Task<ConfigEmpresaTenantDto> RestaurarTenantLogoAsync(
        int empresaId,
        CancellationToken cancellationToken = default)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        var tenantScope = await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        var storageTenant = StorageTenantContext.Desde(tenantScope);

        var empresa = await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);
        var publicIdAnterior = empresa.LogoPublicId;
        empresa.ActualizarIdentidadLegal(empresa.Rtn, empresa.Direccion, null, null);
        empresaRepository.Update(empresa);
        if (!await empresaRepository.SaveChangesAsync(cancellationToken))
            throw new BusinessRuleException("No se pudo restaurar el logo tenant.");

        if (!string.IsNullOrWhiteSpace(publicIdAnterior))
            await _imageStorage.DeleteAsync(storageTenant, publicIdAnterior, cancellationToken);

        await _auditoria.RegistrarAsync(
            ModuloSistema.Configuracion,
            AccionPermiso.Editar,
            $"Logo tenant de empresa {empresaId} restaurado.",
            empresaId,
            entidad: "Empresa");

        return await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, empresa);
    }

    public async Task<ConfigEmpresaTenantDto> UpsertPlantillaTenantAsync(
        int empresaId,
        string tipoPlantilla,
        UpdatePlantillaCorreoEmpresaDto dto,
        CancellationToken cancellationToken = default)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);

        var tipo = ValidarPlantilla(tipoPlantilla, dto);
        var config = await GetOrCreateTenantConfigAsync(empresaId, cancellationToken);
        if (dto.Version != config.Version)
            throw new ConflictException("La configuración cambió desde la última lectura. Recarga e intenta nuevamente.");

        var plantilla = await _repository.GetPlantillaAsync(empresaId, tipo, cancellationToken);
        if (plantilla is null)
        {
            plantilla = new PlantillaCorreoEmpresa(empresaId, tipo, dto.Asunto, dto.Cuerpo)
            {
                Activa = dto.Activa
            };
            await _repository.AddPlantillaAsync(plantilla, cancellationToken);
        }
        else
        {
            plantilla.Asunto = dto.Asunto.Trim();
            plantilla.Cuerpo = dto.Cuerpo.Trim();
            plantilla.Activa = dto.Activa;
            _repository.UpdatePlantilla(plantilla);
        }

        config.Version++;
        _repository.UpdateTenant(config);
        if (!await _repository.SaveChangesAsync())
            throw new BusinessRuleException("No se pudo guardar la plantilla tenant.");

        await _auditoria.RegistrarAsync(
            ModuloSistema.Configuracion,
            AccionPermiso.Editar,
            $"Plantilla de correo '{tipo}' de empresa {empresaId} actualizada.",
            empresaId,
            entidad: "PlantillaCorreoEmpresa");

        return await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, config: config);
    }

    public async Task<ConfigEmpresaTenantDto> DesactivarPlantillaTenantAsync(
        int empresaId,
        string tipoPlantilla,
        long version,
        CancellationToken cancellationToken = default)
    {
        var (empresaRepository, scopeService) = TenantDependencies();
        await EnsureTenantAccessAsync(scopeService, empresaId, cancellationToken);
        await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);

        var tipo = NormalizarRequerido(tipoPlantilla, "El tipo de plantilla es obligatorio.", 80);
        var config = await GetOrCreateTenantConfigAsync(empresaId, cancellationToken);
        if (version != config.Version)
            throw new ConflictException("La configuración cambió desde la última lectura. Recarga e intenta nuevamente.");

        var plantilla = await _repository.GetPlantillaAsync(empresaId, tipo, cancellationToken)
            ?? throw new ResourceNotFoundException("La plantilla de correo no existe para esta empresa.");

        plantilla.Activa = false;
        _repository.UpdatePlantilla(plantilla);
        config.Version++;
        _repository.UpdateTenant(config);
        if (!await _repository.SaveChangesAsync())
            throw new BusinessRuleException("No se pudo desactivar la plantilla tenant.");

        await _auditoria.RegistrarAsync(
            ModuloSistema.Configuracion,
            AccionPermiso.Editar,
            $"Plantilla de correo '{tipo}' de empresa {empresaId} desactivada.",
            empresaId,
            entidad: "PlantillaCorreoEmpresa");

        return await BuildTenantDtoAsync(empresaRepository, empresaId, cancellationToken, config: config);
    }

    private async Task<EmpresaConfiguracion> GetOrCreateAsync()
    {
        var config = await _repository.GetActivaAsync();
        if (config is not null) return config;

        config = new EmpresaConfiguracion { Activa = true };
        await _repository.AddAsync(config);
        await _repository.SaveChangesAsync();
        return config;
    }

    private async Task<ConfigEmpresa> GetOrCreateTenantConfigAsync(int empresaId, CancellationToken cancellationToken)
    {
        var config = await _repository.GetTenantAsync(empresaId, cancellationToken);
        if (config is not null) return config;

        config = new ConfigEmpresa(empresaId);
        await _repository.AddTenantAsync(config, cancellationToken);

        try
        {
            if (!await _repository.SaveChangesAsync())
                throw new BusinessRuleException("No se pudo inicializar la configuración tenant.");

            return config;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch
        {
            // Dos lecturas concurrentes pueden observar la ausencia y competir por crear
            // la única ConfigEmpresa del tenant. El índice único decide el ganador.
            // Descartamos el agregado perdedor antes de releer para no dejar el DbContext
            // contaminado y provocar otro INSERT duplicado en una mutación posterior.
            _repository.DetachTenant(config);
            var concurrentWinner = await _repository.GetTenantAsync(empresaId, cancellationToken);
            if (concurrentWinner is not null)
                return concurrentWinner;

            throw;
        }
    }

    private async Task<ConfigEmpresaTenantDto> BuildTenantDtoAsync(
        IEmpresaRepository empresaRepository,
        int empresaId,
        CancellationToken cancellationToken,
        Empresa? empresa = null,
        ConfigEmpresa? config = null)
    {
        empresa ??= await GetEmpresaAsync(empresaRepository, empresaId, cancellationToken);
        config ??= await GetOrCreateTenantConfigAsync(empresaId, cancellationToken);
        var plantillas = await _repository.ListPlantillasAsync(empresaId, cancellationToken);

        return new ConfigEmpresaTenantDto
        {
            EmpresaId = empresaId,
            IdentidadVisual = IdentidadVisualEmpresaCodec.LeerConfig(config),
            Nombre = empresa.Nombre,
            RazonSocial=empresa.RazonSocial, CorreoContacto=empresa.CorreoContacto,
            TelefonoE164=empresa.TelefonoE164, TelefonoReglaId=empresa.TelefonoReglaId, TelefonoPublico=empresa.TelefonoPublico,
            WhatsAppE164=config.WhatsAppE164, WhatsAppReglaId=config.WhatsAppReglaId,
            Rtn = empresa.DocumentoTipoId.HasValue ? null : empresa.Rtn, DocumentoRegistrado=empresa.DocumentoTipoId.HasValue,
            Direccion = empresa.Direccion, DireccionGeografica=DireccionGeograficaEdicion.Leer(empresa),
            LogoUrl = empresa.LogoUrl,
            Moneda = config.Moneda,
            MonedaBase = _monedaBase is null?null:await _monedaBase.ResumenReferenciaAsync(config.PaisMonedaBaseId,config.MonedaEspecificacionId,config.Moneda,cancellationToken),
            Localizacion=_regional is null?null:await _regional.ResumenAsync(config,config.ZonaHoraria,cancellationToken),
            ZonaHoraria = config.ZonaHoraria,
            ImpuestosJson = config.ImpuestosJson,
            EmisionJson = config.EmisionJson,
            CorreoRemitente = config.CorreoRemitente,
            CorreoNombreRemitente = config.CorreoNombreRemitente,
            CorreoConfigurado = config.CorreoConfigurado,
            Version = config.Version,
            PlantillasCorreo = plantillas.Select(ToTenantPlantillaDto).ToArray()
        };
    }

    private static object? AuditarSinTelefonos(object? datos)
    {
        var nodo=JsonSerializer.SerializeToNode(datos);
        void Redactar(System.Text.Json.Nodes.JsonNode? n)
        {
            if(n is System.Text.Json.Nodes.JsonObject obj)
            {
                foreach(var par in obj.ToArray())
                {
                    if(par.Key.Equals("RTN",StringComparison.OrdinalIgnoreCase)||par.Key.Contains("Documento",StringComparison.OrdinalIgnoreCase)||par.Key.StartsWith("Direccion",StringComparison.OrdinalIgnoreCase))
                        obj[par.Key]=null;
                    else if(par.Value is System.Text.Json.Nodes.JsonValue valor && valor.TryGetValue<string>(out var texto) &&
                       (par.Key.Contains("Telefono",StringComparison.OrdinalIgnoreCase)||par.Key.Contains("WhatsApp",StringComparison.OrdinalIgnoreCase)))
                        obj[par.Key]=NormalizacionTelefonica.Enmascarar(texto);
                    else Redactar(par.Value);
                }
            }
            else if(n is System.Text.Json.Nodes.JsonArray arr)foreach(var child in arr)Redactar(child);
        }
        Redactar(nodo);
        return nodo;
    }

    private static PlantillaCorreoEmpresaDto ToTenantPlantillaDto(PlantillaCorreoEmpresa plantilla) => new()
    {
        TipoPlantilla = plantilla.TipoPlantilla,
        Asunto = plantilla.Asunto,
        Cuerpo = plantilla.Cuerpo,
        Activa = plantilla.Activa
    };

    private static async Task<Empresa> GetEmpresaAsync(
        IEmpresaRepository empresaRepository,
        int empresaId,
        CancellationToken cancellationToken) =>
        await empresaRepository.GetByIdAsync(empresaId, cancellationToken)
        ?? throw new ResourceNotFoundException("La empresa solicitada no existe.");

    private static async Task<UsuarioTenantScopeActual> EnsureTenantAccessAsync(
        IUsuarioScopeService scopeService,
        int empresaId,
        CancellationToken cancellationToken)
    {
        if (empresaId <= 0)
            throw new BusinessRuleException("La empresa es obligatoria.");

        var scope = await scopeService.ObtenerActualAsync(empresaId, cancellationToken);
        if (scope is null)
            throw new ForbiddenAccessException("No existe una membresía activa para la empresa solicitada.");

        return scope;
    }

    private (IEmpresaRepository EmpresaRepository, IUsuarioScopeService ScopeService) TenantDependencies()
    {
        if (_empresaRepository is null || _usuarioScopeService is null)
            throw new InvalidOperationException("Las dependencias tenant-first de configuración no están disponibles.");

        return (_empresaRepository, _usuarioScopeService);
    }

    private static void ValidarTenant(UpdateConfigEmpresaTenantDto dto)
    {
        NormalizarRequerido(dto.Nombre, "El nombre de la empresa es obligatorio.", 200);
        EmpresaService.ValidarDatosAlta(dto.RazonSocial,dto.CorreoContacto,dto.Rtn,dto.Direccion);
        var moneda = NormalizarRequerido(dto.Moneda, "La moneda es obligatoria.", 3);
        if (moneda.Length != 3 || moneda.Any(c => !char.IsLetter(c)))
            throw new BusinessRuleException("La moneda debe usar un código alfabético de 3 caracteres.");

        NormalizarRequerido(dto.ZonaHoraria, "La zona horaria es obligatoria.", 100);
        ValidarJsonObject(dto.ImpuestosJson, "La configuración de impuestos debe ser un objeto JSON válido.");
        ValidarJsonObject(dto.EmisionJson, "La configuración de emisión debe ser un objeto JSON válido.");

        if (Limpiar(dto.CorreoRemitente)?.Length > 254)
            throw new BusinessRuleException("El correo remitente no puede exceder 254 caracteres.");
        if (Limpiar(dto.CorreoNombreRemitente)?.Length > 200)
            throw new BusinessRuleException("El nombre del remitente no puede exceder 200 caracteres.");
        if (dto.Version <= 0)
            throw new BusinessRuleException("La versión de configuración es obligatoria.");
    }

    private static string ValidarPlantilla(string tipoPlantilla, UpdatePlantillaCorreoEmpresaDto dto)
    {
        var tipo = NormalizarRequerido(tipoPlantilla, "El tipo de plantilla es obligatorio.", 80);
        NormalizarRequerido(dto.Asunto, "El asunto de la plantilla es obligatorio.", 250);
        NormalizarRequerido(dto.Cuerpo, "El cuerpo de la plantilla es obligatorio.", int.MaxValue);
        if (dto.Version <= 0)
            throw new BusinessRuleException("La versión de configuración es obligatoria.");
        return tipo;
    }

    private static string NormalizarRequerido(string? value, string error, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new BusinessRuleException(error);
        var normalized = value.Trim();
        if (normalized.Length > maxLength)
            throw new BusinessRuleException($"{error} Máximo permitido: {maxLength} caracteres.");
        return normalized;
    }

    private static void ValidarJsonObject(string? json, string error)
    {
        if (string.IsNullOrWhiteSpace(json))
            throw new BusinessRuleException(error);

        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
                throw new BusinessRuleException(error);
        }
        catch (JsonException)
        {
            throw new BusinessRuleException(error);
        }
    }

    private static void ValidarLogo(IFormFile logo)
    {
        if (logo.Length <= 0)
            throw new BusinessRuleException("El archivo del logo está vacío.");
        if (logo.Length > MaxLogoBytes)
            throw new BusinessRuleException("El logo no puede exceder 5 MB.");

        var extension = Path.GetExtension(logo.FileName);
        if (!ExtensionesPermitidas.Contains(extension))
            throw new BusinessRuleException("Formato de logo no permitido. Usa JPG, PNG o WEBP.");
        if (!MimePermitidos.Contains(logo.ContentType))
            throw new BusinessRuleException("Tipo MIME de logo no permitido.");
    }

    private static string? Limpiar(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static DateTime NuevaRevision() => new(DateTime.UtcNow.Ticks / 10 * 10, DateTimeKind.Utc);
    private static string Revision(EmpresaConfiguracion c) => c.FechaActualizacion.Ticks.ToString(System.Globalization.CultureInfo.InvariantCulture);

    private void ExigirDocumentos()
    {
        if(_documentos is null||_unidad is null)throw new BusinessRuleException("La protección de documentos no está disponible.");
    }

    private static EmpresaConfiguracionDto ToDto(EmpresaConfiguracion c) => new()
    {
        Id = c.Id,
        Revision = Revision(c),
        NombreComercial = c.NombreComercial,
        RazonSocial = c.RazonSocial,
        Eslogan = c.Eslogan,
        RTN = c.DocumentoTipoId.HasValue ? null : c.RTN, DocumentoRegistrado=c.DocumentoTipoId.HasValue,
        Telefono = c.Telefono, TelefonoE164=c.TelefonoE164, TelefonoReglaId=c.TelefonoReglaId,
        Correo = c.Correo,
        Direccion = c.Direccion, DireccionGeografica=DireccionGeograficaEdicion.Leer(c),
        SitioWeb = c.SitioWeb,
        Facebook = c.Facebook,
        Instagram = c.Instagram,
        WhatsApp = c.WhatsApp, WhatsAppE164=c.WhatsAppE164, WhatsAppReglaId=c.WhatsAppReglaId,
        TikTok = c.TikTok,
        LogoUrl = c.LogoUrl,
        NombreVisibleSistema = c.NombreVisibleSistema,
        DescripcionSistema = c.DescripcionSistema,
        MensajeLogin = c.MensajeLogin,
        Copyright = c.UsarAnioAutomaticoCopyright
            ? c.Copyright.Replace("2026", DateTime.UtcNow.Year.ToString())
            : c.Copyright,
        MostrarCopyright = c.MostrarCopyright,
        UsarAnioAutomaticoCopyright = c.UsarAnioAutomaticoCopyright,
        EncabezadoActivo = c.EncabezadoActivo,
        EncabezadoTexto = c.EncabezadoTexto,
        PiePaginaActivo = c.PiePaginaActivo,
        PiePaginaTexto = c.PiePaginaTexto,
        Moneda = c.Moneda,
        ZonaHoraria = c.ZonaHoraria,
        FormatoFecha = c.FormatoFecha,
        InformacionFiscal = c.InformacionFiscal,
        TextoLegal = c.TextoLegal,
        TextoFactura = c.TextoFactura,
        TextoReportes = c.TextoReportes
    };
}
