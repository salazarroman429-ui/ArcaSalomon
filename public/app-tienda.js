// app-tienda.js - Tienda PWA Completa
const API_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1')
    ? 'http://localhost:3000/api'
    : window.location.origin + '/api';

let deferredPrompt;
let isAuthenticated = false;
let currentStore = null;
let authHeaders = {};
let cart = [];
let allCentralProducts = [];
let myWarehouseProducts = []; // Productos agrupados de Mi Almacén
let mySales = [];             // Historial de ventas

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

    if (!username || !password) {
        showError(loginError, 'Ingresa usuario y contraseña');
        return;
    }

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
logoutBtn.addEventListener('click', () => {
    isAuthenticated = false;
    currentStore = null;
    authHeaders = {};
    cart = [];
    myWarehouseProducts = [];
    mySales = [];
    dashboard.style.display = 'none';
    loginContainer.style.display = 'block';
    document.getElementById('loginPassword').value = '';
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = '';
    localStorage.removeItem('tienda_credentials');
    localStorage.removeItem('tienda_cart');
    localStorage.removeItem('tienda_sales_' + (currentStore?.id || ''));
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
            if (statusText) statusText.textContent = 'Conectado al Proveedor';
            return true;
        }
    } catch (error) {}
    statusElement.className = 'status-badge offline';
    if (statusText) statusText.textContent = 'Desconectado del Proveedor';
    return false;
}

function showError(element, message) {
    element.textContent = message;
    element.style.display = 'block';
    setTimeout(() => { element.style.display = 'none'; }, 3500);
}

// ========== BOTÓN ATRÁS GLOBAL ==========
function renderBackButton(targetAction = 'window.loadHomeView()', text = 'Volver') {
    return `
        <button class="btn-back" onclick="${targetAction}">
            <i class="fas fa-arrow-left"></i> ${text}
        </button>
    `;
}

// ========== VISTA PRINCIPAL ==========
function loadHomeView() {
    breadcrumb.innerHTML = '<span class="breadcrumb-item active">Inicio</span>';
    mainContent.innerHTML = `
        <div class="store-info-card">
            <div class="store-header">
                <h3><i class="fas fa-store-alt"></i> ${currentStore.storename}</h3>
                <div class="store-status active">Conectada</div>
            </div>
            <p><i class="fas fa-user"></i> Usuario: ${currentStore.username}</p>
            <p><i class="fas fa-calendar"></i> Último acceso: ${new Date().toLocaleDateString()}</p>
            <p><i class="fas fa-info-circle"></i> ID Tienda: ${currentStore.id}</p>
        </div>
        <div class="grid-container">
            <div class="grid-card" onclick="window.loadMiAlmacenView()">
                <i class="fas fa-warehouse"></i>
                <h3>Mi Almacén</h3>
                <p>Productos aprobados y recibidos</p>
                <div class="card-badge" id="miAlmacenBadge">Cargando...</div>
            </div>
            <div class="grid-card" onclick="window.loadAlmacenCentralView()">
                <i class="fas fa-building"></i>
                <h3>Almacén Central</h3>
                <p>Catálogo del proveedor</p>
                <div class="card-badge" id="centralBadge">Cargando...</div>
            </div>
            <div class="grid-card" onclick="window.loadSolicitudesView()">
                <i class="fas fa-clipboard-list"></i>
                <h3>Solicitudes</h3>
                <p>Pedidos y estados</p>
                <div class="card-badge" id="solicitudesBadge">Ver</div>
            </div>
            <div class="grid-card" onclick="window.loadVentasView()">
                <i class="fas fa-cash-register"></i>
                <h3>Ventas</h3>
                <p>Registrar ventas de tu almacén</p>
                <div class="card-badge" id="ventasBadge">Ver</div>
            </div>
            <div class="grid-card" onclick="window.loadRegistroView()">
                <i class="fas fa-history"></i>
                <h3>Registro de Actividades</h3>
                <p>Historial de movimientos</p>
                <div class="card-badge" id="registroBadge">Ver</div>
            </div>
        </div>
    `;
    updateCentralBadge();
    updateMiAlmacenBadge();
    updateSolicitudesBadge();
    updateVentasBadge();
    updateRegistroBadge();
}

window.loadHomeView = loadHomeView;

