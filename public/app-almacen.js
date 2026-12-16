// app-almacen.js - Proveedor PWA Completo
const API_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:3000/api'
    : window.location.origin + '/api';

let deferredPrompt;
let isAuthenticated = false;
let authHeaders = {};
let currentRequestId = null;

const loginContainer = document.getElementById('loginContainer');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const breadcrumb = document.getElementById('breadcrumb');
const mainContent = document.getElementById('mainContent');

// ========== LOGIN ==========
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    if (!username || !password) return showError(loginError, 'Ingresa usuario y contraseña');

    try {
        const response = await fetch(`${API_URL}/proveedor/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();
        if (data.success) {
            isAuthenticated = true;
            authHeaders = { username, password };
            loginContainer.style.display = 'none';
            dashboard.style.display = 'block';
            loadHomeView();
            checkConnection();
            startPeriodicUpdates();
        } else {
            showError(loginError, data.error || 'Credenciales incorrectas');
        }
    } catch (error) {
        showError(loginError, 'Error de conexión con el servidor');
    }
});

// ========== LOGOUT ==========
logoutBtn.addEventListener('click', () => {
    isAuthenticated = false;
    authHeaders = {};
    dashboard.style.display = 'none';
    loginContainer.style.display = 'block';
    document.getElementById('loginPassword').value = '';
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = '';
});

// ========== CONEXIÓN ==========
async function checkConnection() {
    if (!isAuthenticated) return;
    const statusElement = document.getElementById('status');
    const statusText = statusElement?.querySelector('span');
    try {
        const response = await fetch(`${API_URL}/status`);
        if (response.ok) {
            statusElement.className = 'status-badge online';
            if (statusText) statusText.textContent = 'Conectado';
            return true;
        }
    } catch(e) {}
    statusElement.className = 'status-badge offline';
    if (statusText) statusText.textContent = 'Desconectado';
    return false;
}

function showError(el, msg) {
    el.textContent = msg;
    el.style.display = 'block';
    setTimeout(() => { el.style.display = 'none'; }, 3500);
}

// ========== BOTÓN ATRÁS ==========
function renderBackButton(targetAction = 'window.loadHomeView()', text = 'Volver') {
    return `<button class="btn-back" onclick="${targetAction}" style="margin-bottom:15px;"><i class="fas fa-arrow-left"></i> ${text}</button>`;
}

// ========== INICIO ==========
function loadHomeView() {
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = `
        <div class="stats-container">
            <div class="stats-grid" id="statsGrid">
                <div class="stat-card"><i class="fas fa-boxes"></i><div class="stat-value" id="totalProducts">0</div><div class="stat-label">Productos</div></div>
                <div class="stat-card"><i class="fas fa-store"></i><div class="stat-value" id="totalStores">0</div><div class="stat-label">Tiendas</div></div>
                <div class="stat-card"><i class="fas fa-clipboard-list"></i><div class="stat-value" id="pendingRequests">0</div><div class="stat-label">Pendientes</div></div>
                <div class="stat-card"><i class="fas fa-exclamation-triangle"></i><div class="stat-value" id="lowStock">0</div><div class="stat-label">Bajo Stock</div></div>
            </div>
        </div>
        <div class="grid-container">
            <div class="grid-card" onclick="window.loadProductCategoriesView()">
                <i class="fas fa-boxes"></i><h3>Productos</h3><p>Gestiona tu catálogo</p>
            </div>
            <div class="grid-card" onclick="window.loadStoresView()">
                <i class="fas fa-store"></i><h3>Tiendas</h3><p>Administra tiendas asociadas</p>
            </div>
            <div class="grid-card" onclick="window.loadRequestsView()">
                <i class="fas fa-clipboard-list"></i><h3>Solicitudes</h3><p>Revisa pedidos de tiendas</p>
                <div class="card-badge" id="requestsBadge">0</div>
            </div>
            <div class="grid-card" onclick="window.loadDirectShipmentView()">
                <i class="fas fa-truck"></i><h3>Envío a Tiendas</h3><p>Enviar productos sin solicitud previa</p>
            </div>
            <div class="grid-card" onclick="window.loadOperationsLogView()">
                <i class="fas fa-history"></i><h3>Registro de Operaciones</h3><p>Historial de envíos y decisiones</p>
            </div>
        </div>
    `;
    loadStatistics();
}
window.loadHomeView = loadHomeView;

// ========== CATEGORÍAS ==========
window.loadProductCategoriesView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Productos</span>`;
    const categorias = [
        { id:'confituras', icon:'fa-cookie-bite', title:'Confituras', desc:'Mermeladas, dulces y conservas' },
        { id:'alimentos', icon:'fa-utensils', title:'Alimentos', desc:'Alimentos básicos y procesados' },
        { id:'utiles', icon:'fa-home', title:'Utiles del Hogar', desc:'Productos para el hogar' },
        { id:'otros', icon:'fa-ellipsis-h', title:'Otros', desc:'Otras categorías' }
    ];
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="grid-container">
            ${categorias.map(c => `
                <div class="grid-card category-card">
                    <i class="fas ${c.icon}"></i>
                    <h3>${c.title}</h3>
                    <p>${c.desc}</p>
                    <div class="card-actions">
                        <button class="card-action-btn" onclick="window.addProductToCategory('${c.id}')"><i class="fas fa-plus"></i> Agregar</button>
                        <button class="card-action-btn" onclick="window.viewAllProducts('${c.id}')"><i class="fas fa-eye"></i> Ver</button>
                        <button class="card-action-btn back" onclick="window.loadHomeView()"><i class="fas fa-arrow-left"></i> Regresar</button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
};

// ========== VER PRODUCTOS ==========
window.viewAllProducts = function(category) {
    const names = { confituras:'Confituras', alimentos:'Alimentos', utiles:'Utiles del Hogar', otros:'Otros', todos:'Todos los Productos' };
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item" onclick="window.loadProductCategoriesView()" style="cursor:pointer;">Productos</span><span class="breadcrumb-item active">${names[category]}</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadProductCategoriesView()', 'Volver a Categorías')}
        <div class="section-header">
            <h2><i class="fas fa-boxes"></i> ${names[category]}</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.addProductToCategory('${category}')" style="width:auto;padding:10px 20px;"><i class="fas fa-plus"></i> Agregar</button>
            </div>
        </div>
        <div class="products-list" id="productsListContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    loadProductsData(category);
};

// ========== TIENDAS ==========
window.loadStoresView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Tiendas</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-store"></i> Tiendas</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.openAddStoreModal()" style="width:auto;padding:10px 20px;"><i class="fas fa-plus"></i> Agregar Tienda</button>
            </div>
        </div>
        <div class="stores-list" id="storesListContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    loadStoresData();
};

// ========== SOLICITUDES ==========
window.loadRequestsView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Solicitudes</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-clipboard-list"></i> Solicitudes</h2>
            <div class="header-actions">
                <select id="filterStatus" onchange="filterRequests()" style="padding:10px;border-radius:6px;border:2px solid #e5e7eb;">
                    <option value="todos">Todas</option>
                    <option value="pendiente">Pendientes</option>
                    <option value="aceptada">Aceptadas</option>
                    <option value="rechazada">Rechazadas</option>
                    <option value="modificada">Modificadas</option>
                </select>
            </div>
        </div>
        <div class="requests-container" id="requestsContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    loadRequestsData();
};

// ========== NUEVO: ENVÍO DIRECTO A TIENDAS ==========
window.loadDirectShipmentView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Envío a Tiendas</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-truck"></i> Envío Directo a Tiendas</h2>
        </div>
        <div class="card" style="background:white;padding:25px;border-radius:12px;box-shadow:0 4px 6px rgba(0,0,0,0.1);">
            <div class="form-group">
                <label><i class="fas fa-store"></i> Seleccionar Tienda Destino</label>
                <select id="shipStoreSelect" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;"><option value="">Cargando tiendas...</option></select>
            </div>
            <div class="form-group">
                <label><i class="fas fa-box"></i> Producto a Enviar</label>
                <select id="shipProductSelect" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;"><option value="">Cargando productos...</option></select>
            </div>
            <div class="form-group">
                <label><i class="fas fa-cubes"></i> Cantidad a Enviar</label>
                <input type="number" id="shipQuantity" min="1" value="1" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
            </div>
            <div class="form-group">
                <label><i class="fas fa-comment"></i> Nota / Explicación (Opcional)</label>
                <textarea id="shipNote" placeholder="Ej: Reposición automática de stock..." style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;min-height:80px;"></textarea>
            </div>
            <button class="btn-primary" onclick="window.submitDirectShipment()" style="background:#10b981;">
                <i class="fas fa-paper-plane"></i> Registrar Envío a Tienda
            </button>
        </div>
    `;
    await populateShipmentSelects();
};

async function populateShipmentSelects() {
    try {
        const [storesRes, productsRes] = await Promise.all([
            fetch(`${API_URL}/proveedor/tiendas`),
            fetch(`${API_URL}/proveedor/productos`)
        ]);
        const stores = await storesRes.json();
        const products = await productsRes.json();

        const storeSelect = document.getElementById('shipStoreSelect');
        const productSelect = document.getElementById('shipProductSelect');
        if (storeSelect) {
            storeSelect.innerHTML = `<option value="">-- Selecciona una tienda --</option>` + stores.map(s => `<option value="${s.id}">${s.storename} (${s.username})</option>`).join('');
        }
        if (productSelect) {
            productSelect.innerHTML = `<option value="">-- Selecciona un producto --</option>` + products.map(p => `<option value="${p.id}">${p.nombre} (Stock: ${p.cantidad} ${p.unidad})</option>`).join('');
        }
    } catch (error) {
        console.error('Error cargando selects de envío:', error);
    }
}

window.submitDirectShipment = async function() {
    const tiendaId = parseInt(document.getElementById('shipStoreSelect').value);
    const productoId = parseInt(document.getElementById('shipProductSelect').value);
    const cantidad = parseInt(document.getElementById('shipQuantity').value);
    const nota = document.getElementById('shipNote').value.trim();

    if (!tiendaId || !productoId || !cantidad || cantidad < 1) {
        return alert('Selecciona tienda, producto y una cantidad válida.');
    }

    try {
        const response = await fetch(`${API_URL}/proveedor/envios-directos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tiendaId, productoId, cantidad, nota })
        });
        const data = await response.json();
        if (data.success) {
            alert(`Envío registrado correctamente a la tienda.`);
            window.loadOperationsLogView();
        } else {
            alert(data.error || 'Error al registrar envío');
        }
    } catch (error) {
        alert('Error de conexión al registrar envío');
    }
};

// ========== NUEVO: REGISTRO DE OPERACIONES ==========
window.loadOperationsLogView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Registro de Operaciones</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-history"></i> Registro de Operaciones</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.loadOperationsLogView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button>
            </div>
        </div>
        <div class="requests-container" id="operationsLogContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando operaciones...</h3></div></div>
    `;
    await loadOperationsLog();
};

async function loadOperationsLog() {
    try {
        const response = await fetch(`${API_URL}/proveedor/registro-operaciones`);
        const logs = await response.json();
        const container = document.getElementById('operationsLogContainer');
        if (!logs || logs.length === 0) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-history"></i><h3>Sin operaciones registradas</h3></div>`;
            return;
        }
        container.innerHTML = `<div class="requests-grid">` + logs.map(log => {
            let icon = 'fa-info-circle', color = '#667eea';
            if (log.tipo === 'envio_directo') { icon = 'fa-truck'; color = '#10b981'; }
            else if (log.tipo === 'solicitud_aceptada') { icon = 'fa-check-circle'; color = '#10b981'; }
            else if (log.tipo === 'solicitud_rechazada') { icon = 'fa-times-circle'; color = '#ef4444'; }
            else if (log.tipo === 'solicitud_modificada') { icon = 'fa-edit'; color = '#3b82f6'; }
            return `
                <div class="request-card" style="border-left-color:${color};">
                    <div class="request-header">
                        <h4><i class="fas ${icon}" style="color:${color};"></i> ${log.titulo}</h4>
                        <span class="request-date">${new Date(log.fecha).toLocaleString()}</span>
                    </div>
                    <p style="margin:10px 0;color:#374151;">${log.descripcion}</p>
                    ${log.detalles ? `<div class="request-comments">${log.detalles}</div>` : ''}
                </div>
            `;
        }).join('') + `</div>`;
    } catch (error) {
        document.getElementById('operationsLogContainer').innerHTML = `<div class="empty-state"><h3>Error cargando registro</h3></div>`;
    }
}

// ========== MODAL DE REVISAR SOLICITUD ==========
window.viewRequestDetails = async function(requestId) {
    currentRequestId = requestId;
    try {
        const response = await fetch(`${API_URL}/proveedor/solicitudes`);
        const requests = await response.json();
        const request = requests.find(r => r.id == requestId);
        if (!request) return alert('Solicitud no encontrada');

        document.getElementById('requestId').textContent = `#${request.id}`;
        document.getElementById('requestStore').textContent = request.tiendaNombre;
        document.getElementById('requestDate').textContent = new Date(request.fecha).toLocaleString();
        const statusEl = document.getElementById('requestStatus');
        statusEl.textContent = request.estado.toUpperCase();
        statusEl.className = `request-status status-${request.estado}`;

        const list = document.getElementById('requestProductsList');
        list.innerHTML = request.productos.map(p => {
            const aprob = request.productosAprobados?.find(pa => pa.productoId == p.id);
            const editable = (request.estado === 'pendiente' || request.estado === 'modificada');
            return `
                <div class="request-product-item" style="padding:12px;border-bottom:1px solid #e5e7eb;">
                    <strong>${p.nombre}</strong>
                    <div style="font-size:13px;color:#6b7280;margin-top:4px;">
                        Precio: $${(p.precio||0).toFixed(2)} / ${p.unidad||'u'} • Solicitado: ${p.cantidad} ${p.unidad||'u'}
                    </div>
                    ${editable ? `
                        <div style="margin-top:8px;">
                            <label style="font-size:13px;font-weight:600;">Cantidad a Aprobar:</label>
                            <input type="number" id="approve-qty-${p.id}" value="${aprob ? aprob.cantidadAprobada : p.cantidad}" min="0" max="${p.cantidad}" style="width:90px;padding:6px;margin-left:6px;border:1px solid #d1d5db;border-radius:6px;">
                        </div>
                    ` : aprob ? `<div style="margin-top:6px;color:#059669;font-size:13px;">Aprobado: <strong>${aprob.cantidadAprobada}</strong> ${p.unidad||'u'}</div>` : ''}
                </div>
            `;
        }).join('');

        document.getElementById('requestComments').value = request.comentarios || '';
        document.getElementById('modifyReasonGroup').style.display = 'none';
        document.getElementById('modifyReason').value = '';

        const actions = document.getElementById('requestActionButtons');
        actions.style.display = (request.estado === 'pendiente' || request.estado === 'modificada') ? 'flex' : 'none';

        document.getElementById('requestDetailsModal').style.display = 'flex';
    } catch (error) {
        alert('Error al cargar los detalles de la solicitud');
    }
};

// ========== ACEPTAR / RECHAZAR / MODIFICAR ==========
window.acceptRequest = async function() {
    if (!currentRequestId) return;
    const requests = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const original = requests.find(r => r.id == currentRequestId);
    if (!original) return alert('Solicitud no encontrada');

    const productosAprobados = [];
    for (const p of original.productos) {
        const input = document.getElementById(`approve-qty-${p.id}`);
        if (input) {
            const cant = parseInt(input.value) || 0;
            if (cant > 0) productosAprobados.push({ productoId: p.id, cantidadSolicitada: p.cantidad, cantidadAprobada: cant });
        }
    }
    if (productosAprobados.length === 0) return alert('Debe aprobar al menos un producto');

    const comentarios = document.getElementById('requestComments').value || 'Solicitud aceptada';
    try {
        const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'aceptada', comentarios, productosAprobados })
        });
        const data = await res.json();
        if (data.success) {
            alert('Solicitud aceptada correctamente');
            document.getElementById('requestDetailsModal').style.display = 'none';
            loadRequestsData();
            loadStatistics();
        } else {
            alert(data.error || 'Error al aceptar');
        }
    } catch (e) { alert('Error de conexión'); }
};

