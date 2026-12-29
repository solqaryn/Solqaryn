using System.Data;
using System.Data.Common;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Proyecciones privadas sobre el contrato SQL del patrimonio. Sin escritura ni lectura de binarios.</summary>
internal sealed class HistorialComercialPatrimonio(AppDbContext db)
{
    private void Autorizar(int empresa)
    {
        if (empresa <= 0 || db.AuthorizedEmpresaId != empresa)
            throw new ForbiddenAccessException("El historial patrimonial requiere un contexto empresarial autorizado.");
    }

    private async Task<List<T>> Leer<T>(string sql, Func<DbDataReader, T> map, CancellationToken ct,
        params (string Nombre, object Valor)[] parametros)
    {
        var conn = db.Database.GetDbConnection();
        var propio = conn.State != ConnectionState.Open;
        if (propio) await conn.OpenAsync(ct);
        try
        {
            await using var cmd = conn.CreateCommand();
            cmd.CommandText = sql;
            if (db.Database.CurrentTransaction is { } tx) cmd.Transaction = tx.GetDbTransaction();
            foreach (var (nombre, valor) in parametros)
            {
                var parametro = cmd.CreateParameter();
                parametro.ParameterName = nombre;
                parametro.Value = valor;
                cmd.Parameters.Add(parametro);
            }
            await using var lector = await cmd.ExecuteReaderAsync(ct);
            var filas = new List<T>();
            while (await lector.ReadAsync(ct)) filas.Add(map(lector));
            return filas;
        }
        finally { if (propio) await conn.CloseAsync(); }
    }

    public async Task<bool> ExisteAsync(int empresa, int id, CancellationToken ct)
    {
        Autorizar(empresa);
        return id > 0 && (await Leer(
            "SELECT Id FROM ActivosFijos WHERE EmpresaId=@e AND Id=@id",
            r => r.GetInt32(0), ct, ("@e", empresa), ("@id", id))).Count == 1;
    }

    private const string Eventos = """
        SELECT CAST(v.Id AS CHAR) Clave, v.Id Orden, v.Fecha Fecha, NULL Referencia,
          CASE v.Tipo WHEN 1 THEN 'Asignación' WHEN 2 THEN 'Traslado' WHEN 3 THEN 'Inspección'
          WHEN 4 THEN 'Garantía' WHEN 5 THEN 'Apertura de reparación' WHEN 6 THEN 'Cierre de reparación'
          WHEN 7 THEN 'Mantenimiento programado' WHEN 8 THEN 'Apertura de mantenimiento'
          WHEN 9 THEN 'Cierre de mantenimiento' WHEN 10 THEN 'Disposición' ELSE 'Estado no reconocido' END Estado,
          NULL DocumentoId, v.Costo Importe, v.Moneda Moneda, d.Id ClaveDocumento
        FROM ActivosFijosEventos v
        JOIN ActivosFijos a ON a.EmpresaId=v.EmpresaId AND a.Id=v.ActivoFijoId
        LEFT JOIN ActivosFijosDocumentos d ON d.EmpresaId=v.EmpresaId AND d.ActivoFijoId=v.ActivoFijoId AND d.Id=v.DocumentoId AND d.Estado=1
        WHERE a.EmpresaId=@e AND a.Id=@id
        """;

