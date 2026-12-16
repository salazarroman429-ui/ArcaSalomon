const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ========== SERVIR ARCHIVOS ESTÁTICOS DE /public ==========
app.use(express.static(path.join(__dirname, 'public')));

// ========== CONFIGURACIÓN CORS ==========
const corsOptions = {
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        return callback(null, true);
    },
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

// ========== ARCHIVOS DE PERSISTENCIA ==========
const DATA_DIR = process.cwd();
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const STORES_FILE = path.join(DATA_DIR, 'stores.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'requests.json');

const PROVEEDOR_CREDENTIALS = {
    username: "Admin429",
    password: "adm429"
};

function initializeFiles() {
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            const initialProducts = [
                {
                    id: 1,
                    nombre: "Mermelada de Fresa",
                    descripcion: "Mermelada artesanal 250g",
                    precio: 3.99,
                    cantidad: 100,
                    categoria: "confituras",
                    unidad: "frasco",
                    fecha: new Date().toISOString()
                },
                {
                    id: 2,
                    nombre: "Miel de Abeja Pura",
                    descripcion: "Miel 100% natural 500g",
                    precio: 8.50,
                    cantidad: 50,
                    categoria: "endulzantes",
                    unidad: "frasco",
                    fecha: new Date().toISOString()
                }
            ];
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(initialProducts, null, 2));
        }

        if (!fs.existsSync(STORES_FILE)) {
            const initialStores = [
                {
                    id: 1,
                    storename: "Tienda Central",
                    username: "tienda1",
                    password: "tienda123",
                    fechaCreacion: new Date().toISOString(),
                    activa: true
                },
                {
                    id: 2,
                    storename: "Supermercado Norte",
                    username: "tienda2",
                    password: "tienda456",
                    fechaCreacion: new Date().toISOString(),
                    activa: true
                }
            ];
            fs.writeFileSync(STORES_FILE, JSON.stringify(initialStores, null, 2));
        }

        if (!fs.existsSync(REQUESTS_FILE)) {
            fs.writeFileSync(REQUESTS_FILE, JSON.stringify([], null, 2));
        }
    } catch (error) {
        console.error('❌ Error inicializando archivos:', error);
    }
}

initializeFiles();

// ========== RUTAS DE DIAGNÓSTICO ==========
app.get('/ping', (req, res) => res.send('pong'));

app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'proveedor-tienda-api',
        version: '2.1.0'
    });
});

app.get('/api/status', (req, res) => {
    res.json({
        status: 'online',
        message: 'Servidor funcionando correctamente',
        timestamp: new Date().toISOString()
    });
});

app.get('/api/debug/cors', (req, res) => {
    res.json({
        timestamp: new Date().toISOString(),
        origin: req.headers.origin,
        headers: req.headers
    });
});

// ========== RUTAS DEL PROVEEDOR ==========

// Login proveedor
app.post('/api/proveedor/login', (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ success: false, error: 'Usuario y contraseña requeridos' });
        }
        if (username === PROVEEDOR_CREDENTIALS.username && password === PROVEEDOR_CREDENTIALS.password) {
            res.json({
                success: true,
                message: 'Login exitoso',
                user: { username: PROVEEDOR_CREDENTIALS.username },
                timestamp: new Date().toISOString()
            });
        } else {
            res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error en el servidor', details: error.message });
    }
});

// Obtener productos
app.get('/api/proveedor/productos', (req, res) => {
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify([], null, 2));
        }
        const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        res.json(productos);
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error al leer productos', details: error.message });
    }
});

// Crear producto
app.post('/api/proveedor/productos', (req, res) => {
    try {
        const { nombre, descripcion, precio, cantidad, categoria, unidad } = req.body;
        if (!nombre || !precio || !cantidad || !categoria || !unidad) {
            return res.status(400).json({
                success: false,
                error: 'Faltan campos requeridos: nombre, precio, cantidad, categoria, unidad'
            });
        }

        let productos = [];
        if (fs.existsSync(PRODUCTS_FILE)) {
            productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        }

        const newId = productos.length > 0 ? Math.max(...productos.map(p => p.id)) + 1 : 1;
        const nuevoProducto = {
            id: newId,
            nombre,
            descripcion: descripcion || '',
            precio: parseFloat(precio),
            cantidad: parseInt(cantidad),
            categoria,
            unidad,
            fecha: new Date().toISOString()
        };

        productos.push(nuevoProducto);
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));

        res.status(201).json({
            success: true,
            message: 'Producto creado exitosamente',
            producto: nuevoProducto,
            totalProductos: productos.length
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error al crear producto', details: error.message });
    }
});