window.rejectRequest = async function() {
    if (!currentRequestId) return;
    const comentarios = document.getElementById('requestComments').value || 'Solicitud rechazada';
    if (!confirm('¿Rechazar esta solicitud?')) return;
    try {
        const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'rechazada', comentarios })
        });
        const data = await res.json();
        if (data.success) {
            alert('Solicitud rechazada');
            document.getElementById('requestDetailsModal').style.display = 'none';
            loadRequestsData();
            loadStatistics();
        }
    } catch (e) { alert('Error de conexión'); }
};

window.showModifyReason = function() {
    const group = document.getElementById('modifyReasonGroup');
    group.style.display = group.style.display === 'none' ? 'block' : 'none';
};

window.modifyRequest = async function() {
    if (!currentRequestId) return;
    const motivo = document.getElementById('modifyReason').value.trim();
    if (!motivo) return alert('Por favor escribe el motivo de la modificación');

    const requests = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const original = requests.find(r => r.id == currentRequestId);
    if (!original) return alert('Solicitud no encontrada');

    const productosAprobados = [];
    let total = 0;
    for (const p of original.productos) {
        const input = document.getElementById(`approve-qty-${p.id}`);
        if (input) {
            const cant = parseInt(input.value) || 0;
            productosAprobados.push({ productoId: p.id, cantidadSolicitada: p.cantidad, cantidadAprobada: cant });
            total += cant;
        }
    }
    if (total === 0) return alert('Debe aprobar alguna cantidad');

    try {
        const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado: 'modificada', comentarios: motivo, productosAprobados })
        });
        const data = await res.json();
        if (data.success) {
            alert('Solicitud modificada con explicación registrada');
            document.getElementById('requestDetailsModal').style.display = 'none';
            loadRequestsData();
            loadStatistics();
        } else {
            alert(data.error || 'Error al modificar');
        }
    } catch (e) { alert('Error de conexión'); }
};

