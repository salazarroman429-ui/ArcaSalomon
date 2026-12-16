// app-tienda.js - Tienda PWA Completa
const API_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:3000/api'
    : window.location.origin + '/api';

let deferredPrompt;
let isAuthenticated = false;
let currentStore = null;
let authHeaders = {};
let cart = [];                // Carrito de solicitudes al proveedor
let salesCart = [];           // Carrito de ventas agrupado por clientes
let allCentralProducts = [];
let myWarehouseProducts = [];
let mySales = [];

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
        const response = await fetch(`${API_URL}/tienda/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();

        if (data.success) {
            isAuthenticated = true;
            currentStore = data.store;
            authHeaders = { username, password };
            loginContainer.style.display = 'none';
            dashboard.style.display = 'block';
            loadSalesFromStorage();
            loadSalesCartFromStorage();
            loadHomeView();
            checkConnection();
            startPeriodicUpdates();
            localStorage.setItem('tienda_credentials', JSON.stringify({ username, password, store: currentStore }));
            showNotification(`¡Bienvenido, ${currentStore.storename}!`);
        } else {
            showError(loginError, data.error || 'Credenciales incorrectas');
        }
    } catch (error) {
        showError(loginError, 'Error de conexión con el servidor');
    }
});

// ========== LOGOUT ==========
logoutBtn?.addEventListener('click', () => {
    isAuthenticated = false;
    currentStore = null;
    authHeaders = {};
    cart = [];
    salesCart = [];
    myWarehouseProducts = [];
    mySales = [];
    dashboard.style.display = 'none';
    loginContainer.style.display = 'block';
    document.getElementById('loginPassword').value = '';
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = '';
    localStorage.removeItem('tienda_credentials');
    localStorage.removeItem('tienda_cart');
});

// ========== CONEXIÓN ==========
async function checkConnection() {
    if (!isAuthenticated) return;
    const indicator = document.getElementById('connectionIndicator');
    try {
        const response = await fetch(`${API_URL}/status`);
        if (response.ok) {
            if (indicator) {
                indicator.className = 'store-connection-badge online';
                indicator.innerHTML = '<i class="fas fa-wifi"></i> Conectado al Proveedor';
            }
            return true;
        }
    } catch (error) {}
    if (indicator) {
        indicator.className = 'store-connection-badge offline';
        indicator.innerHTML = '<i class="fas fa-wifi-slash"></i> Desconectado del Proveedor';
    }
    return false;
}

function showError(element, message) {
    element.textContent = message;
    element.style.display = 'block';
    setTimeout(() => { element.style.display = 'none'; }, 3500);
}

// ========== BOTÓN ATRÁS ==========
function renderBackButton(targetAction = 'window.loadHomeView()', text = 'Volver') {
    return `<button class="btn-back" onclick="${targetAction}"><i class="fas fa-arrow-left"></i> ${text}</button>`;
}

// ========== VISTA PRINCIPAL (REDISEÑADA SEGÚN IMAGEN) ==========
function loadHomeView() {
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = `
        <div class="store-info-card">
            <div class="store-header">
                <h3><i class="fas fa-store-alt"></i> ${currentStore.storename}</h3>
                <div id="connectionIndicator" class="store-connection-badge online">
                    <i class="fas fa-wifi"></i> Conectado al Proveedor
                </div>
            </div>
            <p><i class="fas fa-user"></i> Usuario: ${currentStore.username}</p>
            <p><i class="fas fa-calendar"></i> Último acceso: ${new Date().toLocaleDateString()}</p>
            <p><i class="fas fa-info-circle"></i> ID Tienda: ${currentStore.id}</p>
        </div>
        <div class="menu-grid">
            <div class="menu-card" onclick="window.loadMiAlmacenView()">
                <div class="menu-icon"><i class="fas fa-warehouse"></i></div>
                <div class="menu-name">Mi Almacén</div>
                <div class="menu-badge" id="miAlmacenBadge">...</div>
            </div>
            <div class="menu-card" onclick="window.loadAlmacenCentralView()">
                <div class="menu-icon"><i class="fas fa-building"></i></div>
                <div class="menu-name">Central</div>
                <div class="menu-badge" id="centralBadge">...</div>
            </div>
            <div class="menu-card" onclick="window.loadSolicitudesView()">
                <div class="menu-icon"><i class="fas fa-clipboard-list"></i></div>
                <div class="menu-name">Solicitudes</div>
                <div class="menu-badge" id="solicitudesBadge">Ver</div>
            </div>
            <div class="menu-card" onclick="window.loadVentasView()">
                <div class="menu-icon"><i class="fas fa-cash-register"></i></div>
                <div class="menu-name">Ventas</div>
                <div class="menu-badge" id="ventasBadge">Ver</div>
            </div>
            <div class="menu-card" onclick="window.loadRegistroView()">
                <div class="menu-icon"><i class="fas fa-history"></i></div>
                <div class="menu-name">Registro</div>
                <div class="menu-badge" id="registroBadge">Ver</div>
            </div>
        </div>
    `;
    checkConnection();
    updateCentralBadge();
    updateMiAlmacenBadge();
    updateSolicitudesBadge();
    updateVentasBadge();
    updateRegistroBadge();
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
                <button class="btn-primary" onclick="window.loadAlmacenCentralView()" style="width:auto;padding:10px 20px;">
                    <i class="fas fa-building"></i> Ir al Central
                </button>
                <button class="btn-primary" onclick="window.loadVentasView()" style="width:auto;padding:10px 20px;background:#10b981;">
                    <i class="fas fa-cash-register"></i> Ventas
                </button>
            </div>
        </div>
        <div class="warehouse-filters">
            <input type="text" id="whSearch" placeholder="Buscar por nombre..." oninput="window.applyWarehouseFilters()">
            <select id="whCategory" onchange="window.applyWarehouseFilters()">
                <option value="">Todas las categorías</option>
                <option value="confituras">Confituras</option>
                <option value="alimentos">Alimentos</option>
                <option value="utiles">Utiles del Hogar</option>
                <option value="otros">Otros</option>
            </select>
            <select id="whSort" onchange="window.applyWarehouseFilters()">
                <option value="recientes">Agregados recientemente</option>
                <option value="nombre">Nombre (A-Z)</option>
                <option value="precio">Precio (menor a mayor)</option>
            </select>
        </div>
        <div class="warehouse-grid" id="miAlmacenGrid"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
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
    else if (sort === 'precio') list.sort((a, b) => (a.precio || 0) - (b.precio || 0));

    if (list.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-warehouse"></i><h3>Sin productos</h3></div>`;
        return;
    }

    container.innerHTML = list.map(p => {
        const stock = p.stockTotal || 0;
        const reserved = getReservedStockByProduct(p.id);
        const libre = Math.max(0, stock - reserved);
        const stockClass = stock < 5 ? 'stock-low' : stock < 10 ? 'stock-medium' : 'stock-high';
        return `
            <div class="warehouse-card" onclick="window.openAddToSaleModal('${p.id}')">
                <div class="warehouse-icon"><i class="fas ${p.icono || 'fa-box'}"></i></div>
                <div class="warehouse-name">${p.nombre}</div>
                <div class="warehouse-price">$${(p.precio || 0).toFixed(2)}</div>
                <div class="warehouse-stock ${stockClass}"><i class="fas fa-cube"></i> ${stock} ${p.unidad || 'u'}</div>
                ${reserved > 0 ? `<div class="warehouse-reserved">${libre} libres (${reserved} en carrito)</div>` : ''}
                <div class="warehouse-add-hint"><i class="fas fa-cart-plus"></i> Vender</div>
            </div>
        `;
    }).join('');
}

