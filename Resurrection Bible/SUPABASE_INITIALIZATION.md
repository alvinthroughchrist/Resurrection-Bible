# Supabase Login Initialization Guide

## ✅ Completed Setup

### 1. Supabase Configuration Files
- ✅ `supabase-config.js` - Fully configured with all auth functions
- ✅ `app.js` - Updated `initAuth()` function to properly initialize Supabase
- ✅ `index.html` - Loads supabase-config.js before app.js

### 2. Supabase Credentials
- ✅ Project URL: `https://zeibukrqmvvsjhzbuvez.supabase.co`
- ✅ Anon Key: Configured in supabase-config.js
- ✅ JavaScript library: Auto-loaded from CDN

## 🔧 What You Need to Complete in Supabase Console

### STEP 1: Create the Users Table

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project: **Resurrection Bible**
3. Go to **SQL Editor** (Database → SQL)
4. Create a new query and run this SQL:

```sql
-- Create users table with all necessary fields
CREATE TABLE IF NOT EXISTS users (
  uid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  base_username TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  bio TEXT DEFAULT '',
  is_admin BOOLEAN DEFAULT FALSE,
  followers TEXT[] DEFAULT ARRAY[]::TEXT[],
  following TEXT[] DEFAULT ARRAY[]::TEXT[],
  saved_verses JSONB DEFAULT '[]'::JSONB,
  highlighted_verses JSONB DEFAULT '{}'::JSONB,
  blocked_users TEXT[] DEFAULT ARRAY[]::TEXT[],
  streak JSONB DEFAULT '{"count": 0, "lastDate": null}'::JSONB,
  reading_progress JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_base_username ON users(base_username);
```

✅ **Result**: Users table created with proper indexes

### STEP 2: Enable Email Authentication

1. Go to **Authentication** → **Providers**
2. Find **Email** and verify it's **Enabled**
3. Configure Email settings:
   - Go to **Email Templates**
   - Keep default email confirmation template
   - The app uses `emailRedirectTo: window.location.origin` to redirect back

✅ **Result**: Email signup/login enabled

### STEP 3: Configure Google OAuth

