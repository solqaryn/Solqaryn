// Separate worker principal: no DDL or general business/credential privileges.
// Generate statements only for the explicitly reviewed QA or disposable schema.
using System.Text.RegularExpressions;
namespace Solqaryn.Infrastructure.Persistence;

public static class QaCorreoRecuperacionGrants
{
    public static IReadOnlyList<string> Para(string schema,string usuario,string host)
    {
        bool qa=schema=="solqaryn_qa"&&usuario=="solqaryn_qa_recovery_mail"&&host=="172.29.20.11";
        bool fixture=Regex.IsMatch(schema,@"\Atest_qa_auth04_[a-f0-9]{32}\z")&&
            Regex.IsMatch(usuario,@"\Aqa_mail_[a-f0-9]{16}\z")&&host=="%";
        if(!qa&&!fixture)throw new ArgumentException("Principal de correo no acreditado.");
        return CrearGrants(schema,usuario,host);
    }

    // AUTH-10 native temporary host process. Existing QA bridge gateway only;
    // does not broaden the container, other channels, or ordinary QA contracts.
    public static IReadOnlyList<string> ParaEnsayoHostingerTemporal(string schema,string usuario,string host)
    {
        if(schema!="solqaryn_qa"||usuario!="solqaryn_qa_recovery_mail"||host!="172.29.20.1")
            throw new ArgumentException("Principal temporal QA de Hostinger no acreditado.");
        return CrearGrants(schema,usuario,host);
    }

    // Candidato combinado: mismo principal temporal nativo del correo de QA.
    // La verificación añade solamente lectura de desafío/sesión y de su cola,
    // más UPDATE de los campos estrictos de entrega; no agrega permisos de negocio.
    public static IReadOnlyList<string> ParaEnsayoVerificacionHostingerTemporal(string schema,string usuario,string host)
    {
        if(schema!="solqaryn_qa"||usuario!="solqaryn_qa_recovery_mail"||host!="172.29.20.1")
            throw new ArgumentException("Principal temporal QA de verificación no acreditado.");
        return CrearGrantsVerificacion(schema,usuario,host);
    }

    public static IReadOnlyList<string> ParaFixtureVerificacion(string schema,string usuario,string host)
    {
        if(!Regex.IsMatch(schema,@"\Atest_qa_auth01_[a-f0-9]{32}\z")||
           !Regex.IsMatch(usuario,@"\Aqa_vmail_[a-f0-9]{16}\z")||host!="%")
            throw new ArgumentException("Principal descartable de verificación no acreditado.");
        return CrearGrantsVerificacion(schema,usuario,host);
    }

    private static IReadOnlyList<string> CrearGrantsVerificacion(string schema,string usuario,string host)
    {
        var grants=CrearGrants(schema,usuario,host).ToList();
        string principal=$"'{usuario}'@'{host}'";
        void Leer(string tabla,string columnas)=>grants.Add($"GRANT SELECT ({columnas}) ON `{schema}`.`{tabla}` TO {principal}");
        Leer("TiendaSesionesCliente","Id,CuentaClienteId,RevocadaUtc,ExpiraUtc");
        Leer("UsuarioDesafiosContacto","Id,UsuarioId,VersionSesion,Canal,Proposito,Estado,Intentos,Version,ClaveVersion,DestinoNonce,DestinoCifrado,DestinoTag,ComprobanteHmac,ConsentimientoUtc,ConsentimientoVersion,ExpiraUtc,CerradoUtc");
        Leer("CuentaClienteDesafiosContacto","Id,EmpresaId,CuentaClienteId,SesionClienteId,Canal,Proposito,Estado,Intentos,Version,ClaveVersion,DestinoNonce,DestinoCifrado,DestinoTag,ComprobanteHmac,ConsentimientoUtc,ConsentimientoVersion,ExpiraUtc,CerradoUtc");
        Leer("VerificacionContactoCorreoOutbox","DesafioId,UsuarioId,EmpresaId,CuentaClienteId,Estado,Intentos,Revision,LeaseId,LeaseHastaUtc,NoAntesUtc,ExpiraUtc,CerradoUtc,ClaveVersion,Nonce,Cifrado,Tag");
        grants.Add($"GRANT UPDATE (Estado,Revision,Intentos,LeaseId,LeaseHastaUtc,NoAntesUtc,CerradoUtc,ClaveVersion,Nonce,Cifrado,Tag) ON `{schema}`.`VerificacionContactoCorreoOutbox` TO {principal}");
        return grants;
    }

