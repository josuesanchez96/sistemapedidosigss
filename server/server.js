const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { connectDB } = require('./config/db');

// Importar rutas
const catalogosRoutes = require('./routes/catalogos.routes');
const pedidosRoutes = require('./routes/pedidos.routes');
const procesosRoutes = require('./routes/procesos.routes');
const ordenesRoutes = require('./routes/ordenes.routes');
const recepcionesRoutes = require('./routes/recepciones.routes');
const reportesRoutes = require('./routes/reportes.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Servir archivos estáticos del frontend
app.use(express.static(path.join(__dirname, '../public')));

// Registrar API Endpoints
app.use('/api/catalogos', catalogosRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/procesos', procesosRoutes);
app.use('/api/ordenes', ordenesRoutes);
app.use('/api/recepciones', recepcionesRoutes);
app.use('/api/reportes', reportesRoutes);

// Ruta por defecto para SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Manejador global de errores
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.warn('⚠️ [CLIENT ERROR] JSON sintácticamente inválido recibido.');
    return res.status(400).json({
      success: false,
      error: 'El cuerpo de la petición contiene un formato JSON inválido.'
    });
  }
  console.error('❌ [SERVER ERROR]', err.stack);
  res.status(500).json({
    success: false,
    error: 'Ocurrió un error interno en el servidor.',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Inicializar base de datos e iniciar servidor HTTP
async function startServer() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`🚀 Servidor de Gestión de Compras ejecutándose en: http://localhost:${PORT}`);
  });
}

startServer();
