const express = require('express');
const cors = require('cors');
const path = require('path');
const { Octokit } = require('@octokit/rest');

const app = express();
const PORT = process.env.PORT || 3000;

// ========== CONFIGURACIÓN GITHUB ==========
const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const GITHUB_REPO = process.env.GITHUB_REPO; // "owner/repo"
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const [OWNER, REPO] = (GITHUB_REPO || '').split('/');

// ========== FUNCIONES DE LECTURA/ESCRITURA EN GITHUB ==========
async function readGitHubJSON(filePath, defaultValue = []) {
    try {
        const { data } = await octokit.repos.getContent({
            owner: OWNER,
            repo: REPO,
            path: filePath,
            ref: GITHUB_BRANCH
        });
        const content = Buffer.from(data.content, 'base64').toString('utf8');
        return JSON.parse(content);
    } catch (err) {
        if (err.status === 404) {
            // El archivo no existe: lo creamos con el valor por defecto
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
        const { data: existing } = await octokit.repos.getContent({
            owner: OWNER,
            repo: REPO,
            path: filePath,
            ref: GITHUB_BRANCH
        });
        sha = existing.sha;
    } catch (err) {
        // Si no existe, sha queda undefined y se crea nuevo
    }

    await octokit.repos.createOrUpdateFileContents({
        owner: OWNER,
        repo: REPO,
        path: filePath,
        message,
        content,
        sha,
        branch: GITHUB_BRANCH
    });
}

// ========== ARCHIVOS LÓGICOS ==========
const PRODUCTS_FILE = 'products.json';
const STORES_FILE = 'stores.json';
const REQUESTS_FILE = 'requests.json';

const PROVEEDOR_CREDENTIALS = {
    username: 'Admin429',
    password: 'adm429'
};

// ========== SERVIR FRONTEND ==========
app.use(express.static(path.join(__dirname, 'public')));

// ========== CORS ==========
const corsOptions = {
    origin: (origin, callback) => callback(null, true),
    credentials: true,
    optionsSuccessStatus: 200,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'username', 'password']
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// ========== MIDDLEWARES ==========
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use((req, res, next) => {
    console.log(`📥 [${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
});

// ========== INICIALIZACIÓN (crea los archivos si no existen) ==========
async function initializeFiles() {
    await readGitHubJSON(PRODUCTS_FILE, [
        {
            id: 1,
            nombre: 'Mermelada de Fresa',
            descripcion: 'Mermelada artesanal 250g',
            precio: 3.99,
            cantidad: 100,
            categoria: 'confituras',
            unidad: 'frasco',
            fecha: new Date().toISOString()
        },
        {
            id: 2,
            nombre: 'Miel de Abeja Pura',
            descripcion: 'Miel 100% natural 500g',
            precio: 8.5,
            cantidad: 50,
            categoria: 'endulzantes',
            unidad: 'frasco',
            fecha: new Date().toISOString()
        }
    ]);

    await readGitHubJSON(STORES_FILE, [
        {
            id: 1,
            storename: 'Tienda Central',
            username: 'tienda1',
            password: 'tienda123',
            fechaCreacion: new Date().toISOString(),
            activa: true
        },
        {
            id: 2,
            storename: 'Supermercado Norte',
            username: 'tienda2',
            password: 'tienda456',
            fechaCreacion: new Date().toISOString(),
            activa: true
        }
    ]);

    await readGitHubJSON(REQUESTS_FILE, []);
}

// ========== RUTAS DE DIAGNÓSTICO ==========
app.get('/ping', (req, res) => res.send('pong'));
app.get('/health', (req, res) => res.json({ status: 'healthy', timestamp: new Date().toISOString() }));
app.get('/api/status', (req, res) => res.json({ status: 'online', timestamp: new Date().toISOString() }));

// ========== PROVEEDOR ==========
app.post('/api/proveedor/login', (req, res) => {
    const { username, password } = req.body;
    if (username === PROVEEDOR_CREDENTIALS.username && password === PROVEEDOR_CREDENTIALS.password) {
        res.json({ success: true, user: { username } });
    } else {
        res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
    }
});

app.get('/api/proveedor/productos', async (req, res) => {
    try {
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        res.json(productos);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer productos' });
    }
});

app.post('/api/proveedor/productos', async (req, res) => {
    try {
        const { nombre, descripcion, precio, cantidad, categoria, unidad } = req.body;
        if (!nombre || !precio || !cantidad || !categoria || !unidad) {
            return res.status(400).json({ error: 'Faltan campos requeridos' });
        }
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const newId = productos.length > 0 ? Math.max(...productos.map(p => p.id)) + 1 : 1;
        const nuevo = {
            id: newId,
            nombre,
            descripcion: descripcion || '',
            precio: parseFloat(precio),
            cantidad: parseInt(cantidad),
            categoria,
            unidad,
            fecha: new Date().toISOString()
        };
        productos.push(nuevo);
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Add product ${nombre}`);
        res.status(201).json({ success: true, producto: nuevo });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear producto' });
    }
});

