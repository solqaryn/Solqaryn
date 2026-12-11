using System.Data;
using System.Data.Common;
using MySql.Data.MySqlClient;

namespace Solqaryn.Infrastructure.AutomationV5;

/// <summary>Physical fence for the isolated landing fixtures, never a live connection policy.</summary>
internal static class C0601IsolatedLandingConnectionFence
{
    internal static bool AllowsClosedConnection(DbConnection? connection, string prefix)
    {
        if (connection is not MySqlConnection || connection.State != ConnectionState.Closed)
            return false;
        try
        {
            var settings = new MySqlConnectionStringBuilder(connection.ConnectionString);
            return (settings.Server is "127.0.0.1" or "localhost") &&
                settings.Port == 3306 && settings.UserID == "root" &&
                IsEphemeralSchema(settings.Database, prefix);
        }
        catch (Exception ex) when (ex is not OutOfMemoryException)
        {
            return false;
        }
    }

    internal static bool IsEphemeralSchema(string? schema, string prefix)
    {
        if (schema is null || !schema.StartsWith(prefix, StringComparison.Ordinal) ||
            schema.Length != prefix.Length + 32)
            return false;
        foreach (var ch in schema.AsSpan(prefix.Length))
            if (!((ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f')))
                return false;
        return true;
    }
}
