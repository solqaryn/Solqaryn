namespace Solqaryn.Application.Services;

/// Canonical policy for user initiated WhatsApp handoff (wa.me), without a provider API.
public static class WhatsAppSharePolicy
{
    public const string HandoffGenerated = "WHATSAPP_HANDOFF_GENERATED";
    public const string ClientOpenRequested = "WHATSAPP_CLIENT_OPEN_REQUESTED";

    // Accept an explicitly international number only; existing canonical values
    // keep their prefix. This structural check does not imply ownership.
    public static string NormalizePhone(string? value)
    {
        var raw=value?.Trim(' ')??"";
        if(raw.Length<2||raw.Length>64||raw[0]!='+'||raw.Skip(1).Any(c=>c is not (>= '0' and <= '9')&&c is not (' ' or '(' or ')' or '-')))
            return "";
        var digits=new string(raw.Skip(1).Where(c=>c is >= '0' and <= '9').ToArray());
        return digits.Length is >=2 and <=15&&digits[0]!='0'?"+"+digits:"";
    }

    public static string MaskPhone(string? value)
    {
        var normalized = NormalizePhone(value);
        return normalized.Length == 0 ? string.Empty : normalized.Length <= 5 ? "****" : new string('*', normalized.Length - 5) + normalized[^4..];
    }
}