// ========== STOCK COMPROMETIDO / LIBRE ==========
function getReservedStockByProduct(productId, excludeClientId = null) {
    let total = 0;
    salesCart.forEach(c => {
        if (excludeClientId && c.clienteId === excludeClientId) return;
        c.items.forEach(i => {
            if (String(i.id) === String(productId)) total += i.cantidad;
        });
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
                <span>$${(product.precio || 0).toFixed(2)} / ${product.unidad || 'u'} • Stock total: ${product.stockTotal}</span>
                ${reserved > 0 ? `<span class="reserved-warning"><i class="fas fa-info-circle"></i> ${reserved} ${product.unidad || 'u'} reservadas en el carrito. Libres: <strong>${libre}</strong></span>` : ''}
            </div>
            <div class="form-group">
                <label>Cantidad</label>
                <input type="number" id="modalQty" min="1" max="${libre}" value="1" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
            </div>
            <div class="form-group">
                <label>Destino de la venta</label>
                <select id="modalClientMode" onchange="window.toggleNewClientInput()" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
                    <option value="new">Venta nueva (nuevo cliente)</option>
                    ${existingClients.map(c => `<option value="${c.id}">Agregar a: ${c.nombre}</option>`).join('')}
                </select>
            </div>
            <div class="form-group" id="newClientNameGroup">
                <label>Nombre del cliente (opcional)</label>
                <input type="text" id="modalClientName" placeholder="Ej: Karla, María... (si se deja vacío será Cliente N)" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
            </div>
            <button class="btn-primary" onclick="window.confirmAddToSalesCart('${product.id}')" style="width:100%;background:#10b981;" ${libre <= 0 ? 'disabled' : ''}>
                <i class="fas fa-check"></i> ${libre <= 0 ? 'Sin stock libre' : 'Agregar al Carrito de Ventas'}
            </button>
        </div>
    `;
    document.body.appendChild(modal);
    window.toggleNewClientInput();
};

window.toggleNewClientInput = function() {
    const mode = document.getElementById('modalClientMode')?.value;
    const group = document.getElementById('newClientNameGroup');
    const productId = document.querySelector('#addToSaleModal button.btn-primary')?.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
    if (group) group.style.display = (mode === 'new') ? 'block' : 'none';
    if (productId) {
        const maxAvailable = mode === 'new'
            ? getAvailableStockForClient(productId, null)
            : getAvailableStockForClient(productId, mode);
        const qtyInput = document.getElementById('modalQty');
        if (qtyInput) {
            qtyInput.max = maxAvailable;
            if (parseInt(qtyInput.value) > maxAvailable) qtyInput.value = Math.max(1, maxAvailable);
        }
    }
};

window.confirmAddToSalesCart = function(productId) {
    const product = myWarehouseProducts.find(p => String(p.id) === String(productId));
    if (!product) return;

    const mode = document.getElementById('modalClientMode')?.value;
    const qty = parseInt(document.getElementById('modalQty')?.value) || 0;
    if (qty < 1) return alert('Cantidad inválida');

    const maxAllowed = getAvailableStockForClient(productId, mode === 'new' ? null : mode);
    if (qty > maxAllowed) {
        return alert(`Stock libre insuficiente. Disponible para este destino: ${maxAllowed} ${product.unidad || 'u'} (el resto está reservado en el carrito).`);
    }

    const customName = (document.getElementById('modalClientName')?.value || '').trim();
    let clientId, clientName;

    if (mode === 'new') {
        clientId = 'cli_' + Date.now() + '_' + Math.floor(Math.random()*1000);
        clientName = customName || `Cliente ${salesCart.length + 1}`;
        salesCart.push({ clienteId: clientId, clienteNombre: clientName, items: [], total: 0 });
    } else {
        const existing = salesCart.find(c => c.clienteId === mode);
        if (!existing) return alert('Cliente no encontrado');
        clientId = existing.clienteId;
        clientName = existing.clienteNombre;
    }

    const client = salesCart.find(c => c.clienteId === clientId);
    const existingItem = client.items.find(i => String(i.id) === String(productId));

    if (existingItem) {
        existingItem.cantidad += qty;
        existingItem.subtotal = existingItem.precio * existingItem.cantidad;
    } else {
        client.items.push({
            id: String(product.id),
            nombre: product.nombre,
            precio: parseFloat(product.precio) || 0,
            cantidad: qty,
            unidad: product.unidad || 'unidad',
            categoria: product.categoria || 'otros',
            subtotal: (parseFloat(product.precio) || 0) * qty
        });
    }

    client.total = client.items.reduce((s, i) => s + i.subtotal, 0);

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
                <button class="btn-primary" onclick="window.loadProducts()" style="width:auto;padding:10px 20px;">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
                <button class="btn-primary" onclick="window.verCarrito()" style="width:auto;padding:10px 20px;background:#f59e0b;">
                    <i class="fas fa-shopping-cart"></i> Carrito (<span id="cartCountBadge">${cart.reduce((s,i)=>s+i.cantidad,0)}</span>)
                </button>
            </div>
        </div>
        <div class="filters" style="margin-bottom:20px;display:flex;gap:10px;">
            <input type="text" id="searchInput" placeholder="Buscar productos..." style="flex:1;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
            <select id="categoryFilter" style="padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
                <option value="">Todas las categorías</option>
                <option value="confituras">Confituras</option>
                <option value="alimentos">Alimentos</option>
                <option value="utiles">Utiles del Hogar</option>
                <option value="otros">Otros</option>
            </select>
        </div>
        <div class="products-grid" id="productsGrid"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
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
                <button class="btn-primary" onclick="window.solicitarProductos()" style="width:auto;padding:10px 20px;background:#10b981;">
                    <i class="fas fa-plus"></i> Nueva Solicitud
                </button>
                <button class="btn-primary" onclick="window.loadSolicitudesView()" style="width:auto;padding:10px 20px;">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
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
            <div class="header-actions">
                <button class="btn-primary" onclick="window.loadRegistroView()" style="width:auto;padding:10px 20px;">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
            </div>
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
                <button class="btn-primary" onclick="window.loadVentasView()" style="width:auto;padding:10px 20px;">
                    <i class="fas fa-sync-alt"></i> Actualizar
                </button>
                <button class="btn-primary" onclick="window.loadMiAlmacenView()" style="width:auto;padding:10px 20px;background:#3b82f6;">
                    <i class="fas fa-warehouse"></i> Ir a Mi Almacén
                </button>
            </div>
        </div>
        <div class="sales-container">
            <div class="sales-cart-panel">
                <h3><i class="fas fa-shopping-cart"></i> Carrito de Ventas (por cliente)</h3>
                <div id="salesCartContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
                <div class="sales-cart-footer">
                    <div class="sales-cart-total">Total general: <strong id="salesCartTotal">$0.00</strong></div>
                    <textarea id="saleGeneralNote" placeholder="Nota general para estas ventas (opcional)" style="width:100%;padding:10px;border-radius:8px;border:2px solid #e5e7eb;margin:10px 0;"></textarea>
                    <div style="display:flex;gap:10px;flex-wrap:wrap;">
                        <button class="btn-primary" onclick="window.confirmAllSales()" style="flex:1;background:#10b981;">
                            <i class="fas fa-check"></i> Confirmar todas
                        </button>
                        <button class="btn-primary" onclick="window.clearSalesCart()" style="flex:1;background:#ef4444;">
                            <i class="fas fa-trash"></i> Vaciar carrito
                        </button>
                    </div>
                </div>
            </div>
            <div class="sales-history-card">
                <h3><i class="fas fa-receipt"></i> Historial de Ventas</h3>
                <div id="salesHistoryContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
            </div>
        </div>
    `;
    await loadMiAlmacenProducts(true);
    renderSalesCart();
    loadSalesHistory();
};

function renderSalesCart() {
    const container = document.getElementById('salesCartContainer');
    const totalEl = document.getElementById('salesCartTotal');
    if (!container) return;

    if (!salesCart || salesCart.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-cart-plus"></i><h3>Carrito vacío</h3><p>Ve a <strong>Mi Almacén</strong> y toca un producto para agregarlo.</p></div>`;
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
                        <button class="btn-small accept-btn" onclick="window.acceptClientSale('${client.clienteId}')" title="Aceptar venta de este cliente">
                            <i class="fas fa-check"></i> Aceptar
                        </button>
                        <button class="btn-small reject-btn" onclick="window.rejectClientSale('${client.clienteId}')" title="Rechazar venta de este cliente">
                            <i class="fas fa-times"></i> Rechazar
                        </button>
                    </div>
                </div>
                <div class="sales-client-items">
                    ${client.items.map(item => {
                        const maxAllowed = getAvailableStockForClient(item.id, client.clienteId) + item.cantidad;
                        return `
                            <div class="sales-item-row">
                                <div>
                                    <strong>${item.nombre}</strong>
                                    <span>$${item.precio.toFixed(2)} / ${item.unidad}</span>
                                </div>
                                <div class="qty-ctrl">
                                    <button onclick="window.updateSalesItemQty('${client.clienteId}','${item.id}',-1)">-</button>
                                    <span>${item.cantidad}</span>
                                    <button onclick="window.updateSalesItemQty('${client.clienteId}','${item.id}',1)" ${item.cantidad >= maxAllowed ? 'disabled' : ''}>+</button>
                                </div>
                                <div class="item-subtotal">$${item.subtotal.toFixed(2)}</div>
                                <button class="btn-small btn-danger" onclick="window.removeSalesCartItem('${client.clienteId}','${item.id}')"><i class="fas fa-times"></i></button>
                            </div>
                        `;
                    }).join('')}
                </div>
                <div class="sales-client-total">Total cliente: <strong>$${client.total.toFixed(2)}</strong></div>
            </div>
        `;
    }).join('');

    if (totalEl) totalEl.textContent = `$${generalTotal.toFixed(2)}`;
}

window.renameSalesClient = function(clienteId, newName) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (client) {
        client.clienteNombre = newName.trim() || client.clienteNombre;
        saveSalesCartToStorage();
    }
};

window.acceptClientSale = async function(clienteId) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;

    // Validar stock real por si acaso
    for (const item of client.items) {
        const prod = myWarehouseProducts.find(p => String(p.id) === String(item.id));
        if (!prod || prod.stockTotal < item.cantidad) {
            return alert(`Stock insuficiente para ${item.nombre}. Disponible: ${prod ? prod.stockTotal : 0}`);
        }
    }

    const generalNote = (document.getElementById('saleGeneralNote')?.value || '').trim();
    const sale = {
        id: Date.now() + Math.random(),
        cliente: client.clienteNombre,
        productos: client.items.map(i => ({
            productoId: i.id,
            nombre: i.nombre,
            precio: i.precio,
            cantidad: i.cantidad,
            unidad: i.unidad,
            subtotal: i.subtotal
        })),
        total: client.total,
        nota: generalNote,
        fecha: new Date().toISOString()
    };
    mySales.push(sale);

    // Descontar stock
    client.items.forEach(i => {
        const prod = myWarehouseProducts.find(p => String(p.id) === String(i.id));
        if (prod) prod.stockTotal = Math.max(0, prod.stockTotal - i.cantidad);
    });

    // Eliminar solo ese cliente del carrito
    salesCart = salesCart.filter(c => c.clienteId !== clienteId);

    saveSalesToStorage();
    saveWarehouseStockToStorage();
    saveSalesCartToStorage();

    await loadMiAlmacenProducts(true);
    renderSalesCart();
    loadSalesHistory();
    updateMiAlmacenBadge(myWarehouseProducts.length);
    updateVentasBadge(getTotalSalesCartItems());

    alert(`Venta de ${client.clienteNombre} aceptada y registrada.`);
};

window.rejectClientSale = function(clienteId) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;
    if (!confirm(`¿Rechazar la venta de ${client.clienteNombre}? Se liberará el stock reservado.`)) return;
    salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    saveSalesCartToStorage();
    renderSalesCart();
    updateVentasBadge(getTotalSalesCartItems());
    showNotification(`Venta de ${client.clienteNombre} rechazada. Stock liberado.`);
};

window.removeSalesClient = function(clienteId) {
    salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    saveSalesCartToStorage();
    renderSalesCart();
    updateVentasBadge(getTotalSalesCartItems());
};

window.updateSalesItemQty = function(clienteId, productId, delta) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;
    const item = client.items.find(i => String(i.id) === String(productId));
    if (!item) return;

    const maxAllowed = getAvailableStockForClient(productId, clienteId) + item.cantidad;
    let newQty = item.cantidad + delta;
    if (newQty < 1) newQty = 1;
    if (newQty > maxAllowed) {
        newQty = maxAllowed;
        showNotification(`Máximo disponible para este cliente: ${maxAllowed}`);
    }
    item.cantidad = newQty;
    item.subtotal = item.precio * newQty;
    client.total = client.items.reduce((s, i) => s + i.subtotal, 0);
    saveSalesCartToStorage();
    renderSalesCart();
    updateVentasBadge(getTotalSalesCartItems());
};

window.removeSalesCartItem = function(clienteId, productId) {
    const client = salesCart.find(c => c.clienteId === clienteId);
    if (!client) return;
    client.items = client.items.filter(i => String(i.id) !== String(productId));
    if (client.items.length === 0) {
        salesCart = salesCart.filter(c => c.clienteId !== clienteId);
    } else {
        client.total = client.items.reduce((s, i) => s + i.subtotal, 0);
    }
    saveSalesCartToStorage();
    renderSalesCart();
    updateVentasBadge(getTotalSalesCartItems());
};

window.clearSalesCart = function() {
    if (confirm('¿Vaciar todo el carrito de ventas?')) {
        salesCart = [];
        saveSalesCartToStorage();
        renderSalesCart();
        updateVentasBadge(0);
    }
};

window.confirmAllSales = async function() {
    if (salesCart.length === 0) return alert('Carrito vacío');
    const clientsCopy = [...salesCart];
    for (const c of clientsCopy) {
        // Validar y aceptar uno por uno
        let ok = true;
        for (const item of c.items) {
            const prod = myWarehouseProducts.find(p => String(p.id) === String(item.id));
            if (!prod || prod.stockTotal < item.cantidad) {
                ok = false;
                alert(`Stock insuficiente para ${c.clienteNombre} - ${item.nombre}`);
                break;
            }
        }
        if (ok) await window.acceptClientSale(c.clienteId);
    }
};

// ========== CARGA DE PRODUCTOS ==========
async function loadProducts() {
    if (!isAuthenticated) return;
    try {
        const response = await fetch(`${API_URL}/tienda/productos`);
        const productos = await response.json();
        allCentralProducts = productos;
        displayProducts(productos);
        updateCentralBadge(productos.length);
    } catch (error) {
        document.getElementById('productsGrid').innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error de conexión</h3></div>`;
    }
}
window.loadProducts = loadProducts;

function displayProducts(productos) {
    const container = document.getElementById('productsGrid');
    if (!container) return;
    if (!productos || productos.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No hay productos disponibles</h3></div>`;
        return;
    }
    container.innerHTML = productos.map(producto => {
        const cantidad = producto.cantidad || 0;
        const stockClass = cantidad < 5 ? 'stock-low' : cantidad < 10 ? 'stock-medium' : 'stock-high';
        const stockText = cantidad < 5 ? 'Bajo Stock' : cantidad < 10 ? 'Stock Medio' : 'Disponible';
        const inCart = cart.find(item => String(item.id) === String(producto.id));
        const cartQty = inCart ? inCart.cantidad : 0;
        return `
            <div class="product-card" data-name="${(producto.nombre||'').toLowerCase()}" data-category="${producto.categoria||''}">
                <div class="product-category">${getCategoryName(producto.categoria)}</div>
                <div class="product-header">
                    <div class="product-name">${producto.nombre}</div>
                    <div class="product-price">$${(producto.precio||0).toFixed(2)}</div>
                </div>
                <div class="product-description">${producto.descripcion || 'Sin descripción'}</div>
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
                    <button class="btn-small ${inCart ? 'btn-warning' : 'btn-primary'}" onclick="agregarASolicitud('${producto.id}', '${(producto.nombre||'').replace(/'/g,"\\'")}', ${producto.precio||0}, '${producto.unidad||'unidad'}', '${producto.categoria||''}')">
                        <i class="fas ${inCart ? 'fa-edit' : 'fa-cart-plus'}"></i> ${inCart ? 'Actualizar' : 'Agregar'}
                    </button>
                </div>
                ${inCart ? `<div class="cart-indicator"><i class="fas fa-shopping-cart"></i> En carrito: ${cartQty} ${producto.unidad || 'u'}</div>` : ''}
            </div>
        `;
    }).join('');
}

// ========== CARRITO SOLICITUDES ==========
window.agregarASolicitud = function(productId, productName, precio, unidad, categoria) {
    const input = document.getElementById(`qty-${productId}`);
    const quantityToAdd = input ? parseInt(input.value) || 1 : 1;
    const existingIndex = cart.findIndex(item => String(item.id) === String(productId));

    if (existingIndex > -1) {
        cart[existingIndex].cantidad += quantityToAdd;
        cart[existingIndex].subtotal = cart[existingIndex].precio * cart[existingIndex].cantidad;
    } else {
        cart.push({
            id: String(productId),
            nombre: productName,
            precio: parseFloat(precio) || 0,
            cantidad: quantityToAdd,
            unidad: unidad || 'unidad',
            categoria: categoria || 'otros',
            subtotal: (parseFloat(precio) || 0) * quantityToAdd
        });
    }

    localStorage.setItem('tienda_cart', JSON.stringify(cart));
    actualizarBadgeCarrito();
    if (document.querySelector('.breadcrumb-item.active')?.textContent === 'Almacén Central') loadProducts();
    showNotification(`${productName}: +${quantityToAdd} ${unidad || 'u'}`);
};

function actualizarBadgeCarrito() {
    const totalItems = cart.reduce((sum, item) => sum + item.cantidad, 0);
    const badge = document.getElementById('cartCountBadge');
    if (badge) badge.textContent = totalItems;
    const btn = document.querySelector('button[onclick*="verCarrito"]');
    if (btn) btn.innerHTML = `<i class="fas fa-shopping-cart"></i> Carrito (${totalItems})`;
}

window.decreaseQuantity = function(productId) {
    const input = document.getElementById(`qty-${productId}`);
    if (input && parseInt(input.value) > 1) input.value = parseInt(input.value) - 1;
};
window.increaseQuantity = function(productId, max) {
    const input = document.getElementById(`qty-${productId}`);
    if (input && parseInt(input.value) < max) input.value = parseInt(input.value) + 1;
};
window.validateQuantity = function(productId, max) {
    const input = document.getElementById(`qty-${productId}`);
    if (input) {
        let v = parseInt(input.value);
        if (isNaN(v) || v < 1) v = 1;
        if (v > max) v = max;
        input.value = v;
    }
};

window.verCarrito = function() {
    if (cart.length === 0) return alert('Tu carrito está vacío.');
    breadcrumb.innerHTML = `<span class="breadcrumb-item" onclick="window.loadAlmacenCentralView()" style="cursor:pointer;">Almacén Central</span><span class="breadcrumb-item active">Carrito</span>`;
    const total = cart.reduce((sum, item) => sum + item.subtotal, 0);
    mainContent.innerHTML = `
        ${renderBackButton('window.loadAlmacenCentralView()', 'Volver al Almacén Central')}
        <div class="section-header">
            <h2><i class="fas fa-shopping-cart"></i> Carrito de Solicitud</h2>
            <div class="header-actions">
                <button class="btn-primary" onclick="window.vaciarCarrito()" style="width:auto;padding:10px 20px;background:#ef4444;">
                    <i class="fas fa-trash"></i> Vaciar
                </button>
            </div>
        </div>
        <div class="cart-container">
            <div class="cart-items">
                ${cart.map((item, index) => `
                    <div class="cart-item">
                        <div class="cart-item-info">
                            <h4>${item.nombre}</h4>
                            <p>$${item.precio.toFixed(2)} por ${item.unidad}</p>
                            <span class="product-category">${getCategoryName(item.categoria)}</span>
                        </div>
                        <div class="cart-item-quantity">
                            <div class="quantity-selector">
                                <button class="qty-btn" onclick="updateCartQuantity(${index}, -1)">-</button>
                                <input type="number" id="cart-qty-${index}" value="${item.cantidad}" min="1" class="qty-input">
                                <button class="qty-btn" onclick="updateCartQuantity(${index}, 1)">+</button>
                            </div>
                            <button class="btn-small btn-danger" onclick="removeFromCart(${index})"><i class="fas fa-trash"></i></button>
                        </div>
                        <div class="cart-item-subtotal">$${item.subtotal.toFixed(2)}</div>
                    </div>
                `).join('')}
            </div>
            <div class="cart-summary">
                <div class="summary-row"><span>Total</span><strong>$${total.toFixed(2)}</strong></div>
                <textarea id="comentariosSolicitud" placeholder="Comentarios para el proveedor (opcional)" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;margin:15px 0;min-height:90px;"></textarea>
                <button class="btn-primary" onclick="enviarSolicitud()" style="width:100%;padding:15px;font-size:18px;background:#10b981;">
                    <i class="fas fa-paper-plane"></i> Enviar Solicitud al Proveedor
                </button>
            </div>
        </div>
    `;
};

window.updateCartQuantity = function(index, change) {
    const input = document.getElementById(`cart-qty-${index}`);
    if (input) {
        let newValue = parseInt(input.value) + change;
        if (newValue < 1) newValue = 1;
        input.value = newValue;
        cart[index].cantidad = newValue;
        cart[index].subtotal = cart[index].precio * newValue;
        document.querySelectorAll('.cart-item-subtotal')[index].textContent = `$${cart[index].subtotal.toFixed(2)}`;
        const total = cart.reduce((sum, i) => sum + i.subtotal, 0);
        document.querySelector('.cart-summary .summary-row strong').textContent = `$${total.toFixed(2)}`;
        localStorage.setItem('tienda_cart', JSON.stringify(cart));
        actualizarBadgeCarrito();
    }
};

window.removeFromCart = function(index) {
    cart.splice(index, 1);
    localStorage.setItem('tienda_cart', JSON.stringify(cart));
    actualizarBadgeCarrito();
    window.verCarrito();
};

window.vaciarCarrito = function() {
    if (confirm('¿Vaciar el carrito?')) {
        cart = [];
        localStorage.removeItem('tienda_cart');
        actualizarBadgeCarrito();
        window.loadAlmacenCentralView();
    }
};

window.enviarSolicitud = async function() {
    if (cart.length === 0) return alert('Carrito vacío');
    const comentarios = document.getElementById('comentariosSolicitud').value;
    const total = cart.reduce((sum, i) => sum + i.subtotal, 0);
    const solicitud = {
        tiendaId: currentStore.id,
        productos: cart.map(item => ({
            id: parseInt(item.id),
            nombre: item.nombre,
            precio: item.precio,
            cantidad: item.cantidad,
            unidad: item.unidad,
            categoria: item.categoria
        })),
        total,
        comentarios
    };
    try {
        const response = await fetch(`${API_URL}/tienda/solicitudes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(solicitud)
        });
        const data = await response.json();
        if (data.success) {
            cart = [];
            localStorage.removeItem('tienda_cart');
            actualizarBadgeCarrito();
            alert(`¡Solicitud enviada!\nID: #${data.solicitud.id}`);
            window.loadSolicitudesView();
        } else {
            alert(data.error || 'Error al enviar solicitud');
        }
    } catch (error) {
        alert('Error de conexión al enviar solicitud');
    }
};

