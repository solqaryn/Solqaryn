namespace Solqaryn.Domain.Common;

/// <summary>Transiciones patrimoniales sin efectos de existencias, compras, pagos o contabilidad.</summary>
public static class ActivoCicloPolicy
{
    public const int Operativo=1, EnReparacion=2, EnMantenimiento=3, Dispuesto=4;
    public const int Asignar=1, Trasladar=2, Inspeccionar=3, Garantia=4, AbrirReparacion=5,
        CerrarReparacion=6, ProgramarMantenimiento=7, AbrirMantenimiento=8, CerrarMantenimiento=9, Disponer=10;
    public sealed record Proyeccion(int Estado,decimal? Kilometros,decimal? Horas,DateOnly? ProximaFecha,
        decimal? ProximosKilometros,decimal? ProximasHoras);
    public sealed record Evento(int Tipo,DateOnly Fecha,decimal? Kilometros,decimal? Horas,DateOnly? ProximaFecha,
        decimal? ProximosKilometros,decimal? ProximasHoras,decimal? Costo,int? Condicion,DateOnly? GarantiaHasta,
        bool Destino, bool Custodio, bool Evidencia);
    public static Proyeccion Inicial()=>new(Operativo,null,null,null,null,null);
    public static void Medida(decimal? n,string nombre)
    {
        if(n is <0 or >999999999999.99m || n.HasValue&&decimal.Round(n.Value,2)!=n)
            throw new ArgumentException(nombre+" inválido.");
    }
    public static Proyeccion Aplicar(Proyeccion previo,Evento d,int clase,DateOnly adquisicion,DateOnly? ultimaFecha,DateOnly hoy)
    {
        if(d.Tipo is <1 or >10||previo.Estado is <Operativo or >Dispuesto)
            throw new ArgumentException("Evento patrimonial inválido.");
        if(previo.Estado==Dispuesto)throw new ArgumentException("El activo está dispuesto; únicamente procede consultar el histórico.");
        if(d.Fecha==default||d.Fecha<adquisicion||d.Fecha>hoy||ultimaFecha.HasValue&&d.Fecha<ultimaFecha.Value)
            throw new ArgumentException("Fecha del evento fuera de la secuencia patrimonial.");
        Medida(d.Kilometros,"Kilometraje");Medida(d.Horas,"Horas");
        Medida(d.ProximosKilometros,"Próximo kilometraje");Medida(d.ProximasHoras,"Próximas horas");Medida(d.Costo,"Costo");
        if((d.Kilometros.HasValue||d.ProximosKilometros.HasValue)&&clase!=1)
            throw new ArgumentException("Kilometraje sólo para vehículos.");
        if((d.Horas.HasValue||d.ProximasHoras.HasValue)&&clase is not (1 or 2 or 3))
            throw new ArgumentException("Horas sólo para vehículos, maquinaria o equipos.");
        if(d.Kilometros.HasValue&&previo.Kilometros.HasValue&&d.Kilometros<previo.Kilometros||
           d.Horas.HasValue&&previo.Horas.HasValue&&d.Horas<previo.Horas)
            throw new ArgumentException("Las lecturas acumuladas no pueden retroceder.");
        if(d.Condicion is <1 or >5)throw new ArgumentException("Condición física inválida.");
        bool agenda=d.Tipo is ProgramarMantenimiento or CerrarMantenimiento;
        if(!agenda&&(d.ProximaFecha.HasValue||d.ProximosKilometros.HasValue||d.ProximasHoras.HasValue))
            throw new ArgumentException("La programación pertenece a mantenimiento.");
        if(d.Tipo==ProgramarMantenimiento&&d.ProximaFecha is null&&d.ProximosKilometros is null&&d.ProximasHoras is null)
            throw new ArgumentException("Indica al menos un umbral de mantenimiento.");
        var km=d.Kilometros??previo.Kilometros;var horas=d.Horas??previo.Horas;
        if(d.ProximaFecha.HasValue&&d.ProximaFecha.Value<=d.Fecha||
           d.ProximosKilometros.HasValue&&(!km.HasValue||d.ProximosKilometros<=km)||
           d.ProximasHoras.HasValue&&(!horas.HasValue||d.ProximasHoras<=horas))
            throw new ArgumentException("La próxima revisión debe ser posterior a la lectura o fecha actual.");
        if(d.Costo.HasValue&&d.Tipo is not (Garantia or CerrarMantenimiento or CerrarReparacion or Disponer))
            throw new ArgumentException("El costo sólo corresponde al cierre o disposición documentados.");
        if(d.Condicion.HasValue&&d.Tipo is not (Inspeccionar or CerrarMantenimiento or CerrarReparacion))
            throw new ArgumentException("La condición se registra mediante inspección o cierre documentado.");
        if(d.Tipo==Inspeccionar&&d.Condicion is null)throw new ArgumentException("Registra la condición inspeccionada.");
        if((d.Tipo==Garantia)!=d.GarantiaHasta.HasValue||d.GarantiaHasta.HasValue&&d.GarantiaHasta.Value<adquisicion)
            throw new ArgumentException("La garantía requiere una fecha válida.");
        if((d.Tipo==Trasladar)!=d.Destino||(d.Tipo==Asignar)!=d.Custodio)
            throw new ArgumentException("Destino y custodio corresponden sólo a su evento autorizado.");
        if((d.Tipo is Inspeccionar or Garantia or CerrarReparacion or CerrarMantenimiento or Disponer)&&!d.Evidencia)
            throw new ArgumentException("El evento exige evidencia privada del mismo activo.");
        int estado=d.Tipo switch
        {
            AbrirReparacion when previo.Estado==Operativo=>EnReparacion,
            CerrarReparacion when previo.Estado==EnReparacion=>Operativo,
            AbrirMantenimiento when previo.Estado==Operativo=>EnMantenimiento,
            CerrarMantenimiento when previo.Estado==EnMantenimiento=>Operativo,
            Disponer when previo.Estado==Operativo=>Dispuesto,
            Asignar or Trasladar or ProgramarMantenimiento when previo.Estado==Operativo=>Operativo,
            Inspeccionar or Garantia=>previo.Estado,
            _=>throw new ArgumentException("La transición no procede mientras existe una intervención abierta o no corresponde al estado.")
        };
        return new(estado,km,horas,estado==Dispuesto?null:agenda?d.ProximaFecha:previo.ProximaFecha,
            estado==Dispuesto?null:agenda?d.ProximosKilometros:previo.ProximosKilometros,
            estado==Dispuesto?null:agenda?d.ProximasHoras:previo.ProximasHoras);
    }
    public static bool Alerta(Proyeccion p,DateOnly hoy)=>p.Estado!=Dispuesto&&(
        p.ProximaFecha.HasValue&&p.ProximaFecha.Value<=hoy||
        p.ProximosKilometros.HasValue&&p.Kilometros.HasValue&&p.Kilometros.Value>=p.ProximosKilometros.Value||
        p.ProximasHoras.HasValue&&p.Horas.HasValue&&p.Horas.Value>=p.ProximasHoras.Value);
}