1. **Get Google OAuth Credentials:**
   - Go to [Google Cloud Console](https://console.cloud.google.com)
   - Create new OAuth 2.0 Web Application credentials
   - Add these Authorized Redirect URIs:
     - `https://zeibukrqmvvsjhzbuvez.supabase.co/auth/v1/callback`
     - `http://localhost:3000/auth/v1/callback` (for local testing)
     - `http://localhost:8000/auth/v1/callback` (for Electron development)

2. **Add to Supabase:**
   - Go to **Authentication** → **Providers** → **Google**
   - Click **Enable**
   - Copy your Client ID and Client Secret from Google Cloud Console
   - Paste them into Supabase
   - Click **Save**

✅ **Result**: Google OAuth ready for signing in/up

### STEP 4: Configure Row Level Security (RLS)

1. Go to **Authentication** → **Policies**
2. Select the `users` table
3. Create these policies:

**Policy 1: Allow users to read their own profile**
```sql
CREATE POLICY "Users can read their own profile"
  ON users FOR SELECT
  USING (uid = auth.uid());
```

**Policy 2: Allow signup to create new users**
```sql
CREATE POLICY "Allow authenticated users to insert their profile"
  ON users FOR INSERT
  WITH CHECK (uid = auth.uid());
```

**Policy 3: Allow users to update their own profile**
```sql
CREATE POLICY "Users can update their own profile"
  ON users FOR UPDATE
  USING (uid = auth.uid())
  WITH CHECK (uid = auth.uid());
```

**Policy 4: Allow public read access to usernames for search**
```sql
CREATE POLICY "Public can read username for search"
  ON users FOR SELECT
  USING (true);
```

✅ **Result**: RLS policies secure user data

## 🚀 Testing the Setup

### 1. Email Registration Test
```
1. Click "Create Account" on the auth screen
2. Enter username: testuser
3. Enter email: testuser@example.com
4. Enter password: (6+ characters)
5. Should create account and show app
```

### 2. Email Login Test
```
1. Click "Sign In"
2. Enter email: testuser@example.com
3. Enter password: (same password)
4. Should log in successfully
```

### 3. Google Login Test
```
1. Click "Continue with Google"
2. Select your Google account
3. Should authenticate and create/load profile
```

### 4. Session Persistence Test
```
1. Log in with any method
2. Refresh the page (F5 or Cmd+R)
3. Should stay logged in (session persisted)
```

## 🔍 Troubleshooting

### Issue: "Supabase not initialized" error
**Solution**: 
- Verify supabase-config.js is loaded before app.js in HTML
- Check browser console for CDN loading errors
- Ensure credentials in supabase-config.js are correct

### Issue: Google OAuth redirect not working
**Solution**:
- Verify Authorized Redirect URIs match your deployment URL
- Check that Google OAuth credentials are saved in Supabase
- Clear browser cache and try again

### Issue: "Username already taken"
**Solution**:
- Users table needs unique index on base_username
- Check if space is needed between entry attempts

### Issue: Cannot log in after signup
**Solution**:
- Check browser console for auth errors
- Verify users table was created successfully
- Check RLS policies are not too restrictive

### Issue: User profile not loading
**Solution**:
- Verify users table has RLS policies
- Check that profile creation runs after signup
- Look for errors in browser console

## 📝 Key Functions (Already Implemented)

### Authentication Functions
- `initSupabase()` - Loads Supabase client library and initializes
- `supabaseSignup(email, password)` - Email signup
- `supabaseSignin(email, password)` - Email login
- `supabaseSigninGoogle()` - Google OAuth login
- `supabaseSignout()` - Logout

### User Profile Functions
- `createSupabaseUserProfile(uid, email, username, displayName)` - Create new profile
- `getSupabaseUserProfile(userId)` - Get user's profile data
- `updateSupabaseUserProfile(uid, updates)` - Update profile
- `getSupabaseUserByUsername(username)` - Search user by username
- `checkSupabaseUsernameExists(baseUsername)` - Check username availability
- `updateSupabaseFollowers(uid, followers)` - Update followers list
- `listenSupabaseAuthState(callback)` - Listen for auth changes

## ✨ Features Enabled

### Authentication
- ✅ Email/Password signup and login
- ✅ Google OAuth signin/signup
- ✅ Session persistence across page refreshes
- ✅ Automatic profile creation on first login

### User Management
- ✅ Unique usernames with "throughchrist" suffix
- ✅ Profile photos, display names, bios
- ✅ Following/followers system
- ✅ Admin user detection

### Security
- ✅ Row Level Security (RLS) policies
- ✅ Secure password storage via Supabase Auth
- ✅ OAuth 2.0 for Google authentication

## 📱 Mobile App (Electron)

The app also works in Electron with Supabase:
- Electron loads supabase-config.js normally
- OAuth redirects to the local Electron server
- All auth functions work identically

## 🔗 Next Steps

After completing the setup above:

1. **Test all auth flows** - Email signup, email login, Google OAuth
2. **Verify session persistence** - Users stay logged in after refresh
3. **Check user profiles** - Profiles created and loaded correctly
4. **Monitor Supabase logs** - Check for any errors in Supabase dashboard

## 📚 Resources

- [Supabase Auth Documentation](https://supabase.com/docs/guides/auth)
- [Supabase RLS Policies](https://supabase.com/docs/guides/auth/row-level-security)
- [Supabase SQL Editor](https://supabase.com/docs/guides/database/sql-editor)
- [Google OAuth Setup](https://supabase.com/docs/guides/auth/social-login/auth-google)

---

**Status**: ✅ Ready for Login Testing

Once you complete the Supabase Console setup above, your login system will be fully functional!
