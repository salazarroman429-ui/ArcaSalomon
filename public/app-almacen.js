const API_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:3000/api' : window.location.origin + '/api';

let deferredPrompt, isAuthenticated = false, authHeaders = {}, currentRequestId = null;
let categorias = [], allProducts = [], allStores = [];
let reenvioData = null; // Datos precargados al reenviar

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
        const r = await fetch(`${API_URL}/proveedor/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
        const data = await r.json();
        if (data.success) {
            isAuthenticated = true; authHeaders = { username, password };
            loginContainer.style.display = 'none'; dashboard.style.display = 'block';
            await loadCategories(); loadHomeView(); checkConnection(); startPeriodicUpdates();
        } else showError(loginError, data.error || 'Credenciales incorrectas');
    } catch (e) { showError(loginError, 'Error de conexión'); }
});

logoutBtn.addEventListener('click', () => {
    isAuthenticated = false; authHeaders = {};
    dashboard.style.display = 'none'; loginContainer.style.display = 'block';
    document.getElementById('loginPassword').value = '';
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = '';
});

async function loadCategories() {
    try { categorias = await (await fetch(`${API_URL}/proveedor/categorias`)).json(); } catch(e) { categorias = []; }
}

async function checkConnection() {
    if (!isAuthenticated) return;
    const statusElement = document.getElementById('status'), statusText = statusElement?.querySelector('span');
    try {
        const r = await fetch(`${API_URL}/status`);
        if (r.ok) { statusElement.className = 'status-badge online'; if (statusText) statusText.textContent = 'Conectado'; return true; }
    } catch(e) {}
    statusElement.className = 'status-badge offline'; if (statusText) statusText.textContent = 'Desconectado'; return false;
}

function showError(el, msg) { el.textContent = msg; el.style.display = 'block'; setTimeout(() => el.style.display = 'none', 3500); }
function renderBackButton(targetAction = 'window.loadHomeView()', text = 'Volver') { return `<button class="btn-back" onclick="${targetAction}"><i class="fas fa-arrow-left"></i> ${text}</button>`; }
function getCategoryName(id) { const c = categorias.find(x => x.id === id); return c ? c.nombre : 'Otros'; }
function getCategoryIcon(id) { const c = categorias.find(x => x.id === id); return c ? c.icono : 'fa-box'; }

// ========== INICIO ==========
function loadHomeView() {
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = `
        <div class="stats-container"><div class="stats-grid" id="statsGrid">
            <div class="stat-card"><i class="fas fa-boxes"></i><div class="stat-value" id="totalProducts">0</div><div class="stat-label">Productos</div></div>
            <div class="stat-card"><i class="fas fa-store"></i><div class="stat-value" id="totalStores">0</div><div class="stat-label">Tiendas</div></div>
            <div class="stat-card"><i class="fas fa-clipboard-list"></i><div class="stat-value" id="pendingRequests">0</div><div class="stat-label">Pendientes</div></div>
            <div class="stat-card"><i class="fas fa-exclamation-triangle"></i><div class="stat-value" id="lowStock">0</div><div class="stat-label">Bajo Stock</div></div>
        </div></div>
        <div class="grid-container">
            <div class="grid-card" onclick="window.loadProductCategoriesView()"><i class="fas fa-boxes"></i><h3>Productos</h3><p>Gestiona tu catálogo</p></div>
            <div class="grid-card" onclick="window.loadStoresView()"><i class="fas fa-store"></i><h3>Tiendas</h3><p>Administra tiendas</p></div>
            <div class="grid-card" onclick="window.loadRequestsView()"><i class="fas fa-clipboard-list"></i><h3>Solicitudes</h3><p>Revisa pedidos</p><div class="card-badge" id="requestsBadge">0</div></div>
            <div class="grid-card" onclick="window.loadDirectShipmentView()"><i class="fas fa-truck"></i><h3>Envío Directo</h3><p>Envíos múltiples</p></div>
            <div class="grid-card" onclick="window.loadOperationsLogView()"><i class="fas fa-history"></i><h3>Registro</h3><p>Historial</p></div>
            <div class="grid-card" onclick="window.loadInformesView()"><i class="fas fa-file-alt"></i><h3>Informes</h3><p>Recibidos de tiendas</p></div>
            <div class="grid-card" onclick="window.loadEstadoView()"><i class="fas fa-chart-line"></i><h3>Estado</h3><p>Control financiero</p></div>
        </div>`;
    loadStatistics();
}
window.loadHomeView = loadHomeView;

// ========== CATEGORÍAS ==========
window.loadProductCategoriesView = async function() {
    await loadCategories();
    // Ordenar: Todos primero, Otros al final, resto alfabético
    const catsSinOtros = categorias.filter(c => c.id !== 'otros' && c.id !== 'todos').sort((a,b) => a.nombre.localeCompare(b.nombre));
    const otros = categorias.find(c => c.id === 'otros');

    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Productos</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-layer-group"></i> Categorías</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.openAddCategoryModal()" style="width:auto;padding:10px 20px;"><i class="fas fa-plus"></i> Nueva Categoría</button></div>
        </div>
        <div class="form-group"><input type="text" id="catSearch" placeholder="Buscar categoría..." oninput="window.filterCategoryCards()"></div>
        <div class="grid-container" id="categoriesGrid">
            <div class="grid-card category-card" data-cat="todos" onclick="window.viewAllProducts('todos')">
                <i class="fas fa-globe"></i><h3>Todos</h3><p>Ver todos los productos</p>
            </div>
            ${catsSinOtros.map(c => `
                <div class="grid-card category-card" data-cat="${c.nombre.toLowerCase()}">
                    <i class="fas ${c.icono || 'fa-tag'}"></i><h3>${c.nombre}</h3><p>Ver productos</p>
                    <div class="card-actions">
                        <button class="card-action-btn" onclick="window.addProductToCategory('${c.id}')">Agregar</button>
                        <button class="card-action-btn" onclick="window.viewAllProducts('${c.id}')">Ver</button>
                        <button class="card-action-btn back" onclick="window.deleteCategory('${c.id}','${c.nombre}')" style="background:#ef4444;">Eliminar</button>
                    </div>
                </div>`).join('')}
            ${otros ? `
                <div class="grid-card category-card" data-cat="${otros.nombre.toLowerCase()}">
                    <i class="fas ${otros.icono || 'fa-box'}"></i><h3>${otros.nombre}</h3><p>Ver productos</p>
                    <div class="card-actions">
                        <button class="card-action-btn" onclick="window.addProductToCategory('${otros.id}')">Agregar</button>
                        <button class="card-action-btn" onclick="window.viewAllProducts('${otros.id}')">Ver</button>
                    </div>
                </div>` : ''}
        </div>
    `;
};