// ========== MI ALMACÉN (COMPACTO Y AGRUPADO) ==========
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
            </div>
        </div>
        <div class="filters" style="margin-bottom:20px;">
            <input type="text" id="searchInputMiAlmacen" placeholder="Buscar en mi almacén..." style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
        </div>
        <div class="warehouse-grid" id="miAlmacenGrid"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
    `;
    await loadMiAlmacenProducts();
    setTimeout(() => {
        const input = document.getElementById('searchInputMiAlmacen');
        if (input) input.addEventListener('input', e => filterMiAlmacenProducts(e.target.value));
    }, 100);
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

// ========== NUEVO: VENTAS ==========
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
            </div>
        </div>
        <div class="sales-container">
            <div class="sales-form-card">
                <h3><i class="fas fa-plus-circle"></i> Registrar Nueva Venta</h3>
                <div class="form-group">
                    <label>Producto de Mi Almacén</label>
                    <select id="saleProductSelect" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
                        <option value="">Cargando productos...</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Cantidad a Vender</label>
                    <input type="number" id="saleQuantity" min="1" value="1" style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
                </div>
                <div class="form-group">
                    <label>Nota / Cliente (Opcional)</label>
                    <input type="text" id="saleNote" placeholder="Ej: Venta mostrador..." style="width:100%;padding:12px;border-radius:8px;border:2px solid #e5e7eb;">
                </div>
                <button class="btn-primary" onclick="window.registerSale()" style="width:100%;background:#10b981;">
                    <i class="fas fa-check"></i> Registrar Venta
                </button>
            </div>
            <div class="sales-history-card">
                <h3><i class="fas fa-receipt"></i> Historial de Ventas</h3>
                <div id="salesHistoryContainer"><div class="empty-state"><i class="fas fa-spinner fa-spin"></i><h3>Cargando...</h3></div></div>
            </div>
        </div>
    `;
    await loadVentasData();
};

async function loadVentasData() {
    await loadMiAlmacenProducts(true);
    await populateSaleProductsSelect();
    loadSalesHistory();
}

async function populateSaleProductsSelect() {
    const select = document.getElementById('saleProductSelect');
    if (!select) return;

    if (myWarehouseProducts.length === 0) {
        select.innerHTML = `<option value="">No hay productos en tu almacén</option>`;
        return;
    }

    select.innerHTML = `<option value="">-- Selecciona un producto --</option>` +
        myWarehouseProducts.map(p => `<option value="${p.id}" data-stock="${p.stockTotal}" data-price="${p.precio}">${p.nombre} (Stock: ${p.stockTotal} ${p.unidad || 'u'} - $${(p.precio || 0).toFixed(2)})</option>`).join('');
}

window.registerSale = async function() {
    const select = document.getElementById('saleProductSelect');
    const productId = select ? select.value : '';
    const quantity = parseInt(document.getElementById('saleQuantity').value) || 0;
    const note = (document.getElementById('saleNote').value || '').trim();

    if (!productId || quantity < 1) {
        return alert('Selecciona un producto y una cantidad válida');
    }

    const product = myWarehouseProducts.find(p => String(p.id) === String(productId));
    if (!product) return alert('Producto no encontrado');

    if (quantity > product.stockTotal) {
        return alert(`Stock insuficiente. Disponible: ${product.stockTotal} ${product.unidad || 'u'}`);
    }

    // Registrar venta en historial local (persistente por tienda)
    const sale = {
        id: Date.now(),
        productoId: product.id,
        nombre: product.nombre,
        precio: product.precio || 0,
        cantidad: quantity,
        unidad: product.unidad || 'unidad',
        total: (product.precio || 0) * quantity,
        nota: note,
        fecha: new Date().toISOString()
    };

    mySales.push(sale);
    saveSalesToStorage();

    // Descontar del stock local de mi almacén (persistente en localStorage)
    product.stockTotal = Math.max(0, product.stockTotal - quantity);
    saveWarehouseStockToStorage();

    // Refrescar vistas
    await loadMiAlmacenProducts(true);
    await populateSaleProductsSelect();
    loadSalesHistory();
    updateMiAlmacenBadge(myWarehouseProducts.length);
    updateVentasBadge(mySales.length);

    alert(`Venta registrada: ${quantity} ${sale.unidad} de ${sale.nombre} por $${sale.total.toFixed(2)}`);
    document.getElementById('saleNote').value = '';
    document.getElementById('saleQuantity').value = 1;
};

function saveSalesToStorage() {
    if (!currentStore) return;
    localStorage.setItem('tienda_sales_' + currentStore.id, JSON.stringify(mySales));
}

function loadSalesFromStorage() {
    if (!currentStore) return;
    const saved = localStorage.getItem('tienda_sales_' + currentStore.id);
    if (saved) {
        try { mySales = JSON.parse(saved); } catch (e) { mySales = []; }
    } else {
        mySales = [];
    }
}

function saveWarehouseStockToStorage() {
    if (!currentStore) return;
    const stockMap = {};
    myWarehouseProducts.forEach(p => {
        stockMap[p.id] = p.stockTotal;
    });
    localStorage.setItem('tienda_warehouse_stock_' + currentStore.id, JSON.stringify(stockMap));
}

