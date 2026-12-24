import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptsDir, '..');
const featureDir = path.join(frontendDir, 'src/app/features/storefront');
const read = name => readFile(path.join(featureDir, name), 'utf8');

const [homeTs, homeHtml, homeScss, responsiveScss, productTs, paths, catalog, storeService, identityService, adminFormTs, adminProductModel, adminProductService] = await Promise.all([
  read('storefront.component.ts'),
  read('storefront.component.html'),
  read('storefront.component.scss'),
  read('storefront.responsive.scss'),
  read('storefront-productos.component.ts'),
  read('storefront.paths.ts'),
  read('storefront.catalog.ts'),
  read('storefront.service.ts'),
  read('storefront-identidad.service.ts'),
  readFile(path.join(frontendDir, 'src/app/features/productos/producto-form.component.ts'), 'utf8'),
  readFile(path.join(frontendDir, 'src/app/core/models/producto.model.ts'), 'utf8'),
  readFile(path.join(frontendDir, 'src/app/services/producto.service.ts'), 'utf8')
]);

const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

expect(homeTs.includes('StorefrontHeaderComponent'), 'El home debe reutilizar el header público certificado.');
expect(homeHtml.includes('<app-storefront-header'), 'La portada debe renderizar el header compartido.');
expect(homeHtml.includes('destinoSaltar="#contenido-principal"'), 'El skip link del home debe apuntar al contenido principal.');
expect(homeHtml.includes('(buscarSolicitado)="buscarCatalogo()"'), 'La búsqueda del home debe delegar en el catálogo canónico.');
expect(homeTs.includes('this.router.navigate([this.paths.productos]'), 'La búsqueda debe navegar al catálogo de la empresa.');
expect(homeTs.includes('this.paths.categoria(categoria.slug)'), 'Las categorías del home deben abrir su URL pública canónica.');
expect(homeTs.includes('this.paths.producto(producto.slug)'), 'Los destacados deben abrir su URL pública canónica.');
expect(homeTs.includes('navigateByUrl(this.paths.carrito'), 'El home debe conservar el carrito canónico de la empresa.');

for (const debt of [
  'filtrarProductos', 'OrdenCatalogo', 'precioMaximo', 'soloDisponibles', 'tamanoPagina',
  'totalPaginas', 'productosVisibles', 'filtrosAbiertos', 'cambiarPagina(', 'cambiarOrden(', 'cambiarPrecio('
]) {
  expect(!homeTs.includes(debt), `El home comercial no debe reintroducir lógica del catálogo: ${debt}.`);
}
expect(!homeTs.includes('this.servicio.obtenerCatalogo()'), 'El home no debe descargar el catálogo completo solo para construir la portada.');
expect(!homeTs.includes('this.carritoStore.hidratar('), 'El home no debe hidratar el carrito descargando el catálogo completo.');
expect(!homeTs.includes('this.carritoStore.reiniciarContexto()'), 'Cambiar la vista previa del home no debe borrar el estado global del carrito.');
expect(homeTs.includes('this.carritoStore.listo() ? this.carritoStore.totalUnidades() : null'), 'El header debe mostrar el carrito solo cuando el store ya está hidratado.');

