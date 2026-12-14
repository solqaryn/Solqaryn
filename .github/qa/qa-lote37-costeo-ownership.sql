-- Ensayo QA: ejecutar solamente sobre la copia restaurada y descartable.
-- Mantener la FK histórica a EmpresaConfiguraciones. No asignar propietarios.
ALTER TABLE `PoliticasCosteoInventario`
    MODIFY COLUMN `EmpresaConfiguracionId` int NULL,
    ADD COLUMN `EmpresaId` int NULL,
    ADD COLUMN `EmpresaVigenteId` int GENERATED ALWAYS AS (CASE WHEN `VigenteHastaUtc` IS NULL THEN `EmpresaId` ELSE NULL END) STORED,
    ADD UNIQUE INDEX `UX_PoliticasCosteo_EmpresaId_Vigente` (`EmpresaVigenteId`),
    ADD UNIQUE INDEX `UX_QACT_PoliticasCosteoInventario_OwnerId` (`EmpresaId`,`Id`),
    ADD INDEX `IX_PoliticasCosteo_EmpresaId_Vigencia` (`EmpresaId`,`VigenteDesdeUtc`),
    ADD CONSTRAINT `FK_QACT_PoliticasCosteoInventario_Empresa` FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
    ADD CONSTRAINT `CK_PoliticasCosteo_Ambito` CHECK ((`EmpresaId` IS NULL AND `EmpresaConfiguracionId` IS NOT NULL) OR (`EmpresaId` IS NOT NULL AND `EmpresaConfiguracionId` IS NULL));
