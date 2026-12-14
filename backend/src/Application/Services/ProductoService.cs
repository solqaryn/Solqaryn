using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Security;
using Solqaryn.Application.Mappings;
using Solqaryn.Application.Validators;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.Services;

public class ProductoService : IProductoService
{
    private const int MaxImagenes = 5;

    private readonly IProductoRepository _repository;
    private readonly ICategoriaRepository _categoriaRepository;
    private readonly IImageStorageService _imageStorage;
    private readonly ICurrentUserService _currentUser;
    private readonly IAuditoriaService _auditoria;
    private readonly ICatalogoProductoService? _catalogoService;
    private readonly IHttpContextAccessor? _httpContextAccessor;
    private readonly IUsuarioScopeService? _usuarioScopeService;

    public ProductoService(
        IProductoRepository repository,
        ICategoriaRepository categoriaRepository,
        IImageStorageService imageStorage,
        ICurrentUserService currentUser,
        IAuditoriaService auditoria,
        ICatalogoProductoService? catalogoService = null,
        IHttpContextAccessor? httpContextAccessor = null,
        IUsuarioScopeService? usuarioScopeService = null)
    {
        _repository = repository;
        _categoriaRepository = categoriaRepository;
        _imageStorage = imageStorage;
        _currentUser = currentUser;
        _auditoria = auditoria;
        _catalogoService = catalogoService;
        _httpContextAccessor = httpContextAccessor;
        _usuarioScopeService = usuarioScopeService;
    }

    public async Task<ProductoDto?> GetByIdAsync(int id)
    {
        var producto = await _repository.GetByIdAsync(id);
        return producto is null ? null : ProductoMapper.ToDto(producto);
    }

    public async Task<bool> ImagenesDescargaVigentesAsync(int empresaId, int productoId,
        IReadOnlyCollection<ProductoImagenDto> imagenes, bool galeriaCompleta,
        CancellationToken cancellationToken = default)
    {
        if (empresaId <= 0 || productoId <= 0 || imagenes.Count == 0 ||
            VerifiedCommercialTenant.Resolve(_httpContextAccessor?.HttpContext) != empresaId)
            return false;

        var producto = await _repository.GetForMediaOwnershipAsync(empresaId, productoId, cancellationToken);
        if (producto is null || producto.EmpresaId != empresaId || producto.Eliminado)
            return false;

        var actuales = producto.Imagenes
            .Where(i => i.EmpresaId == empresaId && i.ProductoId == productoId && i.ProductoVarianteId == null)
            .ToList();
        if (galeriaCompleta && actuales.Count != imagenes.Count)
            return false;

        return imagenes.Select(i => i.Id).Distinct().Count() == imagenes.Count &&
            imagenes.All(i => i.ProductoVarianteId == null && actuales.Any(a => a.Id == i.Id &&
                a.Orden == i.Orden && string.Equals(a.Url, i.Url, StringComparison.Ordinal)));
    }

    public async Task<PagedResult<ProductoDto>> GetPagedAsync(PagedRequest request)
    {
        var (items, totalCount) = await _repository.GetPagedAsync(request);
        return new PagedResult<ProductoDto>
        {
            Items = items.Select(ProductoMapper.ToDto).ToList(),
            Page = request.Page,
            PageSize = request.PageSize,
            TotalCount = totalCount
        };
    }

