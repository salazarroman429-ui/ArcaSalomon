// app-tienda.js - Tienda PWA Completa
const API_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:3000/api' : window.location.origin + '/api';

let deferredPrompt, isAuthenticated = false, currentStore = null, authHeaders = {};
let cart = [], salesCart = [], allCentralProducts = [], myWarehouseProducts = [], mySales = [];
let categorias = [];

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
        const r = await fetch(`${API_URL}/tienda/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
        const data = await r.json();
        if (data.success) {
            isAuthenticated = true; currentStore = data.store; authHeaders = { username, password };
            loginContainer.style.display = 'none'; dashboard.style.display = 'block';
            loadSalesFromStorage(); loadSalesCartFromStorage(); loadCartFromStorage();
            await loadCategoriesTienda();
            loadHomeView(); checkConnection(); startPeriodicUpdates();
            localStorage.setItem('tienda_credentials', JSON.stringify({ username, password, store: currentStore }));
            showNotification(`¡Bienvenido, ${currentStore.storename}!`);
        } else showError(loginError, data.error || 'Credenciales incorrectas');
    } catch (e) { showError(loginError, 'Error de conexión'); }
});

logoutBtn?.addEventListener('click', () => {
    isAuthenticated = false; currentStore = null; authHeaders = {};
    cart = []; salesCart = []; myWarehouseProducts = []; mySales = [];
    dashboard.style.display = 'none'; loginContainer.style.display = 'block';
    document.getElementById('loginPassword').value = '';
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = '';
    localStorage.removeItem('tienda_credentials'); localStorage.removeItem('tienda_cart');
});

async function loadCategoriesTienda() {
    try { categorias = await (await fetch(`${API_URL}/proveedor/categorias`)).json(); } catch(e) { categorias = []; }
}

async function checkConnection() {
    if (!isAuthenticated) return;
    const indicator = document.getElementById('connectionIndicator');
    try {
        const r = await fetch(`${API_URL}/status`);
        if (r.ok) {
            if (indicator) { indicator.className = 'store-connection-badge online'; indicator.innerHTML = '<i class="fas fa-wifi"></i> Conectado al Proveedor'; }
            return true;
        }
    } catch(e) {}
    if (indicator) { indicator.className = 'store-connection-badge offline'; indicator.innerHTML = '<i class="fas fa-wifi-slash"></i> Desconectado'; }
    return false;
}

function showError(el, msg) { el.textContent = msg; el.style.display = 'block'; setTimeout(() => el.style.display = 'none', 3500); }
function renderBackButton(action = 'window.loadHomeView()', text = 'Volver') { return `<button class="btn-back" onclick="${action}"><i class="fas fa-arrow-left"></i> ${text}</button>`; }
function getCategoryName(id) { const c = categorias.find(x => x.id === id); return c ? c.nombre : 'Otros'; }
function getCategoryIcon(id) { const c = categorias.find(x => x.id === id); return c ? c.icono : 'fa-box'; }

// ========== INICIO ==========
function loadHomeView() {
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = `
        <div class="store-info-card">
            <div class="store-header">
                <h3><i class="fas fa-store-alt"></i> ${currentStore.storename}</h3>
                <div id="connectionIndicator" class="store-connection-badge online"><i class="fas fa-wifi"></i> Conectado al Proveedor</div>
            </div>
            <p><i class="fas fa-user"></i> Usuario: ${currentStore.username}</p>
            <p><i class="fas fa-calendar"></i> Último acceso: ${new Date().toLocaleDateString()}</p>
            <p><i class="fas fa-info-circle"></i> ID Tienda: ${currentStore.id}</p>
            <p><i class="fas fa-credit-card"></i> Deuda pendiente: <strong>$${(currentStore.deuda || 0).toFixed(2)}</strong></p>
        </div>
        <div class="menu-grid">
            <div class="menu-card" onclick="window.loadMiAlmacenView()"><div class="menu-icon"><i class="fas fa-warehouse"></i></div><div class="menu-name">Mi Almacén</div><div class="menu-badge" id="miAlmacenBadge">...</div></div>
            <div class="menu-card" onclick="window.loadAlmacenCentralView()"><div class="menu-icon"><i class="fas fa-building"></i></div><div class="menu-name">Central</div><div class="menu-badge" id="centralBadge">...</div></div>
            <div class="menu-card" onclick="window.loadSolicitudesView()"><div class="menu-icon"><i class="fas fa-clipboard-list"></i></div><div class="menu-name">Solicitudes</div><div class="menu-badge" id="solicitudesBadge">Ver</div></div>
            <div class="menu-card" onclick="window.loadVentasView()"><div class="menu-icon"><i class="fas fa-cash-register"></i></div><div class="menu-name">Ventas</div><div class="menu-badge" id="ventasBadge">Ver</div></div>
            <div class="menu-card" onclick="window.loadInformesView()"><div class="menu-icon"><i class="fas fa-file-alt"></i></div><div class="menu-name">Informes</div><div class="menu-badge" id="informesBadge">Ver</div></div>
            <div class="menu-card" onclick="window.loadEstadoView()"><div class="menu-icon"><i class="fas fa-chart-line"></i></div><div class="menu-name">Estado</div><div class="menu-badge">Ver</div></div>
            <div class="menu-card" onclick="window.loadRegistroView()"><div class="menu-icon"><i class="fas fa-history"></i></div><div class="menu-name">Registro</div><div class="menu-badge" id="registroBadge">Ver</div></div>
        </div>`;
    checkConnection();
    updateCentralBadge(); updateMiAlmacenBadge(); updateSolicitudesBadge(); updateVentasBadge(); updateRegistroBadge(); updateInformesBadge();
}
window.loadHomeView = loadHomeView;

// ========== MI ALMACÉN ==========
window.loadMiAlmacenView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Mi Almacén</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-warehouse"></i> Mi Almacén</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.loadAlmacenCentralView()" style="width:auto;padding:10px 20px;"><i class="fas fa-building"></i> Ir al Central</button>
                <button class="btn-primary" onclick="window.loadVentasView()" style="width:auto;padding:10px 20px;background:#10b981;"><i class="fas fa-cash-register"></i> Ventas</button>
            </div>
        </div>
        <div class="warehouse-filters">
            <input type="text" id="whSearch" placeholder="Buscar por nombre..." oninput="window.applyWarehouseFilters()">
            <select id="whCategory" onchange="window.applyWarehouseFilters()"><option value="">Todas las categorías</option></select>
            <select id="whSort" onchange="window.applyWarehouseFilters()">
                <option value="recientes">Agregados recientemente</option>
                <option value="nombre">Nombre (A-Z)</option>
                <option value="precio">Precio (menor a mayor)</option>
            </select>
        </div>
        <div class="warehouse-grid" id="miAlmacenGrid"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    // Poblar select de categorías
    const whCat = document.getElementById('whCategory');
    if (whCat) whCat.innerHTML = `<option value="">Todas las categorías</option>` + categorias.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
    await loadMiAlmacenProducts();
    renderWarehouseGrid();
};
window.applyWarehouseFilters = function() { renderWarehouseGrid(); };

function renderWarehouseGrid() {
    const container = document.getElementById('miAlmacenGrid');
    if (!container) return;
    const search = (document.getElementById('whSearch')?.value || '').toLowerCase().trim();
    const category = document.getElementById('whCategory')?.value || '';
    const sort = document.getElementById('whSort')?.value || 'recientes';
    let list = [...myWarehouseProducts];
    if (search) list = list.filter(p => (p.nombre || '').toLowerCase().includes(search));
    if (category) list = list.filter(p => p.categoria === category);
    if (sort === 'recientes') list.sort((a, b) => new Date(b.fechaAprobacion || 0) - new Date(a.fechaAprobacion || 0));
    else if (sort === 'nombre') list.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
    else if (sort === 'precio') list.sort((a, b) => (a.precioTienda || 0) - (b.precioTienda || 0));
    if (list.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-warehouse"></i><h3>Sin productos</h3></div>`; return; }

    container.innerHTML = list.map(p => {
        const stock = p.stockTotal || 0;
        const reserved = getReservedStockByProduct(p.id);
        const libre = Math.max(0, stock - reserved);
        const stockClass = stock < 5 ? 'stock-low' : stock < 10 ? 'stock-medium' : 'stock-high';
        const pt = p.precioTienda || 0, pv = p.precioVenta || 0;
        const margen = pv - pt;
        return `
            <div class="warehouse-card" onclick="window.openAddToSaleModal('${p.id}')">
                <div class="warehouse-icon"><i class="fas ${p.icono || 'fa-box'}"></i></div>
                <div class="warehouse-name">${p.nombre}</div>
                <div class="warehouse-price">$${pt.toFixed(2)} <small style="color:#be185d;">/ $${pv.toFixed(2)}</small></div>
                <div class="warehouse-margen">Margen: $${margen.toFixed(2)}</div>
                <div class="warehouse-stock ${stockClass}"><i class="fas fa-cube"></i> ${stock} ${p.unidad || 'u'}</div>
                ${reserved > 0 ? `<div class="warehouse-reserved">${libre} libres</div>` : ''}
                <div class="warehouse-add-hint"><i class="fas fa-cart-plus"></i> Vender</div>
            </div>`;
    }).join('');
}

