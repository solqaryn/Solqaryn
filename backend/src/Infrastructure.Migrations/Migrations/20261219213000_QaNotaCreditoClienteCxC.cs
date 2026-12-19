using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261219213000_QaNotaCreditoClienteCxC")]
public sealed class QaNotaCreditoClienteCxC : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("SET SESSION lock_wait_timeout = 5;", suppressTransaction: true);
        m.Sql("""
            ALTER TABLE Facturas ADD COLUMN TotalCreditoAplicado decimal(18,2) NOT NULL DEFAULT 0.00;
            """, suppressTransaction: true);
        m.Sql("""
            ALTER TABLE NotasCreditoCliente ADD CONSTRAINT AK_NotasCliente_Factura_Id UNIQUE (FacturaId,Id);
            """, suppressTransaction: true);
        m.Sql("""
            ALTER TABLE DevolucionesCliente ADD CONSTRAINT AK_DevolCli_Venta_Id UNIQUE (VentaId,Id);
            """, suppressTransaction: true);
        m.Sql("""
            CREATE TABLE EmisionesNotasCreditoCliente (
                Id int NOT NULL AUTO_INCREMENT,
                EmpresaId int NOT NULL,
                NotaCreditoClienteId int NOT NULL,
                FacturaOrigenId int NOT NULL,
                VentaOrigenId int NOT NULL,
                DevolucionClienteId int NULL,
                Moneda varchar(3) NOT NULL,
                Importe decimal(18,2) NOT NULL,
                EmitidaPorUsuarioId int NOT NULL,
                EmitidaUtc datetime(6) NOT NULL,
                AnuladaPorUsuarioId int NULL,
                AnuladaUtc datetime(6) NULL,
                MotivoAnulacion varchar(500) NULL,
                PRIMARY KEY (Id),
                UNIQUE KEY AK_EmNotaCli_Emp_Id (EmpresaId,Id),
                UNIQUE KEY UX_EmNotaCli_Nota (NotaCreditoClienteId),
                KEY IX_EmNotaCli_Factura (EmpresaId,FacturaOrigenId,AnuladaUtc),
                KEY IX_EmNotaCli_Devol (EmpresaId,DevolucionClienteId,AnuladaUtc),
                KEY IX_EmNotaCli_Venta (EmpresaId,VentaOrigenId),
                CONSTRAINT FK_EmNotaCli_Empresa FOREIGN KEY (EmpresaId) REFERENCES Empresas(Id) ON DELETE RESTRICT,
                CONSTRAINT FK_EmNotaCli_Factura FOREIGN KEY (EmpresaId,FacturaOrigenId) REFERENCES Facturas(EmpresaId,Id) ON DELETE RESTRICT,
                CONSTRAINT FK_EmNotaCli_Venta FOREIGN KEY (EmpresaId,VentaOrigenId) REFERENCES Ventas(EmpresaId,Id) ON DELETE RESTRICT,
                CONSTRAINT FK_EmNotaCli_Nota FOREIGN KEY (FacturaOrigenId,NotaCreditoClienteId) REFERENCES NotasCreditoCliente(FacturaId,Id) ON DELETE RESTRICT,
                CONSTRAINT FK_EmNotaCli_Devolucion FOREIGN KEY (VentaOrigenId,DevolucionClienteId) REFERENCES DevolucionesCliente(VentaId,Id) ON DELETE RESTRICT,
                CONSTRAINT CK_EmNotaCli_Importe CHECK (Importe > 0),
                CONSTRAINT CK_EmNotaCli_Anulacion CHECK (
                    (AnuladaUtc IS NULL AND AnuladaPorUsuarioId IS NULL AND MotivoAnulacion IS NULL) OR
                    (AnuladaUtc IS NOT NULL AND AnuladaUtc >= EmitidaUtc AND AnuladaPorUsuarioId IS NOT NULL AND MotivoAnulacion IS NOT NULL AND CHAR_LENGTH(MotivoAnulacion) > 0)
                )
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """, suppressTransaction: true);
        m.Sql("""
            CREATE TABLE AplicacionesNotasCreditoCliente (
                Id int NOT NULL AUTO_INCREMENT,
                EmpresaId int NOT NULL,
                EmisionId int NOT NULL,
                FacturaId int NOT NULL,
                Importe decimal(18,2) NOT NULL,
                ClaveOperacion varchar(120) NOT NULL,
                AplicadaPorUsuarioId int NOT NULL,
                AplicadaUtc datetime(6) NOT NULL,
                RevertidaPorUsuarioId int NULL,
                RevertidaUtc datetime(6) NULL,
                MotivoReversion varchar(500) NULL,
                PRIMARY KEY (Id),
                UNIQUE KEY UX_ApNotaCli_Operacion (EmisionId,ClaveOperacion),
                KEY IX_ApNotaCli_Factura (EmpresaId,FacturaId,RevertidaUtc),
                KEY IX_ApNotaCli_Emision (EmpresaId,EmisionId,RevertidaUtc),
                CONSTRAINT FK_ApNotaCli_Factura FOREIGN KEY (EmpresaId,FacturaId) REFERENCES Facturas(EmpresaId,Id) ON DELETE RESTRICT,
                CONSTRAINT FK_ApNotaCli_Emision FOREIGN KEY (EmpresaId,EmisionId) REFERENCES EmisionesNotasCreditoCliente(EmpresaId,Id) ON DELETE RESTRICT,
                CONSTRAINT CK_ApNotaCli_Importe CHECK (Importe > 0),
                CONSTRAINT CK_ApNotaCli_Reversion CHECK (
                    (RevertidaUtc IS NULL AND RevertidaPorUsuarioId IS NULL AND MotivoReversion IS NULL) OR
                    (RevertidaUtc IS NOT NULL AND RevertidaUtc >= AplicadaUtc AND RevertidaPorUsuarioId IS NOT NULL AND MotivoReversion IS NOT NULL AND CHAR_LENGTH(MotivoReversion) > 0)
                )
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """, suppressTransaction: true);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("La reversión no debe eliminar emisiones ni aplicaciones históricas.");
}