    public async Task<ProductoDto> CreateAsync(CreateProductoDto dto)
    {
        ValidarTipoInventario(dto.TipoInventario);
        var esServicio = dto.TipoInventario == TipoInventario.ServicioNoInventariable;
        if (esServicio)
            ValidarServicioNoInventariable(dto.Cantidad, dto.Costo, dto.Precio,
                dto.Variantes.Count, dto.MarcaId, dto.ModeloId, dto.ColorId, dto.TallaId,
                dto.Marca, dto.Modelo, dto.EsDestacado);
        var imagenes = dto.Imagenes ?? new List<IFormFile>();
        if (imagenes.Count > MaxImagenes)
            throw new BusinessRuleException($"Un producto puede tener máximo {MaxImagenes} fotos generales.");
        ValidarImagenes(imagenes);

        await ValidarCategoriaAsync(dto.CategoriaId, exigirActiva: true);

        var producto = new Producto
        {
            EmpresaId = VerifiedCommercialTenant.Resolve(_httpContextAccessor?.HttpContext),
            Nombre = dto.Nombre.Trim(),
            Descripcion = string.IsNullOrWhiteSpace(dto.Descripcion) ? null : dto.Descripcion.Trim(),
            TipoInventario = dto.TipoInventario,
            Costo = esServicio ? dto.Costo : 0m,
            Precio = esServicio ? dto.Precio : 0m,
            UmbralStockBajo = esServicio ? 0 : 5,
            CategoriaId = dto.CategoriaId,
            EsDestacado = dto.EsDestacado,
            Activo = true,
            Eliminado = false,
            CreadoPorUsuarioId = _currentUser.UsuarioId,
            CreadoPorNombreUsuario = _currentUser.NombreUsuario
        };

        var uploaded = imagenes.Count == 0
            ? Array.Empty<(string Url, string PublicId)>()
            : await ProductImageBatchUpload.StageAsync(
                _imageStorage, await ResolverStorageTenantAsync(), imagenes,
                _httpContextAccessor?.HttpContext?.RequestAborted ?? default);

        for (var i = 0; i < uploaded.Count; i++)
        {
            var (url, publicId) = uploaded[i];
            producto.Imagenes.Add(new ProductoImagen
            {
                ProductoVarianteId = null,
                Url = url,
                PublicId = publicId,
                Orden = i,
                EsPrincipal = i == 0,
                CreadoPorUsuarioId = _currentUser.UsuarioId,
                CreadoPorNombreUsuario = _currentUser.NombreUsuario
            });
        }

        await _repository.AddAsync(producto);
        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Productos,
            AccionPermiso.Crear,
            $"Producto creado: {producto.Nombre}.",
            producto.Id,
            entidad: "Producto",
            valoresNuevos: new
            {
                producto.Nombre,
                producto.TipoInventario,
                producto.CategoriaId,
                producto.EsDestacado,
                ImagenesGenerales = producto.Imagenes.Count(i => i.ProductoVarianteId == null)
            });

