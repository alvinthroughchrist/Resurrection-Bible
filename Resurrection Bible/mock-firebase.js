// Mock Firebase for Local Development
// This allows debugging without internet/Firebase credentials

const MockFirebase = {
    auth: () => ({
        currentUser: null,
        onAuthStateChanged: (callback) => {
            callback(null);
            return () => {};
        },
        signOut: async () => console.log("Mock: signed out"),
        signInWithPopup: async () => ({ user: { uid: "demo-user", email: "demo@test.com" } })
    }),
    
    firestore: () => ({
        collection: (name) => ({
            doc: (id) => ({
                get: async () => ({ exists: false, data: () => ({}) }),
                set: async (data) => console.log(`Mock: saved to ${name}/${id}`, data),
                update: async (data) => console.log(`Mock: updated ${name}/${id}`, data),
                delete: async () => console.log(`Mock: deleted ${name}/${id}`)
            }),
            where: () => ({
                orderBy: () => ({
                    limit: () => ({
                        get: async () => ({ empty: true, docs: [] })
                    })
                }),
                limit: () => ({
                    get: async () => ({ empty: true, docs: [] })
                })
            }),
            add: async (data) => {
                console.log(`Mock: added to ${name}`, data);
                return { id: "mock-" + Date.now() };
            },
            get: async () => ({ empty: true, docs: [] })
        }),
        enableLogging: () => {}
    })
};

// In index.html, add this BEFORE loading app.js:
// <script>
//   if (localStorage.getItem('USE_MOCK_FIREBASE')) {
//     window.firebase = MockFirebase;
//   }
// </script>

// Or call this in browser console to enable mock mode:
// localStorage.setItem('USE_MOCK_FIREBASE', 'true'); location.reload();
