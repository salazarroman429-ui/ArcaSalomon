const express = require('express');
const cors = require('cors');
const path = require('path');
const { Octokit } = require('@octokit/rest');

const app = express();
const PORT = process.env.PORT || 3000;

// ========== GITHUB ==========
const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const GITHUB_REPO = process.env.GITHUB_REPO;
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const [OWNER, REPO] = (GITHUB_REPO || '').split('/');

async function readGitHubJSON(filePath, defaultValue = []) {
    try {
        const { data } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: filePath, ref: GITHUB_BRANCH });
        return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'));
    } catch (err) {
        if (err.status === 404) {
            await writeGitHubJSON(filePath, defaultValue, `Create ${filePath}`);
            return defaultValue;
        }
        throw err;
    }
}

async function writeGitHubJSON(filePath, data, message = 'Update data') {
    const content = Buffer.from(JSON.stringify(data, null, 2)).toString('base64');
    let sha;
    try {
        const { data: existing } = await octokit.repos.getContent({ owner: OWNER, repo: REPO, path: filePath, ref: GITHUB_BRANCH });
        sha = existing.sha;
    } catch (err) {}
    await octokit.repos.createOrUpdateFileContents({ owner: OWNER, repo: REPO, path: filePath, message, content, sha, branch: GITHUB_BRANCH });
}

// ========== ARCHIVOS ==========
const PRODUCTS_FILE = 'products.json';
const STORES_FILE = 'stores.json';
const REQUESTS_FILE = 'requests.json';
const CATEGORIES_FILE = 'categories.json';
const REPORTS_FILE = 'reports.json';      // Informes enviados por tiendas
const PRICEHISTORY_FILE = 'price_history.json'; // Historial de precios

const PROVEEDOR_CREDENTIALS = { username: 'Admin429', password: 'adm429' };

