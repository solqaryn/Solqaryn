# QA-UI-02 — Verificación transversal

Alcance: QA únicamente. La cobertura de rutas (150/150) y foco dirigido (36/36) se conservan en la [matriz](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). Este registro no certifica accesibilidad integral.

## Productos: tema empresarial, estados reales con lecturas simuladas

[Evidencia en QA](https://github.com/solqaryn/Solqaryn/actions/runs/50103076357/job/154479566394) a 390 y 1280 px, frontend `8b138de959602d0c15f208f9746e599a4b1dd5ae`, identidad inicial/final verificada, sin escrituras. El tema empresarial se leyó desde QA y se esperó su aplicación. Una lectura simulada controló la carga y el error; el reintento con teclado restauró una lista con un producto sintético.

- Carga anunciada como estado ocupado y error como alerta. El botón Reintentar recibió foco visible y restauró contenido con Enter.
- Contraste medido en título, mensaje, reintento y fila repoblada: mínimo **15,12:1** en la muestra de texto; SVG del menú móvil y de salida **15,32:1 o superior**, contenidos en sus botones. El control negativo de **4,14:1** se detectó como insuficiente, pero no corresponde al tema QA.
- Esto no prueba cada color, estado, componente, tecnología de asistencia ni configuración. Quedan por medir plataforma, Tienda pública y otros estados y contrastes de componentes compartidos.