// ========== STOCK COMPROMETIDO ==========
function getReservedStockByProduct(productId, excludeClientId = null) {
    let total = 0;
    salesCart.forEach(c => {
        if (excludeClientId && c.clienteId === excludeClientId) return;
        c.items.forEach(i => { if (String(i.id) === String(productId)) total += i.cantidad; });
    });
    return total;
}
function getAvailableStockForClient(productId, clientId = null) {
    const prod = myWarehouseProducts.find(p => String(p.id) === String(productId));
    if (!prod) return 0;
    const reservedByOthers = getReservedStockByProduct(productId, clientId);
    return Math.max(0, prod.stockTotal - reservedByOthers);
}

// ========== MODAL AGREGAR A VENTA ==========
window.openAddToSaleModal = function(productId) {
    const product = myWarehouseProducts.find(p => String(p.id) === String(productId));
    if (!product) return;
    const existingClients = salesCart.map(c => ({ id: c.clienteId, nombre: c.clienteNombre }));
    const reserved = getReservedStockByProduct(productId);
    const libre = Math.max(0, product.stockTotal - reserved);

    const modal = document.createElement('div');
    modal.id = 'addToSaleModal';
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h2><i class="fas fa-cart-plus"></i> Agregar a Venta</h2>
                <button class="close-modal" onclick="document.getElementById('addToSaleModal').remove()">&times;</button>
            </div>
            <div class="sale-modal-product">
                <strong>${product.nombre}</strong>
                <span>Costo tienda: $${(product.precioTienda||0).toFixed(2)} • Venta: $${(product.precioVenta||0).toFixed(2)}</span>
                <span>Stock total: ${product.stockTotal} ${product.unidad||'u'}</span>
                ${reserved > 0 ? `<span class="reserved-warning"><i class="fas fa-info-circle"></i> ${reserved} reservadas en carrito. Libres: <strong>${libre}</strong></span>` : ''}
            </div>
            <div class="form-group">
                <label>Cantidad</label>
                <div class="qty-control">
                    <button class="qty-btn" onclick="window.modalChangeQty(-1)">-</button>
                    <input type="number" id="modalQty" min="1" max="${libre}" value="1">
                    <button class="qty-btn" onclick="window.modalChangeQty(1)">+</button>
                </div>
            </div>
            <div class="form-group">
                <label>Destino</label>
                <select id="modalClientMode" onchange="window.toggleNewClientInput()">
                    <option value="new">Venta nueva (nuevo cliente)</option>
                    ${existingClients.map(c => `<option value="${c.id}">Agregar a: ${c.nombre}</option>`).join('')}
                </select>
            </div>
            <div class="form-group" id="newClientNameGroup">
                <label>Nombre del cliente (opcional)</label>
                <input type="text" id="modalClientName" placeholder="Ej: Karla, María...">
            </div>
            <button class="btn-primary" onclick="window.confirmAddToSalesCart('${product.id}')" style="width:100%;background:#10b981;" ${libre <= 0 ? 'disabled' : ''}>
                <i class="fas fa-check"></i> ${libre <= 0 ? 'Sin stock libre' : 'Agregar al Carrito'}
            </button>
        </div>`;
    document.body.appendChild(modal);
    window.toggleNewClientInput();
};

window.modalChangeQty = function(delta) {
    const input = document.getElementById('modalQty');
    if (!input) return;
    let v = parseInt(input.value) || 1; v += delta;
    const max = parseInt(input.max) || 9999;
    if (v < 1) v = 1; if (v > max) v = max;
    input.value = v;
};

window.toggleNewClientInput = function() {
    const mode = document.getElementById('modalClientMode')?.value;
    const group = document.getElementById('newClientNameGroup');
    const productId = document.querySelector('#addToSaleModal button.btn-primary')?.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
    if (group) group.style.display = (mode === 'new') ? 'block' : 'none';
    if (productId) {
        const maxAvailable = mode === 'new' ? getAvailableStockForClient(productId, null) : getAvailableStockForClient(productId, mode);
        const qtyInput = document.getElementById('modalQty');
        if (qtyInput) { qtyInput.max = maxAvailable; if (parseInt(qtyInput.value) > maxAvailable) qtyInput.value = Math.max(1, maxAvailable); }
    }
};

window.confirmAddToSalesCart = function(productId) {
    const product = myWarehouseProducts.find(p => String(p.id) === String(productId));
    if (!product) return;
    const mode = document.getElementById('modalClientMode')?.value;
    const qty = parseInt(document.getElementById('modalQty')?.value) || 0;
    if (qty < 1) return alert('Cantidad inválida');
    const maxAllowed = getAvailableStockForClient(productId, mode === 'new' ? null : mode);
    if (qty > maxAllowed) return alert(`Stock libre insuficiente: ${maxAllowed}`);

    const customName = (document.getElementById('modalClientName')?.value || '').trim();
    let clientId, clientName;
    if (mode === 'new') {
        clientId = 'cli_' + Date.now() + '_' + Math.floor(Math.random()*1000);
        clientName = customName || `Cliente ${salesCart.length + 1}`;
        salesCart.push({ clienteId: clientId, clienteNombre: clientName, items: [], total: 0 });
    } else {
        const existing = salesCart.find(c => c.clienteId === mode);
        if (!existing) return alert('Cliente no encontrado');
        clientId = existing.clienteId; clientName = existing.clienteNombre;
    }
    const client = salesCart.find(c => c.clienteId === clientId);
    const existingItem = client.items.find(i => String(i.id) === String(productId));
    if (existingItem) {
        existingItem.cantidad += qty;
        existingItem.subtotal = existingItem.precioTienda * existingItem.cantidad;
    } else {
        client.items.push({
            id: String(product.id), nombre: product.nombre,
            precioTienda: parseFloat(product.precioTienda) || 0,
            precioVenta: parseFloat(product.precioVenta) || 0,
            cantidad: qty, unidad: product.unidad || 'unidad',
            categoria: product.categoria || 'otros',
            subtotalTienda: (parseFloat(product.precioTienda) || 0) * qty,
            subtotalVenta: (parseFloat(product.precioVenta) || 0) * qty
        });
    }
    client.total = client.items.reduce((s, i) => s + i.subtotalVenta, 0);
    client.totalCosto = client.items.reduce((s, i) => s + i.subtotalTienda, 0);
    saveSalesCartToStorage();
    document.getElementById('addToSaleModal')?.remove();
    updateVentasBadge(getTotalSalesCartItems());
    showNotification(`${product.nombre} (+${qty}) agregado a ${clientName}`);
};

// ========== ALMACÉN CENTRAL ==========
window.loadAlmacenCentralView = function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Almacén Central</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-building"></i> Almacén Central</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.loadProducts()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button>
                <button class="btn-primary" onclick="window.verCarrito()" style="width:auto;padding:10px 20px;background:#f59e0b;"><i class="fas fa-shopping-cart"></i> Carrito (<span id="cartCountBadge">${cart.reduce((s,i)=>s+i.cantidad,0)}</span>)</button>
            </div>
        </div>
        <div class="filters" style="margin-bottom:20px;display:flex;gap:10px;">
            <input type="text" id="searchInput" placeholder="Buscar productos..." style="flex:1;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
            <select id="categoryFilter" style="padding:12px;border-radius:8px;border:2px solid #e5e7eb;"><option value="">Todas las categorías</option></select>
        </div>
        <div class="products-grid" id="productsGrid"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    const cf = document.getElementById('categoryFilter');
    if (cf) cf.innerHTML = `<option value="">Todas las categorías</option>` + categorias.map(c => `<option value="${c.id}">${c.nombre}</option>`).join('');
    loadProducts();
    setTimeout(() => {
        const s = document.getElementById('searchInput');
        const c = document.getElementById('categoryFilter');
        if (s) s.addEventListener('input', e => filterProducts(e.target.value, c ? c.value : ''));
        if (c) c.addEventListener('change', e => filterProducts(s ? s.value : '', e.target.value));
    }, 100);
};

// ========== SOLICITUDES ==========
window.loadSolicitudesView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Mis Solicitudes</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-clipboard-list"></i> Mis Solicitudes</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.solicitarProductos()" style="width:auto;padding:10px 20px;background:#10b981;"><i class="fas fa-plus"></i> Nueva Solicitud</button>
                <button class="btn-primary" onclick="window.loadSolicitudesView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button>
            </div>
        </div>
        <div class="requests-container" id="requestsContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadMisSolicitudes();
};

// ========== REGISTRO ==========
window.loadRegistroView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Registro de Actividades</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-history"></i> Registro de Actividades</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.loadRegistroView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button></div>
        </div>
        <div class="activities-container" id="activitiesContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadRegistroActividades();
};

// ========== VENTAS ==========
window.loadVentasView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Ventas</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-cash-register"></i> Ventas</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.loadVentasView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button>
                <button class="btn-primary" onclick="window.loadMiAlmacenView()" style="width:auto;padding:10px 20px;background:#3b82f6;"><i class="fas fa-warehouse"></i> Ir a Mi Almacén</button>
            </div>
        </div>
        <div class="sales-container">
            <div class="sales-cart-panel">
                <h3><i class="fas fa-shopping-cart"></i> Carrito de Ventas (por cliente)</h3>
                <div id="salesCartContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
                <div class="sales-cart-footer">
                    <div class="sales-cart-total">Total general: <strong id="salesCartTotal">$0.00</strong></div>
                    <textarea id="saleGeneralNote" placeholder="Nota general (opcional)" style="width:100%;padding:10px;border-radius:8px;border:2px solid #e5e7eb;margin:10px 0;"></textarea>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;">
                        <button class="btn-primary" onclick="window.confirmAllSales()" style="flex:1;background:#10b981;"><i class="fas fa-check"></i> Confirmar todas</button>
                        <button class="btn-primary" onclick="window.clearSalesCart()" style="flex:1;background:#ef4444;"><i class="fas fa-trash"></i> Vaciar</button>
                    </div>
                </div>
            </div>
            <div class="sales-history-card">
                <h3><i class="fas fa-receipt"></i> Historial de Ventas</h3>
                <div id="salesHistoryContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
            </div>
        </div>`;
    await loadMiAlmacenProducts(true);
    renderSalesCart();
    loadSalesHistory();
};

