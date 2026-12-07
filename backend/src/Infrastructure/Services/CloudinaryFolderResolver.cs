using Microsoft.Extensions.Configuration;

namespace Solqaryn.Infrastructure.Services;

internal static class CloudinaryFolderResolver
{
    public static string Resolve(IConfiguration configuration, string baseFolder)
    {
        var environmentPrefix = GetEnvironmentPrefix(configuration);

        return string.IsNullOrWhiteSpace(environmentPrefix)
            ? baseFolder
            : $"{environmentPrefix}/{baseFolder}";
    }

    public static string? GetEnvironmentPrefix(IConfiguration configuration)
    {
        var prefix = configuration["Cloudinary:EnvironmentPrefix"]?
            .Trim()
            .Trim('/');

        return string.IsNullOrWhiteSpace(prefix) ? null : prefix;
    }

    // Delivery URLs returned by upload have a canonical public-ID root,
    // optionally preceded by the Cloudinary version. An occurrence of the
    // tenant folder deeper in a foreign public ID is not ownership.
    public static bool HasCanonicalTenantPath(Uri uri, string tenantFolder)
    {
        if (!string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
            return false;

        var segments = uri.AbsolutePath.Split('/');
        if (segments.Length < 6 || segments[0].Length != 0)
            return false;

        var start = 4; // /cloud/resource_type/upload/
        if (segments[start].Length > 1 && segments[start][0] == 'v' &&
            segments[start].Skip(1).All(char.IsAsciiDigit))
            start++;

        var expected = tenantFolder.Split('/');
        if (segments.Length <= start + expected.Length)
            return false;

        for (var i = start; i < segments.Length; i++)
        {
            var decoded = Uri.UnescapeDataString(segments[i]);
            if (string.IsNullOrWhiteSpace(decoded) || decoded is "." or ".." ||
                decoded.Contains('/') || decoded.Contains('\\') || decoded.Contains('%'))
                return false;
            if (i - start < expected.Length &&
                !string.Equals(decoded, expected[i - start], StringComparison.Ordinal))
                return false;
        }

        return true;
    }

    // Validate the exact public ID that will be sent to the provider, not a
    // trimmed or decoded surrogate. Keep URL and destructive locator checks separate.
    public static bool HasCanonicalTenantPublicId(string publicId, string tenantFolder)
    {
        if (string.IsNullOrWhiteSpace(publicId) ||
            !publicId.StartsWith(tenantFolder + "/", StringComparison.Ordinal))
            return false;

        foreach (var segment in publicId.Split('/'))
        {
            if (string.IsNullOrWhiteSpace(segment) || segment is "." or ".." ||
                !string.Equals(segment, segment.Trim(), StringComparison.Ordinal) ||
                segment.Any(c => char.IsControl(c) || c is '\\' or '%' or '?' or '#'))
                return false;
        }

        return true;
    }

    public static bool CanDelete(string? environmentPrefix, string publicId)
    {
        if (string.IsNullOrWhiteSpace(environmentPrefix))
            return true;

        if (string.IsNullOrWhiteSpace(publicId))
            return false;

        return publicId.StartsWith($"{environmentPrefix}/", StringComparison.Ordinal);
    }
}