window.filterCategoryCards = function() {
    const term = (document.getElementById('catSearch')?.value || '').toLowerCase().trim();
    document.querySelectorAll('#categoriesGrid .grid-card').forEach(card => {
        const name = card.getAttribute('data-cat') || '';
        card.style.display = term === '' || name.includes(term) ? 'flex' : 'none';
    });
};

window.openAddCategoryModal = function() {
    document.getElementById('categoryForm').reset();
    document.getElementById('categoryError').style.display = 'none';
    document.getElementById('addCategoryModal').style.display = 'flex';
};

window.deleteCategory = async function(id, nombre) {
    if (!confirm(`¿Eliminar categoría "${nombre}"?`)) return;
    try {
        const r = await fetch(`${API_URL}/proveedor/categorias/${id}`, { method: 'DELETE' });
        const data = await r.json();
        if (data.success) { await loadCategories(); window.loadProductCategoriesView(); alert('Eliminada'); }
        else alert(data.error || 'Error');
    } catch(e) { alert('Error'); }
};

// ========== VER PRODUCTOS ==========
window.viewAllProducts = async function(category) {
    const catName = category === 'todos' ? 'Todos' : getCategoryName(category);
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item" onclick="window.loadProductCategoriesView()" style="cursor:pointer;">Productos</span><span class="breadcrumb-item active">${catName}</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadProductCategoriesView()', 'Volver a Categorías')}
        <div class="section-header"><h2><i class="fas fa-boxes"></i> ${catName}</h2>
            <div class="header-actions">${category !== 'todos' ? `<button class="btn-primary" onclick="window.addProductToCategory('${category}')" style="width:auto;padding:10px 20px;"><i class="fas fa-plus"></i> Agregar</button>` : ''}</div>
        </div>
        ${category === 'todos' ? `<div class="form-group"><input type="text" id="prodSearch" placeholder="Buscar por nombre..." oninput="window.filterProductList()"></div>` : ''}
        <div class="products-list" id="productsListContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadProductsData(category);
};

window.filterProductList = function() {
    const term = (document.getElementById('prodSearch')?.value || '').toLowerCase().trim();
    document.querySelectorAll('#productsListContainer .product-card').forEach(card => {
        const name = (card.getAttribute('data-name') || '').toLowerCase();
        card.style.display = term === '' || name.includes(term) ? 'flex' : 'none';
    });
};

// ========== TIENDAS ==========
window.loadStoresView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Tiendas</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-store"></i> Tiendas</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.openAddStoreModal()" style="width:auto;padding:10px 20px;"><i class="fas fa-plus"></i> Agregar Tienda</button></div>
        </div>
        <div class="stores-list" id="storesListContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    loadStoresData();
};

window.editStore = async function(id) {
    const stores = await (await fetch(`${API_URL}/proveedor/tiendas`)).json();
    const t = stores.find(x => x.id === id);
    if (!t) return;
    document.getElementById('editStoreId').value = t.id;
    document.getElementById('editStoreName').value = t.storename;
    document.getElementById('editStoreUsername').value = t.username;
    document.getElementById('editStorePassword').value = '';
    document.getElementById('editStoreActiva').checked = t.activa;
    document.getElementById('editStoreDeuda').value = t.deuda || 0;
    document.getElementById('editStoreError').style.display = 'none';
    document.getElementById('editStoreModal').style.display = 'flex';
};

// ========== SOLICITUDES ==========
window.loadRequestsView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Solicitudes</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-clipboard-list"></i> Solicitudes</h2>
            <div class="header-actions"><select id="filterStatus" onchange="filterRequests()" style="padding:10px;border-radius:6px;border:2px solid #e5e7eb;">
                <option value="todos">Todas</option><option value="pendiente">Pendientes</option>
                <option value="aceptada">Aceptadas</option><option value="rechazada">Rechazadas</option>
                <option value="modificada">Modificadas</option>
            </select></div>
        </div>
        <div class="requests-container" id="requestsContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    loadRequestsData();
};

