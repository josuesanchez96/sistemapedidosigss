const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

// Helper robusto para formatear fechas YYYY-MM-DD (Soporta DD/MM/YYYY, Excel Serials y Objetos Date)
function parseDateInput(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  
  // Objeto Date de JavaScript (SheetJS)
  if (val instanceof Date && !isNaN(val)) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    if (y === 9999 || y === 1 || y === 1900) return fallback;
    return `${y}-${m}-${d}`;
  }

  // Número de serie de fecha en Excel (ej: 45120)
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

  // DD/MM/YYYY o DD-MM-YYYY (ej: 25/07/2026 o 5/7/2026)
  const regexDMY = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/;
  const matchDMY = str.match(regexDMY);
  if (matchDMY) {
    const day = matchDMY[1].padStart(2, '0');
    const month = matchDMY[2].padStart(2, '0');
    const year = matchDMY[3];
    if (year === '9999' || year === '0001' || year === '1900') return fallback;
    return `${year}-${month}-${day}`;
  }

  // YYYY/MM/DD o YYYY-MM-DD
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

// Intentar flexibilizar la tabla OrdenCompra en SQL Server para permitir NULL en columnas de fecha
let constraintsRelaxed = false;
async function relaxOrdenCompraConstraints(pool) {
  if (constraintsRelaxed || !pool) return;
  try {
    await pool.request().query(`
      ALTER TABLE OrdenCompra ALTER COLUMN fecha_notificacion DATE NULL;
      ALTER TABLE OrdenCompra ALTER COLUMN fecha_orden DATE NULL;
      ALTER TABLE OrdenCompra ALTER COLUMN fecha_vencimiento DATE NULL;
      ALTER TABLE OrdenCompra ALTER COLUMN fecha_entrega_orden DATE NULL;
      ALTER TABLE OrdenCompra ALTER COLUMN fecha_entrega_expediente DATE NULL;
      ALTER TABLE OrdenCompra ALTER COLUMN id_tipo_compra CHAR(3) NULL;
    `);
    constraintsRelaxed = true;
  } catch (err) {
    // Las columnas pueden ya ser desprotegidas o tener reglas activas
  }
}

// Resolver inteligente de Tipo de Compra para evitar conflicto FK_OC_TipoCompra
async function resolveTipoCompra(tipoStr, pool, isMocking) {
  if (!tipoStr) return 'BC';
  const str = String(tipoStr).trim();
  const upperStr = str.toUpperCase();

  if (isMocking) {
    const catalog = mockDb.TipoCompra || [];
    const directMatch = catalog.find(tc => String(tc.id_tipo_compra).trim().toUpperCase() === upperStr);
    if (directMatch) return directMatch.id_tipo_compra;
    const nameMatch = catalog.find(tc => tc.nombre_tipo.toLowerCase().includes(str.toLowerCase()));
    if (nameMatch) return nameMatch.id_tipo_compra;
    return 'BC';
  }

  try {
    const catalogRes = await pool.request().query('SELECT id_tipo_compra, nombre_tipo FROM TipoCompra');
    const catalog = catalogRes.recordset;

    // 1. Coincidencia directa por código (ej: 'BC', 'CD', 'CA')
    const directMatch = catalog.find(tc => String(tc.id_tipo_compra).trim().toUpperCase() === upperStr);
    if (directMatch) return String(directMatch.id_tipo_compra).trim();

    // 2. Coincidencia por nombre (ej: 'Compra Directa' -> 'CD')
    const normStr = str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const nameMatch = catalog.find(tc => {
      const normName = String(tc.nombre_tipo).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return normName.includes(normStr) || normStr.includes(normName);
    });
    if (nameMatch) return String(nameMatch.id_tipo_compra).trim();

    // 3. Auto-crear en catálogo si es un código nuevo de <= 3 caracteres
    if (str.length <= 3) {
      await pool.request()
        .input('id_tipo_compra', sql.Char(3), str.toUpperCase())
        .input('nombre_tipo', sql.VarChar(50), `Tipo ${str.toUpperCase()}`)
        .query('INSERT INTO TipoCompra (id_tipo_compra, nombre_tipo) VALUES (@id_tipo_compra, @nombre_tipo)');
      return str.toUpperCase();
    }
  } catch (e) {
    console.warn('Advertencia resolviendo TipoCompra:', e.message);
  }

  return 'BC';
}