// ========== PRODUCTOS / TIENDAS / SOLICITUDES DATA ==========
window.addProductToCategory = function(category) {
    const names = { confituras:'Confituras', alimentos:'Alimentos', utiles:'Utiles del Hogar', otros:'Otros', todos:'Todos' };
    document.getElementById('productModalTitle').innerHTML = `<i class="fas fa-plus-circle"></i> Nuevo Producto - ${names[category]}`;
    document.getElementById('productCategoria').value = category;
    document.getElementById('productForm').reset();
    document.getElementById('productError').style.display = 'none';
    document.getElementById('addProductModal').style.display = 'flex';
};

window.editProduct = async function(productId) {
    const productos = await (await fetch(`${API_URL}/proveedor/productos`)).json();
    const p = productos.find(x => x.id == productId);
    if (!p) return;
    document.getElementById('editProductModalTitle').innerHTML = `<i class="fas fa-edit"></i> Editar: ${p.nombre}`;
    document.getElementById('editProductId').value = p.id;
    document.getElementById('editNombre').value = p.nombre;
    document.getElementById('editDescripcion').value = p.descripcion || '';
    document.getElementById('editPrecio').value = p.precio;
    document.getElementById('editCantidad').value = p.cantidad;
    document.getElementById('editUnidad').value = p.unidad;
    document.getElementById('editCategoria').value = p.categoria;
    document.getElementById('editProductError').style.display = 'none';
    document.getElementById('editProductModal').style.display = 'flex';
};