function applyWarehouseStockFromStorage() {
    if (!currentStore) return;
    const saved = localStorage.getItem('tienda_warehouse_stock_' + currentStore.id);
    if (!saved) return;
    try {
        const stockMap = JSON.parse(saved);
        myWarehouseProducts.forEach(p => {
            if (stockMap[p.id] !== undefined) {
                p.stockTotal = stockMap[p.id];
            }
        });
    } catch (e) {}
}

function loadSalesHistory() {
    const container = document.getElementById('salesHistoryContainer');
    if (!container) return;

    if (!mySales || mySales.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-receipt"></i><h3>Sin ventas registradas</h3><p>Registra tu primera venta usando el formulario.</p></div>`;
        return;
    }

    const sorted = [...mySales].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    container.innerHTML = `
        <div class="sales-list">
            ${sorted.map(s => `
                <div class="sale-item">
                    <div class="sale-item-info">
                        <strong>${s.nombre}</strong>
                        <span>${s.cantidad} ${s.unidad} • $${(s.precio || 0).toFixed(2)} c/u</span>
                        ${s.nota ? `<span class="sale-note">${s.nota}</span>` : ''}
                    </div>
                    <div class="sale-item-right">
                        <div class="sale-total">$${s.total.toFixed(2)}</div>
                        <div class="sale-date">${new Date(s.fecha).toLocaleString()}</div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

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
        document.getElementById('productsGrid').innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error de conexión</h3><p>${error.message}</p></div>`;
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

// ========== CARRITO ACUMULATIVO ==========
window.agregarASolicitud = function(productId, productName, precio, unidad, categoria) {
    const input = document.getElementById(`qty-${productId}`);
    const quantityToAdd = input ? parseInt(input.value) || 1 : 1;
    const existingIndex = cart.findIndex(item => String(item.id) === String(productId));

    if (existingIndex > -1) {
        const nuevaCantidad = cart[existingIndex].cantidad + quantityToAdd;
        cart[existingIndex].cantidad = nuevaCantidad;
        cart[existingIndex].subtotal = cart[existingIndex].precio * nuevaCantidad;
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

    if (document.querySelector('.breadcrumb-item.active')?.textContent === 'Almacén Central') {
        loadProducts();
    }
    showNotification(`${productName}: +${quantityToAdd} ${unidad || 'u'} (Total en carrito: ${cart.find(i => String(i.id) === String(productId)).cantidad})`);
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

// ========== VER CARRITO ==========
window.verCarrito = function() {
    if (cart.length === 0) {
        alert('Tu carrito está vacío.');
        return;
    }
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
            alert(`¡Solicitud enviada!\nID: #${data.solicitud.id}\nTotal: $${total.toFixed(2)}`);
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
        document.getElementById('requestsContainer').innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error cargando solicitudes</h3></div>`;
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
        const tipoLabel = s.tipo === 'envio_directo' ? '<span class="badge-envio">Envío del Proveedor</span>' : '';
        return `
            <div class="request-card" style="border-left-color:${estadoColor};">
                <div class="request-header">
                    <h4>Solicitud #${s.id} ${tipoLabel}</h4>
                    <span class="request-date">${new Date(s.fecha).toLocaleDateString()}</span>
                </div>
                <div class="request-status" style="background:${bgColor};color:${estadoColor};">
                    ${s.estado.toUpperCase()}
                </div>
                <div class="request-products">
                    <strong>Productos:</strong>
                    <ul>
                        ${(s.productos || []).map(p => `<li>${p.nombre} - ${p.cantidad} ${p.unidad} <span>$${(p.precio * p.cantidad).toFixed(2)}</span></li>`).join('')}
                    </ul>
                </div>
                <div class="request-footer">
                    <div class="request-total"><strong>Total:</strong> $${(s.total || 0).toFixed(2)}</div>
                    ${s.comentarios ? `<div class="request-comments"><strong>Comentarios:</strong> ${s.comentarios}</div>` : ''}
                </div>
            </div>
        `;
    }).join('') + `</div>`;
}

// ========== MI ALMACÉN (AGRUPADO POR PRODUCTO) ==========
async function loadMiAlmacenProducts(silent = false) {
    try {
        const response = await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`);
        const productos = await response.json();

        // AGRUPAR por ID de producto: si ya existe, sumar cantidadAprobada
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
            // Mantener la fecha más reciente
            if (p.fechaAprobacion && (!existing.fechaAprobacion || new Date(p.fechaAprobacion) > new Date(existing.fechaAprobacion))) {
                existing.fechaAprobacion = p.fechaAprobacion;
            }
        });

        myWarehouseProducts = Array.from(map.values());

        // Aplicar stock local (ventas registradas) si existe
        applyWarehouseStockFromStorage();

        if (!silent) {
            displayMiAlmacenProducts(myWarehouseProducts);
            updateMiAlmacenBadge(myWarehouseProducts.length);
        } else {
            // Solo refrescar sin redibujar si es silencioso (para ventas)
            updateMiAlmacenBadge(myWarehouseProducts.length);
        }
    } catch (error) {
        if (!silent) {
            document.getElementById('miAlmacenGrid').innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-triangle"></i><h3>Error cargando almacén</h3></div>`;
        }
    }
}

