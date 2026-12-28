# VIS-01 — Candidato del editor unificado QA

Fecha institucional: 27 de diciembre de 2026 (HN). Estado: candidato técnico; no certifica todavía runtime.

## Alcance

- Un componente compartido para la presentación institucional de identidad visual en configuración de plataforma y empresa. La pestaña ajena al ámbito efectivo permanece deshabilitada.
- Contexto vigente, capacidad de edición/lectura, paletas que afectan sólo el borrador, cinco grupos y los quince campos existentes por tema.
- Vista previa ilustrativa de ERP y web pública, escritorio y móvil, separada del tema aplicado. No utiliza datos comerciales ni invoca escritura por elegir paleta o cambiar vista.
- Se reutilizan los formularios, permisos, validaciones, restauración y confirmaciones existentes. Sin API nueva, DDL, cambios de autenticación, R2 o proveedores. No se certifican los requisitos de VIS-02 a VIS-07 por inferencia.

## Evidencia exacta que autoriza publicar fuentes

- Candidato inmutable: `70a00f221fdb6c54c5fc6bebd249a3d3a07a783b`, overlay `9e889670ea5a99a91b3dc5c8f96e15957443d222`.
- [52226450870](https://github.com/solqaryn/Solqaryn/actions/runs/52226450870): 28/28 pruebas unitarias en tres archivos, lint, compilación y API/MySQL aislado aprobados; cuatro casos Chromium detenidos por el selector dinámico del grupo.
- [52228607485](https://github.com/solqaryn/Solqaryn/actions/runs/52228607485): corregido selector de grupos y 2/2 casos empresa, 16 resoluciones cada uno, permisos y cero escrituras; plataforma detectó desbordamiento en 360/375 px. Evidencia JUnit 18022454691.
- [52230424513](https://github.com/solqaryn/Solqaryn/actions/runs/52230424513): diagnóstico exacto de desplazamiento del contorno de etiqueta de recordatorio financiero en plataforma; no era un fallo del editor.
- [52231480110](https://github.com/solqaryn/Solqaryn/actions/runs/52231480110): recuperación dirigida exclusivamente a plataforma, con el texto abreviado de la etiqueta y nombre completo accesible. Conserva exactamente toda lógica, valores y controles operativos de automatización y todos los demás componentes; la equivalencia preserva los casos de empresa. Los dos roles de plataforma aprobaron las 16 resoluciones y no se produjeron escrituras de vista previa (QA_VIS01_PLATFORM=PASS scopes=2 widths=16 no_preview_writes=PASS). La publicación se condiciona al control exacto de fuentes.

## Pendiente de cierre

Desplegar exclusivamente el frontend administrativo de QA Vercel, comprobar revisión exacta, sesión y vista previa con datos sintéticos y retirar cualquier identidad temporal. No cambiar Render, frontend público, MySQL, DNS ni producción. Actualizar matriz única únicamente después de comprobar cierre. Los requerimientos externos autorizados diferidos permanecen en su documento único.

