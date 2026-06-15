// Supabase Configuration for Resurrection Bible
// Drop-in Firebase Replacement with PostgreSQL Backend

const SUPABASE_URL = 'https://zeibukrqmvvsjhzbuvez.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InplaWJ1a3JxbXZ2c2poemJ1dmV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3OTQ4MDMsImV4cCI6MjA5MDM3MDgwM30.gX-FLOjrYQhwMMOUp-weJtMxTGSZ75Y0WmUrGiznn2Y';

let supabaseClient = null;

async function initSupabase() {
    try {
        // Load Supabase library
        if (typeof window.supabase === 'undefined') {
            console.log('Loading Supabase library...');
            return new Promise((resolve) => {
                const script = document.createElement('script');
                script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
                script.onload = () => {
                    const { createClient } = window.supabase;
                    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
                    console.log('✓ Supabase initialized successfully');
                    resolve(supabaseClient);
                };
                script.onerror = () => {
                    console.error('Failed to load Supabase library');
                    resolve(null);
                };
                document.head.appendChild(script);
            });
        } else {
            const { createClient } = window.supabase;
            supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            console.log('✓ Supabase already loaded');
            return supabaseClient;
        }
    } catch (error) {
        console.error('Supabase initialization error:', error);
        return null;
    }
}

// Get current session
async function getSupabaseSession() {
    if (!supabaseClient) return null;
    try {
        const { data: { session }, error } = await supabaseClient.auth.getSession();
        if (error) throw error;
        return session?.user || null;
    } catch (error) {
        console.error('Error getting session:', error);
        return null;
    }
}

// Sign up with email
async function supabaseSignup(email, password) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: window.location.origin
        }
    });
    if (error) throw error;
    return data.user;
}

// Sign in with email
async function supabaseSignin(email, password) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
    });
    if (error) throw error;
    return data.user;
}

// Sign in with Google (automatic via Supabase)
async function supabaseSigninGoogle() {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
            queryParams: {
                access_type: 'offline',
                prompt: 'consent',
            },
            redirectTo: window.location.origin
        }
    });
    if (error) throw error;
    return data;
}

// Sign out
async function supabaseSignout() {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
}

// Get user profile from database
async function getSupabaseUserProfile(userId) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .select('*')
        .eq('uid', userId)
        .single();
    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows
    return data;
}

// Create user profile
async function createSupabaseUserProfile(uid, email, username, displayName) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .insert([{
            uid,
            email,
            base_username: username,
            username: username + 'throughchrist',
            display_name: displayName || username + 'throughchrist',
            photo_url: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIiB2aWV3Qm94PSIwIDAgMTAwIDEwMCI+PGNpcmNsZSBjeD0iNTAiIGN5PSI1MCIgcj0iNTAiIGZpbGw9IiM0YTRhNmEiLz48Y2lyY2xlIGN4PSI1MCIgY3k9IjM1IiByPSIxOCIgZmlsbD0iIzg4OCIvPjxwYXRoIGQ9Ik0yMCA4NWMwLTI1IDEzLTM1IDMwLTM1czMwIDEwIDMwIDM1IiBmaWxsPSIjODg4Ii8+PC9zdmc+',
            bio: '',
            is_admin: username === 'alvinthroughchrist' || email === 'alvingft@gmail.com',
            followers: [],
            following: ['alvinthroughchrist', 'resurrectionthroughchrist'],
            saved_verses: [],
            highlighted_verses: {},
            blocked_users: [],
            streak: { count: 0, lastDate: null },
            reading_progress: {},
            created_at: new Date().toISOString()
        }])
        .select();
    if (error) throw error;
    return data[0];
}

// Update user profile
async function updateSupabaseUserProfile(uid, updates) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .update(updates)
        .eq('uid', uid)
        .select();
    if (error) throw error;
    return data[0];
}

// Check if username exists
async function checkSupabaseUsernameExists(baseUsername) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .select('uid')
        .eq('base_username', baseUsername)
        .limit(1);
    if (error && error.code !== 'PGRST116') throw error;
    return data && data.length > 0;
}

// Get user by username
async function getSupabaseUserByUsername(username) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .select('*')
        .eq('username', username)
        .limit(1);
    if (error && error.code !== 'PGRST116') throw error;
    return data && data.length > 0 ? data[0] : null;
}

// Update user followers
async function updateSupabaseFollowers(uid, followers) {
    if (!supabaseClient) throw new Error('Supabase not initialized');
    const { data, error } = await supabaseClient
        .from('users')
        .update({ followers })
        .eq('uid', uid)
        .select();
    if (error) throw error;
    return data[0];
}

// Listen to auth state changes
function listenSupabaseAuthState(callback) {
    if (!supabaseClient) {
        console.error('Supabase not initialized');
        return;
    }
    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange((event, session) => {
        callback(session?.user || null);
    });
    return subscription;
}

console.log('✓ Supabase config loaded');