app.put('/api/proveedor/productos/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const idx = productos.findIndex(p => p.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Producto no encontrado' });
        productos[idx] = { ...productos[idx], ...req.body, id };
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Update product ${id}`);
        res.json({ success: true, producto: productos[idx] });
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar producto' });
    }
});

app.delete('/api/proveedor/productos/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const idx = productos.findIndex(p => p.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Producto no encontrado' });
        productos = productos.filter(p => p.id !== id);
        await writeGitHubJSON(PRODUCTS_FILE, productos, `Delete product ${id}`);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar producto' });
    }
});

app.get('/api/proveedor/tiendas', async (req, res) => {
    try {
        const tiendas = await readGitHubJSON(STORES_FILE, []);
        res.json(tiendas);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer tiendas' });
    }
});

app.post('/api/proveedor/tiendas', async (req, res) => {
    try {
        const { storename, username, password } = req.body;
        const stores = await readGitHubJSON(STORES_FILE, []);
        if (stores.some(s => s.username === username)) {
            return res.status(400).json({ error: 'El usuario ya existe' });
        }
        const newId = stores.length > 0 ? Math.max(...stores.map(s => s.id)) + 1 : 1;
        const nueva = {
            id: newId,
            storename,
            username,
            password,
            fechaCreacion: new Date().toISOString(),
            activa: true
        };
        stores.push(nueva);
        await writeGitHubJSON(STORES_FILE, stores, `Add store ${storename}`);
        res.json({ success: true, tienda: nueva });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear tienda' });
    }
});

app.delete('/api/proveedor/tiendas/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        let stores = await readGitHubJSON(STORES_FILE, []);
        stores = stores.filter(s => s.id !== id);
        await writeGitHubJSON(STORES_FILE, stores, `Delete store ${id}`);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Error al eliminar tienda' });
    }
});

app.get('/api/proveedor/solicitudes', async (req, res) => {
    try {
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        res.json(requests);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer solicitudes' });
    }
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
                if (pIdx !== -1) {
                    products[pIdx].cantidad -= parseInt(pa.cantidadAprobada);
                    products[pIdx].movimientos = products[pIdx].movimientos || [];
                    products[pIdx].movimientos.push({
                        tipo: 'salida',
                        cantidad: parseInt(pa.cantidadAprobada),
                        fecha: new Date().toISOString(),
                        destino: requests[idx].tiendaNombre,
                        solicitudId: id
                    });
                }
            }
            requests[idx].productosAprobados = productosAprobados;
            await writeGitHubJSON(PRODUCTS_FILE, products, `Stock out for request ${id}`);
        } else if (estado === 'modificada' && productosAprobados) {
            requests[idx].productosAprobados = productosAprobados;
        }

        await writeGitHubJSON(REQUESTS_FILE, requests, `Update request ${id} to ${estado}`);
        res.json({ success: true, solicitud: requests[idx] });
    } catch (err) {
        res.status(500).json({ error: 'Error al actualizar solicitud' });
    }
});

app.get('/api/proveedor/estadisticas', async (req, res) => {
    try {
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        const tiendas = await readGitHubJSON(STORES_FILE, []);
        const solicitudes = await readGitHubJSON(REQUESTS_FILE, []);
        res.json({
            totalProductos: productos.length,
            totalTiendas: tiendas.length,
            totalSolicitudes: solicitudes.length,
            solicitudesPendientes: solicitudes.filter(s => s.estado === 'pendiente').length,
            solicitudesAceptadas: solicitudes.filter(s => s.estado === 'aceptada').length,
            solicitudesRechazadas: solicitudes.filter(s => s.estado === 'rechazada').length,
            stockTotal: productos.reduce((sum, p) => sum + (p.cantidad || 0), 0),
            productosBajoStock: productos.filter(p => p.cantidad < 5).length
        });
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
});

// ========== ENVÍO DIRECTO ==========
app.post('/api/proveedor/envios-directos', async (req, res) => {
    try {
        const { tiendaId, productoId, cantidad, nota } = req.body;
        const stores = await readGitHubJSON(STORES_FILE, []);
        let products = await readGitHubJSON(PRODUCTS_FILE, []);
        let requests = await readGitHubJSON(REQUESTS_FILE, []);

        const tienda = stores.find(s => s.id === parseInt(tiendaId));
        const producto = products.find(p => p.id === parseInt(productoId));
        if (!tienda || !producto) return res.status(404).json({ error: 'Tienda o producto no encontrado' });
        if (producto.cantidad < parseInt(cantidad)) return res.status(400).json({ error: 'Stock insuficiente' });

        producto.cantidad -= parseInt(cantidad);
        producto.movimientos = producto.movimientos || [];
        producto.movimientos.push({
            tipo: 'salida_directa',
            cantidad: parseInt(cantidad),
            fecha: new Date().toISOString(),
            destino: tienda.storename,
            nota: nota || ''
        });

        const newId = requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1;
        const nueva = {
            id: newId,
            tiendaId: parseInt(tiendaId),
            tiendaNombre: tienda.storename,
            tipo: 'envio_directo',
            productos: [{
                id: producto.id,
                nombre: producto.nombre,
                precio: producto.precio,
                cantidad: parseInt(cantidad),
                unidad: producto.unidad,
                categoria: producto.categoria
            }],
            total: producto.precio * parseInt(cantidad),
            comentarios: nota || 'Envío directo del proveedor',
            fecha: new Date().toISOString(),
            estado: 'aceptada',
            fechaActualizacion: new Date().toISOString(),
            productosAprobados: [{
                productoId: producto.id,
                cantidadSolicitada: parseInt(cantidad),
                cantidadAprobada: parseInt(cantidad)
            }]
        };
        requests.push(nueva);

        await writeGitHubJSON(PRODUCTS_FILE, products, `Direct shipment stock out`);
        await writeGitHubJSON(REQUESTS_FILE, requests, `Direct shipment to ${tienda.storename}`);
        res.json({ success: true, solicitud: nueva });
    } catch (err) {
        res.status(500).json({ error: 'Error al registrar envío directo' });
    }
});

// ========== REGISTRO DE OPERACIONES ==========
app.get('/api/proveedor/registro-operaciones', async (req, res) => {
    try {
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        const logs = [];
        requests.forEach(r => {
            if (r.tipo === 'envio_directo') {
                logs.push({
                    tipo: 'envio_directo',
                    titulo: `Envío directo #${r.id}`,
                    descripcion: `Enviado a ${r.tiendaNombre}: ${r.productos.map(p => `${p.nombre} (${p.cantidad} ${p.unidad})`).join(', ')}`,
                    detalles: r.comentarios,
                    fecha: r.fecha
                });
            } else {
                logs.push({
                    tipo: 'solicitud_creada',
                    titulo: `Solicitud #${r.id} recibida`,
                    descripcion: `De ${r.tiendaNombre} - Estado: ${r.estado}`,
                    detalles: r.comentarios,
                    fecha: r.fecha
                });
                if (r.fechaActualizacion) {
                    logs.push({
                        tipo: r.estado === 'aceptada' ? 'solicitud_aceptada' : r.estado === 'rechazada' ? 'solicitud_rechazada' : 'solicitud_modificada',
                        titulo: `Solicitud #${r.id} ${r.estado}`,
                        descripcion: `Tienda: ${r.tiendaNombre}`,
                        detalles: r.comentarios,
                        fecha: r.fechaActualizacion
                    });
                }
            }
        });
        logs.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        res.json(logs);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer registro de operaciones' });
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
        res.json({ success: true, store: { id: store.id, storename: store.storename, username: store.username } });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Error en autenticación' });
    }
});

