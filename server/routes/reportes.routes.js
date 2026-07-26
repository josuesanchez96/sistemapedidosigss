const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

// Función helper para formatear fechas en estilo 103 (DD/MM/YYYY)
function formatDateDDMMYYYY(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

// GET /api/reportes/resumen: Consulta unificada de todos los pedidos, renglón y estado de ingreso
router.get('/resumen', async (req, res) => {
  try {
    if (isMock()) {
      const rows = [];
      mockDb.Pedidos.forEach(p => {
        const prod = mockDb.Productos.find(pr => pr.codigo === p.codigo);
        const oc = mockDb.OrdenCompra.find(o => o.numero_pedido === p.numero_pedido);
        const rc = oc ? mockDb.RecepcionCompra.find(r => r.numero_orden_compra === oc.numero_orden_compra) : null;

        const cantidad = parseInt(p.cantidad, 10);
        const precio_unitario = rc ? parseFloat(rc.precio_unitario) : 0;
        const precio_total = rc ? cantidad * precio_unitario : 0;

        rows.push({
          numero_pedido: p.numero_pedido,
          fecha_pedido: formatDateDDMMYYYY(p.fecha_pedido),
          numero_orden_compra: oc ? String(oc.numero_orden_compra).trim() : null,
          codigo: p.codigo,
          descripcion: prod ? prod.descripcion : 'N/A',
          renglon: prod ? (prod.renglon || 'N/A') : 'N/A',
          cantidad: cantidad,
          fecha_ingreso: rc ? formatDateDDMMYYYY(rc.fecha_ingreso) : 'Pendiente',
          precio_unitario: precio_unitario,
          precio_total: precio_total,
          estado_ingreso: rc ? 'Ingresado' : 'Pendiente'
        });
      });

      return res.json({ success: true, data: rows });
    }

    const pool = getPool();
    const query = `
      SELECT 
          p.numero_pedido,
          CONVERT(VARCHAR(10), p.fecha_pedido, 103) AS fecha_pedido,
          RTRIM(oc.numero_orden_compra) AS numero_orden_compra,
          p.codigo,
          prod.descripcion,
          prod.renglon,
          p.cantidad,
          ISNULL(CONVERT(VARCHAR(10), rc.fecha_ingreso, 103), 'Pendiente') AS fecha_ingreso,
          ISNULL(rc.precio_unitario, 0) AS precio_unitario,
          ISNULL((p.cantidad * rc.precio_unitario), 0) AS precio_total,
          CASE 
            WHEN rc.id_recepcion_compra IS NOT NULL THEN 'Ingresado'
            ELSE 'Pendiente'
          END AS estado_ingreso
      FROM Pedidos p
      INNER JOIN Productos prod ON p.codigo = prod.codigo
      LEFT JOIN OrdenCompra oc ON p.numero_pedido = oc.numero_pedido
      LEFT JOIN RecepcionCompra rc ON oc.numero_orden_compra = rc.numero_orden_compra
      ORDER BY p.numero_pedido ASC;
    `;
    const result = await pool.request().query(query);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/reportes/kpis: Indicadores clave para el Dashboard
router.get('/kpis', async (req, res) => {
  try {
    let totalPedidos = 0;
    let totalAsignados = 0;
    let totalOrdenes = 0;
    let totalRecepciones = 0;
    let montoTotalInvertido = 0;

    if (isMock()) {
      totalPedidos = mockDb.Pedidos.length;
      totalAsignados = mockDb.ProcesoCompra.length;
      totalOrdenes = mockDb.OrdenCompra.length;
      totalRecepciones = mockDb.RecepcionCompra.length;

      mockDb.RecepcionCompra.forEach(rc => {
        const oc = mockDb.OrdenCompra.find(o => o.numero_orden_compra === rc.numero_orden_compra);
        if (oc) {
          const p = mockDb.Pedidos.find(ped => ped.numero_pedido === oc.numero_pedido);
          if (p) {
            montoTotalInvertido += p.cantidad * parseFloat(rc.precio_unitario);
          }
        }
      });
    } else {
      const pool = getPool();
      const pRes = await pool.request().query('SELECT COUNT(*) AS total FROM Pedidos');
      const aRes = await pool.request().query('SELECT COUNT(*) AS total FROM ProcesoCompra');
      const oRes = await pool.request().query('SELECT COUNT(*) AS total FROM OrdenCompra');
      const rRes = await pool.request().query(`
        SELECT COUNT(*) AS total, ISNULL(SUM(p.cantidad * rc.precio_unitario), 0) AS total_monto
        FROM RecepcionCompra rc
        INNER JOIN OrdenCompra oc ON rc.numero_orden_compra = oc.numero_orden_compra
        INNER JOIN Pedidos p ON oc.numero_pedido = p.numero_pedido
      `);

      totalPedidos = pRes.recordset[0].total;
      totalAsignados = aRes.recordset[0].total;
      totalOrdenes = oRes.recordset[0].total;
      totalRecepciones = rRes.recordset[0].total;
      montoTotalInvertido = rRes.recordset[0].total_monto;
    }

    res.json({
      success: true,
      data: {
        totalPedidos,
        totalAsignados,
        totalOrdenes,
        totalRecepciones,
        montoTotalInvertido
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