// ========== ENVÍO DIRECTO ==========
window.loadDirectShipmentView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Envío Directo</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-truck"></i> Envío Directo</h2></div>
        <div class="card-panel">
            <div class="form-group"><label>Tienda(s) Destino</label><div id="shipStoresList"></div></div>
            <div class="form-group"><label>Producto(s) a Enviar</label><div id="shipProductsList"></div></div>
            <div class="form-group"><label>Nota</label><textarea id="shipNote" placeholder="Opcional"></textarea></div>
            <button class="btn-primary" onclick="window.submitDirectShipment()" style="background:#10b981;"><i class="fas fa-paper-plane"></i> Registrar Envío</button>
        </div>
        <div id="directShipHistory" style="margin-top:30px;"></div>
    `;
    await populateDirectShipmentData(reenvioData);
    renderDirectShipHistory();
    reenvioData = null;
};

async function populateDirectShipmentData(prefill = null) {
    const [storesRes, productsRes] = await Promise.all([fetch(`${API_URL}/proveedor/tiendas`), fetch(`${API_URL}/proveedor/productos`)]);
    allStores = await storesRes.json();
    allProducts = await productsRes.json();
    const storesDiv = document.getElementById('shipStoresList');
    if (storesDiv) storesDiv.innerHTML = allStores.map(s => {
        const checked = prefill && prefill.tiendaId === s.id ? 'checked' : '';
        return `<label class="check-item"><input type="checkbox" class="ship-store-cb" value="${s.id}" ${checked}> ${s.storename}</label>`;
    }).join('');
    const productsDiv = document.getElementById('shipProductsList');
    if (productsDiv) productsDiv.innerHTML = allProducts.map(p => {
        const pref = prefill ? prefill.productos.find(x => x.productoId === p.id) : null;
        const checked = pref ? 'checked' : '';
        const qty = pref ? pref.cantidad : 1;
        return `
            <div class="ship-product-row">
                <input type="checkbox" class="ship-product-cb" value="${p.id}" ${checked} onchange="window.toggleShipQty('${p.id}')">
                <span style="flex:1;">${p.nombre} (Stock: ${p.cantidad})</span>
                <div class="qty-control" id="ship-qty-ctrl-${p.id}" style="display:${pref ? 'flex' : 'none'};">
                    <button class="qty-btn" onclick="window.changeShipQty('${p.id}',-1)">-</button>
                    <input type="number" id="ship-qty-${p.id}" value="${qty}" min="1" max="${p.cantidad}">
                    <button class="qty-btn" onclick="window.changeShipQty('${p.id}',1)">+</button>
                </div>
            </div>`;
    }).join('');
    if (prefill && document.getElementById('shipNote')) document.getElementById('shipNote').value = prefill.nota || '';
}

window.toggleShipQty = function(pid) {
    const cb = document.querySelector(`.ship-product-cb[value="${pid}"]`);
    const ctrl = document.getElementById(`ship-qty-ctrl-${pid}`);
    if (ctrl) ctrl.style.display = cb?.checked ? 'flex' : 'none';
};
window.changeShipQty = function(pid, delta) {
    const input = document.getElementById(`ship-qty-${pid}`);
    if (!input) return;
    let val = parseInt(input.value) || 1;
    val += delta; if (val < 1) val = 1;
    const max = parseInt(input.max) || 9999;
    if (val > max) val = max;
    input.value = val;
};

window.submitDirectShipment = async function() {
    const selectedStores = Array.from(document.querySelectorAll('.ship-store-cb:checked')).map(cb => cb.value);
    if (selectedStores.length === 0) return alert('Selecciona al menos una tienda');
    const selectedProducts = [];
    document.querySelectorAll('.ship-product-cb:checked').forEach(cb => {
        const pid = cb.value;
        const qty = parseInt(document.getElementById(`ship-qty-${pid}`)?.value) || 0;
        if (qty > 0) selectedProducts.push({ productoId: parseInt(pid), cantidad: qty });
    });
    if (selectedProducts.length === 0) return alert('Selecciona al menos un producto');
    const nota = document.getElementById('shipNote').value.trim();
    const envios = selectedStores.map(tiendaId => ({ tiendaId: parseInt(tiendaId), productos: selectedProducts, nota }));
    try {
        const r = await fetch(`${API_URL}/proveedor/envios-directos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ envios }) });
        const data = await r.json();
        if (data.success) { alert(`Envíos: ${data.solicitudes.length}`); window.loadDirectShipmentView(); }
        else alert(data.error || 'Error');
    } catch(e) { alert('Error de conexión'); }
};

function renderDirectShipHistory() {
    const container = document.getElementById('directShipHistory');
    if (!container) return;
    fetch(`${API_URL}/proveedor/solicitudes`).then(r => r.json()).then(sols => {
        const envios = sols.filter(s => s.tipo === 'envio_directo').sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
        if (envios.length === 0) { container.innerHTML = ''; return; }
        container.innerHTML = `<h3>Envíos anteriores</h3><div class="requests-grid">` + envios.map(e => `
            <div class="request-card" style="border-left-color:#10b981;">
                <div class="request-header"><h4>Envío #${e.id}</h4><span>${new Date(e.fecha).toLocaleString()}</span></div>
                <div>${e.tiendaNombre} - ${e.productos.map(p => `${p.nombre} (${p.cantidad})`).join(', ')}</div>
                <div class="request-actions">
                    <button class="btn-small btn-primary" onclick="window.reenviarEnvio(${e.id})"><i class="fas fa-redo"></i> Reenviar</button>
                </div>
            </div>`).join('') + '</div>';
    });
}

window.reenviarEnvio = async function(id) {
    const sols = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const sol = sols.find(s => s.id === id);
    if (!sol) return;
    // Precargar y abrir vista de envío directo para editar
    reenvioData = {
        tiendaId: sol.tiendaId,
        productos: sol.productos.map(p => ({ productoId: p.id, cantidad: p.cantidad })),
        nota: sol.comentarios || ''
    };
    window.loadDirectShipmentView();
};

// ========== INFORMES (RECIBIDOS) ==========
window.loadInformesView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Informes</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-file-alt"></i> Informes de Tiendas</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.loadInformesView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button></div>
        </div>
        <div class="requests-container" id="informesContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadInformes();
};