    // La selección de SQL es cerrada. Los parámetros de empresa, activo, fechas y página
    // no participan en la composición de identificadores, predicados ni orden dinámico.
    public async Task<HistorialComercialPagina> ConsultarAsync(int empresa, int id, string fuente,
        int pagina, int tamano, DateOnly? desde, DateOnly? hasta, CancellationToken ct)
    {
        Autorizar(empresa);
        var origen = fuente switch
        {
            "eventos-activo" => Eventos,
            "mantenimiento-activo" => Eventos + " AND v.Tipo IN (5,6,7,8,9)",
            "compra-activo" => """
                SELECT CAST(c.Id AS CHAR) Clave,c.Id Orden,c.Fecha Fecha,c.NumeroCompra Referencia,
                  c.Estado Estado,c.Id DocumentoId,NULL Importe,NULL Moneda,NULL ClaveDocumento
                FROM ActivosFijos a
                JOIN Compras c ON c.EmpresaId=a.EmpresaId AND c.Id=a.CompraId
                WHERE a.EmpresaId=@e AND a.Id=@id AND c.Eliminado=0
                """,
            "eventos-contables-activo" => """
                SELECT CAST(v.Id AS CHAR) Clave,v.Id Orden,v.Fecha Fecha,NULL Referencia,
                  CASE v.Tipo WHEN 1 THEN 'Depreciación' WHEN 2 THEN 'Disposición' WHEN 3 THEN 'Reversión' ELSE 'Estado no reconocido' END Estado,
                  s.Id DocumentoId,v.Importe Importe,a.Moneda Moneda,NULL ClaveDocumento
                FROM ActivosFijosContabilidadEventos v
                JOIN ActivosFijos a ON a.EmpresaId=v.EmpresaId AND a.Id=v.ActivoFijoId
                LEFT JOIN AsientosContables s ON s.EmpresaId=v.EmpresaId AND s.Id=v.AsientoId
                WHERE a.EmpresaId=@e AND a.Id=@id AND (v.AsientoId IS NULL OR s.Id IS NOT NULL)
                """,
            "asientos-activo" => """
                SELECT CAST(s.Id AS CHAR) Clave,s.Id Orden,s.Fecha Fecha,s.Numero Referencia,
                  'Asiento registrado' Estado,s.Id DocumentoId,NULL Importe,NULL Moneda,NULL ClaveDocumento
                FROM AsientosContables s WHERE s.EmpresaId=@e AND
                  (EXISTS(SELECT 1 FROM ActivosFijosContabilidad x JOIN ActivosFijos a
                    ON a.EmpresaId=x.EmpresaId AND a.Id=x.ActivoFijoId
                    WHERE a.EmpresaId=s.EmpresaId AND a.Id=@id AND x.AsientoAdquisicionId=s.Id)
                  OR EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos x JOIN ActivosFijos a
                    ON a.EmpresaId=x.EmpresaId AND a.Id=x.ActivoFijoId
                    WHERE a.EmpresaId=s.EmpresaId AND a.Id=@id AND x.AsientoId=s.Id))
                """,
            "evidencias-activo" => """
                SELECT d.Id Clave,d.Id Orden,d.FechaCreacion Fecha,
                  CASE d.Tipo WHEN 1 THEN 'Adquisición' WHEN 2 THEN 'Título o registro'
                  WHEN 3 THEN 'Garantía' WHEN 4 THEN 'Manual técnico' WHEN 5 THEN 'Otro documento' ELSE 'Evidencia' END Referencia,
                  CASE d.Estado WHEN 1 THEN 'Disponible' WHEN 2 THEN 'Retiro pendiente' WHEN 3 THEN 'Retirada' ELSE 'Estado no reconocido' END Estado,
                  NULL DocumentoId,NULL Importe,NULL Moneda,CASE WHEN d.Estado=1 THEN d.Id ELSE NULL END ClaveDocumento
                FROM ActivosFijosDocumentos d
                JOIN ActivosFijos a ON a.EmpresaId=d.EmpresaId AND a.Id=d.ActivoFijoId
                WHERE a.EmpresaId=@e AND a.Id=@id AND d.Estado IN (1,2,3)
                """,
            _ => throw new BusinessRuleException("Fuente patrimonial no permitida.")
        };
        var parametros = new List<(string Nombre, object Valor)> { ("@e", empresa), ("@id", id),
            ("@n", tamano + 1), ("@o", (pagina - 1) * tamano) };
        var consulta = "SELECT Clave,Fecha,Referencia,Estado,DocumentoId,Importe,Moneda,ClaveDocumento FROM (" + origen + ") h WHERE 1=1";
        if (desde is { } inicio)
        {
            consulta += " AND Fecha>=@desde";
            parametros.Add(("@desde", inicio.ToDateTime(TimeOnly.MinValue)));
        }
        if (hasta is { } fin)
        {
            consulta += " AND Fecha<@hasta";
            parametros.Add(("@hasta", fin.AddDays(1).ToDateTime(TimeOnly.MinValue)));
        }
        consulta += " ORDER BY Fecha DESC,Orden DESC LIMIT @n OFFSET @o";
        var items = await Leer(consulta, r =>
        {
            var clave = r.GetString(0);
            var idSeguro = int.TryParse(clave, NumberStyles.None, CultureInfo.InvariantCulture, out var valor) ? valor : 0;
            return new HistorialComercialFila
            {
                Id = idSeguro, ClaveFila = clave, Fecha = r.GetDateTime(1),
                FechaSoloDia = fuente is "eventos-activo" or "mantenimiento-activo" or "eventos-contables-activo",
                Referencia = r.IsDBNull(2) ? null : r.GetString(2),
                Estado = r.IsDBNull(3) ? null : r.GetString(3),
                DocumentoId = r.IsDBNull(4) ? null : r.GetInt32(4),
                Importe = r.IsDBNull(5) ? null : r.GetDecimal(5),
                Moneda = r.IsDBNull(6) ? null : r.GetString(6),
                ClaveDocumento = r.IsDBNull(7) ? null : r.GetString(7)
            };
        }, ct, parametros.ToArray());
        var mas = items.Count > tamano;
        if (mas) items.RemoveAt(items.Count - 1);
        return new HistorialComercialPagina(pagina, tamano, mas, items);
    }
}