// ========== MIS SOLICITUDES ==========
async function loadMisSolicitudes() {
    try {
        const response = await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes`);
        const solicitudes = await response.json();
        displayMisSolicitudes(solicitudes);
        updateSolicitudesBadge(solicitudes.length);
    } catch (error) {
        document.getElementById('requestsContainer').innerHTML = `<div class="empty-state"><h3>Error cargando solicitudes</h3></div>`;
    }
}

function displayMisSolicitudes(solicitudes) {
    const container = document.getElementById('requestsContainer');
    if (!solicitudes || solicitudes.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-list"></i><h3>No tienes solicitudes</h3></div>`;
        return;
    }
    solicitudes.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `<div class="requests-grid">` + solicitudes.map(s => {
        const estadoColor = s.estado === 'aceptada' ? '#10b981' : s.estado === 'rechazada' ? '#ef4444' : s.estado === 'modificada' ? '#3b82f6' : '#f59e0b';
        const bgColor = s.estado === 'aceptada' ? '#d1fae5' : s.estado === 'rechazada' ? '#fee2e2' : s.estado === 'modificada' ? '#dbeafe' : '#fef3c7';
        return `
            <div class="request-card" style="border-left-color:${estadoColor};">
                <div class="request-header">
                    <h4>Solicitud #${s.id}</h4>
                    <span class="request-date">${new Date(s.fecha).toLocaleDateString()}</span>
                </div>
                <div class="request-status" style="background:${bgColor};color:${estadoColor};">${s.estado.toUpperCase()}</div>
                <div class="request-products">
                    <strong>Productos:</strong>
                    <ul>${(s.productos || []).map(p => `<li>${p.nombre} - ${p.cantidad} ${p.unidad}</li>`).join('')}</ul>
                </div>
                <div class="request-footer"><strong>Total:</strong> $${(s.total || 0).toFixed(2)}</div>
            </div>
        `;
    }).join('') + `</div>`;
}