function renderSalesCart() {
    const container = document.getElementById('salesCartContainer');
    const totalEl = document.getElementById('salesCartTotal');
    if (!container) return;
    if (!salesCart || salesCart.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-cart-plus"></i><h3>Carrito vacío</h3><p>Ve a <strong>Mi Almacén</strong> y toca un producto.</p></div>`;
        if (totalEl) totalEl.textContent = '$0.00';
        return;
    }
    let generalTotal = 0;
    container.innerHTML = salesCart.map(client => {
        generalTotal += client.total;
        return `
            <div class="sales-client-group">
                <div class="sales-client-header">
                    <input type="text" value="${client.clienteNombre}" onchange="window.renameSalesClient('${client.clienteId}', this.value)" class="client-name-input">
                    <div class="client-actions">
                        <button class="btn-small accept-btn" onclick="window.acceptClientSale('${client.clienteId}')"><i class="fas fa-check"></i> Aceptar</button>
                        <button class="btn-small reject-btn" onclick="window.rejectClientSale('${client.clienteId}')"><i class="fas fa-times"></i> Rechazar</button>
                    </div>
                </div>
                <div class="sales-client-items">
                    ${client.items.map(item => {
                        const maxAllowed = getAvailableStockForClient(item.id, client.clienteId) + item.cantidad;
                        return `
                            <div class="sales-item-row">
                                <div><strong>${item.nombre}</strong><span>$${item.precioTienda.toFixed(2)} / $${item.precioVenta.toFixed(2)}</span></div>
                                <div class="qty-ctrl">
                                    <button onclick="window.updateSalesItemQty('${client.clienteId}','${item.id}',-1)">-</button>
                                    <span>${item.cantidad}</span>
                                    <button onclick="window.updateSalesItemQty('${client.clienteId}','${item.id}',1)" ${item.cantidad >= maxAllowed ? 'disabled' : ''}>+</button>
                                </div>
                                <div class="item-subtotal">$${item.subtotalVenta.toFixed(2)}</div>
                                <button class="btn-small btn-danger" onclick="window.removeSalesCartItem('${client.clienteId}','${item.id}')"><i class="fas fa-times"></i></button>
                            </div>`;
                    }).join('')}
                </div>
                <div class="sales-client-total">Total cliente: <strong>$${client.total.toFixed(2)}</strong></div>
            </div>`;
    }).join('');
    if (totalEl) totalEl.textContent = `$${generalTotal.toFixed(2)}`;
}

window.renameSalesClient = function(clienteId, newName) { const c = salesCart.find(x => x.clienteId === clienteId); if (c) { c.clienteNombre = newName.trim() || c.clienteNombre; saveSalesCartToStorage(); } };

window.acceptClientSale = async function(clienteId) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;
    for (const item of client.items) {
        const prod = myWarehouseProducts.find(p => String(p.id) === String(item.id));
        if (!prod || prod.stockTotal < item.cantidad) return alert(`Stock insuficiente para ${item.nombre}`);
    }
    const generalNote = (document.getElementById('saleGeneralNote')?.value || '').trim();
    const sale = {
        id: Date.now() + Math.random(), cliente: client.clienteNombre,
        productos: client.items.map(i => ({ productoId: i.id, nombre: i.nombre, precioTienda: i.precioTienda, precioVenta: i.precioVenta, cantidad: i.cantidad, unidad: i.unidad, subtotalTienda: i.subtotalTienda, subtotalVenta: i.subtotalVenta })),
        totalVenta: client.total, totalCosto: client.totalCosto || 0,
        nota: generalNote, fecha: new Date().toISOString()
    };
    mySales.push(sale);
    client.items.forEach(i => { const prod = myWarehouseProducts.find(p => String(p.id) === String(i.id)); if (prod) prod.stockTotal = Math.max(0, prod.stockTotal - i.cantidad); });
    salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    saveSalesToStorage(); saveWarehouseStockToStorage(); saveSalesCartToStorage();
    await loadMiAlmacenProducts(true);
    renderSalesCart(); loadSalesHistory();
    updateMiAlmacenBadge(myWarehouseProducts.length); updateVentasBadge(getTotalSalesCartItems());
    alert(`Venta de ${client.clienteNombre} aceptada.`);
};

window.rejectClientSale = function(clienteId) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;
    if (!confirm(`¿Rechazar venta de ${client.clienteNombre}?`)) return;
    salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    saveSalesCartToStorage(); renderSalesCart(); updateVentasBadge(getTotalSalesCartItems());
    showNotification(`Venta de ${client.clienteNombre} rechazada.`);
};

window.removeSalesClient = function(clienteId) { salesCart = salesCart.filter(c => c.clienteId !== clienteId); saveSalesCartToStorage(); renderSalesCart(); updateVentasBadge(getTotalSalesCartItems()); };

