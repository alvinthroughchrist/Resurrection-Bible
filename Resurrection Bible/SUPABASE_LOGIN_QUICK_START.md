# Supabase Login - Quick Start Test

## 🎯 Status: READY

Supabase login initialization is **complete and ready for testing**!

## ✅ What's Been Configured

### Code Changes Made
1. ✅ Fixed `initAuth()` function to be properly async
2. ✅ Updated `startAppInitialization()` to await auth initialization
3. ✅ Verified supabase-config.js is loaded in HTML
4. ✅ All Supabase helper functions are implemented
5. ✅ All UI dialog functions (rbAlert, rbConfirm, rbPrompt) are available

### Authentication Flow
```
User clicks login button
    ↓
initAuth() initializes Supabase
    ↓
Listens for auth state changes
    ↓
If already logged in → loads profile → shows app
If not logged in → shows auth screen
```

## 🚀 Testing Checklist

### Before You Start
- [ ] Start the web server: `python -m http.server 8000 --directory www/`
- [ ] Open browser to `http://localhost:8000`
- [ ] Open browser DevTools console (F12)

### Test 1: Check Supabase Initialization
In browser console, run:
```javascript
// Should return the Supabase client object
supabaseClient
```
Expected result: `SupabaseClient {...}`

### Test 2: Email Signup Test
1. Click "Create Account" button
2. Enter username: `testuser`
3. Enter email: `test@example.com`
4. Enter password: `password123` (6+ characters)
5. Click "Create Account"
6. **Expected**: Account created, profile loaded, app appears

### Test 3: Email Login Test
1. Log out: Click avatar → Settings → Logout
2. Click "Sign In"
3. Enter email: `test@example.com`
4. Enter password: `password123`
5. Click "Sign In"
6. **Expected**: Logged in successfully

### Test 4: Session Persistence
1. Refresh the page (F5 or Cmd+R)
2. **Expected**: Still logged in, app is visible

### Test 5: Logout & Auth Screen
1. Click avatar → Settings → Logout
2. **Expected**: Auth screen appears

### Test 6: Check Console Logs
Open browser console and look for these logs:
```
✅ "Supabase initialized"
✅ "User authenticated: test@example.com"
✅ "Existing session found for: test@example.com"
```

## ⚠️ Important: Complete Supabase Console Setup

**These steps must be completed in Supabase dashboard for login to work:**

### 1. Create Users Table
Go to [Supabase SQL Editor](https://supabase.com/dashboard/project/zeibukrqmvvsjhzbuvez/sql/new) and run:

```sql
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
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_base_username ON users(base_username);
```

### 2. Enable RLS Policies
Create these policies for the `users` table:

**Read own profile:**
```sql
CREATE POLICY "Users can read their own profile"
  ON users FOR SELECT
  USING (uid = auth.uid());
```

**Create profile on signup:**
```sql
CREATE POLICY "Allow authenticated users to insert their profile"
  ON users FOR INSERT
  WITH CHECK (uid = auth.uid());
```

**Update own profile:**
```sql
CREATE POLICY "Users can update their own profile"
  ON users FOR UPDATE
  USING (uid = auth.uid());
```

**Read all for search:**
```sql
CREATE POLICY "Public can read all user profiles"
  ON users FOR SELECT
  USING (true);
```

### 3. Google OAuth (Optional - for Google Login)
1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create OAuth 2.0 credentials for web
3. Add redirect URI: `https://zeibukrqmvvsjhzbuvez.supabase.co/auth/v1/callback`
4. In Supabase → Authentication → Providers → Google, enable and add credentials

## 🐛 Common Issues & Solutions

### Issue: "Supabase not initialized"
**Check:**
- [ ] Browser console shows library loaded
- [ ] Credentials in supabase-config.js are correct
- [ ] No CORS errors in console

### Issue: "Username already taken" even for first signup
**Check:**
- [ ] Users table was created
- [ ] base_username index exists
- [ ] Try a different username

### Issue: Can't save profile after signup
**Check:**
- [ ] Users table exists
- [ ] RLS policies are created
- [ ] Check Supabase logs for SQL errors

### Issue: Google OAuth not working
**Check:**
- [ ] Google credentials added to Supabase
- [ ] Redirect URI matches exactly
- [ ] Google OAuth provider is enabled in Supabase

## 📊 Verify Setup

Open browser DevTools and run these checks:

### Check Supabase Client
```javascript
// Should show SupabaseClient object
console.log(supabaseClient);

// Should show the URL
console.log(SUPABASE_URL);
```

### Check Auth Functions
```javascript
// These should all be functions
console.log(typeof initSupabase);
console.log(typeof supabaseSignin);
console.log(typeof supabaseSignup);
console.log(typeof supabaseSigninGoogle);
console.log(typeof listenSupabaseAuthState);
```

### Check Session
```javascript
// Get current session
getSupabaseSession().then(session => {
  console.log('Current session:', session);
});
```

### Check User Profile
```javascript
// Get current user's profile
if (currentUser) {
  getSupabaseUserProfile(currentUser.id).then(profile => {
    console.log('User profile:', profile);
  });
}
```

## 📱 Next: Test in Different Environments

### Web Browser
- [ ] Test all auth flows in Chrome/Firefox/Safari

### Electron App
1. Run `npm start` to start Electron app
2. [ ] Test email signup/login in Electron
3. [ ] Verify OAuth redirects properly

### Mobile (APK)
1. Build APK: `npx cap build android`
2. [ ] Test on physical device
3. [ ] Verify camera redirect works

## 🔧 Development Tips

### Enable Console Logging
Add to app.js for verbose logging:
```javascript
window.DEBUG_AUTH = true;
```

### Test with Mock User
In browser console:
```javascript
// Simulate authenticated user
currentUser = { id: 'test-uid', email: 'test@example.com' };
userProfile = { username: 'testuser', email: 'test@example.com' };
showApp();
```

### Reset Auth
```javascript
// Clear session and show auth screen
localStorage.clear();
sessionStorage.clear();
showAuth();
```

## ✨ Success Indicators

You'll know everything is working when:
- ✅ Can sign up with email
- ✅ Can log in with email  
- ✅ Session persists after refresh
- ✅ User profile loads correctly
- ✅ Can log out and see auth screen
- ✅ All console logs show success (✓) marks
- ✅ No errors in DevTools console
- ✅ Auth buttons are clickable and respond

## 📖 Full Documentation

See `SUPABASE_INITIALIZATION.md` for complete setup instructions.

---

**Ready to test?** Start the web server and begin with Test 1!
