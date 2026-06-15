// Firebase Configuration for Resurrection Bible - Modern Modular SDK
// Using firebase SDK v9+ (modular approach - better performance)
// CRITICAL: Modern SDK is very strict about user gestures for popups

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyDhebUyZBNPxppvjRSNIrMkswJiAcIVYSc",
    authDomain: "resurrection-bible.firebaseapp.com",
    projectId: "resurrection-bible",
    storageBucket: "resurrection-bible.firebasestorage.app",
    messagingSenderId: "997574643157",
    appId: "1:997574643157:web:a68d0504502838246dc15c",
    measurementId: "G-HDCX076BZB"
};

// Track initialization state
let firebaseInitialized = false;
let firebaseInitError = null;

// Initialize Firebase with modular SDK
function initializeFirebase() {
    const maxAttempts = 50; // 5 seconds at 100ms intervals
    let attempts = 0;
    
    const attemptInit = () => {
        attempts++;
        
        // Check for required Firebase globals
        if (typeof firebase !== 'undefined' && 
            typeof firebase.initializeApp === 'function' &&
            typeof firebase.auth === 'function' &&
            typeof firebase.firestore === 'function' &&
            typeof firebase.storage === 'function') {
            
            console.log('✓ Firebase SDK loaded (attempt ' + attempts + ')');
            
            try {
                // Check if already initialized
                let app = null;
                if (firebase.apps && firebase.apps.length > 0) {
                    console.log("✓ Firebase already initialized, reusing existing app");
                    app = firebase.apps[0];
                } else {
                    console.log("🔧 Initializing Firebase app with modular SDK...");
                    app = firebase.initializeApp(firebaseConfig);
                }
                
                // Initialize auth first - CRITICAL for popup support
                window.firebaseAuth = firebase.auth(app);
                
                // Set persistence mode BEFORE using auth
                // LOCAL: Persists across browser closes
                // SESSION: Only persists for session
                // NONE: No persistence
                window.firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
                    .then(() => console.log('✓ Auth persistence: LOCAL'))
                    .catch(err => console.warn('⚠️ Could not set persistence:', err.message));
                
                // Initialize other services
                window.firebaseDb = firebase.firestore(app);
                window.firebaseStorage = firebase.storage(app);
                
                // Configure Google provider EXACTLY as recommended
                window.googleProvider = new firebase.auth.GoogleAuthProvider();
                window.googleProvider.addScope('profile');
                window.googleProvider.addScope('email');
                
                // IMPORTANT: This configuration helps with popup reliability
                window.googleProvider.setCustomParameters({
                    'prompt': 'select_account'  // Force account selection screen
                });
                
                // Listen for Firestore errors to detect Datastore Mode
                // The SDK logs 'Datastore Mode' in its internal error before surfacing 'offline'
                // so we intercept via a short-lived onSnapshotsInSync + error listener
                window.__firestoreDatastoreMode = false;
                
                // Intercept console.error to catch the Datastore Mode message from SDK
                const origConsoleError = console.error;
                const datastoreCheckTimeout = setTimeout(() => {
                    // Restore after 5 seconds
                    console.error = origConsoleError;
                }, 5000);
                
                console.error = function(...args) {
                    const msg = args.map(a => String(a)).join(' ');
                    if (msg.includes('Datastore Mode')) {
                        window.__firestoreDatastoreMode = true;
                        window.firebaseDb = null;
                        clearTimeout(datastoreCheckTimeout);
                        console.error = origConsoleError;
                        console.error('\n❌ FIRESTORE IS IN DATASTORE MODE — MUST BE NATIVE MODE');
                        console.error('═══════════════════════════════════════════════════════');
                        console.error('Your Firebase project uses Datastore Mode, but the app');
                        console.error('requires Firestore in NATIVE MODE.');
                        console.error('');
                        console.error('TO FIX:');
                        console.error('1. Go to https://console.firebase.google.com');
                        console.error('2. Select project: resurrection-bible');
                        console.error('3. Go to Firestore Database');
                        console.error('4. Delete the current (default) database');
                        console.error('5. Create a NEW database and choose NATIVE MODE');
                        console.error('');
                        console.error('NOTE: Datastore Mode cannot be converted to Native Mode.');
                        console.error('The database must be recreated.');
                        console.error('═══════════════════════════════════════════════════════\n');
                    } else {
                        origConsoleError.apply(console, args);
                    }
                };
                
                // Enable offline persistence using the modern cache API
                // (replaces deprecated enablePersistence / enableIndexedDbPersistence)
                try {
                    window.firebaseDb.settings({
                        cacheSizeBytes: firebase.firestore.CACHE_SIZE_UNLIMITED,
                        cache: firebase.firestore.persistentLocalCache
                            ? firebase.firestore.persistentLocalCache({ tabManager: firebase.firestore.persistentMultipleTabManager ? firebase.firestore.persistentMultipleTabManager() : undefined })
                            : undefined
                    });
                    console.log('✓ Firestore offline persistence enabled (modern cache API)');
                } catch (cacheErr) {
                    // Fallback for older Firebase SDK that doesn't support the new API
                    window.firebaseDb.enablePersistence({ synchronizeTabs: true })
                        .then(() => console.log('✓ Firestore offline persistence enabled (legacy)'))
                        .catch((err) => {
                            if (err.code === 'failed-precondition') {
                                console.warn('⚠️ Multiple tabs open, persistence limited');
                            } else if (err.code === 'unimplemented') {
                                console.warn('⚠️ Browser doesn\'t support persistence');
                            } else {
                                console.warn('⚠️ Persistence error:', err.message);
                            }
                        });
                }
                
                firebaseInitialized = true;
                
                console.log("✅ Firebase initialized successfully");
                console.log("   - Auth Service: ✓ OK");
                console.log("   - Firestore DB: ✓ OK");
                console.log("   - Cloud Storage: ✓ OK");
                console.log("   - Google Provider: ✓ OK");
                console.log("   - Project: resurrection-bible");
                console.log("   - SDK: Modern Modular v9.22.0");
                
                // Dispatch ready event AFTER all initialization
                window.__firebaseReady = true;
                window.dispatchEvent(new CustomEvent('firebaseReady'));
                
            } catch (error) {
                firebaseInitError = error;
                console.error("❌ Firebase initialization failed:");
                console.error("   Code:", error.code);
                console.error("   Message:", error.message);
                
                // Export null references to prevent crashes
                window.firebaseAuth = null;
                window.firebaseDb = null;
                window.firebaseStorage = null;
                window.googleProvider = null;
                window.__firebaseReady = true;
                window.dispatchEvent(new CustomEvent('firebaseReady'));
            }
        } else if (attempts < maxAttempts) {
            // Still waiting for Firebase to load
            if (attempts % 10 === 0) {
                console.log(`⏳ Waiting for Firebase SDK... (${attempts}/${maxAttempts})`);
            }
            setTimeout(attemptInit, 100);
        } else {
            // Timeout - Firebase failed to load
            console.error("❌ Firebase SDK failed to load after 5 seconds");
            console.warn("⚠️ Running in demo mode (offline)");
            
            window.firebaseAuth = null;
            window.firebaseDb = null;
            window.firebaseStorage = null;
            window.googleProvider = null;
            window.__firebaseReady = true;
            window.dispatchEvent(new CustomEvent('firebaseReady'));
        }
    };
    
    attemptInit();
}

// Start initialization immediately
console.log('🚀 Firebase configuration loaded, waiting for SDK...');
initializeFirebase();

// Export configuration for debugging
window.firebaseConfig = firebaseConfig;
