namespace Solqaryn.Application.DTOs;

/// <summary>Configuración administrativa: no contiene identidad individual ni contador.</summary>
public sealed record PoliticaIntentosValoresDto(int Umbral,int VentanaSegundos,int BloqueoBaseSegundos,int BloqueoMaximoSegundos);
public sealed record PoliticaIntentosVistaDto(string Proposito,PoliticaIntentosValoresDto Valores,
    PoliticaIntentosValoresDto LimitesPlataforma,long RevisionGlobal,long? RevisionEmpresa,
    bool Heredada,bool AjustadaPorLimites,DateTime ActualizadaUtc);
/// <summary>Revisiones explícitas; el tenant nunca se recibe del cliente.</summary>
public sealed record GuardarPoliticaIntentosDto(PoliticaIntentosValoresDto Valores,long RevisionGlobal,long? RevisionEmpresa);
public sealed record RestaurarPoliticaIntentosDto(long RevisionGlobal,long RevisionEmpresa);
