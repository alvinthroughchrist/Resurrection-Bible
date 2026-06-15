// Firebase Emulator Setup for Local Development
// Run: npm install -g firebase-tools
// Then: firebase emulators:start --import=./firestore-data

// After adding this before your firebase-config, the app will use local emulator
function enableFirebaseEmulator() {
    if (typeof firebase !== 'undefined' && firebase.firestore) {
        const db = firebase.firestore();
        
        // Connect to local emulator (make sure it's running on port 8080)
        db.useEmulator("localhost", 8080);
        
        // Also enable Auth emulator
        if (firebase.auth) {
            firebase.auth().useEmulator("http://localhost:9099");
        }
        
        console.log("✓ Firebase Emulator enabled (localhost:8080)");
    }
}

// Call this in your index.html after firebase-config.js loads
// <script src="firebase/app.js"></script>
// <script src="firebase-config.js"></script>
// <script src="firebase-emulator-setup.js"></script>
