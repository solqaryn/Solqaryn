using Solqaryn.Application.Exceptions;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Enums.Bancos;

namespace Solqaryn.Application.Services;

public class ConciliacionBancariaService : IConciliacionBancariaService
{
    private readonly IConciliacionBancariaRepository _conciliacionRepo;
    private readonly IMovimientoFinancieroRepository _movimientoFinancieroRepo;
    private readonly IOperacionBancariaService _operacionBancariaService;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAuditoriaService? _auditoriaService;

    public ConciliacionBancariaService(
        IConciliacionBancariaRepository conciliacionRepo,
        IMovimientoFinancieroRepository movimientoFinancieroRepo,
        IOperacionBancariaService operacionBancariaService,
        IUnitOfWork unitOfWork,
        IAuditoriaService? auditoriaService = null)
    {
        _conciliacionRepo = conciliacionRepo;
        _movimientoFinancieroRepo = movimientoFinancieroRepo;
        _operacionBancariaService = operacionBancariaService;
        _unitOfWork = unitOfWork;
        _auditoriaService = auditoriaService;
    }

    public async Task<ConciliacionBancariaResumenDto> AbrirPeriodoAsync(
        AbrirPeriodoConciliacionRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        static bool Valido(decimal m) => m>=0 && m<=9999999999999999.99m && decimal.Round(m,2)==m;
        if (usuarioId<=0 || request.CuentaBancariaId<=0 || request.Mes is <1 or >12 ||
            request.Anio is <2000 or >9998 || request.SaldoInicialBanco is not decimal inicial ||
            request.SaldoFinalBanco is not decimal final || !Valido(inicial) || !Valido(final))
            throw new BusinessRuleException("Indique una cuenta activa, período y saldos del extracto válidos.");
        var inicio=new DateTime(request.Anio,request.Mes,1,0,0,0,DateTimeKind.Utc);
        var fin=inicio.AddMonths(1).AddDays(-1);
        static ConciliacionBancariaResumenDto Resumen(ConciliacionBancaria c) => new()
        {
            Id=c.Id, CuentaBancariaId=c.CuentaBancariaId, Estado=c.Estado.ToString(), FechaInicio=c.FechaInicio,
            FechaFin=c.FechaFin, SaldoInicialBanco=c.SaldoInicialBanco, SaldoFinalBanco=c.SaldoFinalBanco,
            SaldoConciliado=c.SaldoConciliado,Diferencia=c.Diferencia
        };
        ConciliacionBancariaResumenDto? resultado=null;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            if (!await _conciliacionRepo.BloquearCuentaActivaParaAperturaAsync(request.CuentaBancariaId,cancellationToken))
                throw new BusinessRuleException("La cuenta activa no está disponible en la empresa autorizada.");
            var activa=await _conciliacionRepo.GetActivaByCuentaAsync(request.CuentaBancariaId,cancellationToken);
            if (activa is not null)
            {
                if (activa.FechaInicio==inicio && activa.FechaFin==fin &&
                    activa.SaldoInicialBanco==inicial && activa.SaldoFinalBanco==final)
                {
                    resultado=Resumen(activa);
                    return;
                }
                throw new BusinessRuleException("Ya existe una conciliación activa con otro período o saldos.");
            }
            if (await _conciliacionRepo.GetByPeriodoAsync(request.CuentaBancariaId,request.Mes,request.Anio,cancellationToken) is not null)
                throw new BusinessRuleException("El período ya tiene historial. Use la reapertura autorizada cuando corresponda.");
            var creada=new ConciliacionBancaria(request.CuentaBancariaId,inicio,fin,inicial,final);
            await _conciliacionRepo.AddAsync(creada,cancellationToken);
            await _conciliacionRepo.SaveChangesAsync(cancellationToken);
            if (_auditoriaService is null)
                throw new InvalidOperationException("La apertura del período requiere auditoría.");
            await _auditoriaService.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                "Apertura de período de conciliación bancaria.",creada.Id,"ConciliacionBancaria",
                valoresNuevos:new {request.CuentaBancariaId,request.Mes,request.Anio,UsuarioId=usuarioId});
            resultado=Resumen(creada);
        });
        return resultado ?? throw new InvalidOperationException("No se pudo recuperar el período confirmado.");
    }

    public async Task<ImportarEstadoCuentaResponseDto> ImportarEstadoCuentaAsync(ImportarEstadoCuentaRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.CuentaBancariaId <= 0 || usuarioId <= 0 || request.Movimientos is null)
            throw new BusinessRuleException("Indique una cuenta autorizada y un extracto válido.");
        // Límite explícito del lote; los extractos mayores se procesan en lotes
        // conservando la idempotencia por movimiento externo.
        var filas = request.Movimientos.Take(5001).ToList();
        if (filas.Count is <1 or >5000)
        {
            // Aun un lote rechazado debe dejar auditoría de intento, sin
            // consultar ni modificar una cuenta ni exponer filas privadas.
            await RegistrarAuditoriaAsync(AccionPermiso.Importar,
                "Importación de estado de cuenta para conciliación bancaria.",
                request.CuentaBancariaId,
                new { request.CuentaBancariaId, UsuarioId = usuarioId, TotalMovimientos = filas.Count,
                    MovimientosImportados = 0, MovimientosDuplicadosIgnorados = 0 },
                "Fallo", ErrorAuditoria(1));
            return new ImportarEstadoCuentaResponseDto
            {
                CuentaBancariaId = request.CuentaBancariaId,
                Errores = new[] { "El extracto debe contener de 1 a 5000 movimientos." }
            };
        }

        var errores = new List<string>();
        int importados = 0;
        int ignorados = 0;

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            // UnitOfWork puede repetir la transacción completa por deadlock.
            // El resultado cuenta únicamente el intento confirmado.
            errores.Clear();
            importados = ignorados = 0;
            var conciliacion = await _conciliacionRepo.GetActivaByCuentaAsync(request.CuentaBancariaId, cancellationToken);
            if (conciliacion == null)
            {
                errores.Add("No hay una conciliación activa en Borrador o EnProceso para esta cuenta.");
                return;
            }

            if (conciliacion.Estado != EstadoConciliacionBancaria.Borrador && conciliacion.Estado != EstadoConciliacionBancaria.EnProceso)
            {
                errores.Add("La conciliación debe estar en Borrador o EnProceso para importar movimientos.");
                return;
            }

            // El importador legacy puede omitir la moneda; una fuente externa
            // debe declararla y el servidor nunca realiza conversiones implícitas.
            if(conciliacion.CuentaBancaria?.MonedaBaseAltaEspecificacionId is not null&&request.MonedaExtracto is null)
            {
                errores.Add("La cuenta secundaria exige declarar la moneda nativa del extracto.");
                return;
            }
            if (request.MonedaExtracto is not null)
            {
                var moneda = request.MonedaExtracto.Trim().ToUpperInvariant();
                if (moneda.Length != 3 || moneda.Any(c => c is < 'A' or > 'Z') ||
                    conciliacion.CuentaBancaria is null ||
                    !string.Equals(conciliacion.CuentaBancaria.Moneda, moneda, StringComparison.Ordinal))
                {
                    errores.Add("La moneda del extracto no coincide con la cuenta autorizada.");
                    return;
                }
            }

            var validos = new List<(int Fila, MovimientoEstadoCuenta Movimiento)>();
            for (int i = 0; i < filas.Count; i++)
            {
                var dto = filas[i];
                if (dto is null || string.IsNullOrWhiteSpace(dto.IdentificadorExternoTransaccion) ||
                    dto.IdentificadorExternoTransaccion.Trim().Length > 100 ||
                    dto.IdentificadorExternoTransaccion.Any(char.IsControl) ||
                    string.IsNullOrWhiteSpace(dto.Descripcion) || dto.Descripcion.Trim().Length > 250 ||
                    (dto.ReferenciaExterna?.Trim().Length ?? 0) > 100 ||
                    dto.Monto == 0m || dto.Monto < -9999999999999999.99m ||
                    dto.Monto > 9999999999999999.99m || decimal.Round(dto.Monto, 2) != dto.Monto ||
                    dto.FechaOperacion.Date < conciliacion.FechaInicio.Date ||
                    dto.FechaOperacion.Date > conciliacion.FechaFin.Date)
                {
                    errores.Add($"Fila {i + 1}: identificador, fecha, descripción, referencia o importe no válidos para el período.");
                    continue;
                }
                var tipo = dto.Monto > 0 ? TipoMovimientoEstadoCuenta.Credito : TipoMovimientoEstadoCuenta.Debito;
                var fecha = new DateTime(TicksPersistibles(dto.FechaOperacion), dto.FechaOperacion.Kind);
                validos.Add((i+1, new MovimientoEstadoCuenta(dto.IdentificadorExternoTransaccion.Trim(),
                    fecha, dto.Descripcion, dto.ReferenciaExterna ?? string.Empty, tipo, Math.Abs(dto.Monto))));
            }

            // La comparación insensible a mayúsculas detecta colisiones comunes
            // del índice MySQL; solo coincidencia de contenido exacto es replay.
            // Si un lote contiene la misma identidad con datos diferentes, no
            // elegir arbitrariamente la primera fila ni modificar históricos.
            var previos = conciliacion.Movimientos.ToLookup(m => m.IdempotencyKey.Trim(), StringComparer.OrdinalIgnoreCase);
            foreach (var grupo in validos.GroupBy(x => x.Movimiento.IdempotencyKey, StringComparer.OrdinalIgnoreCase))
            {
                var primero = grupo.First();
                if (grupo.Any(x => !MismoMovimientoExterno(primero.Movimiento, x.Movimiento)))
                {
                    errores.Add($"Fila {primero.Fila}: identidad repetida con contenido distinto dentro del extracto.");
                    continue;
                }
                var existentes = previos[grupo.Key].ToList();
                if (existentes.Count > 0)
                {
                    if (existentes.Count == 1 && MismoMovimientoExterno(existentes[0], primero.Movimiento))
                        ignorados += grupo.Count();
                    else
                        errores.Add($"Fila {primero.Fila}: conflicto con el movimiento previamente importado; requiere conciliación.");
                    continue;
                }
                try
                {
                    conciliacion.AgregarMovimiento(primero.Movimiento);
                    importados++;
                    ignorados += grupo.Count() - 1;
                }
                catch (InvalidOperationException)
                {
                    // No publicar referencias privadas ni texto del proveedor.
                    errores.Add($"Fila {primero.Fila}: no se pudo agregar el movimiento al período.");
                }
            }

            if (importados > 0)
            {
                _conciliacionRepo.Update(conciliacion);
                await _conciliacionRepo.SaveChangesAsync(cancellationToken);
            }
        });

        await RegistrarAuditoriaAsync(
            AccionPermiso.Importar,
            "Importación de estado de cuenta para conciliación bancaria.",
            request.CuentaBancariaId,
            new
            {
                request.CuentaBancariaId,
                UsuarioId = usuarioId,
                TotalMovimientos = filas.Count,
                MovimientosImportados = importados,
                MovimientosDuplicadosIgnorados = ignorados
            },
            ResultadoAuditoria(errores.Count, importados),
            ErrorAuditoria(errores.Count));

        return new ImportarEstadoCuentaResponseDto
        {
            CuentaBancariaId = request.CuentaBancariaId,
            MovimientosImportados = importados,
            MovimientosDuplicadosIgnorados = ignorados,
            Errores = errores
        };
    }

    // MySQL datetime(6) conserva microsegundos, no ticks submicrosegundo.
    private static long TicksPersistibles(DateTime fecha) => fecha.Ticks - fecha.Ticks % 10;

    private static bool MismoMovimientoExterno(MovimientoEstadoCuenta a, MovimientoEstadoCuenta b) =>
        string.Equals(a.IdempotencyKey.Trim(), b.IdempotencyKey.Trim(), StringComparison.Ordinal) &&
        TicksPersistibles(a.FechaMovimiento) == TicksPersistibles(b.FechaMovimiento) &&
        string.Equals(a.Concepto, b.Concepto, StringComparison.Ordinal) &&
        string.Equals(a.Referencia, b.Referencia, StringComparison.Ordinal) &&
        a.Tipo == b.Tipo && a.Monto == b.Monto;

    public async Task<ConciliarMovimientosResponseDto> ConciliarMovimientosAsync(ConciliarMovimientosRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        var errores = new List<string>();
        int exitosos = 0;

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var conciliacion = await _conciliacionRepo.GetActivaByCuentaAsync(request.CuentaBancariaId, cancellationToken);
            if (conciliacion == null)
            {
                errores.Add("No se encontró una conciliación activa.");
                return;
            }

            if (conciliacion.Estado == EstadoConciliacionBancaria.Borrador)
            {
                conciliacion.MarcarComoEnProceso();
            }

            foreach (var matchDto in request.Matches)
            {
                var movimientoBancario = conciliacion.Movimientos.FirstOrDefault(m => m.IdempotencyKey == matchDto.IdentificadorExternoTransaccion);
                if (movimientoBancario == null)
                {
                    errores.Add($"Movimiento bancario con key {matchDto.IdentificadorExternoTransaccion} no encontrado.");
                    continue;
                }

                var movimientoFinanciero = await _movimientoFinancieroRepo.GetByIdAsync(matchDto.MovimientoInternoId);
                if (movimientoFinanciero == null)
                {
                    errores.Add($"Movimiento financiero con ID {matchDto.MovimientoInternoId} no encontrado.");
                    continue;
                }

                if(conciliacion.CuentaBancaria?.MonedaBaseAltaEspecificacionId is not null &&
                    (movimientoFinanciero.ModuloOrigen!="Bancos"||movimientoFinanciero.LiquidacionMonetariaId is not >0||
                     movimientoFinanciero.MontoCuenta is not >0))
                {
                    errores.Add("La cuenta secundaria requiere un movimiento con importe nativo acreditado.");
                    continue;
                }

                if (movimientoFinanciero.ModuloOrigen == "Bancos"
                    && movimientoFinanciero.Tipo is (TipoMovimientoFinanciero.Ingreso or TipoMovimientoFinanciero.Egreso))
                {
                    var tipoEsperado = movimientoBancario.Tipo == TipoMovimientoEstadoCuenta.Credito
                        ? TipoMovimientoFinanciero.Ingreso : TipoMovimientoFinanciero.Egreso;
                    if (!await _movimientoFinancieroRepo.EsMovimientoBancarioConciliableAsync(
                            movimientoFinanciero.Id, request.CuentaBancariaId, tipoEsperado))
                    {
                        errores.Add($"El movimiento bancario {movimientoFinanciero.Id} no pertenece a la cuenta, no corresponde al tipo o ya fue conciliado.");
                        continue;
                    }
                }

                if (movimientoFinanciero is { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,
                    Categoria: CategoriaMovimientoFinanciero.Venta } &&
                    !await _movimientoFinancieroRepo.EsIngresoVentaConciliableAsync(movimientoFinanciero.Id))
                {
                    errores.Add($"El ingreso de venta {movimientoFinanciero.Id} debe estar pagado y vigente para conciliarlo.");
                    continue;
                }

                try
                {
                    var importeCuenta=movimientoFinanciero.MontoCuenta??movimientoFinanciero.Monto;
                    movimientoBancario.AgregarMatch(movimientoFinanciero.Id, importeCuenta, TipoMatchConciliacion.Manual);
                    exitosos++;
                }
                catch (Exception ex)
                {
                    errores.Add($"Error en match {matchDto.IdentificadorExternoTransaccion}: {ex.Message}");
                }
            }

            _conciliacionRepo.Update(conciliacion);
            await _conciliacionRepo.SaveChangesAsync(cancellationToken);
        });

        await RegistrarAuditoriaAsync(
            AccionPermiso.Crear,
            "Registro de coincidencias de conciliación bancaria.",
            request.CuentaBancariaId,
            new
            {
                request.CuentaBancariaId,
                UsuarioId = usuarioId,
                TotalMatches = request.Matches.Count(),
                MatchesExitosos = exitosos
            },
            ResultadoAuditoria(errores.Count, exitosos),
            ErrorAuditoria(errores.Count));

        return new ConciliarMovimientosResponseDto
        {
            MatchesExitosos = exitosos,
            Errores = errores
        };
    }

    public async Task<SolicitarAjusteResponseDto> SolicitarAjusteAsync(SolicitarAjusteRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        var errores = new List<string>();
        int ajustes = 0;

        foreach (var dif in request.Diferencias)
        {
            try
            {
                var operacionDto = new ConciliacionBancariaDto
                {
                    CuentaId = request.CuentaBancariaId,
                    Monto = Math.Abs(dif.DiferenciaMonto),
                    Referencia = dif.Motivo,
                    IdempotencyKey = $"{request.IdempotencyKey}-{dif.IdentificadorExternoTransaccion}"
                };
                await _operacionBancariaService.RegistrarConciliacionAsync(operacionDto, usuarioId);
                ajustes++;
            }
            catch (Exception ex)
            {
                errores.Add($"Error al solicitar ajuste para {dif.IdentificadorExternoTransaccion}: {ex.Message}");
            }
        }

        await RegistrarAuditoriaAsync(
            AccionPermiso.Crear,
            "Solicitud de ajustes de conciliación bancaria.",
            request.CuentaBancariaId,
            new
            {
                request.CuentaBancariaId,
                UsuarioId = usuarioId,
                TotalDiferencias = request.Diferencias.Count(),
                AjustesSolicitados = ajustes
            },
            ResultadoAuditoria(errores.Count, ajustes),
            ErrorAuditoria(errores.Count));

        return new SolicitarAjusteResponseDto
        {
            AjustesSolicitados = ajustes,
            Errores = errores
        };
    }

    public async Task<CerrarPeriodoConciliacionResponseDto> CerrarPeriodoAsync(CerrarPeriodoConciliacionRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        bool exitoso = false;
        string mensaje = string.Empty;
        var diferencias = new List<string>();

        try
        {
            await _unitOfWork.ExecuteInTransactionAsync(async () =>
            {
                var conciliacion = await _conciliacionRepo.GetActivaByCuentaAsync(request.CuentaBancariaId, cancellationToken);
                if (conciliacion == null)
                {
                    mensaje = "No se encontró conciliación activa para cerrar.";
                    return;
                }

                if (conciliacion.FechaInicio.Month != request.Mes || conciliacion.FechaInicio.Year != request.Anio)
                {
                    mensaje = "El periodo de la conciliación activa no coincide con el solicitado.";
                    return;
                }

                if (conciliacion.SaldoFinalBanco != request.SaldoFinalEstadoCuenta)
                {
                    mensaje = "El saldo final proporcionado no coincide con el de la conciliación.";
                    return;
                }

                var movimientosPendientes = conciliacion.Movimientos.Where(m => m.Estado == EstadoMovimientoEstadoCuenta.Pendiente || m.Estado == EstadoMovimientoEstadoCuenta.Parcial).ToList();
                if (movimientosPendientes.Any())
                {
                    mensaje = "Existen movimientos pendientes o parciales.";
                    diferencias.AddRange(movimientosPendientes.Select(m => m.IdempotencyKey));
                    return;
                }

                conciliacion.Completar();
                _conciliacionRepo.Update(conciliacion);
                await _conciliacionRepo.SaveChangesAsync(cancellationToken);

                if (_auditoriaService is not null)
                {
                    await _auditoriaService.RegistrarEstrictoAsync(
                        ModuloSistema.Finanzas,
                        AccionPermiso.Cerrar,
                        "Cierre de periodo de conciliación bancaria.",
                        conciliacion.Id,
                        "ConciliacionBancaria",
                        valoresNuevos: new
                        {
                            request.CuentaBancariaId,
                            UsuarioId = usuarioId,
                            request.Mes,
                            request.Anio,
                            request.SaldoFinalEstadoCuenta
                        });
                }

                exitoso = true;
                mensaje = "Conciliación cerrada exitosamente.";
            });
        }
        catch (Exception ex)
        {
            exitoso = false;
            mensaje = ex.Message;
        }

        if (!exitoso)
        {
            await RegistrarAuditoriaAsync(
                AccionPermiso.Cerrar,
                "Intento de cierre de periodo de conciliación bancaria.",
                request.CuentaBancariaId,
                new { request.CuentaBancariaId, UsuarioId = usuarioId, request.Mes, request.Anio },
                "Fallo",
                string.IsNullOrWhiteSpace(mensaje) ? "Cierre no completado." : mensaje);
        }

        return new CerrarPeriodoConciliacionResponseDto
        {
            Exitoso = exitoso,
            Mensaje = mensaje,
            DiferenciasPendientes = diferencias
        };
    }

    public async Task<ReabrirPeriodoConciliacionResponseDto> ReabrirPeriodoAsync(ReabrirPeriodoConciliacionRequestDto request, int usuarioId, CancellationToken cancellationToken = default)
    {
        bool exitoso = false;
        string mensaje = string.Empty;

        try
        {
            await _unitOfWork.ExecuteInTransactionAsync(async () =>
            {
                var conciliacion = await _conciliacionRepo.GetByPeriodoAsync(request.CuentaBancariaId, request.Mes, request.Anio, cancellationToken);
                if (conciliacion == null)
                {
                    mensaje = "No se encontró la conciliación para el periodo especificado.";
                    return;
                }

                if (await _conciliacionRepo.GetActivaByCuentaAsync(request.CuentaBancariaId, cancellationToken) is not null)
                    throw new InvalidOperationException("La cuenta ya tiene una conciliación activa.");

                var nuevaConciliacion = conciliacion.ReabrirComoBorrador(request.MotivoReapertura);

                _conciliacionRepo.Update(conciliacion);
                await _conciliacionRepo.AddAsync(nuevaConciliacion, cancellationToken);
                await _conciliacionRepo.SaveChangesAsync(cancellationToken);

                if (_auditoriaService is not null)
                {
                    await _auditoriaService.RegistrarEstrictoAsync(
                        ModuloSistema.Finanzas,
                        AccionPermiso.Reabrir,
                        "Reapertura de periodo de conciliación bancaria.",
                        conciliacion.Id,
                        "ConciliacionBancaria",
                        valoresNuevos: new
                        {
                            request.CuentaBancariaId,
                            UsuarioId = usuarioId,
                            request.Mes,
                            request.Anio,
                            NuevaConciliacionId = nuevaConciliacion.Id
                        },
                        motivo: request.MotivoReapertura);
                }

                exitoso = true;
                mensaje = "Conciliación reabierta exitosamente (nueva versión en borrador creada).";
            });
        }
        catch (Exception ex)
        {
            exitoso = false;
            mensaje = ex.Message;
        }

        if (!exitoso)
        {
            await RegistrarAuditoriaAsync(
                AccionPermiso.Reabrir,
                "Intento de reapertura de periodo de conciliación bancaria.",
                request.CuentaBancariaId,
                new { request.CuentaBancariaId, UsuarioId = usuarioId, request.Mes, request.Anio },
                "Fallo",
                string.IsNullOrWhiteSpace(mensaje) ? "Reapertura no completada." : mensaje,
                request.MotivoReapertura);
        }

        return new ReabrirPeriodoConciliacionResponseDto
        {
            Exitoso = exitoso,
            Mensaje = mensaje
        };
    }

    public async Task<ConciliacionBancariaPageDto> GetConciliacionesAsync(ConciliacionBancariaFilterDto filter, CancellationToken cancellationToken = default)
    {
        var result = await _conciliacionRepo.GetPagedAsync(
            filter.CuentaBancariaId,
            filter.Estado,
            filter.Mes,
            filter.Anio,
            filter.PageNumber,
            filter.PageSize,
            cancellationToken);

        var dtos = result.Items.Select(c => new ConciliacionBancariaResumenDto
        {
            Id = c.Id,
            CuentaBancariaId = c.CuentaBancariaId,
            Estado = c.Estado.ToString(),
            FechaInicio = c.FechaInicio,
            FechaFin = c.FechaFin,
            SaldoInicialBanco = c.SaldoInicialBanco,
            SaldoFinalBanco = c.SaldoFinalBanco,
            SaldoConciliado = c.SaldoConciliado,
            Diferencia = c.Diferencia
        });

        return new ConciliacionBancariaPageDto
        {
            TotalRecords = result.TotalCount,
            PageNumber = filter.PageNumber,
            PageSize = filter.PageSize,
            Items = dtos
        };
    }

    private Task RegistrarAuditoriaAsync(
        AccionPermiso accion,
        string descripcion,
        int referenciaId,
        object valoresNuevos,
        string resultado,
        string? error = null,
        string? motivo = null)
    {
        if (_auditoriaService is null)
            return Task.CompletedTask;

        return _auditoriaService.RegistrarAsync(
            ModuloSistema.Finanzas,
            accion,
            descripcion,
            referenciaId,
            "ConciliacionBancaria",
            valoresNuevos: valoresNuevos,
            motivo: motivo,
            resultado: resultado,
            error: error);
    }

    private static string ResultadoAuditoria(int cantidadErrores, int exitosos) =>
        cantidadErrores == 0 ? "Exito" : exitosos > 0 ? "Parcial" : "Fallo";

    private static string? ErrorAuditoria(int cantidadErrores) =>
        cantidadErrores == 0 ? null : $"{cantidadErrores} incidencia(s) durante la operación.";
}
