# C01-03.M05.01 — Verificacion unitaria de configuracion dinamica

Base: 1fcdcf7c579178f4d256fb2ee53e8d8081cf20af. DEV05 Javier. Alcance atomico D/E/P:S: reglas positivas, negativas, limites y resultado reproducible. No cambia el contrato ni el runtime.

- Casos nuevos: extremos Int64, overflow, notacion no entera, limites ausentes/invertidos, longitud de cadenas 1/256/257, claves reservadas insensibles a mayusculas y sintaxis invalida aun con catalogo explicito, aislamiento simetrico A/B y revocacion.
- Cada resultado, incluso positivo, afirma ausencia de grant, override RBAC, alcance plataforma y certificacion CAS.
- Ejecutar desde backend con dotnet test tests/Solqaryn.Tests --filter FullyQualifiedName~C0103M0501DynamicConfigurationBoundaryTests. CI permanente ejecuta el proyecto de pruebas; comprobar SHA y resultado real, no convertir el presente documento en PASS.
- A0: revision de tipos, atributos y ramas de V5DynamicConfigurationDomainRules. A1/A2: pruebas de reglas y denegaciones; pendientes de CI real. A3: MySQL/JWT HTTP/Chromium NO_APLICA a esta unidad pura; no se simula una integracion. No acredita M05 completa. A4 Scope Lock, V5 y CI causal; A5 critica posterior a resultados.
- Riesgo R2 por aserciones de autorizacion; no agrega permisos ni cambia fuentes de identidad. Reversion: revertir commit en dev, sin datos ni migraciones.
