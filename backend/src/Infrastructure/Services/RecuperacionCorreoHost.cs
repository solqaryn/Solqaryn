// QA only; autonomous process, no public listener and no Render SMTP tunnel.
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
public static class RecuperacionCorreoHost
{
    public static async Task EjecutarQaAsync()
    {
        var b=Host.CreateApplicationBuilder();
        if(Environment.GetEnvironmentVariable("RENDER")?.Equals("true",StringComparison.OrdinalIgnoreCase)==true||
            Environment.GetEnvironmentVariable("SOLQARYN_ENV")!="QA"||
            !b.Environment.IsStaging()||b.Configuration["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps"||
            !b.Configuration.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado")||
            !b.Configuration.GetValue<bool>("RecuperacionCorreo:CanalHabilitado")||
            b.Configuration["RecuperacionCorreo:RaizPublica"]!=b.Configuration["TiendaPublicacion:VpsPublicHost"]||
            b.Configuration["RecuperacionCorreo:OrigenAdministrativo"]!="https://"+b.Configuration["TiendaPublicacion:VpsAdminHost"])
            throw new InvalidOperationException("Trabajador QA de correo no autorizado.");
        if(!CanalCorreoEnsayoQa.Configurado(b.Configuration)&&
            !CorreoPredeterminadoQa.Acreditado(b.Configuration,true))
            throw new InvalidOperationException("Correo permanente de QA no acreditado.");
        var cs=b.Configuration.GetConnectionString("RecuperacionCorreo")??
            throw new InvalidOperationException("Conexión privada correo no configurada.");
        var mysql=new MySqlConnectionStringBuilder(cs);
        if(mysql.Database!="solqaryn_qa"||mysql.Server!="mysql"||mysql.SslMode!=MySqlSslMode.VerifyFull||
            mysql.AllowLoadLocalInfile||mysql.UserID!="solqaryn_qa_recovery_mail")
            throw new InvalidOperationException("Identidad privada QA de correo no acreditada.");
        // Do not log database SQL or SMTP protocol data; only generic lifecycle.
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
        switch(b.Configuration["RecuperacionCorreo:Proveedor"])
        {
            case "MicrosoftGraph":
                b.Services.AddSingleton(_=>GraphCorreoRecuperacion.CrearCliente());
                b.Services.AddSingleton<ITransporteCorreoRecuperacion,GraphCorreoRecuperacion>();
                break;
            case "Smtp":
                b.Services.AddSingleton<SmtpEmailService>();
                b.Services.AddSingleton<ITransporteCorreoRecuperacion,TransporteCorreoRecuperacion>();
                break;
            default:
                throw new InvalidOperationException("Proveedor de seguridad no acreditado.");
        }
        b.Services.AddSingleton<ICanalMotorRecuperacion>(sp=>CanalCorreoEnsayoQa.Configurado(b.Configuration)
            ?new CanalCorreoEnsayoQa(b.Configuration,sp.GetRequiredService<TimeProvider>())
            :new CanalCorreoTrabajador(b.Configuration));
        b.Services.AddSingleton<EntregaCorreoRecuperacion>();
        b.Services.AddSingleton<EntregaVerificacionContactoCorreo>();
        b.Services.AddHostedService<ServicioCorreoRecuperacion>();
        using var host=b.Build();await host.RunAsync();
    }
}
internal sealed class CanalCorreoTrabajador(IConfiguration cfg):ICanalMotorRecuperacion
{
    public bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool personal)
        =>canal==CanalContactoRecuperacion.Correo&&cfg.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado")&&
            cfg.GetValue<bool>("RecuperacionCorreo:CanalHabilitado");
}
internal sealed class ServicioCorreoRecuperacion(EntregaCorreoRecuperacion entrega,EntregaVerificacionContactoCorreo verificacion,ILogger<ServicioCorreoRecuperacion> log):BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while(!stoppingToken.IsCancellationRequested)
        {
            try{await entrega.ProcesarLoteAsync(stoppingToken);}
            catch(OperationCanceledException) when(stoppingToken.IsCancellationRequested){break;}
            catch(Exception){log.LogWarning("Cola privada de recuperación no disponible.");}
            try{await verificacion.ProcesarLoteAsync(stoppingToken);}
            catch(OperationCanceledException) when(stoppingToken.IsCancellationRequested){break;}
            catch(Exception){log.LogWarning("Cola privada de verificación no disponible.");}
            await Task.Delay(TimeSpan.FromSeconds(5),stoppingToken);
        }
    }
}
