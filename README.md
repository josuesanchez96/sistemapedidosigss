# 🛒 Sistema de Gestión de Compras - Pedidos2026

Aplicación Web Completa para la Gestión de Compras y Adquisiciones integrada con **SQL Server (T-SQL)**, **Node.js (Express API REST)** y una interfaz de usuario interactiva y moderna construida con **HTML5, CSS3 (Tailwind CSS)** y **Alpine.js**.

---

## 🗄️ Esquema de Base de Datos y Scripts SQL

Los scripts T-SQL se encuentran organizados en la carpeta `database/`:

1. **`database/01_schema.sql`**: Script DDL para crear la base de datos `Pedidos2026` y las 8 tablas requeridas:
   - `Productos` (codigo, descripcion, renglon)
   - `Responsables` (id_responsable, nombre_completo)
   - `TipoCompra` (id_tipo_compra, nombre_tipo)
   - `Proveedores` (nit, nombre_proveedor)
   - `Pedidos` (numero_pedido, fecha_pedido, codigo, cantidad, justificacion)
   - `ProcesoCompra` (id_proceso, numero_pedido, id_responsable)
   - `OrdenCompra` (numero_orden_compra, numero_pedido, fecha_orden, fecha_notificacion, ...)
   - `RecepcionCompra` (id_recepcion_compra, numero_orden_compra, fecha_ingreso, ...)

2. **`database/02_seed.sql`**: Script T-SQL con datos iniciales para catálogos y transacciones de prueba.

---

## 🚀 Instalación y Ejecución

### Requisitos
- **Node.js**: v16+ instalado.
- **SQL Server**: Instancia activa de SQL Server (opcional: la aplicación incluye un modo fallback en memoria de demostración en caso de no contar con una instancia local al momento de probar).

### Pasos
1. **Instalar dependencias**:
   ```bash
   npm install
   ```

2. **Configurar Variables de Entorno (`.env`)**:
   Edita el archivo `.env` según las credenciales de tu SQL Server:
   ```env
   PORT=3000
   DB_USER=sa
   DB_PASSWORD=TuPasswordSeguro123!
   DB_SERVER=localhost
   DB_NAME=Pedidos2026
   DB_PORT=1433
   DB_ENCRYPT=false
   DB_TRUST_SERVER_CERT=true
   DB_MOCK=false
   ```
   *(Si `DB_MOCK=true`, la app se ejecuta inmediatamente en modo simulación con persistencia en memoria).*

3. **Iniciar el servidor backend**:
   ```bash
   npm start
   ```

4. **Abrir en el Navegador**:
   Visita `http://localhost:3000`.

---

## 💻 Requerimientos Funcionales Implementados

- **Proceso 1: Módulo de Catálogos**: Vistas CRUD interactivas para Productos, Responsables, TipoCompra y Proveedores.
- **Proceso 2: Módulo de Secretaría (Ingreso de Pedidos)**: Formulario con validaciones en tiempo real y desplegable dinámico de Productos.
- **Proceso 3: Asignación Rápida de Responsables**: Tabla interactiva con desplegables por fila y botón de **Guardar Cambios** masivo para actualizar `ProcesoCompra`.
- **Módulo de Ejecución de Compras**: Formularios para **Generar Orden de Compra** y **Recepción de Compra** con cálculo de importes.
- **Dashboard / Reporte Final**: Ejecución de la consulta T-SQL unificada exacta con soporte para búsqueda, métricas KPI y exportación CSV.