window.updateSalesItemQty = function(clienteId, productId, delta) {
    const client = salesCart.find(c => c.clienteId === clienteId); if (!client) return;
    const item = client.items.find(i => String(i.id) === String(productId)); if (!item) return;
    const maxAllowed = getAvailableStockForClient(productId, clienteId) + item.cantidad;
    let newQty = item.cantidad + delta; if (newQty < 1) newQty = 1; if (newQty > maxAllowed) { newQty = maxAllowed; showNotification(`Máximo: ${maxAllowed}`); }
    item.cantidad = newQty; item.subtotalTienda = item.precioTienda * newQty; item.subtotalVenta = item.precioVenta * newQty;
    client.total = client.items.reduce((s, i) => s + i.subtotalVenta, 0);
    client.totalCosto = client.items.reduce((s, i) => s + i.subtotalTienda, 0);
    saveSalesCartToStorage(); renderSalesCart(); updateVentasBadge(getTotalSalesCartItems());
};

window.removeSalesCartItem = function(clienteId, productId) {
    const client = salesCart.find(c => c.clienteId === clienteId); if (!client) return;
    client.items = client.items.filter(i => String(i.id) !== String(productId));
    if (client.items.length === 0) salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    else { client.total = client.items.reduce((s, i) => s + i.subtotalVenta, 0); client.totalCosto = client.items.reduce((s, i) => s + i.subtotalTienda, 0); }
    saveSalesCartToStorage(); renderSalesCart(); updateVentasBadge(getTotalSalesCartItems());
};

window.clearSalesCart = function() { if (confirm('¿Vaciar carrito?')) { salesCart = []; saveSalesCartToStorage(); renderSalesCart(); updateVentasBadge(0); } };

window.confirmAllSales = async function() {
    if (salesCart.length === 0) return alert('Carrito vacío');
    const clientsCopy = [...salesCart];
    for (const c of clientsCopy) {
        let ok = true;
        for (const item of c.items) {
            const prod = myWarehouseProducts.find(p => String(p.id) === String(item.id));
            if (!prod || prod.stockTotal < item.cantidad) { ok = false; alert(`Stock insuficiente para ${c.clienteNombre} - ${item.nombre}`); break; }
        }
        if (ok) await window.acceptClientSale(c.clienteId);
    }
};

// ========== INFORMES ==========
window.loadInformesView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Informes</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header">
            <h2><i class="fas fa-file-alt"></i> Informes</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.openGenerateReportView()" style="width:auto;padding:10px 20px;background:#10b981;"><i class="fas fa-plus"></i> Nuevo Informe</button>
                <button class="btn-primary" onclick="window.loadInformesView()" style="width:auto;padding:10px 20px;"><i class="fas fa-sync-alt"></i> Actualizar</button>
            </div>
        </div>
        <div class="requests-container" id="informesContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>`;
    await loadInformesTienda();
};

async function loadInformesTienda() {
    try {
        const reports = await (await fetch(`${API_URL}/tienda/${currentStore.id}/informes`)).json();
        const container = document.getElementById('informesContainer');
        if (!reports || reports.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-file-alt"></i><h3>Sin informes</h3><p>Genera tu primer informe.</p></div>`; return; }
        container.innerHTML = `<div class="requests-grid">` + reports.map(r => {
            const totalVend = (r.productosVendidos || []).reduce((s, p) => s + (p.cantidad || 0), 0);
            const totalRec = (r.productosVendidos || []).reduce((s, p) => s + ((p.precioVenta || 0) * (p.cantidad || 0)), 0);
            return `
                <div class="request-card" style="border-left-color:#667eea;">
                    <div class="request-header">
                        <div><h4>Informe #${r.id}</h4><div class="request-meta"><span><i class="fas fa-calendar"></i> ${new Date(r.fechaEnvio).toLocaleString()}</span><span>Período: ${r.periodo || 'Día'}</span></div></div>
                    </div>
                    <div><strong>Vendidos:</strong> ${totalVend} • <strong>Recaudado:</strong> $${totalRec.toFixed(2)}</div>
                    <div class="request-actions">
                        <button class="btn-small btn-primary" onclick="window.viewTiendaReportDetails(${r.id})"><i class="fas fa-eye"></i> Ver</button>
                        <button class="btn-small btn-danger" onclick="window.deleteTiendaReport(${r.id})"><i class="fas fa-trash"></i> Eliminar</button>
                    </div>
                </div>`;
        }).join('') + '</div>';
    } catch(e) { document.getElementById('informesContainer').innerHTML = `<div class="empty-state"><h3>Error</h3></div>`; }
}

window.viewTiendaReportDetails = async function(id) {
    const reports = await (await fetch(`${API_URL}/tienda/${currentStore.id}/informes`)).json();
    const r = reports.find(x => x.id === id);
    if (!r) return;
    const vendidos = r.productosVendidos || [], restantes = r.productosRestantes || [];
    let html = `
        <div style="margin-bottom:12px;">
            <strong>Fecha envío:</strong> ${new Date(r.fechaEnvio).toLocaleString()}<br>
            <strong>Período:</strong> ${r.periodo || 'Día'} (${r.fechaInicio || ''} - ${r.fechaFin || ''})
        </div>
        <h4>Productos vendidos</h4>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:15px;">
            <thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cant</th><th>Costo Tienda</th><th>Venta</th><th>Margen</th><th>Subtotal</th></tr></thead>
            <tbody>${vendidos.map(p => `<tr style="border-bottom:1px solid #e5e7eb;"><td>${p.nombre}</td><td>${p.cantidad}</td><td>$${(p.precioTienda||0).toFixed(2)}</td><td>$${(p.precioVenta||0).toFixed(2)}</td><td>$${((p.precioVenta||0)-(p.precioTienda||0)).toFixed(2)}</td><td>$${((p.precioVenta||0)*(p.cantidad||0)).toFixed(2)}</td></tr>`).join('')}</tbody>
        </table>
        <h4>Productos restantes</h4>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:15px;">
            <thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cantidad restante</th></tr></thead>
            <tbody>${restantes.map(p => `<tr style="border-bottom:1px solid #e5e7eb;"><td>${p.nombre}</td><td>${p.cantidad}</td></tr>`).join('')}</tbody>
        </table>
        ${r.notas ? `<div><strong>Notas:</strong> ${r.notas}</div>` : ''}`;
    document.getElementById('reportDetailContent').innerHTML = html;
    document.getElementById('reportDetailModal').style.display = 'flex';
};

window.deleteTiendaReport = async function(id) {
    if (!confirm('¿Eliminar informe?')) return;
    await fetch(`${API_URL}/tienda/${currentStore.id}/informes/${id}`, { method: 'DELETE' });
    window.loadInformesView();
};

// Generar nuevo informe (prellenado y editable)
window.openGenerateReportView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadInformesView()" style="cursor:pointer;">Informes</span><span class="breadcrumb-item active">Nuevo Informe</span>`;
    const hoy = new Date().toISOString().split('T')[0];
    mainContent.innerHTML = `
        ${renderBackButton('window.loadInformesView()', 'Volver a Informes')}
        <div class="section-header"><h2><i class="fas fa-plus-circle"></i> Generar Nuevo Informe</h2></div>
        <div class="card-panel">
            <div class="form-group"><label>Período</label>
                <select id="repPeriodo" onchange="window.prefillReportData()">
                    <option value="dia">Día (hoy)</option><option value="semana">Semana</option>
                    <option value="mes">Mes</option><option value="anio">Año</option><option value="rango">Rango personalizado</option>
                </select>
            </div>
            <div class="form-row" id="repRangoGroup" style="display:none;">
                <div class="form-group"><label>Desde</label><input type="date" id="repDesde" value="${hoy}"></div>
                <div class="form-group"><label>Hasta</label><input type="date" id="repHasta" value="${hoy}"></div>
            </div>
            <h4>Productos vendidos</h4>
            <div id="repVendidosContainer"></div>
            <h4>Productos restantes</h4>
            <div id="repRestantesContainer"></div>
            <div class="form-group"><label>Notas (opcional)</label><textarea id="repNotas"></textarea></div>
            <button class="btn-primary" onclick="window.submitTiendaReport()" style="background:#10b981;"><i class="fas fa-paper-plane"></i> Enviar Informe al Almacén</button>
        </div>`;
    await window.prefillReportData();
};

