-- ===================================================
-- SCRIPT DE DATOS INICIALES (SEED) T-SQL
-- Base de Datos: Pedidos2026
-- ===================================================

USE Pedidos2026;
GO

-- 1. Insertar Productos
INSERT INTO Productos (codigo, descripcion, renglon) VALUES
('7', 'Clindamicina clorhidrato Cápsula 300 mg', '266'),
('10534', 'Sitagliptina Fosfato Comprimido recubierto 100 mg', '266'),
('354', 'Metformina Tableta de liberación prolongada 1000 mg', '266'),
('599', 'Hierro aminoquelado + ácido fólico Tableta 30 mg + 250-300 mcg', '266');
GO

-- 2. Insertar Responsables
INSERT INTO Responsables (id_responsable, nombre_completo) VALUES
('SHN', 'Sheny Magaly'),
('ANA', 'Ana Luisa'),
('DEN', 'Dennise Orozco'),
('MAB', 'Maby Soc');
GO

-- 3. Insertar TipoCompra
INSERT INTO TipoCompra (id_tipo_compra, nombre_tipo) VALUES
('CD', 'Compra Directa'),
('CA', 'Contrato Abierto'),
('BC', 'Baja Cuantía'),
('CT', 'Cotización'),
('LP', 'Licitación Pública');
GO

-- 4. Insertar Proveedores
INSERT INTO Proveedores (nit, nombre_proveedor) VALUES
('2342855', 'Instituto Guatemalteco de Seguridad Social'),
('1234567', 'Droguería Guatemala, S. A.');
GO

-- 5. Insertar Pedidos
INSERT INTO Pedidos (numero_pedido, fecha_pedido, codigo, cantidad, justificacion) VALUES
(1000, '2026-07-21', '7', 10000, 'Segunda Programación Cuatrimestral de Compras 2026'),
(1005, '2026-07-21', '354', 1200, 'Segunda Programación Cuatrimestral de Compras 2026'),
(1006, '2026-07-21', '7', 200, 'Segunda Programación Cuatrimestral de Compras 2026'),
(1007, '2026-07-21', '599', 11200, 'Segunda Programación Cuatrimestral de Compras 2026');
GO

-- 6. Insertar ProcesoCompra (Asignaciones)
INSERT INTO ProcesoCompra (numero_pedido, id_responsable) VALUES
(1000, 'SHN'),
(1005, 'ANA'),
(1006, 'DEN'),
(1007, 'MAB');
GO

-- 7. Insertar OrdenCompra
INSERT INTO OrdenCompra (numero_orden_compra, numero_pedido, fecha_orden, fecha_notificacion, fecha_vencimiento, fecha_entrega_orden, fecha_entrega_expediente, id_tipo_compra) VALUES
('123123', 1000, '2026-07-20', '2026-07-21', '2026-07-31', '2026-07-21', '2026-07-21', 'BC');
GO

-- 8. Insertar RecepcionCompra
INSERT INTO RecepcionCompra (numero_orden_compra, fecha_ingreso, serie_factura, numero_factura, nit, precio_unitario) VALUES
('123123', '2026-07-25', 'ABC123ABC', '22223330', '2342855', 0.50);
GO