window.deleteProduct = async function(id, name) {
    if (!confirm(`¿Eliminar "${name}"?`)) return;
    const res = await fetch(`${API_URL}/proveedor/productos/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
        alert('Producto eliminado');
        loadProductsData('todos');
        loadStatistics();
    }
};

window.openAddStoreModal = function() {
    document.getElementById('storeForm').reset();
    document.getElementById('storeError').style.display = 'none';
    document.getElementById('addStoreModal').style.display = 'flex';
};

window.deleteStore = async function(id, name) {
    if (!confirm(`¿Eliminar tienda "${name}"?`)) return;
    const res = await fetch(`${API_URL}/proveedor/tiendas/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) {
        alert('Tienda eliminada');
        loadStoresData();
        loadStatistics();
    }
};

// ========== CARGA DE DATOS ==========
async function loadStatistics() {
    try {
        const stats = await (await fetch(`${API_URL}/proveedor/estadisticas`)).json();
        if (document.getElementById('totalProducts')) document.getElementById('totalProducts').textContent = stats.totalProductos;
        if (document.getElementById('totalStores')) document.getElementById('totalStores').textContent = stats.totalTiendas;
        if (document.getElementById('pendingRequests')) document.getElementById('pendingRequests').textContent = stats.solicitudesPendientes;
        if (document.getElementById('lowStock')) document.getElementById('lowStock').textContent = stats.productosBajoStock;
        const badge = document.getElementById('requestsBadge');
        if (badge) badge.textContent = stats.solicitudesPendientes;
    } catch(e) {}
}

