using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class ProveedorService : IProveedorService
{
    private readonly IProveedorRepository _repository;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly IDireccionGeograficaService? _direcciones;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly IUnitOfWork? _unidad;

    public ProveedorService(IProveedorRepository repository, ICurrentUserService currentUser, IAuditoriaService auditoria, IContactoTelefonicoService? telefonia = null, IDocumentoIdentidadService? documentos = null, IUnitOfWork? unidad = null, IDireccionGeograficaService? direcciones=null)
    {
        _repository = repository;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _telefonia = telefonia;
        _documentos = documentos;
        _unidad = unidad; _direcciones=direcciones;
    }

    public async Task<List<ProveedorDto>> GetAllAsync()
    {
        var proveedores = await _repository.GetAllAsync();
        return proveedores.Select(p => ToDto(p)).ToList();
    }

    public async Task<List<ProveedorDto>> GetActivosAsync()
    {
        var proveedores = await _repository.GetActivosAsync();
        return proveedores.Select(p => ToDto(p, incluirCompras: false)).ToList();
    }

    public async Task<List<ProveedorDto>> BuscarActivosAsync(string termino)
    {
        var proveedores = await _repository.BuscarActivosAsync(termino);
        return proveedores.Select(p => ToDto(p, incluirCompras: false)).ToList();
    }

    public async Task<ProveedorDto?> GetByIdAsync(int id)
    {
        var proveedor = await _repository.GetByIdConComprasAsync(id);
        return proveedor is null ? null : await ToDetalleAsync(proveedor);
    }

    public async Task<ProveedorDto> CreateAsync(CreateProveedorDto dto)
    {
        if(dto.DireccionEntrada is not null)
        {
            if(_unidad is null)throw new BusinessRuleException("La dirección requiere transacción segura.");
            if(dto.DocumentoEntrada is not null)ExigirServicioDocumento();
            ProveedorDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await CrearInternoAsync(dto));
            return conDireccion!;
        }
        if (dto.DocumentoEntrada is not null)
        {
            ExigirServicioDocumento();
            ProveedorDto? resultado = null;
            await _unidad!.ExecuteInTransactionAsync(async () => resultado = await CrearInternoAsync(dto));
            return resultado!;
        }
        return await CrearInternoAsync(dto);
    }

    private async Task<ProveedorDto> CrearInternoAsync(CreateProveedorDto dto)
    {
        var nombre = dto.Nombre.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new BusinessRuleException("El nombre del proveedor es obligatorio.");

        var documento = Limpiar(dto.Documento);
        if (_documentos is not null && dto.DocumentoEntrada is null && documento is not null)
            throw new BusinessRuleException("Selecciona país emisor y tipo de documento.");
        if (dto.DocumentoEntrada is not null && documento is not null)
            throw new BusinessRuleException("No combines el documento histórico con el documento tipado.");
        if (documento is not null && await _repository.ExisteDocumentoAsync(documento))
            throw new BusinessRuleException("Ya existe un documento histórico coincidente.");

        var contacto = await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,dto.Telefono,null,null,null);
        var proveedor = new Proveedor
        {
            Nombre = nombre,
            Telefono = contacto.Valor,
            TelefonoE164 = contacto.E164,
            TelefonoReglaId = contacto.ReglaId,
            Documento = documento,
            Correo = Limpiar(dto.Correo),
            Direccion = Limpiar(dto.Direccion),
            Activo = true,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        await DireccionGeograficaEdicion.AplicarAsync(_direcciones,proveedor,dto.DireccionEntrada);
        await _repository.AddAsync(proveedor);
        await _repository.SaveChangesAsync();
        if (dto.DocumentoEntrada is not null)
        {
            await _documentos!.AplicarProveedorAsync(proveedor,dto.DocumentoEntrada,AccionPermiso.Crear);
            await _repository.SaveChangesAsync();
        }
        await _auditoria.RegistrarAsync(ModuloSistema.Proveedores, AccionPermiso.Crear, $"Proveedor creado: {proveedor.Nombre}", proveedor.Id);

        return ToDto(proveedor);
    }

    public async Task<ProveedorDto?> UpdateAsync(int id, UpdateProveedorDto dto)
    {
        if(dto.DireccionEntrada is not null)
        {
            if(_unidad is null)throw new BusinessRuleException("La dirección requiere transacción segura.");
            if(dto.DocumentoEntrada is not null)ExigirServicioDocumento();
            ProveedorDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await ActualizarInternoAsync(id,dto));
            return conDireccion;
        }
        if (dto.DocumentoEntrada is not null)
        {
            ExigirServicioDocumento();
            ProveedorDto? resultado = null;
            await _unidad!.ExecuteInTransactionAsync(async () => resultado = await ActualizarInternoAsync(id,dto));
            return resultado;
        }
        return await ActualizarInternoAsync(id,dto);
    }

    private async Task<ProveedorDto?> ActualizarInternoAsync(int id, UpdateProveedorDto dto)
    {
        var proveedor = await _repository.GetByIdAsync(id);
        if (proveedor is null) return null;
        if (proveedor.DocumentoTipoId.HasValue && !string.IsNullOrWhiteSpace(dto.Documento))
            throw new BusinessRuleException("Gestiona el documento protegido con su tipo y país emisor.");

        var nombre = dto.Nombre.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new BusinessRuleException("El nombre del proveedor es obligatorio.");

        var documento = Limpiar(dto.Documento);
        if (_documentos is not null && dto.DocumentoEntrada is null && documento is not null && !string.Equals(documento,proveedor.Documento,StringComparison.Ordinal))
            throw new BusinessRuleException("Selecciona país emisor y tipo para sustituir el histórico.");
        if (dto.DocumentoEntrada is not null && documento is not null)
            throw new BusinessRuleException("No combines el documento histórico con el documento tipado.");
        if (documento is not null && await _repository.ExisteDocumentoAsync(documento, id))
            throw new BusinessRuleException("Ya existe un documento histórico coincidente.");

        proveedor.Nombre = nombre;
        var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,dto.Telefono,proveedor.Telefono,proveedor.TelefonoE164,proveedor.TelefonoReglaId);
        proveedor.Telefono=contacto.Valor;
        proveedor.TelefonoE164=contacto.E164;
        proveedor.TelefonoReglaId=contacto.ReglaId;
        if (dto.DocumentoEntrada is null && !proveedor.DocumentoTipoId.HasValue && documento is not null) proveedor.Documento = documento;
        proveedor.Correo = Limpiar(dto.Correo);
        proveedor.Direccion = Limpiar(dto.Direccion);
        await DireccionGeograficaEdicion.AplicarAsync(_direcciones,proveedor,dto.DireccionEntrada);
        proveedor.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        proveedor.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        proveedor.FechaActualizacion = DateTime.UtcNow;

        if (dto.DocumentoEntrada is not null)
            await _documentos!.AplicarProveedorAsync(proveedor,dto.DocumentoEntrada,AccionPermiso.Editar);
        else
            _repository.Update(proveedor);
        await _repository.SaveChangesAsync();
        await _auditoria.RegistrarAsync(ModuloSistema.Proveedores, AccionPermiso.Editar, $"Proveedor actualizado: {proveedor.Nombre}", proveedor.Id);

        return ToDto(proveedor);
    }

    public async Task<ProveedorDto?> CambiarEstadoAsync(int id, bool activo)
    {
        var proveedor = await _repository.GetByIdAsync(id);
        if (proveedor is null) return null;
        if (proveedor.Activo == activo) return ToDto(proveedor, incluirCompras: false);

        proveedor.Activo = activo;
        proveedor.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        proveedor.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        proveedor.FechaActualizacion = DateTime.UtcNow;

        _repository.Update(proveedor);
        await _repository.SaveChangesAsync();
        await _auditoria.RegistrarAsync(
            ModuloSistema.Proveedores,
            activo ? AccionPermiso.Activar : AccionPermiso.Desactivar,
            $"Proveedor {(activo ? "activado" : "desactivado")}: {proveedor.Nombre}",
            proveedor.Id);

        return ToDto(proveedor, incluirCompras: false);
    }

    public async Task<bool> DeleteAsync(int id)
    {
        var proveedor = await _repository.GetByIdConComprasAsync(id);
        if (proveedor is null) return false;

        proveedor.Activo = false;
        proveedor.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        proveedor.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        proveedor.FechaActualizacion = DateTime.UtcNow;

        _repository.Update(proveedor);
        var eliminado = await _repository.SaveChangesAsync();
        if (eliminado)
            await _auditoria.RegistrarAsync(ModuloSistema.Proveedores, AccionPermiso.EliminarLogico, $"Proveedor desactivado como eliminación lógica: {proveedor.Nombre}", id);
        return eliminado;
    }

    private static string? Limpiar(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private void ExigirServicioDocumento()
    {
        if (_documentos is null || _unidad is null)
            throw new BusinessRuleException("La protección de documentos no está disponible.");
    }

    private async Task<ProveedorDto> ToDetalleAsync(Proveedor entidad)
    {
        var dto = ToDto(entidad);
        if (_documentos is not null && entidad.DocumentoTipoId.HasValue)
            dto.DocumentoResumen = await _documentos.ResumenProveedorAsync(entidad);
        return dto;
    }

    private static ProveedorDto ToDto(Proveedor p, bool incluirCompras = true) => new()
    {
        Id = p.Id,
        Nombre = p.Nombre,
        Telefono = p.Telefono,
        TelefonoE164 = p.TelefonoE164,
        TelefonoReglaId = p.TelefonoReglaId,
        Documento = p.DocumentoTipoId.HasValue ? null : p.Documento,
        DocumentoRegistrado = p.DocumentoTipoId.HasValue,
        Correo = p.Correo,
        Direccion = p.Direccion, DireccionGeografica=DireccionGeograficaEdicion.Leer(p),
        Activo = p.Activo,
        TotalCompras = incluirCompras ? p.Compras?.Count(c => c.Estado != EstadoDocumento.Anulada) ?? 0 : 0,
        TotalComprado = incluirCompras ? p.Compras?.Where(c => c.Estado == EstadoDocumento.Confirmada).Sum(c => c.Total) ?? 0 : 0,
        CreadoPorNombreUsuario = p.CreadoPorNombreUsuario,
        FechaCreacion = p.FechaCreacion
    };
}
