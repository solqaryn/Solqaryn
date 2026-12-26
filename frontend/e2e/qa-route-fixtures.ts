import { request as playwrightRequest } from '@playwright/test';

export type PaymentMethodFixture = Readonly<{ id: number; codigo: string; nombre: string }>;
export type RouteFixture = { url: string; paymentMethod?: PaymentMethodFixture } | { error: string };

// Use the exact persisted identity, never a name-only match or a legacy enum.
export function matchesActivePaymentMethod(value: unknown, expected: PaymentMethodFixture): boolean {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return item.id === expected.id && item.codigo === expected.codigo &&
    item.nombre === expected.nombre && item.activo === true;
}

// Diagnostics expose only counts/types and comparisons of synthetic records.
export function paymentCatalogDiagnostic(value: unknown, expected: PaymentMethodFixture): string {
  if (!Array.isArray(value)) return 'catalogueType=' + typeof value;
  const sameId = value.filter(item => item?.id === expected.id);
  return JSON.stringify({
    count: value.length,
    sameId: sameId.length,
    matchingCode: value.filter(item => item?.codigo === expected.codigo).length,
    matchingName: value.filter(item => item?.nombre === expected.nombre).length,
    activeTypes: [...new Set(value.map(item => typeof item?.activo))],
    activeTrue: value.filter(item => item?.activo === true).length,
    exactMatch: sameId.filter(item => matchesActivePaymentMethod(item, expected)).length
  });
}
export type RouteFixtureManifest = Record<string, RouteFixture>;
export const FIXTURE_ENV = 'QA_ROUTE_FIXTURE_MANIFEST';

