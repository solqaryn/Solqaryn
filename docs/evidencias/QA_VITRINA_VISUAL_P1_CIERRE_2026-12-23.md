# SOLQARYN QA — Vitrina visual P1: acta de cierre integral

Fecha: 2026-12-23. Alcance: exclusivamente portada de marca, rama qa. La matriz anterior P1–P7 de resolución empresarial permanece separada. No iniciar el siguiente punto visual.

## Versión y controles
- Candidato de aplicación: `dc7a0275e62302051539b6731c4e16e0bc1cc21a`. [CI dirigida](https://github.com/solqaryn/Solqaryn/actions/runs/51460434624): éxito en ambos trabajos; Scope Lock, lint, auditoría npm sin vulnerabilidades reportadas, 80/80 controles de frontera, 27/27 regresiones y 96 combinaciones Chromium (2 empresas × 3 direcciones × 16 anchos), seis casos sin destacados. Regresión de directorio, comercio y acceso ERP aprobada.
- Artefacto de compilación 17717325819, SHA-256 `1f4b415eef9e8b0061e6c4d52094a710d13135080541c68c702deb1354bca6ce`. Despliegue público QA `dpl_3ixYDTbJh1LV1qfKBkLTkXEbWqcJ` READY; alias verificados, principal `main-GW6OJIWF.js`, SHA-256 `29deb6da2b068e68c6743b1ea7943b5250cbb1a3cd34a0e9770aa787345e1a8e`. No contiene paquete administrativo.
- El primer CI bloqueó dos documentos por nomenclatura histórica; se corrigió solo la documentación, sin alterar el validador. El primer LIVE tuvo un error transitorio de resolución; se incorporó diagnóstico y un reintento acotado en la prueba, sin modificar la aplicación.
- [LIVE final](https://github.com/solqaryn/Solqaryn/actions/runs/51461767953/job/159028637351), éxito, SHA `e504dccc812f694a96f892b78e99fd9da20790d6`; captura verificable: artefacto 17717670536 SHA-256 `2442428dd776b29143954a6818c3ca5c30244dd280049eeb7d1f23977ddccfcc`.

## Matriz LIVE
| Entrada | Empresa | Producto y precio ERP | Destacado único | Categorías primero sin destacado |
|---|---|---|---|---|
| Dominio propio | A (1) | 73 / L 10.00 | PASS | PASS |
| Subdominio | A (1) | 73 / L 10.00 | PASS | PASS |
| Slug | A (1) | 73 / L 10.00 | PASS | PASS |
| Slug sintético | B (196) | 93 / L 160.00 | PASS | PASS |

Logo, buscador, carrito, foto, nombre, precio y enlace «Ver producto» se conservan en la empresa resuelta, sin bloques genéricos ni explicaciones repetidas. No se fabrica un destacado. Pruebas sintéticas, sin compras, cobros ni modificaciones a productos comerciales. Ajuste vía interfaz independiente del nombre empresarial; no altera contrato de categorías ni galerías.

## Conciliación
El ensayo acotado devolvió `BRAND_P1_LIVE_CLEANUP_PASS`. Consulta independiente Hostinger QA: publicaciones activas 0; registro sintético 0; destacados de A/B 0; imágenes de prueba 0; cuentas históricas 2; usuarios 263; membresías 287; migraciones 130. Sin modificación de DNS, base de datos estructural, backend, ERP administrativo ni producción.

## Dictamen y límite
P1 visual: **CERTIFICADO Y CERRADO en QA**, criterios funcionales aprobados con pruebas aisladas y desplegadas, limpieza confirmada y sin pendientes conocidos del alcance. P2 y siguientes fuera del alcance. [Barrido automático general adicional](https://github.com/solqaryn/Solqaryn/actions/runs/51461768649) completado SUCCESS; plan 159033724832, backend 159033908176, higiene/scope 159033908180, frontend 159033908249, smoke QA 159033908327, todos SUCCESS. Las pruebas no seleccionadas por el plan se conservan como SKIPPED, no se presentan como ejecutadas. HEAD de documentación anterior 2d0684faa4e3df7e068249123c9a1562c995e10b difiere del SHA probado únicamente en documentos de cierre. La última validación general de P1–P7 anterior fue exitosa. 
