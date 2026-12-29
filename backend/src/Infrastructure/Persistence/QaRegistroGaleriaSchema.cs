using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>
/// Contrato físico V9 inmutable, instalado exclusivamente mediante la migración Oracle.
/// El repositorio usa SQL parametrizado; estas tablas no son entidades EF rastreadas.
/// </summary>
public static class QaRegistroGaleriaSchema
{
    internal sealed record Contrato(string Tabla, string Padre, string Columna,
        string DesdePropietario, string IdPadre, string Empresa, string Vigencia,
        ModuloSistema Modulo, string Entidad, AccionPermiso AccionEdicion=AccionPermiso.Editar, string? VigenciaEdicion=null);

    internal static Contrato Para(TipoRegistroGaleria tipo) => tipo switch
    {
        TipoRegistroGaleria.Almacen => new("AlmacenesGalerias", "Almacenes", "AlmacenId",
            "Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId", "a.Id", "s.EmpresaId",
            "a.Eliminado=0 AND s.Eliminado=0", ModuloSistema.Almacenes, "AlmacenGaleria"),
        TipoRegistroGaleria.UbicacionAlmacen => new("UbicacionesAlmacenGalerias", "UbicacionesAlmacen", "UbicacionAlmacenId",
            "UbicacionesAlmacen u JOIN Almacenes a ON a.Id=u.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId",
            "u.Id", "s.EmpresaId", "u.Eliminado=0 AND a.Eliminado=0 AND s.Eliminado=0",
            ModuloSistema.UbicacionesAlmacen, "UbicacionAlmacenGaleria"),
        TipoRegistroGaleria.Proveedor => new("ProveedoresGalerias", "Proveedores", "ProveedorId",
            "Proveedores p", "p.Id", "p.EmpresaId", "1=1", ModuloSistema.Proveedores, "ProveedorGaleria"),
        // PHY02 es contrato nuevo; SentenciasV9 itera sus tres tipos históricos explícitos.
        TipoRegistroGaleria.Caja => new("CajasGalerias","Cajas","CajaId","Cajas c","c.Id","c.EmpresaId","1=1",
            ModuloSistema.Caja,"CajaGaleria",AccionPermiso.Actualizar,
            "c.Estado=2 AND c.Codigo IS NOT NULL AND c.SucursalId IS NOT NULL AND c.AlmacenId IS NOT NULL AND c.UbicacionAlmacenId IS NOT NULL AND c.ResponsableUsuarioId IS NOT NULL"),
        TipoRegistroGaleria.ActivoFijo => new("ActivosFijosGalerias","ActivosFijos","ActivoFijoId","ActivosFijos a","a.Id","a.EmpresaId","1=1",
            ModuloSistema.ActivosFijos,"ActivoFijoGaleria",AccionPermiso.Editar,"a.Activo=1"),
        _ => throw new ArgumentOutOfRangeException(nameof(tipo))
    };

    public const string MigrationId = "20261129200500_QaRegistroGaleriaV9";

