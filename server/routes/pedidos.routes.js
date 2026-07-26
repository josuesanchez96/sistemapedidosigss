const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

// GET /api/pedidos
router.get('/', async (req, res) => {
  try {
    if (isMock()) {
      const data = mockDb.Pedidos.map(p => {
        const prod = mockDb.Productos.find(pr => pr.codigo === p.codigo);
        const proc = mockDb.ProcesoCompra.find(pc => pc.numero_pedido === p.numero_pedido);
        const resp = proc ? mockDb.Responsables.find(r => r.id_responsable === proc.id_responsable) : null;
        return {
          ...p,
          descripcion_producto: prod ? prod.descripcion : 'N/A',
          id_responsable: proc ? proc.id_responsable : null,
          nombre_responsable: resp ? resp.nombre_completo : null
        };
      });
      return res.json({ success: true, data });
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
        pc.id_responsable,
        resp.nombre_completo AS nombre_responsable
      FROM Pedidos p
      INNER JOIN Productos prod ON p.codigo = prod.codigo
      LEFT JOIN ProcesoCompra pc ON p.numero_pedido = pc.numero_pedido
      LEFT JOIN Responsables resp ON pc.id_responsable = resp.id_responsable
      ORDER BY p.numero_pedido ASC
    `;
    const result = await pool.request().query(query);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/pedidos
router.post('/', async (req, res) => {
  try {
    const { numero_pedido, fecha_pedido, codigo, cantidad, justificacion } = req.body;

    if (!numero_pedido || !fecha_pedido || !codigo || !cantidad || !justificacion) {
      return res.status(400).json({
        success: false,
        error: 'Todos los campos (Número Pedido, Fecha, Producto, Cantidad y Justificación) son obligatorios.'
      });
    }

    const parsedNum = parseInt(numero_pedido, 10);
    const parsedCant = parseInt(cantidad, 10);

    if (isNaN(parsedNum) || parsedNum <= 0) {
      return res.status(400).json({ success: false, error: 'El número de pedido debe ser un entero positivo.' });
    }

    if (isNaN(parsedCant) || parsedCant <= 0) {
      return res.status(400).json({ success: false, error: 'La cantidad debe ser mayor a cero.' });
    }

    if (isMock()) {
      const exists = mockDb.Pedidos.some(p => p.numero_pedido === parsedNum);
      if (exists) {
        return res.status(400).json({ success: false, error: `El número de pedido ${parsedNum} ya existe.` });
      }

      // Validar producto existente
      const prod = mockDb.Productos.find(pr => pr.codigo === codigo);
      if (!prod) {
        return res.status(400).json({ success: false, error: `El producto ${codigo} no existe en el catálogo.` });
      }

      const newPedido = {
        numero_pedido: parsedNum,
        fecha_pedido,
        codigo,
        cantidad: parsedCant,
        justificacion
      };
      mockDb.Pedidos.unshift(newPedido);

      return res.status(201).json({
        success: true,
        data: newPedido,
        message: 'Pedido registrado exitosamente por Secretaría.'
      });
    }

    const pool = getPool();
    await pool.request()
      .input('numero_pedido', sql.Int, parsedNum)
      .input('fecha_pedido', sql.Date, fecha_pedido)
      .input('codigo', sql.VarChar(50), codigo)
      .input('cantidad', sql.Int, parsedCant)
      .input('justificacion', sql.VarChar(500), justificacion)
      .query(`
        INSERT INTO Pedidos (numero_pedido, fecha_pedido, codigo, cantidad, justificacion)
        VALUES (@numero_pedido, @fecha_pedido, @codigo, @cantidad, @justificacion)
      `);

    res.status(201).json({ success: true, message: 'Pedido registrado exitosamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/pedidos/bulk (Carga masiva desde Excel)
router.post('/bulk', async (req, res) => {
  try {
    const { pedidos } = req.body;
    if (!Array.isArray(pedidos) || pedidos.length === 0) {
      return res.status(400).json({ success: false, error: 'No se enviaron pedidos para importar.' });
    }

    const validos = pedidos.filter(p => {
      if (!p) return false;
      const num = parseInt(p.numero_pedido, 10);
      const cant = parseInt(p.cantidad, 10);
      const cod = p.codigo ? String(p.codigo).trim() : '';
      const fecha = p.fecha_pedido ? String(p.fecha_pedido).trim() : '';
      const just = p.justificacion ? String(p.justificacion).trim() : '';
      return !isNaN(num) && num > 0 && !isNaN(cant) && cant > 0 && cod !== '' && fecha !== '' && just !== '';
    });

    if (validos.length === 0) {
      return res.status(400).json({ success: false, error: 'Ningún pedido del archivo cuenta con datos completos y válidos (Número, Fecha, Código, Cantidad y Justificación).' });
    }

    // Validar productos existentes en el Catálogo de Productos antes de procesar
    let existingCodigosSet = new Set();
    let existingPedidosSet = new Set();

    if (isMock()) {
      existingCodigosSet = new Set(mockDb.Productos.map(p => String(p.codigo).trim()));
      existingPedidosSet = new Set(mockDb.Pedidos.map(p => p.numero_pedido));
    } else {
      const pool = getPool();
      const [prodRes, pedRes] = await Promise.all([
        pool.request().query('SELECT codigo FROM Productos'),
        pool.request().query('SELECT numero_pedido FROM Pedidos')
      ]);
      existingCodigosSet = new Set(prodRes.recordset.map(p => String(p.codigo).trim()));
      existingPedidosSet = new Set(pedRes.recordset.map(p => p.numero_pedido));
    }

    const faltantes = [];
    for (const item of validos) {
      const cod = String(item.codigo).trim();
      if (!existingCodigosSet.has(cod)) {
        if (!faltantes.includes(cod)) {
          faltantes.push(cod);
        }
      }
    }

    if (faltantes.length > 0) {
      const MAX_INLINE = 10;
      const primeros = faltantes.slice(0, MAX_INLINE).join(', ');
      const masTexto = faltantes.length > MAX_INLINE ? `, ... (y ${faltantes.length - MAX_INLINE} más)` : '';

      let detalleCompleto = '';
      if (faltantes.length > MAX_INLINE) {
        const todosCodigos = faltantes.join(', ');
        detalleCompleto = `<br><br><details style="text-align:left; font-size:12px; cursor:pointer;"><summary style="font-weight:600; color:#4f46e5; outline:none;">▶ Ver lista completa de los ${faltantes.length} códigos faltantes</summary><div style="max-height:120px; overflow-y:auto; border:1px solid #cbd5e1; border-radius:6px; padding:8px; margin-top:6px; background:#f8fafc; color:#334155; font-family:monospace; word-break:break-all;">${todosCodigos}</div></details>`;
      }

      return res.status(400).json({
        success: false,
        error: `No se pueden importar los pedidos porque no existen los códigos: <b>${primeros}${masTexto}</b> en el Catálogo de Productos.${detalleCompleto}<br><br>Por favor cárgalos primero antes de importar los pedidos.`,
        faltantes
      });
    }

    // Filtrar pedidos nuevos vs pedidos ya existentes (evitar duplicar numero_pedido)
    const nuevosToInsert = [];
    const yaExistentes = [];

    for (const item of validos) {
      const num = parseInt(item.numero_pedido, 10);
      if (existingPedidosSet.has(num)) {
        if (!yaExistentes.includes(num)) {
          yaExistentes.push(num);
        }
      } else {
        if (!nuevosToInsert.some(p => parseInt(p.numero_pedido, 10) === num)) {
          nuevosToInsert.push(item);
        }
      }
    }

    if (nuevosToInsert.length === 0) {
      const MAX_INLINE = 10;
      const primeros = yaExistentes.slice(0, MAX_INLINE).join(', ');
      const masTexto = yaExistentes.length > MAX_INLINE ? `, ... (y ${yaExistentes.length - MAX_INLINE} más)` : '';

      let detalleCompleto = '';
      if (yaExistentes.length > MAX_INLINE) {
        const todosExistentes = yaExistentes.join(', ');
        detalleCompleto = `<br><br><details style="text-align:left; font-size:12px; cursor:pointer;"><summary style="font-weight:600; color:#4f46e5; outline:none;">▶ Ver lista completa de los ${yaExistentes.length} pedidos existentes</summary><div style="max-height:120px; overflow-y:auto; border:1px solid #cbd5e1; border-radius:6px; padding:8px; margin-top:6px; background:#f8fafc; color:#334155; font-family:monospace; word-break:break-all;">${todosExistentes}</div></details>`;
      }

      return res.status(400).json({
        success: false,
        error: `No se agregó ningún pedido porque los <b>${yaExistentes.length}</b> números de pedido del archivo ya existen en el sistema: <b>${primeros}${masTexto}</b>.${detalleCompleto}<br><br>El número de pedido no se puede repetir.`,
        yaExistentes
      });
    }

    if (isMock()) {
      let count = 0;
      for (const item of nuevosToInsert) {
        const num = parseInt(item.numero_pedido, 10);
        const cant = parseInt(item.cantidad, 10);
        const cod = String(item.codigo).trim();
        const fecha = String(item.fecha_pedido).trim();
        const just = String(item.justificacion).trim();

        const newItem = { numero_pedido: num, fecha_pedido: fecha, codigo: cod, cantidad: cant, justificacion: just };
        mockDb.Pedidos.unshift(newItem);
        count++;
      }
      const omitidosMsg = yaExistentes.length > 0 ? ` (Se omitieron ${yaExistentes.length} pedidos porque sus números ya existían en el sistema).` : '.';
      return res.json({
        success: true,
        count,
        message: `Se importaron ${count} nuevos pedidos correctamente${omitidosMsg}`
      });
    }

    const pool = getPool();
    let count = 0;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      for (const item of nuevosToInsert) {
        const num = parseInt(item.numero_pedido, 10);
        const cant = parseInt(item.cantidad, 10);
        const cod = String(item.codigo).trim();
        const fecha = String(item.fecha_pedido).trim();
        const just = String(item.justificacion).trim();

        const request = new sql.Request(transaction);
        await request
          .input('numero_pedido', sql.Int, num)
          .input('fecha_pedido', sql.Date, fecha)
          .input('codigo', sql.VarChar(50), cod)
          .input('cantidad', sql.Int, cant)
          .input('justificacion', sql.VarChar(500), just)
          .query(`
            INSERT INTO Pedidos (numero_pedido, fecha_pedido, codigo, cantidad, justificacion)
            VALUES (@numero_pedido, @fecha_pedido, @codigo, @cantidad, @justificacion);
          `);
        count++;
      }
      await transaction.commit();

      const omitidosMsg = yaExistentes.length > 0 ? ` (Se omitieron ${yaExistentes.length} pedidos porque sus números ya existían en el sistema).` : '.';
      res.json({
        success: true,
        count,
        message: `Se importaron ${count} nuevos pedidos correctamente${omitidosMsg}`
      });
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