async function loadInformes() {
    const reports = await (await fetch(`${API_URL}/proveedor/informes`)).json();
    const container = document.getElementById('informesContainer');
    if (!reports || reports.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-file-alt"></i><h3>Sin informes</h3></div>`; return; }
    container.innerHTML = `<div class="requests-grid">` + reports.map(r => {
        const totalVend = (r.productosVendidos || []).reduce((s, p) => s + (p.cantidad || 0), 0);
        const totalRec = (r.productosVendidos || []).reduce((s, p) => s + ((p.precioVenta || 0) * (p.cantidad || 0)), 0);
        return `
            <div class="request-card" style="border-left-color:#667eea;">
                <div class="request-header">
                    <div><h4>Informe #${r.id} - ${r.tiendaNombre}</h4>
                        <div class="request-meta"><span><i class="fas fa-calendar"></i> ${new Date(r.fechaEnvio).toLocaleString()}</span><span>Período: ${r.periodo || 'Día'}</span></div>
                    </div>
                </div>
                <div><strong>Vendidos:</strong> ${totalVend} unidades • <strong>Recaudado:</strong> $${totalRec.toFixed(2)}</div>
                <div class="request-actions">
                    <button class="btn-small btn-primary" onclick="window.viewReportDetails(${r.id})"><i class="fas fa-eye"></i> Ver detalles</button>
                    <button class="btn-small btn-danger" onclick="window.deleteReport(${r.id})"><i class="fas fa-trash"></i> Eliminar</button>
                </div>
            </div>`;
    }).join('') + '</div>';
}

window.viewReportDetails = async function(id) {
    const reports = await (await fetch(`${API_URL}/proveedor/informes`)).json();
    const r = reports.find(x => x.id === id);
    if (!r) return;
    const vendidos = r.productosVendidos || [];
    const restantes = r.productosRestantes || [];
    let html = `
        <div style="margin-bottom:12px;">
            <strong>Tienda:</strong> ${r.tiendaNombre}<br>
            <strong>Fecha envío:</strong> ${new Date(r.fechaEnvio).toLocaleString()}<br>
            <strong>Período:</strong> ${r.periodo || 'Día'} (${r.fechaInicio || ''} - ${r.fechaFin || ''})
        </div>
        <h4>Productos vendidos</h4>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:15px;">
            <thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cant</th><th>P. Tienda</th><th>P. Venta</th><th>Margen</th><th>Subtotal</th></tr></thead>
            <tbody>
            ${vendidos.map(p => `
                <tr style="border-bottom:1px solid #e5e7eb;">
                    <td>${p.nombre}</td><td>${p.cantidad}</td>
                    <td>$${(p.precioTienda||0).toFixed(2)}</td>
                    <td>$${(p.precioVenta||0).toFixed(2)}</td>
                    <td>$${((p.precioVenta||0)-(p.precioTienda||0)).toFixed(2)}</td>
                    <td>$${((p.precioVenta||0)*(p.cantidad||0)).toFixed(2)}</td>
                </tr>`).join('')}
            </tbody>
        </table>
        <h4>Productos restantes</h4>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:15px;">
            <thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cantidad restante</th></tr></thead>
            <tbody>${restantes.map(p => `<tr style="border-bottom:1px solid #e5e7eb;"><td>${p.nombre}</td><td>${p.cantidad}</td></tr>`).join('')}</tbody>
        </table>
        ${r.notas ? `<div><strong>Notas:</strong> ${r.notas}</div>` : ''}
    `;
    document.getElementById('reportDetailContent').innerHTML = html;
    document.getElementById('reportDetailModal').style.display = 'flex';
};

window.deleteReport = async function(id) {
    if (!confirm('¿Eliminar informe?')) return;
    const r = await fetch(`${API_URL}/proveedor/informes/${id}`, { method: 'DELETE' });
    const data = await r.json();
    if (data.success) window.loadInformesView();
};

// ========== ESTADO FINANCIERO ==========
window.loadEstadoView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Estado</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-chart-line"></i> Estado Financiero</h2>
            <div class="header-actions">
                <select id="estadoPeriodo" onchange="window.applyEstadoPeriodo()" style="padding:10px;border-radius:6px;border:2px solid #e5e7eb;">
                    <option value="todo">Todo</option>
                    <option value="dia">Hoy</option>
                    <option value="semana">Última semana</option>
                    <option value="mes">Último mes</option>
                    <option value="anio">Último año</option>
                    <option value="rango">Rango personalizado</option>
                </select>
                <input type="date" id="estadoDesde" style="display:none;padding:8px;border-radius:6px;border:2px solid #e5e7eb;">
                <input type="date" id="estadoHasta" style="display:none;padding:8px;border-radius:6px;border:2px solid #e5e7eb;">
                <button class="btn-primary" onclick="window.exportarEstadoCSV()" style="width:auto;padding:10px 16px;background:#6366f1;"><i class="fas fa-file-csv"></i> CSV</button>
                <button class="btn-primary" onclick="window.exportarEstadoPDF()" style="width:auto;padding:10px 16px;background:#ef4444;"><i class="fas fa-file-pdf"></i> PDF</button>
            </div>
        </div>
        <div id="estadoContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Calculando...</h3></div></div>
    `;
    await loadEstadoData();
};

window.applyEstadoPeriodo = function() {
    const p = document.getElementById('estadoPeriodo').value;
    const d = document.getElementById('estadoDesde'), h = document.getElementById('estadoHasta');
    if (p === 'rango') { d.style.display = 'inline-block'; h.style.display = 'inline-block'; }
    else { d.style.display = 'none'; h.style.display = 'none'; }
    loadEstadoData();
};

async function loadEstadoData() {
    const periodo = document.getElementById('estadoPeriodo')?.value || 'todo';
    let query = '';
    const now = new Date();
    if (periodo === 'dia') { query = `?desde=${now.toISOString().split('T')[0]}&hasta=${now.toISOString().split('T')[0]}`; }
    else if (periodo === 'semana') { const d = new Date(now.getTime() - 7*86400000); query = `?desde=${d.toISOString().split('T')[0]}&hasta=${now.toISOString().split('T')[0]}`; }
    else if (periodo === 'mes') { const d = new Date(now.getTime() - 30*86400000); query = `?desde=${d.toISOString().split('T')[0]}&hasta=${now.toISOString().split('T')[0]}`; }
    else if (periodo === 'anio') { const d = new Date(now.getTime() - 365*86400000); query = `?desde=${d.toISOString().split('T')[0]}&hasta=${now.toISOString().split('T')[0]}`; }
    else if (periodo === 'rango') {
        const desde = document.getElementById('estadoDesde').value;
        const hasta = document.getElementById('estadoHasta').value;
        if (desde && hasta) query = `?desde=${desde}&hasta=${hasta}`;
    }

    const data = await (await fetch(`${API_URL}/proveedor/estado${query}`)).json();
    renderEstado(data);
}

function renderEstado(d) {
    const container = document.getElementById('estadoContainer');
    if (!container) return;

    let colorSemaforo = d.semaforo === 'verde' ? '#10b981' : d.semaforo === 'amarillo' ? '#f59e0b' : '#ef4444';

    container.innerHTML = `
        <div class="semaforo-card" style="border-left:8px solid ${colorSemaforo};">
            <div style="display:flex;align-items:center;gap:12px;">
                <div style="width:24px;height:24px;border-radius:50%;background:${colorSemaforo};"></div>
                <div><strong>Semáforo Financiero:</strong> ${d.semaforo.toUpperCase()}</div>
            </div>
        </div>

        <div class="stats-grid" style="margin-top:15px;">
            <div class="stat-card"><i class="fas fa-coins"></i><div class="stat-value">$${d.inversionTotal.toFixed(2)}</div><div class="stat-label">Inversión</div></div>
            <div class="stat-card"><i class="fas fa-hand-holding-usd"></i><div class="stat-value">$${d.ingresosProveedor.toFixed(2)}</div><div class="stat-label">Ingresos Proveedor</div></div>
            <div class="stat-card"><i class="fas fa-cash-register"></i><div class="stat-value">$${d.recaudacionTiendas.toFixed(2)}</div><div class="stat-label">Recaudación Tiendas</div></div>
            <div class="stat-card"><i class="fas fa-chart-pie"></i><div class="stat-value">$${d.gananciaNeta.toFixed(2)}</div><div class="stat-label">Ganancia Neta</div></div>
            <div class="stat-card"><i class="fas fa-percentage"></i><div class="stat-value">${d.roi.toFixed(1)}%</div><div class="stat-label">ROI</div></div>
            <div class="stat-card"><i class="fas fa-balance-scale"></i><div class="stat-value">$${d.puntoEquilibrio.toFixed(2)}</div><div class="stat-label">Punto Equilibrio</div></div>
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Inventario</h3>
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-value">${d.totalVendidos}</div><div class="stat-label">Vendidos</div></div>
                <div class="stat-card"><div class="stat-value">${d.totalEnAlmacen}</div><div class="stat-label">En Almacén</div></div>
                <div class="stat-card"><div class="stat-value">${d.totalEnTiendas}</div><div class="stat-label">En Tiendas</div></div>
                <div class="stat-card"><div class="stat-value">$${d.valorInventarioCosto.toFixed(2)}</div><div class="stat-label">Valor a Costo</div></div>
                <div class="stat-card"><div class="stat-value">$${d.valorInventarioTienda.toFixed(2)}</div><div class="stat-label">Valor a Tienda</div></div>
                <div class="stat-card"><div class="stat-value">$${d.costoOportunidad.toFixed(2)}</div><div class="stat-label">Costo Oportunidad</div></div>
            </div>
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Ranking Tiendas</h3>
            ${d.rankingTiendas.length === 0 || d.rankingTiendas.every(t => t.unidades === 0) ? '<p>Aún no hay ventas registradas.</p>' :
                `<table class="data-table"><thead><tr><th>Tienda</th><th>Unidades</th><th>Recaudado</th><th>Deuda</th></tr></thead><tbody>
                ${d.rankingTiendas.map(t => `<tr><td>${t.storename}</td><td>${t.unidades}</td><td>$${t.recaudado.toFixed(2)}</td><td>$${t.deuda.toFixed(2)}</td></tr>`).join('')}
                </tbody></table>`}
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Top Productos (General)</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;">
                <div><strong>Más vendidos</strong><ul>${d.topGeneral.slice(0,5).map(p=>`<li>${p.nombre}: ${p.cantidad}</li>`).join('') || '<li>Ninguno</li>'}</ul></div>
                <div><strong>Menos vendidos</strong><ul>${d.topGeneral.slice(-5).reverse().map(p=>`<li>${p.nombre}: ${p.cantidad}</li>`).join('') || '<li>Ninguno</li>'}</ul></div>
            </div>
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Productos sin vender (>7 días)</h3>
            <ul>${d.sinVender.map(p=>`<li>${p.nombre} - ${p.diasSinVenta} días sin venta (stock: ${p.stock})</li>`).join('') || '<li>Ninguno</li>'}</ul>
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Cuentas por Cobrar</h3>
            ${d.cuentasPorCobrar.length === 0 ? '<p>Sin deudas pendientes.</p>' :
                `<ul>${d.cuentasPorCobrar.map(c=>`<li>${c.storename}: $${c.deuda.toFixed(2)}</li>`).join('')}</ul>`}
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Alertas de Stock</h3>
            <ul>${d.alertasStock.filter(a=>a.estado!=='ok').map(a=>`<li>${a.nombre} - ${a.estado.toUpperCase()} (${a.cantidad})</li>`).join('') || '<li>Sin alertas</li>'}</ul>
        </div>

        <div class="card-panel" style="margin-top:20px;">
            <h3>Proyección y Simulación</h3>
            <p><strong>Proyección 7 días:</strong> ${d.proyeccion7Dias.toFixed(1)} unidades</p>
            <div style="margin-top:10px;">
                <label>Simular cambio de precio tienda (%): <input type="range" id="simPrice" min="-50" max="50" value="0" oninput="window.updateSimulation()"></label>
                <span id="simPriceVal">0%</span>
                <div id="simResult" style="margin-top:8px;"></div>
            </div>
        </div>
    `;

    window._estadoData = d;
    window.updateSimulation = function() {
        const pct = parseFloat(document.getElementById('simPrice').value);
        document.getElementById('simPriceVal').textContent = pct + '%';
        const factor = 1 + pct/100;
        const nuevaGanancia = d.ingresosProveedor * factor - d.costoVendido;
        const nuevoPunto = Math.max(0, d.inversionTotal - d.ingresosProveedor * factor);
        document.getElementById('simResult').innerHTML = `<p>Ganancia neta estimada: <strong>$${nuevaGanancia.toFixed(2)}</strong> | Punto equilibrio: <strong>$${nuevoPunto.toFixed(2)}</strong></p>`;
    };
}

window.exportarEstadoCSV = function() {
    const d = window._estadoData;
    if (!d) return alert('Sin datos');
    let csv = 'Métrica,Valor\n';
    csv += `Inversión,${d.inversionTotal}\nIngresos Proveedor,${d.ingresosProveedor}\nRecaudación Tiendas,${d.recaudacionTiendas}\nGanancia Neta,${d.gananciaNeta}\nROI,${d.roi}\nVendidos,${d.totalVendidos}\nEn Almacén,${d.totalEnAlmacen}\nEn Tiendas,${d.totalEnTiendas}\n`;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'estado.csv'; a.click();
    URL.revokeObjectURL(url);
};

window.exportarEstadoPDF = function() {
    window.print();
};

// ========== REGISTRO OPERACIONES ==========
window.loadOperationsLogView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Registro</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-history"></i> Registro</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.loadOperationsLogView()" style="width:auto;padding:10px 20px;">Actualizar</button></div>
        </div>
        <div class="requests-container" id="operationsLogContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadOperationsLog();
};

async function loadOperationsLog() {
    try {
        const logs = await (await fetch(`${API_URL}/proveedor/registro-operaciones`)).json();
        const container = document.getElementById('operationsLogContainer');
        if (!logs || logs.length === 0) { container.innerHTML = `<div class="empty-state"><h3>Sin operaciones</h3></div>`; return; }
        container.innerHTML = `<div class="requests-grid">` + logs.map(log => {
            let icon = 'fa-info-circle', color = '#667eea';
            if (log.tipo === 'envio_directo') { icon = 'fa-truck'; color = '#10b981'; }
            else if (log.tipo === 'solicitud_aceptada') { icon = 'fa-check-circle'; color = '#10b981'; }
            else if (log.tipo === 'solicitud_rechazada') { icon = 'fa-times-circle'; color = '#ef4444'; }
            else if (log.tipo === 'solicitud_modificada') { icon = 'fa-edit'; color = '#3b82f6'; }
            return `
                <div class="request-card" style="border-left-color:${color};">
                    <div class="request-header"><h4><i class="fas ${icon}" style="color:${color};"></i> ${log.titulo}</h4><span>${new Date(log.fecha).toLocaleString()}</span></div>
                    <p>${log.descripcion}</p>
                    ${log.detalles ? `<div class="request-comments">${log.detalles}</div>` : ''}
                    <div class="request-actions"><button class="btn-small btn-danger" onclick="window.deleteLogEntry(${log.id})"><i class="fas fa-trash"></i> Eliminar</button></div>
                </div>`;
        }).join('') + `</div>`;
    } catch(e) { document.getElementById('operationsLogContainer').innerHTML = `<div class="empty-state"><h3>Error</h3></div>`; }
}

window.deleteLogEntry = async function(id) {
    if (!confirm('¿Eliminar entrada?')) return;
    await fetch(`${API_URL}/proveedor/registro-operaciones/${id}`, { method: 'DELETE' });
    window.loadOperationsLogView();
};

// ========== REVISAR SOLICITUD ==========
window.viewRequestDetails = async function(requestId) {
    currentRequestId = requestId;
    const requests = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const request = requests.find(r => r.id == requestId);
    if (!request) return alert('Solicitud no encontrada');
    document.getElementById('requestId').textContent = `#${request.id}`;
    document.getElementById('requestStore').textContent = request.tiendaNombre;
    document.getElementById('requestDate').textContent = new Date(request.fecha).toLocaleString();
    const statusEl = document.getElementById('requestStatus');
    statusEl.textContent = request.estado.toUpperCase();
    statusEl.className = `request-status status-${request.estado}`;
    document.getElementById('requestProductsList').innerHTML = request.productos.map(p => {
        const aprob = request.productosAprobados?.find(pa => pa.productoId == p.id);
        const editable = (request.estado === 'pendiente' || request.estado === 'modificada');
        return `<div class="request-product-item">
            <strong>${p.nombre}</strong>
            <div style="font-size:13px;color:#6b7280;">$${(p.precioTienda||p.precio||0).toFixed(2)} / ${p.unidad||'u'} • Solicitado: ${p.cantidad}</div>
            ${editable ? `<div style="margin-top:8px;"><label>Cantidad Aprobar:</label>
                <input type="number" id="approve-qty-${p.id}" value="${aprob ? aprob.cantidadAprobada : p.cantidad}" min="0" max="${p.cantidad}" style="width:90px;padding:6px;border:1px solid #d1d5db;border-radius:6px;"></div>`
                : aprob ? `<div style="color:#059669;">Aprobado: <strong>${aprob.cantidadAprobada}</strong></div>` : ''}
        </div>`;
    }).join('');
    document.getElementById('requestComments').value = request.comentarios || '';
    document.getElementById('modifyReasonGroup').style.display = 'none';
    document.getElementById('modifyReason').value = '';
    document.getElementById('requestActionButtons').style.display = (request.estado === 'pendiente' || request.estado === 'modificada') ? 'flex' : 'none';
    document.getElementById('requestDetailsModal').style.display = 'flex';
};