// Actualizar producto
app.put('/api/proveedor/productos/:id', (req, res) => {
    const productId = parseInt(req.params.id);
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            return res.status(404).json({ error: 'Archivo de productos no encontrado' });
        }
        const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const index = productos.findIndex(p => p.id === productId);
        if (index === -1) {
            return res.status(404).json({ success: false, error: 'Producto no encontrado' });
        }

        productos[index] = { ...productos[index], ...req.body, id: productId };
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));

        res.json({ success: true, producto: productos[index], message: 'Producto actualizado exitosamente' });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error al actualizar producto' });
    }
});

// Eliminar producto
app.delete('/api/proveedor/productos/:id', (req, res) => {
    const productId = parseInt(req.params.id);
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            return res.status(404).json({ error: 'Archivo de productos no encontrado' });
        }
        let productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const index = productos.findIndex(p => p.id === productId);
        if (index === -1) return res.status(404).json({ error: 'Producto no encontrado' });

        const productoEliminado = productos[index];
        productos = productos.filter(p => p.id !== productId);
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));

        res.json({
            success: true,
            producto: productoEliminado,
            message: 'Producto eliminado exitosamente',
            totalProductos: productos.length
        });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar producto' });
    }
});

// Obtener tiendas
app.get('/api/proveedor/tiendas', (req, res) => {
    try {
        const tiendas = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        res.json(tiendas);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer tiendas' });
    }
});

// Crear tienda
app.post('/api/proveedor/tiendas', (req, res) => {
    const { storename, username, password } = req.body;
    if (!username || !password || !storename) {
        return res.status(400).json({ error: 'Todos los campos son requeridos' });
    }

    try {
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        if (stores.some(s => s.username === username)) {
            return res.status(400).json({ error: 'El usuario ya existe' });
        }

        const newId = stores.length > 0 ? Math.max(...stores.map(s => s.id)) + 1 : 1;
        const nuevaTienda = {
            id: newId,
            storename,
            username,
            password,
            fechaCreacion: new Date().toISOString(),
            activa: true
        };

        stores.push(nuevaTienda);
        fs.writeFileSync(STORES_FILE, JSON.stringify(stores, null, 2));

        res.json({ success: true, tienda: nuevaTienda });
    } catch (error) {
        res.status(500).json({ error: 'Error al crear tienda' });
    }
});

// Eliminar tienda
app.delete('/api/proveedor/tiendas/:id', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    try {
        let stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        const index = stores.findIndex(s => s.id === tiendaId);
        if (index === -1) return res.status(404).json({ error: 'Tienda no encontrada' });

        const tiendaEliminada = stores[index];
        stores.splice(index, 1);
        fs.writeFileSync(STORES_FILE, JSON.stringify(stores, null, 2));

        res.json({ success: true, tienda: tiendaEliminada });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar tienda' });
    }
});

// Obtener solicitudes
app.get('/api/proveedor/solicitudes', (req, res) => {
    try {
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        res.json(requests);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer solicitudes' });
    }
});

