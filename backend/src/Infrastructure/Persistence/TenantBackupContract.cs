using System.Collections.ObjectModel;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Contrato de exportación tenant de alcance cerrado. El manifiesto forma
/// parte del binario, no es un fichero que pueda reemplazar un administrador de empresa.
/// No consulta filas hasta comprobar el esquema físico, incluidas las tablas excluidas.</summary>
public sealed class TenantBackupContract
{
    private static readonly Regex Identificador=new("^[A-Za-z_][A-Za-z0-9_]{0,63}$",RegexOptions.CultureInvariant);
    private sealed record Regla(string Kind,string? Predicate,string[] PhysicalColumns,string[]? Columns,string? Attachments);
    private sealed record Documento(int Version,string SchemaBase,int ExpectedTables,string Frequency,Dictionary<string,Regla> Rules);
    public sealed record Consulta(string Tabla,string Sql,IReadOnlyList<string> Columnas,string? Adjuntos,bool SoloReferencia);
    private readonly Documento documento;
    private TenantBackupContract(Documento d){documento=d;ValidarContrato();}
    public int Tablas=>documento.ExpectedTables;
    public string MigracionBase=>documento.SchemaBase;
    public string Frecuencia=>documento.Frequency;
    public static TenantBackupContract Cargar()
    {
        using var stream=typeof(TenantBackupContract).Assembly.GetManifestResourceStream("Solqaryn.TenantBackupManifest.v2.json")
            ??throw new InvalidOperationException("Contrato de respaldo ausente.");
        var d=JsonSerializer.Deserialize<Documento>(stream,new JsonSerializerOptions{PropertyNameCaseInsensitive=true})
            ??throw new InvalidOperationException("Contrato de respaldo inválido.");
        return new(d);
    }
    private void ValidarContrato()
    {
        if(documento.Version!=2||documento.Frequency!="weekly"||documento.Rules.Count!=documento.ExpectedTables||
            string.IsNullOrWhiteSpace(documento.SchemaBase))throw new InvalidOperationException("Versión de respaldo no aprobada.");
        foreach(var (tabla,r) in documento.Rules)
        {
            if(!Identificador.IsMatch(tabla)||r.PhysicalColumns is not {Length:>0}||r.PhysicalColumns.Any(c=>!Identificador.IsMatch(c))||
                r.PhysicalColumns.Distinct(StringComparer.Ordinal).Count()!=r.PhysicalColumns.Length)throw new InvalidOperationException("Inventario físico inválido.");
            if(r.Kind=="excluded")
            {
                if(r.Predicate is not null||r.Columns is {Length:>0})throw new InvalidOperationException("Tabla excluida contiene consulta.");
                continue;
            }
            if(r.Kind is not ("tenant" or "reference")||r.Columns is not {Length:>0}||r.Columns.Any(c=>!r.PhysicalColumns.Contains(c,StringComparer.Ordinal))||
                r.Columns.Distinct(StringComparer.Ordinal).Count()!=r.Columns.Length||string.IsNullOrWhiteSpace(r.Predicate)||
                !r.Predicate.Contains("@empresa",StringComparison.Ordinal)||r.Predicate.Contains(';')||r.Predicate.Contains("--")||r.Predicate.Contains("/*")||
                r.Predicate.Contains('\\')||r.Predicate.Contains('#'))
                throw new InvalidOperationException("Regla de aislamiento inválida.");
            if(r.Columns.Any(c=>Regex.IsMatch(c,"Password|TokenHash|Secreto|DesafioDns|VersionSesion|ClaveIdempotencia|IdempotencyKey",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)))
                throw new InvalidOperationException("Contrato contiene una columna de credenciales o autoridad técnica.");
        }
    }
    public IReadOnlyDictionary<string,IReadOnlyList<string>> EsquemaEsperado() =>
        new ReadOnlyDictionary<string,IReadOnlyList<string>>(documento.Rules.ToDictionary(x=>x.Key,x=>(IReadOnlyList<string>)Array.AsReadOnly((string[])x.Value.PhysicalColumns.Clone()),StringComparer.Ordinal));
    public IReadOnlyList<Consulta> Preparar(IReadOnlyDictionary<string,IReadOnlyList<string>> esquemaFisico,string migracion)
    {
        if(migracion!=MigracionBase||esquemaFisico.Count!=Tablas)throw new InvalidOperationException("Esquema de respaldo pendiente de homologación.");
        foreach(var (tabla,r) in documento.Rules)
        {
            if(!esquemaFisico.TryGetValue(tabla,out var cols)||cols.Count!=r.PhysicalColumns.Length||
                !new HashSet<string>(cols,StringComparer.Ordinal).SetEquals(r.PhysicalColumns))
                throw new InvalidOperationException("Esquema de respaldo pendiente de homologación: "+tabla);
        }
        return documento.Rules.Where(x=>x.Value.Kind!="excluded").OrderBy(x=>x.Key,StringComparer.Ordinal).Select(x=>
        {
            var r=x.Value;
            var campos=string.Join(",",r.Columns!.Select(c=>"t.`"+c+"`"));
            var sql="SELECT "+campos+" FROM `"+x.Key+"` t WHERE ("+r.Predicate+")";
            return new Consulta(x.Key,sql,Array.AsReadOnly((string[])r.Columns!.Clone()),r.Attachments,r.Kind=="reference");
        }).ToArray();
    }
}
