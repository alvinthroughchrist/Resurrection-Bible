# Authentication Setup & Troubleshooting Guide

## Current Status

### Firebase Configuration
- **Project ID**: resurrection-bible
- **Auth Domain**: resurrection-bible.firebaseapp.com
- **API Key**: ✓ Configured (AIzaSyDhebUyZBNPxppvjRSNIrMkswJiAcIVYSc)
- **Firestore**: ✓ Configured
- **Storage**: ✓ Configured

### Authentication Methods Supported
1. **Email/Password Authentication** - ✓ Ready
2. **Google OAuth** - ✓ Ready (needs Firebase Console setup)
3. **Demo Mode** - ✓ Ready (automatic fallback)

---

## What's Working

### ✓ Email Login
- Form validation
- Error handling for:
  - User not found
  - Wrong password
  - Invalid email format
  - Account disabled
- Demo mode fallback

### ✓ Email Signup
- Form validation
- Username validation (3+ chars, alphanumeric)
- Username preview
- Error handling for:
  - Email already in use
  - Weak password
  - Invalid email format
- Demo mode fallback

### ✓ Google Login/Signup
- Pop-up authentication
- Error detection for:
  - Blocked pop-ups
  - User cancelled authentication
  - Pop-up closed
- Demo mode fallback

### ✓ Demo Mode
- Activates automatically if:
  - Firebase SDK fails to load
  - Authentication fails
  - Firebase credentials are invalid
- Creates demo user account with full features enabled

---

## Testing Authentication

### 1. Open the Auth Diagnostic Page
```
http://localhost:8000/auth-test.html
```

This page shows:
- Firebase SDK load status
- Firebase initialization status
- Configuration validation
- Test buttons for each auth method
- Console with detailed logs

### 2. Test Email Authentication
```
Email: test@example.com
Password: Password123!
```

### 3. Test Google Authentication
- Requires Google OAuth configured in Firebase Console
- Will show pop-up for Google sign-in
- Falls back to demo mode if not configured

---

## Troubleshooting

### Problem: "Firebase SDK not loaded"
**Solution:**
1. Check browser console for network errors
2. Verify CDN URLs are accessible:
   - firebase-app-compat.js
   - firebase-auth-compat.js
   - firebase-firestore-compat.js
   - firebase-storage-compat.js
3. Clear browser cache and reload

### Problem: "Firebase initialization failed"
**Solution:**
1. Verify `firebaseConfig` in `firebase-config.js` is correct
2. Check Firebase Console for correct credentials
3. Ensure Firebase project exists and is active
4. App will fall back to demo mode automatically

### Problem: "Google authentication not working"
**Solution:**
1. Open Firebase Console (https://console.firebase.google.com/)
2. Go to Authentication → Sign-in method
3. Enable Google provider
4. Add authorized domains:
   - localhost
   - localhost:8000
   - Your deployment domain
5. Create OAuth 2.0 credentials in Google Cloud Console

### Problem: "Email/password authentication not working"
**Solution:**
1. Open Firebase Console
2. Go to Authentication → Sign-in method
3. Enable Email/Password provider
4. Enable Email link sign-in (optional)

### Problem: Buttons not responding
**Solution:**
1. Check browser console for JavaScript errors
2. Open DevTools (F12)
3. Click on auth buttons and check console logs
4. Use the Auth Diagnostic page to test each component

---

## Firebase Console Setup

### Step 1: Enable Email/Password Authentication
1. Go to https://console.firebase.google.com/
2. Select project "resurrection-bible"
3. Click Authentication (left sidebar)
4. Click "Sign-in method"
5. Enable "Email/Password"

### Step 2: Enable Google Authentication
1. In Authentication → Sign-in method
2. Click "Google"
3. Enable and click "Save"
4. Add authorized redirect URIs (shown in dialog)

### Step 3: Create Firestore Database
1. Go to Firestore Database (left sidebar)
2. Click "Create Database"
3. Choose test mode (or configure security rules)
4. Select location (e.g., us-central1)

### Step 4: Create Storage Bucket
1. Go to Storage (left sidebar)
2. Click "Get Started"
3. Use default location

---

## Current Authentication Flow

```
User clicks Auth Button
    ↓
[App.js] Handler function called (handleEmailLogin, handleGoogleLogin, etc.)
    ↓
Check if Firebase SDK is loaded
    ├─ YES → Attempt authentication via Firebase
    │  ├─ SUCCESS → Load user profile, show app
    │  └─ ERROR → Show error message, offer demo mode
    │
    └─ NO → Enter demo mode immediately
            (User can still explore app with demo account)
```

---

## Demo Mode Features

When running in demo mode:
- ✓ Full app access
- ✓ Bible search
- ✓ Reading history
- ✓ Saved verses (stored in browser)
- ✓ Social features UI visible
- ✓ Admin features enabled (for testing)
- ✗ Data saved only in browser (not to Firebase)
- ✗ No actual user authentication
- ✗ No cross-device synchronization

---

## User Accounts for Testing

### Test Account 1 (Email/Password)
- Email: `test@example.com`
- Password: `Test1234!`

### Test Account 2 (Email/Password)
- Email: `demo@bible.app`
- Password: `DemoPass123!`

### Test Account 3 (Google)
- Use your Google account
- Google OAuth must be configured in Firebase

---

## Security Notes

### Development
- Using public Firebase credentials (OK for development)
- Firebase Security Rules should restrict access
- Demo mode only works offline without real data

### Production
- Replace Firebase credentials with production project
- Enable Cloud Run with secure backend
- Implement proper security rules in Firestore
- Use environment variables for sensitive data
- Enable CORS restrictions
- Set up rate limiting

---

## Next Steps

1. **Test Authentication**: Go to http://localhost:8000/auth-test.html
2. **Configure Firebase** (if not already done):
   - Enable authentication methods
   - Configure Firestore database
   - Set up security rules
3. **Test Login Flow**: Try email/password and Google auth
4. **Report Issues**: Check console logs for detailed error messages

---

## File Locations

- App entry point: `index.html`
- Main logic: `app.js` (lines 134-450 for auth functions)
- Firebase config: `firebase-config.js`
- Auth test page: `auth-test.html`
- Styles: `styles.css`

---

## Useful Resources

- Firebase Documentation: https://firebase.google.com/docs
- Firebase Console: https://console.firebase.google.com/
- Google Cloud Console: https://console.cloud.google.com/
- Firebase Security Rules: https://firebase.google.com/docs/rules

