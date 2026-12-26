// AUTH-05: Hostinger QA sandbox worker, no HTTP listener or commercial credentials.
using MySql.EntityFrameworkCore.Extensions;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

public static class RecuperacionWhatsAppHost
{
    public static async Task EjecutarQaAsync()
    {
        var b=Host.CreateApplicationBuilder();
        if(Environment.GetEnvironmentVariable("RENDER")?.Equals("true",StringComparison.OrdinalIgnoreCase)==true||
            Environment.GetEnvironmentVariable("SOLQARYN_ENV")!="QA"||!b.Environment.IsStaging()||
            b.Configuration["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps"||
            b.Configuration["RecuperacionWhatsApp:Modo"]!="SandboxQa"||
            !b.Configuration.GetValue<bool>("RecuperacionWhatsApp:TrabajadorHabilitado")||
            !b.Configuration.GetValue<bool>("RecuperacionWhatsApp:CanalHabilitado")||
            b.Configuration.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado")||
            b.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
            throw new InvalidOperationException("Trabajador QA de WhatsApp no autorizado.");
        var cs=b.Configuration.GetConnectionString("RecuperacionWhatsApp")??
            throw new InvalidOperationException("Conexión privada WhatsApp no configurada.");
        var mysql=new MySqlConnectionStringBuilder(cs);
        if(mysql.Database!="solqaryn_qa"||mysql.Server!="mysql"||mysql.SslMode!=MySqlSslMode.VerifyFull||
            mysql.AllowLoadLocalInfile||mysql.UserID!="solqaryn_qa_recovery_wa")
            throw new InvalidOperationException("Identidad privada QA de WhatsApp no acreditada.");
        b.Logging.ClearProviders();b.Logging.AddSimpleConsole();b.Logging.SetMinimumLevel(LogLevel.Warning);
        b.Logging.AddFilter("Microsoft.EntityFrameworkCore",LogLevel.None);
        b.Services.AddHttpContextAccessor();
        b.Services.AddDbContext<AppDbContext>(o=>o.UseMySQL(cs));
        b.Services.AddSingleton(TimeProvider.System);
        b.Services.AddSingleton<ContactoRecuperacionClaves>();
        b.Services.AddScoped<ITiendaDireccionLectura,TiendaDireccionLectura>();
        b.Services.AddScoped<TiendaDireccionResolver>();
        b.Services.AddScoped<ResolverRutaRecuperacion>();
        b.Services.AddScoped<ResolverPropietarioRecuperacion>();
        b.Services.AddScoped<RecuperacionBloqueos>();
        b.Services.AddSingleton(_=>WhatsAppRecuperacionMeta.CrearCliente());
        b.Services.AddSingleton<ITransporteWhatsAppRecuperacion,WhatsAppRecuperacionMeta>();
        b.Services.AddSingleton<ICanalMotorRecuperacion,CanalWhatsAppTrabajador>();
        b.Services.AddSingleton<EntregaWhatsAppRecuperacion>();
        b.Services.AddHostedService<ServicioWhatsAppRecuperacion>();
        using var host=b.Build();await host.RunAsync();
    }
}
internal sealed class CanalWhatsAppTrabajador(IConfiguration cfg):ICanalMotorRecuperacion
{
    public bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool personal)=>
        canal==CanalContactoRecuperacion.WhatsApp&&ConfiguracionWhatsAppSeguridad.Resolver(cfg,new(empresaEntrada,personal)) is not null;
}
internal sealed class ServicioWhatsAppRecuperacion(EntregaWhatsAppRecuperacion entrega,ILogger<ServicioWhatsAppRecuperacion> log):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while(!stoppingToken.IsCancellationRequested)
        {
            try{await entrega.ProcesarLoteAsync(stoppingToken);}
            catch(OperationCanceledException) when(stoppingToken.IsCancellationRequested){break;}
            catch(Exception){log.LogWarning("Cola privada de WhatsApp no disponible.");}
            await Task.Delay(TimeSpan.FromSeconds(5),stoppingToken);
        }
    }
}