// Actualizar estado de solicitud (Aceptar / Rechazar / Modificar)
app.put('/api/proveedor/solicitudes/:id', (req, res) => {
    const solicitudId = parseInt(req.params.id);
    try {
        const { estado, comentarios, productosAprobados } = req.body;
        let requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        let products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));

        const requestIndex = requests.findIndex(r => r.id === solicitudId);
        if (requestIndex === -1) return res.status(404).json({ error: 'Solicitud no encontrada' });

        requests[requestIndex].estado = estado;
        requests[requestIndex].comentarios = comentarios || '';
        requests[requestIndex].fechaActualizacion = new Date().toISOString();

        // Solo descontar stock si es ACEPTADA
        if (estado === 'aceptada' && productosAprobados) {
            let stockSuficiente = true;
            const productosNoDisponibles = [];

            for (const pa of productosAprobados) {
                const producto = products.find(p => p.id === parseInt(pa.productoId));
                if (!producto || producto.cantidad < parseInt(pa.cantidadAprobada)) {
                    stockSuficiente = false;
                    productosNoDisponibles.push({
                        productoId: pa.productoId,
                        cantidadSolicitada: pa.cantidadSolicitada,
                        cantidadDisponible: producto ? producto.cantidad : 0
                    });
                }
            }

            if (!stockSuficiente) {
                return res.status(400).json({
                    success: false,
                    error: 'Stock insuficiente',
                    productosNoDisponibles
                });
            }

            for (const pa of productosAprobados) {
                const pIndex = products.findIndex(p => p.id === parseInt(pa.productoId));
                if (pIndex !== -1) {
                    products[pIndex].cantidad -= parseInt(pa.cantidadAprobada);
                    products[pIndex].movimientos = products[pIndex].movimientos || [];
                    products[pIndex].movimientos.push({
                        tipo: 'salida',
                        cantidad: parseInt(pa.cantidadAprobada),
                        fecha: new Date().toISOString(),
                        destino: requests[requestIndex].tiendaNombre,
                        solicitudId: solicitudId
                    });
                }
            }

            requests[requestIndex].cantidadAprobada = productosAprobados.reduce((sum, p) => sum + parseInt(p.cantidadAprobada), 0);
            requests[requestIndex].productosAprobados = productosAprobados;
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2));
        } else if (estado === 'modificada' && productosAprobados) {
            // Guardar cantidades propuestas sin descontar stock todavía
            requests[requestIndex].productosAprobados = productosAprobados;
        }

        fs.writeFileSync(REQUESTS_FILE, JSON.stringify(requests, null, 2));
        res.json({ success: true, solicitud: requests[requestIndex], message: `Solicitud ${estado} correctamente` });
    } catch (error) {
        res.status(500).json({ error: 'Error al actualizar solicitud' });
    }
});

// Estadísticas
app.get('/api/proveedor/estadisticas', (req, res) => {
    try {
        const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const tiendas = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        const solicitudes = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));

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
    } catch (error) {
        res.status(500).json({ error: 'Error al obtener estadísticas' });
    }
});

// ========== NUEVO: ENVÍO DIRECTO A TIENDAS ==========
app.post('/api/proveedor/envios-directos', (req, res) => {
    try {
        const { tiendaId, productoId, cantidad, nota } = req.body;
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        let products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        let requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));

        const tienda = stores.find(s => s.id === parseInt(tiendaId));
        const producto = products.find(p => p.id === parseInt(productoId));

        if (!tienda || !producto) {
            return res.status(404).json({ error: 'Tienda o producto no encontrado' });
        }
        if (producto.cantidad < parseInt(cantidad)) {
            return res.status(400).json({ error: 'Stock insuficiente' });
        }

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
        const nuevaSolicitud = {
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

        requests.push(nuevaSolicitud);
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2));
        fs.writeFileSync(REQUESTS_FILE, JSON.stringify(requests, null, 2));

        res.json({ success: true, solicitud: nuevaSolicitud });
    } catch (error) {
        res.status(500).json({ error: 'Error al registrar envío directo' });
    }
});

// ========== NUEVO: REGISTRO DE OPERACIONES ==========
app.get('/api/proveedor/registro-operaciones', (req, res) => {
    try {
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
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
    } catch (error) {
        res.status(500).json({ error: 'Error al leer registro de operaciones' });
    }
});

// ========== RUTAS DE LA TIENDA ==========

