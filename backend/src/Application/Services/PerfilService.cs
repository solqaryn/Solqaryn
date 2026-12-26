using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class PerfilService : IPerfilService
{
    private readonly IUsuarioRepository _usuarioRepository;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly IPerfilImagenStorageService _imagenStorage;
    private readonly IContactoTelefonicoService? _telefonia;
    private readonly IDocumentoIdentidadService? _documentos;
    private readonly IUnitOfWork? _unidad;

    public PerfilService(
        IUsuarioRepository usuarioRepository,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,
        IPerfilImagenStorageService imagenStorage, IContactoTelefonicoService? telefonia = null,IDocumentoIdentidadService? documentos=null,IUnitOfWork? unidad=null)
    {
        _usuarioRepository = usuarioRepository;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _imagenStorage = imagenStorage;
        _telefonia = telefonia;_documentos=documentos;_unidad=unidad;
    }

    private async Task<Usuario> GetUsuarioActualAsync()
    {
        var id = _currentUser.UsuarioId
            ?? throw new BusinessRuleException("No se pudo identificar al usuario autenticado.");

        var usuario = await _usuarioRepository.GetByIdAsync(id)
            ?? throw new BusinessRuleException("El usuario autenticado ya no existe.");

        if (usuario.Id != id || !usuario.Activo || usuario.Bloqueado || usuario.Eliminado)
            throw new BusinessRuleException("La cuenta no está disponible para realizar esta operación.");

        return usuario;
    }

    public async Task<PerfilDto> GetPerfilAsync()
    {
        var usuario = await GetUsuarioActualAsync();
        var resultado=ToDto(usuario);
        if (_documentos is not null && usuario.DocumentoTipoId.HasValue)
            resultado.DocumentoResumen=await _documentos.ResumenUsuarioPropioAsync(usuario);
        return resultado;
    }

    public async Task<PerfilDto> ActualizarPerfilAsync(ActualizarPerfilDto dto)
    {
        if(dto.DocumentoEntrada is null)return await ActualizarInternoAsync(dto);
        if(_documentos is null||_unidad is null)throw new BusinessRuleException("La protección de documentos no está disponible.");
        PerfilDto? resultado=null;
        await _unidad.ExecuteInTransactionAsync(async()=>resultado=await ActualizarInternoAsync(dto));
        return resultado!;
    }

    private async Task<PerfilDto> ActualizarInternoAsync(ActualizarPerfilDto dto)
    {
        var nombreUsuario = Solqaryn.Application.Common.ValidacionIdentidadUsuario.NormalizarNombreUsuario(dto.NombreUsuario);
        var nombreCompleto = Solqaryn.Application.Common.ValidacionIdentidadUsuario.NormalizarNombreCompleto(dto.NombreCompleto);
        var usuario = await GetUsuarioActualAsync();

        var existente = await _usuarioRepository.GetByNombreUsuarioAsync(nombreUsuario);
        if (existente is not null && existente.Id != usuario.Id)
            throw new BusinessRuleException("Ya existe otro usuario con ese nombre de acceso.");

        var contacto=await ContactoTelefonicoEdicion.ResolverAsync(_telefonia,dto.TelefonoEntrada,null,usuario.TelefonoE164,usuario.TelefonoE164,usuario.TelefonoReglaId);
        if (dto.DocumentoEntrada is null && usuario.NombreUsuario == nombreUsuario && usuario.NombreCompleto == nombreCompleto && usuario.TelefonoE164==contacto.E164 && usuario.TelefonoReglaId==contacto.ReglaId)
            return ToDto(usuario);

        var anterior = new
        {
            usuario.NombreUsuario,
            usuario.NombreCompleto, Telefono=NormalizacionTelefonica.Enmascarar(usuario.TelefonoE164)
        };

        usuario.TelefonoE164=contacto.E164;usuario.TelefonoReglaId=contacto.ReglaId;
        usuario.NombreUsuario = nombreUsuario;
        usuario.NombreCompleto = nombreCompleto;
        usuario.ActualizadoPorUsuarioId = usuario.Id;
        usuario.FechaActualizacion = DateTime.UtcNow;

        // GetByIdAsync returns a tracked account. Save only fields changed by this operation.
        if(dto.DocumentoEntrada is not null)
            await _documentos!.AplicarUsuarioPropioAsync(usuario,dto.DocumentoEntrada);
        else if (!await _usuarioRepository.SaveChangesAsync())
            throw new ConflictException("No se confirmó la actualización del perfil. Consulta el estado antes de reintentar.");

        await _auditoria.RegistrarAsync(
            ModuloSistema.Usuarios,
            AccionPermiso.Editar,
            $"El usuario '{usuario.NombreUsuario}' actualizó los datos de su perfil.",
            usuario.Id,
            entidad: "Usuario",
            valoresAnteriores: anterior,
            valoresNuevos: new { usuario.NombreUsuario, usuario.NombreCompleto, Telefono=NormalizacionTelefonica.Enmascarar(usuario.TelefonoE164) });

        return ToDto(usuario);
    }

    public async Task<PerfilDto> ActualizarFotoAsync(ActualizarFotoPerfilDto dto)
    {
        if (dto.Foto is null || dto.Foto.Length <= 0 || dto.Foto.Length > ActualizarFotoPerfilDto.MaxBytes)
            throw new BusinessRuleException("Selecciona una fotografía no vacía de hasta 5 MB.");

        var usuario = await GetUsuarioActualAsync();
        var fotoAnteriorUrl = usuario.FotoPerfilUrl;
        var fotoAnteriorPublicId = usuario.FotoPerfilPublicId;
        var nueva = await _imagenStorage.UploadAsync(dto.Foto);

        usuario.FotoPerfilUrl = nueva.Url;
        usuario.FotoPerfilPublicId = nueva.PublicId;
        usuario.ActualizadoPorUsuarioId = usuario.Id;
        usuario.FechaActualizacion = DateTime.UtcNow;

        // GetByIdAsync returns a tracked account. Save only fields changed by this operation.
        // A lost database response can follow a successful commit. Do not delete
        // either image while persistence is uncertain; reconcile the stored identity first.
        if (!await _usuarioRepository.SaveChangesAsync())
            throw new ConflictException("No se confirmó la actualización de la fotografía. Consulta el perfil antes de reintentar.");

        if (!string.IsNullOrWhiteSpace(fotoAnteriorPublicId) &&
            !string.Equals(fotoAnteriorPublicId, nueva.PublicId, StringComparison.Ordinal))
        {
            await _imagenStorage.DeleteAsync(fotoAnteriorPublicId);
        }

        await _auditoria.RegistrarAsync(
            ModuloSistema.Usuarios,
            AccionPermiso.Editar,
            $"El usuario '{usuario.NombreUsuario}' actualizó su fotografía de perfil.",
            usuario.Id,
            entidad: "Usuario",
            valoresAnteriores: new { FotoPerfilUrl = fotoAnteriorUrl },
            valoresNuevos: new { usuario.FotoPerfilUrl });

        return ToDto(usuario);
    }

    public async Task<PerfilDto> EliminarFotoAsync()
    {
        var usuario = await GetUsuarioActualAsync();
        var fotoAnteriorUrl = usuario.FotoPerfilUrl;
        var fotoAnteriorPublicId = usuario.FotoPerfilPublicId;

        if (string.IsNullOrWhiteSpace(fotoAnteriorUrl) && string.IsNullOrWhiteSpace(fotoAnteriorPublicId))
            return ToDto(usuario);

        usuario.FotoPerfilUrl = null;
        usuario.FotoPerfilPublicId = null;
        usuario.ActualizadoPorUsuarioId = usuario.Id;
        usuario.FechaActualizacion = DateTime.UtcNow;

        // GetByIdAsync returns a tracked account. Save only fields changed by this operation.
        if (!await _usuarioRepository.SaveChangesAsync())
            throw new ConflictException("No se confirmó la eliminación de la fotografía. Consulta el perfil antes de reintentar.");

        if (!string.IsNullOrWhiteSpace(fotoAnteriorPublicId))
            await _imagenStorage.DeleteAsync(fotoAnteriorPublicId);

        await _auditoria.RegistrarAsync(
            ModuloSistema.Usuarios,
            AccionPermiso.Editar,
            $"El usuario '{usuario.NombreUsuario}' eliminó su fotografía de perfil.",
            usuario.Id,
            entidad: "Usuario",
            valoresAnteriores: new { FotoPerfilUrl = fotoAnteriorUrl },
            valoresNuevos: new { FotoPerfilUrl = (string?)null });

        return ToDto(usuario);
    }

    public async Task CambiarPasswordAsync(CambiarPasswordPropiaDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.PasswordActual))
            throw new BusinessRuleException("La contraseña actual es obligatoria.");

        Solqaryn.Application.Common.ValidacionIdentidadUsuario.ValidarPasswordSegura(dto.PasswordNueva);
        var usuario = await GetUsuarioActualAsync();

        if (!BCrypt.Net.BCrypt.Verify(dto.PasswordActual, usuario.PasswordHash))
            throw new BusinessRuleException("La contraseña actual no es correcta.");

        if (BCrypt.Net.BCrypt.Verify(dto.PasswordNueva, usuario.PasswordHash))
            throw new BusinessRuleException("La nueva contraseña debe ser diferente de la actual.");

        usuario.PasswordHash = Solqaryn.Application.Common.ValidacionIdentidadUsuario.HashPassword(dto.PasswordNueva);
        usuario.RevocarSesiones();
        usuario.ActualizadoPorUsuarioId = usuario.Id;
        usuario.FechaActualizacion = DateTime.UtcNow;

        // GetByIdAsync returns a tracked account. Save only fields changed by this operation.
        if (!await _usuarioRepository.SaveChangesAsync())
            throw new ConflictException("No se confirmó el cambio de contraseña. Verifica el estado de acceso antes de reintentar.");

        // Nunca se registran contraseñas, hashes ni longitudes en auditoría.
        await _auditoria.RegistrarAsync(
            ModuloSistema.Usuarios,
            AccionPermiso.RestablecerContrasena,
            $"El usuario '{usuario.NombreUsuario}' cambió su propia contraseña.",
            usuario.Id,
            entidad: "Usuario");
    }

    private static PerfilDto ToDto(Usuario u) => new()
    {
        Id = u.Id,
        NombreUsuario = u.NombreUsuario,
        NombreCompleto = u.NombreCompleto,
        Rol = u.RolEntidad?.Nombre ?? u.Rol.ToString(),
        FotoPerfilUrl = u.FotoPerfilUrl,
        TelefonoE164=u.TelefonoE164, TelefonoReglaId=u.TelefonoReglaId, DocumentoRegistrado=u.DocumentoTipoId.HasValue,
        FechaCreacion = u.FechaCreacion
    };
}