    // No alterar estas sentencias una vez aplicada V9; cualquier delta requiere otra migración.
    public static IReadOnlyList<string> SentenciasV9()
    {
        var sql = new List<string>();
        foreach (var tipo in new[] { TipoRegistroGaleria.Almacen, TipoRegistroGaleria.UbicacionAlmacen, TipoRegistroGaleria.Proveedor })
        {
            var c = Para(tipo);
            // La clave de registro es única incluso entre empresas: no permitir
            // que una reasignación o metadata corrupta cree una segunda galería.
            var fkOwner = tipo == TipoRegistroGaleria.Proveedor
                ? $", CONSTRAINT FK_{c.Tabla}_Owner FOREIGN KEY (EmpresaId,{c.Columna}) REFERENCES Proveedores (EmpresaId,Id) ON DELETE RESTRICT ON UPDATE RESTRICT"
                : "";
            sql.Add($"""
                CREATE TABLE {c.Tabla} (
                    EmpresaId int NOT NULL,
                    {c.Columna} int NOT NULL,
                    Version varchar(32) NOT NULL,
                    ImagenesJson longtext NOT NULL,
                    PendientesRetiroJson longtext NOT NULL,
                    PRIMARY KEY (EmpresaId,{c.Columna}),
                    UNIQUE KEY UX_{c.Tabla}_Registro ({c.Columna}),
                    CONSTRAINT FK_{c.Tabla}_Empresa FOREIGN KEY (EmpresaId) REFERENCES Empresas (Id) ON DELETE RESTRICT ON UPDATE RESTRICT,
                    CONSTRAINT FK_{c.Tabla}_Registro FOREIGN KEY ({c.Columna}) REFERENCES {c.Padre} (Id) ON DELETE RESTRICT ON UPDATE RESTRICT,
                    CONSTRAINT CK_{c.Tabla}_Estado CHECK ({QaSucursalGaleriaSchema.EstadoCheck})
                    {fkOwner}
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """);
        }

        // La cadena de propiedad es canónica: no añadir EmpresaId a los
        // almacenes/ubicaciones ni copiar su jerarquía en la galería. Validar
        // escrituras físicas y serializarlas con los movimientos de padres.
        foreach (var tipo in new[] { TipoRegistroGaleria.Almacen, TipoRegistroGaleria.UbicacionAlmacen, TipoRegistroGaleria.Proveedor })
        {
            var c = Para(tipo);
            foreach (var actualizar in new[] { false, true })
            {
                var evento = actualizar ? "UPDATE" : "INSERT";
                var sufijo = actualizar ? "BU" : "BI";
                var inmutable = actualizar ? $"""
                    IF NEW.EmpresaId <> OLD.EmpresaId OR NEW.{c.Columna} <> OLD.{c.Columna} THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria: identidad inmutable';
                    END IF;
                    """ : "";
                sql.Add($"""
                    CREATE TRIGGER TR_{c.Tabla}_Owner_{sufijo} BEFORE {evento} ON {c.Tabla}
                    FOR EACH ROW
                    BEGIN
                        DECLARE propietario INT DEFAULT NULL;
                        DECLARE CONTINUE HANDLER FOR NOT FOUND SET propietario = NULL;
                        {inmutable}
                        SELECT {c.Empresa} INTO propietario FROM {c.DesdePropietario}
                            WHERE {c.IdPadre}=NEW.{c.Columna} AND ({c.Vigencia}) FOR UPDATE;
                        IF propietario IS NULL OR propietario <= 0 OR propietario <> NEW.EmpresaId THEN
                            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Galeria: propietario no autorizado';
                        END IF;
                    END
                    """);
            }
        }

        // Permitir mover dentro de la misma empresa. Una galería, aunque esté
        // vacía, conserva su identidad; el traslado entre empresas exige otro
        // procedimiento explícito de retirada/conciliación. Los locks son
        // actuales, no lecturas de snapshot; un deadlock aborta la operación.
        sql.Add("""
            CREATE TRIGGER TR_Sucursales_GaleriasOwner_BU BEFORE UPDATE ON Sucursales
            FOR EACH ROW
            BEGIN
                DECLARE conflicto INT DEFAULT NULL;
                DECLARE CONTINUE HANDLER FOR NOT FOUND SET conflicto = NULL;
                IF NOT (OLD.EmpresaId <=> NEW.EmpresaId) THEN
                    SELECT 1 INTO conflicto FROM Almacenes a JOIN AlmacenesGalerias g ON g.AlmacenId=a.Id
                        WHERE a.SucursalId=OLD.Id AND NOT (g.EmpresaId <=> NEW.EmpresaId) LIMIT 1 FOR UPDATE;
                    IF conflicto IS NOT NULL THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sucursal: conciliar galerias antes de cambiar empresa';
                    END IF;
                    SELECT 1 INTO conflicto FROM Almacenes a JOIN UbicacionesAlmacen u ON u.AlmacenId=a.Id
                        JOIN UbicacionesAlmacenGalerias g ON g.UbicacionAlmacenId=u.Id
                        WHERE a.SucursalId=OLD.Id AND NOT (g.EmpresaId <=> NEW.EmpresaId) LIMIT 1 FOR UPDATE;
                    IF conflicto IS NOT NULL THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Sucursal: conciliar galerias de ubicaciones';
                    END IF;
                END IF;
            END
            """);
        sql.Add("""
            CREATE TRIGGER TR_Almacenes_GaleriasOwner_BU BEFORE UPDATE ON Almacenes
            FOR EACH ROW
            BEGIN
                DECLARE destino INT DEFAULT NULL;
                DECLARE conflicto INT DEFAULT NULL;
                DECLARE CONTINUE HANDLER FOR NOT FOUND SET conflicto = NULL;
                IF OLD.SucursalId <> NEW.SucursalId THEN
                    SELECT s.EmpresaId INTO destino FROM Sucursales s WHERE s.Id=NEW.SucursalId FOR UPDATE;
                    SELECT 1 INTO conflicto FROM AlmacenesGalerias g
                        WHERE g.AlmacenId=OLD.Id AND NOT (g.EmpresaId <=> destino) LIMIT 1 FOR UPDATE;
                    IF conflicto IS NOT NULL THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Almacen: conciliar galeria antes de cambiar empresa';
                    END IF;
                    SELECT 1 INTO conflicto FROM UbicacionesAlmacen u
                        JOIN UbicacionesAlmacenGalerias g ON g.UbicacionAlmacenId=u.Id
                        WHERE u.AlmacenId=OLD.Id AND NOT (g.EmpresaId <=> destino) LIMIT 1 FOR UPDATE;
                    IF conflicto IS NOT NULL THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Almacen: conciliar galerias de ubicaciones';
                    END IF;
                END IF;
            END
            """);
        sql.Add("""
            CREATE TRIGGER TR_UbicacionesAlmacen_GaleriasOwner_BU BEFORE UPDATE ON UbicacionesAlmacen
            FOR EACH ROW
            BEGIN
                DECLARE destino INT DEFAULT NULL;
                DECLARE conflicto INT DEFAULT NULL;
                DECLARE CONTINUE HANDLER FOR NOT FOUND SET conflicto = NULL;
                IF OLD.AlmacenId <> NEW.AlmacenId THEN
                    SELECT s.EmpresaId INTO destino FROM Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId
                        WHERE a.Id=NEW.AlmacenId FOR UPDATE;
                    SELECT 1 INTO conflicto FROM UbicacionesAlmacenGalerias g
                        WHERE g.UbicacionAlmacenId=OLD.Id AND NOT (g.EmpresaId <=> destino) LIMIT 1 FOR UPDATE;
                    IF conflicto IS NOT NULL THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Ubicacion: conciliar galeria antes de cambiar empresa';
                    END IF;
                END IF;
            END
            """);
        return sql.AsReadOnly();
    }
}