// Login tienda
app.post('/api/tienda/login', (req, res) => {
    const { username, password } = req.body;
    try {
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        const store = stores.find(s => s.username === username && s.activa);
        if (!store) return res.status(401).json({ success: false, error: 'Tienda no encontrada' });
        if (store.password !== password) return res.status(401).json({ success: false, error: 'Contraseña incorrecta' });

        res.json({
            success: true,
            store: {
                id: store.id,
                storename: store.storename,
                username: store.username
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error en autenticación' });
    }
});

// Productos para tienda
app.get('/api/tienda/productos', (req, res) => {
    try {
        const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        res.json(productos);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer productos' });
    }
});

// Crear solicitud de compra
app.post('/api/tienda/solicitudes', (req, res) => {
    try {
        const { tiendaId, productos, total, comentarios } = req.body;
        let requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));

        const tienda = stores.find(s => s.id === parseInt(tiendaId));
        if (!tienda) return res.status(404).json({ error: 'Tienda no encontrada' });

        const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const productosNoDisponibles = [];

        for (const producto of productos) {
            const productId = parseInt(producto.id);
            const product = products.find(p => p.id === productId);
            if (!product) {
                productosNoDisponibles.push({
                    productoId: producto.id,
                    productoNombre: producto.nombre,
                    cantidadSolicitada: producto.cantidad,
                    cantidadDisponible: 0,
                    motivo: 'Producto no encontrado en sistema'
                });
            } else if (product.cantidad < parseInt(producto.cantidad)) {
                productosNoDisponibles.push({
                    productoId: producto.id,
                    productoNombre: producto.nombre,
                    cantidadSolicitada: producto.cantidad,
                    cantidadDisponible: product.cantidad,
                    motivo: 'Stock insuficiente'
                });
            }
        }

        if (productosNoDisponibles.length > 0) {
            return res.status(400).json({ success: false, error: 'Stock insuficiente', productosNoDisponibles });
        }

        const newId = requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1;
        const nuevaSolicitud = {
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

        requests.push(nuevaSolicitud);
        fs.writeFileSync(REQUESTS_FILE, JSON.stringify(requests, null, 2));

        res.json({ success: true, solicitud: nuevaSolicitud, message: 'Solicitud enviada correctamente' });
    } catch (error) {
        res.status(500).json({ error: 'Error al crear solicitud: ' + error.message });
    }
});

// Solicitudes de una tienda
app.get('/api/tienda/:id/solicitudes', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    try {
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        res.json(requests.filter(r => r.tiendaId === tiendaId));
    } catch (error) {
        res.status(500).json({ error: 'Error al leer solicitudes' });
    }
});

// Productos aprobados para una tienda
app.get('/api/tienda/:id/productos-aprobados', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    try {
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const productosAprobados = [];

        const solicitudesAceptadas = requests.filter(r => r.tiendaId === tiendaId && r.estado === 'aceptada');
        solicitudesAceptadas.forEach(solicitud => {
            if (solicitud.productosAprobados) {
                solicitud.productosAprobados.forEach(producto => {
                    const productoInfo = products.find(p => p.id === parseInt(producto.productoId));
                    if (productoInfo) {
                        productosAprobados.push({
                            ...productoInfo,
                            cantidadAprobada: producto.cantidadAprobada,
                            fechaAprobacion: solicitud.fechaActualizacion,
                            solicitudId: solicitud.id
                        });
                    }
                });
            }
        });

        res.json(productosAprobados);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer productos aprobados' });
    }
});

// Registro de actividades para tienda
app.get('/api/tienda/:id/registro-actividades', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    try {
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        const activities = [];
        const tiendaSolicitudes = requests.filter(r => r.tiendaId === tiendaId);

        tiendaSolicitudes.forEach(solicitud => {
            activities.push({
                tipo: 'solicitud',
                id: solicitud.id,
                fecha: solicitud.fecha,
                estado: solicitud.estado,
                detalles: `Solicitud #${solicitud.id} - ${solicitud.estado}`,
                productos: solicitud.productos,
                total: solicitud.total
            });
            if (solicitud.fechaActualizacion) {
                activities.push({
                    tipo: 'actualizacion',
                    id: solicitud.id,
                    fecha: solicitud.fechaActualizacion,
                    estado: solicitud.estado,
                    detalles: `Solicitud #${solicitud.id} ${solicitud.estado}`,
                    comentarios: solicitud.comentarios
                });
            }
        });

        activities.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        res.json(activities);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer registro de actividades' });
    }
});

// ========== MANEJO DE ERRORES ==========
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Ruta no encontrada',
        path: req.originalUrl,
        method: req.method
    });
});

app.use((err, req, res, next) => {
    console.error('🔥 ERROR GLOBAL:', err);
    res.status(err.status || 500).json({
        success: false,
        error: 'Error interno del servidor',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// ========== INICIAR SERVIDOR ==========
app.listen(PORT, '0.0.0.0', () => {
    console.log('='.repeat(60));
    console.log(`🚀 SERVIDOR INICIADO EN PUERTO ${PORT}`);
    console.log(`🌐 Sirviendo frontend desde /public`);
    console.log(`📦 Persistencia en: ${DATA_DIR}`);
    console.log('='.repeat(60));
});
