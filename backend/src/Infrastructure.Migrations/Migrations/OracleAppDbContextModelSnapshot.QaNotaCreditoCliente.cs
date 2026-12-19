// Snapshot supplement for the internal customer credit note ledger.
using System;
using Microsoft.EntityFrameworkCore;

#nullable disable

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void BuildQaNotaCreditoCliente(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.Factura", b =>
            b.Property<decimal>("TotalCreditoAplicado").ValueGeneratedOnAdd()
                .HasPrecision(18, 2).HasColumnType("decimal(18,2)").HasDefaultValue(0m));

        modelBuilder.Entity("Solqaryn.Domain.Entities.NotaCreditoCliente", b =>
            b.HasAlternateKey("FacturaId", "Id").HasName("AK_NotasCliente_Factura_Id"));

        modelBuilder.Entity("Solqaryn.Domain.Entities.DevolucionCliente", b =>
            b.HasAlternateKey("VentaId", "Id").HasName("AK_DevolCli_Venta_Id"));

            modelBuilder.Entity("Solqaryn.Domain.Entities.AplicacionNotaCreditoCliente", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    b.Property<int>("AplicadaPorUsuarioId")
                        .HasColumnType("int");

                    b.Property<DateTime>("AplicadaUtc")
                        .HasColumnType("datetime(6)");

                    b.Property<string>("ClaveOperacion")
                        .IsRequired()
                        .HasMaxLength(120)
                        .HasColumnType("varchar(120)");

                    b.Property<int>("EmisionId")
                        .HasColumnType("int");

                    b.Property<int>("EmpresaId")
                        .HasColumnType("int");

                    b.Property<int>("FacturaId")
                        .HasColumnType("int");

                    b.Property<decimal>("Importe")
                        .HasPrecision(18, 2)
                        .HasColumnType("decimal(18,2)");

                    b.Property<string>("MotivoReversion")
                        .HasMaxLength(500)
                        .HasColumnType("varchar(500)");

                    b.Property<int?>("RevertidaPorUsuarioId")
                        .HasColumnType("int");

                    b.Property<DateTime?>("RevertidaUtc")
                        .HasColumnType("datetime(6)");

                    b.HasKey("Id");

                    b.HasIndex("EmisionId", "ClaveOperacion")
                        .IsUnique()
                        .HasDatabaseName("UX_ApNotaCli_Operacion");

                    b.HasIndex("EmpresaId", "EmisionId", "RevertidaUtc")
                        .HasDatabaseName("IX_ApNotaCli_Emision");

                    b.HasIndex("EmpresaId", "FacturaId", "RevertidaUtc")
                        .HasDatabaseName("IX_ApNotaCli_Factura");

                    b.ToTable("AplicacionesNotasCreditoCliente", null, t =>
                        {
                            t.HasCheckConstraint("CK_ApNotaCli_Importe", "`Importe` > 0");

                            t.HasCheckConstraint("CK_ApNotaCli_Reversion", "(`RevertidaUtc` IS NULL AND `RevertidaPorUsuarioId` IS NULL AND `MotivoReversion` IS NULL) OR (`RevertidaUtc` IS NOT NULL AND `RevertidaUtc` >= `AplicadaUtc` AND `RevertidaPorUsuarioId` IS NOT NULL AND `MotivoReversion` IS NOT NULL AND CHAR_LENGTH(`MotivoReversion`) > 0)");
                        });
                });

            modelBuilder.Entity("Solqaryn.Domain.Entities.EmisionNotaCreditoCliente", b =>
                {
                    b.Property<int>("Id")
                        .ValueGeneratedOnAdd()
                        .HasColumnType("int");

                    b.Property<int?>("AnuladaPorUsuarioId")
                        .HasColumnType("int");

                    b.Property<DateTime?>("AnuladaUtc")
                        .HasColumnType("datetime(6)");

                    b.Property<int?>("DevolucionClienteId")
                        .HasColumnType("int");

                    b.Property<int>("EmitidaPorUsuarioId")
                        .HasColumnType("int");

                    b.Property<DateTime>("EmitidaUtc")
                        .HasColumnType("datetime(6)");

                    b.Property<int>("EmpresaId")
                        .HasColumnType("int");

                    b.Property<int>("FacturaOrigenId")
                        .HasColumnType("int");

                    b.Property<decimal>("Importe")
                        .HasPrecision(18, 2)
                        .HasColumnType("decimal(18,2)");

                    b.Property<string>("Moneda")
                        .IsRequired()
                        .HasMaxLength(3)
                        .HasColumnType("varchar(3)");

                    b.Property<string>("MotivoAnulacion")
                        .HasMaxLength(500)
                        .HasColumnType("varchar(500)");

                    b.Property<int>("NotaCreditoClienteId")
                        .HasColumnType("int");

                    b.Property<int>("VentaOrigenId")
                        .HasColumnType("int");

                    b.HasKey("Id");

                    b.HasAlternateKey("EmpresaId", "Id")
                        .HasName("AK_EmNotaCli_Emp_Id");

                    b.HasIndex("NotaCreditoClienteId")
                        .IsUnique()
                        .HasDatabaseName("UX_EmNotaCli_Nota");

                    b.HasIndex("FacturaOrigenId", "NotaCreditoClienteId");

                    b.HasIndex("VentaOrigenId", "DevolucionClienteId");

                    b.HasIndex("EmpresaId", "DevolucionClienteId", "AnuladaUtc")
                        .HasDatabaseName("IX_EmNotaCli_Devol");

                    b.HasIndex("EmpresaId", "FacturaOrigenId", "AnuladaUtc")
                        .HasDatabaseName("IX_EmNotaCli_Factura");

                    b.ToTable("EmisionesNotasCreditoCliente", null, t =>
                        {
                            t.HasCheckConstraint("CK_EmNotaCli_Anulacion", "(`AnuladaUtc` IS NULL AND `AnuladaPorUsuarioId` IS NULL AND `MotivoAnulacion` IS NULL) OR (`AnuladaUtc` IS NOT NULL AND `AnuladaUtc` >= `EmitidaUtc` AND `AnuladaPorUsuarioId` IS NOT NULL AND `MotivoAnulacion` IS NOT NULL AND CHAR_LENGTH(`MotivoAnulacion`) > 0)");

                            t.HasCheckConstraint("CK_EmNotaCli_Importe", "`Importe` > 0");
                        });
                });

            modelBuilder.Entity("Solqaryn.Domain.Entities.AplicacionNotaCreditoCliente", b =>
                {
                    b.HasOne("Solqaryn.Domain.Entities.EmisionNotaCreditoCliente", null)
                        .WithMany()
                        .HasForeignKey("EmpresaId", "EmisionId")
                        .HasPrincipalKey("EmpresaId", "Id")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired()
                        .HasConstraintName("FK_ApNotaCli_Emision");
                });

            modelBuilder.Entity("Solqaryn.Domain.Entities.EmisionNotaCreditoCliente", b =>
                {
                    b.HasOne("Solqaryn.Domain.Entities.Empresa", null)
                        .WithMany()
                        .HasForeignKey("EmpresaId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired()
                        .HasConstraintName("FK_EmNotaCli_Empresa");

                    b.HasOne("Solqaryn.Domain.Entities.NotaCreditoCliente", null)
                        .WithMany()
                        .HasForeignKey("FacturaOrigenId", "NotaCreditoClienteId")
                        .HasPrincipalKey("FacturaId", "Id")
                        .OnDelete(DeleteBehavior.Restrict)
                        .IsRequired()
                        .HasConstraintName("FK_EmNotaCli_Nota");

                    b.HasOne("Solqaryn.Domain.Entities.DevolucionCliente", null)
                        .WithMany()
                        .HasForeignKey("VentaOrigenId", "DevolucionClienteId")
                        .HasPrincipalKey("VentaId", "Id")
                        .OnDelete(DeleteBehavior.Restrict)
                        .HasConstraintName("FK_EmNotaCli_Devolucion");
                });
    }
}
