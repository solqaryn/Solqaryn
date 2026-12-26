using Solqaryn.API.Middleware;
using Xunit;
namespace Solqaryn.Tests;
public sealed class QaAuth01FachadaTests
{
 [Fact] public void Fachada_publica_exclusivamente_acciones_propias()
 {
    var ruta="/tienda/cuenta/contactos-recuperacion";
    Assert.True(PublicStoreAddressBinding.Allowed("GET",ruta));
    foreach(var accion in new[]{"solicitar","confirmar","revocar"})
    {
        Assert.True(PublicStoreAddressBinding.Allowed("POST",ruta+"/"+accion));
        Assert.False(PublicStoreAddressBinding.Allowed("GET",ruta+"/"+accion));
    }
    foreach(var x in new[]{ruta+"/1",ruta+"/confirmar/1",ruta+"/../perfil", "/perfil/contactos-recuperacion",ruta+"/exportar"})
      foreach(var verbo in new[]{"GET","POST","PUT","DELETE"})Assert.False(PublicStoreAddressBinding.Allowed(verbo,x));
    Assert.False(PublicStoreAddressBinding.Allowed("PUT",ruta));
    Assert.False(PublicStoreAddressBinding.Allowed("DELETE",ruta));
 }
}