app.get('/api/tienda/productos', async (req, res) => {
    try {
        const productos = await readGitHubJSON(PRODUCTS_FILE, []);
        res.json(productos);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer productos' });
    }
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
            if (!prod || prod.cantidad < parseInt(p.cantidad)) {
                return res.status(400).json({ error: 'Stock insuficiente' });
            }
        }

        const newId = requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1;
        const nueva = {
            id: newId,
            tiendaId: parseInt(tiendaId),
            tiendaNombre: tienda.storename,
            productos: productos.map(p => ({
                id: parseInt(p.id),
                nombre: p.nombre,
                precio: p.precio,
                cantidad: parseInt(p.cantidad),
                unidad: p.unidad,
                categoria: p.categoria
            })),
            total,
            comentarios: comentarios || '',
            fecha: new Date().toISOString(),
            estado: 'pendiente',
            fechaActualizacion: null
        };
        requests.push(nueva);
        await writeGitHubJSON(REQUESTS_FILE, requests, `New request from ${tienda.storename}`);
        res.json({ success: true, solicitud: nueva });
    } catch (err) {
        res.status(500).json({ error: 'Error al crear solicitud' });
    }
});

app.get('/api/tienda/:id/solicitudes', async (req, res) => {
    try {
        const tiendaId = parseInt(req.params.id);
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        res.json(requests.filter(r => r.tiendaId === tiendaId));
    } catch (err) {
        res.status(500).json({ error: 'Error al leer solicitudes' });
    }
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
                if (info) {
                    aprobados.push({
                        ...info,
                        cantidadAprobada: pa.cantidadAprobada,
                        fechaAprobacion: sol.fechaActualizacion,
                        solicitudId: sol.id
                    });
                }
            });
        });
        res.json(aprobados);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer productos aprobados' });
    }
});

