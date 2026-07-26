-- ===================================================
-- SCRIPT DE CREACIÓN DE BASE DE DATOS Y TABLAS T-SQL
-- Base de Datos: Pedidos2026
-- ===================================================

IF NOT EXISTS (SELECT * FROM sys.databases WHERE name = 'Pedidos2026')
BEGIN
    CREATE DATABASE Pedidos2026;
END
GO

USE Pedidos2026;
GO

-- 1. Tabla Productos
IF OBJECT_ID('dbo.Productos', 'U') IS NOT NULL DROP TABLE dbo.Productos;
CREATE TABLE Productos(
    codigo VARCHAR(50) PRIMARY KEY,
    descripcion VARCHAR(250) NOT NULL,
    renglon VARCHAR(20) 
);
GO

-- 2. Tabla Responsables
IF OBJECT_ID('dbo.Responsables', 'U') IS NOT NULL DROP TABLE dbo.Responsables;
CREATE TABLE Responsables(
    id_responsable CHAR(3) PRIMARY KEY,
    nombre_completo VARCHAR(150) NOT NULL
);
GO

-- 3. Tabla TipoCompra
IF OBJECT_ID('dbo.TipoCompra', 'U') IS NOT NULL DROP TABLE dbo.TipoCompra;
CREATE TABLE TipoCompra(
    id_tipo_compra CHAR(3) PRIMARY KEY,
    nombre_tipo VARCHAR(50) NOT NULL UNIQUE
);
GO

-- 4. Tabla Proveedores
IF OBJECT_ID('dbo.Proveedores', 'U') IS NOT NULL DROP TABLE dbo.Proveedores;
CREATE TABLE Proveedores(
    nit VARCHAR(25) PRIMARY KEY,
    nombre_proveedor VARCHAR(200) NOT NULL
);
GO

-- 5. Tabla Pedidos
IF OBJECT_ID('dbo.Pedidos', 'U') IS NOT NULL DROP TABLE dbo.Pedidos;
CREATE TABLE Pedidos(
    numero_pedido INT PRIMARY KEY,
    fecha_pedido DATE NOT NULL,
    codigo VARCHAR(50) NOT NULL,
    cantidad INT NOT NULL,
    justificacion VARCHAR(500) NOT NULL,
    CONSTRAINT FK_PedidoProducto FOREIGN KEY(codigo) REFERENCES Productos(codigo) ON UPDATE CASCADE ON DELETE NO ACTION
);
GO

-- 6. Tabla ProcesoCompra
IF OBJECT_ID('dbo.ProcesoCompra', 'U') IS NOT NULL DROP TABLE dbo.ProcesoCompra;
CREATE TABLE ProcesoCompra(
    id_proceso INT IDENTITY(1,1) PRIMARY KEY,
    numero_pedido INT NOT NULL UNIQUE,
    id_responsable CHAR(3) NOT NULL,
    CONSTRAINT FK_ProcesoPedido FOREIGN KEY(numero_pedido) REFERENCES Pedidos(numero_pedido) ON DELETE CASCADE,
    CONSTRAINT FK_ProcesoResponsable FOREIGN KEY(id_responsable) REFERENCES Responsables(id_responsable) ON UPDATE CASCADE
);
GO

-- 7. Tabla OrdenCompra
IF OBJECT_ID('dbo.OrdenCompra', 'U') IS NOT NULL DROP TABLE dbo.OrdenCompra;
CREATE TABLE OrdenCompra(
    numero_orden_compra CHAR(10) PRIMARY KEY,
    numero_pedido INT NOT NULL,
    fecha_orden DATE NOT NULL,
    fecha_notificacion DATE NOT NULL,
    fecha_vencimiento DATE,
    fecha_entrega_orden DATE,
    fecha_entrega_expediente DATE,
    id_tipo_compra CHAR(3) NOT NULL,
    CONSTRAINT FK_OC_Pedido FOREIGN KEY(numero_pedido) REFERENCES Pedidos(numero_pedido),
    CONSTRAINT FK_OC_TipoCompra FOREIGN KEY(id_tipo_compra) REFERENCES TipoCompra(id_tipo_compra)
);
GO

-- 8. Tabla RecepcionCompra
IF OBJECT_ID('dbo.RecepcionCompra', 'U') IS NOT NULL DROP TABLE dbo.RecepcionCompra;
CREATE TABLE RecepcionCompra(
	id_recepcion_compra INT IDENTITY (1,1) PRIMARY KEY,
    numero_orden_compra CHAR(10) NOT NULL,
    fecha_ingreso DATE NOT NULL,
    serie_factura VARCHAR(30) NOT NULL,
    numero_factura VARCHAR(30) NOT NULL,
    nit VARCHAR(25) NOT NULL,
    precio_unitario DECIMAL(18,2) NOT NULL,

    CONSTRAINT FK_RecepcionOrden
        FOREIGN KEY(numero_orden_compra)
        REFERENCES OrdenCompra(numero_orden_compra),

    CONSTRAINT FK_RecepcionProveedor
        FOREIGN KEY(nit)
        REFERENCES Proveedores(nit)
);
GO
