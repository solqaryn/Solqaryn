using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class ClienteService : IClienteService
{
    private readonly IClienteRepository _repository;
    private readonly ITipoClienteRepository _tipoClienteRepository;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly ITipoClientePredeterminadoResolver _predeterminadoResolver;
    private readonly IDireccionGeograficaService? _direcciones;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly IUnitOfWork? _unidad;

    public ClienteService(
        IClienteRepository repository,
        ITipoClienteRepository tipoClienteRepository,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,
        ITipoClientePredeterminadoResolver predeterminadoResolver, IContactoTelefonicoService? telefonia = null, IDocumentoIdentidadService? documentos = null, IUnitOfWork? unidad = null, IDireccionGeograficaService? direcciones=null)
    {
        _repository = repository;
        _tipoClienteRepository = tipoClienteRepository;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _telefonia = telefonia;
        _documentos = documentos;
        _unidad = unidad; _direcciones=direcciones;
        _predeterminadoResolver = predeterminadoResolver;
    }

    public async Task<List<ClienteDto>> GetAllAsync()
    {
        var clientes = await _repository.GetAllAsync();
        return clientes.Select(c => ToDto(c)).ToList();
    }

    public async Task<List<ClienteDto>> GetActivosAsync()
    {
        var clientes = await _repository.GetActivosAsync();
        return clientes.Select(c => ToDto(c, incluirVentas: false)).ToList();
    }

    public async Task<List<ClienteDto>> BuscarActivosAsync(string termino)
    {
        var clientes = await _repository.BuscarActivosAsync(termino);
        return clientes.Select(c => ToDto(c, incluirVentas: false)).ToList();
    }

    public async Task<ClienteDto?> GetByIdAsync(int id)
    {
        var cliente = await _repository.GetByIdConVentasAsync(id);
        return cliente is null ? null : await ToDetalleAsync(cliente);
    }

    public async Task<ClienteDto> CreateAsync(CreateClienteDto dto)
    {
        if(dto.DireccionEntrada is not null)
        {
            if(_unidad is null)throw new BusinessRuleException("La dirección requiere transacción segura.");
            if(dto.DocumentoEntrada is not null)ExigirServicioDocumento();
            ClienteDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await CrearInternoAsync(dto));
            return conDireccion!;
        }
        if (dto.DocumentoEntrada is not null)
        {
            ExigirServicioDocumento();
            ClienteDto? resultado = null;
            await _unidad!.ExecuteInTransactionAsync(async () => resultado = await CrearInternoAsync(dto));
            return resultado!;
        }
        return await CrearInternoAsync(dto);
    }

    private async Task<ClienteDto> CrearInternoAsync(CreateClienteDto dto)
    {
        var nombre = dto.Nombre.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new BusinessRuleException("El nombre del cliente es obligatorio.");

        var identidad = Limpiar(dto.IdentidadORTN);
        if (_documentos is not null && dto.DocumentoEntrada is null && identidad is not null)
            throw new BusinessRuleException("Selecciona país emisor y tipo de documento.");
        if (dto.DocumentoEntrada is not null && identidad is not null)
            throw new BusinessRuleException("No combines el documento histórico con el documento tipado.");
        if (identidad is not null && await _repository.ExisteIdentidadAsync(identidad))
            throw new BusinessRuleException("Ya existe un documento histórico coincidente.");

        int tipoClienteId;
        if (dto.TipoClienteId.HasValue && dto.TipoClienteId.Value > 0)
        {
            var tipo = await _tipoClienteRepository.GetByIdAsync(dto.TipoClienteId.Value);
            if (tipo is null || !tipo.Activo)
                throw new BusinessRuleException($"El tipo de cliente con ID {dto.TipoClienteId.Value} no existe o está inactivo.");
            tipoClienteId = tipo.Id;
        }
        else
        {
            tipoClienteId = await _predeterminadoResolver.ResolverIdPredeterminadoAsync();
        }

        var contacto = await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,dto.Telefono,null,null,null);
        var cliente = new Cliente
        {
            Nombre = nombre,
            Telefono = contacto.Valor,
            TelefonoE164 = contacto.E164,
            TelefonoReglaId = contacto.ReglaId,
            IdentidadORTN = identidad,
            Correo = Limpiar(dto.Correo),
            Direccion = Limpiar(dto.Direccion),
            Activo = true,
            TipoClienteId = tipoClienteId,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        await DireccionGeograficaEdicion.AplicarAsync(_direcciones,cliente,dto.DireccionEntrada);
        await _repository.AddAsync(cliente);
        await _repository.SaveChangesAsync();
        if (dto.DocumentoEntrada is not null)
        {
            await _documentos!.AplicarClienteAsync(cliente,dto.DocumentoEntrada,AccionPermiso.Crear);
            await _repository.SaveChangesAsync();
        }
        await _auditoria.RegistrarAsync(ModuloSistema.Clientes, AccionPermiso.Crear, $"Cliente creado: {cliente.Nombre}", cliente.Id);

        var updatedCliente = await _repository.GetByIdAsync(cliente.Id);
        return ToDto(updatedCliente ?? cliente);
    }

    public async Task<ClienteDto?> UpdateAsync(int id, UpdateClienteDto dto)
    {
        if(dto.DireccionEntrada is not null)
        {
            if(_unidad is null)throw new BusinessRuleException("La dirección requiere transacción segura.");
            if(dto.DocumentoEntrada is not null)ExigirServicioDocumento();
            ClienteDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await ActualizarInternoAsync(id,dto));
            return conDireccion;
        }
        if (dto.DocumentoEntrada is not null)
        {
            ExigirServicioDocumento();
            ClienteDto? resultado = null;
            await _unidad!.ExecuteInTransactionAsync(async () => resultado = await ActualizarInternoAsync(id,dto));
            return resultado;
        }
        return await ActualizarInternoAsync(id,dto);
    }

    private async Task<ClienteDto?> ActualizarInternoAsync(int id, UpdateClienteDto dto)
    {
        var cliente = await _repository.GetByIdAsync(id);
        if (cliente is null) return null;
        if (cliente.DocumentoTipoId.HasValue && !string.IsNullOrWhiteSpace(dto.IdentidadORTN))
            throw new BusinessRuleException("Gestiona el documento protegido con su tipo y país emisor.");

        var nombre = dto.Nombre.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new BusinessRuleException("El nombre del cliente es obligatorio.");

        var identidad = Limpiar(dto.IdentidadORTN);
        if (_documentos is not null && dto.DocumentoEntrada is null && identidad is not null && !string.Equals(identidad,cliente.IdentidadORTN,StringComparison.Ordinal))
            throw new BusinessRuleException("Selecciona país emisor y tipo para sustituir el histórico.");
        if (dto.DocumentoEntrada is not null && identidad is not null)
            throw new BusinessRuleException("No combines el documento histórico con el documento tipado.");
        if (identidad is not null && await _repository.ExisteIdentidadAsync(identidad, id))
            throw new BusinessRuleException("Ya existe un documento histórico coincidente.");

        if (dto.TipoClienteId.HasValue && dto.TipoClienteId.Value > 0)
        {
            var tipo = await _tipoClienteRepository.GetByIdAsync(dto.TipoClienteId.Value);
            if (tipo is null || !tipo.Activo)
                throw new BusinessRuleException($"El tipo de cliente con ID {dto.TipoClienteId.Value} no existe o está inactivo.");
            cliente.TipoClienteId = tipo.Id;
        }

        cliente.Nombre = nombre;
        var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,dto.Telefono,cliente.Telefono,cliente.TelefonoE164,cliente.TelefonoReglaId);
        cliente.Telefono=contacto.Valor;
        cliente.TelefonoE164=contacto.E164;
        cliente.TelefonoReglaId=contacto.ReglaId;
        if (dto.DocumentoEntrada is null && !cliente.DocumentoTipoId.HasValue && identidad is not null) cliente.IdentidadORTN = identidad;
        cliente.Correo = Limpiar(dto.Correo);
        cliente.Direccion = Limpiar(dto.Direccion);
        await DireccionGeograficaEdicion.AplicarAsync(_direcciones,cliente,dto.DireccionEntrada);
        cliente.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        cliente.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        cliente.FechaActualizacion = DateTime.UtcNow;

        if (dto.DocumentoEntrada is not null)
            await _documentos!.AplicarClienteAsync(cliente,dto.DocumentoEntrada,AccionPermiso.Editar);
        else
            _repository.Update(cliente);
        await _repository.SaveChangesAsync();
        await _auditoria.RegistrarAsync(ModuloSistema.Clientes, AccionPermiso.Editar, $"Cliente actualizado: {cliente.Nombre}", cliente.Id);

        var updatedCliente = await _repository.GetByIdAsync(cliente.Id);
        return ToDto(updatedCliente ?? cliente);
    }

    public async Task<ClienteDto?> CambiarEstadoAsync(int id, bool activo)
    {
        var cliente = await _repository.GetByIdAsync(id);
        if (cliente is null) return null;
        if (cliente.Activo == activo) return ToDto(cliente, incluirVentas: false);

        cliente.Activo = activo;
        cliente.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        cliente.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        cliente.FechaActualizacion = DateTime.UtcNow;

        _repository.Update(cliente);
        await _repository.SaveChangesAsync();
        await _auditoria.RegistrarAsync(
            ModuloSistema.Clientes,
            activo ? AccionPermiso.Activar : AccionPermiso.Desactivar,
            $"Cliente {(activo ? "activado" : "desactivado")}: {cliente.Nombre}",
            cliente.Id);

        return ToDto(cliente, incluirVentas: false);
    }

    public async Task<bool> DeleteAsync(int id)
    {
        var cliente = await _repository.GetByIdConVentasAsync(id);
        if (cliente is null) return false;

        cliente.Activo = false;
        cliente.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        cliente.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        cliente.FechaActualizacion = DateTime.UtcNow;

        _repository.Update(cliente);
        var eliminado = await _repository.SaveChangesAsync();
        if (eliminado)
            await _auditoria.RegistrarAsync(ModuloSistema.Clientes, AccionPermiso.EliminarLogico, $"Cliente desactivado como eliminación lógica: {cliente.Nombre}", id);
        return eliminado;
    }

    private static string? Limpiar(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private void ExigirServicioDocumento()
    {
        if (_documentos is null || _unidad is null)
            throw new BusinessRuleException("La protección de documentos no está disponible.");
    }

    private async Task<ClienteDto> ToDetalleAsync(Cliente entidad)
    {
        var dto = ToDto(entidad);
        if (_documentos is not null && entidad.DocumentoTipoId.HasValue)
            dto.DocumentoResumen = await _documentos.ResumenClienteAsync(entidad);
        return dto;
    }

    private static ClienteDto ToDto(Cliente c, bool incluirVentas = true) => new()
    {
        Id = c.Id,
        Nombre = c.Nombre,
        Telefono = c.Telefono,
        TelefonoE164 = c.TelefonoE164,
        TelefonoReglaId = c.TelefonoReglaId,
        IdentidadORTN = c.DocumentoTipoId.HasValue ? null : c.IdentidadORTN,
        DocumentoRegistrado = c.DocumentoTipoId.HasValue,
        Correo = c.Correo,
        Direccion = c.Direccion, DireccionGeografica=DireccionGeograficaEdicion.Leer(c),
        Activo = c.Activo,
        TotalVentas = incluirVentas ? c.Ventas?.Count(v => v.Estado != EstadoDocumento.Anulada) ?? 0 : 0,
        TotalVendido = incluirVentas ? c.Ventas?.Where(v => v.Estado == EstadoDocumento.Confirmada).Sum(v => v.Total) ?? 0 : 0,
        CreadoPorNombreUsuario = c.CreadoPorNombreUsuario,
        FechaCreacion = c.FechaCreacion,
        TipoClienteId = c.TipoClienteId,
        TipoClienteNombre = c.TipoCliente?.Nombre ?? "Sin clasificar",
        TipoClienteColorHex = c.TipoCliente?.ColorHex ?? "#9E9E9E"
    };
}
