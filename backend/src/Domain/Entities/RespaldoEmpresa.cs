namespace Solqaryn.Domain.Entities;

public enum EstadoRespaldoEmpresa { Pendiente=1, Procesando=2, Disponible=3, Fallido=4, Vencido=5 }

/// <summary>Configuración de agenda de una sola empresa. La vigencia, cuota y
/// frecuencia se comprueban de nuevo desde el plan al programar y ejecutar.</summary>
public sealed class AgendaRespaldoEmpresa
{
    private AgendaRespaldoEmpresa(){}
    public AgendaRespaldoEmpresa(int empresaId,int diaUtc,int horaUtc,bool activa)
    {
        if(empresaId<=0)throw new ArgumentOutOfRangeException(nameof(empresaId));
        EmpresaId=empresaId;Configurar(diaUtc,horaUtc,activa);
    }
    public int EmpresaId{get;private set;}
    public bool Activa{get;private set;}
    public int DiaUtc{get;private set;}
    public int HoraUtc{get;private set;}
    public string Version{get;private set;}="";
    public void Configurar(int diaUtc,int horaUtc,bool activa)
    {
        if(diaUtc is <0 or >6||horaUtc is <0 or >23)throw new ArgumentOutOfRangeException(nameof(diaUtc));
        DiaUtc=diaUtc;HoraUtc=horaUtc;Activa=activa;Version=Guid.NewGuid().ToString("N");
    }
    // Semana empieza lunes 00:00 UTC y el período no cambia si se modifica la agenda.
    public static DateTime Periodo(DateTime utc)
    {
        if(utc.Kind!=DateTimeKind.Utc)throw new ArgumentException("Se requiere UTC.");
        return utc.Date.AddDays(-((int)utc.DayOfWeek+6)%7);
    }
    public DateTime Vencimiento(DateTime utc)
    {
        var lunes=Periodo(utc);
        return lunes.AddDays((DiaUtc+6)%7).AddHours(HoraUtc);
    }
}
public sealed class TrabajoRespaldoEmpresa
{
    private TrabajoRespaldoEmpresa(){}
    public TrabajoRespaldoEmpresa(int empresaId,DateTime ahoraUtc)
    {
        if(empresaId<=0||ahoraUtc.Kind!=DateTimeKind.Utc)throw new ArgumentException("Alcance/fecha inválidos.");
        Id=Guid.NewGuid().ToString("N");EmpresaId=empresaId;PeriodoUtc=AgendaRespaldoEmpresa.Periodo(ahoraUtc);CreadoUtc=ahoraUtc;
        Estado=EstadoRespaldoEmpresa.Pendiente;Version=Guid.NewGuid().ToString("N");
    }
    public string Id{get;private set;}="";
    public int EmpresaId{get;private set;}
    public DateTime PeriodoUtc{get;private set;}
    public DateTime CreadoUtc{get;private set;}
    public EstadoRespaldoEmpresa Estado{get;private set;}
    public DateTime? InicioUtc{get;private set;}
    public DateTime? FinalUtc{get;private set;}
    public DateTime? ExpiraUtc{get;private set;}
    public DateTime? ArchivoEliminadoUtc{get;private set;}
    public string? Lease{get;private set;}
    public DateTime? LeaseHastaUtc{get;private set;}
    public int Intentos{get;private set;}
    public long? Bytes{get;private set;}
    public string? Sha256{get;private set;}
    public string? CodigoError{get;private set;}
    public string? ClaveVersion{get;private set;}
    public string Version{get;private set;}="";
    public string Tomar(DateTime ahoraUtc,TimeSpan duracion)
    {
        if(ahoraUtc.Kind!=DateTimeKind.Utc||duracion<=TimeSpan.Zero||duracion>TimeSpan.FromHours(2)||
            Intentos>=3||Estado is not (EstadoRespaldoEmpresa.Pendiente or EstadoRespaldoEmpresa.Procesando)||
            (Estado==EstadoRespaldoEmpresa.Procesando&&LeaseHastaUtc>ahoraUtc))throw new InvalidOperationException("Trabajo no disponible.");
        Estado=EstadoRespaldoEmpresa.Procesando;InicioUtc=ahoraUtc;Intentos++;
        Lease=Guid.NewGuid().ToString("N");LeaseHastaUtc=ahoraUtc.Add(duracion);CambiarVersion();return Lease;
    }
    // Tras el último intento sólo se permite conciliar un archivo ya finalizado.
    // No se autoriza volver a generar la copia.
    public string TomarParaConciliar(DateTime utc,TimeSpan duracion)
    {
        if(utc.Kind!=DateTimeKind.Utc||duracion<=TimeSpan.Zero||duracion>TimeSpan.FromHours(2)||
           Estado!=EstadoRespaldoEmpresa.Procesando||Intentos!=3||LeaseHastaUtc is null||LeaseHastaUtc>utc||
           string.IsNullOrWhiteSpace(ClaveVersion))throw new InvalidOperationException("Conciliación no disponible.");
        Lease=Guid.NewGuid().ToString("N");LeaseHastaUtc=utc.Add(duracion);CambiarVersion();return Lease;
    }
    public void AgotarLease(DateTime utc)
    {
        if(utc.Kind!=DateTimeKind.Utc||Estado!=EstadoRespaldoEmpresa.Procesando||Intentos!=3||LeaseHastaUtc is null||LeaseHastaUtc>utc)
            throw new InvalidOperationException("El trabajo aún tiene intentos o autoridad vigente.");
        Estado=EstadoRespaldoEmpresa.Fallido;Lease=null;LeaseHastaUtc=null;CodigoError="INTENTOS-AGOTADOS";FinalUtc=utc;CambiarVersion();
    }
    public void PrepararCifrado(string lease,DateTime utc,string version)
    {
        ExigirLease(lease,utc);
        if(string.IsNullOrWhiteSpace(version)||version.Length>40||version.Any(c=>!(char.IsAsciiLetterOrDigit(c)||c=='-')))throw new ArgumentException("Versión de cifrado inválida.");
        if(ClaveVersion is not null&&ClaveVersion!=version)throw new InvalidOperationException("No se cambia la clave del mismo trabajo.");
        if(ClaveVersion is null){ClaveVersion=version;CambiarVersion();}
    }
    private void ExigirLease(string lease,DateTime utc)
    {
        if(utc.Kind!=DateTimeKind.Utc||Estado!=EstadoRespaldoEmpresa.Procesando||lease!=Lease||LeaseHastaUtc is null||LeaseHastaUtc<=utc)
            throw new InvalidOperationException("Lease de respaldo vencido o ajeno.");
    }
    public void Completar(string lease,DateTime utc,long bytes,string sha256,string claveVersion,DateTime expira)
    {
        ExigirLease(lease,utc);
        if(bytes<=0||sha256.Length!=64||sha256.Any(c=>!Uri.IsHexDigit(c))||string.IsNullOrWhiteSpace(claveVersion)||
            claveVersion.Length>40||ClaveVersion!=claveVersion||expira.Kind!=DateTimeKind.Utc||expira<=utc)throw new ArgumentException("Evidencia de respaldo incompleta.");
        Estado=EstadoRespaldoEmpresa.Disponible;Bytes=bytes;Sha256=sha256.ToLowerInvariant();ClaveVersion=claveVersion;
        FinalUtc=utc;ExpiraUtc=expira;Lease=null;LeaseHastaUtc=null;CodigoError=null;CambiarVersion();
    }
    public void Fallar(string lease,DateTime utc,string codigo,bool reintentar)
    {
        ExigirLease(lease,utc);
        if(string.IsNullOrEmpty(codigo)||codigo.Length>40||codigo.Any(c=>!(char.IsAsciiLetterOrDigit(c)||c=='-')))throw new ArgumentException("Código de error inválido.");
        Estado=reintentar&&Intentos<3?EstadoRespaldoEmpresa.Pendiente:EstadoRespaldoEmpresa.Fallido;
        CodigoError=codigo;Lease=null;LeaseHastaUtc=null;FinalUtc=utc;CambiarVersion();
    }
    public void Vencer(DateTime utc)
    {
        if(utc.Kind!=DateTimeKind.Utc||Estado!=EstadoRespaldoEmpresa.Disponible||ExpiraUtc is null||ExpiraUtc>utc)throw new InvalidOperationException("Respaldo vigente.");
        Estado=EstadoRespaldoEmpresa.Vencido;CambiarVersion();
    }
    public void ConfirmarRetiro(DateTime utc)
    {
        if(utc.Kind!=DateTimeKind.Utc||Estado!=EstadoRespaldoEmpresa.Vencido||ExpiraUtc is null||ExpiraUtc>utc)
            throw new InvalidOperationException("Archivo aún retenido.");
        if(ArchivoEliminadoUtc is null){ArchivoEliminadoUtc=utc;CambiarVersion();}
    }
    private void CambiarVersion()=>Version=Guid.NewGuid().ToString("N");
}
