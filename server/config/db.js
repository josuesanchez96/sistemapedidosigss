require('dotenv').config();

const isWinAuth = process.env.DB_WIN_AUTH === 'true';
const sql = isWinAuth ? require('mssql/msnodesqlv8') : require('mssql');

let config;

if (isWinAuth) {
  const server = process.env.DB_SERVER || 'localhost';
  const database = process.env.DB_NAME || 'Pedidos2026';
  const driver = process.env.DB_ODBC_DRIVER || 'ODBC Driver 17 for SQL Server';

  config = {
    connectionString: `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=yes;`
  };
} else {
  config = {
    server: process.env.DB_SERVER || 'localhost',
    database: process.env.DB_NAME || 'Pedidos2026',
    port: parseInt(process.env.DB_PORT || '1433', 10),
    user: process.env.DB_USER || 'sa',
    password: process.env.DB_PASSWORD || '',
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERT === 'true'
    }
  };
}

// Store local in-memory fallback state if MSSQL connection fails or DB_MOCK is true
const mockDb = {
  Productos: [
    { codigo: '7', descripcion: 'Clindamicina clorhidrato Cápsula 300 mg', renglon: '266' },
    { codigo: '10534', descripcion: 'Sitagliptina Fosfato Comprimido recubierto 100 mg', renglon: '266' },
    { codigo: '354', descripcion: 'Metformina Tableta de liberación prolongada 1000 mg', renglon: '266' },
    { codigo: '599', descripcion: 'Hierro aminoquelado + ácido fólico Tableta 30 mg + 250-300 mcg', renglon: '266' }
  ],
  Responsables: [
    { id_responsable: 'SHN', nombre_completo: 'Sheny Magaly' },
    { id_responsable: 'ANA', nombre_completo: 'Ana Luisa' },
    { id_responsable: 'DEN', nombre_completo: 'Dennise Orozco' },
    { id_responsable: 'MAB', nombre_completo: 'Maby Soc' }
  ],
  TipoCompra: [
    { id_tipo_compra: 'CD', nombre_tipo: 'Compra Directa' },
    { id_tipo_compra: 'CA', nombre_tipo: 'Contrato Abierto' },
    { id_tipo_compra: 'BC', nombre_tipo: 'Baja Cuantía' },
    { id_tipo_compra: 'CT', nombre_tipo: 'Cotización' },
    { id_tipo_compra: 'LP', nombre_tipo: 'Licitación Pública' }
  ],
  Proveedores: [
    { nit: '2342855', nombre_proveedor: 'Instituto Guatemalteco de Seguridad Social' },
    { nit: '1234567', nombre_proveedor: 'Droguería Guatemala, S. A.' }
  ],
  Pedidos: [
    { numero_pedido: 1000, fecha_pedido: '2026-07-21', codigo: '7', cantidad: 10000, justificacion: 'Segunda Programación Cuatrimestral de Compras 2026' },
    { numero_pedido: 1005, fecha_pedido: '2026-07-21', codigo: '354', cantidad: 1200, justificacion: 'Segunda Programación Cuatrimestral de Compras 2026' },
    { numero_pedido: 1006, fecha_pedido: '2026-07-21', codigo: '7', cantidad: 200, justificacion: 'Segunda Programación Cuatrimestral de Compras 2026' },
    { numero_pedido: 1007, fecha_pedido: '2026-07-21', codigo: '599', cantidad: 11200, justificacion: 'Segunda Programación Cuatrimestral de Compras 2026' }
  ],
  ProcesoCompra: [
    { id_proceso: 1, numero_pedido: 1000, id_responsable: 'SHN' },
    { id_proceso: 2, numero_pedido: 1005, id_responsable: 'ANA' },
    { id_proceso: 3, numero_pedido: 1006, id_responsable: 'DEN' },
    { id_proceso: 4, numero_pedido: 1007, id_responsable: 'MAB' }
  ],
  OrdenCompra: [
    { numero_orden_compra: '123123', numero_pedido: 1000, fecha_orden: '2026-07-20', fecha_notificacion: '2026-07-21', fecha_vencimiento: '2026-07-31', fecha_entrega_orden: '2026-07-21', fecha_entrega_expediente: '2026-07-21', id_tipo_compra: 'BC' }
  ],
  RecepcionCompra: [
    { id_recepcion_compra: 1, numero_orden_compra: '123123', fecha_ingreso: '2026-07-25', serie_factura: 'ABC123ABC', numero_factura: '22223330', nit: '2342855', precio_unitario: 0.50 }
  ]
};

let pool = null;
let isMocking = process.env.DB_MOCK === 'true';

async function connectDB() {
  if (isMocking) {
    console.log('ℹ️ [DB] Modo demostración activado (DB_MOCK=true). Usando estado local en memoria.');
    return null;
  }

  try {
    pool = await sql.connect(config);
    console.log('✅ [DB] Conexión establecida exitosamente con SQL Server (Pedidos2026)');
    return pool;
  } catch (err) {
    console.error('⚠️ [DB] No se pudo conectar a SQL Server live:', err);
    console.log('🔄 [DB] Conmutando a modo fallback en memoria para pruebas continuas...');
    isMocking = true;
    return null;
  }
}

function getPool() {
  return pool;
}

function isMock() {
  return isMocking;
}

module.exports = {
  sql,
  config,
  connectDB,
  getPool,
  isMock,
  mockDb
};
