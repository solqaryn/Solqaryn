START TRANSACTION;
SET @owner=(SELECT MIN(Id) FROM Empresas WHERE Activa=1);
INSERT INTO EmpresaConfiguraciones (NombreComercial,Eslogan,NombreVisibleSistema,DescripcionSistema,MensajeLogin,Copyright,MostrarCopyright,UsarAnioAutomaticoCopyright,EncabezadoActivo,PiePaginaActivo,Moneda,ZonaHoraria,FormatoFecha,Activa,FechaActualizacion)
SELECT Nombre,'','QA FN06','QA descartable','Acceso QA','QA',1,1,1,1,'HNL','America/Tegucigalpa','dd/MM/yyyy',1,UTC_TIMESTAMP(6)
FROM Empresas WHERE Id=@owner AND NOT EXISTS (SELECT 1 FROM EmpresaConfiguraciones WHERE Activa=1);
UPDATE EmpresaConfiguraciones SET NombreComercial=(SELECT Nombre FROM Empresas WHERE Id=@owner), WhatsApp='+15005550006', Moneda='HNL' WHERE Activa=1;
INSERT INTO CostosEnvio (EmpresaId,Nombre,Departamento,Ciudad,Zona,Modalidad,Monto,Prioridad,EsPredeterminado,Activo,Eliminado,FechaCreacion,FechaActualizacion)
VALUES (@owner,'QA FN06 tarifa','Francisco Morazan','Tegucigalpa','Zona QA','Entrega',37.25,0,0,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
INSERT INTO Categorias (EmpresaId,Nombre,Descripcion,Activa,Eliminada,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@owner,'QAFN06P1 Categoria','QA temporal no comercial',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QAFN06P1');
SET @c=LAST_INSERT_ID();
INSERT INTO Sucursales (EmpresaId,Codigo,Nombre,Activa,Eliminado,ZonaHoraria,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@owner,'QAFN06P1S','QAFN06P1 Sucursal',1,0,'America/Tegucigalpa',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QAFN06P1');
SET @s=LAST_INSERT_ID();
INSERT INTO Almacenes (SucursalId,Codigo,Nombre,Tipo,Activo,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@s,'QAFN06P1W','QAFN06P1 Almacen',1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QAFN06P1');
SET @w=LAST_INSERT_ID();
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@owner,@c,'QAFN06P1 Producto','','','QA sintético temporal; no comercial',1,3,30,100,1,1,0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QAFN06P1');
SET @p=LAST_INSERT_ID();
INSERT INTO ProductoVariantes (EmpresaId,ProductoId,Sku,Cantidad,UmbralStockBajo,Costo,Precio,Activo,Eliminado,EsTecnica,FechaCreacion,FechaActualizacion) VALUES (@owner,@p,'QAFN06P1V',3,1,30,100,1,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @v=LAST_INSERT_ID();
INSERT INTO ExistenciasVariante (EmpresaId,ProductoVarianteId,AlmacenId,StockFisico,StockReservado,StockTransito,StockMinimo,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES (@owner,@v,@w,3,0,0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QAFN06P1');
SET @e=LAST_INSERT_ID();

COMMIT;
SELECT @owner,@p,@v,@e;