async function loadProductsData(category = 'todos') {
    const productos = await (await fetch(`${API_URL}/proveedor/productos`)).json();
    const filtrados = category === 'todos' ? productos : productos.filter(p => p.categoria === category);
    displayProductsData(filtrados, category);
}

function displayProductsData(productos, category) {
    const container = document.getElementById('productsListContainer');
    if (!container) return;
    if (!productos || productos.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No hay productos</h3></div>`;
        return;
    }
    const names = { confituras:'Confituras', alimentos:'Alimentos', utiles:'Utiles del Hogar', otros:'Otros' };
    container.innerHTML = productos.map(p => `
        <div class="product-card">
            <div class="product-category">${names[p.categoria] || 'Otros'}</div>
            <div class="product-header">
                <div class="product-name">${p.nombre}</div>
                <div class="product-price">$${(p.precio||0).toFixed(2)}</div>
            </div>
            <div class="product-description">${p.descripcion || ''}</div>
            <div class="product-meta">
                <span><i class="fas fa-cube"></i> ${p.cantidad||0} ${p.unidad||'u'}</span>
            </div>
            <div class="product-actions">
                <button class="btn-small" onclick="window.editProduct(${p.id})"><i class="fas fa-edit"></i> Editar</button>
                <button class="btn-small btn-danger" onclick="window.deleteProduct(${p.id}, '${p.nombre.replace(/'/g,"\\'")}')"><i class="fas fa-trash"></i> Eliminar</button>
            </div>
        </div>
    `).join('');
}

async function loadStoresData() {
    const tiendas = await (await fetch(`${API_URL}/proveedor/tiendas`)).json();
    const container = document.getElementById('storesListContainer');
    if (!tiendas.length) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-store-slash"></i><h3>Sin tiendas</h3></div>`;
        return;
    }
    container.innerHTML = tiendas.map(t => `
        <div class="store-card">
            <div class="store-header">
                <div class="store-name">${t.storename}</div>
                <div class="store-status active">Activa</div>
            </div>
            <div class="store-info"><strong>Usuario:</strong> ${t.username}<br><strong>ID:</strong> ${t.id}</div>
            <div class="store-actions">
                <button class="btn-small btn-danger" onclick="window.deleteStore(${t.id}, '${t.storename}')"><i class="fas fa-trash"></i> Eliminar</button>
            </div>
        </div>
    `).join('');
}

