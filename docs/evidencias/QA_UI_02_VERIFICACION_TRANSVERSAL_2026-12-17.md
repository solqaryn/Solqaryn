# QA-UI-02 — Verificación transversal

Alcance: QA únicamente. La cobertura de rutas (150/150) y foco dirigido (36/36) se conservan en la [matriz](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). Este registro no certifica accesibilidad integral.

## Productos: tema empresarial, estados reales con lecturas simuladas

[Evidencia en QA](https://github.com/solqaryn/Solqaryn/actions/runs/50103076357/job/154479566394) a 390 y 1280 px, frontend `8b138de959602d0c15f208f9746e599a4b1dd5ae`, identidad inicial/final verificada, sin escrituras. El tema empresarial se leyó desde QA y se esperó su aplicación. Una lectura simulada controló la carga y el error; el reintento con teclado restauró una lista con un producto sintético.

- Carga anunciada como estado ocupado y error como alerta. El botón Reintentar recibió foco visible y restauró contenido con Enter.
- Contraste medido en título, mensaje, reintento y fila repoblada: mínimo **15,12:1** en la muestra de texto; SVG del menú móvil y de salida **15,32:1 o superior**, contenidos en sus botones. El control negativo de **4,14:1** se detectó como insuficiente, pero no corresponde al tema QA.
- Esto no prueba cada color, estado, componente, tecnología de asistencia ni configuración. La plataforma y Tienda pública se conciliaron por separado. Quedan otros estados y contrastes de componentes compartidos.

## Contraste público: Plataforma y Tienda

- [Reintento de texto sobre degradados](https://github.com/solqaryn/Solqaryn/actions/runs/50104407348/job/154484295066): 4/4 escenarios a 390/1280 sin autenticación ni escrituras, identidad inicial/final confirmada. Inicio de sesión: título y etiquetas de usuario y contraseña, mínimo 5,49:1 en texto normal. Tienda: texto destacado sobre degradado, mínimo 3,862:1 para texto grande (umbral 3:1). No se modificaron fondos ni estilos de la aplicación.
- [Evidencia complementaria previa](https://github.com/solqaryn/Solqaryn/actions/runs/50103767824/job/154482039615): categorías, destacados y SVG de búsqueda pasaron en ambos tamaños, mínimo de 16,584:1 en esos títulos y 5,128:1 en ese icono. El flujo completo anterior quedó rojo por las muestras de degradado, no por estas seis mediciones; el reintento separado cubrió ese faltante.

## Estados compartidos: vacío, éxito y advertencia

[Evidencia en QA](https://github.com/solqaryn/Solqaryn/actions/runs/50104993259/job/154486377033): 390 y 1280 px, tema empresarial aplicado, identidad inicial/final y cero escrituras. Vacío de Cargas masivas: componente real con historial vacío por GET simulado, anunciado como estado, contraste mínimo 17,065:1. Éxito y advertencia: se aplicaron las clases reales a una copia DOM del componente para verificar sólo su estilo; contraste mínimo 16,897:1. No valida el flujo productor de éxito o advertencia, ni se ejecutó ninguna carga o transacción.
