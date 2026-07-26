const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

// GET /api/procesos: Obtener todos los pedidos junto con su asignación en ProcesoCompra (si existe)
router.get('/', async (req, res) => {
  try {
    if (isMock()) {
      const result = mockDb.Pedidos.map(p => {
        const prod = mockDb.Productos.find(pr => pr.codigo === p.codigo);
        const proc = mockDb.ProcesoCompra.find(pc => pc.numero_pedido === p.numero_pedido);
        return {
          numero_pedido: p.numero_pedido,
          fecha_pedido: p.fecha_pedido,
          codigo: p.codigo,
          descripcion_producto: prod ? prod.descripcion : '',
          cantidad: p.cantidad,
          justificacion: p.justificacion,
          id_responsable: proc ? proc.id_responsable : ''
        };
      });
      return res.json({ success: true, data: result });
    }

    const pool = getPool();
    const query = `
      SELECT 
        p.numero_pedido,
        CONVERT(VARCHAR(10), p.fecha_pedido, 120) AS fecha_pedido,
        p.codigo,
        prod.descripcion AS descripcion_producto,
        p.cantidad,
        p.justificacion,
        ISNULL(pc.id_responsable, '') AS id_responsable
      FROM Pedidos p
      INNER JOIN Productos prod ON p.codigo = prod.codigo
      LEFT JOIN ProcesoCompra pc ON p.numero_pedido = pc.numero_pedido
      ORDER BY p.numero_pedido ASC
    `;
    const result = await pool.request().query(query);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/procesos/batch: Guardado masivo de selecciones en la tabla ProcesoCompra
router.post('/batch', async (req, res) => {
  try {
    const { asignaciones } = req.body; // Array of { numero_pedido, id_responsable }

    if (!Array.isArray(asignaciones)) {
      return res.status(400).json({ success: false, error: 'El campo "asignaciones" debe ser un arreglo de objetos.' });
    }

    // Filtrar solo asignaciones válidas (con id_responsable seleccionado)
    const validas = asignaciones.filter(a => a.numero_pedido && a.id_responsable && a.id_responsable.trim() !== '');

    if (isMock()) {
      validas.forEach(item => {
        const idx = mockDb.ProcesoCompra.findIndex(pc => pc.numero_pedido === parseInt(item.numero_pedido, 10));
        if (idx >= 0) {
          mockDb.ProcesoCompra[idx].id_responsable = item.id_responsable;
        } else {
          mockDb.ProcesoCompra.push({
            id_proceso: mockDb.ProcesoCompra.length + 1,
            numero_pedido: parseInt(item.numero_pedido, 10),
            id_responsable: item.id_responsable
          });
        }
      });

      return res.json({
        success: true,
        message: `Se guardaron exitosamente ${validas.length} asignación(es) de responsables en ProcesoCompra.`
      });
    }

    const pool = getPool();
    const transaction = new sql.Transaction(pool);

    await transaction.begin();

    try {
      for (const item of validas) {
        const numPedido = parseInt(item.numero_pedido, 10);
        const reqItem = new sql.Request(transaction);
        reqItem.input('numero_pedido', sql.Int, numPedido);
        reqItem.input('id_responsable', sql.Char(3), item.id_responsable);

        // Usar MERGE para actualizar o insertar manteniendo la restricción UNIQUE en numero_pedido
        await reqItem.query(`
          MERGE INTO ProcesoCompra AS Target
          USING (SELECT @numero_pedido AS numero_pedido, @id_responsable AS id_responsable) AS Source
          ON (Target.numero_pedido = Source.numero_pedido)
          WHEN MATCHED THEN
            UPDATE SET Target.id_responsable = Source.id_responsable
          WHEN NOT MATCHED THEN
            INSERT (numero_pedido, id_responsable) VALUES (Source.numero_pedido, Source.id_responsable);
        `);
      }

      await transaction.commit();

      res.json({
        success: true,
        message: `Procesamiento masivo completado. Se guardaron ${validas.length} asignaciones en SQL Server.`
      });
    } catch (txErr) {
      await transaction.rollback();
      throw txErr;
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
