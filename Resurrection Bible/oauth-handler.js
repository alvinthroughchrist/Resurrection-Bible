// OAuth handler for Electron environments
// Provides alternative OAuth methods when Firebase popups don't work

const GOOGLE_CLIENT_ID = '997574643157-abcdefghijklmnopqrstuvwxyz.apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET = 'GOCSPX-YOUR_SECRET_HERE';
const REDIRECT_URI = 'http://localhost:5173/auth/google/callback';

class ElectronOAuthHandler {
    constructor(isElectron = false) {
        this.isElectron = isElectron;
        this.oauthWindow = null;
        this.authCode = null;
    }

    /**
     * Initiates the OAuth flow by opening a new window
     * Returns a promise that resolves with the auth result
     */
    async initializeGoogleOAuth() {
        if (!this.isElectron) {
            throw new Error('This handler requires Electron environment');
        }

        return new Promise((resolve, reject) => {
            try {
                // Use IPC to communicate with main process
                if (typeof window !== 'undefined' && window.electronAPI) {
                    window.electronAPI.openGoogleOAuthWindow()
                        .then(result => {
                            if (result.error) {
                                reject(new Error(result.error));
                            } else if (result.cancelled) {
                                reject(new Error('OAuth cancelled by user'));
                            } else {
                                resolve(result);
                            }
                        })
                        .catch(reject);
                } else {
                    reject(new Error('Electron API not available'));
                }
            } catch (error) {
                reject(error);
            }
        });
    }

    /**
     * Handle the OAuth callback using authentication code
     * This exchanges the auth code for tokens
     */
    async handleAuthCallback(code) {
        try {
            console.log('Exchanging auth code for tokens...');
            
            const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    grant_type: 'authorization_code',
                    code: code,
                    client_id: GOOGLE_CLIENT_ID,
                    client_secret: GOOGLE_CLIENT_SECRET,
                    redirect_uri: REDIRECT_URI,
                }).toString(),
            });

            const tokens = await tokenResponse.json();
            
            if (tokens.error) {
                throw new Error(tokens.error_description || 'Failed to exchange authorization code');
            }

            return tokens;
        } catch (error) {
            console.error('Error handling OAuth callback:', error);
            throw error;
        }
    }

    /**
     * Get user info using access token
     */
    async getUserInfo(accessToken) {
        try {
            const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: {
                    'Authorization': `Bearer ${accessToken}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to fetch user info');
            }

            return await response.json();
        } catch (error) {
            console.error('Error fetching user info:', error);
            throw error;
        }
    }

    /**
     * Use ID token to authenticate with Firebase
     */
    async signInWithIdToken(idToken) {
        try {
            if (!window.firebaseAuth) {
                throw new Error('Firebase auth not initialized');
            }

            // Import credential function from Firebase
            const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
            const result = await window.firebaseAuth.signInWithCredential(credential);
            
            console.log('✅ Successfully authenticated with Firebase using OAuth token');
            return result.user;
        } catch (error) {
            console.error('Error signing in with Firebase:', error);
            throw error;
        }
    }

    /**
     * Complete OAuth flow: open window → get code → exchange for tokens → sign in
     */
    async completeOAuthFlow() {
        try {
            console.log('🔐 Starting Electron OAuth flow...');
            
            // Step 1: Open OAuth window via IPC
            const oauthResult = await this.initializeGoogleOAuth();
            
            if (oauthResult.cancelled) {
                throw new Error('User cancelled OAuth');
            }

            // Step 2: Exchange code for tokens
            const tokens = await this.handleAuthCallback(oauthResult.code);
            
            // Step 3: Get user info
            const userInfo = await this.getUserInfo(tokens.access_token);
            
            // Step 4: Sign in with Firebase using ID token
            const user = await this.signInWithIdToken(tokens.id_token);
            
            console.log('✅ OAuth flow completed successfully');
            return {
                user,
                userInfo,
                tokens
            };
        } catch (error) {
            console.error('❌ OAuth flow failed:', error.message);
            throw error;
        }
    }
}

// Export for use in app.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ElectronOAuthHandler;
}
