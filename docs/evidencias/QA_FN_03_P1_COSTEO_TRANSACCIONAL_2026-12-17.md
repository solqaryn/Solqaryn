# QA-FN-03 P1 — Implementación y evidencia pendiente

Primera etapa: resolver el cálculo puro con las entidades de dominio existentes y cubrir con una muestra reproducible los tres resultados esperados, el costo original en la reversión y las negativas. Sin activar rutas ni cambiar la valoración de operaciones ya desplegadas.

Aún faltan la integración del planificador con la autoridad empresarial y los bloqueos en la transacción, la persistencia de asignaciones, capas y variaciones, la conexión con los movimientos pertinentes y la conciliación real de inventario en MySQL. Antes de activar FIFO o Estándar debe probarse el corte de vigencia sobre existencias abiertas, sin inventar históricos ni fijar costos estándar por inferencia. No se alteran P2, P3 ni P4, ni se publica un cierre parcial como certificación.

Candidato de trabajo no publicado en la rama: `83ce7aa22f95984a016885d0eeb2be25ce5d6dad`; base QA `f3a869bc6c74226d71cde010db55a8608c796d1c`. El arnés importa y verifica únicamente el archivo de cálculo y sus pruebas, de forma temporal en CI. Un resultado verde de esta etapa no acredita MySQL, Kardex ni la integración transaccional.