window.acceptRequest = async function() {
    const requests = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const original = requests.find(r => r.id == currentRequestId);
    if (!original) return;
    const productosAprobados = [];
    for (const p of original.productos) {
        const input = document.getElementById(`approve-qty-${p.id}`);
        if (input) { const cant = parseInt(input.value) || 0; if (cant > 0) productosAprobados.push({ productoId: p.id, cantidadSolicitada: p.cantidad, cantidadAprobada: cant }); }
    }
    if (productosAprobados.length === 0) return alert('Aprobar al menos uno');
    const comentarios = document.getElementById('requestComments').value || 'Solicitud aceptada';
    const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'aceptada', comentarios, productosAprobados }) });
    const data = await res.json();
    if (data.success) { alert('Aceptada'); document.getElementById('requestDetailsModal').style.display = 'none'; loadRequestsData(); loadStatistics(); }
    else alert(data.error || 'Error');
};

window.rejectRequest = async function() {
    if (!confirm('¿Rechazar?')) return;
    const comentarios = document.getElementById('requestComments').value || 'Rechazada';
    const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'rechazada', comentarios }) });
    const data = await res.json();
    if (data.success) { alert('Rechazada'); document.getElementById('requestDetailsModal').style.display = 'none'; loadRequestsData(); loadStatistics(); }
};