window.prefillReportData = async function() {
    const periodo = document.getElementById('repPeriodo')?.value || 'dia';
    const rango = document.getElementById('repRangoGroup');
    if (rango) rango.style.display = (periodo === 'rango') ? 'grid' : 'none';

    // Calcular rango de fechas
    const now = new Date();
    let desde = new Date(now), hasta = new Date(now);
    if (periodo === 'semana') desde = new Date(now.getTime() - 7*86400000);
    else if (periodo === 'mes') desde = new Date(now.getTime() - 30*86400000);
    else if (periodo === 'anio') desde = new Date(now.getTime() - 365*86400000);
    else if (periodo === 'rango') {
        const d = document.getElementById('repDesde')?.value, h = document.getElementById('repHasta')?.value;
        if (d) desde = new Date(d); if (h) hasta = new Date(h);
    }

    // Filtrar ventas locales (mySales) en el rango
    const vendidosMap = {};
    (mySales || []).forEach(s => {
        const f = new Date(s.fecha);
        if (f >= desde && f <= new Date(hasta.getTime() + 86399999)) {
            (s.productos || []).forEach(p => {
                if (!vendidosMap[p.productoId]) vendidosMap[p.productoId] = { id: p.productoId, nombre: p.nombre, cantidad: 0, precioTienda: p.precioTienda || 0, precioVenta: p.precioVenta || 0 };
                vendidosMap[p.productoId].cantidad += p.cantidad || 0;
            });
        }
    });
    const vendidos = Object.values(vendidosMap);
    const restantes = myWarehouseProducts.map(p => ({ id: p.id, nombre: p.nombre, cantidad: p.stockTotal }));

    // Render editable
    document.getElementById('repVendidosContainer').innerHTML = vendidos.length === 0 ? '<p>No hay ventas en este período.</p>' :
        `<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cant</th><th>Costo Tienda</th><th>Venta</th></tr></thead><tbody>
        ${vendidos.map((p, i) => `<tr>
            <td>${p.nombre}</td>
            <td><input type="number" id="repVendCant-${i}" value="${p.cantidad}" min="0" style="width:60px;"></td>
            <td><input type="number" id="repVendPT-${i}" value="${p.precioTienda.toFixed(2)}" step="0.01" style="width:80px;"></td>
            <td><input type="number" id="repVendPV-${i}" value="${p.precioVenta.toFixed(2)}" step="0.01" style="width:80px;"></td>
        </tr>`).join('')}
        </tbody></table>`;
    window._repVendidos = vendidos;

    document.getElementById('repRestantesContainer').innerHTML = restantes.length === 0 ? '<p>Sin productos.</p>' :
        `<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background:#f3f4f6;"><th>Producto</th><th>Cantidad</th></tr></thead><tbody>
        ${restantes.map((p, i) => `<tr><td>${p.nombre}</td><td><input type="number" id="repRestCant-${i}" value="${p.cantidad}" min="0" style="width:60px;"></td></tr>`).join('')}
        </tbody></table>`;
    window._repRestantes = restantes;
    window._repPeriodo = periodo;
    window._repDesde = desde.toISOString().split('T')[0];
    window._repHasta = hasta.toISOString().split('T')[0];
};

