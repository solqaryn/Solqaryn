using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Borrador GEO04: autoridad explícita por consumidor. Operaciones sin entrada preservan estado.</summary>
internal sealed class DocumentoIdentidadService(AppDbContext db,ICurrentUserService actual,
    IUsuarioScopeService scope,IPermisoService permisos,IAuditoriaService auditoria,
    DocumentoProtegidoStorage storage) : IDocumentoIdentidadService
{
    private void Autenticado()
    {
        if(!actual.EstaAutenticado||actual.UsuarioId is not >0||actual.RevisionPlataformaId is not null)
            throw new ForbiddenAccessException("No se puede gestionar el documento.");
    }
    private async Task<int> PropietarioAsync<T>(T entidad,ModuloSistema modulo,AccionPermiso accion,CancellationToken ct) where T:class
    {
        Autenticado();
        if(db.AuthorizedEmpresaId is not int id||db.Entry(entidad).Property<int?>("EmpresaId").CurrentValue!=id||
            await scope.ObtenerActualAsync(id,ct) is null)
            throw new ForbiddenAccessException("No se puede consultar o gestionar el documento.");
        await permisos.VerificarPermisoAsync(id,modulo,accion);
        return id;
    }
    private async Task PlataformaAsync(AccionPermiso accion,CancellationToken ct)
    {
        Autenticado();
        if(!actual.EsSesionPlataforma||actual.EmpresaEntradaId.HasValue||db.AuthorizedEmpresaId.HasValue||
            !await scope.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,accion,ct))
            throw new ForbiddenAccessException("Se requiere permiso de plataforma.");
    }
    private async Task EmpresaAsync(Empresa empresa,AccionPermiso accion,CancellationToken ct)
    {
        if(actual.EsSesionPlataforma){await PlataformaAsync(accion,ct);return;}
        Autenticado();
        if(db.AuthorizedEmpresaId!=empresa.Id||await scope.ObtenerActualAsync(empresa.Id,ct) is null)
            throw new ForbiddenAccessException("Empresa no autorizada.");
        await permisos.VerificarPermisoAsync(empresa.Id,ModuloSistema.Configuracion,accion);
    }
    private void UsuarioPropio(Usuario usuario)
    {
        Autenticado();
        if(usuario.Id!=actual.UsuarioId)throw new ForbiddenAccessException("Sólo se permite el documento propio.");
    }
    private async Task Aplicar<T>(T entidad,int id,int empresaId,string clase,DocumentoEntradaDto entrada,
        ModuloSistema modulo,AccionPermiso accion,CancellationToken ct) where T:class
    {
        using var autoridadDocumento=db.AutorizarMutacionDocumento(entidad);
        var resultado=await storage.AplicarAsync(entidad,id,empresaId,clase,entrada,ct);
        await db.SaveChangesAsync(ct);
        // Auditoría estricta sin claro, máscara, huella, material cifrado ni datos del tercero.
        await auditoria.RegistrarEstrictoAsync(modulo,accion,
            clase=="usuario"?"Se actualizó información privada del perfil.":entrada.Eliminar?"Se retiró documento registrado.":"Se registró documento con regla seleccionada.",id,typeof(T).Name,
            valoresNuevos:resultado is null||clase=="usuario"?null:new{resultado.TipoId,resultado.PaisId});
    }
    public async Task AplicarClienteAsync(Cliente cliente,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default)
    {
        if(entrada is null)return;
        if(accion is not (AccionPermiso.Crear or AccionPermiso.Editar))throw new ForbiddenAccessException("Operación documental no autorizada.");
        var empresa=await PropietarioAsync(cliente,ModuloSistema.Clientes,accion,ct);
        cliente.IdentidadORTN=null;
        await Aplicar(cliente,cliente.Id,empresa,"cliente",entrada,ModuloSistema.Clientes,accion,ct);
    }
    public async Task AplicarProveedorAsync(Proveedor proveedor,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default)
    {
        if(entrada is null)return;
        if(accion is not (AccionPermiso.Crear or AccionPermiso.Editar))throw new ForbiddenAccessException("Operación documental no autorizada.");
        var empresa=await PropietarioAsync(proveedor,ModuloSistema.Proveedores,accion,ct);
        proveedor.Documento=null;
        await Aplicar(proveedor,proveedor.Id,empresa,"proveedor",entrada,ModuloSistema.Proveedores,accion,ct);
    }
    public async Task AplicarEmpresaAsync(Empresa empresa,DocumentoEntradaDto? entrada,AccionPermiso accion,CancellationToken ct=default)
    {
        if(entrada is null)return;
        if(accion is not (AccionPermiso.Crear or AccionPermiso.Editar))throw new ForbiddenAccessException("Operación documental no autorizada.");
        await EmpresaAsync(empresa,accion,ct);
        empresa.ActualizarIdentidadLegal(null,empresa.Direccion,empresa.LogoUrl,empresa.LogoPublicId);
        await Aplicar(empresa,empresa.Id,empresa.Id,"empresa",entrada,
            actual.EsSesionPlataforma?ModuloSistema.ConfiguracionPlataforma:ModuloSistema.Configuracion,accion,ct);
    }
    public async Task AplicarUsuarioPropioAsync(Usuario usuario,DocumentoEntradaDto? entrada,CancellationToken ct=default)
    {
        if(entrada is null)return;
        UsuarioPropio(usuario);
        await Aplicar(usuario,usuario.Id,0,"usuario",entrada,actual.EsSesionPlataforma?ModuloSistema.UsuariosPlataforma:ModuloSistema.Usuarios,AccionPermiso.Editar,ct);
    }
    public async Task AplicarConfiguracionPlataformaAsync(EmpresaConfiguracion configuracion,DocumentoEntradaDto? entrada,CancellationToken ct=default)
    {
        if(entrada is null)return;
        await PlataformaAsync(AccionPermiso.Editar,ct);
        configuracion.RTN=null;
        await Aplicar(configuracion,configuracion.Id,0,"plataforma",entrada,ModuloSistema.ConfiguracionPlataforma,AccionPermiso.Editar,ct);
    }
    private static DocumentoIdentidadResumenDto? Legado(string? valor)=>
        string.IsNullOrWhiteSpace(valor)?null:new(0,0,"","Documento histórico","****",true,false);
    public async Task<DocumentoIdentidadResumenDto?> ResumenClienteAsync(Cliente cliente,CancellationToken ct=default)
    {
        var empresa=await PropietarioAsync(cliente,ModuloSistema.Clientes,AccionPermiso.Ver,ct);
        return await storage.ResumenAsync(cliente,cliente.Id,empresa,"cliente",ct)??Legado(cliente.IdentidadORTN);
    }
    public async Task<DocumentoIdentidadResumenDto?> ResumenProveedorAsync(Proveedor proveedor,CancellationToken ct=default)
    {
        var empresa=await PropietarioAsync(proveedor,ModuloSistema.Proveedores,AccionPermiso.Ver,ct);
        return await storage.ResumenAsync(proveedor,proveedor.Id,empresa,"proveedor",ct)??Legado(proveedor.Documento);
    }
    public async Task<DocumentoIdentidadResumenDto?> ResumenEmpresaAsync(Empresa empresa,CancellationToken ct=default)
    {
        await EmpresaAsync(empresa,AccionPermiso.Ver,ct);
        return await storage.ResumenAsync(empresa,empresa.Id,empresa.Id,"empresa",ct)??Legado(empresa.Rtn);
    }
    public Task<DocumentoIdentidadResumenDto?> ResumenUsuarioPropioAsync(Usuario usuario,CancellationToken ct=default)
    { UsuarioPropio(usuario);return storage.ResumenAsync(usuario,usuario.Id,0,"usuario",ct); }
    public async Task<DocumentoIdentidadResumenDto?> ResumenConfiguracionPlataformaAsync(EmpresaConfiguracion configuracion,CancellationToken ct=default)
    {
        await PlataformaAsync(AccionPermiso.Ver,ct);
        return await storage.ResumenAsync(configuracion,configuracion.Id,0,"plataforma",ct)??Legado(configuracion.RTN);
    }
    public async Task<string?> FiscalClienteParaEmisionAsync(Cliente cliente,CancellationToken ct=default)
    {
        var empresa=await PropietarioAsync(cliente,ModuloSistema.Ventas,AccionPermiso.Confirmar,ct);
        return await storage.LeerFiscalInternoAsync(cliente,cliente.Id,empresa,"cliente",ct)??cliente.IdentidadORTN;
    }
    public async Task<string?> FiscalProveedorParaEmisionAsync(Proveedor proveedor,CancellationToken ct=default)
    {
        var empresa=await PropietarioAsync(proveedor,ModuloSistema.Compras,AccionPermiso.Confirmar,ct);
        return await storage.LeerFiscalInternoAsync(proveedor,proveedor.Id,empresa,"proveedor",ct)??proveedor.Documento;
    }
    public async Task<string?> FiscalEmpresaParaEmisionAsync(Empresa empresa,CancellationToken ct=default)
    {
        Autenticado();
        if(db.AuthorizedEmpresaId!=empresa.Id||await scope.ObtenerActualAsync(empresa.Id,ct) is null)
            throw new ForbiddenAccessException("Empresa no autorizada.");
        await permisos.VerificarPermisoAsync(empresa.Id,ModuloSistema.Ventas,AccionPermiso.Confirmar);
        return await storage.LeerFiscalInternoAsync(empresa,empresa.Id,empresa.Id,"empresa",ct)??empresa.Rtn;
    }
}