for (const debt of ['class="catalog-layout"', 'class="filters"', 'class="catalog-toolbar"', 'class="pagination"', '(click)="agregar(']) {
  expect(!homeHtml.includes(debt), `La portada no debe duplicar UI del catálogo: ${debt}.`);
}
expect(homeHtml.includes('categories-section'), 'La portada debe incluir acceso comercial a categorías.');
expect(homeHtml.includes('id="catalogo" class="container hero"') && homeHtml.includes('@if (destacadoPrincipal(); as destacado)'), 'La portada debe mostrar un solo destacado real, sólo si existe.');
expect((homeHtml.includes('[galleryImages]="fotos(destacado)"') && homeHtml.includes('gallery.current()') && homeHtml.includes('destacado.nombre')) && homeHtml.includes('precioDestacado(destacado)') && homeHtml.includes('Ver producto'), 'El destacado real debe mostrar imagen, nombre, precio y una acción.');
for (const removed of ['Todo lo que buscas','hero-placeholder','hero-checkout','purchase-path','class="container benefits"','featured-grid']) expect(!homeHtml.includes(removed), 'La portada compacta no debe mostrar bloques genéricos, duplicados ni un destacado ficticio: ' + removed);
expect(homeHtml.includes('id="contacto"'), 'La portada debe conservar un punto de contacto público.');
expect(homeHtml.includes('@for (categoria of categoriasPortada()'), 'La portada debe limitar la muestra de categorías.');
expect(homeTs.includes('.filter(producto => producto.activo && producto.destacado && Boolean(producto.slug))'), 'Los destacados deben respetar explícitamente la marca destacado.');
expect(homeTs.includes('bootstrap.destacados') && homeTs.includes('.map(mapearProductoResumen)'), 'La carga inicial del home debe consumir destacados desde el bootstrap público.');
expect(homeTs.includes('bootstrap.categorias.map(mapearCategoriaTienda)'), 'La carga inicial del home debe consumir categorías desde el mismo bootstrap.');
expect(!homeTs.includes('.filter(p => p.disponible).slice(0, 3)'), 'No se deben fabricar destacados reales escogiendo productos disponibles arbitrarios.');
expect(storeService.includes('urlDestacados') && storeService.includes('/destacados'), 'El servicio debe separar el endpoint público de destacados.');
expect(storeService.includes('obtenerDestacados(limite = 4)'), 'El servicio debe conservar la lectura limitada de destacados para retries/rutas específicas.');
expect(storeService.includes('obtenerBootstrap(force = false)') && storeService.includes('/bootstrap'), 'El storefront debe exponer una única lectura bootstrap para la portada.');
expect(storeService.includes('shareReplay({ bufferSize: 1, refCount: false })'), 'El bootstrap debe deduplicarse entre consumidores simultáneos.');
expect(identityService.includes('cargaEnVuelo$') && identityService.includes('if (!force && this.cargaEnVuelo$) return this.cargaEnVuelo$'), 'La identidad debe compartir explícitamente el observable en vuelo entre consumidores concurrentes.');
expect(identityService.includes('shareReplay({ bufferSize: 1, refCount: false })'), 'La carga de identidad debe usar replay para evitar stampede concurrente.');
expect(storeService.includes('private categorias$?: Observable<CategoriaCatalogoPublico[]>') && storeService.includes('obtenerCategorias(force = false)'), 'Las categorías públicas deben conservar una lectura compartida entre rutas.');
expect(storeService.includes('if (this.categorias$ && !force) return this.categorias$;'), 'Las rutas deben reutilizar la misma respuesta de categorías mientras siga en memoria.');
expect(adminProductModel.includes('esDestacado?: boolean'), 'El modelo administrativo debe transportar la bandera de destacado sin romper consumidores legacy.');
expect(adminProductService.includes("formData.append('EsDestacado'"), 'El CRUD de productos debe enviar EsDestacado al backend.');
expect(adminFormTs.includes('esDestacado: [false]') && adminFormTs.includes('p.esDestacado === true'), 'El formulario administrativo debe permitir editar la bandera de destacado.');
expect(homeHtml.includes('Aún no hay productos marcados como destacados'), 'La fuente real sin destacados debe tener un estado comercial honesto.');
expect(homeHtml.indexOf('categories-section') < homeHtml.indexOf('featured-status') && homeHtml.includes('@if (!destacadoPrincipal())'), 'Sin destacado, las categorías aparecen directamente, antes del estado de destacados.');
expect(homeTs.includes('.slice(0, 1)') && homeTs.includes('obtenerDestacados(1)'), 'La portada debe limitar la selección al primer producto marcado y no fabricar destacados.');

expect(productTs.includes('filtrarProductos'), 'Los filtros deben permanecer en la página independiente de productos.');
expect(productTs.includes('tamanoPagina = 12'), 'La paginación debe permanecer en el catálogo independiente.');
expect(paths.includes("productos: '/tienda/productos'"), 'Debe conservarse la ruta canónica del catálogo.');
expect(paths.includes("categorias: '/tienda/categorias'"), 'Debe conservarse la ruta canónica de categorías.');
expect(catalog.includes('destacado: Boolean(producto.esDestacado)'), 'El mapper debe conservar la marca de destacado del contrato público.');

for (const [name, scss] of [['home', homeScss], ['responsive', responsiveScss]]) {
  expect(!/#[0-9a-f]{3,8}\b/i.test(scss), `${name} no debe introducir colores hexadecimales propios.`);
  expect(!/\brgb(?:a)?\s*\(/i.test(scss), `${name} no debe introducir colores RGB propios.`);
  expect(!/\bhsl(?:a)?\s*\(/i.test(scss), `${name} no debe introducir colores HSL propios.`);
}
expect(homeScss.includes('var(--color-bg)') && homeScss.includes('var(--color-surface)') && homeScss.includes('var(--color-primary)'), 'El home debe usar los tokens del tema empresarial.');
expect(homeScss.includes('var(--color-button)') && homeScss.includes('var(--shadow-card)'), 'Botones y elevación deben seguir el tema configurado.');
expect(responsiveScss.includes('@media (min-width: 381px)') && !/@media\s*\(\s*max-width/i.test(responsiveScss), 'La portada debe usar móvil estrecho como baseline y expandirse con min-width.');
expect(homeScss.includes('min-height: 44px'), 'Los CTA deben conservar objetivos táctiles de al menos 44px.');

for (const forbidden of ['authGuard', 'permisoGuard', 'ProductosListComponent', 'CategoriasListComponent']) {
  expect(!homeTs.includes(forbidden) && !homeHtml.includes(forbidden), `La portada pública no debe depender de ${forbidden}.`);
}

if (failures.length) {
  console.error('Fase 7 — validación de home comercial FALLÓ:');
  failures.forEach(failure => console.error(`- ${failure}`));
  process.exit(1);
}

console.info('Fase 7 — home comercial: bootstrap único, portada ligera, destacados persistidos y limitados, navegación canónica, carrito compartido, tema y límites aprobados.');