app.get('/api/tienda/:id/registro-actividades', async (req, res) => {
    try {
        const tiendaId = parseInt(req.params.id);
        const requests = await readGitHubJSON(REQUESTS_FILE, []);
        const activities = [];
        requests.filter(r => r.tiendaId === tiendaId).forEach(sol => {
            activities.push({
                tipo: 'solicitud',
                id: sol.id,
                fecha: sol.fecha,
                estado: sol.estado,
                detalles: `Solicitud #${sol.id} - ${sol.estado}`,
                productos: sol.productos,
                total: sol.total
            });
            if (sol.fechaActualizacion) {
                activities.push({
                    tipo: 'actualizacion',
                    id: sol.id,
                    fecha: sol.fechaActualizacion,
                    estado: sol.estado,
                    detalles: `Solicitud #${sol.id} ${sol.estado}`,
                    comentarios: sol.comentarios
                });
            }
        });
        activities.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        res.json(activities);
    } catch (err) {
        res.status(500).json({ error: 'Error al leer registro de actividades' });
    }
});

// ========== MANEJO DE ERRORES ==========
app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada', path: req.originalUrl });
});

app.use((err, req, res, next) => {
    console.error('🔥 ERROR GLOBAL:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
});

// ========== ARRANQUE ==========
initializeFiles().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        console.log('='.repeat(60));
        console.log(`🚀 SERVIDOR INICIADO EN PUERTO ${PORT}`);
        console.log(`🌐 Sirviendo frontend desde /public`);
        console.log(`☁️ Datos persistentes en GitHub: ${GITHUB_REPO} (${GITHUB_BRANCH})`);
        console.log('='.repeat(60));
    });
}).catch(err => {
    console.error('❌ Error inicializando archivos en GitHub:', err);
    process.exit(1);
});
