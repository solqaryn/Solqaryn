using Xunit;
using Rules = Solqaryn.Domain.AutomationV5.V5DynamicConfigurationDomainRules;

namespace Solqaryn.Tests.Domain;

public sealed class C0103M0501DynamicConfigurationBoundaryTests
{
    private const string Key = "ui.boundary";
    private const string Preflight = "TRUSTED_BACKEND_AUTHORIZATION_CAS_REQUIRED";
    private const string InvalidValue = "CONFIG_VALUE_INVALID_OR_UNSAFE";

    private static Rules.Verdict Evaluate(
        Rules.CatalogKey definition, string? value, int actorTenant = 11,
        int? assertedTenant = 11, bool revoked = false)
    {
        var actor = new Rules.TrustedAuthority(actorTenant, true, true, true,
            true, revoked, false, false);
        var change = new Rules.ProposedChange(definition.CanonicalKey, definition.Kind,
            Rules.ConfigScope.Tenant, assertedTenant, value, 3, 3, false, false);
        var verdict = Rules.Evaluate(actor, definition, change,
            new HashSet<string>(StringComparer.Ordinal) { definition.CanonicalKey! });
        Assert.False(verdict.GrantsWrite);
        Assert.False(verdict.GrantsPlatformScope);
        Assert.False(verdict.OverridesRbac);
        Assert.False(verdict.CertifiesDurableCas);
        return verdict;
    }

    [Theory]
    [InlineData("-9223372036854775808", true)]
    [InlineData("9223372036854775807", true)]
    [InlineData("-9223372036854775809", false)]
    [InlineData("9223372036854775808", false)]
    [InlineData("1e2", false)]
    [InlineData("1,000", false)]
    [InlineData("1.0", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void IntegerParsingRejectsOverflowAndNonIntegerRepresentations(string? value, bool valid)
    {
        var definition = new Rules.CatalogKey(Key, Rules.ValueKind.BoundedInteger,
            Rules.ConfigScope.Tenant, false, 0, long.MinValue, long.MaxValue);
        Assert.Equal(valid ? Preflight : InvalidValue, Evaluate(definition, value).Code);
    }

    [Fact]
    public void MissingOrInvertedIntegerBoundsCannotAuthorizePreflight()
    {
        var definition = new Rules.CatalogKey(Key, Rules.ValueKind.BoundedInteger,
            Rules.ConfigScope.Tenant, false, 0, -2, 2);
        Assert.Equal(Preflight, Evaluate(definition, "-2").Code);
        Assert.Equal(InvalidValue, Evaluate(definition, "-3").Code);
        Assert.Equal(InvalidValue, Evaluate(definition with { MinInteger = null }, "0").Code);
        Assert.Equal(InvalidValue, Evaluate(definition with { MaxInteger = null }, "0").Code);
        Assert.Equal(InvalidValue, Evaluate(definition with { MinInteger = 3 }, "0").Code);
    }

    [Theory]
    [InlineData(1, 1, true)]
    [InlineData(1, 2, false)]
    [InlineData(256, 256, true)]
    [InlineData(256, 257, false)]
    [InlineData(257, 1, false)]
    [InlineData(0, 1, false)]
    [InlineData(10, 0, false)]
    public void SafeStringLengthAndCatalogBoundsAreEnforced(int max, int length, bool valid)
    {
        var definition = new Rules.CatalogKey(Key, Rules.ValueKind.SafeString,
            Rules.ConfigScope.Tenant, false, max, null, null);
        Assert.Equal(valid ? Preflight : InvalidValue,
            Evaluate(definition, new string('a', length)).Code);
    }

    [Theory]
    [InlineData("JWT.key")]
    [InlineData("Security.Mode")]
    [InlineData("Bypass_auth")]
    [InlineData("DATABASE.host")]
    [InlineData("ui..boundary")]
    [InlineData("ui/boundary")]
    public void ExplicitCatalogMembershipCannotOverrideReservedOrMalformedKeys(string key)
    {
        var definition = new Rules.CatalogKey(key, Rules.ValueKind.Boolean,
            Rules.ConfigScope.Tenant, false, 0, null, null);
        Assert.Equal("CATALOG_KEY_NOT_ALLOWED", Evaluate(definition, "true").Code);
    }

    [Theory]
    [InlineData(11, 11, false, Preflight)]
    [InlineData(22, 22, false, Preflight)]
    [InlineData(11, 22, false, "CROSS_TENANT_CONFIG_DENIED")]
    [InlineData(22, 11, false, "CROSS_TENANT_CONFIG_DENIED")]
    [InlineData(11, null, false, "CROSS_TENANT_CONFIG_DENIED")]
    [InlineData(22, 22, true, "SERVER_MEMBERSHIP_AND_RBAC_REQUIRED")]
    public void TenantAssertionsAreSymmetricAndRevocationRemainsFailClosed(
        int actorTenant, int? assertedTenant, bool revoked, string expected)
    {
        var definition = new Rules.CatalogKey(Key, Rules.ValueKind.Boolean,
            Rules.ConfigScope.Tenant, false, 0, null, null);
        Assert.Equal(expected, Evaluate(definition, "true", actorTenant, assertedTenant, revoked).Code);
    }
}
