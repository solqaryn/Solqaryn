# VIS-02 — Catálogo de paletas y comparación de borrador QA

28 de diciembre de 2026, HN. Candidato técnico aprobado; cierre vivo pendiente.

## Entrega

- Catálogo versionado VIS02.1 con institucional, elegante, natural, festiva, moderna, y catorce alternativas: borgoña, esmeralda, zafiro, ciruela, tierra, champagne, salvia, turquesa, rojo, verde, dorado, blanco, plata y azul.
- Cada preset declara quince códigos válidos y semánticos, muestra colores principales y filtro por familia. Se valida contraste básico de pares de texto, menú, botón, secundario y acento; la certificación integral de contraste corresponde a VIS-05.
- Borrador/Guardado compara sobre la instantánea que ya existe en el formulario autorizado, sin aplicar al servidor ni al shell. La copia personalizada existe sólo en memoria del editor de ese contexto y no cruza tenant; se invalida al guardar, descartar o cambiar de contexto. No se amplía autoridad ni se introduce almacenamiento nuevo.
- Uso de las quince propiedades CSS nativas y color secundario dinámico para la vista ilustrativa. Se mantiene límite de 650 kB y no se introduce acceso directo a datos o medios.

## Evidencia técnica exacta

Candidato `90702f87fe9e51e7ddfdb2b53d4688598f4ba510`, overlay `360259da9d05f204713927f75cf888a9eccb173e`.

- [52238198847](https://github.com/solqaryn/Solqaryn/actions/runs/52238198847): 31/31 unitarias, lint, paquete inicial 649,32 kB y control de presupuesto. La carga del segundo tenant aislado necesitó fecha de actualización explícita.
- [52239516864](https://github.com/solqaryn/Solqaryn/actions/runs/52239516864): plataforma editor/lector y empresa A lector, 48 controles en 16 resoluciones. Dos editores de empresa se detuvieron sólo por el selector del input Material.
- [52240266124](https://github.com/solqaryn/Solqaryn/actions/runs/52240266124): empresa A y B editor 2/2 × 16, color secundario, comparación, recuperación personalizada, descarte y cero escrituras. Se mantienen íntegros los ejecutables de la primera corrida. Total: cinco casos, 80 controles, 31 pruebas unitarias y presupuesto aprobado.

## Pendiente

Publicar las fuentes exactas, desplegar el administrativo dedicado Vercel QA y verificar el flujo en ambos ámbitos sin escrituras ni datos reales. Retirar identidades/roles y secretos temporales. No se certifica VIS-03 en adelante por inferencia.
