using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;
using Solqaryn.Domain.Enums;
using Solqaryn.Application.Exceptions;
using Solqaryn.API.Filters;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;

namespace Solqaryn.API.Middleware;

/// <summary>
/// Contención P0: con 2+ empresas la API privada permanece en cuarentena.
/// Excepciones mínimas: tienda pública ligada a Host autorizado, lecturas de
/// maestros, tipos de cliente y altas de clientes/proveedores/tipos con
/// opt-in independiente y RBAC. No habilita ventas, compras, facturación, inventario,
/// medios, exportaciones, jobs ni rutas administrativas generales.
/// </summary>
public sealed class UnscopedCommercialTenantGuardMiddleware
{
    private readonly RequestDelegate _next;

    public UnscopedCommercialTenantGuardMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext httpContext, AppDbContext db,
        IPublicStoreHostTenantResolver? publicHostResolver = null,
        IPublicStoreProofReplayStore? replayStore = null)
    {
        if (EsRutaDeSeguridadPermitida(httpContext.Request))
        {
            await _next(httpContext);
            return;
        }

        var supportTokenHeaders = httpContext.Request.Headers["X-Solqaryn-Support-Token"];
        var supportPath = httpContext.Request.Path.StartsWithSegments(
            "/plataforma/soporte", StringComparison.OrdinalIgnoreCase);
        if (supportPath || supportTokenHeaders.Count > 0)
        {
            if (supportTokenHeaders.Count == 0 &&
                EsRutaGestionSoporte(httpContext.Request))
            {
                if (httpContext.User.Identity?.IsAuthenticated == true)
                    await _next(httpContext);
                else
                    await RechazarSoporteAsync(
                        httpContext, StatusCodes.Status403Forbidden, "PLATFORM_AUTHORITY_REQUIRED");
                return;
            }

            var endpoint = httpContext.GetEndpoint();
            var permissions = endpoint?.Metadata
                .GetOrderedMetadata<RequierePermisoAttribute>()
                .ToArray() ?? Array.Empty<RequierePermisoAttribute>();
            var actionDescriptor = endpoint?.Metadata
                .GetMetadata<ControllerActionDescriptor>();
            var routeTemplate = (endpoint as RouteEndpoint)?.RoutePattern.RawText;
            var sameReadPermission = permissions.Length > 0 &&
                permissions.All(x => x.Accion == AccionPermiso.Ver &&
                                     x.Modulo == permissions[0].Modulo);
            var requestedModule = sameReadPermission ? permissions[0].Modulo : (ModuloSistema?)null;
            var companyHeader = httpContext.Request.Headers[TenantPermissionContext.EmpresaHeader];
            int? requestedCompany = companyHeader.Count == 1 &&
                int.TryParse(companyHeader[0], out var parsedCompany) &&
                parsedCompany > 0
                    ? parsedCompany
                    : null;
            var explicitRead = !supportPath &&
                sameReadPermission &&
                requestedCompany is > 0 &&
                requestedModule is not null &&
                actionDescriptor is not null &&
                PlatformSupportPolicy.IsAllowedReadRoute(
                    httpContext.Request.Method,
                    actionDescriptor.ControllerName,
                    actionDescriptor.ActionName,
                    routeTemplate,
                    requestedModule.Value) &&
                supportTokenHeaders.Count == 1 &&
                !string.IsNullOrWhiteSpace(supportTokenHeaders[0]);

            var supportService = httpContext.RequestServices
                .GetService<IPlataformaSoporteSessionService>();
            if (supportService is null)
            {
                await RechazarSoporteAsync(
                    httpContext, StatusCodes.Status503ServiceUnavailable,
                    "SUPPORT_AUTHORITY_UNAVAILABLE");
                return;
            }

            var result = await supportService.AuthorizeReadAsync(
                supportTokenHeaders.Count == 1 ? supportTokenHeaders[0] : null,
                requestedCompany, requestedModule, explicitRead,
                CreateSupportAuditContext(httpContext),
                httpContext.RequestAborted);
            if (!result.Authorized)
            {
                await RechazarSoporteAsync(httpContext, result.StatusCode, result.Code);
                return;
            }

            try
            {
                VerifiedPlatformSupportTenant.MarkCandidate(
                    httpContext,
                    new VerifiedPlatformSupportTenant.Scope(
                        result.SessionId!.Value, requestedCompany!.Value, requestedModule!.Value));
                await _next(httpContext);
            }
            catch
            {
                await supportService.CompleteAuthorizedReadAsync(
                    requestCompleted: false, CancellationToken.None);
                throw;
            }

            await supportService.CompleteAuthorizedReadAsync(
                requestCompleted: true, CancellationToken.None);
            return;
        }

        // Exact mapped endpoint metadata, DEV opt-in and signed tenant-session grant.
        // The consumer independently locks membership, operation, actual warehouse,
        // branch and case/version in one transaction. No neighboring route is exempted.
        var caseFile = httpContext.GetEndpoint()?.Metadata
            .GetMetadata<Solqaryn.API.Security.V5CaseFileEnterpriseEndpoints.Operation>();
        if (caseFile is not null)
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            var services = httpContext.RequestServices;
            var environment = services.GetRequiredService<IHostEnvironment>();
            var config = services.GetRequiredService<IConfiguration>();
            var consumer = services.GetService<Solqaryn.API.Security.V5CaseFileEnterpriseService>();
            if (!HttpMethods.IsPost(httpContext.Request.Method) ||
                !Solqaryn.API.Security.V5CaseFileEnterpriseEndpoints.ShouldMap(environment, config) ||
                consumer is null ||
                await consumer.BindTenantAsync(httpContext, caseFile.Permission, httpContext.RequestAborted) is null)
            {
                httpContext.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }
            await _next(httpContext);
            return;
        }

        // Excepción mínima de descubrimiento: GET /permisos/mis-permisos/empresa/{id>0}.
        // No cambia RBAC: MVC exige JWT y PermisoService relee la membresía real
        // del tenant solicitado. Bloquea subrutas, otros verbos y anónimos.
        if (EsRutaPermisosEmpresaConsulta(httpContext.Request))
        {
            if (httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }
            await RechazarAsync(httpContext);
            return;
        }

        // V22 C14-01.M04.03: unica lectura privada de branding tenant-first,
        // con JWT vigente, membresia actual y RBAC de Configuracion.Ver.
        // Nunca habilita /empresa-configuracion/publica, rutas vecinas ni mutadores.
        if (TryParseExactPrivateTenantBrandingRead(httpContext.Request, out var brandingEmpresaId))
        {
            if (httpContext.User.Identity?.IsAuthenticated != true)
            {
                await RechazarAsync(httpContext);
                return;
            }

            // El header es solo un selector, nunca autoridad. Si existe debe
            // coincidir con el ID exacto de ruta; rechazar selectors cruzados.
            var selector = httpContext.Request.Headers[TenantPermissionContext.EmpresaHeader];
            if (selector.Count > 0 &&
                (selector.Count != 1 || !int.TryParse(selector[0], out var selectedId) ||
                 selectedId != brandingEmpresaId))
                throw new ForbiddenAccessException("Selector de tenant ambiguo o ajeno.");

            var scope = await httpContext.RequestServices
                .GetRequiredService<IUsuarioScopeService>()
                .ObtenerActualAsync(brandingEmpresaId, httpContext.RequestAborted);
            if (scope is null || scope.EmpresaId != brandingEmpresaId)
                throw new ForbiddenAccessException("Membresia tenant no autorizada.");

            await httpContext.RequestServices.GetRequiredService<IPermisoService>()
                .VerificarPermisoAsync(
                    brandingEmpresaId, ModuloSistema.Configuracion, AccionPermiso.Ver);
            // MVC vuelve a comprobar el permiso y el service vuelve a consultar
            // la membresia. No dejar caches compartidos ni etags privados.
            httpContext.Response.Headers.CacheControl = "private, no-store, max-age=0";
            httpContext.Response.Headers.Remove("ETag");
            await _next(httpContext);
            return;
        }

        // P1-005.A: solo administración empresarial con rol y permisos VIVOS.
        // El selector X-Empresa-Id nunca autoriza; se releen membresía y RBAC.
        // No abre rutas ERP, catálogo global de permisos ni mutadores de plataforma.
        if (EsRutaAdministracionEmpresa(httpContext.Request, out var adminModulo,
                out var adminAccion))
        {
            if (httpContext.User.Identity?.IsAuthenticated != true)
            {
                await RechazarAsync(httpContext);
                return;
            }

            var empresaId = await TenantPermissionContext.RequireEmpresaIdAsync(
                httpContext, httpContext.RequestAborted);
            var scope = await httpContext.RequestServices
                .GetRequiredService<IUsuarioScopeService>()
                .ObtenerActualAsync(empresaId, httpContext.RequestAborted);
            if (scope is null || !scope.EsAdministrador || scope.EmpresaId != empresaId)
                throw new ForbiddenAccessException(
                    "Se requiere administrador empresarial vigente.");

            // Limitar carga JSON antes de llegar a los mutadores.
            if (HttpMethods.IsPost(httpContext.Request.Method) ||
                HttpMethods.IsPut(httpContext.Request.Method))
            {
                if (httpContext.Request.ContentLength is not > 0 or > 32768 ||
                    httpContext.Request.ContentType?.StartsWith(
                        "application/json", StringComparison.OrdinalIgnoreCase) != true)
                {
                    httpContext.Response.StatusCode = StatusCodes.Status400BadRequest;
                    return;
                }
            }

            await httpContext.RequestServices.GetRequiredService<IPermisoService>()
                .VerificarPermisoAsync(empresaId, adminModulo, adminAccion);
            TenantPermissionContext.MarkAuthorizedEmpresaId(httpContext, empresaId);
            httpContext.Response.Headers.CacheControl = "private, no-store, max-age=0";
            await _next(httpContext);
            return;
        }

        // Autogestión de perfil: únicamente GET exacto y con JWT ya autenticado.
        // El controlador no recibe UsuarioId ni EmpresaId; PerfilService relee la
        // cuenta propia por claim y exige que siga activa, no bloqueada y no eliminada.
        // Ningún verbo vecino, subruta de perfil o endpoint /permisos se habilita aquí.
        if (HttpMethods.IsGet(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/perfil"))
        {
            if (httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }

            await RechazarAsync(httpContext);
            return;
        }

        // Sesión de plataforma: GET exacto, sin EmpresaId ni opt-in comercial.
        // La autenticación JWT y el rol global vigente se verifican en MVC/MySQL.
        // No habilitar ninguna otra ruta /plataforma, ni otros métodos.
        if (HttpMethods.IsGet(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/plataforma/sesion"))
        {
            await _next(httpContext);
            return;
        }

        // Catálogo de plataforma: solo GET exacto. MVC vuelve a exigir JWT y
        // autoridad global desde MySQL; no concede privilegios tenant.
        if (HttpMethods.IsGet(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/plataforma/empresas"))
        {
            await _next(httpContext);
            return;
        }

        // P1-004.B: bypass estricto SOLO de las tres rutas de delegación.
        // No confiere autoridad: [Authorize] y el controlador releen rol/grant
        // vigente desde MySQL; no se conceden privilegios tenant ni se aceptan
        // rutas hijas, IDs ambiguos o métodos diferentes.
        if (EsRutaDelegacionPlataforma(httpContext.Request))
        {
            if (httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }
            await RechazarAsync(httpContext);
            return;
        }

        // Gestión de identidad estricta de plataforma. Nunca se libera el
        // resto de la API comercial; MVC exige JWT y grant global vigente.
        // Los verbos y los segmentos numéricos son una allowlist exacta.
        if (EsRutaGestionBasicaPlataforma(httpContext.Request))
        {
            if (httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }
            await RechazarAsync(httpContext);
            return;
        }

        // Alta de plataforma: excepción de ruta estricta, NO autoridad.
        // JWT y rol PLATAFORMA se vuelven a verificar en el controlador contra MySQL.
        // Dos flags independientes deben estar activados expresamente; ninguna
        // otra ruta se desbloquea ni se retira la cuarentena comercial.
        if (HttpMethods.IsPost(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/plataforma/empresas/alta-controlada"))
        {
            var config = httpContext.RequestServices.GetService<IConfiguration>();
            if (config?.GetValue<bool>("MultiEmpresa:CommercialIsolationCertified") == true &&
                config.GetValue<bool>("MultiEmpresa:PlatformOnboardingEnabled") &&
                httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }
            await RechazarAsync(httpContext);
            return;
        }

        // Alta de borrador SIN operación comercial: JWT más autoridad global
        // verificada en el controlador. El tenant nace suspendido y no se
        // convierte automáticamente en una tienda pública.
        if (HttpMethods.IsPost(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/plataforma/empresas/borrador"))
        {
            if (httpContext.User.Identity?.IsAuthenticated == true)
            {
                await _next(httpContext);
                return;
            }
            await RechazarAsync(httpContext);
            return;
        }

        // Impide crear una segunda empresa mientras el catálogo comercial permanezca
        // sin tenant owner. Es bloqueo por seguridad, no un éxito de onboarding.
        if (HttpMethods.IsPost(httpContext.Request.Method) &&
            EsRutaExacta(httpContext.Request.Path, "/empresas"))
        {
            await RechazarAsync(httpContext);
            return;
        }

        // Se cuentan también empresas desactivadas: podrían tener datos históricos.
        // Sin caché: altas/cambios de empresas se detectan en la siguiente petición.
        var empresas = await db.Set<Empresa>()
            .IgnoreQueryFilters()
            .AsNoTracking()
            .OrderBy(empresa => empresa.Id)
            .Select(empresa => new { empresa.Id, empresa.Activa })
            .Take(2)
            .ToArrayAsync(httpContext.RequestAborted);

        var rutaTienda = httpContext.Request.Path.StartsWithSegments(
            "/tienda", StringComparison.OrdinalIgnoreCase);
        if (rutaTienda)
        {
            // Un proxy Vercel autorizado prueba el origen público y, si
            // procede, la clave de /tiendas/{storeKey}. Solo esa prueba puede
            // aportar el Host original: Request.Host en Render es el host de la API.
            // No aceptar X-Forwarded-Host, X-Empresa-Id ni rutas inventadas.
            var configPublica = httpContext.RequestServices?.GetService<IConfiguration>();
            int? empresaPublica;
            string? configuredBindingHost = null;
            var configuredBindingKey = string.Empty;
            var tieneProof = PublicStoreProxyProof.HasProofHeaders(httpContext.Request);
            // Identidad pública y binding sólo se habilitan con prueba HMAC.
            // Nunca heredan el fallback monoempresa ni confían en cabeceras del cliente.
            var rutaIdentidad = EsRutaExacta(httpContext.Request.Path, "/tienda/configuracion");
            if ((!tieneProof && (rutaIdentidad ||
                EsRutaExacta(httpContext.Request.Path, "/tienda/binding"))) ||
                (rutaIdentidad && !HttpMethods.IsGet(httpContext.Request.Method)))
            {
                await RechazarAsync(httpContext);
                return;
            }
            if (tieneProof)
            {
                if (publicHostResolver?.IsEnabled != true || configPublica is null ||
                    !PublicStoreProxyProof.TryReadVerified(httpContext.Request, configPublica,
                        out var verifiedHost, out var verifiedStoreKey))
                {
                    await RechazarAsync(httpContext);
                    return;
                }
                // Defensa adicional a Render: aunque alguien consiguiera una
                // prueba HMAC válida no puede utilizar rutas comerciales para
                // una tienda secundaria durante esta microfase read-only.
                if (verifiedStoreKey is not null &&
                    (!(HttpMethods.IsGet(httpContext.Request.Method) ||
                       HttpMethods.IsHead(httpContext.Request.Method)) ||
                     !(EsRutaExacta(httpContext.Request.Path, "/tienda/binding") ||
                       (HttpMethods.IsGet(httpContext.Request.Method) && rutaIdentidad))))
                {
                    await RechazarAsync(httpContext);
                    return;
                }
                empresaPublica = publicHostResolver.ResolveEmpresaId(verifiedHost, verifiedStoreKey);
                // Para nuevas tiendas, el registro indexado de MySQL reemplaza
                // la lista manual de variables por empresa, pero sólo con
                // opt-in explícito y proof HMAC previamente verificado.
                if (verifiedStoreKey is not null &&
                    configPublica.GetValue<bool>("PublicStore:EnableDatabaseBindings"))
                {
                    empresaPublica = await db.PublicStoreBindings.IgnoreQueryFilters().AsNoTracking()
                        .Where(x => x.Activa && x.Host == verifiedHost.Host &&
                                    x.StoreKey == verifiedStoreKey)
                        .Select(x => (int?)x.EmpresaId)
                        .SingleOrDefaultAsync(httpContext.RequestAborted);
                }
                else
                {
                    // A configured binding is only a fallback when no persisted binding exists.
                    configuredBindingHost = verifiedHost.Host;
                    configuredBindingKey = verifiedStoreKey ?? string.Empty;
                }
                // Mientras se certifica la identidad/caché por tienda, no permitir
                // almacenar el mismo path interno /tienda en un CDN compartido.
                // El filtro MVC debe conocer la restricción antes de evaluar 304.
                VerifiedPublicStoreTenant.RequirePrivateNoStore(httpContext);
                httpContext.Response.OnStarting(() =>
                {
                    httpContext.Response.Headers.CacheControl = "private, no-store, max-age=0";
                    httpContext.Response.Headers.Remove("ETag");
                    return Task.CompletedTask;
                });
            }
            else
            {
                // Opt-in de seguridad para múltiples tiendas. Con prueba obligatoria
                // no existe fallback a Host Render ni al modo una sola empresa.
                if (publicHostResolver?.IsEnabled == true &&
                    configPublica?.GetValue<bool>("PublicStore:RequireVerifiedProxyProof") == true)
                {
                    // Ventana de migración sin interrupción: sólo /tienda legacy,
                    // empresa explícita y host upstream exacto, jamás el tenant
                    // por X-Forwarded-Host, cookie o X-Empresa-Id. La prueba
                    // firmada sigue siendo obligatoria para /tiendas/{clave}.
                    var legacyHost = configPublica["PublicStore:LegacyUpstreamHost"];
                    // La empresa legacy está fijada en MySQL antes de crear
                    // otros tenants; no requiere ID manual por nuevo cliente.
                    var persistedLegacyBinding = string.IsNullOrWhiteSpace(legacyHost) ? null :
                        await db.PublicStoreBindings.IgnoreQueryFilters().AsNoTracking()
                            .Where(x => x.Host == legacyHost && x.StoreKey == "")
                            .Select(x => new { x.EmpresaId, x.Activa })
                            .SingleOrDefaultAsync(httpContext.RequestAborted);
                    // A persisted revocation is authoritative. Configuration is a
                    // migration fallback only if the persisted binding is absent.
                    if (persistedLegacyBinding?.Activa == false)
                    {
                        await RechazarAsync(httpContext);
                        return;
                    }
                    var persistedLegacyId = persistedLegacyBinding?.EmpresaId;
                    var configuredLegacyId = configPublica.GetValue<int>("PublicStore:LegacyRootEmpresaId");
                    // Compatibilidad con instalaciones que ya tienen owner
                    // explícito en variables, sin elegir dinámicamente un ID.
                    int? explicitLegacyOwnerId = persistedLegacyId ??
                        (configuredLegacyId > 0 ? configuredLegacyId : null);
                    if (explicitLegacyOwnerId is not > 0 ||
                        (persistedLegacyId.HasValue && configuredLegacyId > 0 && configuredLegacyId != persistedLegacyId) ||
                        string.IsNullOrWhiteSpace(legacyHost) ||
                        !string.Equals(httpContext.Request.Host.Host, legacyHost,
                            StringComparison.OrdinalIgnoreCase) ||
                        httpContext.Request.Host.Port is not null)
                    {
                        await RechazarAsync(httpContext);
                        return;
                    }
                    empresaPublica = explicitLegacyOwnerId;
                    // Un owner legacy fijado tampoco puede recibir ETag/304 público.
                    VerifiedPublicStoreTenant.RequirePrivateNoStore(httpContext);
                    httpContext.Response.OnStarting(() =>
                    {
                        httpContext.Response.Headers.CacheControl = "private, no-store, max-age=0";
                        httpContext.Response.Headers.Remove("ETag");
                        return Task.CompletedTask;
                    });
                }
                else
                {
                    // Compatibilidad original intacta mientras no haya opt-in.
                    empresaPublica = publicHostResolver?.ResolveEmpresaId(httpContext.Request.Host);
                    if (publicHostResolver?.IsEnabled == true)
                        configuredBindingHost = httpContext.Request.Host.Host.ToLowerInvariant();
                }
            }
            if (empresaPublica is > 0)
            {
                // A configured root or secondary binding cannot resurrect a
                // revoked persisted binding or override its owner.
                if (configuredBindingHost is not null)
                {
                    var persistedBinding = await db.PublicStoreBindings.IgnoreQueryFilters().AsNoTracking()
                        .Where(x => x.Host == configuredBindingHost && x.StoreKey == configuredBindingKey)
                        .Select(x => new { x.EmpresaId, x.Activa })
                        .SingleOrDefaultAsync(httpContext.RequestAborted);
                    if (persistedBinding is not null &&
                        (!persistedBinding.Activa || persistedBinding.EmpresaId != empresaPublica.Value))
                    {
                        await RechazarAsync(httpContext);
                        return;
                    }
                }
                // Comprueba el propietario en MySQL y el estado vigente EN CADA
                // solicitud: una tienda suspendida no recibe checkout ni sesión.
                var autorizada = await db.Set<Empresa>()
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .AnyAsync(e => e.Id == empresaPublica.Value && e.Activa,
                        httpContext.RequestAborted);
                if (!autorizada)
                {
                    await RechazarAsync(httpContext);
                    return;
                }

                // Consume only proofs for an already-approved, active company:
                // unknown URLs cannot populate the replay ledger through the proxy.
                if (tieneProof && (replayStore is null ||
                    !await replayStore.TryConsumeAsync(
                        httpContext.Request.Headers[PublicStoreProxyProof.ProofHeader].ToString(),
                        httpContext.RequestAborted)))
                {
                    await RechazarAsync(httpContext);
                    return;
                }

                // The binding is revocable: do not let a shared HTTP cache or
                // conditional GET bypass the next live company/binding check.
                // Keep the server-side, tenant-keyed memory cache available.
                RequireBoundStoreNoStore(httpContext);
                httpContext.Items[VerifiedPublicStoreTenant.AuthorizedEmpresaIdItemKey] =
                    empresaPublica.Value;
                await _next(httpContext);
                return;
            }

            // Antes de existir una segunda empresa se conserva la tienda
            // monoempresa original. Con 2+ empresas no es seguro elegir una
            // por orden/estado: exigir propietario LEGACY fijado por plataforma
            // antes del primer borrador, jamás reasignarlo automáticamente.
            if (publicHostResolver?.IsEnabled == true)
            {
                await RechazarAsync(httpContext);
                return;
            }
            // An existing root binding remains authoritative even in the
            // original single-company mode with the opt-in resolver disabled.
            var legacyBinding = await db.PublicStoreBindings.IgnoreQueryFilters().AsNoTracking()
                .Where(x => x.Host == httpContext.Request.Host.Host.ToLowerInvariant() &&
                            x.StoreKey == "")
                .Select(x => new { x.EmpresaId, x.Activa })
                .SingleOrDefaultAsync(httpContext.RequestAborted);
            int? legacyId;
            if (legacyBinding is not null)
            {
                legacyId = legacyBinding.Activa &&
                    (empresas.Length != 1 || legacyBinding.EmpresaId == empresas[0].Id)
                    ? legacyBinding.EmpresaId : null;
            }
            else
            {
                legacyId = empresas.Length == 1 && empresas[0].Activa ? empresas[0].Id : null;
            }
            if (legacyId is not > 0 ||
                !await db.Set<Empresa>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(e => e.Id == legacyId && e.Activa,
                        httpContext.RequestAborted))
            {
                await RechazarAsync(httpContext);
                return;
            }
            // The original single-company fallback retains its existing public
            // cache policy. A persisted multi-company owner is mutable.
            if (legacyBinding is not null || empresas.Length != 1)
                RequireBoundStoreNoStore(httpContext);
            httpContext.Items[VerifiedPublicStoreTenant.AuthorizedEmpresaIdItemKey] =
                legacyId.Value;
            await _next(httpContext);
            return;
        }

        // La autorización administrativa, exports, descargas y jobs NO se
        // desbloquean al habilitar hosts públicos: conservan cuarentena P0.
        if (empresas.Length != 1)
        {
            // Pilotos independientes, apagados por defecto. Solo rutas exactas
            // y acción RBAC correspondiente; ninguna bandera habilita CRUD general.
            // C03-03.M03.03: explicit DEV-only audit-read route, OFF unless configured.
            // This is not a generic override of the multi-tenant P0 quarantine.
            if (empresas.Length == 2 && await AutorizarLecturaAuditoriaDevAsync(httpContext))
                return;

            // Explicit DEV-only authorization for existing tenant-bound SaaS actions.
            if (empresas.Length == 2 && await AutorizarSuscripcionSaaSDevAsync(httpContext))
                return;

            if (empresas.Length == 2 && await AutorizarOperacionPilotoAsync(httpContext, db))
                return;

            await RechazarAsync(httpContext);
            return;
        }

        await _next(httpContext);
    }

    // C03-03.M03.03: no broadened audit access in QA/PROD or by default.
    // Each request rechecks a signed JWT, the current SQL tenant administrator
    // membership, and the explicit Auditoria.Ver relational grant. The MVC
    // RequierePermiso filter performs a second, independent SQL grant check.
    private async Task<bool> AutorizarLecturaAuditoriaDevAsync(HttpContext http)
    {
        var services = http.RequestServices;
        if (!HttpMethods.IsGet(http.Request.Method) ||
            !EsRutaExacta(http.Request.Path, "/auditoria") ||
            http.User.Identity?.IsAuthenticated != true ||
            services?.GetService<IHostEnvironment>()?.IsDevelopment() != true ||
            services.GetService<IConfiguration>()?.GetValue<bool>(
                "SecurityAudit:EnableRealAuditReadPilot") != true)
            return false;

        int empresaId;
        try
        {
            empresaId = await TenantPermissionContext.RequireEmpresaIdAsync(
                http, http.RequestAborted);
        }
        catch (ForbiddenAccessException)
        {
            return false;
        }

        var actor = services.GetRequiredService<ICurrentUserService>();
        if (actor.UsuarioId is not > 0 || !actor.EsAdministrador)
            return false;

        var scope = await services.GetRequiredService<IUsuarioScopeService>()
            .ObtenerActualAsync(empresaId, http.RequestAborted);
        if (scope is null || scope.UsuarioId != actor.UsuarioId ||
            scope.EmpresaId != empresaId || !scope.EsAdministrador)
            return false;

        if (!await services.GetRequiredService<IPermisoService>()
            .TienePermisoAsync(empresaId, ModuloSistema.Auditoria, AccionPermiso.Ver))
            return false;

        TenantPermissionContext.MarkAuthorizedEmpresaId(http, empresaId);
        http.Response.Headers.CacheControl = "private, no-store, max-age=0";
        http.Response.Headers.Remove("ETag");
        await _next(http);
        return true;
    }

    // C04-02: default off; a specific existing MVC action, authenticated
    // principal, route/selector agreement and current SQL membership/RBAC
    // must all agree. MVC and the SaaS service independently recheck access.
    private async Task<bool> AutorizarSuscripcionSaaSDevAsync(HttpContext http)
    {
        var services = http.RequestServices;
        if (services is null ||
            services.GetService<IHostEnvironment>()?.IsDevelopment() != true ||
            services.GetService<IConfiguration>()?.GetValue<bool>(
                "MultiEmpresa:PrivateSaasSubscriptionDevPilotEnabled") != true)
            return false;

        var action = http.GetEndpoint()?.Metadata.GetMetadata<ControllerActionDescriptor>();
        if (action is null ||
            action.ControllerTypeInfo.AsType() != typeof(Solqaryn.API.Controllers.SuscripcionesSaaSController))
            return false;

        var parts = http.Request.Path.Value?.Split('/', StringSplitOptions.None);
        if (parts is null || (parts.Length != 5 && parts.Length != 7) ||
            parts[0] != string.Empty ||
            !parts[1].Equals("saas", StringComparison.OrdinalIgnoreCase) ||
            !parts[2].Equals("tenants", StringComparison.OrdinalIgnoreCase) ||
            parts[3].Length is < 1 or > 10 ||
            !parts[3].All(c => c is >= '0' and <= '9') ||
            !int.TryParse(parts[3], out var empresaId) || empresaId <= 0 ||
            !http.Request.RouteValues.TryGetValue("empresaId", out var routeId) ||
            !int.TryParse(routeId?.ToString(), out var routedEmpresaId) ||
            routedEmpresaId != empresaId)
            return false;

        var lectura = HttpMethods.IsGet(http.Request.Method) &&
            ((parts.Length == 5 &&
              ((parts[4].Equals("suscripcion", StringComparison.OrdinalIgnoreCase) &&
                action.MethodInfo.Name == nameof(Solqaryn.API.Controllers.SuscripcionesSaaSController.ObtenerActual)) ||
               (parts[4].Equals("limites", StringComparison.OrdinalIgnoreCase) &&
                action.MethodInfo.Name == nameof(Solqaryn.API.Controllers.SuscripcionesSaaSController.ObtenerLimites)))) ||
             (parts.Length == 7 &&
              parts[4].Equals("modulos", StringComparison.OrdinalIgnoreCase) &&
              parts[5].Length is > 0 and <= 120 &&
              parts[6].Equals("entitlement", StringComparison.OrdinalIgnoreCase) &&
              action.MethodInfo.Name == nameof(Solqaryn.API.Controllers.SuscripcionesSaaSController.EvaluarModulo)));
        var alta = HttpMethods.IsPost(http.Request.Method) &&
            parts.Length == 5 &&
            parts[4].Equals("onboarding", StringComparison.OrdinalIgnoreCase) &&
            action.MethodInfo.Name == nameof(Solqaryn.API.Controllers.SuscripcionesSaaSController.Onboarding);
        if (!lectura && !alta)
            return false;

        http.Response.Headers.CacheControl = "private, no-store, max-age=0";
        http.Response.Headers.Remove("ETag");
        http.Response.OnStarting(() =>
        {
            http.Response.Headers.CacheControl = "private, no-store, max-age=0";
            http.Response.Headers.Remove("ETag");
            return Task.CompletedTask;
        });
        if (http.User.Identity?.IsAuthenticated != true)
        {
            http.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return true;
        }

        var selectedEmpresaId = await TenantPermissionContext.RequireEmpresaIdAsync(
            http, http.RequestAborted);
        if (selectedEmpresaId != empresaId)
            throw new ForbiddenAccessException("Selector de tenant ambiguo o ajeno.");

        var actor = services.GetRequiredService<ICurrentUserService>();
        var scope = await services.GetRequiredService<IUsuarioScopeService>()
            .ObtenerActualAsync(empresaId, http.RequestAborted);
        if (actor.UsuarioId is not > 0 || scope is null ||
            scope.UsuarioId != actor.UsuarioId || scope.EmpresaId != empresaId)
            throw new ForbiddenAccessException("Membresía tenant no autorizada.");

        await services.GetRequiredService<IPermisoService>().VerificarPermisoAsync(
            empresaId, ModuloSistema.Configuracion, alta ? AccionPermiso.Crear : AccionPermiso.Ver);

        if (alta && (http.Request.ContentLength is not > 0 or > 32768 ||
                     !http.Request.HasJsonContentType()))
        {
            http.Response.StatusCode = StatusCodes.Status400BadRequest;
            return true;
        }

        TenantPermissionContext.MarkAuthorizedEmpresaId(http, empresaId);
        await _next(http);
        return true;
    }

    private async Task<bool> AutorizarOperacionPilotoAsync(HttpContext http, AppDbContext db)
    {
        // Selección de ruta/método ANTES de emitir una marca empresarial.
        // Las dos banderas se controlan por separado y siguen false por defecto.
        var services = http.RequestServices;
        // Sin DI válida no se autoriza ningún piloto empresarial. El guard
        // explícito evita CS8604 bajo -warnaserror y permanece fail-closed.
        if (http.User.Identity?.IsAuthenticated != true || services is null)
            return false;
        var config = services.GetService<IConfiguration>();
        if (config is null)
            return false;

        var lectura = HttpMethods.IsGet(http.Request.Method) &&
                      config.GetValue<bool>("MultiEmpresa:PrivateReadPilotEnabled");
        var alta = HttpMethods.IsPost(http.Request.Method) &&
                   config.GetValue<bool>("MultiEmpresa:PrivateWritePilotEnabled");
        // Edición de maestros: opt-in separado, nunca habilita otros PUT.
        var editarMaestros = HttpMethods.IsPut(http.Request.Method) &&
                           config.GetValue<bool>("MultiEmpresa:PrivateMasterEditPilotEnabled");
        // Attribute creation is an independent, default-off pilot, not a generic write bypass.
        var altaAtributos = HttpMethods.IsPost(http.Request.Method) &&
                            config.GetValue<bool>("MultiEmpresa:PrivateAttributeCreatePilotEnabled");
        // Attribute mutations are separate, default-off pilots. No generic write bypass.
        var editarAtributos = HttpMethods.IsPut(http.Request.Method) &&
            config.GetValue<bool>("MultiEmpresa:PrivateAttributeEditPilotEnabled");
        var estadoAtributos = HttpMethods.IsPatch(http.Request.Method) &&
            config.GetValue<bool>("MultiEmpresa:PrivateAttributeStatePilotEnabled");
        var borrarAtributos = HttpMethods.IsDelete(http.Request.Method) &&
            config.GetValue<bool>("MultiEmpresa:PrivateAttributeDeletePilotEnabled");
        // Fiscal pilots are independent, default OFF; only exact routes below.
        var altaFiscal = HttpMethods.IsPost(http.Request.Method) &&
                         config.GetValue<bool>("MultiEmpresa:PrivateFiscalCreatePilotEnabled");
        var editarFiscal = HttpMethods.IsPut(http.Request.Method) &&
                           config.GetValue<bool>("MultiEmpresa:PrivateFiscalEditPilotEnabled");
        var estadoFiscal = HttpMethods.IsPatch(http.Request.Method) &&
                           config.GetValue<bool>("MultiEmpresa:PrivateFiscalStatePilotEnabled");
        // No activa mutaciones de inventario ni confirmaciones fiscales.
        // El piloto adicional sólo admite altas de producto SIN archivos
        // y borradores de venta/compra; nunca altera el modo por defecto.
        var borrador = HttpMethods.IsPost(http.Request.Method) &&
                       config.GetValue<bool>("MultiEmpresa:PrivateDraftPilotEnabled");
        var confirmar = HttpMethods.IsPost(http.Request.Method) &&
                        config.GetValue<bool>("MultiEmpresa:PrivateConfirmPilotEnabled");
        // Pago y anulación requieren autoridad específica y body JSON acotado.
        var finanzas = HttpMethods.IsPost(http.Request.Method) &&
                       config.GetValue<bool>("MultiEmpresa:PrivateFinancialPilotEnabled");
        // Productos/compra: archivos y metadatos en rutas exactas con
        // verificación doble del dueño + storage tenant (nunca global).
        // Opt-in independiente: no autoriza DELETE generico, archivos ni variantes.
        var borrarProducto = HttpMethods.IsDelete(http.Request.Method) &&
            config.GetValue<bool>("MultiEmpresa:PrivateProductDeletePilotEnabled");
        var archivos = (HttpMethods.IsGet(http.Request.Method) ||
                        HttpMethods.IsPost(http.Request.Method) ||
                        HttpMethods.IsPut(http.Request.Method) ||
                        HttpMethods.IsDelete(http.Request.Method)) &&
                       config.GetValue<bool>("MultiEmpresa:PrivateCommercialFilesPilotEnabled");
        var pdf = HttpMethods.IsGet(http.Request.Method) &&
                  config.GetValue<bool>("MultiEmpresa:PrivatePdfPilotEnabled");
        var reportes = HttpMethods.IsGet(http.Request.Method) &&
                       config.GetValue<bool>("MultiEmpresa:PrivateReportPilotEnabled");
        var inventario = HttpMethods.IsGet(http.Request.Method) &&
                         config.GetValue<bool>("MultiEmpresa:PrivateInventarioReadPilotEnabled");
        // Exportación binaria de imágenes, nunca subidas ni escritura Cloudinary.
        var media = HttpMethods.IsGet(http.Request.Method) &&
                    config.GetValue<bool>("MultiEmpresa:PrivateMediaExportPilotEnabled");
        // Reportes administrativos aislados: no expone listas de otros
        // tenants ni permite exportaciones sin el RBAC específico.
        var adminReport = HttpMethods.IsGet(http.Request.Method) &&
                          config.GetValue<bool>("MultiEmpresa:PrivateAdminReportPilotEnabled");
        if (!lectura && !alta && !editarMaestros && !borrador && !confirmar &&
            !pdf && !reportes && !inventario && !media && !adminReport &&
            !finanzas && !archivos && !borrarProducto && !estadoFiscal && !altaFiscal && !editarFiscal && !altaAtributos &&
            !editarAtributos && !estadoAtributos && !borrarAtributos)
            return false;

        ModuloSistema modulo;
        AccionPermiso accion;
        var esBorrador = false;
        var esEdicionMaestros = false;
        var esAltaAtributos = false;
        AccionPermiso? accionAtributos = null;
        var esConfirmacion = false;
        var esPdf = false;
        var esMedia = false;
        var esAdminExport = false;
        var esBorradoProducto = false;
        var accionFinanciera = (AccionPermiso?)null;
        var accionFiscal = (AccionPermiso?)null;
        var accionArchivos = (AccionPermiso?)null;
        var esCargaArchivos = false;
        var esCargaComprobante = false;
        if (lectura && (EsRutaExacta(http.Request.Path, "/productos") ||
                        EsRutaDetallePositiva(http.Request.Path, "/productos")))
            modulo = ModuloSistema.Productos;
        // V29: existing opt-in read pilot; categories already have a physical
        // EF shadow EmpresaId, scoped queries and SQL-backed role permissions.
        // No category writes are permitted by this route addition.
        else if (lectura && (EsRutaExacta(http.Request.Path, "/categorias") ||
                             EsRutaExacta(http.Request.Path, "/categorias/activas") ||
                             EsRutaDetallePositiva(http.Request.Path, "/categorias")))
            modulo = ModuloSistema.Categorias;
        // V31: only existing tenant-owned color master GETs; no shared
        // ownership inference, no writes, same SQL/MVC Colores.Ver checks.
        else if (lectura && (EsRutaExacta(http.Request.Path, "/colores") ||
                             EsRutaExacta(http.Request.Path, "/colores/activos") ||
                             EsRutaDetallePositiva(http.Request.Path, "/colores")))
            modulo = ModuloSistema.Colores;
        // V31: existing tenant-owned size master GETs only, with SQL/MVC Tallas.Ver.
        else if (lectura && (EsRutaExacta(http.Request.Path, "/tallas") ||
                             EsRutaExacta(http.Request.Path, "/tallas/activos") ||
                             EsRutaDetallePositiva(http.Request.Path, "/tallas")))
            modulo = ModuloSistema.Tallas;
        // Existing physical tenant-owned brand/model masters; GET only.
        // The shadow owner and composite FK are already enforced by Oracle EF/MySQL.
        else if (lectura && (EsRutaExacta(http.Request.Path, "/marcas") ||
                             EsRutaExacta(http.Request.Path, "/marcas/activas") ||
                             EsRutaDetallePositiva(http.Request.Path, "/marcas")))
            modulo = ModuloSistema.Marcas;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/modelos") ||
                             EsRutaExacta(http.Request.Path, "/modelos/activos") ||
                             EsRutaDetallePositiva(http.Request.Path, "/modelos")))
            modulo = ModuloSistema.Modelos;
        // Exact normalized attribute POST routes only; tenant and action are verified below.
        else if (altaAtributos && EsRutaExacta(http.Request.Path, "/colores"))
        {
            modulo = ModuloSistema.Colores;
            esAltaAtributos = true;
        }
        else if (altaAtributos && EsRutaExacta(http.Request.Path, "/tallas"))
        {
            modulo = ModuloSistema.Tallas;
            esAltaAtributos = true;
        }
        else if (altaAtributos && EsRutaExacta(http.Request.Path, "/marcas"))
        {
            modulo = ModuloSistema.Marcas;
            esAltaAtributos = true;
        }
        else if (altaAtributos && EsRutaExacta(http.Request.Path, "/modelos"))
        {
            modulo = ModuloSistema.Modelos;
            esAltaAtributos = true;
        }
        else if (TryResolveAttributeMutation(http.Request.Path, editarAtributos,
                     estadoAtributos, borrarAtributos, out modulo, out var attributeAction))
        {
            accionAtributos = attributeAction;
        }
        // V30: only tax GETs through the existing opt-in pilot; verified tenant,
        // SQL-backed Impuestos.Ver and tenant-scoped Oracle EF. No fiscal writes.
        else if (lectura && (EsRutaExacta(http.Request.Path, "/impuestos") ||
                             EsRutaExacta(http.Request.Path, "/impuestos/activos") ||
                             EsRutaDetallePositiva(http.Request.Path, "/impuestos")))
            modulo = ModuloSistema.Impuestos;
        else if (altaFiscal && EsRutaExacta(http.Request.Path, "/impuestos"))
        {
            modulo = ModuloSistema.Impuestos;
            accionFiscal = AccionPermiso.Crear;
        }
        else if (editarFiscal && EsRutaDetallePositiva(http.Request.Path, "/impuestos"))
        {
            modulo = ModuloSistema.Impuestos;
            accionFiscal = AccionPermiso.Editar;
        }
        else if (estadoFiscal &&
                 EsRutaAccionPositiva(http.Request.Path, "/impuestos", "activar"))
        {
            modulo = ModuloSistema.Impuestos;
            accionFiscal = AccionPermiso.Activar;
        }
        else if (estadoFiscal &&
                 EsRutaAccionPositiva(http.Request.Path, "/impuestos", "desactivar"))
        {
            modulo = ModuloSistema.Impuestos;
            accionFiscal = AccionPermiso.Desactivar;
        }
        else if (lectura && (EsRutaExacta(http.Request.Path, "/clientes") ||
                             EsRutaExacta(http.Request.Path, "/clientes/activos") ||
                             EsRutaExacta(http.Request.Path, "/clientes/buscar") ||
                             EsRutaDetallePositiva(http.Request.Path, "/clientes")))
            modulo = ModuloSistema.Clientes;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/proveedores") ||
                             EsRutaExacta(http.Request.Path, "/proveedores/activos") ||
                             EsRutaExacta(http.Request.Path, "/proveedores/buscar") ||
                             EsRutaDetallePositiva(http.Request.Path, "/proveedores")))
            modulo = ModuloSistema.Proveedores;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/tipo-clientes") ||
                             EsRutaExacta(http.Request.Path, "/tipo-clientes/activos") ||
                             EsRutaDetallePositiva(http.Request.Path, "/tipo-clientes")))
            modulo = ModuloSistema.TiposClientes;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/ventas") ||
                             EsRutaDetallePositiva(http.Request.Path, "/ventas")))
            modulo = ModuloSistema.Ventas;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/compras") ||
                             EsRutaDetallePositiva(http.Request.Path, "/compras")))
            modulo = ModuloSistema.Compras;
        else if (lectura && (EsRutaExacta(http.Request.Path, "/facturas") ||
                             EsRutaDetallePositiva(http.Request.Path, "/facturas") ||
                             EsRutaDetallePositiva(http.Request.Path, "/facturas/venta")))
            modulo = ModuloSistema.Facturacion;
        else if (pdf && EsRutaAccionPositiva(http.Request.Path, "/facturas", "pdf"))
        {
            modulo = ModuloSistema.Facturacion;
            esPdf = true;
        }
        else if (media &&
                (EsRutaAccionPositiva(http.Request.Path, "/productos", "imagenes/descargar-todas") ||
                 EsRutaDescargaImagenPositiva(http.Request.Path)))
        {
            modulo = ModuloSistema.Productos;
            esMedia = true;
        }
        else if (reportes && (EsRutaExacta(http.Request.Path, "/ventas/reportes/resumen") ||
                             EsRutaExacta(http.Request.Path, "/ventas/reportes/detalle")))
            modulo = ModuloSistema.Ventas;
        else if (reportes && EsRutaExacta(http.Request.Path, "/compras/reportes/detalle"))
            modulo = ModuloSistema.Compras;
        else if (adminReport && EsRutaExportacionAdministrativa(http.Request.Path))
        {
            modulo = ModuloSistema.ReportesAdministrativos;
            esAdminExport = true;
        }
        else if (adminReport && (EsRutaExacta(http.Request.Path, "/reportes-administrativos/resumen") ||
                                 EsRutaExacta(http.Request.Path, "/reportes-administrativos/usuarios-accesos") ||
                                 EsRutaExacta(http.Request.Path, "/reportes-administrativos/roles-permisos") ||
                                 EsRutaExacta(http.Request.Path, "/reportes-administrativos/auditoria-resumen")))
            modulo = ModuloSistema.ReportesAdministrativos;
        else if (inventario && (EsRutaExacta(http.Request.Path, "/existencias-variante") ||
                                 EsRutaDetallePositiva(http.Request.Path, "/existencias-variante")))
            modulo = ModuloSistema.Inventario;
        else if (inventario && (EsRutaExacta(http.Request.Path, "/inventario/movimientos") ||
                                 EsRutaExacta(http.Request.Path, "/inventario/movimientos/paged")))
            modulo = ModuloSistema.MovimientosInventario;
        else if (alta && EsRutaExacta(http.Request.Path, "/tipo-clientes"))
            modulo = ModuloSistema.TiposClientes;
        else if (alta && EsRutaExacta(http.Request.Path, "/clientes"))
            modulo = ModuloSistema.Clientes;
        else if (alta && EsRutaExacta(http.Request.Path, "/proveedores"))
            modulo = ModuloSistema.Proveedores;
        else if (editarMaestros && EsRutaDetallePositiva(http.Request.Path, "/clientes"))
        {
            modulo = ModuloSistema.Clientes;
            esEdicionMaestros = true;
        }
        else if (editarMaestros && EsRutaDetallePositiva(http.Request.Path, "/proveedores"))
        {
            modulo = ModuloSistema.Proveedores;
            esEdicionMaestros = true;
        }
        else if (borrarProducto && EsRutaDetallePositiva(http.Request.Path, "/productos"))
        {
            modulo = ModuloSistema.Productos;
            esBorradoProducto = true;
        }
        else if (borrador && EsRutaExacta(http.Request.Path, "/productos"))
        {
            modulo = ModuloSistema.Productos;
            esBorrador = true;
        }
        else if (borrador && EsRutaExacta(http.Request.Path, "/ventas"))
        {
            modulo = ModuloSistema.Ventas;
            esBorrador = true;
        }
        else if (borrador && EsRutaExacta(http.Request.Path, "/compras"))
        {
            modulo = ModuloSistema.Compras;
            esBorrador = true;
        }
        else if (confirmar && EsRutaAccionPositiva(http.Request.Path, "/ventas", "confirmar"))
        {
            modulo = ModuloSistema.Ventas;
            esConfirmacion = true;
        }
        else if (confirmar && EsRutaAccionPositiva(http.Request.Path, "/compras", "confirmar"))
        {
            modulo = ModuloSistema.Compras;
            esConfirmacion = true;
        }
        else if (finanzas && EsRutaAccionPositiva(http.Request.Path, "/ventas", "anular"))
        {
            modulo = ModuloSistema.Ventas;
            accionFinanciera = AccionPermiso.Anular;
        }
        else if (finanzas && EsRutaAccionPositiva(http.Request.Path, "/compras", "anular"))
        {
            modulo = ModuloSistema.Compras;
            accionFinanciera = AccionPermiso.Anular;
        }
        else if (finanzas && EsRutaAccionPositiva(http.Request.Path, "/facturas", "pagos"))
        {
            modulo = ModuloSistema.Facturacion;
            accionFinanciera = AccionPermiso.Aplicar;
        }
        else if (finanzas && EsRutaAnularPagoPositiva(http.Request.Path))
        {
            modulo = ModuloSistema.Facturacion;
            accionFinanciera = AccionPermiso.Anular;
        }
        else if (archivos && HttpMethods.IsGet(http.Request.Method) &&
                 EsRutaAccionPositiva(http.Request.Path, "/compras", "documentos"))
        {
            modulo = ModuloSistema.Compras;
            accionArchivos = AccionPermiso.Ver;
        }
        else if (archivos && HttpMethods.IsGet(http.Request.Method) &&
                 EsRutaCompraDocumentoConId(http.Request.Path, descargar: true))
        {
            modulo = ModuloSistema.Compras;
            accionArchivos = AccionPermiso.Exportar;
        }
        else if (archivos && HttpMethods.IsPost(http.Request.Method) &&
                 EsRutaAccionPositiva(http.Request.Path, "/compras", "documentos"))
        {
            modulo = ModuloSistema.Compras;
            accionArchivos = AccionPermiso.Editar;
            esCargaArchivos = true;
            esCargaComprobante = true;
        }
        else if (archivos && HttpMethods.IsDelete(http.Request.Method) &&
                 EsRutaCompraDocumentoConId(http.Request.Path, descargar: false))
        {
            modulo = ModuloSistema.Compras;
            accionArchivos = AccionPermiso.Editar;
        }
        else if (archivos && HttpMethods.IsPut(http.Request.Method) &&
                 EsRutaDetallePositiva(http.Request.Path, "/productos"))
        {
            modulo = ModuloSistema.Productos;
            accionArchivos = AccionPermiso.Editar;
            esCargaArchivos = true;
        }
        else
            return false;

        accion = esBorradoProducto ? AccionPermiso.EliminarLogico
            : esAltaAtributos ? AccionPermiso.Crear
            : accionAtributos ?? accionFiscal ?? accionArchivos ?? accionFinanciera ??
            (esEdicionMaestros ? AccionPermiso.Editar
            : esPdf || esMedia || esAdminExport ? AccionPermiso.Exportar
            : lectura || reportes || inventario || adminReport ? AccionPermiso.Ver
            : esConfirmacion ? AccionPermiso.Confirmar : AccionPermiso.Crear);
        var permisos = services.GetService<IPermisoService>();
        if (permisos is null)
            return false;

        int empresaId;
        try
        {
            // La cabecera selecciona, pero la membresía y el permiso se
            // verifican server-side: nunca autoriza por sí sola.
            empresaId = await TenantPermissionContext.RequireEmpresaIdAsync(
                http, http.RequestAborted);
        }
        catch (ForbiddenAccessException)
        {
            return false;
        }

        if (!await permisos.TienePermisoAsync(empresaId, modulo, accion))
            return false;

        var activa = await db.Set<Empresa>()
            .IgnoreQueryFilters()
            .AsNoTracking()
            .AnyAsync(e => e.Id == empresaId && e.Activa, http.RequestAborted);
        if (!activa)
            return false;

        if (esCargaArchivos)
        {
            // El servicio real recodifica imágenes y valida MIME/magic bytes;
            // limitar antes de deserializar reduce abuso y rechaza otros forms.
            var maxContentBytes = esCargaComprobante ? 12L * 1024 * 1024
                                                     : 15L * 1024 * 1024;
            var length = http.Request.ContentLength;
            if (length is null || length <= 0 || length > maxContentBytes ||
                !http.Request.HasFormContentType)
                return false;
            try
            {
                var form = await http.Request.ReadFormAsync(http.RequestAborted);
                var files = form.Files;
                if (esCargaComprobante ? files.Count != 1 : files.Count > 5)
                    return false;
                if (files.Any(file => file.Length <= 0 || file.Length > 10L * 1024 * 1024))
                    return false;
            }
            catch (InvalidDataException)
            {
                return false;
            }
        }

        if (accionFinanciera.HasValue)
        {
            // Todas las mutaciones contables requieren JSON sin archivos,
            // excepto confirmaciones que permanecen en otro piloto.
            const int maxJsonBytes = 32 * 1024;
            var length = http.Request.ContentLength;
            if (length is null || length <= 0 || length > maxJsonBytes ||
                http.Request.ContentType?.StartsWith(
                    "application/json", StringComparison.OrdinalIgnoreCase) != true)
                return false;
        }

        if (esAltaAtributos || accionAtributos == AccionPermiso.Editar || esEdicionMaestros ||
            accionFiscal == AccionPermiso.Crear || accionFiscal == AccionPermiso.Editar)
        {
            // Solo JSON pequeño; RBAC específico y ownership EF físico.
            const int maxJsonBytes = 32 * 1024;
            var length = http.Request.ContentLength;
            if (length is null || length <= 0 || length > maxJsonBytes ||
                http.Request.ContentType?.StartsWith(
                    "application/json", StringComparison.OrdinalIgnoreCase) != true)
                return false;
        }

        if (esBorrador)
        {
            // Solo formularios pequeños y sin IFormFile. Cloudinary se
            // habilitará separadamente tras pruebas físicas de A/B.
            const int maxPayloadBytes = 256 * 1024;
            var length = http.Request.ContentLength;
            if (length is null || length <= 0 || length > maxPayloadBytes)
                return false;

            if (EsRutaExacta(http.Request.Path, "/productos"))
            {
                if (!http.Request.HasFormContentType)
                    return false;
                try
                {
                    var form = await http.Request.ReadFormAsync(http.RequestAborted);
                    if (form.Files.Count != 0)
                        return false;
                }
                catch (InvalidDataException)
                {
                    return false;
                }
            }
            else if (http.Request.ContentType?.StartsWith(
                         "application/json", StringComparison.OrdinalIgnoreCase) != true)
            {
                return false;
            }
        }

        // Requiere una SEGUNDA autorización en el filtro MVC RequierePermiso.
        // La misma marca controla owner de la nueva fila en los servicios
        // comerciales, filtros de lectura EF y auditoría por tenant.
        TenantPermissionContext.MarkAuthorizedEmpresaId(http, empresaId);
        await _next(http);
        return true;
    }

    private static bool TryResolveAttributeMutation(
        PathString path, bool edit, bool state, bool delete,
        out ModuloSistema modulo, out AccionPermiso accion)
    {
        modulo = default;
        accion = default;
        if (!edit && !state && !delete)
            return false;

        foreach (var (prefix, module) in new[]
        {
            ("/colores", ModuloSistema.Colores),
            ("/tallas", ModuloSistema.Tallas),
            ("/marcas", ModuloSistema.Marcas),
            ("/modelos", ModuloSistema.Modelos)
        })
        {
            if ((edit || delete) && EsRutaDetallePositiva(path, prefix))
            {
                modulo = module;
                accion = edit ? AccionPermiso.Editar : AccionPermiso.EliminarLogico;
                return true;
            }

            if (state && path.Value is { } route)
            {
                // Reject missing/overlapping identifier segments before slicing.
                if (route.Length > prefix.Length + "/activar".Length + 1 &&
                    EsRutaAccionPositiva(path, prefix, "activar"))
                {
                    modulo = module;
                    accion = AccionPermiso.Activar;
                    return true;
                }

                if (route.Length > prefix.Length + "/desactivar".Length + 1 &&
                    EsRutaAccionPositiva(path, prefix, "desactivar"))
                {
                    modulo = module;
                    accion = AccionPermiso.Desactivar;
                    return true;
                }
            }
        }

        return false;
    }

    private static PlatformSupportAuditContext CreateSupportAuditContext(HttpContext context) =>
        new(
            context.Connection.RemoteIpAddress?.ToString(),
            context.Request.Headers.UserAgent.ToString(),
            context.TraceIdentifier);

    private static bool EsRutaGestionSoporte(HttpRequest request)
    {
        if (HttpMethods.IsPost(request.Method) &&
            EsRutaExacta(request.Path, "/plataforma/soporte/sesiones"))
            return true;

        var segments = request.Path.Value?.Split('/', StringSplitOptions.None);
        return HttpMethods.IsDelete(request.Method) &&
               segments is { Length: 5 } &&
               segments[0] == "" &&
               segments[1].Equals("plataforma", StringComparison.OrdinalIgnoreCase) &&
               segments[2].Equals("soporte", StringComparison.OrdinalIgnoreCase) &&
               segments[3].Equals("sesiones", StringComparison.OrdinalIgnoreCase) &&
               segments[4].Length > 0 &&
               segments[4].All(c => c is >= '0' and <= '9') &&
               int.TryParse(segments[4], out var id) && id > 0;
    }

    private static async Task RechazarSoporteAsync(
        HttpContext context, int statusCode, string code)
    {
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json; charset=utf-8";
        context.Response.Headers.CacheControl = "private, no-store, max-age=0";
        context.Response.Headers.Pragma = "no-cache";
        await context.Response.WriteAsJsonAsync(
            new { success = false, code },
            context.RequestAborted);
    }

    private static bool TryParseExactPrivateTenantBrandingRead(
        HttpRequest request, out int empresaId)
    {
        empresaId = 0;
        if (!HttpMethods.IsGet(request.Method)) return false;
        var parts = request.Path.Value?.Split('/', StringSplitOptions.None);
        if (parts is not { Length: 4 } || parts[0] != "" ||
            !parts[1].Equals("empresa-configuracion", StringComparison.OrdinalIgnoreCase) ||
            !parts[2].Equals("tenant", StringComparison.OrdinalIgnoreCase))
            return false;
        var rawId = parts[3];
        return rawId.Length is > 0 and <= 10 &&
            rawId.All(c => c is >= '0' and <= '9') &&
            int.TryParse(rawId, out empresaId) && empresaId > 0;
    }

    private static bool EsRutaAdministracionEmpresa(
        HttpRequest request, out ModuloSistema modulo, out AccionPermiso accion)
    {
        modulo = ModuloSistema.Usuarios;
        accion = AccionPermiso.Ver;
        var s = request.Path.Value?.Split('/', StringSplitOptions.None);
        if (s is null || s.Length < 2 || s[0] != "") return false;
        static bool Eq(string left, string right) =>
            left.Equals(right, StringComparison.OrdinalIgnoreCase);
        static bool Id(string value) =>
            value.Length > 0 && value.All(c => c is >= '0' and <= '9') &&
            int.TryParse(value, out var id) && id > 0;
        bool get = HttpMethods.IsGet(request.Method);
        bool post = HttpMethods.IsPost(request.Method);
        bool put = HttpMethods.IsPut(request.Method);
        bool delete = HttpMethods.IsDelete(request.Method);

        if (Eq(s[1], "roles"))
        {
            modulo = ModuloSistema.Roles;
            if (s.Length == 2 && get) { accion = AccionPermiso.Ver; return true; }
            if (s.Length == 2 && post) { accion = AccionPermiso.Crear; return true; }
            if (s.Length == 3 && Id(s[2]) && get) { accion = AccionPermiso.Ver; return true; }
            if (s.Length == 3 && Id(s[2]) && put) { accion = AccionPermiso.Editar; return true; }
            return false;
        }
        if (Eq(s[1], "permisos") && s.Length == 4 &&
            Eq(s[2], "matriz") && Id(s[3]) && (get || put))
        {
            modulo = ModuloSistema.Permisos;
            accion = AccionPermiso.Administrar;
            return true;
        }
        if (!Eq(s[1], "usuarios")) return false;
        modulo = ModuloSistema.Usuarios;
        if (s.Length == 2 && get) { accion = AccionPermiso.Ver; return true; }
        if (s.Length == 2 && post) { accion = AccionPermiso.Crear; return true; }
        if (s.Length == 3 && get && Eq(s[2], "paginado"))
        { accion = AccionPermiso.Ver; return true; }
        if (s.Length == 3 && Id(s[2]) && get)
        { accion = AccionPermiso.Ver; return true; }
        if (s.Length == 3 && Id(s[2]) && put)
        { accion = AccionPermiso.Editar; return true; }
        // P1-005.B: allow only exact tenant-owned user DELETE through the
        // same live-admin + RBAC gate as POST/PUT. The service rechecks
        // exclusive membership, actor, platform provenance and soft-delete.
        if (s.Length == 3 && Id(s[2]) && delete)
        { accion = AccionPermiso.EliminarLogico; return true; }
        if (s.Length == 4 && Id(s[2]) && Eq(s[3], "empresas"))
        {
            if (get) { accion = AccionPermiso.Ver; return true; }
            if (post) { accion = AccionPermiso.AsignarRol; return true; }
        }
        if (s.Length == 6 && Id(s[2]) && Eq(s[3], "empresas") &&
            Id(s[4]) && Eq(s[5], "rol") && put)
        { accion = AccionPermiso.AsignarRol; return true; }
        return false;
    }

    private static bool EsRutaDelegacionPlataforma(HttpRequest request)
    {
        if (HttpMethods.IsGet(request.Method) &&
            EsRutaExacta(request.Path, "/plataforma/delegaciones/empresas"))
            return true;
        if (HttpMethods.IsPost(request.Method) &&
            EsRutaExacta(request.Path, "/plataforma/delegaciones"))
            return true;
        if (!HttpMethods.IsDelete(request.Method))
            return false;

        var segmentos = request.Path.Value?.Split('/', StringSplitOptions.None);
        return segmentos is { Length: 4 } && segmentos[0].Length == 0 &&
               segmentos[1].Equals("plataforma", StringComparison.OrdinalIgnoreCase) &&
               segmentos[2].Equals("delegaciones", StringComparison.OrdinalIgnoreCase) &&
               segmentos[3].Length > 0 &&
               segmentos[3].All(c => c is >= '0' and <= '9') &&
               int.TryParse(segmentos[3], out var id) && id > 0;
    }

    private static bool EsRutaGestionBasicaPlataforma(HttpRequest request)
    {
        var s = request.Path.Value?.Split('/', StringSplitOptions.None);
        if (s is null || s.Length < 4 || s[0] != "" ||
            !s[1].Equals("plataforma", StringComparison.OrdinalIgnoreCase) ||
            !s[2].Equals("gestion", StringComparison.OrdinalIgnoreCase))
            return false;
        static bool Igual(string a, string b) =>
            a.Equals(b, StringComparison.OrdinalIgnoreCase);
        static bool IdPositivo(string v) =>
            v.Length > 0 && v.All(c => c is >= '0' and <= '9') &&
            int.TryParse(v, out var id) && id > 0;

        if (s.Length == 4)
        {
            if (HttpMethods.IsGet(request.Method) && Igual(s[3], "roles")) return true;
            if (HttpMethods.IsPost(request.Method) && Igual(s[3], "usuarios")) return true;
        }
        if (s.Length == 5 && HttpMethods.IsGet(request.Method) &&
            Igual(s[3], "usuarios") && Igual(s[4], "buscar"))
            return true;

        if (s.Length >= 6 && Igual(s[3], "empresas") && IdPositivo(s[4]))
        {
            if (s.Length == 6)
            {
                if (Igual(s[5], "tiendas") && HttpMethods.IsGet(request.Method))
                    return true;
                if (Igual(s[5], "membresias") &&
                    (HttpMethods.IsGet(request.Method) || HttpMethods.IsPost(request.Method)))
                    return true;
                if (HttpMethods.IsPut(request.Method) &&
                    (Igual(s[5], "nombre") || Igual(s[5], "estado")))
                    return true;
            }
            if (s.Length == 7 && HttpMethods.IsPut(request.Method) &&
                Igual(s[5], "tiendas") && s[6].Length >= 2 && s[6].Length <= 48 &&
                s[6][0] is >= 'a' and <= 'z' &&
                s[6][^1] is >= 'a' and <= 'z' or >= '0' and <= '9' &&
                s[6].All(ch => ch is >= 'a' and <= 'z' or >= '0' and <= '9' or '-'))
                return true;
            if (s.Length == 8 && HttpMethods.IsPut(request.Method) &&
                Igual(s[5], "membresias") && IdPositivo(s[6]) &&
                (Igual(s[7], "rol") || Igual(s[7], "estado")))
                return true;
        }
        return false;
    }

    private static bool EsRutaPermisosEmpresaConsulta(HttpRequest request)
    {
        if (!HttpMethods.IsGet(request.Method))
            return false;
        var partes = request.Path.Value?.Split('/', StringSplitOptions.None);
        if (partes is not { Length: 5 } || partes[0] != "" ||
            !partes[1].Equals("permisos", StringComparison.OrdinalIgnoreCase) ||
            !partes[2].Equals("mis-permisos", StringComparison.OrdinalIgnoreCase) ||
            !partes[3].Equals("empresa", StringComparison.OrdinalIgnoreCase))
            return false;
        return partes[4].Length > 0 &&
               partes[4].All(c => c is >= '0' and <= '9') &&
               int.TryParse(partes[4], out var id) && id > 0;
    }

    private static bool EsRutaDeSeguridadPermitida(HttpRequest request)
    {
        if (HttpMethods.IsOptions(request.Method))
            return true;

        // La ruta de token solo permite atravesar el middleware. El servicio
        // valida hash, vigencia, owner y FacturaId antes de entregar el PDF.
        if (HttpMethods.IsGet(request.Method) &&
            EsRutaFacturaPublicaConToken(request.Path))
            return true;

        var path = request.Path;
        if (HttpMethods.IsGet(request.Method) &&
            (EsRutaExacta(path, "/health") || EsRutaExacta(path, "/health/ready")))
            return true;

        if (HttpMethods.IsPost(request.Method) &&
            (EsRutaExacta(path, "/auth/login") || EsRutaExacta(path, "/auth/renovar") ||
             EsRutaExacta(path, "/tenant-context/sesion") ||
             EsRutaExacta(path, "/tenant-context/preferencia/resolver") ||
             EsRutaExacta(path, "/tenant-context/preferencia/recordar")))
            return true;

        // Permite a la sesión autenticada consultar su membresía tenant válida, pero
        // NO leer ni modificar registros comerciales de otro tenant.
        if (HttpMethods.IsGet(request.Method) &&
            path.StartsWithSegments("/tenant-context", StringComparison.OrdinalIgnoreCase))
            return true;

        return false;
    }

    private static bool EsRutaFacturaPublicaConToken(PathString path)
    {
        var segmentos = path.Value?.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segmentos is not { Length: 4 } ||
            !string.Equals(segmentos[0], "facturas", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(segmentos[1], "publico", StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(segmentos[3], "pdf", StringComparison.OrdinalIgnoreCase))
            return false;

        var token = segmentos[2];
        return token.Length is >= 32 and <= 160 &&
               token.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_');
    }

    // Sólo /maestro/{id:int} con un segmento numérico positivo, sin subrutas.
    // Solo `/{id:int positivo}/{accion}`; prohibidas subrutas, slash final,
    // prefijos parecidos, números con signos o percent-encoding ambiguo.
    // La imagen individual lleva DOS IDs positivos; nunca autorizar por
    // StartsWith("/productos") ni aceptar otros sufijos (SSRF/export accidental).
    private static bool EsRutaExportacionAdministrativa(PathString path)
    {
        // Whitelist de los únicos tipos admitidos por el generador existente.
        // Nunca admitir un segmento arbitrario ni sufijos o subrutas.
        var valor = path.Value;
        return valor is not null && new[]
        {
            "/reportes-administrativos/exportar/usuarios",
            "/reportes-administrativos/exportar/usuarios-accesos",
            "/reportes-administrativos/exportar/roles",
            "/reportes-administrativos/exportar/roles-permisos",
            "/reportes-administrativos/exportar/auditoria"
        }.Any(permitida => string.Equals(valor, permitida, StringComparison.OrdinalIgnoreCase));
    }

    private static bool EsRutaDescargaImagenPositiva(PathString path)
    {
        var segmentos = path.Value?.Split('/', StringSplitOptions.None);
        if (segmentos is not { Length: 6 } ||
            segmentos[0].Length != 0 ||
            !segmentos[1].Equals("productos", StringComparison.OrdinalIgnoreCase) ||
            !segmentos[3].Equals("imagenes", StringComparison.OrdinalIgnoreCase) ||
            !segmentos[5].Equals("descargar", StringComparison.OrdinalIgnoreCase))
            return false;

        static bool Positivo(string valor) =>
            valor.Length > 0 &&
            valor.All(x => x is >= '0' and <= '9') &&
            int.TryParse(valor, out var n) && n > 0;

        return Positivo(segmentos[2]) && Positivo(segmentos[4]);
    }

    private static bool EsRutaAccionPositiva(PathString path, string prefijo, string accion)
    {
        var ruta = path.Value;
        var comienzo = prefijo + "/";
        var fin = "/" + accion;
        if (ruta is null ||
            !ruta.StartsWith(comienzo, StringComparison.OrdinalIgnoreCase) ||
            !ruta.EndsWith(fin, StringComparison.OrdinalIgnoreCase))
            return false;

        var segmento = ruta[comienzo.Length..^fin.Length];
        return segmento.Length > 0 &&
               segmento.All(caracter => caracter >= '0' && caracter <= '9') &&
               int.TryParse(segmento, out var id) && id > 0;
    }

    private static bool EsRutaCompraDocumentoConId(PathString path, bool descargar)
    {
        var ruta = path.Value;
        if (ruta is null) return false;
        var partes = ruta.Split('/', StringSplitOptions.None);
        if (partes.Length != (descargar ? 6 : 5) ||
            partes[0].Length != 0 ||
            !string.Equals(partes[1], "compras", StringComparison.OrdinalIgnoreCase) ||
            !NumeroPositivoASCII(partes[2]) ||
            !string.Equals(partes[3], "documentos", StringComparison.OrdinalIgnoreCase) ||
            !NumeroPositivoASCII(partes[4]))
            return false;

        return !descargar ||
               string.Equals(partes[5], "descargar", StringComparison.OrdinalIgnoreCase);
    }

    private static bool EsRutaAnularPagoPositiva(PathString path)
    {
        // /facturas/{id positivo}/pagos/{pagoId positivo}/anular: nunca
        // aceptar IDs parciales, rutas alias o sufijos.
        var ruta = path.Value;
        if (ruta is null) return false;
        var partes = ruta.Split('/', StringSplitOptions.None);
        return partes.Length == 6 &&
               partes[0].Length == 0 &&
               string.Equals(partes[1], "facturas", StringComparison.OrdinalIgnoreCase) &&
               NumeroPositivoASCII(partes[2]) &&
               string.Equals(partes[3], "pagos", StringComparison.OrdinalIgnoreCase) &&
               NumeroPositivoASCII(partes[4]) &&
               string.Equals(partes[5], "anular", StringComparison.OrdinalIgnoreCase);
    }

    private static bool NumeroPositivoASCII(string segmento) =>
        segmento.Length > 0 &&
        segmento.All(caracter => caracter >= '0' && caracter <= '9') &&
        int.TryParse(segmento, out var id) && id > 0;

    private static bool EsRutaDetallePositiva(PathString path, string prefijo)
    {
        var ruta = path.Value;
        if (ruta is null || !ruta.StartsWith(prefijo + "/", StringComparison.OrdinalIgnoreCase))
            return false;

        var segmento = ruta[(prefijo.Length + 1)..];
        return segmento.Length > 0 &&
               segmento.All(caracter => caracter >= '0' && caracter <= '9') &&
               int.TryParse(segmento, out var id) && id > 0;
    }

    private static bool EsRutaExacta(PathString path, string expected) =>
        string.Equals(path.Value, expected, StringComparison.OrdinalIgnoreCase);

    private static void RequireBoundStoreNoStore(HttpContext context)
    {
        if (VerifiedPublicStoreTenant.RequiresPrivateNoStore(context))
            return;

        VerifiedPublicStoreTenant.RequirePrivateNoStore(context);
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.CacheControl = "private, no-store, max-age=0";
            context.Response.Headers.Remove("ETag");
            return Task.CompletedTask;
        });
    }

    private static async Task RechazarAsync(HttpContext context)
    {
        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        context.Response.ContentType = "application/json; charset=utf-8";
        context.Response.Headers.CacheControl = "private, no-store, max-age=0";
        await context.Response.WriteAsJsonAsync(new
        {
            success = false,
            code = "TENANT_DATA_ISOLATION_REQUIRED",
            message = "Esta operación está temporalmente bloqueada por seguridad de los datos empresariales."
        }, context.RequestAborted);
    }
}
