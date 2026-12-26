using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class EmpresaService : IEmpresaService
{
    private const int NombreMaxLength = 200;
    private readonly IEmpresaRepository _repository;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly IUnitOfWork? _unidad;
    private readonly IDireccionGeograficaService? _direcciones;

    public EmpresaService(
        IEmpresaRepository repository,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,IContactoTelefonicoService? telefonia=null,IDocumentoIdentidadService? documentos=null,IUnitOfWork? unidad=null,IDireccionGeograficaService? direcciones=null)
    {
        _repository = repository;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _telefonia=telefonia;_documentos=documentos;_unidad=unidad;_direcciones=direcciones;
    }

    public async Task<List<EmpresaDto>> ListAsync(bool? activa = null, CancellationToken cancellationToken = default)
    {
        var empresas = await _repository.ListAsync(activa, cancellationToken);
        return empresas.Select(x=>ToDto(x,false)).ToList();
    }

    public async Task<EmpresaDto?> GetByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        ValidarId(id);
        var empresa = await _repository.GetByIdAsync(id, cancellationToken);
        if (empresa is null) return null;
        var resultado=ToDto(empresa);
        if (_documentos is not null && empresa.DocumentoTipoId.HasValue)
            resultado.DocumentoResumen=await _documentos.ResumenEmpresaAsync(empresa,cancellationToken);
        return resultado;
    }

    public async Task<EmpresaDto> CreateAsync(CreateEmpresaDto dto, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if(dto.DireccionEntrada is not null)
        {
            if(_unidad is null)throw new BusinessRuleException("La dirección requiere transacción segura.");
            if(dto.DocumentoEntrada is null&&_documentos is not null&&!string.IsNullOrWhiteSpace(dto.Rtn))throw new BusinessRuleException("Selecciona país emisor y tipo de documento.");
            if(dto.DocumentoEntrada is not null&&(_documentos is null||!string.IsNullOrWhiteSpace(dto.Rtn)))throw new BusinessRuleException("Selecciona únicamente un documento tipado.");
            EmpresaDto? conDireccion=null;
            await _unidad.ExecuteSerializableAsync(async()=>conDireccion=await CrearInternoAsync(dto,cancellationToken));
            return conDireccion!;
        }
        if(dto.DocumentoEntrada is null){if(_documentos is not null&&!string.IsNullOrWhiteSpace(dto.Rtn))throw new BusinessRuleException("Selecciona país emisor y tipo de documento.");return await CrearInternoAsync(dto,cancellationToken);}
        if(_documentos is null||_unidad is null)throw new BusinessRuleException("La protección de documentos no está disponible.");
        if(!string.IsNullOrWhiteSpace(dto.Rtn))throw new BusinessRuleException("No combines el documento histórico con el documento tipado.");
        EmpresaDto? resultado=null;
        await _unidad.ExecuteInTransactionAsync(async()=>resultado=await CrearInternoAsync(dto,cancellationToken));
        return resultado!;
    }

    private async Task<EmpresaDto> CrearInternoAsync(CreateEmpresaDto dto,CancellationToken cancellationToken)
    {
        var empresa = new Empresa(NormalizarNombre(dto.Nombre))
        {
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        ValidarDatosAlta(dto.RazonSocial,dto.CorreoContacto,dto.Rtn,dto.Direccion);
        empresa.ActualizarDatosAlta(dto.RazonSocial,dto.CorreoContacto);
        empresa.ActualizarIdentidadLegal(dto.Rtn,dto.Direccion,null,null);
        var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,null,null,null,null,cancellationToken);
        empresa.ActualizarTelefono(contacto.E164,contacto.ReglaId,false);
        await DireccionGeograficaEdicion.AplicarAsync(_direcciones,empresa,dto.DireccionEntrada,cancellationToken);
        await _repository.AddAsync(empresa, cancellationToken);
        if (!await _repository.SaveChangesAsync(cancellationToken))
            throw new BusinessRuleException("No se pudo crear la empresa.");
        if(dto.DocumentoEntrada is not null)
            await _documentos!.AplicarEmpresaAsync(empresa,dto.DocumentoEntrada,AccionPermiso.Crear,cancellationToken);

        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Crear,
            $"Empresa creada: {empresa.Nombre}",
            empresa.Id,
            entidad: "Empresa");

        return ToDto(empresa);
    }

    public async Task<EmpresaDto?> UpdateAsync(int id, UpdateEmpresaDto dto, CancellationToken cancellationToken = default)
    {
        ValidarId(id);
        ArgumentNullException.ThrowIfNull(dto);
        var empresa = await _repository.GetByIdAsync(id, cancellationToken);
        if (empresa is null) return null;

        var nombreAnterior = empresa.Nombre;
        empresa.CambiarNombre(NormalizarNombre(dto.Nombre));
        MarcarActualizacion(empresa);
        _repository.Update(empresa);
        if (!await _repository.SaveChangesAsync(cancellationToken))
            throw new BusinessRuleException("No se pudo actualizar la empresa.");

        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            AccionPermiso.Editar,
            $"Empresa actualizada: {empresa.Nombre}",
            empresa.Id,
            entidad: "Empresa",
            valoresAnteriores: new { Nombre = nombreAnterior },
            valoresNuevos: new { empresa.Nombre });

        return ToDto(empresa);
    }

    public async Task<EmpresaDto?> CambiarEstadoAsync(int id, bool activa, CancellationToken cancellationToken = default)
    {
        ValidarId(id);
        var empresa = await _repository.GetByIdAsync(id, cancellationToken);
        if (empresa is null) return null;
        if (empresa.Activa == activa) return ToDto(empresa);

        var estadoAnterior = empresa.Activa;
        if (activa) empresa.Activar(); else empresa.Desactivar();
        MarcarActualizacion(empresa);
        _repository.Update(empresa);
        if (!await _repository.SaveChangesAsync(cancellationToken))
            throw new BusinessRuleException("No se pudo cambiar el estado de la empresa.");

        await _auditoria.RegistrarAsync(
            ModuloSistema.ConfiguracionPlataforma,
            activa ? AccionPermiso.Activar : AccionPermiso.Desactivar,
            $"Empresa {(activa ? "activada" : "desactivada")}: {empresa.Nombre}",
            empresa.Id,
            entidad: "Empresa",
            valoresAnteriores: new { Activa = estadoAnterior },
            valoresNuevos: new { empresa.Activa });

        return ToDto(empresa);
    }

    private void MarcarActualizacion(Empresa empresa)
    {
        empresa.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        empresa.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        empresa.FechaActualizacion = DateTime.UtcNow;
    }

    private static string NormalizarNombre(string? nombre)
    {
        var valor = nombre?.Trim() ?? string.Empty;
        if (valor.Length == 0)
            throw new BusinessRuleException("El nombre de la empresa es obligatorio.");
        if (valor.Length > NombreMaxLength)
            throw new BusinessRuleException($"El nombre de la empresa no puede exceder {NombreMaxLength} caracteres.");
        return valor;
    }

    internal static void ValidarDatosAlta(string? razonSocial,string? correoContacto,string? rtn,string? direccion)
    {
        if(razonSocial?.Trim().Length>250 || direccion?.Trim().Length>500 || rtn?.Trim().Length>50)
            throw new BusinessRuleException("Los datos de identidad de la empresa exceden los límites permitidos.");
        if(!string.IsNullOrWhiteSpace(correoContacto))
        {
            var correo=correoContacto.Trim();
            if(correo.Length>254 || !System.Net.Mail.MailAddress.TryCreate(correo,out var mail) || mail.Address!=correo)
                throw new BusinessRuleException("El correo de contacto no es válido.");
        }
    }

    private static void ValidarId(int id)
    {
        if (id <= 0) throw new BusinessRuleException("El identificador de empresa debe ser mayor que cero.");
    }

    private static EmpresaDto ToDto(Empresa empresa,bool incluirDatos=true) => new()
    {
        Id = empresa.Id,
        Nombre = empresa.Nombre,
        RazonSocial = incluirDatos ? empresa.RazonSocial : null, CorreoContacto=incluirDatos ? empresa.CorreoContacto : null,
        TelefonoE164=incluirDatos?empresa.TelefonoE164:null, TelefonoReglaId=incluirDatos?empresa.TelefonoReglaId:null,
        Rtn=incluirDatos && !empresa.DocumentoTipoId.HasValue ? empresa.Rtn : null, DocumentoRegistrado=incluirDatos&&empresa.DocumentoTipoId.HasValue, Direccion=incluirDatos ? empresa.Direccion : null, DireccionGeografica=incluirDatos?DireccionGeograficaEdicion.Leer(empresa):null,
        Activa = empresa.Activa,
        FechaCreacion = empresa.FechaCreacion,
        FechaActualizacion = empresa.FechaActualizacion
    };
}
