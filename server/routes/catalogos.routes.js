const express = require('express');
const router = express.Router();
const { sql, getPool, isMock, mockDb } = require('../config/db');

// ==========================================
// 1. PRODUCTOS
// ==========================================

// GET /api/catalogos/productos
router.get('/productos', async (req, res) => {
  try {
    if (isMock()) {
      const sorted = [...mockDb.Productos].sort((a, b) =>
        String(a.codigo).localeCompare(String(b.codigo), undefined, { numeric: true, sensitivity: 'base' })
      );
      return res.json({ success: true, data: sorted });
    }
    const pool = getPool();
    const result = await pool.request().query(`
      SELECT codigo, descripcion, renglon 
      FROM Productos 
      ORDER BY TRY_CAST(codigo AS BIGINT) ASC, codigo ASC
    `);
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/productos
router.post('/productos', async (req, res) => {
  try {
    const { codigo, descripcion, renglon } = req.body;
    if (!codigo || !descripcion) {
      return res.status(400).json({ success: false, error: 'El código y la descripción son obligatorios.' });
    }

    if (isMock()) {
      const exists = mockDb.Productos.some(p => p.codigo === codigo);
      if (exists) return res.status(400).json({ success: false, error: `El producto ${codigo} ya existe.` });
      const newProd = { codigo, descripcion, renglon: renglon || '' };
      mockDb.Productos.push(newProd);
      return res.status(201).json({ success: true, data: newProd, message: 'Producto guardado exitosamente.' });
    }

    const pool = getPool();
    await pool.request()
      .input('codigo', sql.VarChar(50), codigo)
      .input('descripcion', sql.VarChar(250), descripcion)
      .input('renglon', sql.VarChar(20), renglon || '')
      .query('INSERT INTO Productos (codigo, descripcion, renglon) VALUES (@codigo, @descripcion, @renglon)');

    res.status(201).json({ success: true, message: 'Producto registrado correctamente.' });
  } catch (err) {
    if (err.number === 2627 || err.number === 2601 || (err.message && err.message.includes('PRIMARY KEY'))) {
      return res.status(400).json({
        success: false,
        error: `El producto con código "${req.body.codigo}" ya existe en el catálogo.`
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/productos/bulk (Carga masiva desde Excel)
router.post('/productos/bulk', async (req, res) => {
  try {
    const { productos } = req.body;
    if (!Array.isArray(productos) || productos.length === 0) {
      return res.status(400).json({ success: false, error: 'No se enviaron productos para importar.' });
    }

    const validos = productos.filter(p => p && p.codigo !== undefined && p.codigo !== null && String(p.codigo).trim() !== '' && p.descripcion && String(p.descripcion).trim() !== '');
    if (validos.length === 0) {
      return res.status(400).json({ success: false, error: 'Ningún producto del archivo cuenta con código y descripción válidos.' });
    }

    if (isMock()) {
      let count = 0;
      for (const item of validos) {
        const codigoStr = String(item.codigo).trim();
        const descStr = String(item.descripcion).trim();
        const renglonStr = item.renglon !== undefined && item.renglon !== null ? String(item.renglon).trim() : '';

        const idx = mockDb.Productos.findIndex(p => String(p.codigo).trim() === codigoStr);
        if (idx >= 0) {
          mockDb.Productos[idx] = { codigo: codigoStr, descripcion: descStr, renglon: renglonStr };
        } else {
          mockDb.Productos.push({ codigo: codigoStr, descripcion: descStr, renglon: renglonStr });
        }
        count++;
      }
      return res.json({
        success: true,
        count,
        message: `Se importaron/actualizaron ${count} productos correctamente.`
      });
    }

    const pool = getPool();
    let count = 0;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      for (const item of validos) {
        const codigoStr = String(item.codigo).trim();
        const descStr = String(item.descripcion).trim();
        const renglonStr = item.renglon !== undefined && item.renglon !== null ? String(item.renglon).trim() : '';

        const request = new sql.Request(transaction);
        await request
          .input('codigo', sql.VarChar(50), codigoStr)
          .input('descripcion', sql.VarChar(250), descStr)
          .input('renglon', sql.VarChar(20), renglonStr)
          .query(`
            MERGE INTO Productos AS target
            USING (SELECT @codigo AS codigo, @descripcion AS descripcion, @renglon AS renglon) AS source
            ON (target.codigo = source.codigo)
            WHEN MATCHED THEN
              UPDATE SET descripcion = source.descripcion, renglon = source.renglon
            WHEN NOT MATCHED THEN
              INSERT (codigo, descripcion, renglon)
              VALUES (source.codigo, source.descripcion, source.renglon);
          `);
        count++;
      }
      await transaction.commit();
      res.json({
        success: true,
        count,
        message: `Se importaron/actualizaron ${count} productos correctamente.`
      });
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/catalogos/productos/:codigo
router.delete('/productos/:codigo', async (req, res) => {
  try {
    const { codigo } = req.params;
    if (isMock()) {
      mockDb.Productos = mockDb.Productos.filter(p => p.codigo !== codigo);
      return res.json({ success: true, message: 'Producto eliminado.' });
    }
    const pool = getPool();
    await pool.request()
      .input('codigo', sql.VarChar(50), codigo)
      .query('DELETE FROM Productos WHERE codigo = @codigo');
    res.json({ success: true, message: 'Producto eliminado.' });
  } catch (err) {
    if (err.number === 547 || (err.message && (err.message.includes('FK_') || err.message.includes('REFERENCE constraint')))) {
      return res.status(400).json({
        success: false,
        error: `No se puede eliminar el producto "${req.params.codigo}" porque está asociado a uno o más pedidos existentes.`
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});


// ==========================================
// 2. RESPONSABLES
// ==========================================

// GET /api/catalogos/responsables
router.get('/responsables', async (req, res) => {
  try {
    if (isMock()) {
      return res.json({ success: true, data: mockDb.Responsables });
    }
    const pool = getPool();
    const result = await pool.request().query('SELECT id_responsable, nombre_completo FROM Responsables ORDER BY id_responsable ASC');
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/responsables
router.post('/responsables', async (req, res) => {
  try {
    const { id_responsable, nombre_completo } = req.body;
    if (!id_responsable || !nombre_completo) {
      return res.status(400).json({ success: false, error: 'El ID (3 caracteres) y nombre completo son obligatorios.' });
    }

    if (isMock()) {
      const exists = mockDb.Responsables.some(r => r.id_responsable === id_responsable);
      if (exists) return res.status(400).json({ success: false, error: `El responsable ${id_responsable} ya existe.` });
      const newResp = { id_responsable, nombre_completo };
      mockDb.Responsables.push(newResp);
      return res.status(201).json({ success: true, data: newResp, message: 'Responsable creado.' });
    }

    const pool = getPool();
    await pool.request()
      .input('id_responsable', sql.Char(3), id_responsable)
      .input('nombre_completo', sql.VarChar(150), nombre_completo)
      .query('INSERT INTO Responsables (id_responsable, nombre_completo) VALUES (@id_responsable, @nombre_completo)');

    res.status(201).json({ success: true, message: 'Responsable registrado correctamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/catalogos/responsables/:id
router.delete('/responsables/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (isMock()) {
      mockDb.Responsables = mockDb.Responsables.filter(r => r.id_responsable !== id);
      return res.json({ success: true, message: 'Responsable eliminado.' });
    }
    const pool = getPool();
    await pool.request()
      .input('id', sql.Char(3), id)
      .query('DELETE FROM Responsables WHERE id_responsable = @id');
    res.json({ success: true, message: 'Responsable eliminado.' });
  } catch (err) {
    if (err.number === 547 || (err.message && (err.message.includes('FK_') || err.message.includes('REFERENCE constraint')))) {
      return res.status(400).json({
        success: false,
        error: `No se puede eliminar el responsable "${req.params.id}" porque tiene procesos de compra asignados.`
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});


// ==========================================
// 3. TIPO COMPRA
// ==========================================

// GET /api/catalogos/tipocompra
router.get('/tipocompra', async (req, res) => {
  try {
    if (isMock()) {
      return res.json({ success: true, data: mockDb.TipoCompra });
    }
    const pool = getPool();
    const result = await pool.request().query('SELECT id_tipo_compra, nombre_tipo FROM TipoCompra ORDER BY id_tipo_compra ASC');
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/tipocompra
router.post('/tipocompra', async (req, res) => {
  try {
    const { id_tipo_compra, nombre_tipo } = req.body;
    if (!id_tipo_compra || !nombre_tipo) {
      return res.status(400).json({ success: false, error: 'El ID y el Nombre del tipo de compra son obligatorios.' });
    }

    if (isMock()) {
      const exists = mockDb.TipoCompra.some(t => t.id_tipo_compra === id_tipo_compra);
      if (exists) return res.status(400).json({ success: false, error: `El tipo de compra ${id_tipo_compra} ya existe.` });
      const newTc = { id_tipo_compra, nombre_tipo };
      mockDb.TipoCompra.push(newTc);
      return res.status(201).json({ success: true, data: newTc, message: 'Tipo de compra creado.' });
    }

    const pool = getPool();
    await pool.request()
      .input('id_tipo_compra', sql.Char(3), id_tipo_compra)
      .input('nombre_tipo', sql.VarChar(50), nombre_tipo)
      .query('INSERT INTO TipoCompra (id_tipo_compra, nombre_tipo) VALUES (@id_tipo_compra, @nombre_tipo)');

    res.status(201).json({ success: true, message: 'Tipo de compra registrado correctamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/catalogos/tipocompra/:id
router.delete('/tipocompra/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (isMock()) {
      mockDb.TipoCompra = mockDb.TipoCompra.filter(t => t.id_tipo_compra !== id);
      return res.json({ success: true, message: 'Tipo de compra eliminado.' });
    }
    const pool = getPool();
    await pool.request()
      .input('id', sql.Char(3), id)
      .query('DELETE FROM TipoCompra WHERE id_tipo_compra = @id');
    res.json({ success: true, message: 'Tipo de compra eliminado.' });
  } catch (err) {
    if (err.number === 547 || (err.message && (err.message.includes('FK_') || err.message.includes('REFERENCE constraint')))) {
      return res.status(400).json({
        success: false,
        error: `No se puede eliminar el tipo de compra "${req.params.id}" porque está asociado a órdenes de compra.`
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});


// ==========================================
// 4. PROVEEDORES
// ==========================================

// GET /api/catalogos/proveedores
router.get('/proveedores', async (req, res) => {
  try {
    if (isMock()) {
      return res.json({ success: true, data: mockDb.Proveedores });
    }
    const pool = getPool();
    const result = await pool.request().query('SELECT nit, nombre_proveedor FROM Proveedores ORDER BY nombre_proveedor ASC');
    res.json({ success: true, data: result.recordset });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/proveedores
router.post('/proveedores', async (req, res) => {
  try {
    const { nit, nombre_proveedor } = req.body;
    if (!nit || !nombre_proveedor) {
      return res.status(400).json({ success: false, error: 'El NIT y Nombre de proveedor son obligatorios.' });
    }

    if (isMock()) {
      const exists = mockDb.Proveedores.some(p => p.nit === nit);
      if (exists) return res.status(400).json({ success: false, error: `El proveedor con NIT ${nit} ya existe.` });
      const newProv = { nit, nombre_proveedor };
      mockDb.Proveedores.push(newProv);
      return res.status(201).json({ success: true, data: newProv, message: 'Proveedor registrado.' });
    }

    const pool = getPool();
    await pool.request()
      .input('nit', sql.VarChar(25), nit)
      .input('nombre_proveedor', sql.VarChar(200), nombre_proveedor)
      .query('INSERT INTO Proveedores (nit, nombre_proveedor) VALUES (@nit, @nombre_proveedor)');

    res.status(201).json({ success: true, message: 'Proveedor registrado correctamente.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/catalogos/proveedores/bulk (Carga masiva desde Excel)
router.post('/proveedores/bulk', async (req, res) => {
  try {
    const { proveedores } = req.body;
    if (!Array.isArray(proveedores) || proveedores.length === 0) {
      return res.status(400).json({ success: false, error: 'No se enviaron proveedores para importar.' });
    }

    const validos = proveedores.filter(p => p && p.nit !== undefined && p.nit !== null && String(p.nit).trim() !== '' && p.nombre_proveedor && String(p.nombre_proveedor).trim() !== '');
    if (validos.length === 0) {
      return res.status(400).json({ success: false, error: 'Ningún proveedor del archivo cuenta con NIT y Nombre válidos.' });
    }

    if (isMock()) {
      let count = 0;
      for (const item of validos) {
        const nitStr = String(item.nit).trim();
        const nombreStr = String(item.nombre_proveedor).trim();

        const idx = mockDb.Proveedores.findIndex(p => String(p.nit).trim() === nitStr);
        if (idx >= 0) {
          mockDb.Proveedores[idx] = { nit: nitStr, nombre_proveedor: nombreStr };
        } else {
          mockDb.Proveedores.push({ nit: nitStr, nombre_proveedor: nombreStr });
        }
        count++;
      }
      return res.json({
        success: true,
        count,
        message: `Se importaron/actualizaron ${count} proveedores correctamente.`
      });
    }

    const pool = getPool();
    let count = 0;
    const transaction = new sql.Transaction(pool);
    await transaction.begin();

    try {
      for (const item of validos) {
        const nitStr = String(item.nit).trim();
        const nombreStr = String(item.nombre_proveedor).trim();

        const request = new sql.Request(transaction);
        await request
          .input('nit', sql.VarChar(25), nitStr)
          .input('nombre_proveedor', sql.VarChar(200), nombreStr)
          .query(`
            MERGE INTO Proveedores AS target
            USING (SELECT @nit AS nit, @nombre_proveedor AS nombre_proveedor) AS source
            ON (target.nit = source.nit)
            WHEN MATCHED THEN
              UPDATE SET nombre_proveedor = source.nombre_proveedor
            WHEN NOT MATCHED THEN
              INSERT (nit, nombre_proveedor)
              VALUES (source.nit, source.nombre_proveedor);
          `);
        count++;
      }
      await transaction.commit();
      res.json({
        success: true,
        count,
        message: `Se importaron/actualizaron ${count} proveedores correctamente.`
      });
    } catch (err) {
      await transaction.rollback();
      throw err;
    }
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/catalogos/proveedores/:nit
router.delete('/proveedores/:nit', async (req, res) => {
  try {
    const { nit } = req.params;
    if (isMock()) {
      mockDb.Proveedores = mockDb.Proveedores.filter(p => p.nit !== nit);
      return res.json({ success: true, message: 'Proveedor eliminado.' });
    }
    const pool = getPool();
    await pool.request()
      .input('nit', sql.VarChar(25), nit)
      .query('DELETE FROM Proveedores WHERE nit = @nit');
    res.json({ success: true, message: 'Proveedor eliminado.' });
  } catch (err) {
    if (err.number === 547 || (err.message && (err.message.includes('FK_') || err.message.includes('REFERENCE constraint')))) {
      return res.status(400).json({
        success: false,
        error: `No se puede eliminar el proveedor NIT "${req.params.nit}" porque tiene recepciones o compras registradas.`
      });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
