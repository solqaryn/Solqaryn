using System.Security.Cryptography;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Directorio de respaldo dedicado montado fuera de la raíz web.
/// Sólo el trabajador tiene escritura; el servicio HTTP tiene lectura y el
/// identificador se resuelve después de autorizar la empresa y el trabajo.</summary>
public sealed class TenantBackupFileStore
{
    private readonly string raiz;
    public TenantBackupFileStore(string root)
    {
        if(string.IsNullOrWhiteSpace(root)||!Path.IsPathFullyQualified(root))throw new ArgumentException("Ruta de respaldo inválida.");
        raiz=Path.GetFullPath(root);
        if(!Directory.Exists(raiz)||new DirectoryInfo(raiz).LinkTarget is not null)throw new InvalidOperationException("Volumen de respaldo privado no provisionado.");
    }
    private string Ruta(int empresa,Guid job,string? lease=null)
    {
        if(empresa<=0||job==Guid.Empty||lease is not null&&!Guid.TryParseExact(lease,"N",out _))throw new ArgumentException("Identificador de respaldo inválido.");
        return Path.Combine(raiz,empresa.ToString(System.Globalization.CultureInfo.InvariantCulture),job.ToString("N")+(lease is null?".sqbk":"."+lease+".part"));
    }
    private void ExigirDirectorio(string path,bool crear)
    {
        var d=Path.GetDirectoryName(path)!;
        if(crear&&!Directory.Exists(d))
        {
            if(OperatingSystem.IsLinux())Directory.CreateDirectory(d,UnixFileMode.UserRead|UnixFileMode.UserWrite|UnixFileMode.UserExecute);
            else Directory.CreateDirectory(d);
        }
        if(!Directory.Exists(d)||new DirectoryInfo(d).LinkTarget is not null)throw new InvalidOperationException("Directorio de tenant no verificable.");
    }
    private static bool ContieneRuta(string root,string ruta)
    {
        var r=Path.GetRelativePath(root,ruta);
        return r=="."||(!Path.IsPathRooted(r)&&r!=".."&&!r.StartsWith(".."+Path.DirectorySeparatorChar,StringComparison.Ordinal));
    }
    public bool ExisteFinal(int empresa,Guid job)
    {
        var path=Ruta(empresa,job);
        if(!Directory.Exists(Path.GetDirectoryName(path)!))return false;
        ExigirDirectorio(path,false);return File.Exists(path)||new FileInfo(path).LinkTarget is not null;
    }
    public Stream CrearTemporal(int empresa,Guid job,string lease,long reservaBytes)
    {
        var path=Ruta(empresa,job,lease);ExigirDirectorio(path,true);
        var drive=DriveInfo.GetDrives().Where(d=>d.IsReady&&ContieneRuta(d.RootDirectory.FullName,raiz)).OrderByDescending(d=>d.RootDirectory.FullName.Length).FirstOrDefault()??throw new IOException("No se verificó el volumen de respaldo.");
        // Mantener margen para MySQL, sistema y otros servicios del mismo VPS.
        const long margen=4L*1024*1024*1024;
        if(reservaBytes<=0||drive.AvailableFreeSpace<margen||reservaBytes>drive.AvailableFreeSpace-margen)
            throw new IOException("Capacidad disponible de respaldo insuficiente.");
        var options=new FileStreamOptions{Mode=FileMode.CreateNew,Access=FileAccess.Write,Share=FileShare.None,Options=FileOptions.Asynchronous|FileOptions.SequentialScan};
        if(OperatingSystem.IsLinux())options.UnixCreateMode=UnixFileMode.UserRead|UnixFileMode.UserWrite;
        return new FileStream(path,options);
    }
    public async Task<(long Bytes,string Sha256)> VerificarTemporalAsync(int empresa,Guid job,string lease,byte[] master,long limite,CancellationToken ct)
    {
        return await VerificarArchivoAsync(Ruta(empresa,job,lease),empresa,job,master,limite,ct);
    }
    public Task<(long Bytes,string Sha256)> VerificarFinalAsync(int empresa,Guid job,byte[] master,long limite,CancellationToken ct)
        =>VerificarArchivoAsync(Ruta(empresa,job),empresa,job,master,limite,ct);
    private async Task<(long Bytes,string Sha256)> VerificarArchivoAsync(string path,int empresa,Guid job,byte[] master,long limite,CancellationToken ct)
    {
        ExigirDirectorio(path,false);
        if(new FileInfo(path).LinkTarget is not null)throw new IOException("Archivo de respaldo no permitido.");
        await using var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read,65536,FileOptions.Asynchronous|FileOptions.SequentialScan);
        await TenantBackupArchiveCrypto.ReadVerifiedAsync(stream,Stream.Null,master,empresa,job,limite,ct);
        stream.Position=0;var hash=Convert.ToHexString(await SHA256.HashDataAsync(stream,ct)).ToLowerInvariant();
        return(stream.Length,hash);
    }
    // Usar sólo tras verificar cifrado y retener el lease. Un trabajo nunca
    // sobrescribe el respaldo final de una ejecución válida.
    public void Publicar(int empresa,Guid job,string lease)
    {
        var src=Ruta(empresa,job,lease);var dst=Ruta(empresa,job);
        ExigirDirectorio(src,false);
        if(new FileInfo(src).LinkTarget is not null)throw new IOException("Archivo de respaldo no permitido.");
        File.Move(src,dst,false);
    }
    public async Task<Stream> AbrirVerificadoAsync(int empresa,Guid job,string sha256,byte[] master,long limite,CancellationToken ct)
    {
        var path=Ruta(empresa,job);ExigirDirectorio(path,false);
        if(new FileInfo(path).LinkTarget is not null)throw new IOException("Archivo de respaldo no permitido.");
        var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read,65536,FileOptions.Asynchronous|FileOptions.SequentialScan);
        try
        {
            var hash=Convert.ToHexString(await SHA256.HashDataAsync(stream,ct)).ToLowerInvariant();
            if(!CryptographicOperations.FixedTimeEquals(Convert.FromHexString(hash),Convert.FromHexString(sha256)))throw new CryptographicException("Huella de respaldo no coincide.");
            stream.Position=0;
            await TenantBackupArchiveCrypto.ReadVerifiedAsync(stream,Stream.Null,master,empresa,job,limite,ct);
            stream.Position=0;
            return stream;
        }
        catch{await stream.DisposeAsync();throw;}
    }
    // Retiro sólo tras un estado Vencido confirmado en base. No tocar
    // enlaces simbólicos ni sustituir objetos inesperados.
    public void EliminarVencido(int empresa,Guid job)
    {
        var path=Ruta(empresa,job);
        if(!Directory.Exists(Path.GetDirectoryName(path)!))return;
        ExigirDirectorio(path,false);
        if(new FileInfo(path).LinkTarget is not null)throw new IOException("Archivo de respaldo no permitido.");
        if(File.Exists(path))File.Delete(path);
    }
    public void EliminarTemporal(int empresa,Guid job,string lease)
    {
        var path=Ruta(empresa,job,lease);ExigirDirectorio(path,false);
        if(File.Exists(path)&&new FileInfo(path).LinkTarget is null)File.Delete(path);
    }
}