    // Only channel-specific validated entry points may invoke this builder.
    private static IReadOnlyList<string> CrearGrants(string schema,string usuario,string host)
    {
        if(!Regex.IsMatch(schema,@"\A[a-z0-9_]{1,64}\z")||!Regex.IsMatch(usuario,@"\A[a-z0-9_]{1,32}\z")||
            host is not ("%" or "172.29.20.1" or "172.29.20.11" or "172.29.20.12" or "172.29.20.13"))throw new ArgumentException("Principal de recuperación inválido.");
        var principal=$"'{usuario}'@'{host}'";
        var grants=new List<string>();
        void Select(string tabla,string columnas)=>grants.Add($"GRANT SELECT ({columnas}) ON `{schema}`.`{tabla}` TO {principal}");
        void SelectTabla(string tabla)=>grants.Add($"GRANT SELECT ON `{schema}`.`{tabla}` TO {principal}");
        Select("Usuarios","Id,NombreUsuario,Activo,Bloqueado,Eliminado,VersionSesion");
        Select("TiendaCuentasCliente","Id,EmpresaId,ClienteId,CorreoNormalizado,VersionCredencial,Activa");
        Select("Clientes","Id,EmpresaId,Activo");
        Select("Empresas","Id,Nombre,Activa,Eliminado");
        Select("Roles","Id,Nombre,Activo,Eliminado,Ambito,EmpresaId,EsAdministrador");
        Select("UsuarioEmpresas","UsuarioId,EmpresaId,RolId,Activa");
        Select("UsuarioRolesPlataforma","UsuarioId,RolId,Activa");
        Select("RolPermisos","RolId,PermisoId");
        Select("Permisos","Id,Ambito,Activo,Eliminado,Modulo,Accion");
        Select("TiendasPublicadas","EmpresaId,Slug,Principal,Publicada,SlugAutorizado,SubdominioAutorizado,DominioPropioAutorizado,SlugHabilitado,SubdominioHabilitado,DominioPropioHabilitado,SlugPrivadoHabilitado,SubdominioPrivadoHabilitado,DominioPropioPrivadoHabilitado,DominioPropio,DominioProveedorVerificado,DominioVerificadoUtc,DominioValidoHastaUtc");
        Select("PoliticasIntentosGlobales","Proposito");
        foreach(var tabla in new[]{"UsuarioContactosRecuperacion","CuentaClienteContactosRecuperacion","UsuarioRecuperacionDesafios","CuentaClienteRecuperacionDesafios"})SelectTabla(tabla);
        foreach(var tabla in new[]{"UsuarioRecuperacionOutbox","CuentaClienteRecuperacionOutbox"})
        {
            SelectTabla(tabla);
            grants.Add($"GRANT UPDATE (Estado,Revision,Intentos,LeaseId,LeaseHastaUtc,NoAntesUtc,CerradoUtc,ClaveVersion,Nonce,Cifrado,Tag) ON `{schema}`.`{tabla}` TO {principal}");
        }
        return grants;
    }
    internal static IReadOnlyList<string> ParaWhatsApp(string schema,string usuario,string host)
    {
        bool qa=schema=="solqaryn_qa"&&usuario=="solqaryn_qa_recovery_wa"&&host=="172.29.20.12";
        bool fixture=Regex.IsMatch(schema,@"\Atest_qa_auth05_[a-f0-9]{32}\z")&&
            Regex.IsMatch(usuario,@"\Aqa_wa_[a-f0-9]{16}\z")&&host=="%";
        if(!qa&&!fixture)throw new ArgumentException("Principal WhatsApp no acreditado.");
        return CrearGrants(schema,usuario,host);
    }
    internal static IReadOnlyList<string> ParaSms(string schema,string usuario,string host)
    {
        bool qa=schema=="solqaryn_qa"&&usuario=="solqaryn_qa_recovery_sms"&&host=="172.29.20.13";
        bool fixture=Regex.IsMatch(schema,@"\Atest_qa_auth06_[a-f0-9]{32}\z")&&
            Regex.IsMatch(usuario,@"\Aqa_sms_[a-f0-9]{16}\z")&&host=="%";
        if(!qa&&!fixture)throw new ArgumentException("Principal SMS no acreditado.");
        return CrearGrants(schema,usuario,host);
    }
}

public static class QaWhatsAppRecuperacionGrants
{
    public static IReadOnlyList<string> Para(string schema,string usuario,string host)
        =>QaCorreoRecuperacionGrants.ParaWhatsApp(schema,usuario,host);
}

public static class QaSmsRecuperacionGrants
{
    public static IReadOnlyList<string> Para(string schema,string usuario,string host)
        =>QaCorreoRecuperacionGrants.ParaSms(schema,usuario,host);
}
