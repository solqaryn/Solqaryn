START TRANSACTION;
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES
('QA Resolucion Tierra',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),
('QA Resolucion Agua',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)),
('QA Resolucion Viento',0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @a=(SELECT Id FROM Empresas WHERE Nombre='QA Resolucion Tierra');
SET @b=(SELECT Id FROM Empresas WHERE Nombre='QA Resolucion Agua');
SET @c=(SELECT Id FROM Empresas WHERE Nombre='QA Resolucion Viento');
INSERT INTO TiendasPublicadas (EmpresaId,Slug,Publicada,SubdominioHabilitado,DominioPropio,DominioVerificadoUtc,DominioValidoHastaUtc,Principal,Version) VALUES
(@a,'prueba-tierra',1,1,'tierra.example.org',UTC_TIMESTAMP()-INTERVAL 1 HOUR,UTC_TIMESTAMP()+INTERVAL 23 HOUR,'slug','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
(@b,'prueba-agua',1,0,'agua.example.org',NULL,NULL,'slug','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'),
(@c,'prueba-viento',1,1,NULL,NULL,NULL,'slug','cccccccccccccccccccccccccccccccc');
INSERT INTO Categorias (EmpresaId,Nombre,Descripcion,Activa,Eliminada,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario) VALUES
(@a,'Categoria Tierra','QA temporal',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QATIENDAP2'),
(@b,'Categoria Agua','QA temporal',1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QATIENDAP2');
INSERT INTO Productos (EmpresaId,CategoriaId,Nombre,Marca,Modelo,Descripcion,TipoInventario,Cantidad,Costo,Precio,UmbralStockBajo,Activo,EsDestacado,Eliminado,FechaCreacion,FechaActualizacion,CreadoPorNombreUsuario)
SELECT EmpresaId,Id,CONCAT('Producto ',SUBSTRING(Nombre,11)),'','','QA temporal',1,0,30,100,1,1,1,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'QATIENDAP2'
FROM Categorias WHERE (EmpresaId=@a AND Nombre='Categoria Tierra') OR (EmpresaId=@b AND Nombre='Categoria Agua');
COMMIT;