window.submitTiendaReport = async function() {
    const vendidos = (window._repVendidos || []).map((p, i) => ({
        id: p.id, nombre: p.nombre,
        cantidad: parseInt(document.getElementById(`repVendCant-${i}`)?.value) || 0,
        precioTienda: parseFloat(document.getElementById(`repVendPT-${i}`)?.value) || 0,
        precioVenta: parseFloat(document.getElementById(`repVendPV-${i}`)?.value) || 0
    })).filter(p => p.cantidad > 0);
    const restantes = (window._repRestantes || []).map((p, i) => ({
        id: p.id, nombre: p.nombre,
        cantidad: parseInt(document.getElementById(`repRestCant-${i}`)?.value) || 0
    }));
    const notas = document.getElementById('repNotas').value.trim();
    const report = {
        tiendaId: currentStore.id, tiendaNombre: currentStore.storename,
        periodo: window._repPeriodo, fechaInicio: window._repDesde, fechaFin: window._repHasta,
        productosVendidos: vendidos, productosRestantes: restantes, notas
    };
    try {
        const r = await fetch(`${API_URL}/tienda/informes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) });
        const data = await r.json();
        if (data.success) { alert('Informe enviado al almacén'); window.loadInformesView(); }
        else alert(data.error || 'Error');
    } catch(e) { alert('Error de conexión'); }
};

// ========== ESTADO (TIENDA) ==========
window.loadEstadoView = async function() {
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadHomeView()" style="cursor:pointer;">Inicio</span><span class="breadcrumb-item active">Estado</span>`;
    mainContent.innerHTML = `
        ${renderBackButton('window.loadHomeView()', 'Volver al Inicio')}
        <div class="section-header"><h2><i class="fas fa-chart-line"></i> Estado de la Tienda</h2>
            <div class="header-actions">
                <select id="estadoPeriodo" onchange="window.applyEstadoPeriodo()" style="padding:10px;border-radius:6px;border:2px solid #e5e7eb;">
                    <option value="todo">Todo</option><option value="dia">Hoy</option><option value="semana">Última semana</option>
                    <option value="mes">Último mes</option><option value="anio">Último año</option><option value="rango">Rango</option>
                </select>
                <input type="date" id="estadoDesde" style="display:none;padding:8px;border-radius:6px;border:2px solid #e5e7eb;">
                <input type="date" id="estadoHasta" style="display:none;padding:8px;border-radius:6px;border:2px solid #e5e7eb;">
            </div>
        </div>
        <div id="estadoContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Calculando...</h3></div></div>`;
    await loadEstadoTiendaData();
};

window.applyEstadoPeriodo = function() {
    const p = document.getElementById('estadoPeriodo').value;
    const d = document.getElementById('estadoDesde'), h = document.getElementById('estadoHasta');
    if (p === 'rango') { d.style.display = 'inline-block'; h.style.display = 'inline-block'; }
    else { d.style.display = 'none'; h.style.display = 'none'; }
    loadEstadoTiendaData();
};

async function loadEstadoTiendaData() {
    const periodo = document.getElementById('estadoPeriodo')?.value || 'todo';
    const now = new Date();
    let desde, hasta;
    if (periodo === 'dia') { desde = now.toISOString().split('T')[0]; hasta = desde; }
    else if (periodo === 'semana') { desde = new Date(now.getTime() - 7*86400000).toISOString().split('T')[0]; hasta = now.toISOString().split('T')[0]; }
    else if (periodo === 'mes') { desde = new Date(now.getTime() - 30*86400000).toISOString().split('T')[0]; hasta = now.toISOString().split('T')[0]; }
    else if (periodo === 'anio') { desde = new Date(now.getTime() - 365*86400000).toISOString().split('T')[0]; hasta = now.toISOString().split('T')[0]; }
    else if (periodo === 'rango') { desde = document.getElementById('estadoDesde').value; hasta = document.getElementById('estadoHasta').value; }

    const data = await (await fetch(`${API_URL}/proveedor/estado` + (desde && hasta ? `?desde=${desde}&hasta=${hasta}` : ''))).json();
    // Filtrar solo datos de esta tienda
    const tiendaId = currentStore.id;
    const ranking = (data.rankingTiendas || []).find(t => t.id === tiendaId) || { unidades: 0, recaudado: 0, deuda: currentStore.deuda || 0 };
    const topPropios = (data.topPorTienda && data.topPorTienda[tiendaId]) || [];
    const ventasLocal = [...mySales].filter(s => {
        const f = new Date(s.fecha);
        if (desde && f < new Date(desde)) return false;
        if (hasta && f > new Date(hasta + 'T23:59:59')) return false;
        return true;
    });

    let recaudado = 0, costo = 0, unidades = 0;
    ventasLocal.forEach(s => {
        unidades += (s.productos || []).reduce((a, p) => a + (p.cantidad || 0), 0);
        recaudado += s.totalVenta || 0;
        costo += s.totalCosto || 0;
    });
    const gananciaTienda = recaudado - costo;
    const stockTotal = myWarehouseProducts.reduce((a, p) => a + (p.stockTotal || 0), 0);

    const container = document.getElementById('estadoContainer');
    container.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card"><div class="stat-value">${unidades}</div><div class="stat-label">Unidades vendidas</div></div>
            <div class="stat-card"><div class="stat-value">$${recaudado.toFixed(2)}</div><div class="stat-label">Recaudado</div></div>
            <div class="stat-card"><div class="stat-value">$${costo.toFixed(2)}</div><div class="stat-label">Costo tienda</div></div>
            <div class="stat-card"><div class="stat-value">$${gananciaTienda.toFixed(2)}</div><div class="stat-label">Ganancia tienda</div></div>
            <div class="stat-card"><div class="stat-value">$${(currentStore.deuda || 0).toFixed(2)}</div><div class="stat-label">Deuda con proveedor</div></div>
            <div class="stat-card"><div class="stat-value">${stockTotal}</div><div class="stat-label">Stock en tienda</div></div>
        </div>
        <div class="card-panel"><h3>Top productos (tu tienda)</h3>
            <ul>${topPropios.length === 0 ? '<li>Sin ventas aún</li>' : topPropios.slice(0, 5).map(p => `<li>${p.nombre}: ${p.cantidad}</li>`).join('')}</ul>
        </div>`;
}

// ========== RESTO DE FUNCIONES (Productos, Carrito, Solicitudes, Registro) ==========
async function loadProducts() {
    if (!isAuthenticated) return;
    try {
        const productos = await (await fetch(`${API_URL}/tienda/productos`)).json();
        allCentralProducts = productos;
        displayProducts(productos);
        updateCentralBadge(productos.length);
    } catch (error) { document.getElementById('productsGrid').innerHTML = `<div class="empty-state"><h3>Error de conexión</h3></div>`; }
}
window.loadProducts = loadProducts;

function displayProducts(productos) {
    const container = document.getElementById('productsGrid');
    if (!container) return;
    if (!productos || productos.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No hay productos</h3></div>`; return; }
    container.innerHTML = productos.map(producto => {
        const cantidad = producto.cantidad || 0;
        const stockClass = cantidad < 5 ? 'stock-low' : cantidad < 10 ? 'stock-medium' : 'stock-high';
        const stockText = cantidad < 5 ? 'Bajo Stock' : cantidad < 10 ? 'Stock Medio' : 'Disponible';
        const inCart = cart.find(item => String(item.id) === String(producto.id));
        const cartQty = inCart ? inCart.cantidad : 0;
        const pt = producto.precioTienda || 0, pv = producto.precioVenta || 0;
        return `
            <div class="product-card" data-name="${(producto.nombre||'').toLowerCase()}" data-category="${producto.categoria||''}">
                <div class="product-category">${getCategoryName(producto.categoria)}</div>
                <div class="product-header">
                    <div class="product-name">${producto.nombre}</div>
                </div>
                <div class="product-description">${producto.descripcion || 'Sin descripción'}</div>
                <div class="price-pair">
                    <span class="price-tienda-badge"><i class="fas fa-tag"></i> Costo tienda: $${pt.toFixed(2)}</span>
                    <span class="price-venta-badge"><i class="fas fa-dollar-sign"></i> Precio venta: $${pv.toFixed(2)}</span>
                </div>
                <div class="product-meta">
                    <span><i class="fas fa-cube"></i> ${cantidad} ${producto.unidad || 'u'}</span>
                    <span class="${stockClass} stock-badge">${stockText}</span>
                </div>
                <div class="product-actions">
                    <div class="quantity-selector">
                        <button class="qty-btn" onclick="decreaseQuantity('${producto.id}')">-</button>
                        <input type="number" id="qty-${producto.id}" value="${cartQty || 1}" min="1" max="${cantidad}" class="qty-input" onchange="validateQuantity('${producto.id}', ${cantidad})">
                        <button class="qty-btn" onclick="increaseQuantity('${producto.id}', ${cantidad})">+</button>
                    </div>
                    <button class="btn-small ${inCart ? 'btn-warning' : 'btn-primary'}" onclick="agregarASolicitud('${producto.id}', '${(producto.nombre||'').replace(/'/g,"\\'")}', ${pt}, ${pv}, '${producto.unidad||'unidad'}', '${producto.categoria||''}')">
                        <i class="fas ${inCart ? 'fa-edit' : 'fa-cart-plus'}"></i> ${inCart ? 'Actualizar' : 'Agregar'}
                    </button>
                </div>
                ${inCart ? `<div class="cart-indicator"><i class="fas fa-shopping-cart"></i> En carrito: ${cartQty} ${producto.unidad || 'u'}</div>` : ''}
            </div>`;
    }).join('');
}

window.agregarASolicitud = function(productId, productName, precioTienda, precioVenta, unidad, categoria) {
    const input = document.getElementById(`qty-${productId}`);
    const quantityToAdd = input ? parseInt(input.value) || 1 : 1;
    const existingIndex = cart.findIndex(item => String(item.id) === String(productId));
    if (existingIndex > -1) {
        cart[existingIndex].cantidad += quantityToAdd;
        cart[existingIndex].subtotal = cart[existingIndex].precioTienda * cart[existingIndex].cantidad;
    } else {
        cart.push({ id: String(productId), nombre: productName, precioTienda: parseFloat(precioTienda) || 0, precioVenta: parseFloat(precioVenta) || 0, cantidad: quantityToAdd, unidad: unidad || 'unidad', categoria: categoria || 'otros', subtotal: (parseFloat(precioTienda) || 0) * quantityToAdd });
    }
    localStorage.setItem('tienda_cart', JSON.stringify(cart));
    actualizarBadgeCarrito();
    if (document.querySelector('.breadcrumb-item.active')?.textContent === 'Almacén Central') loadProducts();
    showNotification(`${productName}: +${quantityToAdd}`);
};

function actualizarBadgeCarrito() {
    const totalItems = cart.reduce((sum, item) => sum + item.cantidad, 0);
    const badge = document.getElementById('cartCountBadge'); if (badge) badge.textContent = totalItems;
    const btn = document.querySelector('button[onclick*="verCarrito"]'); if (btn) btn.innerHTML = `<i class="fas fa-shopping-cart"></i> Carrito (${totalItems})`;
}
window.decreaseQuantity = function(pid) { const i = document.getElementById(`qty-${pid}`); if (i && parseInt(i.value) > 1) i.value = parseInt(i.value) - 1; };
window.increaseQuantity = function(pid, max) { const i = document.getElementById(`qty-${pid}`); if (i && parseInt(i.value) < max) i.value = parseInt(i.value) + 1; };
window.validateQuantity = function(pid, max) { const i = document.getElementById(`qty-${pid}`); if (i) { let v = parseInt(i.value); if (isNaN(v) || v < 1) v = 1; if (v > max) v = max; i.value = v; } };

window.verCarrito = function() {
    if (cart.length === 0) return alert('Carrito vacío.');
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadAlmacenCentralView()" style="cursor:pointer;">Almacén Central</span><span class="breadcrumb-item active">Carrito</span>`;
    const total = cart.reduce((sum, item) => sum + item.subtotal, 0);
    mainContent.innerHTML = `
        ${renderBackButton('window.loadAlmacenCentralView()', 'Volver al Almacén Central')}
        <div class="section-header"><h2><i class="fas fa-shopping-cart"></i> Carrito de Solicitud</h2>
            <div class="header-actions"><button class="btn-primary" onclick="window.vaciarCarrito()" style="width:auto;padding:10px 20px;background:#ef4444;"><i class="fas fa-trash"></i> Vaciar</button></div>
        </div>
        <div class="cart-container">
            <div class="cart-items">${cart.map((item, index) => `
                <div class="cart-item">
                    <div class="cart-item-info"><h4>${item.nombre}</h4><p>Costo tienda: $${item.precioTienda.toFixed(2)} / Venta: $${item.precioVenta.toFixed(2)}</p><span class="product-category">${getCategoryName(item.categoria)}</span></div>
                    <div class="cart-item-quantity">
                        <div class="quantity-selector">
                            <button class="qty-btn" onclick="updateCartQuantity(${index}, -1)">-</button>
                            <input type="number" id="cart-qty-${index}" value="${item.cantidad}" min="1" class="qty-input">
                            <button class="qty-btn" onclick="updateCartQuantity(${index}, 1)">+</button>
                        </div>
                        <button class="btn-small btn-danger" onclick="removeFromCart(${index})"><i class="fas fa-trash"></i></button>
                    </div>
                    <div class="cart-item-subtotal">$${item.subtotal.toFixed(2)}</div>
                </div>`).join('')}</div>
            <div class="cart-summary">
                <div class="summary-row"><span>Total</span><strong>$${total.toFixed(2)}</strong></div>
                <textarea id="comentariosSolicitud" placeholder="Comentarios (opcional)" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;margin:15px 0;min-height:90px;"></textarea>
                <button class="btn-primary" onclick="enviarSolicitud()" style="width:100%;padding:15px;font-size:18px;background:#10b981;"><i class="fas fa-paper-plane"></i> Enviar Solicitud</button>
            </div>
        </div>`;
};

window.updateCartQuantity = function(index, change) {
    const input = document.getElementById(`cart-qty-${index}`);
    if (input) {
        let newValue = parseInt(input.value) + change; if (newValue < 1) newValue = 1;
        input.value = newValue; cart[index].cantidad = newValue;
        cart[index].subtotal = cart[index].precioTienda * newValue;
        document.querySelectorAll('.cart-item-subtotal')[index].textContent = `$${cart[index].subtotal.toFixed(2)}`;
        const total = cart.reduce((sum, i) => sum + i.subtotal, 0);
        document.querySelector('.cart-summary .summary-row strong').textContent = `$${total.toFixed(2)}`;
        localStorage.setItem('tienda_cart', JSON.stringify(cart)); actualizarBadgeCarrito();
    }
};
window.removeFromCart = function(index) { cart.splice(index, 1); localStorage.setItem('tienda_cart', JSON.stringify(cart)); actualizarBadgeCarrito(); window.verCarrito(); };
window.vaciarCarrito = function() { if (confirm('¿Vaciar carrito?')) { cart = []; localStorage.removeItem('tienda_cart'); actualizarBadgeCarrito(); window.loadAlmacenCentralView(); } };

window.enviarSolicitud = async function() {
    if (cart.length === 0) return alert('Carrito vacío');
    const comentarios = document.getElementById('comentariosSolicitud').value;
    const total = cart.reduce((sum, i) => sum + i.subtotal, 0);
    const solicitud = {
        tiendaId: currentStore.id,
        productos: cart.map(item => ({ id: parseInt(item.id), nombre: item.nombre, precioTienda: item.precioTienda, precioVenta: item.precioVenta, cantidad: item.cantidad, unidad: item.unidad, categoria: item.categoria })),
        total, comentarios
    };
    try {
        const response = await fetch(`${API_URL}/tienda/solicitudes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(solicitud) });
        const data = await response.json();
        if (data.success) { cart = []; localStorage.removeItem('tienda_cart'); actualizarBadgeCarrito(); alert(`¡Solicitud enviada! #${data.solicitud.id}`); window.loadSolicitudesView(); }
        else alert(data.error || 'Error');
    } catch (e) { alert('Error de conexión'); }
};

async function loadMisSolicitudes() {
    try {
        const solicitudes = await (await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes`)).json();
        displayMisSolicitudes(solicitudes); updateSolicitudesBadge(solicitudes.length);
    } catch (e) { document.getElementById('requestsContainer').innerHTML = `<div class="empty-state"><h3>Error</h3></div>`; }
}

function displayMisSolicitudes(solicitudes) {
    const container = document.getElementById('requestsContainer');
    if (!solicitudes || solicitudes.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-list"></i><h3>No tienes solicitudes</h3></div>`; return; }
    solicitudes.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `<div class="requests-grid">` + solicitudes.map(s => {
        const estadoColor = s.estado === 'aceptada' ? '#10b981' : s.estado === 'rechazada' ? '#ef4444' : s.estado === 'modificada' ? '#3b82f6' : '#f59e0b';
        const bgColor = s.estado === 'aceptada' ? '#d1fae5' : s.estado === 'rechazada' ? '#fee2e2' : s.estado === 'modificada' ? '#dbeafe' : '#fef3c7';
        return `
            <div class="request-card" style="border-left-color:${estadoColor};">
                <div class="request-header"><h4>Solicitud #${s.id}</h4><span class="request-date">${new Date(s.fecha).toLocaleDateString()}</span></div>
                <div class="request-status" style="background:${bgColor};color:${estadoColor};">${s.estado.toUpperCase()}</div>
                <div class="request-products"><strong>Productos:</strong><ul>${(s.productos || []).map(p => `<li>${p.nombre} - ${p.cantidad} ${p.unidad}</li>`).join('')}</ul></div>
                <div class="request-footer"><strong>Total:</strong> $${(s.total || 0).toFixed(2)}</div>
                <div class="request-actions"><button class="btn-small btn-danger" onclick="window.deleteSolicitudTienda(${s.id})"><i class="fas fa-trash"></i> Eliminar</button></div>
            </div>`;
    }).join('') + '</div>';
}

window.deleteSolicitudTienda = async function(id) {
    if (!confirm('¿Eliminar solicitud?')) return;
    await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes/${id}`, { method: 'DELETE' });
    window.loadSolicitudesView();
};

async function loadMiAlmacenProducts(silent = false) {
    try {
        const productos = await (await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`)).json();
        const map = new Map();
        (productos || []).forEach(p => {
            const key = String(p.id);
            if (!map.has(key)) map.set(key, { id: p.id, nombre: p.nombre, descripcion: p.descripcion || '', precioCompra: p.precioCompra, precioTienda: parseFloat(p.precioTienda) || 0, precioVenta: parseFloat(p.precioVenta) || 0, unidad: p.unidad || 'unidad', categoria: p.categoria || 'otros', stockTotal: 0, fechaAprobacion: p.fechaAprobacion, icono: getCategoryIcon(p.categoria) });
            const existing = map.get(key);
            existing.stockTotal += parseInt(p.cantidadAprobada) || 0;
            if (p.fechaAprobacion && (!existing.fechaAprobacion || new Date(p.fechaAprobacion) > new Date(existing.fechaAprobacion))) existing.fechaAprobacion = p.fechaAprobacion;
        });
        myWarehouseProducts = Array.from(map.values());
        applyWarehouseStockFromStorage();
        updateMiAlmacenBadge(myWarehouseProducts.length);
    } catch (e) { if (!silent) document.getElementById('miAlmacenGrid').innerHTML = `<div class="empty-state"><h3>Error</h3></div>`; }
}