        return await GetByIdAsync(producto.Id) ?? ProductoMapper.ToDto(producto);
    }

    public async Task<ProductoDto?> UpdateAsync(int id, UpdateProductoDto dto)
    {
        var producto = await _repository.GetByIdAsync(id);
        if (producto is null) return null;
        var imagenesGenerales = producto.Imagenes.Where(i => i.ProductoVarianteId == null).ToList();
        StorageTenantContext? storageTenant = null;

        var valoresAnteriores = new
        {
            producto.Nombre,
            producto.TipoInventario,
            producto.Descripcion,
            producto.CategoriaId,
            producto.EsDestacado,
            Imagenes = imagenesGenerales.Count,
            ImagenPrincipalId = producto.ImagenPrincipal?.Id
        };

        await ValidarCategoriaAsync(dto.CategoriaId, exigirActiva: false);

        if (dto.TipoInventario.HasValue)
            ValidarTipoInventario(dto.TipoInventario.Value);

        var esServicio = producto.TipoInventario == TipoInventario.ServicioNoInventariable;
        if (dto.TipoInventario.HasValue && (dto.TipoInventario == TipoInventario.ServicioNoInventariable) != esServicio)
            throw new BusinessRuleException("No se permite convertir productos físicos en servicios ni servicios en productos físicos.");
        if (esServicio)
        {
            if (producto.EmpresaId != VerifiedCommercialTenant.Resolve(_httpContextAccessor?.HttpContext))
                throw new ForbiddenAccessException("El servicio no pertenece a la empresa autorizada.");
            if (producto.Cantidad != 0 || producto.Variantes.Any(v => !v.Eliminado))
                throw new BusinessRuleException("El servicio contiene existencias o variantes físicas y no puede editarse.");
            ValidarServicioNoInventariable(dto.Cantidad, dto.Costo, dto.Precio,
                dto.Variantes.Count, dto.MarcaId, dto.ModeloId, dto.ColorId, dto.TallaId,
                dto.Marca, dto.Modelo, dto.EsDestacado ?? producto.EsDestacado);
        }

        // Reject the entire gallery edit before changing tracked state or calling
        // storage: a database rollback cannot restore a deleted remote image.
        var aEliminar = dto.ImagenesAEliminarIds is { Count: > 0 }
            ? imagenesGenerales.Where(i => dto.ImagenesAEliminarIds.Contains(i.Id)).ToList()
            : new List<ProductoImagen>();
        // All deletion IDs must belong to this product's general gallery.
        // A mixed valid/foreign request is rejected atomically before storage IO.
        if (dto.ImagenesAEliminarIds is { Count: > 0 } &&
            dto.ImagenesAEliminarIds.Any(imagenId => imagenId <= 0 || !aEliminar.Any(i => i.Id == imagenId)))
            throw new BusinessRuleException("Una imagen indicada para eliminar no pertenece a la galería general de este producto.");

        var nuevas = dto.ImagenesNuevas ?? new List<IFormFile>();
        var restantes = imagenesGenerales.Count - aEliminar.Count;
        if (restantes + nuevas.Count > MaxImagenes)
            throw new BusinessRuleException(
                $"Un producto puede tener máximo {MaxImagenes} fotos generales ({restantes} existentes + {nuevas.Count} nuevas excede el límite).");
        ValidarImagenes(nuevas);
        if (dto.ImagenPrincipalId.HasValue &&
            (dto.ImagenPrincipalId.Value <= 0 ||
             !imagenesGenerales.Any(i => i.Id == dto.ImagenPrincipalId.Value && !aEliminar.Contains(i))))
            throw new BusinessRuleException("La imagen indicada como principal no pertenece a la galería general de este producto.");

        var nombreNormalizado = dto.Nombre.Trim();
        var descripcionNormalizada = string.IsNullOrWhiteSpace(dto.Descripcion) ? null : dto.Descripcion.Trim();

        var requestAborted = _httpContextAccessor?.HttpContext?.RequestAborted ?? default;
        if (aEliminar.Count > 0 || nuevas.Count > 0)
        {
            storageTenant = await ResolverStorageTenantAsync();
            if (producto.EmpresaId != storageTenant.EmpresaId ||
                aEliminar.Any(i => i.EmpresaId != storageTenant.EmpresaId || i.ProductoId != producto.Id))
                throw new ForbiddenAccessException("El producto o sus imágenes no pertenecen al contexto tenant verificado.");

            // Validate every persisted locator before the first upload or deletion.
            // A malformed second item must never retire the first valid image.
            foreach (var imagen in aEliminar)
            {
                requestAborted.ThrowIfCancellationRequested();
                _imageStorage.ValidateDeletion(storageTenant, imagen.Url, imagen.PublicId);
            }
        }

        // Do not retire existing remote files until every replacement upload is confirmed.
        var uploaded = nuevas.Count == 0
            ? Array.Empty<(string Url, string PublicId)>()
            : await ProductImageBatchUpload.StageAsync(_imageStorage, storageTenant!, nuevas, requestAborted);

        try
        {
            foreach (var imagen in aEliminar)
                await _imageStorage.DeleteAsync(storageTenant!, imagen.PublicId, requestAborted);
        }
        catch
        {
            // No repository save has started. Compensate only this request's
            // confirmed new uploads, never the previously persisted locators.
            if (uploaded.Count > 0)
                await ProductImageBatchUpload.CompensateAsync(_imageStorage, storageTenant!, uploaded);
            throw;
        }

        if (dto.TipoInventario.HasValue)
            producto.TipoInventario = dto.TipoInventario.Value;
        if (esServicio)
        {
            producto.Costo = dto.Costo;
            producto.Precio = dto.Precio;
            producto.UmbralStockBajo = 0;
        }
        producto.Nombre = nombreNormalizado;
        producto.Descripcion = descripcionNormalizada;
        producto.CategoriaId = dto.CategoriaId;
        if (dto.EsDestacado.HasValue)
            producto.EsDestacado = dto.EsDestacado.Value;
        producto.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        producto.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        producto.FechaActualizacion = DateTime.UtcNow;

        foreach (var imagen in aEliminar)
        {
            producto.Imagenes.Remove(imagen);
            imagenesGenerales.Remove(imagen);
        }

        var siguienteOrden = imagenesGenerales.Count == 0
            ? 0
            : imagenesGenerales.Max(i => i.Orden) + 1;
        var yaTienePrincipal = imagenesGenerales.Any(i => i.EsPrincipal);

        foreach (var (url, publicId) in uploaded)
        {
            var imagen = new ProductoImagen
            {
                ProductoVarianteId = null,
                Url = url,
                PublicId = publicId,
                Orden = siguienteOrden++,
                EsPrincipal = !yaTienePrincipal && imagenesGenerales.Count == 0,
                CreadoPorUsuarioId = _currentUser.UsuarioId,
                CreadoPorNombreUsuario = _currentUser.NombreUsuario
            };
            producto.Imagenes.Add(imagen);
            imagenesGenerales.Add(imagen);
            yaTienePrincipal = true;
        }

        if (dto.ImagenPrincipalId.HasValue)
        {
            var nuevaPrincipal = imagenesGenerales
                .FirstOrDefault(i => i.Id == dto.ImagenPrincipalId.Value);
            if (nuevaPrincipal is null)
                throw new BusinessRuleException("La imagen indicada como principal no pertenece a la galería general de este producto.");

            foreach (var imagen in imagenesGenerales)
                imagen.EsPrincipal = false;
            nuevaPrincipal.EsPrincipal = true;
        }
        else if (imagenesGenerales.Count > 0 && !imagenesGenerales.Any(i => i.EsPrincipal))
        {
            imagenesGenerales.OrderBy(i => i.Orden).First().EsPrincipal = true;
        }

        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Productos,
            AccionPermiso.Editar,
            $"Producto actualizado: {producto.Nombre}.",
            producto.Id,
            entidad: "Producto",
            valoresAnteriores: valoresAnteriores,
            valoresNuevos: new
            {
                producto.Nombre,
                producto.TipoInventario,
                producto.Descripcion,
                producto.CategoriaId,
                producto.EsDestacado,
                Imagenes = imagenesGenerales.Count,
                ImagenPrincipalId = producto.ImagenPrincipal?.Id
            });

        return await GetByIdAsync(producto.Id) ?? ProductoMapper.ToDto(producto);
    }

    public async Task<ProductoDto?> CambiarEstadoAsync(int id, bool activo)
    {
        var producto = await _repository.GetByIdAsync(id);
        if (producto is null) return null;
        if (producto.Activo == activo) return ProductoMapper.ToDto(producto);

        var estadoAnterior = producto.Activo;
        producto.Activo = activo;
        producto.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        producto.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        producto.FechaActualizacion = DateTime.UtcNow;

        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Productos,
            activo ? AccionPermiso.Activar : AccionPermiso.Desactivar,
            $"Producto {(activo ? "activado" : "desactivado")}: {producto.Nombre}.",
            producto.Id,
            entidad: "Producto",
            valoresAnteriores: new { Activo = estadoAnterior },
            valoresNuevos: new { producto.Activo });

        return ProductoMapper.ToDto(producto);
    }

    /// <summary>
    /// Obtiene la lectura de bloqueo vigente del producto antes de que las
    /// lecturas normales EF creen un snapshot REPEATABLE READ. Solo dentro de
    /// UnitOfWork.ExecuteInTransactionAsync y con marca JWT/RBAC server-side.
    /// El repositorio restringe empresa en el SQL FOR UPDATE; devolver false
    /// no revela si el ID existe en otra empresa.
    /// </summary>
    public async Task<bool> LockForDeleteAsync(int id)
    {
        var http = _httpContextAccessor?.HttpContext;
        var empresaAutorizada = VerifiedCommercialTenant.Resolve(http);
        if (http is null || empresaAutorizada is not > 0)
            throw new ForbiddenAccessException(
                "La baja de productos requiere una empresa verificada por RBAC.");
        if (id <= 0) return false;

        var producto = await _repository.GetByIdForUpdateAsync(id);
        return producto is not null && producto.EmpresaId == empresaAutorizada.Value;
    }

    public async Task<bool> DeleteAsync(int id)
    {
        // Defense in depth: an HTTP delete cannot reach persistence without the
        // server-side tenant marker set only after the Productos.EliminarLogico
        // permission gate. A spoofed X-Empresa-Id header never authorizes a write.
        // Non-HTTP internal callers preserve their existing service contract.
        var http = _httpContextAccessor?.HttpContext;
        var empresaAutorizada = VerifiedCommercialTenant.Resolve(http);
        if (http is not null && empresaAutorizada is not > 0)
            throw new ForbiddenAccessException(
                "La baja de productos requiere un tenant autorizado por RBAC.");

        var producto = await _repository.GetByIdAsync(id);
        if (producto is null) return false;

        // El marcador RBAC verificado no sustituye una comprobacion de propiedad
        // en el ultimo limite de escritura. Fallar cerrado si un repositorio,
        // configuracion EF o relacion corrupta devuelve datos de otro tenant.
        if (http is not null && producto.EmpresaId != empresaAutorizada)
            throw new ForbiddenAccessException(
                "El producto no pertenece a la empresa autorizada.");

        // La baja logica no puede ocultar inventario fisico de otro agregado.
        var variantesVigentes = producto.Variantes.Where(v => !v.Eliminado).ToList();
        if (variantesVigentes.Any(v => v.EmpresaId != producto.EmpresaId))
            throw new ForbiddenAccessException(
                "El producto contiene variantes de otra empresa.");
        if (variantesVigentes.Any(v => v.Cantidad != 0))
            throw new BusinessRuleException(
                "No se puede eliminar un producto con existencias en sus variantes. Ajusta el inventario antes de eliminarlo.");

        var valoresAnteriores = new
        {
            producto.Nombre,
            producto.Marca,
            producto.Modelo,
            producto.Activo,
            producto.Eliminado,
            ImagenesGenerales = producto.Imagenes.Count(i => i.ProductoVarianteId == null),
            ImagenesVariantes = producto.Imagenes.Count(i => i.ProductoVarianteId != null)
        };

        producto.Activo = false;
        producto.Eliminado = true;
        var fechaBaja = DateTime.UtcNow;
        producto.FechaEliminacion = fechaBaja;
        producto.EliminadoPorUsuarioId = _currentUser.UsuarioId;
        producto.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
        producto.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
        producto.FechaActualizacion = fechaBaja;

        // El DbContext y UnitOfWork de DELETE persisten todas las bajas
        // junto con la auditoria estricta o revierten la transaccion completa.
        foreach (var variante in variantesVigentes)
        {
            variante.Activo = false;
            variante.Eliminado = true;
            variante.FechaEliminacion = fechaBaja;
            variante.EliminadoPorUsuarioId = _currentUser.UsuarioId;
            variante.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
            variante.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
            variante.FechaActualizacion = fechaBaja;
        }

        var guardado = await _repository.SaveChangesAsync();
        if (guardado)
        {
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Productos,
                AccionPermiso.EliminarLogico,
                $"Producto eliminado lógicamente: {producto.Nombre}.",
                id,
                entidad: "Producto",
                valoresAnteriores: valoresAnteriores,
                valoresNuevos: new
                {
                    producto.Activo,
                    producto.Eliminado,
                    producto.FechaEliminacion,
                    VariantesEliminadasLogicamente = variantesVigentes.Count
                });
        }

        return guardado;
    }

    private Task<StorageTenantContext> ResolverStorageTenantAsync() =>
        StorageTenantContextResolver.ResolverRequeridoAsync(
            _httpContextAccessor,
            _usuarioScopeService,
            _httpContextAccessor?.HttpContext?.RequestAborted ?? default);

    private async Task ValidarCategoriaAsync(int? categoriaId, bool exigirActiva)
    {
        if (!categoriaId.HasValue) return;
        var categoria = await _categoriaRepository.GetByIdAsync(categoriaId.Value);
        if (categoria is null)
            throw new BusinessRuleException("La categoría seleccionada no existe.");
        if (exigirActiva && !categoria.Activa)
            throw new BusinessRuleException("La categoría seleccionada está inactiva.");
    }

    private async Task ValidarCatalogosAsync(int? colorId, int? tallaId, int? marcaId, int? modeloId)
    {
        if (_catalogoService is not null)
            await _catalogoService.ValidarSeleccionProductoAsync(colorId, tallaId, marcaId, modeloId);
    }

    private async Task<(string Marca, string Modelo)> ResolverMarcaModeloAsync(
        int? marcaId,
        int? modeloId,
        string? marcaLegada,
        string? modeloLegado)
    {
        var marca = marcaLegada?.Trim() ?? string.Empty;
        var modelo = modeloLegado?.Trim() ?? string.Empty;

        if (_catalogoService is not null && marcaId.HasValue)
        {
            var catalogoMarca = await _catalogoService.GetByIdAsync(TipoCatalogoProducto.Marca, marcaId.Value);
            if (catalogoMarca is not null) marca = catalogoMarca.Nombre;
        }

        if (_catalogoService is not null && modeloId.HasValue)
        {
            var catalogoModelo = await _catalogoService.GetByIdAsync(TipoCatalogoProducto.Modelo, modeloId.Value);
            if (catalogoModelo is not null) modelo = catalogoModelo.Nombre;
        }

        return (marca, modelo);
    }

    private static void ValidarTipoInventario(TipoInventario tipoInventario)
    {
        if (tipoInventario is not (TipoInventario.MercaderiaVenta or TipoInventario.InsumoAdministrativo or TipoInventario.ServicioNoInventariable))
            throw new BusinessRuleException("El tipo de inventario indicado no es válido.");
    }

    private void ValidarServicioNoInventariable(int cantidad, decimal costo, decimal precio, int variantes,
        int? marcaId, int? modeloId, int? colorId, int? tallaId, string? marca, string? modelo, bool destacado)
    {
        if (VerifiedCommercialTenant.Resolve(_httpContextAccessor?.HttpContext) is not > 0)
            throw new ForbiddenAccessException("El catálogo de servicios requiere una empresa verificada por RBAC.");
        if (cantidad != 0 || variantes != 0 || marcaId.HasValue || modeloId.HasValue ||
            colorId.HasValue || tallaId.HasValue || !string.IsNullOrWhiteSpace(marca) ||
            !string.IsNullOrWhiteSpace(modelo) || destacado)
            throw new BusinessRuleException("Un servicio no inventariable no admite existencias, variantes, dimensiones físicas ni destacados.");
        const decimal maximo = 9999999999999999.99m;
        if (costo < 0 || costo > maximo || precio <= 0 || precio > maximo ||
            decimal.Round(costo, 2) != costo || decimal.Round(precio, 2) != precio)
            throw new BusinessRuleException("El servicio requiere costo no negativo y precio positivo con hasta dos decimales.");
    }

    private static void ValidarImagenes(IEnumerable<IFormFile> imagenes)
    {
        if (imagenes.Any(imagen => !ImagenValidationHelper.EsImagenValida(imagen)))
            throw new BusinessRuleException("Solo se permiten imágenes JPG, PNG o WebP de hasta 5 MB.");
    }
}