async function loadRequestsData() {
    const solicitudes = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    displayRequestsData(solicitudes);
}

function displayRequestsData(solicitudes) {
    const container = document.getElementById('requestsContainer');
    if (!solicitudes || solicitudes.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-check"></i><h3>Sin solicitudes</h3></div>`;
        return;
    }
    const ordenadas = [...solicitudes].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = ordenadas.map(s => `
        <div class="request-card">
            <div class="request-header">
                <div class="request-info">
                    <h3>Solicitud #${s.id}</h3>
                    <div class="request-meta">
                        <span><i class="fas fa-store"></i> ${s.tiendaNombre}</span>
                        <span><i class="fas fa-calendar"></i> ${new Date(s.fecha).toLocaleString()}</span>
                        <span><i class="fas fa-money-bill-wave"></i> $${(s.total||0).toFixed(2)}</span>
                    </div>
                </div>
                <div class="request-status status-${s.estado}">${s.estado.toUpperCase()}</div>
            </div>
            <div class="request-products">
                ${s.productos.slice(0,3).map(p => `<span class="product-tag">${p.nombre} (${p.cantidad} ${p.unidad||'u'})</span>`).join('')}
            </div>
            <div class="request-actions">
                <button class="btn-small btn-primary" onclick="window.viewRequestDetails(${s.id})">
                    <i class="fas fa-eye"></i> Revisar Solicitud
                </button>
            </div>
        </div>
    `).join('');
}