// ========== MIDDLEWARES ==========
app.use(express.static(path.join(__dirname, 'public')));
app.use(cors({ origin: (o, cb) => cb(null, true), credentials: true, methods: ['GET','POST','PUT','DELETE','OPTIONS','PATCH'] }));
app.options('*', cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ========== INICIALIZACIÓN ==========
async function initializeFiles() {
    await readGitHubJSON(PRODUCTS_FILE, [
        { id: 1, nombre: 'Mermelada de Fresa', descripcion: 'Mermelada artesanal 250g', precioCompra: 1.50, precioTienda: 2.50, precioVenta: 3.99, cantidad: 100, categoria: 'confituras', unidad: 'frasco', fecha: new Date().toISOString() },
        { id: 2, nombre: 'Miel de Abeja Pura', descripcion: 'Miel 100% natural 500g', precioCompra: 4.00, precioTienda: 6.00, precioVenta: 8.50, cantidad: 50, categoria: 'endulzantes', unidad: 'frasco', fecha: new Date().toISOString() }
    ]);
    await readGitHubJSON(STORES_FILE, [
        { id: 1, storename: 'Tienda Central', username: 'tienda1', password: 'tienda123', fechaCreacion: new Date().toISOString(), activa: true, deuda: 0 },
        { id: 2, storename: 'Supermercado Norte', username: 'tienda2', password: 'tienda456', fechaCreacion: new Date().toISOString(), activa: true, deuda: 0 }
    ]);
    await readGitHubJSON(REQUESTS_FILE, []);
    await readGitHubJSON(CATEGORIES_FILE, [
        { id: 'confituras', nombre: 'Confituras', icono: 'fa-cookie-bite' },
        { id: 'alimentos', nombre: 'Alimentos', icono: 'fa-utensils' },
        { id: 'utiles', nombre: 'Utiles del Hogar', icono: 'fa-home' },
        { id: 'otros', nombre: 'Otros', icono: 'fa-box' }
    ]);
    await readGitHubJSON(REPORTS_FILE, []);
    await readGitHubJSON(PRICEHISTORY_FILE, []);
}

// ========== DIAGNÓSTICO ==========
app.get('/ping', (req, res) => res.send('pong'));
app.get('/health', (req, res) => res.json({ status: 'healthy', timestamp: new Date().toISOString() }));
app.get('/api/status', (req, res) => res.json({ status: 'online', timestamp: new Date().toISOString() }));

// ========== CATEGORÍAS ==========
app.get('/api/proveedor/categorias', async (req, res) => {
    try {
        const cats = await readGitHubJSON(CATEGORIES_FILE, []);
        res.json(cats);
    } catch (e) { res.status(500).json({ error: 'Error al leer categorías' }); }
});

app.post('/api/proveedor/categorias', async (req, res) => {
    try {
        const { nombre, icono } = req.body;
        if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
        const cats = await readGitHubJSON(CATEGORIES_FILE, []);
        const id = nombre.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
        if (cats.some(c => c.id === id)) return res.status(400).json({ error: 'Categoría ya existe' });
        const nueva = { id, nombre, icono: icono || 'fa-tag' };
        cats.push(nueva);
        await writeGitHubJSON(CATEGORIES_FILE, cats, `Add category ${nombre}`);
        res.json({ success: true, categoria: nueva });
    } catch (e) { res.status(500).json({ error: 'Error al crear categoría' }); }
});

app.delete('/api/proveedor/categorias/:id', async (req, res) => {
    try {
        const id = req.params.id;
        let cats = await readGitHubJSON(CATEGORIES_FILE, []);
        if (!cats.some(c => c.id === id)) return res.status(404).json({ error: 'Categoría no encontrada' });
        cats = cats.filter(c => c.id !== id);
        await writeGitHubJSON(CATEGORIES_FILE, cats, `Delete category ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error al eliminar categoría' }); }
});

// ========== PROVEEDOR: LOGIN ==========
app.post('/api/proveedor/login', (req, res) => {
    const { username, password } = req.body;
    if (username === PROVEEDOR_CREDENTIALS.username && password === PROVEEDOR_CREDENTIALS.password) {
        res.json({ success: true, user: { username } });
    } else res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
});

// ========== PRODUCTOS ==========
app.get('/api/proveedor/productos', async (req, res) => {
    try { res.json(await readGitHubJSON(PRODUCTS_FILE, [])); } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.post('/api/proveedor/productos', async (req, res) => {
    try {
        const { nombre, descripcion, precioCompra, precioTienda, precioVenta, cantidad, categoria, unidad } = req.body;
        if (!nombre || precioCompra === undefined || precioTienda === undefined || precioVenta === undefined || !cantidad || !categoria || !unidad) {
            return res.status(400).json({ error: 'Faltan campos requeridos' });
        }
        const pc = parseFloat(precioCompra), pt = parseFloat(precioTienda), pv = parseFloat(precioVenta);
        if (pc > pt || pt > pv) return res.status(400).json({ error: 'Los precios deben cumplir: Compra <= Tienda <= Venta' });

        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const newId = productos.length > 0 ? Math.max(...productos.map(p => p.id)) + 1 : 1;
        const nuevo = {
            id: newId, nombre, descripcion: descripcion || '',
            precioCompra: pc, precioTienda: pt, precioVenta: pv,
            cantidad: parseInt(cantidad), categoria, unidad,
            fecha: new Date().toISOString(),
            fechaUltimaVenta: null
        };
        productos.push(nuevo);
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Add product ${nombre}`);

        // Historial de precios
        const hist = await readGitHubJSON(PRICEHISTORY_FILE, []);
        hist.push({ productoId: newId, nombre, precioCompra: pc, precioTienda: pt, precioVenta: pv, fecha: new Date().toISOString(), motivo: 'creación' });
        await writeGitHubJSON(PRICEHISTORY_FILE, hist, `Price history add ${nombre}`);

        res.status(201).json({ success: true, producto: nuevo });
    } catch (e) { res.status(500).json({ error: 'Error al crear producto' }); }
});

app.put('/api/proveedor/productos/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const idx = productos.findIndex(p => p.id === id);
        if (idx === -1) return res.status(404).json({ error: 'No encontrado' });

        const antes = { ...productos[idx] };
        const actualizado = { ...productos[idx], ...req.body, id };
        actualizado.precioCompra = parseFloat(actualizado.precioCompra);
        actualizado.precioTienda = parseFloat(actualizado.precioTienda);
        actualizado.precioVenta = parseFloat(actualizado.precioVenta);
        actualizado.cantidad = parseInt(actualizado.cantidad);
        if (actualizado.precioCompra > actualizado.precioTienda || actualizado.precioTienda > actualizado.precioVenta) {
            return res.status(400).json({ error: 'Precios inválidos: Compra <= Tienda <= Venta' });
        }
        productos[idx] = actualizado;
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Update product ${id}`);

        // Si cambió algún precio, registrar en historial
        if (antes.precioCompra !== actualizado.precioCompra || antes.precioTienda !== actualizado.precioTienda || antes.precioVenta !== actualizado.precioVenta) {
            const hist = await readGitHubJSON(PRICEHISTORY_FILE, []);
            hist.push({
                productoId: id, nombre: actualizado.nombre,
                precioCompra: actualizado.precioCompra, precioTienda: actualizado.precioTienda, precioVenta: actualizado.precioVenta,
                fecha: new Date().toISOString(), motivo: 'edición'
            });
            await writeGitHubJSON(PRICEHISTORY_FILE, hist, `Price history update ${id}`);
        }

        res.json({ success: true, producto: actualizado });
    } catch (e) { res.status(500).json({ error: 'Error al actualizar' }); }
});

app.delete('/api/proveedor/productos/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let productos = await readGitHubJSON(PRODUCTS_FILE, []);
        productos = productos.filter(p => p.id !== id);
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Delete product ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.get('/api/proveedor/historial-precios/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const hist = await readGitHubJSON(PRICEHISTORY_FILE, []);
        res.json(hist.filter(h => h.productoId === id).sort((a, b) => new Date(b.fecha) - new Date(a.fecha)));
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== TIENDAS ==========
app.get('/api/proveedor/tiendas', async (req, res) => {
    try { res.json(await readGitHubJSON(STORES_FILE, [])); } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.post('/api/proveedor/tiendas', async (req, res) => {
    try {
        const { storename, username, password } = req.body;
        const stores = await readGitHubJSON(STORES_FILE, []);
        if (stores.some(s => s.username === username)) return res.status(400).json({ error: 'Usuario ya existe' });
        const newId = stores.length > 0 ? Math.max(...stores.map(s => s.id)) + 1 : 1;
        const nueva = { id: newId, storename, username, password, fechaCreacion: new Date().toISOString(), activa: true, deuda: 0 };
        stores.push(nueva);
        await writeGitHubJSON(STORES_FILE, stores, `Add store ${storename}`);
        res.json({ success: true, tienda: nueva });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.put('/api/proveedor/tiendas/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { storename, username, password, activa, deuda } = req.body;
        const stores = await readGitHubJSON(STORES_FILE, []);
        const idx = stores.findIndex(s => s.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Tienda no encontrada' });
        if (username && stores.some(s => s.username === username && s.id !== id)) return res.status(400).json({ error: 'Usuario ya en uso' });
        stores[idx] = {
            ...stores[idx],
            storename: storename || stores[idx].storename,
            username: username || stores[idx].username,
            password: password || stores[idx].password,
            activa: activa !== undefined ? activa : stores[idx].activa,
            deuda: deuda !== undefined ? parseFloat(deuda) : (stores[idx].deuda || 0)
        };
        await writeGitHubJSON(STORES_FILE, stores, `Update store ${id}`);
        res.json({ success: true, tienda: stores[idx] });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/proveedor/tiendas/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let stores = await readGitHubJSON(STORES_FILE, []);
        stores = stores.filter(s => s.id !== id);
        await writeGitHubJSON(STORES_FILE, stores, `Delete store ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== SOLICITUDES ==========
app.get('/api/proveedor/solicitudes', async (req, res) => {
    try { res.json(await readGitHubJSON(REQUESTS_FILE, [])); } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.put('/api/proveedor/solicitudes/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { estado, comentarios, productosAprobados } = req.body;
        let requests = await readGitHubJSON(REQUESTS_FILE, []);
        let products = await readGitHubJSON(PRODUCTS_FILE, []);
        const idx = requests.findIndex(r => r.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Solicitud no encontrada' });

        requests[idx].estado = estado;
        requests[idx].comentarios = comentarios || '';
        requests[idx].fechaActualizacion = new Date().toISOString();

        if (estado === 'aceptada' && productosAprobados) {
            for (const pa of productosAprobados) {
                const pIdx = products.findIndex(p => p.id === parseInt(pa.productoId));
                if (pIdx !== -1 && products[pIdx].cantidad >= parseInt(pa.cantidadAprobada)) {
                    products[pIdx].cantidad -= parseInt(pa.cantidadAprobada);
                }
            }
            requests[idx].productosAprobados = productosAprobados;
            await writeGitHubJSON(PRODUCTS_FILE, products, `Stock out request ${id}`);

            // Sumar deuda a la tienda (crédito)
            let stores = await readGitHubJSON(STORES_FILE, []);
            const sIdx = stores.findIndex(s => s.id === requests[idx].tiendaId);
            if (sIdx !== -1) {
                let monto = 0;
                for (const pa of productosAprobados) {
                    const prod = products.find(p => p.id === parseInt(pa.productoId));
                    if (prod) monto += (prod.precioTienda || 0) * parseInt(pa.cantidadAprobada);
                }
                stores[sIdx].deuda = (stores[sIdx].deuda || 0) + monto;
                await writeGitHubJSON(STORES_FILE, stores, `Debt add store ${stores[sIdx].id}`);
            }
        } else if (estado === 'modificada' && productosAprobados) {
            requests[idx].productosAprobados = productosAprobados;
        }

        await writeGitHubJSON(REQUESTS_FILE, requests, `Update request ${id}`);
        res.json({ success: true, solicitud: requests[idx] });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/proveedor/solicitudes/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let requests = await readGitHubJSON(REQUESTS_FILE, []);
        const idx = requests.findIndex(r => r.id === id);
        if (idx === -1) return res.status(404).json({ error: 'No encontrada' });
        const sol = requests[idx];
        if (sol.estado === 'aceptada' && sol.productosAprobados) {
            let products = await readGitHubJSON(PRODUCTS_FILE, []);
            for (const pa of sol.productosAprobados) {
                const pIdx = products.findIndex(p => p.id === parseInt(pa.productoId));
                if (pIdx !== -1) products[pIdx].cantidad += parseInt(pa.cantidadAprobada);
            }
            await writeGitHubJSON(PRODUCTS_FILE, products, `Restore stock delete request ${id}`);
        }
        requests = requests.filter(r => r.id !== id);
        await writeGitHubJSON(REQUESTS_FILE, requests, `Delete request ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== ESTADÍSTICAS ==========
app.get('/api/proveedor/estadisticas', async (req, res) => {
    try {
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const tiendas = await readGitHubJSON(STORES_FILE, []);
        const solicitudes = await readGitHubJSON(REQUESTS_FILE, []);
        res.json({
            totalProductos: productos.length, totalTiendas: tiendas.length, totalSolicitudes: solicitudes.length,
            solicitudesPendientes: solicitudes.filter(s => s.estado === 'pendiente').length,
            solicitudesAceptadas: solicitudes.filter(s => s.estado === 'aceptada').length,
            solicitudesRechazadas: solicitudes.filter(s => s.estado === 'rechazada').length,
            stockTotal: productos.reduce((s, p) => s + (p.cantidad || 0), 0),
            productosBajoStock: productos.filter(p => p.cantidad < 5).length
        });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== ENVÍO DIRECTO MÚLTIPLE ==========
app.post('/api/proveedor/envios-directos', async (req, res) => {
    try {
        const { envios } = req.body;
        if (!Array.isArray(envios) || envios.length === 0) return res.status(400).json({ error: 'Envíos requeridos' });
        const stores = await readGitHubJSON(STORES_FILE, []);
        let products = await readGitHubJSON(PRODUCTS_FILE, []);
        let requests = await readGitHubJSON(REQUESTS_FILE, []);

        const needed = {};
        for (const env of envios) {
            for (const p of env.productos) needed[p.productoId] = (needed[p.productoId] || 0) + parseInt(p.cantidad);
        }
        for (const [pid, qty] of Object.entries(needed)) {
            const prod = products.find(p => p.id === parseInt(pid));
            if (!prod) return res.status(404).json({ error: `Producto ${pid} no encontrado` });
            if (prod.cantidad < qty) return res.status(400).json({ error: `Stock insuficiente para ${prod.nombre}` });
        }

        for (const [pid, qty] of Object.entries(needed)) {
            const prod = products.find(p => p.id === parseInt(pid));
            prod.cantidad -= qty;
            prod.movimientos = prod.movimientos || [];
            prod.movimientos.push({ tipo: 'salida_directa', cantidad: qty, fecha: new Date().toISOString() });
        }

        const nuevas = [];
        for (const env of envios) {
            const tienda = stores.find(s => s.id === parseInt(env.tiendaId));
            if (!tienda) continue;
            const newId = requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1;
            let total = 0;
            const prods = env.productos.map(p => {
                const prod = products.find(x => x.id === parseInt(p.productoId));
                if (prod) total += (prod.precioTienda || 0) * parseInt(p.cantidad);
                return { id: prod.id, nombre: prod.nombre, precioTienda: prod.precioTienda, precioVenta: prod.precioVenta, cantidad: parseInt(p.cantidad), unidad: prod.unidad, categoria: prod.categoria };
            });
            const sol = {
                id: newId, tiendaId: tienda.id, tiendaNombre: tienda.storename, tipo: 'envio_directo',
                productos: prods, total,
                comentarios: env.nota || 'Envío directo del proveedor',
                fecha: new Date().toISOString(), estado: 'aceptada', fechaActualizacion: new Date().toISOString(),
                productosAprobados: env.productos.map(p => ({ productoId: parseInt(p.productoId), cantidadSolicitada: parseInt(p.cantidad), cantidadAprobada: parseInt(p.cantidad) }))
            };
            requests.push(sol);
            nuevas.push(sol);
        }

        // Deuda por envíos directos
        let stores2 = await readGitHubJSON(STORES_FILE, []);
        for (const sol of nuevas) {
            const sIdx = stores2.findIndex(s => s.id === sol.tiendaId);
            if (sIdx !== -1) {
                stores2[sIdx].deuda = (stores2[sIdx].deuda || 0) + sol.total;
            }
        }
        await writeGitHubJSON(STORES_FILE, stores2, `Debt direct shipments`);
        await writeGitHubJSON(PRODUCTS_FILE, products, `Direct shipment stock out`);
        await writeGitHubJSON(REQUESTS_FILE, requests, `Direct shipments`);
        res.json({ success: true, solicitudes: nuevas });
    } catch (e) { res.status(500).json({ error: 'Error en envío directo' }); }
});

// Registro operaciones
app.get('/api/proveedor/registro-operaciones', async (req, res) => {
    try {
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        const logs = [];
        requests.forEach(r => {
            if (r.tipo === 'envio_directo') {
                logs.push({ id: r.id, tipo: 'envio_directo', titulo: `Envío directo #${r.id}`, descripcion: `Enviado a ${r.tiendaNombre}: ${r.productos.map(p => `${p.nombre} (${p.cantidad})`).join(', ')}`, detalles: r.comentarios, fecha: r.fecha });
            } else {
                logs.push({ id: r.id, tipo: 'solicitud_creada', titulo: `Solicitud #${r.id}`, descripcion: `De ${r.tiendaNombre} - Estado: ${r.estado}`, detalles: r.comentarios, fecha: r.fecha });
                if (r.fechaActualizacion) logs.push({ id: r.id, tipo: `solicitud_${r.estado}`, titulo: `Solicitud #${r.id} ${r.estado}`, descripcion: `Tienda: ${r.tiendaNombre}`, detalles: r.comentarios, fecha: r.fechaActualizacion });
            }
        });
        logs.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        res.json(logs);
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/proveedor/registro-operaciones/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let requests = await readGitHubJSON(REQUESTS_FILE, []);
        requests = requests.filter(r => r.id !== id);
        await writeGitHubJSON(REQUESTS_FILE, requests, `Delete log/request ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== INFORMES (Recibidos de tiendas) ==========
app.get('/api/proveedor/informes', async (req, res) => {
    try {
        const reports = await readGitHubJSON(REPORTS_FILE, []);
        res.json(reports.sort((a, b) => new Date(b.fechaEnvio) - new Date(a.fechaEnvio)));
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.post('/api/tienda/informes', async (req, res) => {
    try {
        const report = req.body;
        const reports = await readGitHubJSON(REPORTS_FILE, []);
        const newId = reports.length > 0 ? Math.max(...reports.map(r => r.id)) + 1 : 1;
        report.id = newId;
        report.fechaEnvio = new Date().toISOString();
        reports.push(report);
        await writeGitHubJSON(REPORTS_FILE, reports, `New report from store ${report.tiendaNombre}`);

        // Actualizar fechaUltimaVenta en productos vendidos
        if (report.productosVendidos && report.productosVendidos.length > 0) {
            let products = await readGitHubJSON(PRODUCTS_FILE, []);
            let changed = false;
            for (const pv of report.productosVendidos) {
                const pIdx = products.findIndex(p => p.id === parseInt(pv.id));
                if (pIdx !== -1) { products[pIdx].fechaUltimaVenta = report.fechaFin || new Date().toISOString(); changed = true; }
            }
            if (changed) await writeGitHubJSON(PRODUCTS_FILE, products, `Update last sale dates`);
        }

        res.json({ success: true, informe: report });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/proveedor/informes/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let reports = await readGitHubJSON(REPORTS_FILE, []);
        reports = reports.filter(r => r.id !== id);
        await writeGitHubJSON(REPORTS_FILE, reports, `Delete report ${id}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== ESTADO FINANCIERO ==========
app.get('/api/proveedor/estado', async (req, res) => {
    try {
        const { desde, hasta } = req.query;
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const tiendas = await readGitHubJSON(STORES_FILE, []);
        const reports = await readGitHubJSON(REPORTS_FILE, []);
        const solicitudes = await readGitHubJSON(REQUESTS_FILE, []);
        const priceHist = await readGitHubJSON(PRICEHISTORY_FILE, []);

        const filteredReports = reports.filter(r => {
            const f = new Date(r.fechaFin || r.fechaEnvio);
            if (desde && f < new Date(desde)) return false;
            if (hasta && f > new Date(hasta + 'T23:59:59')) return false;
            return true;
        });

        // 1. Productos comprados (inversión inicial + stock actual)
        let inversionTotal = 0;
        const productosComprados = productos.map(p => {
            const costoUnit = p.precioCompra || 0;
            const costoTotal = costoUnit * (p.cantidad || 0);
            inversionTotal += costoTotal;
            return { id: p.id, nombre: p.nombre, cantidad: p.cantidad || 0, costoUnitario: costoUnit, costoTotal };
        });

        // 2. Unidades vendidas totales por producto (según informes)
        const vendidosMap = {};
        filteredReports.forEach(r => {
            (r.productosVendidos || []).forEach(pv => {
                vendidosMap[pv.id] = (vendidosMap[pv.id] || 0) + (pv.cantidad || 0);
            });
        });

        // 3. En tiendas (calculado: enviado - vendido)
        const enviadosMap = {};
        solicitudes.filter(s => s.estado === 'aceptada' && s.productosAprobados).forEach(s => {
            s.productosAprobados.forEach(pa => {
                enviadosMap[pa.productoId] = (enviadosMap[pa.productoId] || 0) + (pa.cantidadAprobada || 0);
            });
        });

        let totalVendidos = 0, totalEnAlmacen = 0, totalEnTiendas = 0;
        const unidadesPorProducto = productos.map(p => {
            const vendidos = vendidosMap[p.id] || 0;
            const enAlmacen = p.cantidad || 0;
            const enviados = enviadosMap[p.id] || 0;
            const enTiendas = Math.max(0, enviados - vendidos);
            totalVendidos += vendidos;
            totalEnAlmacen += enAlmacen;
            totalEnTiendas += enTiendas;
            return { id: p.id, nombre: p.nombre, vendidos, enAlmacen, enTiendas, total: vendidos + enAlmacen + enTiendas };
        });

        // 4. Finanzas
        let recaudacionTiendas = 0, ingresosProveedor = 0, costoVendido = 0;
        filteredReports.forEach(r => {
            (r.productosVendidos || []).forEach(pv => {
                recaudacionTiendas += (pv.precioVenta || 0) * (pv.cantidad || 0);
                ingresosProveedor += (pv.precioTienda || 0) * (pv.cantidad || 0);
                costoVendido += (pv.precioCompra || 0) * (pv.cantidad || 0);
            });
        });
        const gananciaNeta = ingresosProveedor - costoVendido;
        const roi = inversionTotal > 0 ? (gananciaNeta / inversionTotal) * 100 : 0;
        const puntoEquilibrio = Math.max(0, inversionTotal - ingresosProveedor);

        // 5. Ranking tiendas (por total vendido en informe)
        const rankingTiendas = tiendas.map(t => {
            let unidades = 0, recaudado = 0;
            filteredReports.filter(r => r.tiendaId === t.id).forEach(r => {
                (r.productosVendidos || []).forEach(pv => {
                    unidades += pv.cantidad || 0;
                    recaudado += (pv.precioVenta || 0) * (pv.cantidad || 0);
                });
            });
            return { id: t.id, storename: t.storename, unidades, recaudado, deuda: t.deuda || 0 };
        }).sort((a, b) => b.unidades - a.unidades);

        // 6. Top productos (general y por tienda)
        const topGeneral = Object.entries(vendidosMap).map(([id, cant]) => {
            const p = productos.find(x => x.id === parseInt(id));
            return { id: parseInt(id), nombre: p ? p.nombre : '?', cantidad: cant };
        }).sort((a, b) => b.cantidad - a.cantidad);

        const topPorTienda = {};
        tiendas.forEach(t => {
            const map = {};
            filteredReports.filter(r => r.tiendaId === t.id).forEach(r => {
                (r.productosVendidos || []).forEach(pv => {
                    map[pv.id] = (map[pv.id] || 0) + (pv.cantidad || 0);
                });
            });
            topPorTienda[t.id] = Object.entries(map).map(([id, cant]) => {
                const p = productos.find(x => x.id === parseInt(id));
                return { id: parseInt(id), nombre: p ? p.nombre : '?', cantidad: cant };
            }).sort((a, b) => b.cantidad - a.cantidad);
        });

        // 7. Productos sin vender > 1 semana
        const haceUnaSemana = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const sinVender = productos.filter(p => {
            if (!p.fechaUltimaVenta) return true;
            return new Date(p.fechaUltimaVenta) < haceUnaSemana;
        }).map(p => ({
            id: p.id, nombre: p.nombre,
            diasSinVenta: p.fechaUltimaVenta ? Math.floor((Date.now() - new Date(p.fechaUltimaVenta)) / 86400000) : 'Nunca vendido',
            stock: p.cantidad || 0
        }));

        // 8. Historial de precios y márgenes (resumen)
        const margenes = productos.map(p => ({
            id: p.id, nombre: p.nombre,
            precioCompra: p.precioCompra, precioTienda: p.precioTienda, precioVenta: p.precioVenta,
            margenProveedor: (p.precioTienda || 0) - (p.precioCompra || 0),
            margenTienda: (p.precioVenta || 0) - (p.precioTienda || 0),
            margenContribucion: p.precioTienda > 0 ? (((p.precioTienda - p.precioCompra) / p.precioTienda) * 100).toFixed(1) : 0
        }));

        // 9. Alertas de stock mínimo / sobrestock
        const alertasStock = productos.map(p => {
            const diasInv = (vendidosMap[p.id] || 0) > 0 ? ((p.cantidad || 0) / ((vendidosMap[p.id] || 0) / 30)).toFixed(0) : '∞';
            return {
                id: p.id, nombre: p.nombre, cantidad: p.cantidad || 0,
                estado: (p.cantidad || 0) < 5 ? 'bajo' : (p.cantidad || 0) > 200 ? 'sobrestock' : 'ok',
                diasInventario: diasInv
            };
        });

        // 10. Cuentas por cobrar
        const cuentasPorCobrar = tiendas.filter(t => (t.deuda || 0) > 0).map(t => ({
            id: t.id, storename: t.storename, deuda: t.deuda || 0
        }));

        // 11. Semáforo financiero (criterio)
        let semaforo = 'verde';
        if (gananciaNeta < 0 || roi < 0) semaforo = 'rojo';
        else if (roi < 15 || cuentasPorCobrar.length > 2 || alertasStock.filter(a => a.estado === 'bajo').length > 3) semaforo = 'amarillo';

        // 12. Proyección con media móvil (últimos 7 días -> próximos 7)
        const ventasPorDia = {};
        filteredReports.forEach(r => {
            const f = (r.fechaFin || r.fechaEnvio || '').substring(0, 10);
            if (!f) return;
            (r.productosVendidos || []).forEach(pv => {
                ventasPorDia[f] = (ventasPorDia[f] || 0) + (pv.cantidad || 0);
            });
        });
        const dias = Object.keys(ventasPorDia).sort();
        const ultimos7 = dias.slice(-7).map(d => ventasPorDia[d]);
        const promedioDiario = ultimos7.length > 0 ? ultimos7.reduce((a, b) => a + b, 0) / ultimos7.length : 0;
        const proyeccion7Dias = promedioDiario * 7;

        // 13. Costo de oportunidad stock estancado (>30 días)
        const stockEstancado = productos.filter(p => {
            if (!p.fechaUltimaVenta) return true;
            return (Date.now() - new Date(p.fechaUltimaVenta)) > 30 * 86400000;
        });
        const costoOportunidad = stockEstancado.reduce((s, p) => s + (p.cantidad || 0) * (p.precioCompra || 0), 0);

        // 14. Índice de dependencia de tiendas
        const totalRecaudado = rankingTiendas.reduce((s, t) => s + t.recaudado, 0);
        const dependencia = rankingTiendas.length > 0 && totalRecaudado > 0
            ? ((rankingTiendas[0].recaudado / totalRecaudado) * 100).toFixed(1)
            : 0;

        // 15. Valorización inventario
        const valorInventarioCosto = productos.reduce((s, p) => s + (p.cantidad || 0) * (p.precioCompra || 0), 0);
        const valorInventarioTienda = productos.reduce((s, p) => s + (p.cantidad || 0) * (p.precioTienda || 0), 0);

        res.json({
            // Inventario
            productosComprados,
            inversionTotal,
            unidadesPorProducto,
            totalVendidos, totalEnAlmacen, totalEnTiendas,
            // Finanzas
            recaudacionTiendas, ingresosProveedor, costoVendido,
            gananciaNeta, roi, puntoEquilibrio,
            // Rankings
            rankingTiendas,
            topGeneral,
            topPorTienda,
            sinVender,
            // Extras
            margenes,
            alertasStock,
            cuentasPorCobrar,
            semaforo,
            proyeccion7Dias,
            costoOportunidad,
            dependencia,
            valorInventarioCosto,
            valorInventarioTienda,
            historialPrecios: priceHist,
            ventasPorDia
        });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Error al calcular estado' });
    }
});

// ========== TIENDA ==========
app.post('/api/tienda/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const stores = await readGitHubJSON(STORES_FILE, []);
        const store = stores.find(s => s.username === username && s.activa);
        if (!store) return res.status(401).json({ success: false, error: 'Tienda no encontrada' });
        if (store.password !== password) return res.status(401).json({ success: false, error: 'Contraseña incorrecta' });
        res.json({ success: true, store: { id: store.id, storename: store.storename, username: store.username, deuda: store.deuda || 0 } });
    } catch (e) { res.status(500).json({ success: false, error: 'Error' }); }
});

app.get('/api/tienda/productos', async (req, res) => {
    try { res.json(await readGitHubJSON(PRODUCTS_FILE, [])); } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.post('/api/tienda/solicitudes', async (req, res) => {
    try {
        const { tiendaId, productos, total, comentarios } = req.body;
        let requests = await readGitHubJSON(REQUESTS_FILE, []);
        const stores = await readGitHubJSON(STORES_FILE, []);
        const tienda = stores.find(s => s.id === parseInt(tiendaId));
        if (!tienda) return res.status(404).json({ error: 'Tienda no encontrada' });
        const products = await readGitHubJSON(PRODUCTS_FILE, []);
        for (const p of productos) {
            const prod = products.find(x => x.id === parseInt(p.id));
            if (!prod || prod.cantidad < parseInt(p.cantidad)) return res.status(400).json({ error: 'Stock insuficiente' });
        }
        const newId = requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1;
        const sol = { id: newId, tiendaId: parseInt(tiendaId), tiendaNombre: tienda.storename, productos: productos.map(p => ({ id: parseInt(p.id), nombre: p.nombre, precioCompra: p.precioCompra, precioTienda: p.precioTienda, precioVenta: p.precioVenta, cantidad: parseInt(p.cantidad), unidad: p.unidad, categoria: p.categoria })), total, comentarios: comentarios || '', fecha: new Date().toISOString(), estado: 'pendiente', fechaActualizacion: null };
        requests.push(sol);
        await writeGitHubJSON(REQUESTS_FILE, requests, `New request from ${tienda.storename}`);
        res.json({ success: true, solicitud: sol });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.get('/api/tienda/:id/solicitudes', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const reqs = await readGitHubJSON(REQUESTS_FILE, []);
        res.json(reqs.filter(r => r.tiendaId === id));
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/tienda/:id/solicitudes/:solId', async (req, res) => {
    try {
        const solId = parseInt(req.params.solId);
        let requests = await readGitHubJSON(REQUESTS_FILE, []);
        requests = requests.filter(r => r.id !== solId);
        await writeGitHubJSON(REQUESTS_FILE, requests, `Delete request ${solId}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.get('/api/tienda/:id/productos-aprobados', async (req, res) => {
    try {
        const tiendaId = parseInt(req.params.id);
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        const products = await readGitHubJSON(PRODUCTS_FILE, []);
        const aprobados = [];
        requests.filter(r => r.tiendaId === tiendaId && r.estado === 'aceptada').forEach(sol => {
            (sol.productosAprobados || []).forEach(pa => {
                const info = products.find(p => p.id === parseInt(pa.productoId));
                if (info) aprobados.push({ ...info, cantidadAprobada: pa.cantidadAprobada, fechaAprobacion: sol.fechaActualizacion, solicitudId: sol.id });
            });
        });
        res.json(aprobados);
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.get('/api/tienda/:id/registro-actividades', async (req, res) => {
    try {
        const tiendaId = parseInt(req.params.id);
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        const acts = [];
        requests.filter(r => r.tiendaId === tiendaId).forEach(sol => {
            acts.push({ tipo: 'solicitud', id: sol.id, fecha: sol.fecha, estado: sol.estado, detalles: `Solicitud #${sol.id} - ${sol.estado}`, productos: sol.productos, total: sol.total });
            if (sol.fechaActualizacion) acts.push({ tipo: 'actualizacion', id: sol.id, fecha: sol.fechaActualizacion, estado: sol.estado, detalles: `Solicitud #${sol.id} ${sol.estado}`, comentarios: sol.comentarios });
        });
        acts.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        res.json(acts);
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.get('/api/tienda/:id/informes', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const reports = await readGitHubJSON(REPORTS_FILE, []);
        res.json(reports.filter(r => r.tiendaId === id).sort((a, b) => new Date(b.fechaEnvio) - new Date(a.fechaEnvio)));
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

app.delete('/api/tienda/:id/informes/:repId', async (req, res) => {
    try {
        const repId = parseInt(req.params.repId);
        let reports = await readGitHubJSON(REPORTS_FILE, []);
        reports = reports.filter(r => r.id !== repId);
        await writeGitHubJSON(REPORTS_FILE, reports, `Delete report ${repId}`);
        res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Error' }); }
});

// ========== ERRORES ==========
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada', path: req.originalUrl }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Error interno' }); });

initializeFiles().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Servidor en puerto ${PORT}`);
        console.log(`☁️ GitHub: ${GITHUB_REPO} (${GITHUB_BRANCH})`);
    });
}).catch(err => { console.error(err); process.exit(1); });
