const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

// Keep a global reference of the window object
let mainWindow;
let localServer;
let serverPort = 0; // assigned dynamically

// MIME type map for the local static server
const MIME_TYPES = {
    '.html': 'text/html',
    '.js':   'text/javascript',
    '.css':  'text/css',
    '.json': 'application/json',
    '.png':  'image/png',
    '.jpg':  'image/jpeg',
    '.svg':  'image/svg+xml',
    '.ico':  'image/x-icon',
    '.woff': 'font/woff',
    '.woff2':'font/woff2',
    '.ttf':  'font/ttf',
    '.otf':  'font/otf',
    '.map':  'application/json'
};

function startLocalServer() {
    return new Promise((resolve, reject) => {
        const root = __dirname; // serve from project root
        localServer = http.createServer((req, res) => {
            let urlPath = decodeURIComponent(req.url.split('?')[0]);
            if (urlPath === '/') urlPath = '/index.html';
            const filePath = path.join(root, urlPath);

            // Prevent directory traversal
            if (!filePath.startsWith(root)) {
                res.writeHead(403); res.end(); return;
            }

            fs.readFile(filePath, (err, data) => {
                if (err) {
                    res.writeHead(404, { 'Content-Type': 'text/plain' });
                    res.end('Not found');
                    return;
                }
                const ext = path.extname(filePath).toLowerCase();
                const mime = MIME_TYPES[ext] || 'application/octet-stream';
                res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
                res.end(data);
            });
        });

        localServer.listen(0, 'localhost', () => {
            serverPort = localServer.address().port;
            console.log(`✅ Local server running at http://localhost:${serverPort}`);
            resolve(serverPort);
        });

        localServer.on('error', (err) => {
            console.error('Server error:', err);
            reject(err);
        });
    });
}

function createWindow() {
    // Create the browser window
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 800,
        minHeight: 600,
        icon: path.join(__dirname, 'icon.png'),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js'),
            sandbox: false,
            enableRemoteModule: false,
            disableBlinkFeatures: 'AutoplayPolicy'
        },
        show: false,
        backgroundColor: '#1a1a2e',
        webgl: false,
        experimentalFeatures: false
    });

    // Load via local HTTP server so Firebase auth works (needs http:// protocol)
    mainWindow.loadURL(`http://localhost:${serverPort}/index.html`);

    // Handle load errors
    mainWindow.webContents.on('crashed', () => {
        console.error('Renderer process crashed');
        if (mainWindow) mainWindow.reload();
    });

    mainWindow.webContents.on('unresponsive', () => {
        console.warn('Renderer process became unresponsive');
    });

    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
        console.error(`Failed to load: ${errorCode} - ${errorDescription}`);
    });

    // Open DevTools in development
    mainWindow.webContents.openDevTools();

    // Show window when ready to prevent visual flash
    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    // Create application menu
    const menuTemplate = [
        {
            label: 'File',
            submenu: [
                { role: 'quit' }
            ]
        },
        {
            label: 'Edit',
            submenu: [
                { role: 'undo' },
                { role: 'redo' },
                { type: 'separator' },
                { role: 'cut' },
                { role: 'copy' },
                { role: 'paste' },
                { role: 'selectAll' }
            ]
        },
        {
            label: 'View',
            submenu: [
                { role: 'reload' },
                { role: 'forceReload' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        {
            label: 'Help',
            submenu: [
                {
                    label: 'About Bible Search App',
                    click: async () => {
                        const { dialog } = require('electron');
                        dialog.showMessageBox(mainWindow, {
                            type: 'info',
                            title: 'About Bible Search App',
                            message: 'Bible Search App v1.0.0',
                            detail: 'A comprehensive Bible search application with 38+ versions and 853,000+ verses.\n\nFeatures:\n• Search across multiple versions\n• Compare up to 20 versions\n• Full chapter reader\n• Hebrew & Greek originals included'
                        });
                    }
                }
            ]
        }
    ];

    const menu = Menu.buildFromTemplate(menuTemplate);
    Menu.setApplicationMenu(menu);

    // Handle window closed
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

// Disable hardware acceleration to prevent network service crashes on Windows
app.disableHardwareAcceleration();

// Start local server, then create window when Electron is ready
app.whenReady().then(async () => {
    try {
        await startLocalServer();
        createWindow();
    } catch (error) {
        console.error('Failed to start app:', error);
        app.quit();
    }
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
    if (localServer) localServer.close();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// On macOS, re-create window when dock icon is clicked
app.on('activate', () => {
    if (mainWindow === null) {
        createWindow();
    }
});

// Security: Prevent new window creation
app.on('web-contents-created', (event, contents) => {
    contents.on('new-window', (event, navigationUrl) => {
        event.preventDefault();
    });
});