async function loadRegistroActividades() {
    try {
        const acts = await (await fetch(`${API_URL}/tienda/${currentStore.id}/registro-actividades`)).json();
        const container = document.getElementById('activitiesContainer');
        if (!acts || acts.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-history"></i><h3>No hay actividades</h3></div>`; return; }
        container.innerHTML = `<div class="timeline">` + acts.map(a => `
            <div class="timeline-item">
                <div class="timeline-marker" style="background:#667eea;"><i class="fas fa-history"></i></div>
                <div class="timeline-content"><div class="timeline-header"><h4>${a.detalles}</h4><span class="timeline-date">${new Date(a.fecha).toLocaleString()}</span></div><div class="timeline-body">${a.comentarios || ''}</div></div>
            </div>`).join('') + '</div>';
        updateRegistroBadge(acts.length);
    } catch (e) { document.getElementById('activitiesContainer').innerHTML = `<div class="empty-state"><h3>Error</h3></div>`; }
}

// ========== AUXILIARES Y STORAGE ==========
function filterProducts(searchTerm, category) {
    const term = (searchTerm || '').toLowerCase().trim();
    document.querySelectorAll('#productsGrid .product-card').forEach(card => {
        const name = card.getAttribute('data-name') || '', cat = card.getAttribute('data-category') || '';
        card.style.display = ((term === '' || name.includes(term)) && (category === '' || cat.includes(category.toLowerCase()))) ? 'block' : 'none';
    });
}
function getTotalSalesCartItems() { return salesCart.reduce((sum, c) => sum + c.items.reduce((s, i) => s + i.cantidad, 0), 0); }

async function updateCentralBadge(count) { if (count === undefined) { try { const r = await fetch(`${API_URL}/tienda/productos`); if (r.ok) count = (await r.json()).length; } catch(e){} } const b = document.getElementById('centralBadge'); if (b) b.textContent = `${count || 0} productos`; }
async function updateMiAlmacenBadge(count) { if (count === undefined && currentStore) { try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`); if (r.ok) { const ps = await r.json(); count = new Set((ps||[]).map(p=>String(p.id))).size; } } catch(e){} } const b = document.getElementById('miAlmacenBadge'); if (b) b.textContent = `${count || 0} productos`; }
async function updateSolicitudesBadge(count) { if (count === undefined && currentStore) { try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes`); if (r.ok) count = (await r.json()).length; } catch(e){} } const b = document.getElementById('solicitudesBadge'); if (b) b.textContent = `${count || 0} solicitudes`; }
async function updateVentasBadge(count) { if (count === undefined) count = getTotalSalesCartItems(); const b = document.getElementById('ventasBadge'); if (b) b.textContent = count > 0 ? `${count} en carrito` : `${mySales.length} ventas`; }
async function updateRegistroBadge(count) { if (count === undefined && currentStore) { try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/registro-actividades`); if (r.ok) count = (await r.json()).length; } catch(e){} } const b = document.getElementById('registroBadge'); if (b) b.textContent = `${count || 0} actividades`; }
async function updateInformesBadge(count) { if (count === undefined && currentStore) { try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/informes`); if (r.ok) count = (await r.json()).length; } catch(e){} } const b = document.getElementById('informesBadge'); if (b) b.textContent = `${count || 0} informes`; }

