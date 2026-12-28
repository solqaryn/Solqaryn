namespace Solqaryn.Domain.Entities;

public enum TipoSeccionVitrina { Oferta=1, Descuento=2, Promocion=3, Temporada=4, Liquidacion=5, MasVendido=6 }
public enum EstadoCampanaVitrina { Borrador=1, Publicada=2, Pausada=3 }
public enum ModoCampanaVitrina { Manual=1, Automatico=2 }

/// <summary>Autoridad de publicación, nunca de precios, impuestos, stock o descuentos.</summary>
public sealed class CampanaVitrina
{
    public int Id { get; set; }
    public int EmpresaId { get; set; }
    public TipoSeccionVitrina Tipo { get; set; }
    public EstadoCampanaVitrina Estado { get; set; }
    public ModoCampanaVitrina Modo { get; set; }
    public string Titulo { get; set; } = "";
    public int Prioridad { get; set; }
    public int Limite { get; set; }
    public DateTime? InicioUtc { get; set; }
    public DateTime? FinUtc { get; set; }
    public long Version { get; set; }
    public DateTime ActualizadaUtc { get; set; }
    public ICollection<CampanaVitrinaProducto> Productos { get; set; } = new List<CampanaVitrinaProducto>();
    public ICollection<CampanaVitrinaCategoria> Categorias { get; set; } = new List<CampanaVitrinaCategoria>();
}
public sealed class CampanaVitrinaProducto
{
    public int EmpresaId { get; set; }
    public int CampanaId { get; set; }
    public int ProductoId { get; set; }
}
public sealed class CampanaVitrinaCategoria
{
    public int EmpresaId { get; set; }
    public int CampanaId { get; set; }
    public int CategoriaId { get; set; }
}
