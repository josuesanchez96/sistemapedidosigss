const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

function cleanSentinelDate(val) {
  if (!val) return null;
  const str = String(val).trim();
  if (!str || str.startsWith('9999') || str.startsWith('0001') || str.startsWith('1900') || str === 'null' || str === 'undefined') {
    return null;
  }
  return str;
}

function parseDateInput(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  
  if (val instanceof Date && !isNaN(val)) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    if (y === 9999 || y === 1 || y === 1900) return fallback;
    return `${y}-${m}-${d}`;
  }

  if (typeof val === 'number' || (typeof val === 'string' && /^\d{5}(\.\d+)?$/.test(val.trim()))) {
    const num = parseFloat(val);
    if (!isNaN(num) && num > 10000 && num < 100000) {
      const jsDate = new Date(Math.round((num - 25569) * 86400 * 1000));
      if (!isNaN(jsDate)) {
        const y = jsDate.getUTCFullYear();
        const m = String(jsDate.getUTCMonth() + 1).padStart(2, '0');
        const d = String(jsDate.getUTCDate()).padStart(2, '0');
        if (y === 9999 || y === 1 || y === 1900) return fallback;
        return `${y}-${m}-${d}`;
      }
    }
  }

  const str = String(val).trim();
  if (!str || str.startsWith('9999') || str.startsWith('0001') || str.startsWith('1900') || str.toLowerCase() === 'null' || str.toLowerCase() === 'undefined') return fallback;

  const regexDMY = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/;
  const matchDMY = str.match(regexDMY);
  if (matchDMY) {
    const day = matchDMY[1].padStart(2, '0');
    const month = matchDMY[2].padStart(2, '0');
    const year = matchDMY[3];
    if (year === '9999' || year === '0001' || year === '1900') return fallback;
    return `${year}-${month}-${day}`;
  }

  const regexYMD = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/;
  const matchYMD = str.match(regexYMD);
  if (matchYMD) {
    const year = matchYMD[1];
    const month = matchYMD[2].padStart(2, '0');
    const day = matchYMD[3].padStart(2, '0');
    if (year === '9999' || year === '0001' || year === '1900') return fallback;
    return `${year}-${month}-${day}`;
  }

  return str;
}

async function ensureProveedorExists(pool, nit, nombre = 'PROVEEDOR GENERAL') {
  if (!nit) return 'CF';
  const cleanNit = String(nit).trim();
  if (!cleanNit) return 'CF';

  if (isMock()) {
    const exists = mockDb.Proveedores.some(p => p.nit === cleanNit);
    if (!exists) {
      mockDb.Proveedores.push({ nit: cleanNit, nombre_proveedor: nombre });
    }
    return cleanNit;
  }

  try {
    const check = await pool.request()
      .input('nit', sql.VarChar(25), cleanNit)
      .query(`SELECT nit FROM Proveedores WHERE nit = @nit`);

    if (check.recordset.length === 0) {
      await pool.request()
        .input('nit', sql.VarChar(25), cleanNit)
        .input('nombre_proveedor', sql.VarChar(150), nombre)
        .query(`INSERT INTO Proveedores (nit, nombre_proveedor) VALUES (@nit, @nombre_proveedor)`);
    }
  } catch (err) {
    console.error('Error auto-creando proveedor:', err.message);
  }
  return cleanNit;
}

async function ensureOrdenExists(pool, numOrden) {
  if (!numOrden) return;
  const cleanOrden = String(numOrden).trim();
  if (!cleanOrden) return;

  if (isMock()) {
    const exists = mockDb.OrdenCompra.some(o => o.numero_orden_compra === cleanOrden);
    if (!exists) {
      mockDb.OrdenCompra.push({
        numero_orden_compra: cleanOrden,
        numero_pedido: 1,
        id_tipo_compra: 'BC'
      });
    }
    return;
  }

  try {
    const check = await pool.request()
      .input('numero_orden_compra', sql.Char(10), cleanOrden)
      .query(`SELECT numero_orden_compra FROM OrdenCompra WHERE numero_orden_compra = @numero_orden_compra`);

    if (check.recordset.length === 0) {
      await pool.request()
        .input('numero_orden_compra', sql.Char(10), cleanOrden)
        .input('numero_pedido', sql.Int, 1)
        .input('id_tipo_compra', sql.Char(5), 'BC')
        .query(`INSERT INTO OrdenCompra (numero_orden_compra, numero_pedido, id_tipo_compra) VALUES (@numero_orden_compra, @numero_pedido, @id_tipo_compra)`);
    }
  } catch (err) {
    console.error('Error auto-creando orden de compra:', err.message);
  }
}