function showNotification(message) {
    const n = document.createElement('div');
    n.className = 'notification';
    n.innerHTML = `<i class="fas fa-check-circle"></i><span>${message}</span>`;
    n.style.cssText = `position:fixed;top:20px;right:20px;background:#10b981;color:white;padding:15px 20px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.2);z-index:10000;display:flex;align-items:center;gap:10px;`;
    document.body.appendChild(n);
    setTimeout(() => n.remove(), 3500);
}
window.solicitarProductos = () => cart.length > 0 ? window.verCarrito() : window.loadAlmacenCentralView();

function loadSalesHistory() {
    const container = document.getElementById('salesHistoryContainer');
    if (!container) return;
    if (!mySales || mySales.length === 0) { container.innerHTML = `<div class="empty-state"><i class="fas fa-receipt"></i><h3>Sin ventas</h3></div>`; return; }
    const sorted = [...mySales].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `<div class="sales-list">` + sorted.map(s => {
        const prods = s.productos || [];
        return `
            <div class="sale-item">
                <div class="sale-item-info"><strong>${s.cliente || 'Cliente General'}</strong><span>${prods.map(p => `${p.nombre} x${p.cantidad} ${p.unidad}`).join(', ')}</span>${s.nota ? `<span class="sale-note">${s.nota}</span>` : ''}</div>
                <div class="sale-item-right"><div class="sale-total">$${(s.totalVenta || 0).toFixed(2)}</div><div class="sale-date">${new Date(s.fecha).toLocaleString()}</div></div>
            </div>`;
    }).join('') + `</div>`;
}

function saveSalesToStorage() { if (!currentStore) return; localStorage.setItem('tienda_sales_' + currentStore.id, JSON.stringify(mySales)); }
function loadSalesFromStorage() { if (!currentStore) return; const saved = localStorage.getItem('tienda_sales_' + currentStore.id); if (saved) { try { mySales = JSON.parse(saved); } catch (e) { mySales = []; } } else mySales = []; }
function saveSalesCartToStorage() { if (!currentStore) return; localStorage.setItem('tienda_sales_cart_' + currentStore.id, JSON.stringify(salesCart)); }
function loadSalesCartFromStorage() { if (!currentStore) return; const saved = localStorage.getItem('tienda_sales_cart_' + currentStore.id); if (saved) { try { salesCart = JSON.parse(saved); } catch (e) { salesCart = []; } } else salesCart = []; }
function saveWarehouseStockToStorage() { if (!currentStore) return; const stockMap = {}; myWarehouseProducts.forEach(p => { stockMap[p.id] = p.stockTotal; }); localStorage.setItem('tienda_warehouse_stock_' + currentStore.id, JSON.stringify(stockMap)); }
function applyWarehouseStockFromStorage() { if (!currentStore) return; const saved = localStorage.getItem('tienda_warehouse_stock_' + currentStore.id); if (!saved) return; try { const stockMap = JSON.parse(saved); myWarehouseProducts.forEach(p => { if (stockMap[p.id] !== undefined) p.stockTotal = stockMap[p.id]; }); } catch (e) {} }

function loadCartFromStorage() { const saved = localStorage.getItem('tienda_cart'); if (saved) { try { cart = JSON.parse(saved); } catch(e) { cart = []; } } }

function tryAutoLogin() {
    const saved = localStorage.getItem('tienda_credentials');
    if (saved) {
        try {
            const creds = JSON.parse(saved);
            document.getElementById('loginUsername').value = creds.username || '';
            document.getElementById('loginPassword').value = creds.password || '';
            setTimeout(() => document.querySelector('#loginForm button[type="submit"]')?.click(), 500);
        } catch(e) {}
    }
    loadCartFromStorage();
}

function startPeriodicUpdates() {
    setInterval(async () => {
        if (!isAuthenticated) return;
        await checkConnection();
        const active = document.querySelector('.breadcrumb-item.active')?.textContent;
        if (active === 'Almacén Central') await loadProducts();
        if (active === 'Mi Almacén') { await loadMiAlmacenProducts(true); renderWarehouseGrid(); }
        if (active === 'Ventas') { await loadMiAlmacenProducts(true); renderSalesCart(); loadSalesHistory(); }
    }, 30000);
}

// Envío automático de informe a las 21:00 (mientras la PWA esté abierta; fase 2 = backend cron)
function scheduleAutoReport() {
    setInterval(() => {
        if (!isAuthenticated) return;
        const now = new Date();
        const key = 'last_auto_report_' + currentStore.id;
        const today = now.toISOString().split('T')[0];
        if (now.getHours() === 21 && now.getMinutes() === 0 && localStorage.getItem(key) !== today) {
            localStorage.setItem(key, today);
            autoGenerateAndSendReport();
        }
    }, 60000);
}

async function autoGenerateAndSendReport() {
    try {
        const hoy = new Date().toISOString().split('T')[0];
        const ventas = [...mySales].filter(s => s.fecha.startsWith(hoy));
        const vendidosMap = {};
        ventas.forEach(s => (s.productos || []).forEach(p => {
            if (!vendidosMap[p.productoId]) vendidosMap[p.productoId] = { id: p.productoId, nombre: p.nombre, cantidad: 0, precioTienda: p.precioTienda || 0, precioVenta: p.precioVenta || 0 };
            vendidosMap[p.productoId].cantidad += p.cantidad || 0;
        }));
        const report = {
            tiendaId: currentStore.id, tiendaNombre: currentStore.storename,
            periodo: 'dia', fechaInicio: hoy, fechaFin: hoy,
            productosVendidos: Object.values(vendidosMap),
            productosRestantes: myWarehouseProducts.map(p => ({ id: p.id, nombre: p.nombre, cantidad: p.stockTotal })),
            notas: 'Informe automático 21:00'
        };
        await fetch(`${API_URL}/tienda/informes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) });
        showNotification('Informe diario enviado automáticamente');
    } catch(e) {}
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferredPrompt = e;
    const btn = document.getElementById('installBtn');
    if (btn) { btn.style.display = 'block'; btn.addEventListener('click', () => { btn.style.display = 'none'; deferredPrompt.prompt(); deferredPrompt.userChoice.then(() => deferredPrompt = null); }); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

document.addEventListener('DOMContentLoaded', () => {
    tryAutoLogin();
    scheduleAutoReport();
});
