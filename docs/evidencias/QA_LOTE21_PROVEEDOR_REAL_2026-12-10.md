# QA — Lote 21: proveedor real certificado

Repositorio solqaryn/Solqaryn, rama qa; 10 de diciembre de 2026 Honduras.

- SHA del proveedor: 35427c2b21995a1ff8ce61e02d91f67352693280.
- GitHub 48703865643 / 149709943793: 2783/2783 regresiones, 12/12 dirigidas; Scope Lock PASS.
- GitHub 48703865470: Oracle EF10 esquema QA aprobado, 119 migraciones, cero escrituras.
- Render servicio srv-dc3390c0916s73fi7q30, deploy dep-dcdmmtgu01pc73b07mp0 LIVE a 2026-12-11T03:18:46.737747Z.
- Instancia srv-dc3390c0916s73fi7q30-f96kd: log 65ed9979-a8cf-416b-ae3d-1ae563769f9e, contrato Staging 28 claves PASS.
- Log 36b9b1fb-21c6-49a1-bd08-07e93fbc8e12, 2026-12-11T03:18:40.21259388Z:

```text
QA_LOTE21_REAL_PROVIDER=PASS binding=QA pdf=PASS png=PASS anonymous=DENIED tenant=DENIED cleanup=PASS business_writes=0
```

Autenticación, carga y descarga sintéticas PDF/PNG con comparación SHA-256, rechazo anónimo y de otro scope, limpieza y ausencia posterior acreditados. No equivale a certificación de otros formatos, históricos o endpoints de negocio. No se consultaron ni exportaron secretos.

Desactivación guardada en Render sin nuevo deploy; se retira además la invocación de arranque en el cambio de integración. CI y censo agregado de solo lectura deben aprobar antes del despliegue del nuevo código. Certificación integral y matriz no se incrementan hasta validar negocio LIVE.