function filterRequests() {
    const status = document.getElementById('filterStatus').value;
    document.querySelectorAll('.request-card').forEach(card => {
        if (status === 'todos') card.style.display = 'block';
        else card.style.display = card.querySelector('.request-status')?.textContent.toLowerCase().includes(status) ? 'block' : 'none';
    });
}

// ========== FORMULARIOS ==========
document.addEventListener('DOMContentLoaded', () => {
    const storeForm = document.getElementById('storeForm');
    if (storeForm) {
        storeForm.addEventListener('submit', async e => {
            e.preventDefault();
            const storename = document.getElementById('storeName').value;
            const username = document.getElementById('storeUsername').value;
            const password = document.getElementById('storePassword').value;
            const confirm = document.getElementById('storeConfirmPassword').value;
            if (password !== confirm) {
                const err = document.getElementById('storeError');
                err.textContent = 'Las contraseñas no coinciden';
                err.style.display = 'block';
                return;
            }
            const res = await fetch(`${API_URL}/proveedor/tiendas`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ storename, username, password })
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById('addStoreModal').style.display = 'none';
                loadStoresData();
                loadStatistics();
                alert('Tienda creada');
            } else {
                const err = document.getElementById('storeError');
                err.textContent = data.error || 'Error';
                err.style.display = 'block';
            }
        });
    }

    const productForm = document.getElementById('productForm');
    if (productForm) {
        productForm.addEventListener('submit', async e => {
            e.preventDefault();
            const producto = {
                nombre: document.getElementById('nombre').value,
                descripcion: document.getElementById('descripcion').value,
                precio: parseFloat(document.getElementById('precio').value),
                cantidad: parseInt(document.getElementById('cantidad').value),
                unidad: document.getElementById('unidad').value,
                categoria: document.getElementById('productCategoria').value
            };
            const res = await fetch(`${API_URL}/proveedor/productos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(producto)
            });
            if (res.ok) {
                document.getElementById('addProductModal').style.display = 'none';
                loadProductsData(producto.categoria);
                loadStatistics();
                alert('Producto agregado');
            }
        });
    }

    const editProductForm = document.getElementById('editProductForm');
    if (editProductForm) {
        editProductForm.addEventListener('submit', async e => {
            e.preventDefault();
            const id = document.getElementById('editProductId').value;
            const producto = {
                nombre: document.getElementById('editNombre').value,
                descripcion: document.getElementById('editDescripcion').value,
                precio: parseFloat(document.getElementById('editPrecio').value),
                cantidad: parseInt(document.getElementById('editCantidad').value),
                unidad: document.getElementById('editUnidad').value,
                categoria: document.getElementById('editCategoria').value
            };
            const res = await fetch(`${API_URL}/proveedor/productos/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(producto)
            });
            const data = await res.json();
            if (data.success) {
                document.getElementById('editProductModal').style.display = 'none';
                loadProductsData('todos');
                loadStatistics();
                alert('Producto actualizado');
            }
        });
    }

    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
        });
    });

    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', e => {
            if (e.target === modal) modal.style.display = 'none';
        });
    });
});

// ========== PERIÓDICO Y PWA ==========
function startPeriodicUpdates() {
    setInterval(() => {
        if (!isAuthenticated) return;
        checkConnection();
        loadStatistics();
    }, 30000);
}

window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.getElementById('installBtn');
    if (btn) {
        btn.style.display = 'block';
        btn.addEventListener('click', () => {
            btn.style.display = 'none';
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(() => deferredPrompt = null);
        });
    }
});

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}