// GET /api/recepciones
router.get('/', async (req, res) => {
  try {
    if (isMock()) {
      const data = mockDb.RecepcionCompra.map(rc => {
        const oc = mockDb.OrdenCompra.find(o => String(o.numero_orden_compra).trim() === String(rc.numero_orden_compra).trim());
        const ped = oc ? mockDb.Pedidos.find(p => p.numero_pedido === oc.numero_pedido) : null;
        const prod = ped ? mockDb.Productos.find(pr => pr.codigo === ped.codigo) : null;
        const prov = mockDb.Proveedores.find(p => p.nit === rc.nit);
        return {
          ...rc,
          numero_pedido: oc ? oc.numero_pedido : null,
          fecha_pedido: ped ? cleanSentinelDate(ped.fecha_pedido) : null,
          descripcion_producto: prod ? prod.descripcion : 'N/A',
          cantidad: ped ? ped.cantidad : null,
          fecha_ingreso: cleanSentinelDate(rc.fecha_ingreso),
          nombre_proveedor: prov ? prov.nombre_proveedor : (rc.nit || 'CF')
        };
      });
      return res.json({ success: true, data });
    }

    const pool = getPool();
    const query = `
      SELECT 
        rc.id_recepcion_compra,
        rc.numero_orden_compra,
        oc.numero_pedido,
        CONVERT(VARCHAR(10), p.fecha_pedido, 120) AS fecha_pedido,
        prod.descripcion AS descripcion_producto,
        p.cantidad,
        CONVERT(VARCHAR(10), rc.fecha_ingreso, 120) AS fecha_ingreso,
        rc.serie_factura,
        rc.numero_factura,
        rc.nit,
        COALESCE(prov.nombre_proveedor, rc.nit, 'CF') AS nombre_proveedor,
        rc.precio_unitario
      FROM RecepcionCompra rc
      LEFT JOIN OrdenCompra oc ON RTRIM(rc.numero_orden_compra) = RTRIM(oc.numero_orden_compra)
      LEFT JOIN Pedidos p ON oc.numero_pedido = p.numero_pedido
      LEFT JOIN Productos prod ON p.codigo = prod.codigo
      LEFT JOIN Proveedores prov ON rc.nit = prov.nit
      ORDER BY rc.fecha_ingreso DESC
    `;
    const result = await pool.request().query(query);

    const cleanedData = result.recordset.map(row => ({
      ...row,
      fecha_pedido: cleanSentinelDate(row.fecha_pedido),
      fecha_ingreso: cleanSentinelDate(row.fecha_ingreso)
    }));

    res.json({ success: true, data: cleanedData });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/recepciones
router.post('/', async (req, res) => {
  try {
    const {
      numero_orden_compra,
      fecha_ingreso,
      serie_factura,
      numero_factura,
      nit,
      precio_unitario
    } = req.body;

    if (!numero_orden_compra) {
      return res.status(400).json({
        success: false,
        error: 'El Número de Orden de Compra es obligatorio.'
      });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const parsedFecha = parseDateInput(fecha_ingreso, todayStr);
    const parsedPrecio = parseFloat(precio_unitario) || 0.0;
    const cleanNumOrden = String(numero_orden_compra).trim();
    const cleanSerie = String(serie_factura || '').trim();
    const cleanNoFactura = String(numero_factura || '').trim();
    const cleanNitInput = String(nit || 'CF').trim();

    if (isMock()) {
      const validNit = await ensureProveedorExists(null, cleanNitInput);
      await ensureOrdenExists(null, cleanNumOrden);

      const newRec = {
        id_recepcion_compra: mockDb.RecepcionCompra.length + 1,
        numero_orden_compra: cleanNumOrden,
        fecha_ingreso: parsedFecha,
        serie_factura: cleanSerie,
        numero_factura: cleanNoFactura,
        nit: validNit,
        precio_unitario: parsedPrecio
      };
      mockDb.RecepcionCompra.unshift(newRec);

      return res.status(201).json({ success: true, data: newRec, message: 'Recepción de compra registrada exitosamente.' });
    }

    const pool = getPool();
    const validNit = await ensureProveedorExists(pool, cleanNitInput);
    await ensureOrdenExists(pool, cleanNumOrden);

    await pool.request()
      .input('numero_orden_compra', sql.Char(10), cleanNumOrden)
      .input('fecha_ingreso', sql.Date, parsedFecha)
      .input('serie_factura', sql.VarChar(30), cleanSerie)
      .input('numero_factura', sql.VarChar(30), cleanNoFactura)
      .input('nit', sql.VarChar(25), validNit)
      .input('precio_unitario', sql.Decimal(18, 2), parsedPrecio)
      .query(`
        INSERT INTO RecepcionCompra (
          numero_orden_compra, fecha_ingreso, serie_factura, numero_factura, nit, precio_unitario
        ) VALUES (
          @numero_orden_compra, @fecha_ingreso, @serie_factura, @numero_factura, @nit, @precio_unitario
        )
      `);

    res.status(201).json({ success: true, message: 'Recepción de compra registrada exitosamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/recepciones/bulk
router.post('/bulk', async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'No se recibieron registros para procesar.' });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    let insertedCount = 0;

    if (isMock()) {
      for (const item of items) {
        const cleanNumOrden = String(item.numero_orden_compra || '').trim();
        if (!cleanNumOrden) continue;

        const validNit = await ensureProveedorExists(null, item.nit || 'CF');
        await ensureOrdenExists(null, cleanNumOrden);

        const parsedFecha = parseDateInput(item.fecha_ingreso, todayStr);
        const parsedPrecio = parseFloat(item.precio_unitario) || 0.0;

        mockDb.RecepcionCompra.unshift({
          id_recepcion_compra: mockDb.RecepcionCompra.length + 1,
          numero_orden_compra: cleanNumOrden,
          fecha_ingreso: parsedFecha,
          serie_factura: String(item.serie_factura || '').trim(),
          numero_factura: String(item.numero_factura || '').trim(),
          nit: validNit,
          precio_unitario: parsedPrecio
        });
        insertedCount++;
      }
      return res.json({ success: true, count: insertedCount, message: `Se procesaron ${insertedCount} recepciones de compra exitosamente.` });
    }

    const pool = getPool();
    for (const item of items) {
      const cleanNumOrden = String(item.numero_orden_compra || '').trim();
      if (!cleanNumOrden) continue;

      const validNit = await ensureProveedorExists(pool, item.nit || 'CF');
      await ensureOrdenExists(pool, cleanNumOrden);

      const parsedFecha = parseDateInput(item.fecha_ingreso, todayStr);
      const parsedPrecio = parseFloat(item.precio_unitario) || 0.0;

      await pool.request()
        .input('numero_orden_compra', sql.Char(10), cleanNumOrden)
        .input('fecha_ingreso', sql.Date, parsedFecha)
        .input('serie_factura', sql.VarChar(30), String(item.serie_factura || '').trim())
        .input('numero_factura', sql.VarChar(30), String(item.numero_factura || '').trim())
        .input('nit', sql.VarChar(25), validNit)
        .input('precio_unitario', sql.Decimal(18, 2), parsedPrecio)
        .query(`
          INSERT INTO RecepcionCompra (
            numero_orden_compra, fecha_ingreso, serie_factura, numero_factura, nit, precio_unitario
          ) VALUES (
            @numero_orden_compra, @fecha_ingreso, @serie_factura, @numero_factura, @nit, @precio_unitario
          )
        `);
      insertedCount++;
    }

    res.json({ success: true, count: insertedCount, message: `Se importaron ${insertedCount} recepciones de compra correctamente.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