// ========== MI ALMACÉN DATA ==========
async function loadMiAlmacenProducts(silent = false) {
    try {
        const response = await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`);
        const productos = await response.json();
        const map = new Map();
        (productos || []).forEach(p => {
            const key = String(p.id);
            if (!map.has(key)) {
                map.set(key, {
                    id: p.id,
                    nombre: p.nombre,
                    descripcion: p.descripcion || '',
                    precio: parseFloat(p.precio) || 0,
                    unidad: p.unidad || 'unidad',
                    categoria: p.categoria || 'otros',
                    stockTotal: 0,
                    fechaAprobacion: p.fechaAprobacion,
                    icono: getCategoryIcon(p.categoria)
                });
            }
            const existing = map.get(key);
            existing.stockTotal += parseInt(p.cantidadAprobada) || 0;
            if (p.fechaAprobacion && (!existing.fechaAprobacion || new Date(p.fechaAprobacion) > new Date(existing.fechaAprobacion))) {
                existing.fechaAprobacion = p.fechaAprobacion;
            }
        });
        myWarehouseProducts = Array.from(map.values());
        applyWarehouseStockFromStorage();
        updateMiAlmacenBadge(myWarehouseProducts.length);
    } catch (error) {
        if (!silent) document.getElementById('miAlmacenGrid').innerHTML = `<div class="empty-state"><h3>Error cargando almacén</h3></div>`;
    }
}

// ========== REGISTRO ==========
async function loadRegistroActividades() {
    try {
        const response = await fetch(`${API_URL}/tienda/${currentStore.id}/registro-actividades`);
        const actividades = await response.json();
        displayRegistroActividades(actividades);
        updateRegistroBadge(actividades.length);
    } catch (error) {
        document.getElementById('activitiesContainer').innerHTML = `<div class="empty-state"><h3>Error cargando registro</h3></div>`;
    }
}

function displayRegistroActividades(actividades) {
    const container = document.getElementById('activitiesContainer');
    if (!actividades || actividades.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-history"></i><h3>No hay actividades</h3></div>`;
        return;
    }
    container.innerHTML = `<div class="timeline">` + actividades.map(a => `
        <div class="timeline-item">
            <div class="timeline-marker" style="background:#667eea;"><i class="fas fa-history"></i></div>
            <div class="timeline-content">
                <div class="timeline-header">
                    <h4>${a.detalles}</h4>
                    <span class="timeline-date">${new Date(a.fecha).toLocaleString()}</span>
                </div>
                <div class="timeline-body">${a.comentarios || ''}</div>
            </div>
        </div>
    `).join('') + `</div>`;
}