// Garantizar que el Pedido existe antes de insertar Orden para evitar FK_OC_Pedidos
async function ensurePedidoExists(numeroPedido, pool, isMocking) {
  const numPed = parseInt(numeroPedido, 10);
  if (!numPed) return false;

  if (isMocking) {
    const exists = mockDb.Pedidos.some(p => p.numero_pedido === numPed);
    if (!exists) {
      const firstProd = (mockDb.Productos && mockDb.Productos[0]) ? mockDb.Productos[0].codigo : '7';
      mockDb.Pedidos.push({
        numero_pedido: numPed,
        fecha_pedido: new Date().toISOString().split('T')[0],
        codigo: firstProd,
        cantidad: 1,
        justificacion: 'Pedido automático generado por Carga Masiva de Órdenes'
      });
    }
    return true;
  }

  try {
    const checkPed = await pool.request()
      .input('numPed', sql.Int, numPed)
      .query('SELECT COUNT(*) AS total FROM Pedidos WHERE numero_pedido = @numPed');

    if (checkPed.recordset[0].total === 0) {
      const prodCheck = await pool.request().query('SELECT TOP 1 codigo FROM Productos');
      const validCodigo = prodCheck.recordset.length > 0 ? prodCheck.recordset[0].codigo : '7';

      await pool.request()
        .input('numPed', sql.Int, numPed)
        .input('fecha_pedido', sql.Date, new Date().toISOString().split('T')[0])
        .input('codigo', sql.VarChar(50), validCodigo)
        .input('cantidad', sql.Int, 1)
        .input('justificacion', sql.VarChar(500), 'Pedido creado automáticamente desde Carga Masiva de Órdenes')
        .query(`
          INSERT INTO Pedidos (numero_pedido, fecha_pedido, codigo, cantidad, justificacion)
          VALUES (@numPed, @fecha_pedido, @codigo, @cantidad, @justificacion)
        `);
    }
    return true;
  } catch (e) {
    console.error('Error asegurando existencia de Pedido:', e.message);
    return false;
  }
}

function cleanSentinelDate(val) {
  if (!val) return null;
  const str = String(val).trim();
  if (!str || str.startsWith('9999') || str.startsWith('0001') || str.startsWith('1900') || str === 'null' || str === 'undefined') {
    return null;
  }
  return str;
}