window.showModifyReason = function() {
    const g = document.getElementById('modifyReasonGroup');
    g.style.display = g.style.display === 'none' ? 'block' : 'none';
};

window.modifyRequest = async function() {
    const motivo = document.getElementById('modifyReason').value.trim();
    if (!motivo) return alert('Escribe motivo');
    const requests = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    const original = requests.find(r => r.id == currentRequestId);
    if (!original) return;
    const productosAprobados = [];
    for (const p of original.productos) {
        const input = document.getElementById(`approve-qty-${p.id}`);
        if (input) productosAprobados.push({ productoId: p.id, cantidadSolicitada: p.cantidad, cantidadAprobada: parseInt(input.value) || 0 });
    }
    const res = await fetch(`${API_URL}/proveedor/solicitudes/${currentRequestId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'modificada', comentarios: motivo, productosAprobados }) });
    const data = await res.json();
    if (data.success) { alert('Modificada'); document.getElementById('requestDetailsModal').style.display = 'none'; loadRequestsData(); loadStatistics(); }
};

window.deleteRequest = async function(id) {
    if (!confirm('¿Eliminar solicitud?')) return;
    const r = await fetch(`${API_URL}/proveedor/solicitudes/${id}`, { method: 'DELETE' });
    const data = await r.json();
    if (data.success) { alert('Eliminada'); loadRequestsData(); loadStatistics(); }
};

// ========== PRODUCTOS ==========
window.addProductToCategory = function(category) {
    document.getElementById('productModalTitle').innerHTML = `<i class="fas fa-plus-circle"></i> Nuevo Producto - ${getCategoryName(category)}`;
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
    document.getElementById('editPrecioCompra').value = p.precioCompra || 0;
    document.getElementById('editPrecioTienda').value = p.precioTienda || 0;
    document.getElementById('editPrecioVenta').value = p.precioVenta || 0;
    document.getElementById('editCantidad').value = p.cantidad;
    document.getElementById('editUnidad').value = p.unidad;
    document.getElementById('editCategoria').innerHTML = categorias.map(c => `<option value="${c.id}" ${c.id === p.categoria ? 'selected' : ''}>${c.nombre}</option>`).join('');
    document.getElementById('editProductError').style.display = 'none';
    document.getElementById('editProductModal').style.display = 'flex';
};

window.deleteProduct = async function(id, name) {
    if (!confirm(`¿Eliminar "${name}"?`)) return;
    const res = await fetch(`${API_URL}/proveedor/productos/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) { alert('Eliminado'); loadProductsData('todos'); loadStatistics(); }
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
    if (data.success) { alert('Tienda eliminada'); loadStoresData(); loadStatistics(); }
};