// Only the isolated QA runner may create these records. No mocks, direct
// commercial SQL writes, external messages or payment-provider calls.
export async function prepareRouteFixtures(): Promise<void> {
  const connection = process.env.ConnectionStrings__DefaultConnection || '';
  if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
      process.env.E2E_TENANT_ID !== '1' || process.env.PHASE7_API_URL !== 'http://127.0.0.1:5005' ||
      !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(connection)) {
    throw new Error('Fixtures comerciales denegados fuera de MySQL desechable QA.');
  }

  const families = {
    saas: ['/configuracion'],
    common: ['/productos/1', '/productos/1/editar', '/productos/1/variantes',
      '/sucursales/1/editar', '/almacenes/1/editar'],
    clientes: ['/clientes/1/editar'],
    seguridad: ['/usuarios/1', '/usuarios/1/editar', '/roles/1/editar', '/impuestos/1/editar'],
    inventarioIdentidad: ['/inventario/existencias/1/editar', '/inventario/trazabilidad/1'],
    catalogos: ['/categorias/1/editar', '/ubicaciones-almacen/1/editar', '/proveedores/1/editar', '/descuentos/1/editar', '/tipo-clientes/1/editar'],
    transferencias: ['/inventario/transferencias/1', '/inventario/transferencias/1/editar'],
    reservas: ['/inventario/reservas/1', '/inventario/reservas/1/editar'],
    costeo: ['/inventario/costeo'],
    inventario: ['/inventario/conteos/1', '/inventario/conteos/1/editar',
      '/inventario/ajustes/1', '/inventario/ajustes/1/editar'],
    sales: ['/ventas/1', '/ventas/1/editar', '/facturas/1', '/facturas/1/pagos'],
    devolucionesCliente: ['/devoluciones-clientes/1'],
    creditoCliente: ['/notas-credito-cliente/1'],
    creditoProveedor: ['/notas-credito-proveedor/1', '/notas-credito-proveedor/1/editar'],
    preparacion: ['/pedidos-venta/1/preparacion'],
    quotes: ['/cotizaciones/1', '/cotizaciones/1/editar', '/pedidos-venta/1', '/pedidos-venta/1/editar'],
    purchases: ['/compras/1', '/compras/1/editar', '/ordenes-compra/1/editar',
      '/ordenes-compra/1/three-way-match', '/recepciones-compra/1', '/facturas-proveedor/1',
      '/facturas-proveedor/1/editar', '/devoluciones-proveedor/1', '/devoluciones-proveedor/1/editar']
  } as const;
  const manifest: RouteFixtureManifest = Object.fromEntries(
    Object.values(families).flat().map(route => [route, { error: 'Fixture no preparado.' }])
  );
  const api = await playwrightRequest.newContext({ baseURL: 'http://127.0.0.1:5005', timeout: 12000 });
  let auth: Record<string, string> = {};
  let stage = 'login';
  let operation = 0;
  let lastStatus: number | undefined;
  const nonce = Date.now().toString(36);
  const sku = ('QA-' + nonce).toUpperCase();
  const label = 'QA matriz ' + nonce;

  // Do not publish response bodies, credentials or request headers in artifacts.
  async function call(path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' = 'GET',
      data?: Record<string, unknown>, multipart?: Record<string, string>): Promise<any> {
    stage = method + ' ' + path;
    lastStatus = undefined;
    const response = await api.fetch(path, {
      method, headers: { ...auth, ...(method === 'POST' ? { 'Idempotency-Key': 'qa-' + nonce + '-' + (++operation) } : {}) },
      data, multipart, maxRedirects: 0
    });
    lastStatus = response.status();
    if (!response.ok()) throw new Error('HTTP ' + lastStatus);
    const payload = await response.json();
    if (payload?.success !== true && payload?.Success !== true) throw new Error('Respuesta sin éxito');
    const value = payload.data ?? payload.Data;
    if (value == null) throw new Error('Respuesta sin datos');
    return value;
  }
  function idOf(value: any): number {
    const id = Number(value?.id ?? value?.Id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Identificador no válido');
    return id;
  }
  function detailId(value: any): number {
    if (!Array.isArray(value?.detalles) || value.detalles.length !== 1) throw new Error('Detalle no materializado');
    return idOf(value.detalles[0]);
  }
  async function persisted(path: string, id: number): Promise<any> {
    const row = await call(path + '/' + id);
    if (idOf(row) !== id) throw new Error('Identidad de registro incorrecta');
    return row;
  }
  function bind(route: string, url: string, paymentMethod?: PaymentMethodFixture): void {
    if (!(route in manifest) || !url.startsWith('/') || url.startsWith('//')) throw new Error('Ruta fixture fuera del catálogo');
    if (route === '/facturas/1/pagos' && !paymentMethod) throw new Error('Método de pago no acreditado para factura');
    manifest[route] = paymentMethod ? { url, paymentMethod } : { url };
  }
  async function family(routes: readonly string[], fn: () => Promise<void>): Promise<void> {
    try { await fn(); }
    catch {
      const reason = 'Fixture real no acreditado: ' + stage + (lastStatus === undefined ? '' : ' (HTTP ' + lastStatus + ')');
      for (const route of routes) if ('error' in manifest[route]) manifest[route] = { error: reason };
      console.warn('[qa-fixtures] ' + reason);
    }
  }

  try {
    if (!process.env.PHASE7_ADMIN_USERNAME || !process.env.PHASE7_ADMIN_PASSWORD) throw new Error('Credenciales CI ausentes');
    // Seed the normalized references via the actual platform API, using only
    // the separate disposable platform identity. No real destination or PII.
    const platform = await call('/auth/login', 'POST', { accesoDirecto: true, nombreUsuario: process.env.SeedAdmin__Username, password: process.env.SeedAdmin__Password });
    if (platform.sesionPlataforma !== true || typeof platform.token !== 'string') throw new Error('Identidad global sintética no acreditada');
    auth = { Authorization: 'Bearer ' + platform.token };
    const source = idOf(await call('/geografia/plataforma/fuentes', 'POST', { proveedor: 'Fixture sintético QA', version: '1', documento: 'QA recuperación de homologación', licencia: 'Prueba interna', sha256: 'd'.repeat(64) }));
    const ref = async (tipo: number, codigo: string, nombre: string | null) => idOf(await call('/geografia/plataforma/referencias/' + tipo, 'POST', { codigo, nombre, fuenteId: source }));
    const region = await ref(1, '029', 'Región sintética QA');
    const prefijo = await ref(2, '1', null);
    const idioma = await ref(3, 'en', 'Idioma QA');
    const moneda = await ref(4, 'USD', 'Moneda QA');
    const zona = await ref(5, 'America/New_York', null);
    const refs = (referenciaId: number) => [{ referenciaId, fuenteId: source }];
    const pais = (await call('/geografia/plataforma/paises', 'POST', { isoAlfa2: 'US', isoAlfa3: 'USA', nombre: 'País fixture US', regionId: region, fuenteId: source, prefijos: refs(prefijo), idiomas: refs(idioma), monedas: refs(moneda), zonasHorarias: refs(zona) })).pais;
    const phone = await call('/geografia/telefonia/plataforma', 'POST', { paisId: idOf(pais), prefijoId: prefijo, fuenteId: source, rangos: [{ prefijoNacional: '202', longitudMin: 10, longitudMax: 10, troncal: null }] });
    const phoneActive = await call('/geografia/telefonia/plataforma/' + idOf(phone.regla) + '/activar', 'PATCH', { revision: phone.regla.revision });
    if (!phoneActive.activa) throw new Error('Regla telefónica sintética no activada');
    const docType = idOf(await call('/geografia/documentos/plataforma/tipos', 'POST', { paisId: idOf(pais), codigo: 'FISCAL_QA', nombre: 'Documento sintético QA', fiscal: true, personal: false, fuenteId: source }));
    const doc = await call('/geografia/documentos/plataforma/reglas', 'POST', { tipoDocumentoId: docType, fuenteId: source, mascaraCanonica: 'AANNNN', separadores: '-', longitudMin: 6, longitudMax: 6, algoritmoChecksum: null, obligatorioEnTramiteFiscal: false });
    const docActive = await call('/geografia/documentos/plataforma/reglas/' + doc.regla.reglaId + '/activar', 'PATCH', { revision: doc.regla.revision });
    if (!docActive.activa) throw new Error('Regla documental sintética no activada');
    auth = {};
    const login = await call('/auth/login', 'POST', { nombreUsuario: process.env.PHASE7_ADMIN_USERNAME, password: process.env.PHASE7_ADMIN_PASSWORD });
    if (typeof login.token !== 'string' || !login.token) throw new Error('Login sin JWT');
    auth = { Authorization: 'Bearer ' + login.token, 'X-Empresa-Id': '1' };
    await call('/tenant-context/1');
    const tel = await call('/geografia/telefonia/vigentes?buscar=US');
    if (!tel.items.some((x: any) => x.id === phoneActive.regla.id)) throw new Error('Regla telefónica no visible en contexto autorizado');
    const docs = await call('/geografia/documentos/vigentes');
    if (!docs.items.some((x: any) => x.reglaId === docActive.regla.reglaId)) throw new Error('Regla documental no visible en contexto autorizado');
    process.env.QA_FIXTURE_PHONE = JSON.stringify(phoneActive.regla);
    process.env.QA_FIXTURE_DOCUMENT = JSON.stringify(docActive.regla);
    let productoId = 0, varianteId = 0, almacenId = 0, sucursalId = 0;
    await family(families.common, async () => {
      sucursalId = idOf(await call('/sucursales', 'POST', { codigo: 'QA-' + nonce, nombre: label, direccion: 'Datos de prueba CI', zonaHoraria: 'America/Tegucigalpa' }));
      await persisted('/sucursales', sucursalId);
      bind('/sucursales/1/editar', '/sucursales/' + sucursalId + '/editar');
      almacenId = idOf(await call('/almacenes', 'POST', { sucursalId, codigo: 'ALM-' + nonce, nombre: label, tipo: 'Bodega' }));
      await persisted('/almacenes', almacenId);
      bind('/almacenes/1/editar', '/almacenes/' + almacenId + '/editar');
      const colorId = idOf(await call('/colores', 'POST', { nombre: label, descripcion: 'Fixture QA aislado', codigoVisual: '#355C7D', orden: 92 }));
      productoId = idOf(await call('/productos', 'POST', undefined, {
        Nombre: label, Descripcion: 'Producto representativo de CI', AlmacenInicialId: String(almacenId),
        Cantidad: '30', Costo: '100', Precio: '180', UmbralStockBajo: '2',
        'Variantes[0].ColorId': String(colorId), 'Variantes[0].Sku': sku,
        'Variantes[0].Cantidad': '30', 'Variantes[0].Costo': '100', 'Variantes[0].Precio': '180',
        'Variantes[0].UmbralStockBajo': '2', 'Variantes[0].Activo': 'true'
      }));
      await persisted('/productos', productoId);
      const variantes = await call('/productos/' + productoId + '/variantes');
      if (!Array.isArray(variantes)) throw new Error('Variantes no materializadas');
      // ProductoVarianteService.NormalizarSku persists uppercase identifiers.
      const candidatas = variantes.filter((v: any) =>
        v.sku === sku && v.activo === true && v.esTecnica === false &&
        Number(v.productoId) === productoId && Number(v.colorId) === colorId && Number(v.cantidad) === 30);
      if (candidatas.length !== 1) throw new Error('Variante comercial persistida no acreditada');
      const variante = await call('/productos/' + productoId + '/variantes/' + idOf(candidatas[0]));
      if (variante.sku !== sku || Number(variante.productoId) !== productoId || variante.activo !== true) {
        throw new Error('Lectura persistida de variante no coincide');
      }
      varianteId = idOf(variante);
      process.env.QA_ROUTE_FIXTURE_PRODUCT_SKU = sku;
      for (const suffix of ['', '/editar', '/variantes']) bind('/productos/1' + suffix, '/productos/' + productoId + suffix);
    });
    // The route parameters must come from the actual persisted variant and
    // warehouse, not from the placeholder ID in the route catalogue.
    await family(families.inventarioIdentidad, async () => {
      if (!varianteId || !almacenId) throw new Error('Variante/almacén no acreditados');
      await persisted('/productos/' + productoId + '/variantes', varianteId);
      bind('/inventario/trazabilidad/1', '/inventario/trazabilidad/' + varianteId);
      const stock = await call('/existencias-variante?page=1&pageSize=20&productoVarianteId=' +
        varianteId + '&almacenId=' + almacenId + '&soloRaizAlmacen=true');
      if (!Array.isArray(stock.items)) throw new Error('Listado de existencias no acreditado');
      const matches = stock.items.filter((item: any) => Number(item.productoVarianteId) === varianteId &&
        Number(item.almacenId) === almacenId && item.ubicacionAlmacenId == null && item.varianteSku === sku);
      if (matches.length !== 1) throw new Error('Existencia raíz inequívoca no acreditada');
      const detail = await persisted('/existencias-variante', idOf(matches[0]));
      if (Number(detail.productoVarianteId) !== varianteId || Number(detail.almacenId) !== almacenId ||
          detail.varianteSku !== sku || detail.ubicacionAlmacenId != null) {
        throw new Error('Identidad de existencia persistida no coincide');
      }
      bind('/inventario/existencias/1/editar', '/inventario/existencias/' + idOf(detail) + '/editar');
    });
    // These seed identities are read-only. Their existence and authorized
    // detail response must be verified even if the catalogue example is 1.
    await family(['/usuarios/1', '/usuarios/1/editar'], async () => {
      const usuarios = await call('/usuarios');
      if (!Array.isArray(usuarios)) throw new Error('Directorio empresarial no acreditado');
      const fixture = usuarios.find(u => u.nombreUsuario === process.env.PHASE7_ADMIN_USERNAME);
      if (!fixture) throw new Error('Identidad empresarial de QA ausente');
      const usuario = await persisted('/usuarios', idOf(fixture));
      if(usuario.nombreUsuario!==process.env.PHASE7_ADMIN_USERNAME)throw new Error('Identidad empresarial distinta');
      bind('/usuarios/1', '/usuarios/' + idOf(usuario));
      bind('/usuarios/1/editar', '/usuarios/' + idOf(usuario) + '/editar');
    });
    await family(['/roles/1/editar'], async () => {
      const rol = await persisted('/roles', 1);
      bind('/roles/1/editar', '/roles/' + idOf(rol) + '/editar');
    });
    await family(['/impuestos/1/editar'], async () => {
      const impuestoId = idOf(await call('/impuestos', 'POST', { nombre: label, codigo: 'QA-' + nonce, tipo: 'Porcentaje', tasa: 0, operaciones: ['Venta'] }));
      const impuesto = await persisted('/impuestos', impuestoId);
      bind('/impuestos/1/editar', '/impuestos/' + idOf(impuesto) + '/editar');
    });
    await family(['/categorias/1/editar'], async () => {
      const id = idOf(await call('/categorias', 'POST', { nombre: label, descripcion: 'Categoría de CI' }));
      await persisted('/categorias', id);
      await call('/categorias/' + id + '/imagenes');
      bind('/categorias/1/editar', '/categorias/' + id + '/editar');
    });
    // V3 quarantines legacy customer types: a numeric ID from the baseline
    // is not proof of membership in the authorized company. Exercise a real,
    // editable, non-system record via the same authenticated API as the UI.
    await family(['/tipo-clientes/1/editar'], async () => {
      const nombre = label + ' cliente';
      const id = idOf(await call('/tipo-clientes', 'POST', {
        nombre, descripcion: 'Tipo de cliente de CI', colorHex: '#355C7D',
        activo: true, orden: 92, esPredeterminado: false
      }));
      const tipo = await persisted('/tipo-clientes', id);
      if (tipo.nombre !== nombre || tipo.activo !== true || tipo.esSistema !== false) {
        throw new Error('Tipo de cliente editable de la empresa no acreditado');
      }
      bind('/tipo-clientes/1/editar', '/tipo-clientes/' + id + '/editar');
    });
    await family(['/ubicaciones-almacen/1/editar'], async () => {
      stage = 'almacén de prueba';
      lastStatus = undefined;
      if (!almacenId) throw new Error('Almacén no acreditado');
      const id = idOf(await call('/ubicaciones-almacen', 'POST', { almacenId, codigo: 'UB-' + nonce, nombre: label, tipo: 'Estante' }));
      await persisted('/ubicaciones-almacen', id);
      bind('/ubicaciones-almacen/1/editar', '/ubicaciones-almacen/' + id + '/editar');
    });
    function requireStock(): void {
      stage = 'producto y almacén de prueba';
      lastStatus = undefined;
      if (!productoId || !varianteId || !almacenId) throw new Error('Fixture base no acreditado');
    }
    await family(families.inventario, async () => {
      requireStock();
      const ajusteId = idOf(await call('/inventario/ajustes', 'POST', { motivo: label, observaciones: 'Ajuste borrador CI', detalles: [{ productoId, productoVarianteId: varianteId, almacenId, ubicacionAlmacenId: null, cantidadObjetivo: 32 }] }));
      await persisted('/inventario/ajustes', ajusteId);
      bind('/inventario/ajustes/1', '/inventario/ajustes/' + ajusteId);
      bind('/inventario/ajustes/1/editar', '/inventario/ajustes/' + ajusteId + '/editar');
      const conteoId = idOf(await call('/conteos-inventario', 'POST', { tipo: 1, almacenId, esCiego: false, observaciones: label, productoVarianteIds: [varianteId] }));
      await persisted('/conteos-inventario', conteoId);
      bind('/inventario/conteos/1', '/inventario/conteos/' + conteoId);
      bind('/inventario/conteos/1/editar', '/inventario/conteos/' + conteoId + '/editar');
    });
    await family(families.transferencias, async () => {
      requireStock();
      const destinoId = idOf(await call('/almacenes', 'POST', { sucursalId, codigo: 'DEST-' + nonce, nombre: label + ' destino', tipo: 'Bodega' }));
      await persisted('/almacenes', destinoId);
      // Dispatch locks both physical keys. Register the destination without
      // introducing stock, reservations or transit into the disposable fixture.
      const destinoQuery = '/existencias-variante?page=1&pageSize=20&productoVarianteId=' +
        varianteId + '&almacenId=' + destinoId + '&soloRaizAlmacen=true';
      const antes = await call(destinoQuery);
      if (!Array.isArray(antes.items) || antes.items.length > 1 || antes.totalCount !== antes.items.length) {
        throw new Error('Existencia destino ambigua');
      }
      const existenciaId = antes.items.length === 1 ? idOf(antes.items[0]) :
        idOf(await call('/existencias-variante', 'POST', {
          productoVarianteId: varianteId, almacenId: destinoId, ubicacionAlmacenId: null,
          stockFisico: 0, stockReservado: 0, stockTransito: 0, stockMinimo: 0, stockMaximo: null
        }));
      const existencia = await persisted('/existencias-variante', existenciaId);
      const despues = await call(destinoQuery);
      if (Number(existencia.productoVarianteId) !== varianteId || Number(existencia.almacenId) !== destinoId ||
          existencia.ubicacionAlmacenId != null || existencia.varianteSku !== sku ||
          existencia.stockFisico !== 0 || existencia.stockReservado !== 0 ||
          existencia.stockTransito !== 0 || existencia.stockDisponible !== 0 ||
          !Array.isArray(despues.items) || despues.totalCount !== 1 || despues.items.length !== 1 ||
          idOf(despues.items[0]) !== existenciaId) {
        throw new Error('Existencia raíz de destino no acreditada');
      }
      console.log('[qa-fixtures] QA_TRANSFER_DESTINATION_STOCK=PASS');
      const id = idOf(await call('/transferencias-inventario', 'POST', {
        almacenOrigenId: almacenId, almacenDestinoId: destinoId, observaciones: label,
        detalles: [{ productoVarianteId: varianteId, cantidadSolicitada: 1 }]
      }));
      await persisted('/transferencias-inventario', id);
      bind('/inventario/transferencias/1', '/inventario/transferencias/' + id);
      bind('/inventario/transferencias/1/editar', '/inventario/transferencias/' + id + '/editar');
    });
    await family(families.reservas, async () => {
      requireStock();
      const id = idOf(await call('/reservas-inventario', 'POST', {
        detalles: [{ productoVarianteId: varianteId, almacenId, cantidad: 1 }]
      }));
      await persisted('/reservas-inventario', id);
      bind('/inventario/reservas/1', '/inventario/reservas/' + id);
      bind('/inventario/reservas/1/editar', '/inventario/reservas/' + id + '/editar');
    });
    let clienteId = 0, proveedorId = 0;
    let paymentMethod: PaymentMethodFixture | undefined;
    await family(['/proveedores/1/editar'], async () => {
      proveedorId = idOf(await call('/proveedores', 'POST', { nombre: label, correo: 'proveedor@example.invalid' }));
      await persisted('/proveedores', proveedorId);
      bind('/proveedores/1/editar', '/proveedores/' + proveedorId + '/editar');
    });
    await family([...families.clientes, ...families.sales, ...families.quotes], async () => {
      clienteId = idOf(await call('/clientes', 'POST', { nombre: label, correo: 'qa@example.invalid' }));
      const cliente = await persisted('/clientes', clienteId);
      if (cliente.nombre !== label) throw new Error('Cliente persistido no coincide');
      bind('/clientes/1/editar', '/clientes/' + clienteId + '/editar');
    });
    await family([...families.sales, ...families.purchases], async () => {
      // Create a dedicated payment method by the authenticated administrative API.
      // Never reuse a legacy/default row selected merely by name. All writes
      // remain inside the guarded disposable MySQL database.
      const codigo = ('QA_EFECTIVO_' + nonce).toUpperCase();
      const nombre = 'Efectivo QA ' + nonce;
      const creado = await call('/metodos-pago', 'POST', {
        codigo, nombre, tipo: 'Efectivo', activo: true, orden: 0,
        requiereReferencia: false, requiereBanco: false, permiteCambio: true
      });
      const expected: PaymentMethodFixture = { id: idOf(creado), codigo, nombre };
      if (!matchesActivePaymentMethod(creado, expected)) {
        console.warn('[qa-fixtures] payment create contract: ' + paymentCatalogDiagnostic([creado], expected));
        throw new Error('Método creado no coincide con identidad activa solicitada');
      }
      const detalle = await persisted('/metodos-pago', expected.id);
      if (!matchesActivePaymentMethod(detalle, expected)) {
        console.warn('[qa-fixtures] payment detail contract: ' + paymentCatalogDiagnostic([detalle], expected));
        throw new Error('Método de pago no acreditado por lectura persistida');
      }
      const activos = await call('/metodos-pago/activos');
      const diagnostic = paymentCatalogDiagnostic(activos, expected);
      console.info('[qa-fixtures] payment active catalogue: ' + diagnostic);
      if (!Array.isArray(activos) || activos.filter(item => matchesActivePaymentMethod(item, expected)).length !== 1) {
        throw new Error('Método de pago empresarial ausente o ambiguo en catálogo activo');
      }
      // Publish only after every check succeeds; failed setup must not
      // leak a partially initialized name into dependent commercial fixtures.
      paymentMethod = expected;
      console.info('[qa-fixtures] QA_PAYMENT_METHOD_IDENTITY=PASS');
    });
    await family(families.sales, async () => {
      requireStock();
      stage = 'cliente y método de pago';
      if (!clienteId || !paymentMethod) throw new Error('Cliente o método de pago acreditado ausente');
      const metodoPago = paymentMethod.codigo;
      // Venta presencial de CI: el retiro en mostrador no requiere una tarifa de envío.
      const data = { clienteId, clienteNombre: label, metodoPago, estadoPago: 'Pendiente', notas: label,
        envioExonerado: true, motivoExoneracionEnvio: 'Retiro en mostrador QA',
        detalles: [{ productoId, productoVarianteId: varianteId, cantidad: 1, precioUnitario: 180 }] };
      const draft = idOf(await call('/ventas', 'POST', data));
      await persisted('/ventas', draft);
      bind('/ventas/1/editar', '/ventas/' + draft + '/editar');
      const ventaId = idOf(await call('/ventas', 'POST', data));
      await call('/ventas/' + ventaId + '/confirmar', 'POST');
      const venta = await persisted('/ventas', ventaId);
      if (venta.estado !== 'Confirmada') throw new Error('Venta no confirmada');
      bind('/ventas/1', '/ventas/' + ventaId);
      const facturaId = idOf(await call('/facturas/venta/' + ventaId));
      const factura = await persisted('/facturas', facturaId);
      if (Number(factura.ventaId) !== ventaId) throw new Error('Factura no corresponde a venta');
      if (!/^[A-Z]{3}$/.test(factura.moneda) || factura.moneda !== 'HNL') throw new Error('Unidad monetaria sintética no acreditada');
      if (factura.metodoPago !== paymentMethod.nombre) throw new Error('Factura no conserva el método acreditado');
      bind('/facturas/1', '/facturas/' + facturaId);
      if (!(Number(factura.saldoPendiente) > 0)) throw new Error('Factura de prueba sin saldo pendiente');
      bind('/facturas/1/pagos', '/facturas/' + facturaId + '/pagos', paymentMethod);
      await family(families.devolucionesCliente, async () => {
        const id = idOf(await call('/devoluciones-clientes', 'POST', {
          ventaId, facturaId, observaciones: label, detalles: [
            { ventaDetalleId: detailId(venta), cantidad: 1, resolucion: 3 }
          ]
        }));
        const devolucion = await persisted('/devoluciones-clientes', id);
        if (Number(devolucion.ventaId) !== ventaId) throw new Error('Devolución de otra venta');
        bind('/devoluciones-clientes/1', '/devoluciones-clientes/' + id);
      });
      await family(families.creditoCliente, async () => {
        const id = idOf(await call('/notas-credito-cliente', 'POST', {
          facturaId, montoCredito: 1, motivo: label
        }));
        const nota = await persisted('/notas-credito-cliente', id);
        if (Number(nota.facturaId) !== facturaId || Number(nota.montoCredito) !== 1) throw new Error('Nota de cliente no acreditada');
        bind('/notas-credito-cliente/1', '/notas-credito-cliente/' + id);
      });
    });
    await family(families.quotes, async () => {
      requireStock();
      stage = 'cliente de prueba';
      if (!clienteId) throw new Error('Cliente ausente');
      const data = { clienteId, observaciones: label, detalles: [{ productoId, productoVarianteId: varianteId, cantidad: 1, precioUnitario: 180 }] };
      const draft = idOf(await call('/cotizaciones', 'POST', data));
      await persisted('/cotizaciones', draft);
      bind('/cotizaciones/1/editar', '/cotizaciones/' + draft + '/editar');
      const cotizacionId = idOf(await call('/cotizaciones', 'POST', data));
      await call('/cotizaciones/' + cotizacionId + '/enviar', 'POST');
      await call('/cotizaciones/' + cotizacionId + '/aceptar', 'POST');
      await persisted('/cotizaciones', cotizacionId);
      bind('/cotizaciones/1', '/cotizaciones/' + cotizacionId);
      const pedidoId = idOf(await call('/pedidos-venta', 'POST', { cotizacionId, observaciones: label }));
      await persisted('/pedidos-venta', pedidoId);
      bind('/pedidos-venta/1', '/pedidos-venta/' + pedidoId);
      bind('/pedidos-venta/1/editar', '/pedidos-venta/' + pedidoId + '/editar');
      await family(families.preparacion, async () => {
        // A separate confirmed order keeps the already proven editable draft intact.
        const cot = idOf(await call('/cotizaciones', 'POST', data));
        await call('/cotizaciones/' + cot + '/enviar', 'POST');
        await call('/cotizaciones/' + cot + '/aceptar', 'POST');
        const pedido = idOf(await call('/pedidos-venta', 'POST', { cotizacionId: cot, observaciones: label }));
        await call('/pedidos-venta/' + pedido + '/confirmar', 'POST', {
          asignaciones: [{ productoVarianteId: varianteId, almacenId, cantidad: 1 }]
        });
        const preparado = await call('/preparaciones-pedido-venta/pedido/' + pedido, 'POST');
        const persistido = await call('/preparaciones-pedido-venta/pedido/' + pedido);
        if (idOf(persistido) !== idOf(preparado) || Number(persistido.pedidoVentaId) !== pedido) throw new Error('Preparación no acreditada');
        bind('/pedidos-venta/1/preparacion', '/pedidos-venta/' + pedido + '/preparacion');
      });
    });
    await family(families.purchases, async () => {
      requireStock();
      stage = 'proveedor y método de pago de compra';
      lastStatus = undefined;
      if (!proveedorId || !paymentMethod) throw new Error('Proveedor o método de pago acreditado ausente');
      const metodoPago = paymentMethod.codigo;
      const compraId = idOf(await call('/compras', 'POST', { proveedorId, proveedorNombre: label, metodoPago, estadoPago: 'Pendiente', documentoReferencia: 'QA-' + nonce, notas: label, detalles: [{ productoId, productoVarianteId: varianteId, cantidad: 2, costoUnitario: 100 }] }));
      await persisted('/compras', compraId);
      bind('/compras/1', '/compras/' + compraId);
      bind('/compras/1/editar', '/compras/' + compraId + '/editar');
      const orderData = { proveedorId, moneda: 'HNL', observaciones: label,
        fechaEsperadaUtc: new Date(Date.now() + 7 * 86_400_000).toISOString(), detalles: [{ productoId, productoVarianteId: varianteId, cantidadOrdenada: 4, precioUnitario: 100, descuento: 0, impuesto: 0 }] };
      const draft = idOf(await call('/ordenes-compra', 'POST', orderData));
      await persisted('/ordenes-compra', draft);
      bind('/ordenes-compra/1/editar', '/ordenes-compra/' + draft + '/editar');
      const ordenId = idOf(await call('/ordenes-compra', 'POST', orderData));
      await call('/ordenes-compra/' + ordenId + '/enviar-aprobacion', 'POST');
      await call('/ordenes-compra/' + ordenId + '/aprobar', 'POST');
      const orden = await persisted('/ordenes-compra', ordenId);
      if (orden.estado !== 3 && orden.estado !== 'Aprobada') throw new Error('Orden no aprobada');
      const ordenDetalleId = detailId(orden);
      const recepcionId = idOf(await call('/recepciones-compra', 'POST', { ordenCompraId: ordenId, observaciones: label, detalles: [{ ordenCompraDetalleId: ordenDetalleId, almacenId, cantidadRecibida: 4, cantidadDanada: 0, cantidadFaltante: 0, cantidadSobrante: 0 }] }));
      await call('/recepciones-compra/' + recepcionId + '/confirmar', 'POST');
      const recepcion = await persisted('/recepciones-compra', recepcionId);
      if (recepcion.estado !== 2 && recepcion.estado !== 'Recibida') throw new Error('Recepción no materializada');
      bind('/recepciones-compra/1', '/recepciones-compra/' + recepcionId);
      const invoice = { proveedorId, ordenCompraId: ordenId, numeroFactura: 'QA-' + nonce, fechaEmisionUtc: new Date().toISOString(), moneda: 'HNL', detalles: [{ ordenCompraDetalleId: ordenDetalleId, cantidadFacturada: 4, precioUnitario: 100, descuento: 0, impuesto: 0 }] };
      const facturaId = idOf(await call('/facturas-proveedor', 'POST', invoice));
      await call('/facturas-proveedor/' + facturaId + '/registrar', 'POST');
      const registrada = await persisted('/facturas-proveedor', facturaId);
      if (registrada.estado !== 2 && registrada.estado !== 'Registrada') throw new Error('Factura de proveedor no registrada');
      bind('/facturas-proveedor/1', '/facturas-proveedor/' + facturaId);
      await call('/conciliacion/ordenes-compra/' + ordenId + '/three-way-match');
      bind('/ordenes-compra/1/three-way-match', '/ordenes-compra/' + ordenId + '/three-way-match');
      const devolucionId = idOf(await call('/devoluciones-proveedor', 'POST', { recepcionCompraId: recepcionId, facturaProveedorId: facturaId, motivo: label, detalles: [{ recepcionCompraDetalleId: detailId(recepcion), cantidad: 1 }] }));
      await persisted('/devoluciones-proveedor', devolucionId);
      bind('/devoluciones-proveedor/1', '/devoluciones-proveedor/' + devolucionId);
      bind('/devoluciones-proveedor/1/editar', '/devoluciones-proveedor/' + devolucionId + '/editar');
      // Draft invoice is independent of the proven receipt/match/return chain.
      const draftInvoiceId = idOf(await call('/facturas-proveedor', 'POST', { ...invoice, numeroFactura: 'QA-B-' + nonce, detalles: [{ ...invoice.detalles[0], cantidadFacturada: 1 }] }));
      await persisted('/facturas-proveedor', draftInvoiceId);
      bind('/facturas-proveedor/1/editar', '/facturas-proveedor/' + draftInvoiceId + '/editar');
      await family(families.creditoProveedor, async () => {
        const id = idOf(await call('/notas-credito-proveedor', 'POST', {
          numeroNotaCredito: 'NC-QA-' + nonce, facturaProveedorId: facturaId,
          fechaEmisionUtc: new Date().toISOString(), moneda: 'HNL', motivo: label,
          subtotalCredito: 1, impuestoCredito: 0
        }));
        const nota = await persisted('/notas-credito-proveedor', id);
        if (Number(nota.facturaProveedorId) !== facturaId || Number(nota.totalCredito) !== 1) throw new Error('Nota de proveedor no acreditada');
        bind('/notas-credito-proveedor/1', '/notas-credito-proveedor/' + id);
        bind('/notas-credito-proveedor/1/editar', '/notas-credito-proveedor/' + id + '/editar');
      });
    });
    // Initialize the independent company policy through its authorized API.
    // Initialize it via its canonical API in the disposable database rather than
    // implicitly depending on successful confirmation of a previous sale.
    await family(families.costeo, async () => {
      const politica = await call('/costeo-inventario/politica-vigente', 'PUT', {
        metodo: 1, motivo: 'Política representativa de QA aislado'
      });
      const vigente = await call('/costeo-inventario/politica-vigente');
      if (idOf(vigente) !== idOf(politica) || vigente.estaVigente !== true ||
          Number(vigente.empresaId) !== Number(auth['X-Empresa-Id']) ||
          (vigente.metodo !== 1 && vigente.metodo !== 'PromedioPonderado')) {
        throw new Error('Política de costeo no acreditada');
      }
      bind('/inventario/costeo', '/inventario/costeo');
    });
    // La asignación de módulos ya fue creada por el fixture explícito antes de las operaciones.
    // El usuario empresarial verifica su propia suscripción, sin autoasignarse un plan.
    await family(families.saas, async () => {
      const base = '/saas/tenants/1';
      const actual = await call(base + '/suscripcion');
      if (!idOf(actual) || actual.planCodigo !== 'QA_ROUTE_AUDIT') {
        throw new Error('Suscripción vigente de QA no acreditada');
      }
      const limites = await call(base + '/limites');
      if (!Array.isArray(limites.items)) throw new Error('Límites del plan QA no acreditados');
      bind('/configuracion', '/configuracion');
    });
    // Create the discount after the commercial fixtures, so it cannot change their amounts.
    await family(['/descuentos/1/editar'], async () => {
      const id = idOf(await call('/descuentos', 'POST', { nombre: label, codigoPromocional: sku, tipo: 'Porcentaje', valor: 1, acumulable: false }));
      await persisted('/descuentos', id);
      bind('/descuentos/1/editar', '/descuentos/' + id + '/editar');
    });
  } finally {
    await api.dispose();
    process.env[FIXTURE_ENV] = JSON.stringify(manifest);
    console.log('[qa-fixtures] rutas con registro verificado: ' + Object.values(manifest).filter(item => 'url' in item).length + '/' + Object.keys(manifest).length);
  }
}
