using System.Globalization;
using System.Text.RegularExpressions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Services;

public static partial class TemaCalendarioPolicy
{
    public const int MaximoProgramaciones = 12;
    public const int MaximoHistorial = 8;
    private const string FormatoLocal = "yyyy-MM-dd'T'HH:mm";

    [GeneratedRegex(@"\A#[0-9a-fA-F]{6}\z")]
    private static partial Regex Hex();

    public static TimeZoneInfo Zona(string? id)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 100)
            throw new BusinessRuleException("Configura primero una zona horaria válida para este ámbito.");
        try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException)
        { throw new BusinessRuleException("La zona horaria del ámbito no está disponible."); }
    }

    private static DateTimeOffset Convertir(string texto, TimeZoneInfo zona)
    {
        if (!DateTime.TryParseExact(texto, FormatoLocal, CultureInfo.InvariantCulture, DateTimeStyles.None, out var fecha))
            throw new BusinessRuleException("Introduce una fecha y hora local válida.");
        fecha = DateTime.SpecifyKind(fecha, DateTimeKind.Unspecified);
        if (zona.IsInvalidTime(fecha) || zona.IsAmbiguousTime(fecha))
            throw new BusinessRuleException("La hora local no existe o es ambigua por cambio horario. Elige otra hora.");
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(fecha, zona));
    }

    private static TemaVisualDto CopiarTema(TemaVisualDto? t)
    {
        if(t is null)throw new BusinessRuleException("Selecciona una paleta completa de quince colores.");
        static string C(string? color)
        {
            var c=color?.Trim();
            if (c is null) throw new BusinessRuleException("Cada temporada requiere una paleta completa.");
            if(c.Length==4&&c[0]=='#')c="#"+string.Concat(c.Skip(1).Select(x=>new string(x,2)));
            if(!Hex().IsMatch(c))throw new BusinessRuleException("Solo se admiten colores hexadecimales de seis dígitos.");
            return c.ToLowerInvariant();
        }
        var tema=new TemaVisualDto {
            ColorPrimario=C(t.ColorPrimario),ColorSecundario=C(t.ColorSecundario),ColorAcento=C(t.ColorAcento),
            FondoPrincipal=C(t.FondoPrincipal),FondoTarjetas=C(t.FondoTarjetas),MenuLateral=C(t.MenuLateral),
            BarraSuperior=C(t.BarraSuperior),Encabezados=C(t.Encabezados),BotonesPrincipales=C(t.BotonesPrincipales),
            TextoPrincipal=C(t.TextoPrincipal),TextoSecundario=C(t.TextoSecundario),ColorExito=C(t.ColorExito),
            ColorAdvertencia=C(t.ColorAdvertencia),ColorError=C(t.ColorError),ColorInformacion=C(t.ColorInformacion)
        };
        TemaContrastePolicy.Validar(tema);
        return tema;
    }

    public static List<TemaProgramacionDto> Normalizar(List<TemaProgramacionEntradaDto>? entradas, string zonaActual,
        IReadOnlyList<TemaProgramacionDto> anterior)
    {
        if(entradas is null||entradas.Count>MaximoProgramaciones)
            throw new BusinessRuleException("El calendario admite como máximo doce temporadas.");
        var zona=Zona(zonaActual);
        var ids=new HashSet<Guid>();
        var resultado=new List<TemaProgramacionDto>();
        foreach(var e in entradas)
        {
            if(e is null||e.Id==Guid.Empty||!ids.Add(e.Id)||e.Prioridad is <1 or >10)
                throw new BusinessRuleException("La identidad o prioridad de la temporada no es válida.");
            var nombre=e.Nombre?.Trim()??"";
            if(nombre.Length is <1 or >60||nombre.Any(char.IsControl))
                throw new BusinessRuleException("El nombre de temporada requiere de 1 a 60 caracteres válidos.");
            // Una zona cambiada posteriormente no reinterpreta los instantes ya acreditados.
            var previa=anterior.FirstOrDefault(x=>x.Id==e.Id);
            DateTimeOffset inicio,fin;
            if(previa is not null&&e.InicioLocal==previa.InicioLocal&&e.FinLocal==previa.FinLocal&&e.ZonaHoraria==previa.ZonaHoraria)
            { inicio=previa.InicioUtc;fin=previa.FinUtc; }
            else
            {
                if(e.ZonaHoraria!=zonaActual)throw new BusinessRuleException("La zona horaria cambió. Confirma las fechas en la zona vigente.");
                inicio=Convertir(e.InicioLocal,zona);fin=Convertir(e.FinLocal,zona);
            }
            if(fin<=inicio||fin-inicio>TimeSpan.FromDays(366))
                throw new BusinessRuleException("El fin debe ser posterior al inicio y la duración no puede superar 366 días.");
            resultado.Add(new(e.Id,nombre,e.InicioLocal,e.FinLocal,e.ZonaHoraria,inicio,fin,e.Prioridad,e.Activa,CopiarTema(e.Tema)));
        }
        ValidarSolapamientos(resultado);
        return resultado;
    }

    public static void ValidarSolapamientos(IReadOnlyList<TemaProgramacionDto> items)
    {
        for(var i=0;i<items.Count;i++)
        for(var j=i+1;j<items.Count;j++)
        {
            var a=items[i];var b=items[j];
            if(a.Activa&&b.Activa&&a.Prioridad==b.Prioridad&&a.InicioUtc<b.FinUtc&&b.InicioUtc<a.FinUtc)
                throw new BusinessRuleException("Las temporadas activas con igual prioridad no pueden solaparse; cambia la prioridad o las fechas.");
        }
    }

    public static TemaProgramacionDto? Vigente(IEnumerable<TemaProgramacionDto> items, DateTimeOffset ahora) =>
        items.Where(x=>x.Activa&&x.InicioUtc<=ahora&&ahora<x.FinUtc)
            .OrderByDescending(x=>x.Prioridad).ThenBy(x=>x.Id).FirstOrDefault();

    public static DateTimeOffset? ProximoCambio(IEnumerable<TemaProgramacionDto> items, DateTimeOffset ahora) =>
        items.Where(x=>x.Activa).SelectMany(x=>new[]{x.InicioUtc,x.FinUtc}).Where(x=>x>ahora).Select(x=>(DateTimeOffset?)x).Min();

    public static TemaVisualDto Combinar(TemaVisualDto? tenantBase,TemaVisualDto plataformaBase,
        TemaProgramacionDto? global, TemaProgramacionDto? tenant)
    {
        if(tenant is not null)return tenant.Tema;
        var efectivo=IdentidadVisualEmpresaCodec.CombinarTema(tenantBase,global?.Tema??plataformaBase);
        if(global is not null&&tenantBase is not null)
        {
            // No se modifica un override guardado para acomodar una temporada global.
            // Si la mezcla no cumple el contraste, se conserva la herencia de la base sin temporada.
            try{TemaContrastePolicy.Validar(efectivo);}
            catch(BusinessRuleException){return IdentidadVisualEmpresaCodec.CombinarTema(tenantBase,plataformaBase);}
        }
        return efectivo;
    }
}