// ========== CARGA DATOS ==========
async function loadStatistics() {
    try {
        const stats = await (await fetch(`${API_URL}/proveedor/estadisticas`)).json();
        if (document.getElementById('totalProducts')) document.getElementById('totalProducts').textContent = stats.totalProductos;
        if (document.getElementById('totalStores')) document.getElementById('totalStores').textContent = stats.totalTiendas;
        if (document.getElementById('pendingRequests')) document.getElementById('pendingRequests').textContent = stats.solicitudesPendientes;
        if (document.getElementById('lowStock')) document.getElementById('lowStock').textContent = stats.productosBajoStock;
        const badge = document.getElementById('requestsBadge'); if (badge) badge.textContent = stats.solicitudesPendientes;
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
    if (!productos || productos.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No hay productos</h3></div>`; return; }
    container.innerHTML = productos.map(p => {
        const pc = p.precioCompra || 0, pt = p.precioTienda || 0, pv = p.precioVenta || 0;
        const mProv = pt - pc, mTienda = pv - pt;
        return `
        <div class="product-card" data-name="${(p.nombre||'').toLowerCase()}">
            <div class="product-category">${getCategoryName(p.categoria)}</div>
            <div class="product-header"><div class="product-name">${p.nombre}</div></div>
            <div class="product-description">${p.descripcion || ''}</div>
            <div class="product-meta"><span><i class="fas fa-cube"></i> ${p.cantidad||0} ${p.unidad||'u'}</span></div>
            <div class="price-row">
                <span class="price-compra">Compra: $${pc.toFixed(2)}</span>
                <span class="price-tienda">Tienda: $${pt.toFixed(2)}</span>
                <span class="price-venta">Venta: $${pv.toFixed(2)}</span>
            </div>
            <div class="margen-row">
                <span class="margen-prov">Margen prov: $${mProv.toFixed(2)}</span>
                <span class="margen-tienda">Margen tienda: $${mTienda.toFixed(2)}</span>
            </div>
            <div class="product-actions">
                <button class="btn-small" onclick="window.editProduct(${p.id})"><i class="fas fa-edit"></i> Editar</button>
                <button class="btn-small btn-danger" onclick="window.deleteProduct(${p.id}, '${p.nombre.replace(/'/g,"\\'")}')"><i class="fas fa-trash"></i> Eliminar</button>
            </div>
        </div>`}).join('');
}

async function loadStoresData() {
    const tiendas = await (await fetch(`${API_URL}/proveedor/tiendas`)).json();
    const container = document.getElementById('storesListContainer');
    if (!tiendas.length) { container.innerHTML = `<div class="empty-state"><i class="fas fa-store-slash"></i><h3>Sin tiendas</h3></div>`; return; }
    container.innerHTML = tiendas.map(t => `
        <div class="store-card">
            <div class="store-header"><div class="store-name">${t.storename}</div><div class="store-status ${t.activa ? 'active' : 'inactive'}">${t.activa ? 'Activa' : 'Inactiva'}</div></div>
            <div class="store-info"><strong>Usuario:</strong> ${t.username}<br><strong>ID:</strong> ${t.id}<br><strong>Deuda:</strong> $${(t.deuda||0).toFixed(2)}</div>
            <div class="store-actions" style="display:flex;gap:8px;">
                <button class="btn-small" onclick="window.editStore(${t.id})"><i class="fas fa-edit"></i> Editar</button>
                <button class="btn-small btn-danger" onclick="window.deleteStore(${t.id}, '${t.storename}')"><i class="fas fa-trash"></i> Eliminar</button>
            </div>
        </div>`).join('');
}

async function loadRequestsData() {
    const solicitudes = await (await fetch(`${API_URL}/proveedor/solicitudes`)).json();
    displayRequestsData(solicitudes);
}

function displayRequestsData(solicitudes) {
    const container = document.getElementById('requestsContainer');
    if (!solicitudes || solicitudes.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-check"></i><h3>Sin solicitudes</h3></div>`; return; }
    const ordenadas = [...solicitudes].sort((a,b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `<div class="requests-grid">` + ordenadas.map(s => `
        <div class="request-card">
            <div class="request-header">
                <div class="request-info"><h3>Solicitud #${s.id}</h3>
                    <div class="request-meta"><span><i class="fas fa-store"></i> ${s.tiendaNombre}</span><span><i class="fas fa-calendar"></i> ${new Date(s.fecha).toLocaleString()}</span><span><i class="fas fa-money-bill-wave"></i> $${(s.total||0).toFixed(2)}</span></div>
                </div>
                <div class="request-status status-${s.estado}">${s.estado.toUpperCase()}</div>
            </div>
            <div class="request-products">${s.productos.slice(0,3).map(p => `<span class="product-tag">${p.nombre} (${p.cantidad} ${p.unidad||'u'})</span>`).join('')}</div>
            <div class="request-actions">
                <button class="btn-small btn-primary" onclick="window.viewRequestDetails(${s.id})"><i class="fas fa-eye"></i> Revisar</button>
                <button class="btn-small btn-danger" onclick="window.deleteRequest(${s.id})"><i class="fas fa-trash"></i> Eliminar</button>
            </div>
        </div>`).join('') + `</div>`;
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
    if (storeForm) storeForm.addEventListener('submit', async e => {
        e.preventDefault();
        const storename = document.getElementById('storeName').value, username = document.getElementById('storeUsername').value, password = document.getElementById('storePassword').value, confirm = document.getElementById('storeConfirmPassword').value;
        if (password !== confirm) { const err = document.getElementById('storeError'); err.textContent = 'No coinciden'; err.style.display = 'block'; return; }
        const res = await fetch(`${API_URL}/proveedor/tiendas`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storename, username, password }) });
        const data = await res.json();
        if (data.success) { document.getElementById('addStoreModal').style.display = 'none'; loadStoresData(); loadStatistics(); alert('Creada'); }
        else { const err = document.getElementById('storeError'); err.textContent = data.error || 'Error'; err.style.display = 'block'; }
    });

    const editStoreForm = document.getElementById('editStoreForm');
    if (editStoreForm) editStoreForm.addEventListener('submit', async e => {
        e.preventDefault();
        const id = document.getElementById('editStoreId').value;
        const body = {
            storename: document.getElementById('editStoreName').value,
            username: document.getElementById('editStoreUsername').value,
            activa: document.getElementById('editStoreActiva').checked,
            deuda: parseFloat(document.getElementById('editStoreDeuda').value) || 0
        };
        const pass = document.getElementById('editStorePassword').value;
        if (pass) body.password = pass;
        const res = await fetch(`${API_URL}/proveedor/tiendas/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (data.success) { document.getElementById('editStoreModal').style.display = 'none'; loadStoresData(); alert('Actualizada'); }
        else { const err = document.getElementById('editStoreError'); err.textContent = data.error || 'Error'; err.style.display = 'block'; }
    });

    const productForm = document.getElementById('productForm');
    if (productForm) productForm.addEventListener('submit', async e => {
        e.preventDefault();
        const producto = {
            nombre: document.getElementById('nombre').value,
            descripcion: document.getElementById('descripcion').value,
            precioCompra: parseFloat(document.getElementById('precioCompra').value),
            precioTienda: parseFloat(document.getElementById('precioTienda').value),
            precioVenta: parseFloat(document.getElementById('precioVenta').value),
            cantidad: parseInt(document.getElementById('cantidad').value),
            unidad: document.getElementById('unidad').value,
            categoria: document.getElementById('productCategoria').value
        };
        const res = await fetch(`${API_URL}/proveedor/productos`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(producto) });
        const data = await res.json();
        if (res.ok) { document.getElementById('addProductModal').style.display = 'none'; loadProductsData(producto.categoria); loadStatistics(); alert('Agregado'); }
        else { const err = document.getElementById('productError'); err.textContent = data.error || 'Error'; err.style.display = 'block'; }
    });

    const editProductForm = document.getElementById('editProductForm');
    if (editProductForm) editProductForm.addEventListener('submit', async e => {
        e.preventDefault();
        const id = document.getElementById('editProductId').value;
        const producto = {
            nombre: document.getElementById('editNombre').value,
            descripcion: document.getElementById('editDescripcion').value,
            precioCompra: parseFloat(document.getElementById('editPrecioCompra').value),
            precioTienda: parseFloat(document.getElementById('editPrecioTienda').value),
            precioVenta: parseFloat(document.getElementById('editPrecioVenta').value),
            cantidad: parseInt(document.getElementById('editCantidad').value),
            unidad: document.getElementById('editUnidad').value,
            categoria: document.getElementById('editCategoria').value
        };
        const res = await fetch(`${API_URL}/proveedor/productos/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(producto) });
        const data = await res.json();
        if (data.success) { document.getElementById('editProductModal').style.display = 'none'; loadProductsData('todos'); loadStatistics(); alert('Actualizado'); }
    });

    const categoryForm = document.getElementById('categoryForm');
    if (categoryForm) categoryForm.addEventListener('submit', async e => {
        e.preventDefault();
        const nombre = document.getElementById('catNombre').value, icono = document.getElementById('catIcono').value;
        const res = await fetch(`${API_URL}/proveedor/categorias`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre, icono }) });
        const data = await res.json();
        if (data.success) { document.getElementById('addCategoryModal').style.display = 'none'; await loadCategories(); window.loadProductCategoriesView(); alert('Categoría creada'); }
        else { const err = document.getElementById('categoryError'); err.textContent = data.error || 'Error'; err.style.display = 'block'; }
    });

    document.querySelectorAll('.close-modal').forEach(btn => btn.addEventListener('click', () => document.querySelectorAll('.modal').forEach(m => m.style.display = 'none')));
    document.querySelectorAll('.modal').forEach(modal => modal.addEventListener('click', e => { if (e.target === modal) modal.style.display = 'none'; }));
});

function startPeriodicUpdates() {
    setInterval(() => { if (!isAuthenticated) return; checkConnection(); loadStatistics(); }, 30000);
}

window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferredPrompt = e;
    const btn = document.getElementById('installBtn');
    if (btn) { btn.style.display = 'block'; btn.addEventListener('click', () => { btn.style.display = 'none'; deferredPrompt.prompt(); deferredPrompt.userChoice.then(() => deferredPrompt = null); }); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
