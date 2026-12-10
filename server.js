const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ========== CONFIGURACIÓN PARA SERVIR LA CARPETA PUBLIC ==========
// Esto permite que al entrar a la URL de Render se vea tu HTML
app.use(express.static(path.join(__dirname, 'public')));

// ========== CONFIGURACIÓN CORS ==========
const corsOptions = {
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        // En producción permitimos todo para que no tengas problemas de bloqueos (lo arreglaremos luego)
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

// Logging básico para ver qué pasa en Render
app.use((req, res, next) => {
    console.log(`📥 [${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
});

// ========== CONFIGURACIÓN DE ARCHIVOS (Persistencia) ==========
// Usamos process.cwd() para guardar los JSON en la raíz del proyecto en Render
const DATA_DIR = process.cwd();
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const STORES_FILE = path.join(DATA_DIR, 'stores.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'requests.json');

// Credenciales del proveedor
const PROVEEDOR_CREDENTIALS = {
    username: "Admin429",
    password: "adm429"
};

// Inicializar archivos si no existen
function initializeFiles() {
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify([], null, 2));
        }
        if (!fs.existsSync(STORES_FILE)) {
            const initialStores = [
                { id: 1, storename: "Tienda Central", username: "tienda1", password: "tienda123", fechaCreacion: new Date().toISOString(), activa: true },
                { id: 2, storename: "Supermercado Norte", username: "tienda2", password: "tienda456", fechaCreacion: new Date().toISOString(), activa: true }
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

// ========== RUTAS DE ESTADO (Para que tus frontends funcionen) ==========

// Esta es la ruta que tu JS está llamando como /status o /health
app.get('/api/status', (req, res) => {
    res.json({ status: 'online', message: 'Servidor funcionando correctamente' });
});

app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});


// ========== RUTAS DEL PROVEEDOR ==========

app.post('/api/proveedor/login', (req, res) => {
    const { username, password } = req.body;
    if (username === PROVEEDOR_CREDENTIALS.username && password === PROVEEDOR_CREDENTIALS.password) {
        res.json({ success: true, message: 'Login exitoso', user: { username } });
    } else {
        res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
    }
});

app.get('/api/proveedor/productos', (req, res) => {
    try {
        const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        res.json(productos);
    } catch (error) {
        res.status(500).json({ error: 'Error al leer productos' });
    }
});

app.post('/api/proveedor/productos', (req, res) => {
    try {
        const { nombre, descripcion, precio, cantidad, categoria, unidad } = req.body;
        let productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        
        const newId = productos.length > 0 ? Math.max(...productos.map(p => p.id)) + 1 : 1;
        const nuevoProducto = {
            id: newId, nombre, descripcion: descripcion || '', 
            precio: parseFloat(precio), cantidad: parseInt(cantidad), 
            categoria, unidad, fecha: new Date().toISOString()
        };
        
        productos.push(nuevoProducto);
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));
        res.status(201).json({ success: true, producto: nuevoProducto });
    } catch (error) {
        res.status(500).json({ error: 'Error al crear producto' });
    }
});

app.put('/api/proveedor/productos/:id', (req, res) => {
    try {
        const productId = parseInt(req.params.id);
        let productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        const index = productos.findIndex(p => p.id === productId);
        
        if (index !== -1) {
            productos[index] = { ...productos[index], ...req.body, id: productId };
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));
            res.json({ success: true, producto: productos[index] });
        } else {
            res.status(404).json({ error: 'Producto no encontrado' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Error al actualizar producto' });
    }
});

app.delete('/api/proveedor/productos/:id', (req, res) => {
    try {
        const productId = parseInt(req.params.id);
        let productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        productos = productos.filter(p => p.id !== productId);
        fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(productos, null, 2));
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar producto' });
    }
});

app.get('/api/proveedor/tiendas', (req, res) => {
    const tiendas = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
    res.json(tiendas);
});

app.post('/api/proveedor/tiendas', (req, res) => {
    try {
        const { storename, username, password } = req.body;
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        const nuevaTienda = {
            id: stores.length > 0 ? Math.max(...stores.map(s => s.id)) + 1 : 1,
            storename, username, password, fechaCreacion: new Date().toISOString(), activa: true
        };
        stores.push(nuevaTienda);
        fs.writeFileSync(STORES_FILE, JSON.stringify(stores, null, 2));
        res.json({ success: true, tienda: nuevaTienda });
    } catch (error) {
        res.status(500).json({ error: 'Error al crear tienda' });
    }
});

app.delete('/api/proveedor/tiendas/:id', (req, res) => {
    try {
        const tiendaId = parseInt(req.params.id);
        let stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        stores = stores.filter(s => s.id !== tiendaId);
        fs.writeFileSync(STORES_FILE, JSON.stringify(stores, null, 2));
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error al eliminar tienda' });
    }
});

app.get('/api/proveedor/solicitudes', (req, res) => {
    const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
    res.json(requests);
});

app.put('/api/proveedor/solicitudes/:id', (req, res) => {
    try {
        const solicitudId = parseInt(req.params.id);
        const { estado, comentarios, productosAprobados } = req.body;
        
        let requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        let products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
        
        const requestIndex = requests.findIndex(r => r.id === solicitudId);
        if (requestIndex === -1) return res.status(404).json({ error: 'Solicitud no encontrada' });
        
        requests[requestIndex].estado = estado;
        requests[requestIndex].comentarios = comentarios || '';
        requests[requestIndex].fechaActualizacion = new Date().toISOString();
        
        if (estado === 'aceptada' && productosAprobados) {
            for (const pAprobado of productosAprobados) {
                const prodIndex = products.findIndex(p => p.id === parseInt(pAprobado.productoId));
                if (prodIndex !== -1) {
                    products[prodIndex].cantidad -= parseInt(pAprobado.cantidadAprobada);
                }
            }
            requests[requestIndex].productosAprobados = productosAprobados;
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2));
        }
        
        fs.writeFileSync(REQUESTS_FILE, JSON.stringify(requests, null, 2));
        res.json({ success: true, solicitud: requests[requestIndex] });
    } catch (error) {
        res.status(500).json({ error: 'Error al procesar solicitud' });
    }
});

app.get('/api/proveedor/estadisticas', (req, res) => {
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
});


// ========== RUTAS DE LA TIENDA ==========

app.post('/api/tienda/login', (req, res) => {
    const { username, password } = req.body;
    const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
    const store = stores.find(s => s.username === username && s.password === password && s.activa);
    
    if (store) {
        res.json({ success: true, store: { id: store.id, storename: store.storename, username: store.username } });
    } else {
        res.status(401).json({ success: false, error: 'Credenciales incorrectas' });
    }
});

app.get('/api/tienda/productos', (req, res) => {
    const productos = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
    res.json(productos);
});

app.post('/api/tienda/solicitudes', (req, res) => {
    try {
        const { tiendaId, productos, total, comentarios } = req.body;
        const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
        const stores = JSON.parse(fs.readFileSync(STORES_FILE, 'utf8'));
        
        const tienda = stores.find(s => s.id === parseInt(tiendaId));
        if (!tienda) return res.status(404).json({ error: 'Tienda no encontrada' });
        
        const nuevaSolicitud = {
            id: requests.length > 0 ? Math.max(...requests.map(r => r.id)) + 1 : 1,
            tiendaId: parseInt(tiendaId), tiendaNombre: tienda.storename,
            productos, total, comentarios: comentarios || '',
            fecha: new Date().toISOString(), estado: 'pendiente', fechaActualizacion: null
        };
        
        requests.push(nuevaSolicitud);
        fs.writeFileSync(REQUESTS_FILE, JSON.stringify(requests, null, 2));
        res.json({ success: true, solicitud: nuevaSolicitud });
    } catch (error) {
        res.status(500).json({ error: 'Error al crear solicitud' });
    }
});

app.get('/api/tienda/:id/solicitudes', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
    res.json(requests.filter(r => r.tiendaId === tiendaId));
});

app.get('/api/tienda/:id/productos-aprobados', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
    const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
    const productosAprobados = [];
    
    requests.filter(r => r.tiendaId === tiendaId && r.estado === 'aceptada').forEach(solicitud => {
        if (solicitud.productosAprobados) {
            solicitud.productosAprobados.forEach(p => {
                const info = products.find(prod => prod.id === parseInt(p.productoId));
                if (info) {
                    productosAprobados.push({
                        ...info, cantidadAprobada: p.cantidadAprobada,
                        fechaAprobacion: solicitud.fechaActualizacion, solicitudId: solicitud.id
                    });
                }
            });
        }
    });
    res.json(productosAprobados);
});

app.get('/api/tienda/:id/registro-actividades', (req, res) => {
    const tiendaId = parseInt(req.params.id);
    const requests = JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf8'));
    const activities = [];
    
    requests.filter(r => r.tiendaId === tiendaId).forEach(solicitud => {
        activities.push({
            tipo: 'solicitud', id: solicitud.id, fecha: solicitud.fecha,
            estado: solicitud.estado, detalles: `Solicitud #${solicitud.id} - ${solicitud.estado}`,
            productos: solicitud.productos, total: solicitud.total
        });
        if (solicitud.fechaActualizacion) {
            activities.push({
                tipo: 'actualizacion', id: solicitud.id, fecha: solicitud.fechaActualizacion,
                estado: solicitud.estado, detalles: `Solicitud #${solicitud.id} ${solicitud.estado}`,
                comentarios: solicitud.comentarios
            });
        }
    });
    
    res.json(activities.sort((a, b) => new Date(b.fecha) - new Date(a.fecha)));
});

// ========== MANEJO DE ERRORES (Para evitar que la app se caiga) ==========
app.use((req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada', path: req.originalUrl });
});

app.use((err, req, res, next) => {
    console.error('🔥 ERROR GLOBAL:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
});

// ========== INICIAR SERVIDOR ==========
app.listen(PORT, '0.0.0.0', () => {
    console.log('====================================================');
    console.log(`🚀 SERVIDOR INICIADO EN PUERTO ${PORT}`);
    console.log(`🌐 Sirviendo frontend desde /public`);
    console.log('====================================================');
});