// Vista compacta de Mi Almacén
function displayMiAlmacenProducts(productos) {
    const container = document.getElementById('miAlmacenGrid');
    if (!container) return;

    if (!productos || productos.length === 0) {
        container.innerHTML = `<div class="empty-state"><i class="fas fa-warehouse"></i><h3>Tu almacén está vacío</h3><p>Solicita productos o espera un envío del proveedor.</p></div>`;
        return;
    }

    container.innerHTML = productos.map(p => {
        const stock = p.stockTotal || 0;
        const stockClass = stock < 5 ? 'stock-low' : stock < 10 ? 'stock-medium' : 'stock-high';
        return `
            <div class="warehouse-card" data-name="${(p.nombre||'').toLowerCase()}" data-category="${p.categoria||''}">
                <div class="warehouse-icon">
                    <i class="fas ${p.icono || 'fa-box'}"></i>
                </div>
                <div class="warehouse-name">${p.nombre}</div>
                <div class="warehouse-price">$${(p.precio || 0).toFixed(2)}</div>
                <div class="warehouse-stock ${stockClass}">
                    <i class="fas fa-cube"></i> ${stock} ${p.unidad || 'u'}
                </div>
            </div>
        `;
    }).join('');
}

// ========== REGISTRO ACTIVIDADES ==========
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
                <div class="timeline-body">
                    ${a.comentarios ? `<p>${a.comentarios}</p>` : ''}
                    <span class="status-badge">${(a.estado||'').toUpperCase()}</span>
                </div>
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

function filterMiAlmacenProducts(searchTerm) {
    const term = (searchTerm || '').toLowerCase().trim();
    document.querySelectorAll('#miAlmacenGrid .warehouse-card').forEach(card => {
        const name = card.getAttribute('data-name') || '';
        card.style.display = (term === '' || name.includes(term)) ? 'block' : 'none';
    });
}

// ========== BADGES Y AUXILIARES ==========
function getCategoryName(cat) {
    const map = { confituras: 'Confituras', alimentos: 'Alimentos', utiles: 'Utiles del Hogar', otros: 'Otros' };
    return map[cat] || 'Otros';
}

function getCategoryIcon(cat) {
    const map = {
        confituras: 'fa-cookie-bite',
        alimentos: 'fa-utensils',
        utiles: 'fa-home',
        otros: 'fa-box'
    };
    return map[cat] || 'fa-box';
}

async function updateCentralBadge(count) {
    if (count === undefined) {
        try { const r = await fetch(`${API_URL}/tienda/productos`); if (r.ok) count = (await r.json()).length; } catch(e){}
    }
    const b = document.getElementById('centralBadge');
    if (b) b.textContent = `${count || 0} productos`;
}

async function updateMiAlmacenBadge(count) {
    if (count === undefined && currentStore) {
        try {
            const r = await fetch(`${API_URL}/tienda/${currentStore.id}/productos-aprobados`);
            if (r.ok) {
                const productos = await r.json();
                const uniqueIds = new Set((productos || []).map(p => String(p.id)));
                count = uniqueIds.size;
            }
        } catch(e){}
    }
    const b = document.getElementById('miAlmacenBadge');
    if (b) b.textContent = `${count || 0} productos`;
}

async function updateSolicitudesBadge(count) {
    if (count === undefined && currentStore) {
        try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/solicitudes`); if (r.ok) count = (await r.json()).length; } catch(e){}
    }
    const b = document.getElementById('solicitudesBadge');
    if (b) b.textContent = `${count || 0} solicitudes`;
}

async function updateVentasBadge(count) {
    if (count === undefined) {
        loadSalesFromStorage();
        count = mySales.length;
    }
    const b = document.getElementById('ventasBadge');
    if (b) b.textContent = `${count || 0} ventas`;
}

async function updateRegistroBadge(count) {
    if (count === undefined && currentStore) {
        try { const r = await fetch(`${API_URL}/tienda/${currentStore.id}/registro-actividades`); if (r.ok) count = (await r.json()).length; } catch(e){}
    }
    const b = document.getElementById('registroBadge');
    if (b) b.textContent = `${count || 0} actividades`;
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

// ========== CARGA INICIAL Y PERIÓDICA ==========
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
        if (active === 'Mi Almacén') {
            await loadMiAlmacenProducts();
            const grid = document.getElementById('miAlmacenGrid');
            if (grid && myWarehouseProducts.length > 0) displayMiAlmacenProducts(myWarehouseProducts);
        }
        if (active === 'Ventas') await loadVentasData();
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
