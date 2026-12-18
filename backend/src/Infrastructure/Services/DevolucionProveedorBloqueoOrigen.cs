using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Lecturas bloqueantes de las cabeceras, sin abrir una lectura de detalles
/// con snapshot anterior a ambos candados. Factura se bloquea antes que devolución,
/// compatible con el orden de registro de notas de crédito.</summary>
public sealed class DevolucionProveedorBloqueoOrigen(AppDbContext db) : IDevolucionProveedorBloqueoOrigen
{
    public async Task BloquearAsync(int empresaId, int facturaId, int recepcionId, int ordenId, int proveedorId)
    {
        var tx = db.Database.CurrentTransaction?.GetDbTransaction()
            ?? throw new InvalidOperationException("El bloqueo de origen requiere una transacción activa.");
        if (empresaId <= 0 || facturaId <= 0 || recepcionId <= 0 || ordenId <= 0 || proveedorId <= 0 ||
            db.AuthorizedEmpresaId != empresaId)
            throw new ForbiddenAccessException("La devolución requiere una empresa privada autorizada.");

        await Bloquear("""
            SELECT f.Id FROM FacturasProveedor f
             WHERE f.Id = @factura AND f.OrdenCompraId = @orden AND f.ProveedorId = @proveedor
               AND EXISTS (SELECT 1 FROM OrdenesCompra o
                   WHERE o.Id = @orden AND o.ProveedorId = @proveedor AND o.EmpresaId = @empresa)
             FOR UPDATE
            """, facturaId);
        await Bloquear("""
            SELECT r.Id FROM RecepcionesCompra r
             WHERE r.Id = @recepcion AND r.OrdenCompraId = @orden AND r.EmpresaId = @empresa
             FOR UPDATE
            """, recepcionId);

        async Task Bloquear(string sql, int esperado)
        {
            await using var cmd = db.Database.GetDbConnection().CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = sql;
            Agregar(cmd, "@factura", facturaId);
            Agregar(cmd, "@recepcion", recepcionId);
            Agregar(cmd, "@orden", ordenId);
            Agregar(cmd, "@proveedor", proveedorId);
            Agregar(cmd, "@empresa", empresaId);
            var result = await cmd.ExecuteScalarAsync();
            if (result is null or DBNull || Convert.ToInt32(result) != esperado)
                throw new BusinessRuleException("No se pudo acreditar el origen de la devolución dentro de la empresa autorizada.");
        }
    }

    private static void Agregar(DbCommand cmd, string nombre, int valor)
    {
        var p = cmd.CreateParameter();
        p.ParameterName = nombre;
        p.DbType = System.Data.DbType.Int32;
        p.Value = valor;
        cmd.Parameters.Add(p);
    }
}
