// Preload script for Electron - exposes IPC handlers safely
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    openGoogleOAuthWindow: () => ipcRenderer.invoke('oauth:open-google-login'),
    openGoogleSignupWindow: () => ipcRenderer.invoke('oauth:open-google-signup')
});