// GET /api/ordenes
router.get('/', async (req, res) => {
  try {
    if (isMock()) {
      const data = [];
      const processedPedidos = new Set();

      mockDb.OrdenCompra.forEach(oc => {
        const ped = mockDb.Pedidos.find(p => p.numero_pedido === oc.numero_pedido);
        const prod = ped ? mockDb.Productos.find(pr => pr.codigo === ped.codigo) : null;
        const tc = mockDb.TipoCompra.find(t => t.id_tipo_compra === oc.id_tipo_compra);
        if (ped) processedPedidos.add(ped.numero_pedido);
        data.push({
          ...oc,
          fecha_pedido: ped ? cleanSentinelDate(ped.fecha_pedido) : null,
          cantidad: ped ? ped.cantidad : null,
          fecha_orden: cleanSentinelDate(oc.fecha_orden),
          fecha_notificacion: cleanSentinelDate(oc.fecha_notificacion),
          fecha_vencimiento: cleanSentinelDate(oc.fecha_vencimiento),
          fecha_entrega_orden: cleanSentinelDate(oc.fecha_entrega_orden),
          fecha_entrega_expediente: cleanSentinelDate(oc.fecha_entrega_expediente),
          descripcion_producto: prod ? prod.descripcion : 'N/A',
          nombre_tipo: tc ? tc.nombre_tipo : (oc.id_tipo_compra || 'N/A')
        });
      });

      mockDb.Pedidos.forEach(ped => {
        if (!processedPedidos.has(ped.numero_pedido)) {
          const prod = mockDb.Productos.find(pr => pr.codigo === ped.codigo);
          data.push({
            numero_orden_compra: null,
            numero_pedido: ped.numero_pedido,
            fecha_pedido: cleanSentinelDate(ped.fecha_pedido),
            cantidad: ped.cantidad,
            fecha_orden: null,
            fecha_notificacion: null,
            fecha_vencimiento: null,
            fecha_entrega_orden: null,
            fecha_entrega_expediente: null,
            id_tipo_compra: null,
            nombre_tipo: null,
            descripcion_producto: prod ? prod.descripcion : 'N/A'
          });
        }
      });

      return res.json({ success: true, data });
    }

    const pool = getPool();
    await relaxOrdenCompraConstraints(pool);

    const query = `
      SELECT 
        COALESCE(oc.numero_pedido, p.numero_pedido) AS numero_pedido,
        oc.numero_orden_compra,
        CONVERT(VARCHAR(10), p.fecha_pedido, 120) AS fecha_pedido,
        p.cantidad,
        CONVERT(VARCHAR(10), oc.fecha_orden, 120) AS fecha_orden,
        CONVERT(VARCHAR(10), oc.fecha_notificacion, 120) AS fecha_notificacion,
        CONVERT(VARCHAR(10), oc.fecha_vencimiento, 120) AS fecha_vencimiento,
        CONVERT(VARCHAR(10), oc.fecha_entrega_orden, 120) AS fecha_entrega_orden,
        CONVERT(VARCHAR(10), oc.fecha_entrega_expediente, 120) AS fecha_entrega_expediente,
        oc.id_tipo_compra,
        tc.nombre_tipo,
        prod.descripcion AS descripcion_producto
      FROM Pedidos p
      FULL OUTER JOIN OrdenCompra oc ON p.numero_pedido = oc.numero_pedido
      LEFT JOIN Productos prod ON p.codigo = prod.codigo
      LEFT JOIN TipoCompra tc ON oc.id_tipo_compra = tc.id_tipo_compra
      ORDER BY COALESCE(oc.numero_pedido, p.numero_pedido) ASC
    `;
    const result = await pool.request().query(query);

    const cleanedData = result.recordset.map(row => ({
      ...row,
      id_tipo_compra: row.id_tipo_compra ? String(row.id_tipo_compra).trim() : null,
      nombre_tipo: row.nombre_tipo ? String(row.nombre_tipo).trim() : null,
      fecha_pedido: cleanSentinelDate(row.fecha_pedido),
      fecha_orden: cleanSentinelDate(row.fecha_orden),
      fecha_notificacion: cleanSentinelDate(row.fecha_notificacion),
      fecha_vencimiento: cleanSentinelDate(row.fecha_vencimiento),
      fecha_entrega_orden: cleanSentinelDate(row.fecha_entrega_orden),
      fecha_entrega_expediente: cleanSentinelDate(row.fecha_entrega_expediente)
    }));

    res.json({ success: true, data: cleanedData });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/ordenes
router.post('/', async (req, res) => {
  try {
    const {
      numero_orden_compra,
      numero_pedido,
      fecha_orden,
      fecha_notificacion,
      fecha_vencimiento,
      fecha_entrega_orden,
      fecha_entrega_expediente,
      id_tipo_compra
    } = req.body;

    if (!numero_orden_compra || !numero_pedido || !id_tipo_compra) {
      return res.status(400).json({
        success: false,
        error: 'Número de Pedido, Número de Orden de Compra y Tipo de Compra son obligatorios.'
      });
    }

    const parsedPedido = parseInt(numero_pedido, 10);
    const pool = getPool();
    const isMocking = isMock();

    await relaxOrdenCompraConstraints(pool);

    const resolvedTipo = await resolveTipoCompra(id_tipo_compra, pool, isMocking);
    await ensurePedidoExists(parsedPedido, pool, isMocking);

    const todayStr = new Date().toISOString().split('T')[0];
    const fOrden = parseDateInput(fecha_orden, todayStr);
    const fNotif = parseDateInput(fecha_notificacion, fOrden || todayStr);
    const fVenc = parseDateInput(fecha_vencimiento, null);
    const fEntrOrden = parseDateInput(fecha_entrega_orden, null);
    const fExpediente = parseDateInput(fecha_entrega_expediente, null);

    if (isMocking) {
      const exists = mockDb.OrdenCompra.some(o => String(o.numero_orden_compra).trim() === String(numero_orden_compra).trim());
      if (exists) {
        return res.status(400).json({ success: false, error: `La orden de compra ${numero_orden_compra} ya existe.` });
      }

      const newOrden = {
        numero_orden_compra: String(numero_orden_compra).trim(),
        numero_pedido: parsedPedido,
        fecha_orden: fOrden,
        fecha_notificacion: fNotif,
        fecha_vencimiento: fVenc,
        fecha_entrega_orden: fEntrOrden,
        fecha_entrega_expediente: fExpediente,
        id_tipo_compra: resolvedTipo
      };
      mockDb.OrdenCompra.unshift(newOrden);

      return res.status(201).json({ success: true, data: newOrden, message: 'Orden de Compra registrada exitosamente.' });
    }

    await pool.request()
      .input('numero_orden_compra', sql.Char(10), String(numero_orden_compra).trim())
      .input('numero_pedido', sql.Int, parsedPedido)
      .input('fecha_orden', sql.Date, fOrden)
      .input('fecha_notificacion', sql.Date, fNotif)
      .input('fecha_vencimiento', sql.Date, fVenc)
      .input('fecha_entrega_orden', sql.Date, fEntrOrden)
      .input('fecha_entrega_expediente', sql.Date, fExpediente)
      .input('id_tipo_compra', sql.Char(3), resolvedTipo)
      .query(`
        INSERT INTO OrdenCompra (
          numero_orden_compra, numero_pedido, fecha_orden, fecha_notificacion,
          fecha_vencimiento, fecha_entrega_orden, fecha_entrega_expediente, id_tipo_compra
        ) VALUES (
          @numero_orden_compra, @numero_pedido, @fecha_orden, @fecha_notificacion,
          @fecha_vencimiento, @fecha_entrega_orden, @fecha_entrega_expediente, @id_tipo_compra
        )
      `);

    res.status(201).json({ success: true, message: 'Orden de Compra registrada exitosamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/ordenes/:numero_orden_compra
router.put('/:numero_orden_compra', async (req, res) => {
  try {
    const targetNo = req.params.numero_orden_compra;
    const {
      fecha_orden,
      fecha_notificacion,
      fecha_vencimiento,
      fecha_entrega_orden,
      fecha_entrega_expediente,
      id_tipo_compra
    } = req.body;

    const pool = getPool();
    const isMocking = isMock();

    await relaxOrdenCompraConstraints(pool);

    const defaultTipo = await resolveTipoCompra('BC', pool, isMocking);
    const resolvedTipo = id_tipo_compra ? await resolveTipoCompra(id_tipo_compra, pool, isMocking) : defaultTipo;
    const fOrden = parseDateInput(fecha_orden);
    const fNotif = parseDateInput(fecha_notificacion);
    const fVenc = parseDateInput(fecha_vencimiento);
    const fEntrOrden = parseDateInput(fecha_entrega_orden);
    const fExpediente = parseDateInput(fecha_entrega_expediente);

    if (isMocking) {
      let idx = mockDb.OrdenCompra.findIndex(o => 
        String(o.numero_orden_compra || '').trim() === String(targetNo).trim() || 
        String(o.numero_pedido || '').trim() === String(targetNo).trim()
      );

      if (idx === -1) {
        const pedNum = parseInt(targetNo, 10);
        if (!isNaN(pedNum)) {
          const newOc = {
            numero_orden_compra: String(targetNo).trim(),
            numero_pedido: pedNum,
            fecha_orden: fOrden !== undefined ? fOrden : null,
            fecha_notificacion: fNotif !== undefined ? fNotif : null,
            fecha_vencimiento: fVenc !== undefined ? fVenc : null,
            fecha_entrega_orden: fEntrOrden !== undefined ? fEntrOrden : null,
            fecha_entrega_expediente: fExpediente !== undefined ? fExpediente : null,
            id_tipo_compra: resolvedTipo
          };
          mockDb.OrdenCompra.unshift(newOc);
          return res.json({ success: true, message: 'Orden de Compra registrada y fecha actualizada.', data: newOc });
        } else {
          return res.status(404).json({ success: false, error: `Orden de Compra ${targetNo} no encontrada.` });
        }
      }

      mockDb.OrdenCompra[idx] = {
        ...mockDb.OrdenCompra[idx],
        fecha_orden: fOrden !== undefined ? fOrden : mockDb.OrdenCompra[idx].fecha_orden,
        fecha_notificacion: fNotif !== undefined ? fNotif : mockDb.OrdenCompra[idx].fecha_notificacion,
        fecha_vencimiento: fVenc !== undefined ? fVenc : mockDb.OrdenCompra[idx].fecha_vencimiento,
        fecha_entrega_orden: fEntrOrden !== undefined ? fEntrOrden : mockDb.OrdenCompra[idx].fecha_entrega_orden,
        fecha_entrega_expediente: fExpediente !== undefined ? fExpediente : mockDb.OrdenCompra[idx].fecha_entrega_expediente,
        id_tipo_compra: id_tipo_compra ? resolvedTipo : mockDb.OrdenCompra[idx].id_tipo_compra
      };

      return res.json({ success: true, message: 'Fechas de la Orden de Compra actualizadas exitosamente.', data: mockDb.OrdenCompra[idx] });
    }

    await pool.request()
      .input('targetNo', sql.Char(10), String(targetNo).trim())
      .input('fecha_orden', sql.Date, fOrden)
      .input('fecha_notificacion', sql.Date, fNotif)
      .input('fecha_vencimiento', sql.Date, fVenc)
      .input('fecha_entrega_orden', sql.Date, fEntrOrden)
      .input('fecha_entrega_expediente', sql.Date, fExpediente)
      .input('id_tipo_compra', sql.Char(3), resolvedTipo)
      .query(`
        IF EXISTS (SELECT 1 FROM OrdenCompra WHERE RTRIM(numero_orden_compra) = RTRIM(@targetNo) OR numero_pedido = TRY_CAST(@targetNo AS INT))
        BEGIN
          UPDATE OrdenCompra
          SET 
            fecha_orden = COALESCE(@fecha_orden, fecha_orden),
            fecha_notificacion = COALESCE(@fecha_notificacion, fecha_notificacion),
            fecha_vencimiento = COALESCE(@fecha_vencimiento, fecha_vencimiento),
            fecha_entrega_orden = COALESCE(@fecha_entrega_orden, fecha_entrega_orden),
            fecha_entrega_expediente = COALESCE(@fecha_entrega_expediente, fecha_entrega_expediente),
            id_tipo_compra = COALESCE(@id_tipo_compra, id_tipo_compra)
          WHERE RTRIM(numero_orden_compra) = RTRIM(@targetNo) OR numero_pedido = TRY_CAST(@targetNo AS INT)
        END
        ELSE IF ISNUMERIC(@targetNo) = 1
        BEGIN
          INSERT INTO OrdenCompra (
            numero_orden_compra, numero_pedido, fecha_orden, fecha_notificacion,
            fecha_vencimiento, fecha_entrega_orden, fecha_entrega_expediente, id_tipo_compra
          ) VALUES (
            @targetNo, TRY_CAST(@targetNo AS INT), @fecha_orden, @fecha_notificacion,
            @fecha_vencimiento, @fecha_entrega_orden, @fecha_entrega_expediente, @id_tipo_compra
          )
        END
      `);

    res.json({ success: true, message: 'Fechas de la Orden de Compra actualizadas exitosamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/ordenes/bulk (Carga Masiva desde Excel con Resiliencia de Fechas)
router.post('/bulk', async (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'El cuerpo de la petición debe contener un arreglo "items".' });
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    const pool = getPool();
    const isMocking = isMock();

    await relaxOrdenCompraConstraints(pool);

    const todayStr = new Date().toISOString().split('T')[0];

    for (const raw of items) {
      const numPed = parseInt(raw.numero_pedido, 10);
      const numOrden = String(raw.numero_orden_compra || raw.numero_orden || '').trim();
      const rawTipo = String(raw.id_tipo_compra || raw.tipo_compra || 'BC').trim();

      if (!numPed || !numOrden) {
        skipped++;
        continue;
      }

      // Resolver FKs automáticamente
      const resolvedTipo = await resolveTipoCompra(rawTipo, pool, isMocking);
      await ensurePedidoExists(numPed, pool, isMocking);

      // Si fecha_orden es vacía en Excel, usar la fecha de hoy.
      // Si fecha_notificacion es vacía en Excel, usar la fecha de la orden (evita error NULL de SQL Server).
      const fOrden = parseDateInput(raw.fecha_orden, todayStr);
      const fNotif = parseDateInput(raw.fecha_notificacion, fOrden || todayStr);
      const fVenc = parseDateInput(raw.fecha_vencimiento, null);
      const fEntrOrden = parseDateInput(raw.fecha_entrega_orden, null);
      const fExpediente = parseDateInput(raw.fecha_entrega_expediente || raw.fecha_expediente, null);

      if (isMocking) {
        const existingIdx = mockDb.OrdenCompra.findIndex(o => String(o.numero_orden_compra).trim() === numOrden);
        if (existingIdx !== -1) {
          mockDb.OrdenCompra[existingIdx] = {
            ...mockDb.OrdenCompra[existingIdx],
            numero_pedido: numPed,
            fecha_orden: fOrden || mockDb.OrdenCompra[existingIdx].fecha_orden,
            fecha_notificacion: fNotif || mockDb.OrdenCompra[existingIdx].fecha_notificacion,
            fecha_vencimiento: fVenc || mockDb.OrdenCompra[existingIdx].fecha_vencimiento,
            fecha_entrega_orden: fEntrOrden || mockDb.OrdenCompra[existingIdx].fecha_entrega_orden,
            fecha_entrega_expediente: fExpediente || mockDb.OrdenCompra[existingIdx].fecha_entrega_expediente,
            id_tipo_compra: resolvedTipo || mockDb.OrdenCompra[existingIdx].id_tipo_compra
          };
          updated++;
        } else {
          mockDb.OrdenCompra.push({
            numero_orden_compra: numOrden,
            numero_pedido: numPed,
            fecha_orden: fOrden,
            fecha_notificacion: fNotif,
            fecha_vencimiento: fVenc,
            fecha_entrega_orden: fEntrOrden,
            fecha_entrega_expediente: fExpediente,
            id_tipo_compra: resolvedTipo
          });
          inserted++;
        }
        continue;
      }

      // Base de datos Live SQL Server
      const checkResult = await pool.request()
        .input('numOrden', sql.Char(10), numOrden)
        .query('SELECT COUNT(*) AS total FROM OrdenCompra WHERE RTRIM(numero_orden_compra) = RTRIM(@numOrden)');

      if (checkResult.recordset[0].total > 0) {
        await pool.request()
          .input('numOrden', sql.Char(10), numOrden)
          .input('numPed', sql.Int, numPed)
          .input('fecha_orden', sql.Date, fOrden)
          .input('fecha_notificacion', sql.Date, fNotif)
          .input('fecha_vencimiento', sql.Date, fVenc)
          .input('fecha_entrega_orden', sql.Date, fEntrOrden)
          .input('fecha_entrega_expediente', sql.Date, fExpediente)
          .input('id_tipo_compra', sql.Char(3), resolvedTipo)
          .query(`
            UPDATE OrdenCompra
            SET 
              numero_pedido = @numPed,
              fecha_orden = COALESCE(@fecha_orden, fecha_orden),
              fecha_notificacion = COALESCE(@fecha_notificacion, fecha_notificacion),
              fecha_vencimiento = COALESCE(@fecha_vencimiento, fecha_vencimiento),
              fecha_entrega_orden = COALESCE(@fecha_entrega_orden, fecha_entrega_orden),
              fecha_entrega_expediente = COALESCE(@fecha_entrega_expediente, fecha_entrega_expediente),
              id_tipo_compra = COALESCE(@id_tipo_compra, id_tipo_compra)
            WHERE RTRIM(numero_orden_compra) = RTRIM(@numOrden)
          `);
        updated++;
      } else {
        await pool.request()
          .input('numOrden', sql.Char(10), numOrden)
          .input('numPed', sql.Int, numPed)
          .input('fecha_orden', sql.Date, fOrden)
          .input('fecha_notificacion', sql.Date, fNotif)
          .input('fecha_vencimiento', sql.Date, fVenc)
          .input('fecha_entrega_orden', sql.Date, fEntrOrden)
          .input('fecha_entrega_expediente', sql.Date, fExpediente)
          .input('id_tipo_compra', sql.Char(3), resolvedTipo)
          .query(`
            INSERT INTO OrdenCompra (
              numero_orden_compra, numero_pedido, fecha_orden, fecha_notificacion,
              fecha_vencimiento, fecha_entrega_orden, fecha_entrega_expediente, id_tipo_compra
            ) VALUES (
              @numOrden, @numPed, @fecha_orden, @fecha_notificacion,
              @fecha_vencimiento, @fecha_entrega_orden, @fecha_entrega_expediente, @id_tipo_compra
            )
          `);
        inserted++;
      }
    }

    res.json({
      success: true,
      message: `Carga de Órdenes completada. Insertadas: ${inserted}, Actualizadas: ${updated}, Omitidas: ${skipped}.`,
      summary: { inserted, updated, skipped }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
