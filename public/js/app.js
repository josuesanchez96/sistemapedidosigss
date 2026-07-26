/**
 * Application Controller for Pedidos2026 Purchasing Management System
 * Using Alpine.js reactivity, Fetch API, and SweetAlert2 notifications
 */

function app() {
  return {
    // Navigation & Active States
    activeTab: 'dashboard',
    catalogSubTab: 'productos',
    ejecucionTab: 'orden',

    // Dashboard Data
    kpis: {
      totalPedidos: 0,
      totalAsignados: 0,
      totalOrdenes: 0,
      totalRecepciones: 0,
      montoTotalInvertido: 0
    },
    resumenData: [],
    searchResumen: '',
    dashboardFilterEstado: 'todos', // 'todos', 'pendientes', 'ingresados'
    dashboardFilterRenglon: '',
    dashboardCuatrimestre: 'todos', // 'todos', '1', '2', '3'
    dashboardSubTab: 'consolidado', // 'consolidado' o 'renglones'
    resumenPorRenglonOpen: false, // Plegado por defecto para dar máximo protagonismo al Listado Consolidado
    dashboardPage: 1,
    dashboardPerPage: 50,
    dashboardSortCol: 'numero_pedido',
    dashboardSortDir: 'asc',

    // Catalogs State
    catalogos: {
      productos: [],
      responsables: [],
      tipocompra: [],
      proveedores: []
    },

    // Estado de Paginación y Búsqueda del Catálogo de Productos
    searchProductoInput: '',
    productoPage: 1,
    productosPerPage: 50,

    // Estado de Paginación y Búsqueda del Catálogo de Proveedores
    searchProveedorInput: '',
    proveedorPage: 1,
    proveedoresPerPage: 50,

    // Estado de Paginación, Búsqueda y Ordenamiento de Pedidos en Secretaría
    searchPedidoSecretariaInput: '',
    pedidoSecretariaPage: 1,
    pedidosSecretariaPerPage: 50,
    pedidoSortCol: 'numero_pedido',
    pedidoSortDir: 'asc',
    expandedPedidoId: null,
    expandedProductoId: null,

    // Pedidos (Secretaria)
    pedidosList: [],
    formPedido: {
      numero_pedido: '',
      fecha_pedido: new Date().toISOString().split('T')[0],
      codigo: '',
      cantidad: 1,
      justificacion: ''
    },

    // Asignacion Rapida (Proceso 3)
    asignacionTable: [],
    pendingChangesCount: 0,

    // Ordenes & Recepciones
    ordenesList: [],
    recepcionesList: [],
    searchOrdenInput: '',
    ordenPage: 1,
    ordenPerPage: 25,
    ordenSortCol: 'numero_pedido',
    ordenSortDir: 'asc',
    entregaFiltro: 'todos', // 'todos' | 'sin_entrega_orden' | 'sin_expediente'
    sessionModifiedKeys: [],

    setEntregaFiltro(val) {
      this.entregaFiltro = val;
      this.sessionModifiedKeys = [];
      this.ordenPage = 1;
    },

    markSessionModified(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      if (key && !this.sessionModifiedKeys.includes(key)) {
        this.sessionModifiedKeys.push(key);
      }
    },
    ordenDrafts: {},
    editingOrdenRowKey: null,

    getTipoCompraNombre(id) {
      if (!id) return '';
      const idStr = String(id).trim();
      const found = (this.catalogos && this.catalogos.tipocompra || []).find(tc => String(tc.id_tipo_compra).trim() === idStr);
      return found ? found.nombre_tipo : idStr;
    },

    getOrdenDraft(o) {
      if (!o) return {};
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      if (!this.ordenDrafts[key]) {
        this.ordenDrafts[key] = {
          numero_orden_compra: o.numero_orden_compra ? String(o.numero_orden_compra).trim() : '',
          id_tipo_compra: o.id_tipo_compra ? String(o.id_tipo_compra).trim() : '',
          fecha_orden: this.formatDateYMD(o.fecha_orden) || '',
          fecha_notificacion: this.formatDateYMD(o.fecha_notificacion) || '',
          fecha_vencimiento: this.formatDateYMD(o.fecha_vencimiento) || ''
        };
      }
      return this.ordenDrafts[key];
    },

    isEditingOrden(o) {
      if (!o) return false;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      return this.editingOrdenRowKey === key || this.isOrdenDirty(o);
    },

    enableEditingOrden(o, fieldName, event) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      this.editingOrdenRowKey = key;
      this.getOrdenDraft(o);

      if (fieldName) {
        this.$nextTick(() => {
          let targetTd = event ? (event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('td') : null) : null;
          if (!targetTd && event && event.target && event.target.closest) {
            targetTd = event.target.closest('td');
          }
          if (targetTd) {
            const input = targetTd.querySelector('input, select');
            if (input) {
              input.focus();
            }
          }
        });
      }
    },

    focusNextRowInput(event) {
      if (event.key === 'Tab' && !event.shiftKey) {
        const currentTd = event.target.closest('td');
        if (!currentTd) return;
        const nextTd = currentTd.nextElementSibling;
        if (nextTd) {
          const nextInput = nextTd.querySelector('input, select, button:not([disabled])');
          if (nextInput) {
            event.preventDefault();
            nextInput.focus();
          }
        }
      }
    },

    isOrdenDirty(o) {
      if (!o) return false;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      const draft = this.ordenDrafts[key];
      if (!draft) return false;

      const origNo = String(o.numero_orden_compra || '').trim();
      const origTipo = String(o.id_tipo_compra || '').trim();
      const origFOrden = this.formatDateYMD(o.fecha_orden) || '';
      const origFNotif = this.formatDateYMD(o.fecha_notificacion) || '';
      const origFVenc = this.formatDateYMD(o.fecha_vencimiento) || '';

      return (
        String(draft.numero_orden_compra || '').trim() !== origNo ||
        String(draft.id_tipo_compra || '').trim() !== origTipo ||
        String(draft.fecha_orden || '').trim() !== origFOrden ||
        String(draft.fecha_notificacion || '').trim() !== origFNotif ||
        String(draft.fecha_vencimiento || '').trim() !== origFVenc
      );
    },

    hasAnyUnsavedOrdenes() {
      if (!this.ordenesList || this.ordenesList.length === 0) return false;
      return this.ordenesList.some(o => this.isOrdenDirty(o));
    },

    cancelOrdenRow(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      if (this.ordenDrafts[key]) {
        delete this.ordenDrafts[key];
      }
      this.editingOrdenRowKey = null;
    },

    // Estado y Métodos para Módulo 2: Entrega de Orden y Expediente
    entregaDrafts: {},
    editingEntregaRowKey: null,

    getEntregaDraft(o) {
      if (!o) return {};
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      if (!this.entregaDrafts[key]) {
        this.entregaDrafts[key] = {
          fecha_entrega_orden: this.formatDateYMD(o.fecha_entrega_orden) || '',
          fecha_entrega_expediente: this.formatDateYMD(o.fecha_entrega_expediente) || ''
        };
      }
      return this.entregaDrafts[key];
    },

    isEditingEntrega(o) {
      if (!o) return false;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      return this.editingEntregaRowKey === key || this.isEntregaDirty(o);
    },

    enableEditingEntrega(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      this.editingEntregaRowKey = key;
      this.getEntregaDraft(o);
    },

    isEntregaDirty(o) {
      if (!o) return false;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      const draft = this.entregaDrafts[key];
      if (!draft) return false;

      const origEntr = this.formatDateYMD(o.fecha_entrega_orden) || '';
      const origExp = this.formatDateYMD(o.fecha_entrega_expediente) || '';

      return (
        String(draft.fecha_entrega_orden || '').trim() !== origEntr ||
        String(draft.fecha_entrega_expediente || '').trim() !== origExp
      );
    },

    cancelEntregaRow(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      if (this.entregaDrafts[key]) {
        delete this.entregaDrafts[key];
      }
      this.editingEntregaRowKey = null;
    },

    async saveEntregaRow(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      const draft = this.entregaDrafts[key];
      if (!draft) return;

      const targetId = String(o.numero_orden_compra || o.numero_pedido || '').trim();

      try {
        const res = await fetch(`/api/ordenes/${encodeURIComponent(targetId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fecha_entrega_orden: draft.fecha_entrega_orden || null,
            fecha_entrega_expediente: draft.fecha_entrega_expediente || null
          })
        }).then(r => r.json());

        if (res.success) {
          const toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 2000
          });
          toast.fire({
            icon: 'success',
            title: 'Fechas de entrega actualizadas'
          });

          o.fecha_entrega_orden = draft.fecha_entrega_orden;
          o.fecha_entrega_expediente = draft.fecha_entrega_expediente;
          this.markSessionModified(o);

          delete this.entregaDrafts[key];
          this.editingEntregaRowKey = null;
          await this.loadOrdenes();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error || 'No se pudieron guardar las fechas.', 'error');
        }
      } catch (err) {
        console.error('Error al guardar fechas de entrega:', err);
        Swal.fire('Error', 'Fallo de servidor al guardar las fechas.', 'error');
      }
    },

    async saveOrdenRow(o) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      const draft = this.ordenDrafts[key];
      if (!draft) return;

      const numOrden = String(draft.numero_orden_compra || '').trim();
      const numPedido = o.numero_pedido;
      const tipoCompra = String(draft.id_tipo_compra || '').trim();

      if (!numOrden) {
        Swal.fire('Atención', 'El Número de Orden de Compra es obligatorio.', 'warning');
        return;
      }
      if (!tipoCompra) {
        Swal.fire('Atención', 'El Tipo de Compra es obligatorio.', 'warning');
        return;
      }

      try {
        let res;
        if (o.numero_orden_compra) {
          res = await fetch(`/api/ordenes/${encodeURIComponent(String(o.numero_orden_compra).trim())}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              numero_orden_compra: numOrden,
              id_tipo_compra: tipoCompra,
              fecha_orden: draft.fecha_orden || null,
              fecha_notificacion: draft.fecha_notificacion || null,
              fecha_vencimiento: draft.fecha_vencimiento || null
            })
          }).then(r => r.json());
        } else {
          res = await fetch('/api/ordenes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              numero_pedido: numPedido,
              numero_orden_compra: numOrden,
              id_tipo_compra: tipoCompra,
              fecha_orden: draft.fecha_orden || null,
              fecha_notificacion: draft.fecha_notificacion || null,
              fecha_vencimiento: draft.fecha_vencimiento || null
            })
          }).then(r => r.json());
        }

        if (res.success) {
          const toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 2000
          });
          toast.fire({
            icon: 'success',
            title: 'Orden de Compra guardada exitosamente'
          });

          o.numero_orden_compra = numOrden;
          o.id_tipo_compra = tipoCompra;
          const tcMatch = this.catalogos.tipocompra.find(t => String(t.id_tipo_compra).trim() === tipoCompra);
          o.nombre_tipo = tcMatch ? tcMatch.nombre_tipo : tipoCompra;
          o.fecha_orden = draft.fecha_orden;
          o.fecha_notificacion = draft.fecha_notificacion;
          o.fecha_vencimiento = draft.fecha_vencimiento;
          
          delete this.ordenDrafts[key];
          this.editingOrdenRowKey = null;
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error || 'No se pudo guardar la orden.', 'error');
        }
      } catch (err) {
        console.error('Error al guardar la fila de orden:', err);
        Swal.fire('Error', 'Ocurrió un fallo en el servidor.', 'error');
      }
    },

    async setEjecucionSubTab(target) {
      if (this.ejecucionTab === target) return;
      if (this.ejecucionTab === 'orden' && this.hasAnyUnsavedOrdenes()) {
        const result = await Swal.fire({
          title: '¿Desea guardar los cambios?',
          text: 'Tiene datos de Orden de Compra tecleados sin guardar. Debe guardar o cancelar antes de cambiar de ventana.',
          icon: 'warning',
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: '✓ Guardar Cambios',
          denyButtonText: '✕ Descartar (Cancelar)',
          cancelButtonText: 'Permanecer aquí',
          confirmButtonColor: '#059669',
          denyButtonColor: '#dc2626'
        });

        if (result.isConfirmed) {
          for (const o of this.ordenesList) {
            if (this.isOrdenDirty(o)) {
              await this.saveOrdenRow(o);
            }
          }
          this.ejecucionTab = target;
        } else if (result.isDenied) {
          this.ordenDrafts = {};
          this.ejecucionTab = target;
        }
        return;
      }
      this.ejecucionTab = target;
    },

    async setActiveTab(target) {
      if (this.activeTab === target) return;
      if (this.activeTab === 'ejecucion' && this.ejecucionTab === 'orden' && this.hasAnyUnsavedOrdenes()) {
        const result = await Swal.fire({
          title: '¿Desea guardar los cambios?',
          text: 'Tiene datos de Orden de Compra tecleados sin guardar. Debe guardar o cancelar antes de salir de la ventana.',
          icon: 'warning',
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: '✓ Guardar Cambios',
          denyButtonText: '✕ Descartar (Cancelar)',
          cancelButtonText: 'Permanecer aquí',
          confirmButtonColor: '#059669',
          denyButtonColor: '#dc2626'
        });

        if (result.isConfirmed) {
          for (const o of this.ordenesList) {
            if (this.isOrdenDirty(o)) {
              await this.saveOrdenRow(o);
            }
          }
          this.activeTab = target;
        } else if (result.isDenied) {
          this.ordenDrafts = {};
          this.activeTab = target;
        }
        return;
      }
      this.activeTab = target;
    },

    // Initialize application
    async initApp() {
      window.appInstance = this;
      window.addEventListener('beforeunload', (e) => {
        if (this.activeTab === 'ejecucion' && this.ejecucionTab === 'orden' && this.hasAnyUnsavedOrdenes()) {
          e.preventDefault();
          e.returnValue = 'Tiene cambios sin guardar en las Órdenes de Compra.';
        }
      });

      await this.loadAllCatalogs();
      await this.loadPedidos();
      await this.loadAsignacionTable();
      await this.loadOrdenes();
      await this.loadRecepciones();
      await this.loadDashboardData();

      // Refresh Lucide Icons after DOM mount
      this.$nextTick(() => {
        if (window.lucide) window.lucide.createIcons();
      });
    },

    // Tab Switcher Helper
    switchTab(tabName) {
      this.setActiveTab(tabName);
    },

    // Load Catalogs
    async loadAllCatalogs() {
      try {
        const [pRes, rRes, tRes, pvRes] = await Promise.all([
          fetch('/api/catalogos/productos').then(r => r.json()),
          fetch('/api/catalogos/responsables').then(r => r.json()),
          fetch('/api/catalogos/tipocompra').then(r => r.json()),
          fetch('/api/catalogos/proveedores').then(r => r.json())
        ]);

        if (pRes.success) {
          const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          this.catalogos.productos = pRes.data
            .map(p => ({
              ...p,
              _searchKey: removeAccents(`${p.codigo} ${p.descripcion || ''} ${p.renglon || ''}`)
            }))
            .sort((a, b) =>
              String(a.codigo).localeCompare(String(b.codigo), undefined, { numeric: true, sensitivity: 'base' })
            );
        }
        if (rRes.success) this.catalogos.responsables = rRes.data;
        if (tRes.success) this.catalogos.tipocompra = tRes.data;
        if (pvRes.success) {
          const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          this.catalogos.proveedores = pvRes.data.map(pv => ({
            ...pv,
            _searchKey: removeAccents(`${pv.nit} ${pv.nombre_proveedor || ''}`)
          }));
        }
      } catch (err) {
        console.error('Error cargando catálogos:', err);
      }
    },

    // Load Dashboard Resumen & KPIs
    async loadDashboardData() {
      try {
        const [resumenRes, kpiRes] = await Promise.all([
          fetch('/api/reportes/resumen').then(r => r.json()),
          fetch('/api/reportes/kpis').then(r => r.json())
        ]);

        if (resumenRes.success) {
          const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          this.resumenData = resumenRes.data.map(r => ({
            ...r,
            _searchKey: removeAccents(`${r.numero_pedido} ${r.numero_orden_compra || ''} ${r.codigo || ''} ${r.descripcion || ''} ${r.renglon || ''} ${r.fecha_ingreso || ''}`)
          }));
        }
        if (kpiRes.success) this.kpis = kpiRes.data;
      } catch (err) {
        console.error('Error cargando reporte resumen:', err);
      }
    },

    // Load Pedidos
    async loadPedidos() {
      try {
        const res = await fetch('/api/pedidos').then(r => r.json());
        if (res.success) {
          const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          this.pedidosList = res.data.map(p => ({
            ...p,
            _searchKey: removeAccents(`${p.numero_pedido} ${p.codigo || ''} ${p.descripcion_producto || ''} ${p.justificacion || ''} ${p.nombre_responsable || ''}`)
          }));
        }
      } catch (err) {
        console.error('Error cargando pedidos:', err);
      }
    },

    // Load Asignación Table (Proceso 3)
    async loadAsignacionTable() {
      try {
        const res = await fetch('/api/procesos').then(r => r.json());
        if (res.success) {
          this.asignacionTable = res.data.map(item => ({
            ...item,
            selected_responsable: item.id_responsable || '',
            original_responsable: item.id_responsable || '',
            isModified: false
          }));
          this.calculatePendingChanges();
        }
      } catch (err) {
        console.error('Error cargando tabla de asignación:', err);
      }
    },

    // Mark row as modified when dropdown changes
    markModified(row) {
      row.isModified = (row.selected_responsable !== row.original_responsable);
      this.calculatePendingChanges();
    },

    calculatePendingChanges() {
      this.pendingChangesCount = this.asignacionTable.filter(r => r.isModified).length;
    },

    // Batch Save Asignaciones (Proceso 3)
    async saveBatchAsignaciones() {
      const modifiedRows = this.asignacionTable.filter(r => r.isModified);
      if (modifiedRows.length === 0) return;

      const payload = {
        asignaciones: modifiedRows.map(r => ({
          numero_pedido: r.numero_pedido,
          id_responsable: r.selected_responsable
        }))
      };

      try {
        const res = await fetch('/api/procesos/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(r => r.json());

        if (res.success) {
          Swal.fire({
            title: '¡Asignación Exitosa!',
            text: res.message,
            icon: 'success',
            confirmButtonColor: '#4f46e5'
          });

          await this.loadAsignacionTable();
          await this.loadPedidos();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error || 'No se pudieron guardar las asignaciones.', 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Fallo de conexión al procesar el lote.', 'error');
      }
    },

    // Submit Pedido (Secretaría)
    async submitPedido() {
      try {
        const res = await fetch('/api/pedidos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.formPedido)
        }).then(r => r.json());

        if (res.success) {
          Swal.fire({
            title: '¡Pedido Registrado!',
            text: `Pedido #${this.formPedido.numero_pedido} guardado correctamente.`,
            icon: 'success',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 3000
          });

          // Reset form
          this.formPedido = {
            numero_pedido: '',
            fecha_pedido: new Date().toISOString().split('T')[0],
            codigo: '',
            cantidad: 1,
            justificacion: ''
          };

          await this.loadPedidos();
          await this.loadAsignacionTable();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error al Registrar', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Fallo de red al registrar el pedido.', 'error');
      }
    },

    // Estado para el Combobox de Selección de Pedido (Single Searchable Select)
    pedidoComboboxOpen: false,
    pedidoComboboxSearch: '',
    selectedPedidoInfo: null,

    // Estado para el Combobox de Orden de Compra Relacionada
    ordenComboboxOpen: false,
    ordenComboboxSearch: '',
    selectedOrdenInfo: null,

    // Estado para el Combobox de Proveedor (NIT)
    proveedorComboboxOpen: false,
    proveedorComboboxSearch: '',
    selectedProveedorInfo: null,

    // Estado para búsqueda y selección de Pedido en el modal de Recepción
    recepcionPedidoInput: '',
    selectedRecepcionPedidoInfo: null,
    recepcionPedidoDropdownOpen: false,

    // Estado para búsqueda y selección de NIT Proveedor en el modal de Recepción
    recepcionProveedorInput: '',
    selectedRecepcionProveedorInfo: null,
    recepcionProveedorDropdownOpen: false,

    get filteredRecepcionPedidos() {
      if (!this.recepcionPedidoInput || !String(this.recepcionPedidoInput).trim()) {
        return this.pedidosList || [];
      }
      const query = String(this.recepcionPedidoInput).toLowerCase().trim();
      return (this.pedidosList || []).filter(p =>
        String(p.numero_pedido).includes(query) ||
        (p.codigo && String(p.codigo).toLowerCase().includes(query)) ||
        (p.descripcion_producto && String(p.descripcion_producto).toLowerCase().includes(query)) ||
        (p.descripcion && String(p.descripcion).toLowerCase().includes(query))
      );
    },

    get filteredRecepcionProveedores() {
      const list = (this.catalogos && this.catalogos.proveedores) || [];
      if (!this.recepcionProveedorInput || !String(this.recepcionProveedorInput).trim()) {
        return list;
      }
      const query = String(this.recepcionProveedorInput).toLowerCase().trim();
      return list.filter(pv =>
        String(pv.nit).toLowerCase().includes(query) ||
        (pv.nombre_proveedor && String(pv.nombre_proveedor).toLowerCase().includes(query))
      );
    },

    // Filtrar pedidos según lo tecleado en el combobox
    get filteredPedidosForCombobox() {
      if (!this.pedidoComboboxSearch || !this.pedidoComboboxSearch.trim()) {
        return this.pedidosList;
      }
      const query = this.pedidoComboboxSearch.toLowerCase().trim();
      return this.pedidosList.filter(p => 
        String(p.numero_pedido).includes(query) ||
        p.codigo.toLowerCase().includes(query) ||
        p.descripcion_producto.toLowerCase().includes(query)
      );
    },

    // Filtrar ordenes de compra para el combobox de recepción
    get filteredOrdenesForCombobox() {
      if (!this.ordenComboboxSearch || !this.ordenComboboxSearch.trim()) {
        return this.ordenesList;
      }
      const query = this.ordenComboboxSearch.toLowerCase().trim();
      return this.ordenesList.filter(o => 
        String(o.numero_orden_compra).toLowerCase().includes(query) ||
        String(o.numero_pedido).includes(query) ||
        (o.descripcion_producto && o.descripcion_producto.toLowerCase().includes(query))
      );
    },

    // Filtrar proveedores para el combobox de recepción
    get filteredProveedoresForCombobox() {
      if (!this.proveedorComboboxSearch || !this.proveedorComboboxSearch.trim()) {
        return this.catalogos.proveedores;
      }
      const query = this.proveedorComboboxSearch.toLowerCase().trim();
      return this.catalogos.proveedores.filter(pv => 
        String(pv.nit).toLowerCase().includes(query) ||
        pv.nombre_proveedor.toLowerCase().includes(query)
      );
    },

    // Seleccionar un pedido del combobox
    selectPedidoFromCombobox(p) {
      if (!p) return;
      this.formOrden.numero_pedido = p.numero_pedido;
      this.selectedPedidoInfo = p;
      this.pedidoComboboxSearch = `Pedido #${p.numero_pedido} - ${p.descripcion_producto}`;
      this.pedidoComboboxOpen = false;
    },

    // Seleccionar una orden de compra del combobox
    selectOrdenFromCombobox(o) {
      if (!o) return;
      this.formRecepcion.numero_orden_compra = o.numero_orden_compra;
      this.selectedOrdenInfo = o;
      this.ordenComboboxSearch = `${o.numero_orden_compra} (Pedido #${o.numero_pedido})`;
      this.ordenComboboxOpen = false;
    },

    // Seleccionar un proveedor del combobox
    selectProveedorFromCombobox(pv) {
      if (!pv) return;
      this.formRecepcion.nit = pv.nit;
      this.selectedProveedorInfo = pv;
      this.proveedorComboboxSearch = `${pv.nit} - ${pv.nombre_proveedor}`;
      this.proveedorComboboxOpen = false;
    },

    // Manejar la tecla Enter en el combobox de pedidos
    onPedidoComboboxEnter() {
      const matches = this.filteredPedidosForCombobox;
      if (matches.length > 0) {
        this.selectPedidoFromCombobox(matches[0]);
      } else {
        Swal.fire('No encontrado', `No existe un pedido que coincida con "${this.pedidoComboboxSearch}".`, 'warning');
      }
    },

    // Manejar la tecla Enter en el combobox de ordenes
    onOrdenComboboxEnter() {
      const matches = this.filteredOrdenesForCombobox;
      if (matches.length > 0) {
        this.selectOrdenFromCombobox(matches[0]);
      } else {
        Swal.fire('No encontrado', `No existe una orden de compra que coincida con "${this.ordenComboboxSearch}".`, 'warning');
      }
    },

    // Manejar la tecla Enter en el combobox de proveedores
    onProveedorComboboxEnter() {
      const matches = this.filteredProveedoresForCombobox;
      if (matches.length > 0) {
        this.selectProveedorFromCombobox(matches[0]);
      } else {
        Swal.fire('No encontrado', `No existe un proveedor con NIT o Nombre coincidente con "${this.proveedorComboboxSearch}".`, 'warning');
      }
    },

    // Al enfocar los comboboxes
    onPedidoComboboxFocus() {
      this.pedidoComboboxOpen = true;
      if (this.selectedPedidoInfo) this.pedidoComboboxSearch = '';
    },

    onOrdenComboboxFocus() {
      this.ordenComboboxOpen = true;
      if (this.selectedOrdenInfo) this.ordenComboboxSearch = '';
    },

    onProveedorComboboxFocus() {
      this.proveedorComboboxOpen = true;
      if (this.selectedProveedorInfo) this.proveedorComboboxSearch = '';
    },

    // Load & Submit Ordenes
    async loadOrdenes() {
      try {
        const res = await fetch('/api/ordenes').then(r => r.json());
        if (res.success) this.ordenesList = res.data;
      } catch (err) {
        console.error('Error cargando órdenes:', err);
      }
    },

    async submitOrdenCompra() {
      try {
        const res = await fetch('/api/ordenes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.formOrden)
        }).then(r => r.json());

        if (res.success) {
          Swal.fire('¡Orden Registrada!', res.message, 'success');
          this.formOrden = {
            numero_orden_compra: '',
            numero_pedido: '',
            fecha_orden: new Date().toISOString().split('T')[0],
            fecha_notificacion: new Date().toISOString().split('T')[0],
            fecha_vencimiento: '',
            fecha_entrega_orden: '',
            fecha_entrega_expediente: '',
            id_tipo_compra: ''
          };
          await this.loadOrdenes();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'No se pudo guardar la orden de compra.', 'error');
      }
    },

    // Load & Submit Recepciones
    async loadRecepciones() {
      try {
        const res = await fetch('/api/recepciones').then(r => r.json());
        if (res.success) this.recepcionesList = res.data;
      } catch (err) {
        console.error('Error cargando recepciones:', err);
      }
    },

    async submitRecepcionCompra() {
      try {
        const res = await fetch('/api/recepciones', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.formRecepcion)
        }).then(r => r.json());

        if (res.success) {
          Swal.fire('¡Recepción Guardada!', res.message, 'success');
          this.formRecepcion = {
            numero_orden_compra: '',
            fecha_ingreso: new Date().toISOString().split('T')[0],
            serie_factura: '',
            numero_factura: '',
            nit: '',
            precio_unitario: ''
          };
          await this.loadRecepciones();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'No se pudo registrar la recepción.', 'error');
      }
    },

    formatDateDMY(val) {
      if (!val) return null;
      const str = String(val).trim();
      if (!str || str.startsWith('9999') || str.startsWith('0001') || str.startsWith('1900') || str.toLowerCase() === 'null') return null;

      // Si ya viene como DD/MM/YYYY
      if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
        const parts = str.split('/');
        return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
      }

      // Si viene como YYYY-MM-DD o YYYY/MM/DD
      const regexYMD = /^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/;
      const match = str.match(regexYMD);
      if (match) {
        const year = match[1];
        const month = match[2].padStart(2, '0');
        const day = match[3].padStart(2, '0');
        return `${day}/${month}/${year}`;
      }

      return str;
    },

    formatDateYMD(val) {
      if (!val) return '';
      const str = String(val).trim();
      if (!str || str.startsWith('9999') || str.startsWith('0001') || str.startsWith('1900')) return '';
      const regexDMY = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/;
      const match = str.match(regexDMY);
      if (match) {
        return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      }
      return str;
    },

    // Métodos para Edición Directa Inline en la Celda de la Tabla (Módulo 2)
    isEditingCell(o, field) {
      if (!o || !this.editingCell || !this.editingCell.field) return false;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      const targetKey = String(this.editingCell.numero_orden_compra || '').trim();
      return key === targetKey && this.editingCell.field === field;
    },

    startEditingDate(o, field, event) {
      if (!o) return;
      const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
      this.editingCell = { numero_orden_compra: key, field };

      this.$nextTick(() => {
        let targetTd = event ? (event.currentTarget && event.currentTarget.closest ? event.currentTarget.closest('td') : null) : null;
        if (!targetTd && event && event.target && event.target.closest) {
          targetTd = event.target.closest('td');
        }
        const input = targetTd ? targetTd.querySelector('input[type="date"], input[type="text"]') : null;
        if (input) {
          input.focus();
        }
      });
    },

    cancelInlineEdit() {
      this.editingCell = { numero_orden_compra: null, field: null };
    },

    setQuickDate(o, field, option) {
      if (!o) return;
      let dateObj = new Date();
      if (option === 'ayer') {
        dateObj.setDate(dateObj.getDate() - 1);
      }
      const yyyy = dateObj.getFullYear();
      const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
      const dd = String(dateObj.getDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;
      this.saveInlineDate(o, field, dateStr);
    },

    async saveInlineDate(o, field, newValue) {
      if (!o) return;
      const targetId = String(o.numero_orden_compra || o.numero_pedido || '').trim();
      if (!targetId) return;

      const strVal = String(newValue || '').trim();
      if (!strVal) {
        this.cancelInlineEdit();
        return;
      }

      // Validar año de 4 dígitos (entre 1900 y 2100)
      const matchYMD = strVal.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
      if (matchYMD) {
        const year = parseInt(matchYMD[1], 10);
        if (year < 1900 || year > 2100) {
          const toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 2000
          });
          toast.fire({
            icon: 'warning',
            title: 'Ingrese un año válido de 4 dígitos (ej: 2026)'
          });
          return;
        }
      }

      this.cancelInlineEdit();

      const formattedVal = this.formatDateYMD(newValue);
      
      // Actualizar estado local de inmediato
      o[field] = formattedVal || (newValue ? newValue : null);
      this.markSessionModified(o);

      try {
        const res = await fetch(`/api/ordenes/${encodeURIComponent(targetId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [field]: formattedVal })
        }).then(r => r.json());

        if (res.success) {
          const toast = Swal.mixin({
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 1500,
            timerProgressBar: true
          });
          toast.fire({
            icon: 'success',
            title: 'Fecha actualizada'
          });
          await this.loadOrdenes();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error', res.error || 'No se pudo guardar la fecha.', 'error');
          await this.loadOrdenes();
        }
      } catch (err) {
        console.error('Error al guardar fecha inline:', err);
        Swal.fire('Error', 'Fallo de conexión al guardar la fecha.', 'error');
      }
    },

    setQuickDate(o, field, type) {
      if (!o) return;
      let targetDate = '';
      const now = new Date();

      if (type === 'hoy') {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        targetDate = `${y}-${m}-${d}`;
      } else if (type === 'ayer') {
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        const y = yesterday.getFullYear();
        const m = String(yesterday.getMonth() + 1).padStart(2, '0');
        const d = String(yesterday.getDate()).padStart(2, '0');
        targetDate = `${y}-${m}-${d}`;
      }

      if (targetDate) {
        this.saveInlineDate(o, field, targetDate);
      }
    },

    // Modal Helpers para Creación y Edición
    openModal(type, extraData = null) {
      this.modalType = type;
      if (type === 'pedido') {
        this.modalData = {
          numero_pedido: '',
          fecha_pedido: new Date().toISOString().split('T')[0],
          codigo: '',
          cantidad: 1,
          justificacion: ''
        };
      } else if (type === 'orden') {
        this.modalData = {
          numero_pedido: '',
          numero_orden_compra: '',
          id_tipo_compra: 'BC',
          fecha_orden: '',
          fecha_notificacion: '',
          fecha_vencimiento: '',
          fecha_entrega_orden: '',
          fecha_entrega_expediente: ''
        };
      } else if (type === 'editar_orden') {
        this.modalData = {
          numero_orden_compra: extraData ? extraData.numero_orden_compra : '',
          numero_pedido: extraData ? extraData.numero_pedido : '',
          id_tipo_compra: extraData ? (extraData.id_tipo_compra || 'BC') : 'BC',
          fecha_orden: extraData ? this.formatDateYMD(extraData.fecha_orden) : '',
          fecha_notificacion: extraData ? this.formatDateYMD(extraData.fecha_notificacion) : '',
          fecha_vencimiento: extraData ? this.formatDateYMD(extraData.fecha_vencimiento) : '',
          fecha_entrega_orden: extraData ? this.formatDateYMD(extraData.fecha_entrega_orden) : '',
          fecha_entrega_expediente: extraData ? this.formatDateYMD(extraData.fecha_entrega_expediente || extraData.fecha_expediente) : ''
        };
      } else if (type === 'recepcion') {
        const initialPedidoNum = extraData ? (extraData.numero_pedido || '') : '';
        let initialOrdenNum = extraData ? (extraData.numero_orden_compra || '') : '';
        let foundPedido = null;
        if (initialPedidoNum) {
          foundPedido = (this.pedidosList || []).find(p => String(p.numero_pedido) === String(initialPedidoNum));
        }
        if (!initialOrdenNum && initialPedidoNum) {
          const matchingOrden = (this.ordenesList || []).find(o => String(o.numero_pedido) === String(initialPedidoNum));
          if (matchingOrden) initialOrdenNum = matchingOrden.numero_orden_compra;
        }

        this.recepcionPedidoInput = initialPedidoNum ? String(initialPedidoNum) : '';
        this.selectedRecepcionPedidoInfo = foundPedido || null;
        this.recepcionPedidoDropdownOpen = false;

        const initialNit = (extraData && extraData.nit) ? extraData.nit : 'CF';
        const catalogPv = (this.catalogos && this.catalogos.proveedores) ? this.catalogos.proveedores.find(pv => String(pv.nit).trim() === String(initialNit).trim()) : null;
        this.recepcionProveedorInput = initialNit;
        this.selectedRecepcionProveedorInfo = catalogPv || { nit: initialNit, nombre_proveedor: (initialNit === 'CF' ? 'Consumidor Final' : '') };
        this.recepcionProveedorDropdownOpen = false;

        this.modalData = {
          numero_pedido: initialPedidoNum,
          numero_orden_compra: initialOrdenNum,
          nit: initialNit,
          fecha_ingreso: new Date().toISOString().split('T')[0],
          precio_unitario: '',
          serie_factura: '',
          numero_factura: ''
        };
      } else {
        this.modalData = {};
      }
      this.modalOpen = true;
    },

    selectRecepcionPedido(p) {
      if (!p) return;
      this.modalData.numero_pedido = p.numero_pedido;
      this.selectedRecepcionPedidoInfo = p;
      this.recepcionPedidoInput = String(p.numero_pedido);
      this.recepcionPedidoDropdownOpen = false;

      const matchingOrden = (this.ordenesList || []).find(o => String(o.numero_pedido) === String(p.numero_pedido));
      this.modalData.numero_orden_compra = matchingOrden ? matchingOrden.numero_orden_compra : '';
    },

    onRecepcionPedidoEnter() {
      if (!this.recepcionPedidoInput || !String(this.recepcionPedidoInput).trim()) return;
      const term = String(this.recepcionPedidoInput).trim();
      let found = (this.pedidosList || []).find(p => String(p.numero_pedido) === term);
      if (!found) {
        const matches = this.filteredRecepcionPedidos;
        if (matches.length > 0) found = matches[0];
      }
      if (found) {
        this.selectRecepcionPedido(found);
      } else {
        Swal.fire({
          icon: 'warning',
          title: 'Pedido no encontrado',
          text: `No se encontró ningún pedido con el número "${term}".`,
          timer: 2000,
          showConfirmButton: false
        });
      }
    },

    selectRecepcionProveedor(pv) {
      if (!pv) return;
      this.modalData.nit = pv.nit;
      this.selectedRecepcionProveedorInfo = pv;
      this.recepcionProveedorInput = pv.nit;
      this.recepcionProveedorDropdownOpen = false;
    },

    onRecepcionProveedorEnter() {
      if (!this.recepcionProveedorInput || !String(this.recepcionProveedorInput).trim()) {
        this.modalData.nit = 'CF';
        this.recepcionProveedorInput = 'CF';
        this.selectedRecepcionProveedorInfo = { nit: 'CF', nombre_proveedor: 'Consumidor Final' };
        this.recepcionProveedorDropdownOpen = false;
        return;
      }
      const term = String(this.recepcionProveedorInput).trim();
      const list = (this.catalogos && this.catalogos.proveedores) || [];
      let found = list.find(pv => String(pv.nit).toLowerCase() === term.toLowerCase());
      if (!found) {
        const matches = this.filteredRecepcionProveedores;
        if (matches.length > 0) found = matches[0];
      }
      if (found) {
        this.selectRecepcionProveedor(found);
      } else {
        this.modalData.nit = term;
        this.selectedRecepcionProveedorInfo = { nit: term, nombre_proveedor: 'Proveedor (no registrado en catálogo)' };
        this.recepcionProveedorDropdownOpen = false;
      }
    },

    onRecepcionPedidoChange() {
      if (!this.modalData || !this.modalData.numero_pedido) {
        this.modalData.numero_orden_compra = '';
        return;
      }
      const pedId = String(this.modalData.numero_pedido).trim();
      const matchingOrden = (this.ordenesList || []).find(o => String(o.numero_pedido).trim() === pedId);
      if (matchingOrden) {
        this.modalData.numero_orden_compra = matchingOrden.numero_orden_compra;
      } else {
        this.modalData.numero_orden_compra = '';
      }
    },

    async submitModalForm() {
      if (this.modalType === 'pedido') {
        try {
          const res = await fetch('/api/pedidos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.modalData)
          }).then(r => r.json());

          if (res.success) {
            Swal.fire({
              title: '¡Pedido Registrado!',
              text: res.message,
              icon: 'success',
              confirmButtonColor: '#4f46e5'
            });
            this.modalOpen = false;
            await this.loadPedidos();
            await this.loadAsignacionTable();
            await this.loadDashboardData();
          } else {
            Swal.fire('Error', res.error, 'error');
          }
        } catch (err) {
          Swal.fire('Error', 'No se pudo registrar el pedido.', 'error');
        }
        return;
      }

      if (this.modalType === 'orden') {
        try {
          const res = await fetch('/api/ordenes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.modalData)
          }).then(r => r.json());

          if (res.success) {
            Swal.fire({
              title: '¡Orden de Compra Registrada!',
              text: res.message,
              icon: 'success',
              confirmButtonColor: '#4f46e5'
            });
            this.modalOpen = false;
            await this.loadOrdenes();
            await this.loadDashboardData();
          } else {
            Swal.fire('Error', res.error, 'error');
          }
        } catch (err) {
          Swal.fire('Error', 'No se pudo guardar la Orden de Compra.', 'error');
        }
        return;
      }

      if (this.modalType === 'editar_orden') {
        try {
          const res = await fetch(`/api/ordenes/${encodeURIComponent(this.modalData.numero_orden_compra)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.modalData)
          }).then(r => r.json());

          if (res.success) {
            Swal.fire({
              title: '¡Fechas Actualizadas!',
              text: res.message,
              icon: 'success',
              confirmButtonColor: '#4f46e5'
            });
            this.modalOpen = false;
            await this.loadOrdenes();
            await this.loadDashboardData();
          } else {
            Swal.fire('Error', res.error, 'error');
          }
        } catch (err) {
          Swal.fire('Error', 'No se pudieron actualizar las fechas de la Orden.', 'error');
        }
        return;
      }

      if (this.modalType === 'recepcion') {
        try {
          const res = await fetch('/api/recepciones', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(this.modalData)
          }).then(r => r.json());

          if (res.success) {
            Swal.fire({
              title: '¡Recepción Registrada!',
              text: res.message,
              icon: 'success',
              confirmButtonColor: '#10b981'
            });
            this.modalOpen = false;
            await this.loadRecepciones();
            await this.loadDashboardData();
          } else {
            Swal.fire('Error', res.error, 'error');
          }
        } catch (err) {
          Swal.fire('Error', 'No se pudo guardar la Recepción de Compra.', 'error');
        }
        return;
      }

      let endpoint = `/api/catalogos/${this.modalType === 'producto' ? 'productos' : this.modalType === 'responsable' ? 'responsables' : this.modalType === 'tipocompra' ? 'tipocompra' : 'proveedores'}`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.modalData)
        }).then(r => r.json());

        if (res.success) {
          Swal.fire('Guardado', res.message, 'success');
          this.modalOpen = false;
          await this.loadAllCatalogs();
        } else {
          Swal.fire('Error', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Fallo al procesar el catálogo.', 'error');
      }
    },

    async deleteCatalogItem(catalogName, key) {
      const confirm = await Swal.fire({
        title: '¿Eliminar Registro?',
        text: `¿Estás seguro de eliminar ${key}? Esta acción no se puede deshacer.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Sí, eliminar'
      });

      if (!confirm.isConfirmed) return;

      try {
        const res = await fetch(`/api/catalogos/${catalogName}/${encodeURIComponent(key)}`, {
          method: 'DELETE'
        }).then(r => r.json());

        if (res.success) {
          Swal.fire('Eliminado', res.message, 'success');
          await this.loadAllCatalogs();
        } else {
          Swal.fire('Error', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Fallo al eliminar el registro.', 'error');
      }
    },

    // Cargar productos desde archivo Excel
    async uploadProductosExcel(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const fileInput = event.target;

      try {
        if (typeof XLSX === 'undefined') {
          Swal.fire('Error', 'La librería de lectura de Excel no está cargada.', 'error');
          fileInput.value = '';
          return;
        }

        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Swal.fire('Error', 'El archivo de Excel no contiene hojas de trabajo.', 'warning');
          fileInput.value = '';
          return;
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rows || rows.length === 0) {
          Swal.fire('Atención', 'El archivo de Excel está vacío.', 'warning');
          fileInput.value = '';
          return;
        }

        // Helper para normalizar cadenas (sin acentos, minúsculas, sin espacios)
        const normalizeStr = (str) => {
          if (str === undefined || str === null) return '';
          return String(str)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
        };

        const codeHeaders = ['codigo', 'codigos', 'cod', 'id', 'producto', 'product', 'sku', 'clave'];
        const descHeaders = ['descripcion', 'descripciones', 'desc', 'detalle', 'nombre', 'item', 'completa', 'articulo', 'material', 'especificacion', 'especificaciones'];
        const renglonHeaders = ['renglon', 'renglones', 'partida', 'partidas', 'linea', 'lineas', 'categoria', 'rubro'];

        let startIndex = 0;
        if (rows.length > 0) {
          const firstRow = rows[0].map(cell => normalizeStr(cell));
          const col0 = firstRow[0] || '';
          const col1 = firstRow[1] || '';
          const col2 = firstRow[2] || '';

          const isHeaderCol0 = codeHeaders.some(h => col0.includes(h));
          const isHeaderCol1 = descHeaders.some(h => col1.includes(h));
          const isHeaderCol2 = renglonHeaders.some(h => col2.includes(h));

          if (isHeaderCol0 || isHeaderCol1 || isHeaderCol2) {
            startIndex = 1; // Omitir fila 0 por ser encabezado
          }
        }

        const productosToImport = [];

        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const rawCodigo = row[0] !== undefined && row[0] !== null ? String(row[0]).trim() : '';
          const rawDesc = row[1] !== undefined && row[1] !== null ? String(row[1]).trim() : '';
          const rawRenglon = row[2] !== undefined && row[2] !== null ? String(row[2]).trim() : '';

          if (rawCodigo !== '' && rawDesc !== '') {
            productosToImport.push({
              codigo: rawCodigo,
              descripcion: rawDesc,
              renglon: rawRenglon
            });
          }
        }

        fileInput.value = '';

        if (productosToImport.length === 0) {
          Swal.fire('Sin Datos Válidos', 'No se encontraron filas con Código y Descripción válidos en el archivo Excel.', 'warning');
          return;
        }

        const confirm = await Swal.fire({
          title: '¿Importar Productos?',
          html: `Se encontraron <b>${productosToImport.length}</b> productos válidos en el archivo de Excel.<br><br>¿Deseas agregarlos/actualizarlos en el catálogo?`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#059669',
          cancelButtonColor: '#64748b',
          confirmButtonText: 'Sí, importar',
          cancelButtonText: 'Cancelar'
        });

        if (!confirm.isConfirmed) return;

        const response = await fetch('/api/catalogos/productos/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productos: productosToImport })
        }).then(r => r.json());

        if (response.success) {
          Swal.fire({
            title: '¡Importación Completada!',
            text: response.message,
            icon: 'success',
            confirmButtonColor: '#4f46e5'
          });

          await this.loadAllCatalogs();
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        } else {
          Swal.fire('Error', response.error || 'Ocurrió un fallo al guardar los productos.', 'error');
        }
      } catch (err) {
        console.error('Error al procesar archivo Excel:', err);
        fileInput.value = '';
        Swal.fire('Error al Leer Archivo', 'No se pudo procesar el archivo Excel. Asegúrate de que el formato sea válido.', 'error');
      }
    },

    // Cargar proveedores desde archivo Excel
    async uploadProveedoresExcel(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const fileInput = event.target;

      try {
        if (typeof XLSX === 'undefined') {
          Swal.fire('Error', 'La librería de lectura de Excel no está cargada.', 'error');
          fileInput.value = '';
          return;
        }

        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Swal.fire('Error', 'El archivo de Excel no contiene hojas de trabajo.', 'warning');
          fileInput.value = '';
          return;
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rows || rows.length === 0) {
          Swal.fire('Atención', 'El archivo de Excel está vacío.', 'warning');
          fileInput.value = '';
          return;
        }

        const normalizeStr = (str) => {
          if (str === undefined || str === null) return '';
          return String(str)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
        };

        const nitHeaders = ['nit', 'n.i.t.', 'identificacion', 'id'];
        const nombreHeaders = ['nombre', 'proveedor', 'razon', 'empresa', 'nombre_proveedor'];

        let startIndex = 0;
        if (rows.length > 0) {
          const firstRow = rows[0].map(cell => normalizeStr(cell));
          const col0 = firstRow[0] || '';
          const col1 = firstRow[1] || '';

          const isHeaderCol0 = nitHeaders.some(h => col0.includes(h));
          const isHeaderCol1 = nombreHeaders.some(h => col1.includes(h));

          if (isHeaderCol0 || isHeaderCol1) {
            startIndex = 1; // Omitir fila 0 por ser encabezado
          }
        }

        const proveedoresToImport = [];

        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const rawNit = row[0] !== undefined && row[0] !== null ? String(row[0]).trim() : '';
          const rawNombre = row[1] !== undefined && row[1] !== null ? String(row[1]).trim() : '';

          if (rawNit !== '' && rawNombre !== '') {
            proveedoresToImport.push({
              nit: rawNit,
              nombre_proveedor: rawNombre
            });
          }
        }

        fileInput.value = '';

        if (proveedoresToImport.length === 0) {
          Swal.fire('Sin Datos Válidos', 'No se encontraron filas con NIT y Nombre de Proveedor válidos en el archivo Excel.', 'warning');
          return;
        }

        const confirm = await Swal.fire({
          title: '¿Importar Proveedores?',
          html: `Se encontraron <b>${proveedoresToImport.length}</b> proveedores válidos en el archivo de Excel.<br><br>¿Deseas agregarlos/actualizarlos en el catálogo?`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#059669',
          cancelButtonColor: '#64748b',
          confirmButtonText: 'Sí, importar',
          cancelButtonText: 'Cancelar'
        });

        if (!confirm.isConfirmed) return;

        const response = await fetch('/api/catalogos/proveedores/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proveedores: proveedoresToImport })
        }).then(r => r.json());

        if (response.success) {
          Swal.fire({
            title: '¡Importación Completada!',
            text: response.message,
            icon: 'success',
            confirmButtonColor: '#4f46e5'
          });

          await this.loadAllCatalogs();
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        } else {
          Swal.fire('Error', response.error || 'Ocurrió un fallo al guardar los proveedores.', 'error');
        }
      } catch (err) {
        console.error('Error al procesar archivo Excel de proveedores:', err);
        fileInput.value = '';
        Swal.fire('Error al Leer Archivo', 'No se pudo procesar el archivo Excel. Asegúrate de que el formato sea válido.', 'error');
      }
    },

    // Cargar pedidos desde archivo Excel (Módulo Secretaría)
    async uploadPedidosExcel(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const fileInput = event.target;

      try {
        if (typeof XLSX === 'undefined') {
          Swal.fire('Error', 'La librería de lectura de Excel no está cargada.', 'error');
          fileInput.value = '';
          return;
        }

        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array' });
        
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Swal.fire('Error', 'El archivo de Excel no contiene hojas de trabajo.', 'warning');
          fileInput.value = '';
          return;
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rows || rows.length === 0) {
          Swal.fire('Atención', 'El archivo de Excel está vacío.', 'warning');
          fileInput.value = '';
          return;
        }

        const normalizeStr = (str) => {
          if (str === undefined || str === null) return '';
          return String(str)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
        };

        const numHeaders = ['numero', 'pedido', 'no', 'num', 'no_pedido'];
        const fechaHeaders = ['fecha', 'date'];
        const codigoHeaders = ['codigo', 'cod', 'producto'];
        const cantHeaders = ['cantidad', 'cant', 'unidades'];
        const justHeaders = ['justificacion', 'motivo', 'observaciones', 'just'];

        let startIndex = 0;
        if (rows.length > 0) {
          const firstRow = rows[0].map(cell => normalizeStr(cell));
          const col0 = firstRow[0] || '';
          const col1 = firstRow[1] || '';
          const col2 = firstRow[2] || '';
          const col3 = firstRow[3] || '';
          const col4 = firstRow[4] || '';

          const isHeaderCol0 = numHeaders.some(h => col0.includes(h));
          const isHeaderCol1 = fechaHeaders.some(h => col1.includes(h));
          const isHeaderCol2 = codigoHeaders.some(h => col2.includes(h));
          const isHeaderCol3 = cantHeaders.some(h => col3.includes(h));
          const isHeaderCol4 = justHeaders.some(h => col4.includes(h));

          if (isHeaderCol0 || isHeaderCol1 || isHeaderCol2 || isHeaderCol3 || isHeaderCol4) {
            startIndex = 1; // Omitir fila 0 por ser encabezado
          }
        }

        const parseExcelDate = (val) => {
          if (val === undefined || val === null || val === '') return '';
          if (typeof val === 'number') {
            const jsDate = new Date((val - 25569) * 86400 * 1000);
            if (!isNaN(jsDate.getTime())) {
              return jsDate.toISOString().split('T')[0];
            }
          }
          const str = String(val).trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
          const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          if (dmyMatch) {
            const day = dmyMatch[1].padStart(2, '0');
            const month = dmyMatch[2].padStart(2, '0');
            const year = dmyMatch[3];
            return `${year}-${month}-${day}`;
          }
          return str;
        };

        const pedidosToImport = [];

        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          const rawNum = row[0] !== undefined && row[0] !== null ? parseInt(row[0], 10) : NaN;
          const rawFecha = parseExcelDate(row[1]);
          const rawCodigo = row[2] !== undefined && row[2] !== null ? String(row[2]).trim() : '';
          const rawCant = row[3] !== undefined && row[3] !== null ? parseInt(row[3], 10) : NaN;
          const rawJust = row[4] !== undefined && row[4] !== null ? String(row[4]).trim() : '';

          if (!isNaN(rawNum) && rawNum > 0 && rawFecha !== '' && rawCodigo !== '' && !isNaN(rawCant) && rawCant > 0 && rawJust !== '') {
            pedidosToImport.push({
              numero_pedido: rawNum,
              fecha_pedido: rawFecha,
              codigo: rawCodigo,
              cantidad: rawCant,
              justificacion: rawJust
            });
          }
        }

        fileInput.value = '';

        if (pedidosToImport.length === 0) {
          Swal.fire('Sin Datos Válidos', 'No se encontraron filas con los 5 campos válidos (Número Pedido, Fecha, Código, Cantidad y Justificación).', 'warning');
          return;
        }

        const confirm = await Swal.fire({
          title: '¿Importar Pedidos?',
          html: `Se encontraron <b>${pedidosToImport.length}</b> pedidos válidos en el archivo de Excel.<br><br>¿Deseas agregarlos/actualizarlos en el sistema?`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonColor: '#059669',
          cancelButtonColor: '#64748b',
          confirmButtonText: 'Sí, importar',
          cancelButtonText: 'Cancelar'
        });

        if (!confirm.isConfirmed) return;

        const response = await fetch('/api/pedidos/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pedidos: pedidosToImport })
        }).then(r => r.json());

        if (response.success) {
          Swal.fire({
            title: '¡Importación Completada!',
            text: response.message,
            icon: 'success',
            confirmButtonColor: '#4f46e5'
          });

          await this.loadPedidos();
          await this.loadAsignacionTable();
          await this.loadDashboardData();
          this.$nextTick(() => {
            if (window.lucide) window.lucide.createIcons();
          });
        } else {
          Swal.fire({
            title: 'Productos No Encontrados en Catálogo',
            html: response.error || 'Ocurrió un fallo al guardar los pedidos.',
            icon: 'warning',
            confirmButtonColor: '#4f46e5'
          });
        }
      } catch (err) {
        console.error('Error al procesar archivo Excel de pedidos:', err);
        fileInput.value = '';
        Swal.fire('Error al Leer Archivo', 'No se pudo procesar el archivo Excel. Asegúrate de que el formato sea válido.', 'error');
      }
    },

    // Mostrar texto completo en popup
    showFullText(title, text) {
      if (!text) return;
      Swal.fire({
        title: title,
        text: text,
        icon: 'info',
        confirmButtonColor: '#4f46e5',
        confirmButtonText: 'Cerrar'
      });
    },

    // Export CSV Helper
    exportCSV() {
      if (this.filteredResumenData.length === 0) return;
      const headers = ['No. Pedido', 'Fecha Pedido', 'Codigo', 'Descripcion', 'Cantidad', 'Fecha Ingreso', 'Precio Unitario (Q)', 'Precio Total (Q)'];
      const rows = this.filteredResumenData.map(r => [
        r.numero_pedido,
        r.fecha_pedido,
        `"${r.codigo}"`,
        `"${r.descripcion.replace(/"/g, '""')}"`,
        r.cantidad,
        r.fecha_ingreso,
        r.precio_unitario,
        r.precio_total
      ]);

      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Resumen_Ingreso_Pedidos_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    },

    // Formatters
    formatCurrency(val) {
      const num = parseFloat(val) || 0;
      return new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' }).format(num).replace('GTQ', 'Q');
    },

    sortDashboardBy(col) {
      if (this.dashboardSortCol === col) {
        this.dashboardSortDir = this.dashboardSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.dashboardSortCol = col;
        this.dashboardSortDir = 'asc';
      }
    },

    get kpisCalculados() {
      let dataset = this.resumenData;

      if (this.dashboardCuatrimestre && this.dashboardCuatrimestre !== 'todos') {
        const targetCuatri = parseInt(this.dashboardCuatrimestre, 10);
        dataset = dataset.filter(r => {
          if (!r.fecha_pedido) return false;
          const dmy = String(r.fecha_pedido).match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          let m = 0;
          if (dmy) {
            m = parseInt(dmy[2], 10);
          } else {
            const d = new Date(r.fecha_pedido);
            if (!isNaN(d.getTime())) m = d.getUTCMonth() + 1;
          }
          if (targetCuatri === 1) return m >= 1 && m <= 4;
          if (targetCuatri === 2) return m >= 5 && m <= 8;
          if (targetCuatri === 3) return m >= 9 && m <= 12;
          return false;
        });
      }

      const totalPedidos = dataset.length;
      const montoTotalInvertido = dataset.reduce((acc, row) => acc + (parseFloat(row.precio_total) || 0), 0);
      const totalRecepcionados = dataset.filter(r => r.estado_ingreso === 'Ingresado' && r.fecha_ingreso !== 'Pendiente').length;
      const totalPendientes = dataset.filter(r => r.estado_ingreso === 'Pendiente' || r.fecha_ingreso === 'Pendiente').length;

      return {
        totalPedidos,
        totalAsignados: this.kpis.totalAsignados || 0,
        totalOrdenes: this.kpis.totalOrdenes || 0,
        totalRecepcionados,
        totalPendientes,
        montoTotalInvertido
      };
    },

    get availableRenglones() {
      const set = new Set();
      this.resumenData.forEach(r => {
        if (r.renglon && r.renglon !== 'N/A' && String(r.renglon).trim() !== '') {
          set.add(String(r.renglon).trim());
        }
      });
      return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    },

    get resumenPorRenglon() {
      const mapa = {};
      let dataset = this.resumenData;

      if (this.dashboardCuatrimestre && this.dashboardCuatrimestre !== 'todos') {
        const targetCuatri = parseInt(this.dashboardCuatrimestre, 10);
        dataset = dataset.filter(r => {
          if (!r.fecha_pedido) return false;
          const dmy = String(r.fecha_pedido).match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          let m = 0;
          if (dmy) {
            m = parseInt(dmy[2], 10);
          } else {
            const d = new Date(r.fecha_pedido);
            if (!isNaN(d.getTime())) m = d.getUTCMonth() + 1;
          }
          if (targetCuatri === 1) return m >= 1 && m <= 4;
          if (targetCuatri === 2) return m >= 5 && m <= 8;
          if (targetCuatri === 3) return m >= 9 && m <= 12;
          return false;
        });
      }

      dataset.forEach(r => {
        const reng = (r.renglon && r.renglon !== 'N/A' && String(r.renglon).trim() !== '') ? String(r.renglon).trim() : 'Sin Renglón';
        
        if (!mapa[reng]) {
          mapa[reng] = {
            renglon: reng,
            totalPedidos: 0,
            ingresados: 0,
            pendientes: 0
          };
        }

        mapa[reng].totalPedidos++;
        if (r.estado_ingreso === 'Ingresado' && r.fecha_ingreso !== 'Pendiente') {
          mapa[reng].ingresados++;
        } else {
          mapa[reng].pendientes++;
        }
      });

      return Object.values(mapa).sort((a, b) => a.renglon.localeCompare(b.renglon, undefined, { numeric: true }));
    },

    // Filtered Resumen Computed
    get filteredResumenData() {
      let result = this.resumenData;

      // 0. Filtro por Cuatrimestre
      if (this.dashboardCuatrimestre && this.dashboardCuatrimestre !== 'todos') {
        const targetCuatri = parseInt(this.dashboardCuatrimestre, 10);
        result = result.filter(r => {
          if (!r.fecha_pedido) return false;
          const dmy = String(r.fecha_pedido).match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          let m = 0;
          if (dmy) {
            m = parseInt(dmy[2], 10);
          } else {
            const d = new Date(r.fecha_pedido);
            if (!isNaN(d.getTime())) m = d.getUTCMonth() + 1;
          }
          if (targetCuatri === 1) return m >= 1 && m <= 4;
          if (targetCuatri === 2) return m >= 5 && m <= 8;
          if (targetCuatri === 3) return m >= 9 && m <= 12;
          return false;
        });
      }

      // 1. Filtro por Estado (todos, pendientes, ingresados)
      if (this.dashboardFilterEstado === 'pendientes') {
        result = result.filter(r => r.estado_ingreso === 'Pendiente' || r.fecha_ingreso === 'Pendiente');
      } else if (this.dashboardFilterEstado === 'ingresados') {
        result = result.filter(r => r.estado_ingreso === 'Ingresado' && r.fecha_ingreso !== 'Pendiente');
      }

      // 2. Filtro por Renglón
      if (this.dashboardFilterRenglon && this.dashboardFilterRenglon.trim() !== '') {
        result = result.filter(r => String(r.renglon || '').trim() === this.dashboardFilterRenglon.trim());
      }

      // 3. Búsqueda de Texto (Debounced / Insensible a acentos)
      if (this.searchResumen && this.searchResumen.trim()) {
        const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const term = removeAccents(this.searchResumen);
        result = result.filter(r => 
          r._searchKey ? r._searchKey.includes(term) : (
            removeAccents(`${r.numero_pedido} ${r.codigo || ''} ${r.descripcion || ''} ${r.renglon || ''}`).includes(term)
          )
        );
      }

      // 4. Ordenamiento por Columna
      const col = this.dashboardSortCol || 'numero_pedido';
      const dirMult = this.dashboardSortDir === 'asc' ? 1 : -1;

      return [...result].sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        if (col === 'numero_pedido' || col === 'cantidad' || col === 'precio_unitario' || col === 'precio_total') {
          return (Number(valA || 0) - Number(valB || 0)) * dirMult;
        }
        if (col === 'codigo' || col === 'numero_orden_compra') {
          return String(valA || '').localeCompare(String(valB || ''), undefined, { numeric: true, sensitivity: 'base' }) * dirMult;
        }
        return String(valA || '').localeCompare(String(valB || ''), undefined, { sensitivity: 'base' }) * dirMult;
      });
    },

    get filteredResumenCount() {
      return this.filteredResumenData.length;
    },

    get totalDashboardPages() {
      return Math.ceil(this.filteredResumenCount / this.dashboardPerPage) || 1;
    },

    get pagedResumenData() {
      const start = (this.dashboardPage - 1) * this.dashboardPerPage;
      return this.filteredResumenData.slice(start, start + this.dashboardPerPage);
    },

    get totalResumenAmount() {
      return this.filteredResumenData.reduce((acc, row) => acc + (parseFloat(row.precio_total) || 0), 0);
    },

    // Filtered & Paged Productos (Insensible a tildes y acentos)
    get filteredProductos() {
      if (!this.searchProductoInput || !this.searchProductoInput.trim()) {
        return this.catalogos.productos;
      }
      const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const term = removeAccents(this.searchProductoInput);
      return this.catalogos.productos.filter(p => 
        p._searchKey ? p._searchKey.includes(term) : (
          removeAccents(`${p.codigo} ${p.descripcion || ''} ${p.renglon || ''}`).includes(term)
        )
      );
    },

    get filteredProductosCount() {
      return this.filteredProductos.length;
    },

    get totalProductoPages() {
      return Math.ceil(this.filteredProductosCount / this.productosPerPage) || 1;
    },

    get pagedProductos() {
      const start = (this.productoPage - 1) * this.productosPerPage;
      return this.filteredProductos.slice(start, start + this.productosPerPage);
    },

    // Filtered & Paged Proveedores
    get filteredProveedores() {
      if (!this.searchProveedorInput || !this.searchProveedorInput.trim()) {
        return this.catalogos.proveedores;
      }
      const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const term = removeAccents(this.searchProveedorInput);
      return this.catalogos.proveedores.filter(pv => 
        pv._searchKey ? pv._searchKey.includes(term) : (
          removeAccents(`${pv.nit} ${pv.nombre_proveedor || ''}`).includes(term)
        )
      );
    },

    get filteredProveedoresCount() {
      return this.filteredProveedores.length;
    },

    get totalProveedorPages() {
      return Math.ceil(this.filteredProveedoresCount / this.proveedoresPerPage) || 1;
    },

    get pagedProveedores() {
      const start = (this.proveedorPage - 1) * this.proveedoresPerPage;
      return this.filteredProveedores.slice(start, start + this.proveedoresPerPage);
    },

    toggleExpandPedido(id) {
      this.expandedPedidoId = this.expandedPedidoId === id ? null : id;
    },

    toggleExpandProducto(id) {
      this.expandedProductoId = this.expandedProductoId === id ? null : id;
    },

    sortPedidosBy(col) {
      if (this.pedidoSortCol === col) {
        this.pedidoSortDir = this.pedidoSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.pedidoSortCol = col;
        this.pedidoSortDir = 'asc';
      }
    },

    // Filtered & Paged Pedidos (Secretaría)
    get filteredPedidosSecretaria() {
      let result = this.pedidosList;

      if (this.searchPedidoSecretariaInput && this.searchPedidoSecretariaInput.trim()) {
        const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const term = removeAccents(this.searchPedidoSecretariaInput);
        result = result.filter(p => 
          p._searchKey ? p._searchKey.includes(term) : (
            removeAccents(`${p.numero_pedido} ${p.codigo || ''} ${p.descripcion_producto || ''}`).includes(term)
          )
        );
      }

      const col = this.pedidoSortCol || 'numero_pedido';
      const dirMult = this.pedidoSortDir === 'asc' ? 1 : -1;

      return [...result].sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        if (col === 'numero_pedido' || col === 'cantidad') {
          return (Number(valA || 0) - Number(valB || 0)) * dirMult;
        }
        if (col === 'codigo') {
          return String(valA || '').localeCompare(String(valB || ''), undefined, { numeric: true, sensitivity: 'base' }) * dirMult;
        }
        return String(valA || '').localeCompare(String(valB || ''), undefined, { sensitivity: 'base' }) * dirMult;
      });
    },

    get filteredPedidosSecretariaCount() {
      return this.filteredPedidosSecretaria.length;
    },

    get totalPedidoSecretariaPages() {
      return Math.ceil(this.filteredPedidosSecretariaCount / this.pedidosSecretariaPerPage) || 1;
    },

    get pagedPedidosSecretaria() {
      const start = (this.pedidoSecretariaPage - 1) * this.pedidosSecretariaPerPage;
      return this.filteredPedidosSecretaria.slice(start, start + this.pedidosSecretariaPerPage);
    },

    sortOrdenesBy(col) {
      if (this.ordenSortCol === col) {
        this.ordenSortDir = this.ordenSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.ordenSortCol = col;
        this.ordenSortDir = 'asc';
      }
    },

    // Filtered & Paged Órdenes de Compra con Ordenamiento por Columna
    get filteredOrdenes() {
      let result = this.ordenesList || [];

      // En Módulo 2 (Entrega de Orden y Expediente), mostrar ÚNICAMENTE los que ya tienen Orden de Compra
      if (this.ejecucionTab === 'entrega') {
        result = result.filter(o => o.numero_orden_compra && String(o.numero_orden_compra).trim() !== '');

        if (this.entregaFiltro === 'sin_entrega_orden') {
          result = result.filter(o => {
            const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
            const isModifiedInSession = this.sessionModifiedKeys && this.sessionModifiedKeys.includes(key);
            return !this.formatDateDMY(o.fecha_entrega_orden) || isModifiedInSession;
          });
        } else if (this.entregaFiltro === 'sin_expediente') {
          result = result.filter(o => {
            const key = String(o.numero_pedido || o.numero_orden_compra || '').trim();
            const isModifiedInSession = this.sessionModifiedKeys && this.sessionModifiedKeys.includes(key);
            return !this.formatDateDMY(o.fecha_entrega_expediente) || isModifiedInSession;
          });
        }
      }

      if (this.searchOrdenInput && String(this.searchOrdenInput).length > 0) {
        const rawStr = String(this.searchOrdenInput);
        const hasTrailingSpace = rawStr.endsWith(' ');
        const trimmed = rawStr.trim();

        if (trimmed) {
          const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          const term = removeAccents(trimmed);

          if (this.ejecucionTab === 'orden') {
            // Búsqueda inteligente en Módulo 1 (Generar Orden de Compra):
            // - Si tiene espacio al final (ej: "1 "), busca coincidencia EXACTA.
            // - Si no tiene espacio (ej: "1"), busca todos los pedidos que INICIEN con ese número.
            result = result.filter(o => {
              const numPedStr = String(o.numero_pedido || '').trim();
              const numOrdenStr = String(o.numero_orden_compra || '').trim();

              if (hasTrailingSpace) {
                return numPedStr === trimmed || numOrdenStr.toLowerCase() === term;
              } else {
                return numPedStr.startsWith(trimmed) || numOrdenStr.toLowerCase().startsWith(term);
              }
            });
          } else {
            // Búsqueda general en Módulo 2 y 3 (contiene texto)
            result = result.filter(o => 
              removeAccents(`${o.numero_orden_compra || ''} ${o.numero_pedido || ''} ${o.descripcion_producto || ''} ${o.cantidad || ''} ${o.nombre_tipo || ''}`).includes(term)
            );
          }
        }
      }

      const col = this.ordenSortCol || 'numero_pedido';
      const dirMult = (this.ordenSortDir || 'asc') === 'asc' ? 1 : -1;

      return [...result].sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        // Mover nulos o vacíos al final siempre
        if (!valA && valB) return 1;
        if (valA && !valB) return -1;
        if (!valA && !valB) return 0;

        if (col === 'numero_pedido' || col === 'cantidad') {
          return (Number(valA || 0) - Number(valB || 0)) * dirMult;
        }

        if (col === 'numero_orden_compra') {
          return String(valA || '').localeCompare(String(valB || ''), undefined, { numeric: true, sensitivity: 'base' }) * dirMult;
        }

        if (col === 'fecha_orden' || col === 'fecha_notificacion' || col === 'fecha_vencimiento' || col === 'fecha_entrega_orden' || col === 'fecha_entrega_expediente' || col === 'fecha_pedido') {
          const dateA = this.formatDateYMD(valA) || '';
          const dateB = this.formatDateYMD(valB) || '';
          return dateA.localeCompare(dateB) * dirMult;
        }

        if (col === 'id_tipo_compra' || col === 'nombre_tipo') {
          const strA = this.getTipoCompraNombre(a.id_tipo_compra) || '';
          const strB = this.getTipoCompraNombre(b.id_tipo_compra) || '';
          return strA.localeCompare(strB, undefined, { sensitivity: 'base' }) * dirMult;
        }

        return String(valA || '').localeCompare(String(valB || ''), undefined, { sensitivity: 'base' }) * dirMult;
      });
    },

    get filteredOrdenesCount() {
      return (this.filteredOrdenes || []).length;
    },

    get totalOrdenPages() {
      return Math.ceil(this.filteredOrdenesCount / (this.ordenPerPage || 25)) || 1;
    },

    get pagedOrdenes() {
      const perPage = this.ordenPerPage || 25;
      const page = this.ordenPage || 1;
      const start = (page - 1) * perPage;
      return (this.filteredOrdenes || []).slice(start, start + perPage);
    },

    // Cargar Órdenes de Compra desde Excel
    async uploadOrdenesExcel(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const fileInput = event.target;

      try {
        if (typeof XLSX === 'undefined') {
          Swal.fire('Error', 'La librería de lectura de Excel no está cargada.', 'error');
          fileInput.value = '';
          return;
        }

        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Swal.fire('Error', 'El archivo de Excel no contiene hojas de trabajo.', 'warning');
          fileInput.value = '';
          return;
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rows || rows.length === 0) {
          Swal.fire('Atención', 'El archivo de Excel está vacío.', 'warning');
          fileInput.value = '';
          return;
        }

        const normalizeStr = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

        const pedHeaders = ['numero_pedido', 'pedido', 'no_pedido', 'num_pedido'];
        const ordenHeaders = ['numero_orden', 'orden', 'no_orden', 'num_orden', 'numero_orden_compra'];

        let startIndex = 0;
        if (rows.length > 0) {
          const firstRow = rows[0].map(cell => normalizeStr(cell));
          const isHeader = pedHeaders.some(h => firstRow.some(c => c.includes(h))) ||
                           ordenHeaders.some(h => firstRow.some(c => c.includes(h)));
          if (isHeader) {
            startIndex = 1;
          }
        }

        const itemsToProcess = [];
        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          // ORDEN SOLICITADO:
          // 1: numero_pedido (Col 0)
          // 2: numero_orden_compra (Col 1)
          // 3: id_tipo_compra (Col 2)
          // 4: fecha_orden (Col 3)
          // 5: fecha_notificacion (Col 4)
          // 6: fecha_vencimiento (Col 5)
          // 7: fecha_entrega_orden (Col 6)
          // 8: fecha_entrega_expediente / fecha_expediente (Col 7)

          const numPedido = String(row[0] || '').trim();
          const numOrden = String(row[1] || '').trim();
          const tipoCompra = String(row[2] || 'BC').trim();

          if (!numPedido && !numOrden) continue;

          itemsToProcess.push({
            numero_pedido: numPedido,
            numero_orden_compra: numOrden,
            id_tipo_compra: tipoCompra,
            fecha_orden: row[3] ? String(row[3]).trim() : null,
            fecha_notificacion: row[4] ? String(row[4]).trim() : null,
            fecha_vencimiento: row[5] ? String(row[5]).trim() : null,
            fecha_entrega_orden: row[6] ? String(row[6]).trim() : null,
            fecha_entrega_expediente: row[7] ? String(row[7]).trim() : null
          });
        }

        if (itemsToProcess.length === 0) {
          Swal.fire('Atención', 'No se encontraron filas válidas en el Excel.', 'warning');
          fileInput.value = '';
          return;
        }

        const res = await fetch('/api/ordenes/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: itemsToProcess })
        }).then(r => r.json());

        if (res.success) {
          Swal.fire({
            title: '¡Carga Completa!',
            text: res.message,
            icon: 'success',
            confirmButtonColor: '#4f46e5'
          });
          await this.loadOrdenes();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error en Carga', res.error, 'error');
        }
      } catch (err) {
        Swal.fire('Error', 'Ocurrió un problema procesando el archivo de Excel.', 'error');
      } finally {
        fileInput.value = '';
      }
    },

    // Filtered, Sorted & Paged Recepciones de Compra
    sortRecepcionesBy(col) {
      if (this.recepcionSortCol === col) {
        this.recepcionSortDir = this.recepcionSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.recepcionSortCol = col;
        this.recepcionSortDir = 'asc';
      }
    },

    get filteredRecepciones() {
      let result = this.recepcionesList || [];
      if (this.searchRecepcionInput && String(this.searchRecepcionInput).trim()) {
        const removeAccents = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const term = removeAccents(this.searchRecepcionInput);
        result = result.filter(r => 
          removeAccents(`${r.numero_orden_compra || ''} ${r.numero_pedido || ''} ${r.descripcion_producto || ''} ${r.cantidad || ''} ${r.nombre_proveedor || ''} ${r.nit || ''} ${r.serie_factura || ''} ${r.numero_factura || ''}`).includes(term)
        );
      }

      const col = this.recepcionSortCol || 'numero_orden_compra';
      const dirMult = this.recepcionSortDir === 'asc' ? 1 : -1;

      return [...result].sort((a, b) => {
        let valA = a[col];
        let valB = b[col];

        if (!valA && valB) return 1;
        if (valA && !valB) return -1;
        if (!valA && !valB) return 0;

        if (col === 'numero_pedido' || col === 'cantidad' || col === 'precio_unitario') {
          return (Number(valA || 0) - Number(valB || 0)) * dirMult;
        }

        return String(valA || '').localeCompare(String(valB || ''), undefined, { numeric: true, sensitivity: 'base' }) * dirMult;
      });
    },

    get filteredRecepcionesCount() {
      return (this.filteredRecepciones || []).length;
    },

    get totalRecepcionPages() {
      return Math.ceil(this.filteredRecepcionesCount / (this.recepcionPerPage || 25)) || 1;
    },

    get pagedRecepciones() {
      const perPage = this.recepcionPerPage || 25;
      const page = this.recepcionPage || 1;
      const start = (page - 1) * perPage;
      return (this.filteredRecepciones || []).slice(start, start + perPage);
    },

    // Cargar Recepciones de Compra desde Excel
    async uploadRecepcionesExcel(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;

      const fileInput = event.target;

      try {
        if (typeof XLSX === 'undefined') {
          Swal.fire('Error', 'La librería de lectura de Excel no está cargada.', 'error');
          fileInput.value = '';
          return;
        }

        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        
        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          Swal.fire('Error', 'El archivo de Excel no contiene hojas de trabajo.', 'warning');
          fileInput.value = '';
          return;
        }

        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rows || rows.length === 0) {
          Swal.fire('Atención', 'El archivo de Excel está vacío.', 'warning');
          fileInput.value = '';
          return;
        }

        const normalizeStr = (str) => !str ? '' : String(str).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

        const ordenHeaders = ['numero_orden', 'orden', 'no_orden', 'num_orden', 'numero_orden_compra'];

        let startIndex = 0;
        if (rows.length > 0) {
          const firstRow = rows[0].map(cell => normalizeStr(cell));
          const isHeader = ordenHeaders.some(h => firstRow.some(c => c.includes(h)));
          if (isHeader) {
            startIndex = 1;
          }
        }

        const itemsToProcess = [];
        for (let i = startIndex; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length === 0) continue;

          // ORDEN SOLICITADO PARA RECEPCIÓN:
          // 1: numero_orden_compra (Col 0)
          // 2: nit / nit_proveedor (Col 1)
          // 3: fecha_ingreso (Col 2)
          // 4: precio_unitario (Col 3)
          // 5: serie_factura (Col 4)
          // 6: numero_factura (Col 5)

          const numOrden = String(row[0] || '').trim();

          if (!numOrden) continue;

          itemsToProcess.push({
            numero_orden_compra: numOrden,
            nit: String(row[1] || 'CF').trim(),
            fecha_ingreso: row[2],
            precio_unitario: row[3],
            serie_factura: String(row[4] || '').trim(),
            numero_factura: String(row[5] || '').trim()
          });
        }

        if (itemsToProcess.length === 0) {
          Swal.fire('Atención', 'No se encontraron registros válidos en el archivo.', 'info');
          fileInput.value = '';
          return;
        }

        Swal.fire({
          title: 'Cargando datos...',
          text: `Procesando ${itemsToProcess.length} recepciones...`,
          allowOutsideClick: false,
          didOpen: () => { Swal.showLoading(); }
        });

        const res = await fetch('/api/recepciones/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: itemsToProcess })
        }).then(r => r.json());

        if (res.success) {
          Swal.fire('Éxito', res.message || `${itemsToProcess.length} recepciones registradas.`, 'success');
          await this.loadRecepciones();
          await this.loadDashboardData();
        } else {
          Swal.fire('Error en Carga', res.error || 'No se pudieron registrar las recepciones.', 'error');
        }

      } catch (err) {
        console.error('Error al procesar archivo Excel de Recepciones:', err);
        Swal.fire('Error', 'Ocurrió un fallo al leer el archivo Excel: ' + err.message, 'error');
      } finally {
        fileInput.value = '';
      }
    }

  };
}