// ========== FILTROS ==========
function filterProducts(searchTerm, category) {
    const term = (searchTerm || '').toLowerCase().trim();
    document.querySelectorAll('#productsGrid .product-card').forEach(card => {
        const name = card.getAttribute('data-name') || '';
        const cat = card.getAttribute('data-category') || '';
        card.style.display = ((term === '' || name.includes(term)) && (category === '' || cat.includes(category.toLowerCase()))) ? 'block' : 'none';
    });
}

// ========== BADGES Y AUXILIARES ==========
function getCategoryName(cat) {
    const map = { confituras: 'Confituras', alimentos: 'Alimentos', utiles: 'Utiles del Hogar', otros: 'Otros' };
    return map[cat] || 'Otros';
}
function getCategoryIcon(cat) {
    const map = { confituras: 'fa-cookie-bite', alimentos: 'fa-utensils', utiles: 'fa-home', otros: 'fa-box' };
    return map[cat] || 'fa-box';
}
function getTotalSalesCartItems() {
    return salesCart.reduce((sum, c) => sum + c.items.reduce((s, i) => s + i.cantidad, 0), 0);
}

async function updateCentralBadge(count) {
    if (count === undefined) { try { const r = await fetch(`${API_URL}/tienda/productos`); if (r.ok) count = (await r.json()).length; } catch(e){} }
    const b = document.getElementById('centralBadge'); if (b) b.textContent = `${count || 0} productos`;
}
async function updateMiAlmacenBadge(count) {
    if (count === undefined && currentStore) {
        try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`); if (r.ok) { const ps = await r.json(); count = new Set((ps||[]).map(p=>String(p.id))).size; } } catch(e){}
    }
    const b = document.getElementById('miAlmacenBadge'); if (b) b.textContent = `${count || 0} productos`;
}
async function updateSolicitudesBadge(count) {
    if (count === undefined && currentStore) {
        try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes`); if (r.ok) count = (await r.json()).length; } catch(e){}
    }
    const b = document.getElementById('solicitudesBadge'); if (b) b.textContent = `${count || 0} solicitudes`;
}
async function updateVentasBadge(count) {
    if (count === undefined) count = getTotalSalesCartItems();
    const b = document.getElementById('ventasBadge'); if (b) b.textContent = count > 0 ? `${count} en carrito` : `${mySales.length} ventas`;
}
async function updateRegistroBadge(count) {
    if (count === undefined && currentStore) {
        try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/registro-actividades`); if (r.ok) count = (await r.json()).length; } catch(e){}
    }
    const b = document.getElementById('registroBadge'); if (b) b.textContent = `${count || 0} actividades`;
}

function showNotification(message) {
    const n = document.createElement('div');
    n.className = 'notification';
    n.innerHTML = `<i class="fas fa-check-circle"></i><span>${message}</span>`;
    n.style.cssText = `position:fixed;top:20px;right:20px;background:#10b981;color:white;padding:15px 20px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.2);z-index:10000;display:flex;align-items:center;gap:10px;`;
    document.body.appendChild(n);
    setTimeout(() => { n.remove(); }, 3500);
}

window.solicitarProductos = () => cart.length > 0 ? window.verCarrito() : window.loadAlmacenCentralView();

// ========== VENTAS HISTORIAL Y STORAGE ==========
function loadSalesHistory() {
    const container = document.getElementById('salesHistoryContainer');
    if (!container) return;
    if (!mySales || mySales.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-receipt"></i><h3>Sin ventas</h3></div>`;
        return;
    }
    const sorted = [...mySales].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `<div class="sales-list">` + sorted.map(s => {
        const prods = s.productos || [];
        return `
            <div class="sale-item">
                <div class="sale-item-info">
                    <strong>${s.cliente || 'Cliente General'}</strong>
                    <span>${prods.map(p => `${p.nombre} x${p.cantidad} ${p.unidad}`).join(', ')}</span>
                    ${s.nota ? `<span class="sale-note">${s.nota}</span>` : ''}
                </div>
                <div class="sale-item-right">
                    <div class="sale-total">$${(s.total || 0).toFixed(2)}</div>
                    <div class="sale-date">${new Date(s.fecha).toLocaleString()}</div>
                </div>
            </div>
        `;
    }).join('') + `</div>`;
}

function saveSalesToStorage() { if (!currentStore) return; localStorage.setItem('tienda_sales_' + currentStore.id, JSON.stringify(mySales)); }
function loadSalesFromStorage() {
    if (!currentStore) return;
    const saved = localStorage.getItem('tienda_sales_' + currentStore.id);
    if (saved) { try { mySales = JSON.parse(saved); } catch (e) { mySales = []; } } else { mySales = []; }
}
function saveSalesCartToStorage() { if (!currentStore) return; localStorage.setItem('tienda_sales_cart_' + currentStore.id, JSON.stringify(salesCart)); }
function loadSalesCartFromStorage() {
    if (!currentStore) return;
    const saved = localStorage.getItem('tienda_sales_cart_' + currentStore.id);
    if (saved) { try { salesCart = JSON.parse(saved); } catch (e) { salesCart = []; } } else { salesCart = []; }
}
function saveWarehouseStockToStorage() {
    if (!currentStore) return;
    const stockMap = {};
    myWarehouseProducts.forEach(p => { stockMap[p.id] = p.stockTotal; });
    localStorage.setItem('tienda_warehouse_stock_' + currentStore.id, JSON.stringify(stockMap));
}
function applyWarehouseStockFromStorage() {
    if (!currentStore) return;
    const saved = localStorage.getItem('tienda_warehouse_stock_' + currentStore.id);
    if (!saved) return;
    try {
        const stockMap = JSON.parse(saved);
        myWarehouseProducts.forEach(p => { if (stockMap[p.id] !== undefined) p.stockTotal = stockMap[p.id]; });
    } catch (e) {}
}

// ========== INICIO / PERIÓDICO ==========
function loadCartFromStorage() {
    const saved = localStorage.getItem('tienda_cart');
    if (saved) { try { cart = JSON.parse(saved); } catch(e) { cart = []; } }
}

function tryAutoLogin() {
    const saved = localStorage.getItem('tienda_credentials');
    if (saved) {
        try {
            const creds = JSON.parse(saved);
            document.getElementById('loginUsername').value = creds.username || '';
            document.getElementById('loginPassword').value = creds.password || '';
            setTimeout(() => document.querySelector('#loginForm button[type="submit"]')?.click(), 500);
        } catch(e) {}
    } else {
        document.getElementById('loginUsername').value = 'tienda1';
        document.getElementById('loginPassword').value = 'tienda123';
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

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.getElementById('installBtn');
    if (btn) {
        btn.style.display = 'block';
        btn.addEventListener('click', () => {
            btn.style.display = 'none';
            deferredPrompt.prompt();
            deferredPrompt.userChoice.then(() => { deferredPrompt = null; });
        });
    }
});

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

document.addEventListener('DOMContentLoaded', tryAutoLogin);
