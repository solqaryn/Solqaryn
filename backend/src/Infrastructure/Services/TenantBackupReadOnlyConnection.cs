using MySql.Data.MySqlClient;
namespace Solqaryn.Infrastructure.Services;

/// <summary>Niega cuentas, bases y privilegios fuera del contrato QA antes
/// de consultar información de ninguna tabla de negocio.</summary>
public static class TenantBackupReadOnlyConnection
{
    private const string Base="solqaryn_qa",Usuario="solqaryn_qa_backup_reader";
    private static bool HostCuentaValido(string host) =>
        System.Net.IPAddress.TryParse(host,out var ip)&&!System.Net.IPAddress.IsLoopback(ip)&&
        (ip.AddressFamily==System.Net.Sockets.AddressFamily.InterNetwork&&
         (ip.GetAddressBytes()[0]==10||ip.GetAddressBytes()[0]==172&&ip.GetAddressBytes()[1] is >=16 and <=31||ip.GetAddressBytes()[0]==192&&ip.GetAddressBytes()[1]==168));
    public static MySqlConnection Crear(string raw,string expectedHost)
    {
        if(string.IsNullOrWhiteSpace(raw)||string.IsNullOrWhiteSpace(expectedHost))throw new InvalidOperationException("Cuenta de lectura de respaldo no provisionada.");
        var b=new MySqlConnectionStringBuilder(raw);
        if(!string.Equals(b.Database,Base,StringComparison.Ordinal)||!string.Equals(b.UserID,Usuario,StringComparison.Ordinal)||
            !string.Equals(b.Server,expectedHost,StringComparison.OrdinalIgnoreCase)||b.SslMode!=MySqlSslMode.VerifyFull||
            b.Pooling||b.AllowLoadLocalInfile||string.IsNullOrEmpty(b.Password))
            throw new InvalidOperationException("La conexión de respaldo debe usar la cuenta QA SELECT específica, TLS verificado y sin pooling ni carga local.");
        return new MySqlConnection(b.ConnectionString);
    }
    public static bool GrantsValidos(IEnumerable<string> grants,string hostCuenta,bool partialRevokes)
    {
        if(!HostCuentaValido(hostCuenta))return false;
        // MySQL trata _ y % como comodines de privilegios de esquema si
        // partial_revokes está desactivado. Exigir el escape literal en ese caso.
        var dbGrant=partialRevokes?"solqaryn_qa":"solqaryn\\_qa";
        var cuenta=" TO `"+Usuario+"`@`"+hostCuenta+"`";
        var usage="GRANT USAGE ON *.*"+cuenta;
        var select="GRANT SELECT ON `"+dbGrant+"`.*"+cuenta;
        var rows=grants.ToArray();
        return rows.Length is >=1 and <=2&&rows.All(x=>x==usage||x==usage+" REQUIRE SSL"||x==select)&&
            rows.Count(x=>x==select)==1;
    }
    public static async Task AcreditarAsync(MySqlConnection c,string hostCuenta,CancellationToken ct)
    {
        if(!HostCuentaValido(hostCuenta))throw new InvalidOperationException("Cuenta de respaldo debe estar limitada a IP privada del trabajador.");
        await c.OpenAsync(ct);
        bool partialRevokes;
        await using(var cmd=c.CreateCommand())
        {
            cmd.CommandText="SELECT DATABASE(), CURRENT_USER(), CURRENT_ROLE(), @@GLOBAL.partial_revokes";cmd.CommandTimeout=10;
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            if(!await reader.ReadAsync(ct)||reader.GetString(0)!=Base||
               reader.GetString(1)!=Usuario+"@"+hostCuenta||reader.GetString(2)!="NONE")
                throw new InvalidOperationException("Cuenta efectiva de respaldo incorrecta.");
            partialRevokes=reader.GetValue(3) switch {bool b=>b,string x when x=="ON"||x=="1"=>true,string x when x=="OFF"||x=="0"=>false,byte n when n<=1=>n==1,sbyte n when n is 0 or 1=>n==1,int n when n is 0 or 1=>n==1,long n when n is 0 or 1=>n==1,_=>throw new InvalidOperationException("No se verificó partial_revokes.")};
        }
        await using(var cmd=c.CreateCommand())
        {
            cmd.CommandText="SHOW GRANTS FOR CURRENT_USER";cmd.CommandTimeout=10;
            var grants=new List<string>();
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            while(await reader.ReadAsync(ct)){if(grants.Count>=2)throw new InvalidOperationException("La cuenta posee privilegios no autorizados.");grants.Add(reader.GetString(0));}
            if(!GrantsValidos(grants,hostCuenta,partialRevokes))throw new InvalidOperationException("La cuenta no está limitada exclusivamente a SELECT del esquema QA.");
        }
        await using(var cmd=c.CreateCommand())
        {
            cmd.CommandText="SHOW SESSION STATUS LIKE 'Ssl_cipher'";cmd.CommandTimeout=10;
            await using var reader=await cmd.ExecuteReaderAsync(ct);
            if(!await reader.ReadAsync(ct)||string.IsNullOrWhiteSpace(reader.GetString(1)))throw new InvalidOperationException("Conexión SQL sin TLS.");
        }
    }
}
