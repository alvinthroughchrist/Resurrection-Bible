// Resurrection Bible - Main Application
// Author: Alvin Through Christ

// ==================== GLOBAL STATE ====================
let currentUser = null;
let userProfile = null;
let isAdmin = false;
let savedVerses = [];
let highlightedVerses = {};
let readingProgress = {};
let streak = { count: 0, lastDate: null };
let blockedUsers = [];
let selectedVerse = null;
let selectedHighlightColor = 'none';
let currentChatUser = null;

// Mandatory follow accounts (cannot be unfollowed)
const MANDATORY_FOLLOWS = ['alvinthroughchrist', 'resurrectionthroughchrist'];

// Admin emails — any Google account with these emails gets admin privileges
const ADMIN_EMAILS = ['alvingft@gmail.com'];

// Verified usernames — includes mandatory follows + any admin-email-derived usernames
const VERIFIED_USERNAMES = new Set([
    ...MANDATORY_FOLLOWS,
    'alvinthroughchrist'   // alvingft@gmail.com
]);

// Check if a username belongs to an admin/verified account
function isAdminUser(username) {
    if (!username) return false;
    // Check static list, or check if the currently logged-in user is an admin
    if (VERIFIED_USERNAMES.has(username)) return true;
    if (userProfile?.username === username && userProfile?.isAdmin) return true;
    return false;
}

// All available Bible versions
let allVersions = [];

// Default profile picture
const DEFAULT_PROFILE_PIC = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIiB2aWV3Qm94PSIwIDAgMTAwIDEwMCI+PGNpcmNsZSBjeD0iNTAiIGN5PSI1MCIgcj0iNTAiIGZpbGw9IiM0YTRhNmEiLz48Y2lyY2xlIGN4PSI1MCIgY3k9IjM1IiByPSIxOCIgZmlsbD0iIzg4OCIvPjxwYXRoIGQ9Ik0yMCA4NWMwLTI1IDEzLTM1IDMwLTM1czMwIDEwIDMwIDM1IiBmaWxsPSIjODg4Ii8+PC9zdmc+';

// Cache of user profile photos (username -> photoURL)
const _profilePhotoCache = {};

// Look up profile photo for a username (returns cached or fetches from Firestore)
async function getUserProfilePhoto(username) {
    if (!username) return DEFAULT_PROFILE_PIC;
    // Check if it's the current user
    if (userProfile?.username === username && userProfile?.photoURL) return userProfile.photoURL;
    // Check cache
    if (_profilePhotoCache[username]) return _profilePhotoCache[username];
    // Try Firestore
    if (typeof firebaseDb !== 'undefined' && firebaseDb) {
        try {
            const snap = await firebaseDb.collection('users').where('username', '==', username).limit(1).get();
            if (!snap.empty) {
                const photo = snap.docs[0].data().photoURL || DEFAULT_PROFILE_PIC;
                _profilePhotoCache[username] = photo;
                return photo;
            }
        } catch (e) { /* ignore */ }
    }
    return DEFAULT_PROFILE_PIC;
}

// Update an avatar img element once photo loads (non-blocking)
function loadAvatarAsync(imgElement, username) {
    getUserProfilePhoto(username).then(url => {
        if (imgElement && url) imgElement.src = url;
    });
}

// Show alert (toast-style or futuristic dialog fallback)
function showAlert(message, type) {
    if (typeof rbAlert === 'function') {
        rbAlert(message, { type: type || 'info' });
        return;
    }
    if (typeof showToast === 'function') {
        showToast(message);
        return;
    }
    alert(message);
}

// ==================== BIBLE DATA - NON-BLOCKING LOADING ====================
// Loads all 100+ translations (2.5M+ verses) without freezing the UI.
// Strategy: base loads first → UI is usable → additional + international
// load in the background with periodic yields so the main thread stays responsive.
// A Web Worker handles search; an index map accelerates the reader.

let allBibleData = [];       // Full verse array (grows as files load)
let _bibleBaseLoaded = false;
let _bibleAdditionalLoaded = false;
let _bibleInternationalLoaded = false;
let _bibleLoadingPromise = null;
let _extraLoadingPromise = null;

const DEFAULT_BIBLE_VERSION = 'KJV';

// Map of abbreviated book names to proper names (fixes Hebrew Tanakh & other versions)
const BOOK_NAME_MAP = {
    'gen': 'Genesis', 'exo': 'Exodus', 'lev': 'Leviticus', 'num': 'Numbers',
    'deu': 'Deuteronomy', 'jos': 'Joshua', 'jdg': 'Judges', 'rut': 'Ruth',
    'sa1': '1 Samuel', 'sa2': '2 Samuel', 'kg1': '1 Kings', 'kg2': '2 Kings',
    'ch1': '1 Chronicles', 'ch2': '2 Chronicles', 'ezr': 'Ezra', 'neh': 'Nehemiah',
    'est': 'Esther', 'job': 'Job', 'psa': 'Psalms', 'pro': 'Proverbs',
    'ecc': 'Ecclesiastes', 'sol': 'Song of Solomon', 'isa': 'Isaiah', 'jer': 'Jeremiah',
    'lam': 'Lamentations', 'eze': 'Ezekiel', 'dan': 'Daniel', 'hos': 'Hosea',
    'joe': 'Joel', 'amo': 'Amos', 'oba': 'Obadiah', 'jon': 'Jonah',
    'mic': 'Micah', 'nah': 'Nahum', 'hab': 'Habakkuk', 'zep': 'Zephaniah',
    'hag': 'Haggai', 'zac': 'Zechariah', 'mal': 'Malachi',
    'mat': 'Matthew', 'mar': 'Mark', 'luk': 'Luke', 'joh': 'John',
    'act': 'Acts', 'rom': 'Romans', 'co1': '1 Corinthians', 'co2': '2 Corinthians',
    'gal': 'Galatians', 'eph': 'Ephesians', 'phi': 'Philippians', 'col': 'Colossians',
    'th1': '1 Thessalonians', 'th2': '2 Thessalonians', 'ti1': '1 Timothy', 'ti2': '2 Timothy',
    'tit': 'Titus', 'phm': 'Philemon', 'heb': 'Hebrews', 'jam': 'James',
    'pe1': '1 Peter', 'pe2': '2 Peter', 'jo1': '1 John', 'jo2': '2 John',
    'jo3': '3 John', 'jud': 'Jude', 'rev': 'Revelation'
};

// Normalize a book name from abbreviation to full name
function normalizeBookName(book) {
    if (!book) return book;
    const lower = book.toLowerCase();
    return BOOK_NAME_MAP[lower] || book;
}

// === Indexed lookup for the Reader (O(1) instead of scanning 2.5M rows) ===
// Structure: version → book → chapter → [sorted verses]
let _bibleIndex = new Map();
let _indexDirty = true; // flag: rebuild index when new data arrives

function _yieldToUI() {
    // Returns a promise that resolves after the browser has a chance to paint
    return new Promise(resolve => setTimeout(resolve, 0));
}

// Build / rebuild the index in small chunks so the UI stays responsive
async function _rebuildIndex() {
    if (!_indexDirty) return;
    _indexDirty = false;
    const idx = new Map();
    const CHUNK = 80000; // process 80k verses per yield
    for (let i = 0; i < allBibleData.length; i++) {
        const v = allBibleData[i];
        const ver = v.version || DEFAULT_BIBLE_VERSION;
        let verMap = idx.get(ver);
        if (!verMap) { verMap = new Map(); idx.set(ver, verMap); }
        let bookMap = verMap.get(v.book);
        if (!bookMap) { bookMap = new Map(); verMap.set(v.book, bookMap); }
        let chArr = bookMap.get(v.chapter);
        if (!chArr) { chArr = []; bookMap.set(v.chapter, chArr); }
        chArr.push(v);
        if (i % CHUNK === 0 && i > 0) await _yieldToUI();
    }
    // Sort each chapter's verses by verse number
    for (const [, verMap] of idx) {
        for (const [, bookMap] of verMap) {
            for (const [, arr] of bookMap) {
                arr.sort((a, b) => a.verse - b.verse);
            }
        }
    }
    _bibleIndex = idx;
}

// === Web Worker for search ===
let _searchWorker = null;
let _searchWorkerReady = false;
let _pendingSearchResolve = null;

function _initSearchWorker() {
    try {
        _searchWorker = new Worker('search-worker.js');
        _searchWorker.onmessage = (e) => {
            if (e.data.type === 'data-loaded') {
                _searchWorkerReady = true;
            }
            if (e.data.type === 'search-results' && _pendingSearchResolve) {
                _pendingSearchResolve(e.data.results);
                _pendingSearchResolve = null;
            }
        };
        _searchWorker.onerror = (err) => {
            console.warn('Search worker error, falling back to main thread:', err.message);
            _searchWorker = null;
        };
    } catch (e) {
        console.warn('Web Workers not supported, search stays on main thread');
        _searchWorker = null;
    }
}

// Send data to the worker in chunks so we don't freeze serialization
async function _feedWorkerData(data, reset) {
    if (!_searchWorker) return;
    const CHUNK = 100000;
    for (let i = 0; i < data.length; i += CHUNK) {
        _searchWorker.postMessage({
            type: 'load-data',
            payload: { data: data.slice(i, i + CHUNK), reset: reset && i === 0 }
        });
        await _yieldToUI();
    }
}

// === Loading functions ===

async function ensureBibleDataLoaded() {
    if (_bibleBaseLoaded) return;
    if (_bibleLoadingPromise) return _bibleLoadingPromise;
    _bibleLoadingPromise = _loadBaseData();
    return _bibleLoadingPromise;
}

// Eagerly preload ALL 100+ Bible versions immediately after app starts
function preloadAllBibleVersions() {
    // Start loading extra data as soon as base is ready
    ensureBibleDataLoaded().then(() => {
        console.log('⚡ Preloading all 100+ Bible versions (including international)...');
        const indicator = document.getElementById('bibleLoadProgress');
        
        // Show loading indicator
        if (indicator) {
            indicator.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading all versions...';
            indicator.style.display = 'block';
            indicator.style.opacity = '1';
        }
        
        ensureAllBibleDataLoaded((msg, pct) => {
            console.log(`📖 ${msg} (${pct}%)`);
            // Update loading indicator in real-time
            if (indicator) {
                if (pct >= 100) {
                    indicator.innerHTML = '<i class="fas fa-check-circle" style="color:#43e97b;"></i> All versions loaded!';
                    setTimeout(() => {
                        indicator.style.opacity = '0';
                        indicator.style.display = 'none';
                    }, 2000);
                } else if (pct >= 0) {
                    indicator.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${msg} (${pct}%)`;
                }
            }
        }).catch(err => {
            console.error('Error preloading versions:', err);
            if (indicator) {
                indicator.innerHTML = '<i class="fas fa-exclamation-circle" style="color:#ff6b6b;"></i> Error loading some versions';
                setTimeout(() => indicator.style.opacity = '0', 3000);
            }
        });
    });
}

async function _loadBaseData() {
    try {
        await loadScriptAsync('bible-data.js');
        _bibleBaseLoaded = true;
        allBibleData = typeof bibleData !== 'undefined' ? [...bibleData] : [];
        _indexDirty = true;
        console.log(`✓ Base Bible loaded: ${allBibleData.length.toLocaleString()} verses (fast start)`);
        // Initialize worker and feed it the base data
        _initSearchWorker();
        await _feedWorkerData(allBibleData, true);
        // Start building index in background
        _rebuildIndex();
    } catch (err) {
        console.error('Failed to load base bible data:', err);
    }
}

async function ensureAllBibleDataLoaded(progressCallback) {
    await ensureBibleDataLoaded();
    if (_bibleAdditionalLoaded && _bibleInternationalLoaded) return;
    if (_extraLoadingPromise) return _extraLoadingPromise;
    _extraLoadingPromise = _loadExtraData(progressCallback);
    return _extraLoadingPromise;
}

async function _loadExtraData(progressCallback) {
    try {
        if (typeof progressCallback === 'function') progressCallback('Loading additional versions…', 0);

        if (!_bibleAdditionalLoaded) {
            await loadScriptAsync('additional-bible-data.js');
            _bibleAdditionalLoaded = true;
            if (typeof additionalBibleData !== 'undefined') {
                // Merge in chunks to avoid freezing
                await _mergeDataNonBlocking(additionalBibleData);
                await _feedWorkerData(additionalBibleData, false);
            }
            console.log(`✓ Additional bible data loaded (${allBibleData.length.toLocaleString()} total verses)`);
            if (typeof progressCallback === 'function') progressCallback('Loading international versions…', 50);
            // Yield so UI can update with new versions
            await _yieldToUI();
            populateVersionFilters();
        }

        if (!_bibleInternationalLoaded) {
            await loadScriptAsync('international-bible-data.js');
            _bibleInternationalLoaded = true;
            if (typeof internationalBibleData !== 'undefined') {
                await _mergeDataNonBlocking(internationalBibleData);
                await _feedWorkerData(internationalBibleData, false);
            }
            console.log(`✓ International bible data loaded (${allBibleData.length.toLocaleString()} total verses)`);
            if (typeof progressCallback === 'function') progressCallback('All versions loaded!', 100);
        }

        _indexDirty = true;
        // Rebuild index in background (non-blocking)
        _rebuildIndex();
        populateVersionFilters();
    } catch (err) {
        console.error('Error loading extra bible data:', err);
        if (typeof progressCallback === 'function') progressCallback('Some versions failed to load', -1);
    }
}

// Merge a large array into allBibleData in chunks, yielding between each
// Also normalizes abbreviated book names (e.g. 'amo' -> 'Amos')
async function _mergeDataNonBlocking(sourceArr) {
    const CHUNK = 200000;
    for (let i = 0; i < sourceArr.length; i += CHUNK) {
        const end = Math.min(i + CHUNK, sourceArr.length);
        for (let j = i; j < end; j++) {
            const v = sourceArr[j];
            // Normalize abbreviated book names
            if (v.book && BOOK_NAME_MAP[v.book.toLowerCase()]) {
                v.book = BOOK_NAME_MAP[v.book.toLowerCase()];
            }
            allBibleData.push(v);
        }
        await _yieldToUI();
    }
    _indexDirty = true;
}

function loadScriptAsync(src) {
    return new Promise((resolve, reject) => {
        const varName = src.replace('.js', '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        if (typeof window[varName] !== 'undefined') { resolve(); return; }
        if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.body.appendChild(script);
    });
}

// ==================== INITIALIZATION ====================
function startAppInitialization() {
    try {
        console.log('Starting app initialization...');
        
        // Check if running in Electron - auto-enable demo mode
        const isElectron = navigator.userAgent.includes('Electron');
        if (isElectron) {
            console.log('🚀 Detected Electron environment - auto-enabling demo mode');
            setupDemoMode();
            showApp();
        }
        
        initAuth();
        initAllButtons();
        initTabs();
        initSearch();
        initReader();
        initModals();
        initSocial();
        initSettings();
        initVerseActions();
        initFeedEnhancements();
        
        // Load all Bible data at startup — base first, then IMMEDIATELY load additional + international
        ensureBibleDataLoaded().then(() => {
            populateVersionFilters();
            // IMMEDIATELY begin loading ALL remaining versions (non-blocking but urgent)
            console.log('✓ Base Bible loaded - now loading additional and international versions...');
            preloadAllBibleVersions();
        }).catch(err => {
            console.warn('Bible base data unavailable, running in demo mode:', err);
        });
    } catch (error) {
        console.error('Error during app initialization:', error);
        // Show a user-friendly message
        const body = document.body;
        body.innerHTML = '<div style="padding: 20px; color: red;"><h2>Error Loading App</h2><p>' + error.message + '</p><p>Check browser console for details.</p></div>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Wait for Firebase to be ready (or timeout after 800ms for fast startup)
    const firebaseReadyTimeout = setTimeout(() => {
        console.warn('Firebase initialization timeout - proceeding with demo mode');
        startAppInitialization();
    }, 800);
    
    if (window.__firebaseReady) {
        clearTimeout(firebaseReadyTimeout);
        startAppInitialization();
    } else {
        window.addEventListener('firebaseReady', () => {
            clearTimeout(firebaseReadyTimeout);
            startAppInitialization();
        });
    }
});

// Populate version filters dynamically from Bible data
function populateVersionFilters() {
    if (!allBibleData || allBibleData.length === 0) return;
    
    // Use requestAnimationFrame to avoid blocking UI
    requestAnimationFrame(() => {
        allVersions = [...new Set(allBibleData.map(v => v.version || DEFAULT_BIBLE_VERSION))].sort();
        
        // Categorize versions — comprehensive English list covering all known English translations
        const knownEnglish = new Set([
            'KJV', 'NKJV', 'NIV', 'ESV', 'NLT', 'NASB', 'NASB 1995', 'NASB 2020',
            'ASV', 'RSV', 'AMP', 'MSG', 'CEV', 'GNT', 'HCSB', 'CSB', 'WEB', 'YLT',
            'Darby', 'Webster', 'BBE', 'ISV', 'NET', 'NRSV', 'AKJV', 'KJV 1611',
            'Brenton Septuagint Translation', 'DRC 1752', 'GWT', 'JPS 1917 Tanakh',
            'KJV (Apocrypha)', 'LSB', 'LSV', 'MSB', 'NAB', 'NASB 1977',
            'NASB 1995 (Amplified)', 'NET 2005', 'NRSV (Anglicized)',
            'Vulgate (Latin)', 'WEB (Catholic)', 'Tyndale', 'Wycliffe',
            'Geneva Bible', 'Bishops Bible', 'Coverdale', 'Douay-Rheims',
            'English Standard Version Anglicised', 'Literal Standard Version'
        ]);
        const englishVersions = allVersions.filter(v =>
            knownEnglish.has(v) || v.includes('English') || v.includes('KJV') || 
            v.includes('NASB') || v.includes('ESV') || v.includes('NIV') ||
            v.includes('NLT') || v.includes('WEB') || v.includes('NET')
        );
        const intlVersions = allVersions.filter(v => !englishVersions.includes(v));
        
        // Build HTML options
        const buildOptions = (versions, label) => {
            if (versions.length === 0) return '';
            return `<optgroup label="${label}">${versions.map(v => `<option value="${v}">${v}</option>`).join('')}</optgroup>`;
        };
        
        const optionsHtml = `<option value="">All Versions</option>` + 
            buildOptions(englishVersions, 'English') + 
            buildOptions(intlVersions, 'International');
        
        // Update version filter in search
        const versionFilter = document.getElementById('versionFilter');
        if (versionFilter) versionFilter.innerHTML = optionsHtml;
        
        // Update reader version
        const readerVersion = document.getElementById('readerVersion');
        if (readerVersion) {
            const currentVal = readerVersion.value;
            readerVersion.innerHTML = '<option value="" disabled>Select Version...</option>' +
                buildOptions(englishVersions, 'English') + buildOptions(intlVersions, 'International');
            // Restore previous selection if any, otherwise keep placeholder
            if (currentVal && allVersions.includes(currentVal)) {
                readerVersion.value = currentVal;
            } else {
                readerVersion.value = '';
            }
        }
        
        console.log(`Loaded ${allVersions.length} Bible versions (${englishVersions.length} English, ${intlVersions.length} International)`);
    });
}

// ==================== AUTHENTICATION ====================
function initAuth() {
    const authContainer = document.getElementById('auth-container');
    const appContainer = document.getElementById('app-container');
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    
    // Toggle between login and signup
    const showSignupLink = document.getElementById('showSignup');
    if (showSignupLink) {
        showSignupLink.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            loginForm.classList.add('hidden');
            signupForm.classList.remove('hidden');
            return false;
        });
    } else {
        console.error('✗ showSignup link not found!');
    }
    
    const showLoginLink = document.getElementById('showLogin');
    if (showLoginLink) {
        showLoginLink.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            signupForm.classList.add('hidden');
            loginForm.classList.remove('hidden');
            return false;
        });
    } else {
        console.error('✗ showLogin link not found!');
    }
    
    // Username preview
    const signupUsernameInput = document.getElementById('signupUsername');
    if (signupUsernameInput) {
        signupUsernameInput.addEventListener('input', (e) => {
            const preview = document.getElementById('usernamePreview');
            const username = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '');
            preview.textContent = username || 'username';
        });
    }
    
    // Demo mode button
    const demoLoginBtn = document.getElementById('demoLoginBtn');
    if (demoLoginBtn) {
        demoLoginBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            setupDemoMode();
            showApp();
            return false;
        });
    } else {
        console.warn('Demo login button not found');
    }
    
    // Create debounced versions of auth handlers to prevent double-clicks
    // NOTE: Google auth handlers are NOT debounced - they use flag-based deduplication
    //       to preserve the browser's user gesture window for popups
    const debouncedEmailLogin = debounce(handleEmailLogin, 300);
    const debouncedEmailSignup = debounce(handleEmailSignup, 300);
    
    // Flag to prevent double-clicking Google auth buttons (NOT debounced to preserve user gesture)
    let googleAuthInProgress = false;
    
    // Google Login - NO DEBOUNCE to preserve popup user gesture window
    const googleLoginBtn = document.getElementById('googleLoginBtn');
    if (googleLoginBtn) {
        googleLoginBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            if (googleAuthInProgress) {
                console.warn('⚠️ Google auth already in progress, ignoring duplicate click');
                return false;
            }
            
            googleAuthInProgress = true;

            
            handleGoogleLogin().finally(() => {
                // Reset flag after auth attempt completes
                setTimeout(() => {
                    googleAuthInProgress = false;
                }, 1000);
            });
            return false;
        });
    } else {
        console.error('✗ Google Login button not found!');
    }
    
    const googleSignupBtn = document.getElementById('googleSignupBtn');
    if (googleSignupBtn) {
        googleSignupBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            if (googleAuthInProgress) {
                console.warn('⚠️ Google auth already in progress, ignoring duplicate click');
                return false;
            }
            
            googleAuthInProgress = true;

            
            handleGoogleSignup().finally(() => {
                // Reset flag after auth attempt completes
                setTimeout(() => {
                    googleAuthInProgress = false;
                }, 1000);
            });
            return false;
        });
    } else {
        console.error('✗ Google Signup button not found!');
    }
    
    // Email Login/Signup
    const emailLoginBtn = document.getElementById('emailLoginBtn');
    if (emailLoginBtn) {
        emailLoginBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            debouncedEmailLogin();
            return false;
        });
    } else {
        console.error('✗ Email Login button not found!');
    }
    
    const emailSignupBtn = document.getElementById('emailSignupBtn');
    if (emailSignupBtn) {
        emailSignupBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            debouncedEmailSignup();
            return false;
        });
    } else {
        console.error('✗ Email Signup button not found!');
    }
    
    // Logout
    const logoutLink = document.getElementById('logoutLink');
    if (logoutLink) {
        logoutLink.addEventListener('click', handleLogout);
    }
    
    // Check auth state
    if (typeof firebaseAuth !== 'undefined' && firebaseAuth) {

        
        // Handle redirect results (from signInWithRedirect fallback)
        // Skip in Electron — redirect auth is not supported in Electron
        const isElectron = navigator.userAgent.includes('Electron');
        if (!isElectron) {
            firebaseAuth.getRedirectResult().then(async (result) => {
                if (result && result.user) {

                    currentUser = result.user;
                    // Check if there was a pending signup username from mobile redirect
                    const pendingUsername = sessionStorage.getItem('pendingSignupUsername');
                    if (pendingUsername) {
                        sessionStorage.removeItem('pendingSignupUsername');
                        await ensureGoogleUserProfile(result.user, pendingUsername);
                    } else {
                        await ensureGoogleUserProfile(result.user);
                    }
                    await loadUserProfile();
                    showApp();
                }
            }).catch((error) => {
                if (error.code !== 'auth/no-redirect-operations') {
                    console.warn('Redirect handling error:', error.code);
                }
            });
        } else {

        }
        
        // Listen for auth state changes
        firebaseAuth.onAuthStateChanged(async (user) => {
            if (user) {

                currentUser = user;
                await loadUserProfile();
                showApp();
            } else {

                currentUser = null;
                userProfile = null;
                showAuth();
            }
        });
    } else {
        // Demo mode without Firebase

        setupDemoMode();
    }
}

// Simple debounce function to prevent multiple rapid clicks
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            func.apply(this, args);
        }, wait);
    };
}

// ==================== BUTTON INITIALIZATION ====================
function initAllButtons() {
    console.log('Initializing all buttons...');
    
    // Daily verse action buttons
    const likeDailyVerseBtn = document.getElementById('likeDailyVerse');
    const saveDailyVerseBtn = document.getElementById('saveDailyVerse');
    const commentDailyVerseBtn = document.getElementById('commentDailyVerse');
    const shareDailyVerseBtn = document.getElementById('shareDailyVerse');
    const journeyBtn = document.getElementById('journeyBtn');
    
    console.log('Button elements found:', {
        likeDailyVerseBtn: !!likeDailyVerseBtn,
        saveDailyVerseBtn: !!saveDailyVerseBtn,
        commentDailyVerseBtn: !!commentDailyVerseBtn,
        shareDailyVerseBtn: !!shareDailyVerseBtn,
        journeyBtn: !!journeyBtn
    });
    
    if (likeDailyVerseBtn) {
        likeDailyVerseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            likeDailyVerse();
        });
    }
    
    if (saveDailyVerseBtn) {
        saveDailyVerseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            saveDailyVerseAction();
        });
    }
    
    if (commentDailyVerseBtn) {
        commentDailyVerseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            openDailyVerseComments();
        });
    }
    
    if (shareDailyVerseBtn) {
        shareDailyVerseBtn.addEventListener('click', (e) => {
            e.preventDefault();
            shareDailyVerseContent();
        });
    }
    
    if (journeyBtn) {
        journeyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            rbAlert('Reading journey coming soon!');
        });
    }
    
    // Navigation buttons
    const streakBtn = document.getElementById('streakBtn');
    if (streakBtn) {
        streakBtn.addEventListener('click', (e) => {
            e.preventDefault();
            openStreakModal();
        });
    }
    
    // Reader navigation buttons handled in initReader()
    
    // Highlight tool button
    const highlightToolBtn = document.getElementById('highlightToolBtn');
    if (highlightToolBtn) {
        highlightToolBtn.addEventListener('click', (e) => {
            e.preventDefault();
            rbAlert('Highlight tool activated - click on text to highlight');
        });
    }
    
    // Compare verse button
    const addCompareBtn = document.getElementById('addCompareBtn');
    if (addCompareBtn) {
        addCompareBtn.addEventListener('click', (e) => {
            e.preventDefault();
            rbAlert('Add another version for side-by-side comparison');
        });
    }
    
    // Admin buttons
    const publishAdminPostBtn = document.getElementById('publishAdminPost');
    if (publishAdminPostBtn) {
        publishAdminPostBtn.addEventListener('click', (e) => {
            e.preventDefault();
            rbAlert('Admin post published!', { type: 'success' });
        });
    }
    
    const addAdminBtn = document.getElementById('addAdminBtn');
    if (addAdminBtn) {
        addAdminBtn.addEventListener('click', (e) => {
            e.preventDefault();
            rbAlert('Add admin dialog opening...');
        });
    }
    
    const refreshLeaderboardBtn = document.getElementById('refreshLeaderboard');
    if (refreshLeaderboardBtn) {
        refreshLeaderboardBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            await loadLeaderboard();
        });
    }
}

// Load leaderboard from Firestore — users with highest streaks
async function loadLeaderboard() {
    const container = document.getElementById('leaderboardList');
    if (!container) return;
    container.innerHTML = '<p style="text-align:center;padding:30px;color:#a0aab4;"><i class="fas fa-spinner fa-spin"></i> Loading leaderboard...</p>';

    let leaders = [];

    if (firebaseDb) {
        try {
            const snap = await firebaseDb.collection('users')
                .orderBy('streak.count', 'desc')
                .limit(25)
                .get();
            leaders = snap.docs.map(doc => {
                const d = doc.data();
                return {
                    username: d.username || 'unknown',
                    displayName: d.displayName || d.username || 'User',
                    photoURL: d.photoURL || DEFAULT_PROFILE_PIC,
                    streak: d.streak?.count || 0,
                    isAdmin: d.isAdmin || false
                };
            }).filter(u => u.streak > 0);
        } catch(e) {
            console.warn('Leaderboard load error:', e.message);
        }
    }

    // Include current user if they have a streak and aren't already in list
    const myUsername = userProfile?.username;
    const myStreak = userProfile?.streak?.count || 0;
    if (myUsername && myStreak > 0 && !leaders.find(l => l.username === myUsername)) {
        leaders.push({
            username: myUsername,
            displayName: userProfile?.displayName || myUsername,
            photoURL: userProfile?.photoURL || DEFAULT_PROFILE_PIC,
            streak: myStreak,
            isAdmin: userProfile?.isAdmin || false
        });
    }

    // Sort descending
    leaders.sort((a, b) => b.streak - a.streak);

    if (leaders.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:30px;color:#a0aab4;">No streaks yet. Read daily to appear on the leaderboard! 🔥</p>';
        return;
    }

    container.innerHTML = leaders.slice(0, 20).map((u, i) => {
        const rank = i + 1;
        const topClass = rank === 1 ? 'top-1' : rank === 2 ? 'top-2' : rank === 3 ? 'top-3' : '';
        const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
        const isMe = u.username === myUsername;

        return `
            <div class="lb-card ${topClass} ${isMe ? 'lb-me' : ''}" onclick="openUserProfile('${u.username}')">
                <div class="lb-rank">${medal}</div>
                <img src="${u.photoURL}" class="lb-avatar" onerror="this.src='${DEFAULT_PROFILE_PIC}'" alt="">
                <div class="lb-info">
                    <strong>${escapeHtml(u.displayName)}</strong>
                    <span>@${u.username}${u.isAdmin ? ' <span class="admin-badge">Admin</span>' : ''}</span>
                </div>
                <div class="lb-streak-val">
                    <span class="streak-flame">🔥</span>
                    <strong>${u.streak}</strong>
                    <small>days</small>
                </div>
            </div>
        `;
    }).join('');
}

// Ensure a Firestore profile exists for a Google-authenticated user.
// If no profile exists, one is created using Google account info.
async function ensureGoogleUserProfile(user, overrideUsername) {
    if (!firebaseDb || !user) return;
    
    try {
        const docRef = firebaseDb.collection('users').doc(user.uid);
        const doc = await docRef.get();
        
        if (doc.exists) {
            console.log('✓ Existing user profile found for', user.email);
            return; // profile already exists
        }
        
        // Derive a base username from the override, displayName, or email
        let baseUsername = overrideUsername;
        if (!baseUsername) {
            if (user.displayName) {
                baseUsername = user.displayName.toLowerCase().replace(/[^a-z0-9]/g, '');
            } else {
                baseUsername = user.email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
            }
        }
        // Ensure minimum length
        if (baseUsername.length < 3) baseUsername = baseUsername + 'user';
        
        // Check uniqueness and append random digits if taken
        let usernameAvailable = false;
        let candidateBase = baseUsername;
        for (let attempt = 0; attempt < 5; attempt++) {
            const q = await firebaseDb.collection('users')
                .where('baseUsername', '==', candidateBase).get();
            if (q.empty) {
                usernameAvailable = true;
                break;
            }
            candidateBase = baseUsername + Math.floor(Math.random() * 9000 + 1000);
        }
        if (!usernameAvailable) {
            candidateBase = baseUsername + Date.now();
        }
        
        const fullUsername = candidateBase + 'throughchrist';
        const newProfile = {
            uid: user.uid,
            email: user.email,
            baseUsername: candidateBase,
            username: fullUsername,
            displayName: user.displayName || fullUsername,
            photoURL: user.photoURL || DEFAULT_PROFILE_PIC,
            bio: '',
            isAdmin: MANDATORY_FOLLOWS.includes(fullUsername) || ADMIN_EMAILS.includes(user.email),
            followers: [],
            following: [...MANDATORY_FOLLOWS],
            savedVerses: [],
            highlightedVerses: {},
            blockedUsers: [],
            streak: { count: 0, lastDate: null },
            readingProgress: {},
            createdAt: new Date()
        };
        
        console.log('💾 Creating new Google user profile:', fullUsername);
        await docRef.set(newProfile);
        
        // Add to mandatory accounts' followers
        for (const mandatoryUser of MANDATORY_FOLLOWS) {
            const mandatoryQuery = await firebaseDb.collection('users')
                .where('username', '==', mandatoryUser).get();
            if (!mandatoryQuery.empty) {
                await mandatoryQuery.docs[0].ref.update({
                    followers: firebase.firestore.FieldValue.arrayUnion(fullUsername)
                });
            }
        }
        
        console.log('✅ Google user profile created successfully');
    } catch (error) {
        console.error('⚠️ Error ensuring Google user profile:', error);
    }
}

async function handleGoogleLogin() {
    console.log('🔐 Google login initiated');
    
    if (!firebaseAuth) {
        showAlert('Firebase not initialized. Please refresh the page.', 'error');
        return;
    }
    if (!googleProvider) {
        showAlert('Google provider not initialized.', 'error');
        return;
    }
    
    try {
        console.log('🌐 Attempting Google popup authentication...');
        const result = await firebaseAuth.signInWithPopup(googleProvider);
        const user = result.user;
        console.log('✅ Google login successful:', user.email);
        currentUser = user;
        await ensureGoogleUserProfile(user);
        await loadUserProfile();
        showAlert('Google login successful!', 'success');
        showApp();
    } catch (error) {
        console.warn('⚠️ Google login error:', error.code, error.message);
        if (error.code === 'auth/popup-closed-by-user') {
            console.log('ℹ️ User closed the popup');
        } else if (error.code === 'auth/cancelled-popup-request') {
            console.log('ℹ️ Duplicate popup cancelled');
        } else if (error.code === 'auth/popup-blocked') {
            // Fallback to redirect
            try {
                console.log('📍 Popup blocked, trying redirect...');
                showAlert('Redirecting to Google login...', 'info');
                await firebaseAuth.signInWithRedirect(googleProvider);
            } catch (redirErr) {
                showAlert('Authentication failed. Please allow popups for this site.', 'error');
            }
        } else if (error.code === 'auth/operation-not-allowed') {
            showAlert('Google sign-in is disabled. Enable it in Firebase Console.', 'error');
        } else {
            showAlert('Google login failed: ' + error.message, 'error');
        }
    }
}

async function handleGoogleSignup() {
    console.log('🔐 Google signup initiated');
    
    const usernameInput = document.getElementById('signupUsername');
    if (!usernameInput) {
        showAlert('Form error: username field not found', 'error');
        return;
    }
    const username = usernameInput.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!username || username.length < 3) {
        showAlert('Username must be at least 3 characters', 'error');
        return;
    }
    if (!firebaseAuth || !googleProvider) {
        showAlert('Firebase not initialized. Please refresh the page.', 'error');
        return;
    }
    
    try {
        console.log('🌐 Attempting Google popup authentication for signup...');
        const result = await firebaseAuth.signInWithPopup(googleProvider);
        const user = result.user;
        console.log('✅ Google signup successful:', user.email);
        currentUser = user;
        await ensureGoogleUserProfile(user, username);
        await loadUserProfile();
        showAlert('Google signup successful!', 'success');
        showApp();
    } catch (error) {
        console.warn('⚠️ Google signup error:', error.code, error.message);
        if (error.code === 'auth/popup-closed-by-user') {
            console.log('ℹ️ User closed the popup');
        } else if (error.code === 'auth/cancelled-popup-request') {
            console.log('ℹ️ Duplicate popup cancelled');
        } else if (error.code === 'auth/popup-blocked') {
            try {
                sessionStorage.setItem('pendingSignupUsername', username);
                showAlert('Redirecting to Google signup...', 'info');
                await firebaseAuth.signInWithRedirect(googleProvider);
            } catch (redirErr) {
                showAlert('Authentication failed. Please allow popups for this site.', 'error');
            }
        } else if (error.code === 'auth/operation-not-allowed') {
            showAlert('Google sign-in is disabled. Enable it in Firebase Console.', 'error');
        } else {
            showAlert('Google signup failed: ' + error.message, 'error');
        }
    }
}

async function handleEmailLogin() {
    console.log('🔐 Email login initiated');
    const email = document.getElementById('loginEmail')?.value.trim();
    const password = document.getElementById('loginPassword')?.value;
    
    if (!email || !password) {
        console.warn('⚠️ Email or password missing');
        rbAlert('Please enter both email and password', { type: 'warning' });
        return;
    }
    
    try {
        if (!firebaseAuth) {
            // Demo mode
            console.log('📱 Firebase not available - using demo mode');
            await rbAlert('Demo mode: Login successful!\n\nEmail: ' + email, { type: 'success' });
            setupDemoMode();
            showApp();
            return;
        }
        
        console.log('🔑 Attempting email/password login...');
        const result = await firebaseAuth.signInWithEmailAndPassword(email, password);
        const user = result.user;
        console.log('✅ Email login successful:', user.email);
        currentUser = user;
        await loadUserProfile();
        showApp();
    } catch (error) {
        console.error('❌ Email login error:', error.code, error.message);
        
        // Show error messages
        if (error.code === 'auth/user-not-found') {
            rbAlert('Email not found. Please sign up first.', { type: 'error' });
        } else if (error.code === 'auth/wrong-password') {
            rbAlert('Incorrect password. Please try again.', { type: 'error' });
        } else if (error.code === 'auth/invalid-email') {
            rbAlert('Invalid email format. Please enter a valid email.', { type: 'warning' });
        } else if (error.code === 'auth/user-disabled') {
            rbAlert('This account has been disabled.', { type: 'error' });
        } else if (error.code === 'auth/operation-not-allowed') {
            await rbAlert('Email/Password sign-in is DISABLED in Firebase Console.\n\nTO FIX:\n1. Go to https://console.firebase.google.com\n2. Select project: resurrection-bible\n3. Go to Authentication > Sign-in method\n4. Enable Email/Password provider\n5. Click Save\n\nEntering demo mode...', { type: 'error' });
            setupDemoMode();
        } else {
            await rbAlert('Login failed. Entering demo mode...\n\nError: ' + error.message, { type: 'error' });
            setupDemoMode();
        }
    }
}

async function handleEmailSignup() {
    console.log('📝 Email signup initiated');
    const email = document.getElementById('signupEmail')?.value.trim();
    const password = document.getElementById('signupPassword')?.value;
    const usernameInput = document.getElementById('signupUsername');
    
    if (!usernameInput) {
        console.error('✗ Signup username input not found');
        rbAlert('Error: Username field not found', { type: 'error' });
        return;
    }
    
    const username = usernameInput.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    
    if (!username || username.length < 3) {
        console.warn('⚠️ Username too short or empty:', username);
        rbAlert('Please enter a username (at least 3 characters)', { type: 'warning' });
        return;
    }
    
    if (!email || !password) {
        console.warn('⚠️ Email or password missing');
        rbAlert('Please enter email and password', { type: 'warning' });
        return;
    }
    
    if (password.length < 6) {
        console.warn('⚠️ Password too short');
        rbAlert('Password must be at least 6 characters', { type: 'warning' });
        return;
    }
    
    try {
        if (!firebaseAuth) {
            // Demo mode
            console.log('📱 Firebase not available - using demo mode');
            await rbAlert('Demo mode: Signup successful!\n\nEmail: ' + email + '\nUsername: ' + username + 'throughchrist', { type: 'success' });
            setupDemoMode();
            showApp();
            return;
        }
        
        console.log('🔍 Checking if username is taken...');
        // Check if username is taken
        const usernameQuery = await firebaseDb.collection('users')
            .where('baseUsername', '==', username).get();
        
        if (!usernameQuery.empty) {
            console.warn('⚠️ Username already taken:', username);
            rbAlert('Username already taken. Please choose another.', { type: 'warning' });
            return;
        }
        
        console.log('✓ Username available, creating account...');
        const result = await firebaseAuth.createUserWithEmailAndPassword(email, password);
        const user = result.user;
        
        // Create user profile
        const fullUsername = username + 'throughchrist';
        const userProfile = {
            uid: user.uid,
            email: user.email,
            baseUsername: username,
            username: fullUsername,
            displayName: fullUsername,
            photoURL: DEFAULT_PROFILE_PIC,
            bio: '',
            isAdmin: MANDATORY_FOLLOWS.includes(fullUsername) || ADMIN_EMAILS.includes(user.email),
            followers: [],
            following: [...MANDATORY_FOLLOWS],
            savedVerses: [],
            highlightedVerses: {},
            blockedUsers: [],
            streak: { count: 0, lastDate: null },
            readingProgress: {},
            createdAt: new Date()
        };
        
        console.log('💾 Saving user profile to Firestore...');
        await firebaseDb.collection('users').doc(user.uid).set(userProfile);
        
        // Add to mandatory accounts' followers
        for (const mandatoryUser of MANDATORY_FOLLOWS) {
            const mandatoryQuery = await firebaseDb.collection('users')
                .where('username', '==', mandatoryUser).get();
            if (!mandatoryQuery.empty) {
                await mandatoryQuery.docs[0].ref.update({
                    followers: firebase.firestore.FieldValue.arrayUnion(fullUsername)
                });
            }
        }
        
        console.log('✅ Email signup successful:', email);
        await rbAlert('Account created successfully! Welcome to Resurrection Bible!', { type: 'success' });
        currentUser = user;
        await loadUserProfile();
        showApp();
    } catch (error) {
        console.error('❌ Email signup error:', error.code, error.message);
        
        // Show error messages
        if (error.code === 'auth/email-already-in-use') {
            rbAlert('This email is already registered. Please use a different email or log in.', { type: 'error' });
        } else if (error.code === 'auth/weak-password') {
            rbAlert('Password is too weak. Please use a stronger password.', { type: 'warning' });
        } else if (error.code === 'auth/invalid-email') {
            rbAlert('Invalid email format. Please enter a valid email.', { type: 'warning' });
        } else if (error.code === 'auth/operation-not-allowed') {
            await rbAlert('Email/Password sign-in is DISABLED in Firebase Console.\n\nTO FIX:\n1. Go to https://console.firebase.google.com\n2. Select project: resurrection-bible\n3. Go to Authentication > Sign-in method\n4. Enable Email/Password provider\n5. Click Save\n\nEntering demo mode...', { type: 'error' });
            setupDemoMode();
        } else {
            await rbAlert('Signup failed. Entering demo mode...\n\nError: ' + error.message, { type: 'error' });
            setupDemoMode();
        }
    }
}

window.handleLogout = async function handleLogout(e) {
    if (e && e.preventDefault) e.preventDefault();
    try {
        if (firebaseAuth) {
            await firebaseAuth.signOut();
        }
        // Fallback: manually show auth screen
        showAuth();
    } catch (error) {
        console.error('Logout error:', error);
        showAuth();
    }
}

async function loadUserProfile() {
    if (!currentUser) return;
    
    try {
        const doc = await firebaseDb.collection('users').doc(currentUser.uid).get();
        if (doc.exists) {
            userProfile = doc.data();
            savedVerses = userProfile.savedVerses || [];
            highlightedVerses = userProfile.highlightedVerses || {};
            readingProgress = userProfile.readingProgress || {};
            streak = userProfile.streak || { count: 0, lastDate: null };
            blockedUsers = userProfile.blockedUsers || [];
            isAdmin = userProfile.isAdmin || ADMIN_EMAILS.includes(currentUser.email) || false;
            
            // Auto-fix admin flag in Firestore if email matches but flag is false
            if (!userProfile.isAdmin && ADMIN_EMAILS.includes(currentUser.email)) {
                firebaseDb.collection('users').doc(currentUser.uid).update({ isAdmin: true }).catch(() => {});
                userProfile.isAdmin = true;
            }

            // Enforce mandatory follows for all users (even existing ones)
            await enforceMandatoryFollows();

            // If admin, batch-fix ALL users in Firestore to follow mandatory accounts
            if (userProfile.isAdmin || ADMIN_EMAILS.includes(currentUser.email)) {
                enforceMandatoryFollowsForAllUsers();
            }
            
            updateUI();
            checkAndUpdateStreak();
        }
    } catch (error) {
        console.error('Error loading profile:', error);
    }
}

// Ensure all users follow mandatory accounts and mandatory accounts list them as followers
async function enforceMandatoryFollows() {
    if (!userProfile || !firebaseDb || !currentUser) return;
    const myUsername = userProfile.username;
    if (!myUsername) return;

    // Skip if this user IS a mandatory account (don't force self-follow)
    const currentFollowing = userProfile.following || [];
    const missingFollows = MANDATORY_FOLLOWS.filter(m => m !== myUsername && !currentFollowing.includes(m));

    if (missingFollows.length > 0) {
        // Add missing mandatory accounts to this user's following list
        userProfile.following = [...currentFollowing, ...missingFollows];
        try {
            await firebaseDb.collection('users').doc(currentUser.uid).update({
                following: userProfile.following
            });
        } catch (e) { /* silent */ }
    }

    // Ensure each mandatory account has this user in their followers
    for (const mandatoryUser of MANDATORY_FOLLOWS) {
        if (mandatoryUser === myUsername) continue;
        try {
            const mQuery = await firebaseDb.collection('users')
                .where('username', '==', mandatoryUser).get();
            if (!mQuery.empty) {
                const mDoc = mQuery.docs[0];
                const mFollowers = mDoc.data().followers || [];
                if (!mFollowers.includes(myUsername)) {
                    await mDoc.ref.update({
                        followers: firebase.firestore.FieldValue.arrayUnion(myUsername)
                    });
                }
            }
        } catch (e) { /* silent */ }
    }
}

// Admin-only: scan ALL users in Firestore and ensure every one follows mandatory accounts
async function enforceMandatoryFollowsForAllUsers() {
    if (!firebaseDb) return;
    try {
        const allUsers = await firebaseDb.collection('users').get();
        const mandatoryDocs = {}; // cache mandatory account doc refs

        for (const mandatoryUser of MANDATORY_FOLLOWS) {
            const q = await firebaseDb.collection('users')
                .where('username', '==', mandatoryUser).get();
            if (!q.empty) mandatoryDocs[mandatoryUser] = q.docs[0].ref;
        }

        for (const doc of allUsers.docs) {
            const data = doc.data();
            const username = data.username;
            if (!username) continue;

            const following = data.following || [];
            const missing = MANDATORY_FOLLOWS.filter(m => m !== username && !following.includes(m));

            if (missing.length > 0) {
                // Add mandatory accounts to this user's following list
                await doc.ref.update({
                    following: firebase.firestore.FieldValue.arrayUnion(...MANDATORY_FOLLOWS.filter(m => m !== username))
                });
            }

            // Also add this user to each mandatory account's followers list
            for (const mandatoryUser of MANDATORY_FOLLOWS) {
                if (mandatoryUser === username) continue;
                if (mandatoryDocs[mandatoryUser]) {
                    await mandatoryDocs[mandatoryUser].update({
                        followers: firebase.firestore.FieldValue.arrayUnion(username)
                    });
                }
            }
        }
        console.log(`✓ All ${allUsers.docs.length} users now follow mandatory accounts`);
    } catch (e) {
        console.warn('Could not batch-enforce mandatory follows:', e.message);
    }
}

function showApp() {
    document.getElementById('auth-container').classList.add('hidden');
    document.getElementById('app-container').classList.remove('hidden');
    
    loadFeed();
    loadSavedVerses();
    loadStudyContent();
    
    // Eagerly preload all 100+ Bible versions in background
    preloadAllBibleVersions();
}

function showAuth() {
    document.getElementById('auth-container').classList.remove('hidden');
    document.getElementById('app-container').classList.add('hidden');
}

function setupDemoMode() {
    // Demo user for testing without Firebase
    userProfile = {
        username: 'demouserthroughchrist',
        displayName: 'Demo User',
        photoURL: DEFAULT_PROFILE_PIC,
        bio: 'Demo account',
        isAdmin: true, // Enable admin features in demo
        followers: [],
        following: MANDATORY_FOLLOWS,
        savedVerses: [],
        highlightedVerses: {},
        streak: { count: 5, lastDate: new Date().toDateString() }
    };
    
    isAdmin = true;
    streak = userProfile.streak;
    showApp();
    updateUI();
}

function updateUI() {
    // Update nav
    const navUsername = document.getElementById('navUsername');
    const navProfilePic = document.getElementById('navProfilePic');
    const streakDisplay = document.getElementById('streakDisplay');
    
    if (navUsername) navUsername.textContent = userProfile?.username || 'User';
    if (navProfilePic) navProfilePic.src = userProfile?.photoURL || DEFAULT_PROFILE_PIC;
    if (streakDisplay) streakDisplay.textContent = `🔥 ${streak.count} days`;
    
    // Show admin controls
    const adminControls = document.getElementById('adminControls');
    if (adminControls) {
        adminControls.classList.toggle('hidden', !isAdmin);
    }
}

// ==================== STREAK SYSTEM ====================
function checkAndUpdateStreak() {
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    
    if (streak.lastDate === today) {
        // Already logged today
        return;
    } else if (streak.lastDate === yesterday) {
        // Continue streak
        streak.count++;
        streak.lastDate = today;
    } else if (streak.lastDate !== today) {
        // Streak broken - reset
        streak.count = 1;
        streak.lastDate = today;
    }
    
    saveUserData({ streak });
    updateUI();
}

async function saveUserData(data) {
    if (!currentUser || !firebaseDb) return;
    
    try {
        await firebaseDb.collection('users').doc(currentUser.uid).update(data);
    } catch (error) {
        console.error('Error saving user data:', error);
    }
}

// ==================== TABS ====================
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(`${tabId}-tab`)?.classList.add('active');
            
            // Load tab-specific content
            if (tabId === 'feed') loadFeed();
            if (tabId === 'saved') loadSavedVerses();
            if (tabId === 'social') loadSocialContent();
            if (tabId === 'study') loadStudyContent();
        });
    });
    
    // Social sub-tabs
    document.querySelectorAll('.social-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const socialTab = btn.dataset.social;
            
            document.querySelectorAll('.social-tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.social-content').forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(`${socialTab}-content`)?.classList.add('active');
            
            if (socialTab === 'following') loadFollowingList();
            if (socialTab === 'followers') loadFollowersList();
            if (socialTab === 'leaderboard') loadLeaderboard();
            if (socialTab === 'discover') searchUsers();
        });
    });
}

// ==================== FEED ====================
async function loadFeed() {
    loadDailyVerse();
    loadAdminPosts();
    loadCommunityPosts();
}

// Note: loadDailyVerse() is defined in feed-enhancements.js
// This placeholder is used only if feed-enhancements.js hasn't loaded yet
function loadDailyVerse() {
    const container = document.getElementById('dailyVerseContent');
    if (container) {
        // Check localStorage cache first
        try {
            const cached = JSON.parse(localStorage.getItem('rbDailyVerse') || 'null');
            if (cached && cached.text) {
                container.innerHTML = `<p class="verse-text">"${cached.text}"</p><p class="verse-ref">— ${cached.book} ${cached.chapter}:${cached.verse}</p>`;
                return;
            }
        } catch (_) {}
        container.innerHTML = '<p class="verse-text" style="opacity:0.6;">Loading today\'s verse…</p>';
    }
}

async function loadAdminPosts() {
    const container = document.getElementById('adminPostsFeed');
    if (!container) return;
    
    // Define admin posts (in production these come from Firestore)
    const adminPosts = [
        {
            id: 'admin-post-1',
            author: 'alvinthroughchrist',
            content: '"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." - John 3:16 KJV',
            reference: 'John 3:16'
        },
        {
            id: 'admin-post-2',
            author: 'resurrectionthroughchrist',
            content: 'Welcome to the Resurrection Bible family! 🙏 May the Lord bless your reading today.',
            reference: 'Welcome Message'
        }
    ];

    // Ensure post documents exist in Firestore
    for (const post of adminPosts) {
        await ensurePostDocument(post.id, {
            type: 'admin',
            author: post.author,
            content: post.content,
            reference: post.reference
        });
    }

    container.innerHTML = adminPosts.map(post => `
        <div class="admin-post" data-post-id="${post.id}">
            <div class="post-header">
                <img src="${DEFAULT_PROFILE_PIC}" class="post-avatar" data-avatar-user="${post.author}">
                <div>
                    <strong style="cursor:pointer;" onclick="openUserProfileFromUsername('${post.author}')">${post.author}</strong><img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">
                    <span class="admin-badge">Admin</span>
                </div>
            </div>
            <p class="post-content">${post.content}</p>
            <div class="post-actions">
                <div class="action-group">
                    <button type="button" class="action-icon-btn like-btn" data-like-btn="${post.id}" onclick="toggleLike('${post.id}', this, this.querySelector('.action-count'))" title="Like">
                        <i class="far fa-heart"></i>
                        <span class="action-count" data-like-count="${post.id}">0</span>
                    </button>
                    <button type="button" class="action-icon-btn comment-btn" onclick="openCommentsForPost('${post.id}', '${post.reference}')" title="Comment">
                        <i class="far fa-comment"></i>
                        <span class="action-count" data-comment-count="${post.id}">0</span>
                    </button>
                    <button type="button" class="action-icon-btn save-btn" data-save-btn="${post.id}" onclick="savePostContent('${post.id}', \`${post.content.replace(/`/g, '\\`')}\`, '${post.reference}')" title="Save">
                        <i class="far fa-bookmark"></i>
                    </button>
                    <button type="button" class="action-icon-btn share-btn" onclick="shareContent(\`${post.content.replace(/`/g, '\\`')}\`, '${post.reference}')" title="Share">
                        <i class="fas fa-share-nodes"></i>
                    </button>
                    ${(post.authorId === (currentUser?.uid || 'demo-user') || isAdminUser(userProfile?.username)) ? `<button type="button" class="delete-post-btn" onclick="deletePost('${post.id}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
                </div>
            </div>
        </div>
    `).join('');

    // Load actual profile photos for admin post avatars
    container.querySelectorAll('[data-avatar-user]').forEach(img => {
        loadAvatarAsync(img, img.dataset.avatarUser);
    });

    // Load Firestore interaction states for each admin post
    for (const post of adminPosts) {
        const likeBtn = document.querySelector(`[data-like-btn="${post.id}"]`);
        const likeCount = document.querySelector(`[data-like-count="${post.id}"]`);
        const commentCount = document.querySelector(`[data-comment-count="${post.id}"]`);
        const saveBtn = document.querySelector(`[data-save-btn="${post.id}"]`);

        if (likeBtn && likeCount) {
            loadLikeState(post.id, likeBtn, likeCount);
        }

        // Load comment count
        if (commentCount && firebaseDb) {
            try {
                const doc = await firebaseDb.collection('posts').doc(post.id).get();
                if (doc.exists) commentCount.textContent = doc.data().commentCount || 0;
            } catch (e) { /* ignore */ }
        }

        // Check if post is already saved
        if (saveBtn) {
            const alreadySaved = savedVerses.some(v => v.postId === post.id);
            if (alreadySaved) {
                saveBtn.classList.add('saved');
                const icon = saveBtn.querySelector('i');
                if (icon) icon.className = 'fas fa-bookmark';
            }
        }
    }
}

async function loadCommunityPosts() {
    const container = document.getElementById('followingPostsFeed');
    if (!container) return;
    
    // Show community post creation area + posts
    let postsHtml = '';

    // Post creation form (only for logged-in users)
    if (currentUser || userProfile?.email === 'demo@user.com') {
        postsHtml += `
            <div class="community-post-form" style="padding: 16px; background: #f7f9fa; border-radius: 12px; margin-bottom: 16px;">
                <div style="display: flex; gap: 12px; align-items: flex-start;">
                    <img src="${userProfile?.photoURL || DEFAULT_PROFILE_PIC}" class="post-avatar">
                    <textarea id="communityPostInput" placeholder="Share a verse or reflection with the community..." 
                        style="flex:1;border:1px solid #e1e4e8;border-radius:8px;padding:10px;font-size:0.95rem;min-height:60px;resize:vertical;font-family:inherit;"></textarea>
                </div>
                <div style="display:flex;justify-content:flex-end;margin-top:8px;">
                    <button type="button" onclick="publishCommunityPost()" 
                        style="background:#1d9bf0;color:#fff;border:none;border-radius:20px;padding:8px 20px;font-size:0.9rem;cursor:pointer;">
                        <i class="fas fa-paper-plane"></i> Share
                    </button>
                </div>
            </div>
        `;
    }

    // Load community posts from Firestore
    let communityPosts = [];
    if (firebaseDb) {
        try {
            const snapshot = await firebaseDb.collection('posts')
                .where('type', '==', 'community')
                .orderBy('createdAt', 'desc')
                .limit(20)
                .get();

            communityPosts = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                timestamp: doc.data().createdAt?.toDate?.()
                    ? formatTimeAgo(doc.data().createdAt.toDate())
                    : 'Recently'
            }));
        } catch (e) {
            console.warn('Could not load community posts:', e.message);
        }
    }

    if (communityPosts.length === 0) {
        postsHtml += `
            <div class="community-post">
                <p class="empty-state" style="text-align:center;color:#a8a8a8;padding:20px;">
                    No community posts yet. Be the first to share a reflection! ✝️
                </p>
            </div>
        `;
    } else {
        postsHtml += communityPosts.map(post => `
            <div class="admin-post" data-post-id="${post.id}" style="margin-bottom: 12px;">
                <div class="post-header">
                    <img src="${post.authorPhoto || DEFAULT_PROFILE_PIC}" class="post-avatar">
                    <div>
                        <strong style="cursor:pointer;" onclick="openUserProfileFromUsername('${post.author || 'Unknown'}')">${post.author || 'Unknown'}</strong>${isAdminUser(post.author) ? '<img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">' : ''}
                        <span style="font-size:0.8rem;color:#a8a8a8;margin-left:8px;">${post.timestamp}</span>
                    </div>
                </div>
                <p class="post-content">${escapeHtml(post.content)}</p>
                <div class="post-actions">
                    <div class="action-group">
                        <button type="button" class="action-icon-btn like-btn" data-like-btn="${post.id}" onclick="toggleLike('${post.id}', this, this.querySelector('.action-count'))" title="Like">
                            <i class="far fa-heart"></i>
                            <span class="action-count" data-like-count="${post.id}">${post.likeCount || 0}</span>
                        </button>
                        <button type="button" class="action-icon-btn comment-btn" onclick="openCommentsForPost('${post.id}', 'Community Post')" title="Comment">
                            <i class="far fa-comment"></i>
                            <span class="action-count" data-comment-count="${post.id}">${post.commentCount || 0}</span>
                        </button>
                        <button type="button" class="action-icon-btn save-btn" data-save-btn="${post.id}" onclick="savePostContent('${post.id}', \`${(post.content || '').replace(/`/g, '\\`')}\`, 'Community Post')" title="Save">
                            <i class="far fa-bookmark"></i>
                        </button>
                        <button type="button" class="action-icon-btn share-btn" onclick="shareContent(\`${(post.content || '').replace(/`/g, '\\`')}\`, 'Community Post')" title="Share">
                            <i class="fas fa-share-nodes"></i>
                        </button>
                        ${(post.authorId === (currentUser?.uid || 'demo-user') || isAdminUser(userProfile?.username)) ? `<button type="button" class="delete-post-btn" onclick="deletePost('${post.id}')" title="Delete"><i class="fas fa-trash-alt"></i></button>` : ''}
                    </div>
                </div>
            </div>
        `).join('');
    }

    container.innerHTML = postsHtml;

    // Load like states for community posts
    for (const post of communityPosts) {
        const likeBtn = document.querySelector(`[data-like-btn="${post.id}"]`);
        const likeCount = document.querySelector(`[data-like-count="${post.id}"]`);
        if (likeBtn && likeCount) {
            loadLikeState(post.id, likeBtn, likeCount);
        }

        // Check saved state
        const saveBtn = document.querySelector(`[data-save-btn="${post.id}"]`);
        if (saveBtn && savedVerses.some(v => v.postId === post.id)) {
            saveBtn.classList.add('saved');
            const icon = saveBtn.querySelector('i');
            if (icon) icon.className = 'fas fa-bookmark';
        }
    }
}

// Publish a community post
window.publishCommunityPost = async function() {
    const input = document.getElementById('communityPostInput');
    const content = input?.value.trim();

    if (!content) {
        rbAlert('Please write something to share', { type: 'warning' });
        return;
    }

    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        rbAlert('Please log in to post', { type: 'warning' });
        return;
    }

    if (firebaseDb) {
        try {
            await firebaseDb.collection('posts').add({
                type: 'community',
                author: userProfile?.username || 'Anonymous',
                authorPhoto: userProfile?.photoURL || DEFAULT_PROFILE_PIC,
                authorId: currentUser?.uid || 'demo-user',
                content,
                likeCount: 0,
                commentCount: 0,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.warn('Could not save post:', e.message);
        }
    }

    input.value = '';
    showToast('Post shared! ✝️');
    
    // Reload community posts
    loadCommunityPosts();
};

// Delete a community/admin post (only author or admin can delete)
window.deletePost = async function(postId) {
    if (!postId) return;
    
    // Authorization check: only the post author or an admin can delete
    if (firebaseDb) {
        try {
            const postDoc = await firebaseDb.collection('posts').doc(postId).get();
            if (postDoc.exists) {
                const postData = postDoc.data();
                const isAuthor = postData.authorId === (currentUser?.uid || 'demo-user');
                const isAdminCurrent = isAdminUser(userProfile?.username) || ADMIN_EMAILS.includes(currentUser?.email);
                if (!isAuthor && !isAdminCurrent) {
                    showToast('You can only delete your own posts');
                    return;
                }
            }
        } catch (e) {
            console.warn('Could not verify post ownership:', e.message);
        }
    }
    
    const confirmed = await rbConfirm('Are you sure you want to delete this post?');
    if (!confirmed) return;

    if (firebaseDb) {
        try {
            // Delete subcollections (comments, likes) first
            const commSnap = await firebaseDb.collection('posts').doc(postId).collection('comments').get();
            const batch1 = firebaseDb.batch();
            commSnap.docs.forEach(d => batch1.delete(d.ref));
            if (commSnap.docs.length > 0) await batch1.commit();

            const likesSnap = await firebaseDb.collection('posts').doc(postId).collection('likes').get();
            const batch2 = firebaseDb.batch();
            likesSnap.docs.forEach(d => batch2.delete(d.ref));
            if (likesSnap.docs.length > 0) await batch2.commit();

            // Delete the post document
            await firebaseDb.collection('posts').doc(postId).delete();
            showToast('Post deleted');
        } catch (e) {
            console.warn('Could not delete post:', e.message);
            showToast('Could not delete post');
            return;
        }
    }

    // Remove the post element from DOM
    const postEl = document.querySelector(`[data-post-id="${postId}"]`);
    if (postEl) {
        postEl.style.transition = 'opacity 0.3s, transform 0.3s';
        postEl.style.opacity = '0';
        postEl.style.transform = 'scale(0.95)';
        setTimeout(() => postEl.remove(), 300);
    }
};

// ==================== SEARCH ====================
let searchDebounceTimer = null;
let lastSearchQuery = '';
let currentSearchResults = [];
let currentSearchPage = 0;
const RESULTS_PER_PAGE = 25;

function initSearch() {
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const versionFilter = document.getElementById('versionFilter');
    
    searchBtn?.addEventListener('click', performSearch);
    searchInput?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            performSearch();
        }
    });
    
    // When user selects a non-base version, trigger on-demand loading of extra data
    versionFilter?.addEventListener('change', () => {
        const v = versionFilter.value;
        if (v && !_bibleAdditionalLoaded) {
            const stats = document.getElementById('stats');
            if (stats) { stats.classList.remove('hidden'); stats.textContent = 'Loading additional versions…'; }
            ensureAllBibleDataLoaded((msg) => {
                if (stats) stats.textContent = msg;
            }).then(() => {
                if (stats) { stats.textContent = 'All versions ready — search now!'; setTimeout(() => stats.classList.add('hidden'), 2000); }
            });
        }
    });
}

function performSearch() {
    const query = document.getElementById('searchInput')?.value.trim();
    if (!query) return;
    
    const loading = document.getElementById('loading');
    const results = document.getElementById('results');
    const stats = document.getElementById('stats');
    const selectedVersion = document.getElementById('versionFilter')?.value;
    
    loading?.classList.remove('hidden');
    if (stats) { stats.classList.remove('hidden'); stats.textContent = 'Searching…'; }
    
    // Determine if we need extended data
    const needsExtraData = selectedVersion && !_bibleAdditionalLoaded;
    const loadPromise = needsExtraData
        ? ensureAllBibleDataLoaded((msg, pct) => {
            if (stats) stats.textContent = msg;
          })
        : ensureBibleDataLoaded();
    
    loadPromise.then(() => {
        const exactMatch = document.getElementById('exactMatch')?.checked || false;
        const selectedBook = document.getElementById('bookFilter')?.value || '';
        const selVersion = document.getElementById('versionFilter')?.value || '';

        // Prefer Web Worker (keeps UI 100 % responsive)
        if (_searchWorker && _searchWorkerReady) {
            _pendingSearchResolve = (workerResults) => {
                currentSearchPage = 0;
                currentSearchResults = workerResults;
                displaySearchResults(currentSearchResults.slice(0, RESULTS_PER_PAGE), query, 0);
                loading?.classList.add('hidden');
            };
            _searchWorker.postMessage({
                type: 'search',
                payload: { query, exactMatch, selectedBook, selectedVersion: selVersion, defaultVersion: DEFAULT_BIBLE_VERSION, maxResults: 500 }
            });
        } else {
            // Fallback: main-thread search with a yield so spinner shows
            setTimeout(() => {
                currentSearchPage = 0;
                currentSearchResults = searchBible(query);
                displaySearchResults(currentSearchResults.slice(0, RESULTS_PER_PAGE), query, 0);
                loading?.classList.add('hidden');
            }, 0);
        }
    });
}

// Main-thread fallback search (used only when Web Worker unavailable)
function searchBible(query) {
    const exactMatch = document.getElementById('exactMatch')?.checked;
    const selectedBook = document.getElementById('bookFilter')?.value;
    const selectedVersion = document.getElementById('versionFilter')?.value;
    const queryLower = query.toLowerCase().trim();
    const searchTerms = queryLower.split(/\s+/).filter(t => t.length >= 1);
    
    let results = [];
    const MAX_RESULTS = 500; // Cap results to prevent memory/UI overload
    
    for (let i = 0; i < allBibleData.length; i++) {
        const verse = allBibleData[i];
        
        if (selectedBook && verse.book !== selectedBook) continue;
        if (selectedVersion && (verse.version || DEFAULT_BIBLE_VERSION) !== selectedVersion) continue;
        
        const textLower = verse.text.toLowerCase();
        let score = 0;
        let matches = false;
        
        if (exactMatch) {
            if (textLower.includes(queryLower)) {
                matches = true;
                score = 100;
            }
        } else {
            if (textLower.includes(queryLower)) {
                matches = true;
                score = 200;
            } else {
                let matchedTerms = searchTerms.filter(t => textLower.includes(t)).length;
                if (matchedTerms > 0) {
                    matches = true;
                    score = (matchedTerms / searchTerms.length) * 100;
                }
            }
        }
        
        if (matches) {
            results.push({ ...verse, score });
            if (results.length >= MAX_RESULTS) break; // Stop early once we have enough
        }
    }
    
    return results.sort((a, b) => b.score - a.score);
}

function displaySearchResults(results, query, pageNum = 0) {
    const container = document.getElementById('results');
    const stats = document.getElementById('stats');
    
    if (!container) return;
    
    if (currentSearchResults.length === 0) {
        container.innerHTML = '<div class="no-results"><h3>No verses found</h3><p>Try different keywords</p></div>';
        stats?.classList.add('hidden');
        return;
    }
    
    // Create HTML for current page results
    const resultsHtml = results.map((verse, i) => `
        <div class="verse-card" style="animation-delay: ${i * 0.02}s">
            <div class="verse-header">
                <div class="verse-reference">
                    ${verse.book} ${verse.chapter}:${verse.verse}
                    <span class="version-badge">${verse.version || DEFAULT_BIBLE_VERSION}</span>
                </div>
                <div class="verse-actions-inline">
                    <button class="action-btn-small" onclick="openVerseAction('${verse.book}', ${verse.chapter}, ${verse.verse}, '${verse.version || DEFAULT_BIBLE_VERSION}')">💾</button>
                    <button class="action-btn-small" onclick="copyVerse('${verse.book} ${verse.chapter}:${verse.verse}', \`${verse.text.replace(/`/g, "'")}\`)">📋</button>
                </div>
            </div>
            <div class="verse-text">${highlightTerms(verse.text, query)}</div>
        </div>
    `).join('');
    
    // Add pagination controls
    const totalPages = Math.ceil(currentSearchResults.length / RESULTS_PER_PAGE);
    let paginationHtml = '';
    
    if (totalPages > 1) {
        paginationHtml = '<div class="pagination">';
        if (pageNum > 0) {
            paginationHtml += `<button onclick="loadSearchPage(${pageNum - 1})">← Previous</button>`;
        }
        paginationHtml += `<span class="page-info">Page ${pageNum + 1} of ${totalPages}</span>`;
        if (pageNum < totalPages - 1) {
            paginationHtml += `<button onclick="loadSearchPage(${pageNum + 1})">Next →</button>`;
        }
        paginationHtml += '</div>';
    }
    
    container.innerHTML = resultsHtml + paginationHtml;
    
    if (stats) {
        const shown = Math.min((pageNum + 1) * RESULTS_PER_PAGE, currentSearchResults.length);
        stats.textContent = `Found ${currentSearchResults.length} verses (showing ${(pageNum * RESULTS_PER_PAGE) + 1}-${shown})`;
        stats.classList.remove('hidden');
    }
}

function loadSearchPage(pageNum) {
    currentSearchPage = pageNum;
    const startIdx = pageNum * RESULTS_PER_PAGE;
    const endIdx = startIdx + RESULTS_PER_PAGE;
    const pageResults = currentSearchResults.slice(startIdx, endIdx);
    const query = document.getElementById('searchInput')?.value || '';
    
    // Scroll to results
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
    
    displaySearchResults(pageResults, query, pageNum);
}

function highlightTerms(text, query) {
    const terms = query.toLowerCase().split(/\s+/).filter(t => t.length >= 1);
    let highlighted = text;
    
    terms.forEach(term => {
        const regex = new RegExp(`(${escapeRegex(term)})`, 'gi');
        highlighted = highlighted.replace(regex, '<span class="highlight">$1</span>');
    });
    
    return highlighted;
}

function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ==================== READER ====================
function initReader() {
    const readerVersion = document.getElementById('readerVersion');
    const readerBook = document.getElementById('readerBook');
    const readerChapter = document.getElementById('readerChapter');
    const compareMode = document.getElementById('compareMode');
    const addCompareBtn = document.getElementById('addCompareBtn');
    
    let compareVersionsList = [];
    const MAX_COMPARE = 10;
    
    const bookOrder = [
        'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy',
        'Joshua', 'Judges', 'Ruth', '1 Samuel', '2 Samuel',
        '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles',
        'Ezra', 'Nehemiah', 'Esther', 'Job', 'Psalms', 'Proverbs',
        'Ecclesiastes', 'Song of Solomon', 'Isaiah', 'Jeremiah',
        'Lamentations', 'Ezekiel', 'Daniel', 'Hosea', 'Joel', 'Amos',
        'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk', 'Zephaniah',
        'Haggai', 'Zechariah', 'Malachi',
        'Matthew', 'Mark', 'Luke', 'John', 'Acts',
        'Romans', '1 Corinthians', '2 Corinthians', 'Galatians',
        'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians',
        '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus', 'Philemon',
        'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John',
        '3 John', 'Jude', 'Revelation'
    ];
    
    function getBooksForVersion(version) {
        // Use index map for O(1) lookup instead of scanning all 2.5M verses
        const verMap = _bibleIndex.get(version);
        if (verMap) {
            const books = [...verMap.keys()];
            return books.sort((a, b) => {
                const aIdx = bookOrder.indexOf(a);
                const bIdx = bookOrder.indexOf(b);
                if (aIdx === -1 && bIdx === -1) return a.localeCompare(b);
                if (aIdx === -1) return 1;
                if (bIdx === -1) return -1;
                return aIdx - bIdx;
            });
        }
        // Fallback: linear scan (only while index is still building)
        const books = new Set();
        allBibleData.forEach(v => {
            if ((v.version || DEFAULT_BIBLE_VERSION) === version) books.add(v.book);
        });
        return [...books].sort((a, b) => {
            const aIdx = bookOrder.indexOf(a);
            const bIdx = bookOrder.indexOf(b);
            if (aIdx === -1 && bIdx === -1) return a.localeCompare(b);
            if (aIdx === -1) return 1;
            if (bIdx === -1) return -1;
            return aIdx - bIdx;
        });
    }
    
    function getChaptersForBook(version, book) {
        // Use index map for instant lookup
        const verMap = _bibleIndex.get(version);
        if (verMap) {
            const bookMap = verMap.get(book);
            if (bookMap) return [...bookMap.keys()].sort((a, b) => a - b);
            return [];
        }
        // Fallback
        const chapters = new Set();
        allBibleData.forEach(v => {
            if ((v.version || DEFAULT_BIBLE_VERSION) === version && v.book === book) {
                chapters.add(v.chapter);
            }
        });
        return [...chapters].sort((a, b) => a - b);
    }
    
    function getVersesForChapter(version, book, chapter) {
        // Use index map — returns pre-sorted array
        const verMap = _bibleIndex.get(version);
        if (verMap) {
            const bookMap = verMap.get(book);
            if (bookMap) return bookMap.get(chapter) || [];
            return [];
        }
        // Fallback
        return allBibleData
            .filter(v => (v.version || DEFAULT_BIBLE_VERSION) === version && v.book === book && v.chapter === chapter)
            .sort((a, b) => a.verse - b.verse);
    }
    
    function populateBooks() {
        const version = readerVersion?.value;
        if (!version) {
            // No version selected — show placeholder state
            if (readerBook) {
                readerBook.innerHTML = '<option value="">Select Book...</option>';
            }
            if (readerChapter) {
                readerChapter.innerHTML = '<option value="">Chapter...</option>';
            }
            const content = document.getElementById('reader-content');
            if (content) content.innerHTML = '<p class="reader-placeholder">Select a version to begin reading God\'s Word</p>';
            return;
        }
        const books = getBooksForVersion(version);
        
        if (readerBook) {
            readerBook.innerHTML = '<option value="">Select Book...</option>' +
                books.map(b => `<option value="${b}">${b}</option>`).join('');
        }
        if (readerChapter) {
            readerChapter.innerHTML = '<option value="">Chapter...</option>';
        }
    }
    
    function populateChapters() {
        const version = readerVersion?.value;
        const book = readerBook?.value;
        
        if (!book) return;
        
        const chapters = getChaptersForBook(version, book);
        if (readerChapter) {
            readerChapter.innerHTML = '<option value="">Chapter...</option>' +
                chapters.map(c => `<option value="${c}">Chapter ${c}</option>`).join('');
        }
    }
    
    function displayChapter() {
        const version = readerVersion?.value;
        const book = readerBook?.value;
        const chapter = parseInt(readerChapter?.value);
        const content = document.getElementById('reader-content');
        const currentReading = document.getElementById('currentReading');
        
        if (!book || !chapter || !content) {
            if (content) content.innerHTML = '<p class="reader-placeholder">Select a book and chapter</p>';
            return;
        }
        
        // Check if this is an international version that hasn't loaded yet
        const isInternationalVersion = version && !_bibleInternationalLoaded && 
                                      ['Swahili', 'French', 'Spanish', 'German', 'Italian', 'Portuguese', 'Russian', 'Chinese'].some(lang => version.includes(lang));
        
        if (isInternationalVersion && !_bibleAdditionalLoaded) {
            content.innerHTML = '<p class="reader-placeholder" style="color:#4facfe;"><i class="fas fa-spinner fa-spin"></i> Loading ' + version + '...</p>';
            // Force load all data
            ensureAllBibleDataLoaded(() => {}).then(() => {
                displayChapter(); // Retry after loading
            });
            return;
        }
        
        const verses = getVersesForChapter(version, book, chapter);
        
        if (verses.length === 0) {
            // If no verses and international versions aren't loaded yet, show loading message
            if (!_bibleInternationalLoaded) {
                content.innerHTML = '<p class="reader-placeholder" style="color:#4facfe;"><i class="fas fa-spinner fa-spin"></i> Loading ' + version + '...</p>';
                ensureAllBibleDataLoaded(() => {}).then(() => {
                    displayChapter(); // Retry after loading
                });
            } else {
                content.innerHTML = '<p class="reader-placeholder">No verses found for ' + version + '</p>';
            }
            return;
        }
        
        let html = `<h2 class="chapter-title">${book} ${chapter}</h2>`;
        
        if (compareMode?.checked && compareVersionsList.length > 0) {
            const allVersionsToShow = [version, ...compareVersionsList];
            html += '<div class="multi-compare-container">';
            
            allVersionsToShow.forEach((ver, idx) => {
                const verseData = getVersesForChapter(ver, book, chapter);
                html += `<div class="compare-column ${idx === 0 ? 'primary-column' : ''}">`;
                html += `<h3 class="version-header">${ver}</h3>`;
                
                if (verseData.length > 0) {
                    verseData.forEach(v => {
                        const highlightClass = highlightedVerses[`${v.book}-${v.chapter}-${v.verse}-${ver}`] || '';
                        html += `<p class="verse ${highlightClass}" onclick="openVerseAction('${v.book}', ${v.chapter}, ${v.verse}, '${ver}')">
                            <sup class="verse-num">${v.verse}</sup> ${v.text}
                        </p>`;
                    });
                } else {
                    html += '<p class="reader-placeholder">Not available</p>';
                }
                html += '</div>';
            });
            
            html += '</div>';
        } else {
            html += '<div class="verses-container">';
            verses.forEach(v => {
                const highlightClass = highlightedVerses[`${v.book}-${v.chapter}-${v.verse}-${version}`] || '';
                html += `<p class="verse ${highlightClass}" onclick="openVerseAction('${v.book}', ${v.chapter}, ${v.verse}, '${version}')">
                    <sup class="verse-num">${v.verse}</sup> ${v.text}
                </p>`;
            });
            html += '</div>';
        }
        
        content.innerHTML = html;
        if (currentReading) currentReading.textContent = `${book} ${chapter}`;
        
        // Save reading progress
        saveReadingProgress(book, chapter);
    }
    
    function updateCompareUI() {
        const container = document.getElementById('compareVersions');
        const countEl = document.getElementById('compareCount');
        
        if (container) {
            container.innerHTML = compareVersionsList.map((ver, idx) => `
                <div class="compare-version-item">
                    <select class="compare-select" onchange="updateCompareVersion(${idx}, this.value)">
                        ${allVersions.map(v => `<option value="${v}" ${v === ver ? 'selected' : ''}>${v}</option>`).join('')}
                    </select>
                    <button class="remove-compare-btn" onclick="removeCompareVersion(${idx})">×</button>
                </div>
            `).join('');
        }
        
        if (countEl) {
            countEl.textContent = compareVersionsList.length > 0 ? `(${compareVersionsList.length}/${MAX_COMPARE})` : '';
        const content = document.getElementById('reader-content');
        
        if (version && !_bibleInternationalLoaded) {
            // Show loading message immediately
            if (content) {
                content.innerHTML = '<p class="reader-placeholder" style="color:#4facfe;"><i class="fas fa-spinner fa-spin"></i> Loading ' + version + ' version...</p>';
            }
            
            // Force load all Bible data
            ensureAllBibleDataLoaded((msg) => {
                if (content) {
                    content.innerHTML = `<p class="reader-placeholder" style="color:#4facfe;"><i class="fas fa-spinner fa-spin"></i> ${msg}</p>`;
                }
            }).then(() => {
                populateBooks();
                displayChapter(); // Show verses after load completes
            }).catch(err => {
                console.error('Failed to load all versions:', err);
                if (content) {
                    content.innerHTML = '<p class="reader-placeholder" style="color:#ff6b6b;"><i class="fas fa-exclamation-circle"></i> Error loading ' + version + '</p>';
                }
            });
    
    window.updateCompareVersion = (idx, value) => {
        compareVersionsList[idx] = value;
        displayChapter();
    };
    
    window.removeCompareVersion = (idx) => {
        compareVersionsList.splice(idx, 1);
        updateCompareUI();
        displayChapter();
    };
    
    // Event listeners — load extra data on-demand when user picks a version not yet loaded
    readerVersion?.addEventListener('change', () => {
        const version = readerVersion.value;
        if (version && !_bibleAdditionalLoaded) {
            const content = document.getElementById('reader-content');
            if (content) content.innerHTML = '<p class="reader-placeholder">Loading additional versions…</p>';
            ensureAllBibleDataLoaded((msg) => {
                if (content) content.innerHTML = `<p class="reader-placeholder">${msg}</p>`;
            }).then(() => populateBooks());
        } else {
            populateBooks();
        }
    });
    readerBook?.addEventListener('change', () => {
        populateChapters();
        if (readerBook.value) {
            const chapters = getChaptersForBook(readerVersion.value, readerBook.value);
            if (chapters.length > 0) {
                readerChapter.value = chapters[0];
                displayChapter();
            }
        }
    });
    readerChapter?.addEventListener('change', displayChapter);
    
    compareMode?.addEventListener('change', () => {
        addCompareBtn.disabled = !compareMode.checked;
        if (compareMode.checked && compareVersionsList.length === 0) {
            const currentVersion = readerVersion.value;
            const otherVersion = allVersions.find(v => v !== currentVersion) || allVersions[0];
            compareVersionsList.push(otherVersion);
            updateCompareUI();
        }
        displayChapter();
    });
    
    addCompareBtn?.addEventListener('click', () => {
        if (compareVersionsList.length < MAX_COMPARE) {
            const currentVersion = readerVersion.value;
            const otherVersion = allVersions.find(v => v !== currentVersion && !compareVersionsList.includes(v)) || allVersions[0];
            compareVersionsList.push(otherVersion);
            updateCompareUI();
            displayChapter();
        }
    });
    
    // Navigation
    document.getElementById('prevChapter')?.addEventListener('click', () => navigateChapter(-1));
    document.getElementById('nextChapter')?.addEventListener('click', () => navigateChapter(1));
    
    function navigateChapter(direction) {
        const version = readerVersion?.value;
        const book = readerBook?.value;
        const chapter = parseInt(readerChapter?.value);
        
        if (!book || !chapter) return;
        
        const chapters = getChaptersForBook(version, book);
        const currentIdx = chapters.indexOf(chapter);
        
        if (direction === 1 && currentIdx < chapters.length - 1) {
            readerChapter.value = chapters[currentIdx + 1];
            displayChapter();
        } else if (direction === -1 && currentIdx > 0) {
            readerChapter.value = chapters[currentIdx - 1];
            displayChapter();
        }
    }
    
    // Initialize
    populateBooks();
}

function saveReadingProgress(book, chapter) {
    readingProgress[book] = chapter;
    saveUserData({ readingProgress });
}

// ==================== VERSE ACTIONS ====================
function initVerseActions() {
    const modal = document.getElementById('verseActionModal');
    const closeBtn = document.getElementById('closeVerseAction');
    const saveBtn = document.getElementById('saveVerseBtn');
    const shareBtn = document.getElementById('shareVerseBtn');
    
    closeBtn?.addEventListener('click', () => modal?.classList.add('hidden'));
    
    // Color buttons
    document.querySelectorAll('.color-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedHighlightColor = btn.dataset.color;
        });
    });
    
    saveBtn?.addEventListener('click', saveSelectedVerse);
    shareBtn?.addEventListener('click', shareSelectedVerse);
}

window.openVerseAction = function(book, chapter, verse, version) {
    const modal = document.getElementById('verseActionModal');
    const preview = document.getElementById('versePreview');
    
    const verseData = allBibleData.find(v => 
        v.book === book && v.chapter === chapter && v.verse === verse && (v.version || DEFAULT_BIBLE_VERSION) === version
    );
    
    if (!verseData || !modal) return;
    
    selectedVerse = { book, chapter, verse, version, text: verseData.text };
    
    if (preview) {
        preview.innerHTML = `<strong>${book} ${chapter}:${verse}</strong> (${version})<br>"${verseData.text}"`;
    }
    
    // Check if already saved/highlighted
    const key = `${book}-${chapter}-${verse}-${version}`;
    const existingHighlight = highlightedVerses[key];
    
    document.querySelectorAll('.color-btn').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.color === (existingHighlight || 'none'));
    });
    selectedHighlightColor = existingHighlight || 'none';
    
    modal.classList.remove('hidden');
};

function saveSelectedVerse() {
    if (!selectedVerse) return;
    
    const note = document.getElementById('verseNote')?.value || '';
    const key = `${selectedVerse.book}-${selectedVerse.chapter}-${selectedVerse.verse}-${selectedVerse.version}`;
    
    // Save verse
    const savedVerse = {
        ...selectedVerse,
        note,
        highlightColor: selectedHighlightColor,
        savedAt: new Date().toISOString()
    };
    
    // Remove if exists, then add
    savedVerses = savedVerses.filter(v => 
        !(v.book === selectedVerse.book && v.chapter === selectedVerse.chapter && 
          v.verse === selectedVerse.verse && v.version === selectedVerse.version)
    );
    savedVerses.push(savedVerse);
    
    // Update highlight
    if (selectedHighlightColor !== 'none') {
        highlightedVerses[key] = `highlight-${selectedHighlightColor}`;
    } else {
        delete highlightedVerses[key];
    }
    
    saveUserData({ savedVerses, highlightedVerses });
    
    document.getElementById('verseActionModal')?.classList.add('hidden');
    document.getElementById('verseNote').value = '';
    
    rbAlert('Verse saved!', { type: 'success' });
}

function shareSelectedVerse() {
    if (!selectedVerse) return;
    const text = `"${selectedVerse.text}" - ${selectedVerse.book} ${selectedVerse.chapter}:${selectedVerse.verse} (${selectedVerse.version})`;
    shareContent(text, `${selectedVerse.book} ${selectedVerse.chapter}:${selectedVerse.verse}`);
}

window.copyVerse = function(reference, text) {
    const fullText = `${reference} - "${text}"`;
    shareContent(fullText, reference);
};

// ==================== SAVED VERSES ====================
function loadSavedVerses() {
    const container = document.getElementById('savedVersesList');
    if (!container) return;
    
    // Update stats
    const totalEl = document.getElementById('savedTotalCount');
    const hlEl = document.getElementById('savedHighlightCount');
    const noteEl = document.getElementById('savedNoteCount');
    if (totalEl) totalEl.textContent = savedVerses.length;
    if (hlEl) hlEl.textContent = savedVerses.filter(v => v.highlightColor && v.highlightColor !== 'none').length;
    if (noteEl) noteEl.textContent = savedVerses.filter(v => v.note).length;
    
    if (savedVerses.length === 0) {
        container.innerHTML = '<p class="empty-state"><i class="far fa-bookmark" style="font-size:2rem;display:block;margin-bottom:12px;color:#1d9bf0;"></i>No saved verses yet<br><span style="font-size:0.85rem;color:#a0aab4;">Tap on verses while reading to save them!</span></p>';
        return;
    }
    
    // Sort verses
    const sortSelect = document.getElementById('savedSortSelect');
    let sorted = [...savedVerses];
    if (sortSelect) {
        const sortVal = sortSelect.value;
        if (sortVal === 'newest') sorted.reverse();
        else if (sortVal === 'book') sorted.sort((a, b) => (a.book || '').localeCompare(b.book || ''));
    }
    
    container.innerHTML = sorted.map(v => {
        const hlClass = v.highlightColor && v.highlightColor !== 'none' ? 'highlight-' + v.highlightColor : '';
        const savedDate = v.savedAt ? new Date(v.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        const escapedText = (v.text || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const refStr = `${v.book} ${v.chapter}:${v.verse}`;
        return `
        <div class="saved-verse-card ${hlClass}" data-has-note="${v.note ? 'true' : 'false'}" data-has-highlight="${hlClass ? 'true' : 'false'}">
            <div class="svc-header">
                <span class="svc-ref" onclick="navigateToVerse('${v.book}', ${v.chapter}, ${v.verse})">${refStr}</span>
                <span class="svc-version">${v.version || 'KJV'}</span>
            </div>
            <p class="svc-text">"${v.text}"</p>
            ${v.note ? `<div class="svc-note"><i class="fas fa-sticky-note"></i> ${v.note}</div>` : ''}
            <div class="svc-footer">
                <span class="svc-date">${savedDate}</span>
                <div class="svc-actions">
                    <button class="svc-action-btn copy" title="Copy" onclick="copyVerseText('${refStr} - ${escapedText}')"><i class="fas fa-copy"></i></button>
                    <button class="svc-action-btn share" title="Share" onclick="shareVerse('${refStr}', '${escapedText}')"><i class="fas fa-share"></i></button>
                    <button class="svc-action-btn delete" title="Remove" onclick="deleteVerse('${v.book}', ${v.chapter}, ${v.verse}, '${v.version}')"><i class="fas fa-trash-alt"></i></button>
                </div>
            </div>
        </div>`;
    }).join('');
    
    // Filter buttons
    document.querySelectorAll('.saved-filter .filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.saved-filter .filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            filterSavedVerses(btn.dataset.filter);
        });
    });
    
    // Sort select
    if (sortSelect) {
        sortSelect.onchange = () => loadSavedVerses();
    }
}

window.copyVerseText = function(text) {
    navigator.clipboard.writeText(text).then(() => showToast('Verse copied! 📋')).catch(() => showToast('Could not copy'));
};

window.shareVerse = function(ref, text) {
    const shareText = `${ref} - "${text}"`;
    if (navigator.share) {
        navigator.share({ title: ref, text: shareText }).catch(() => {});
    } else {
        navigator.clipboard.writeText(shareText).then(() => showToast('Verse copied for sharing! 📤'));
    }
};

window.navigateToVerse = function(book, chapter, verse) {
    // Switch to read tab and navigate
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelector('[data-tab="read"]')?.classList.add('active');
    document.getElementById('read-tab')?.classList.add('active');
    
    const versionSelect = document.getElementById('versionSelect');
    const bookSelect = document.getElementById('bookSelect');
    const chapterSelect = document.getElementById('chapterSelect');
    if (bookSelect) bookSelect.value = book;
    if (chapterSelect) {
        populateChapters();
        chapterSelect.value = chapter;
    }
    loadChapter();
};

window.deleteVerse = function(book, chapter, verse, version) {
    savedVerses = savedVerses.filter(v => 
        !(v.book === book && v.chapter === chapter && v.verse === verse && v.version === version)
    );
    
    const key = `${book}-${chapter}-${verse}-${version}`;
    delete highlightedVerses[key];
    
    saveUserData({ savedVerses, highlightedVerses });
    loadSavedVerses();
};

function filterSavedVerses(filter) {
    const cards = document.querySelectorAll('.saved-verse-card');
    cards.forEach(card => {
        if (filter === 'all') {
            card.style.display = 'block';
        } else if (filter === 'highlighted') {
            card.style.display = card.dataset.hasHighlight === 'true' ? 'block' : 'none';
        } else if (filter === 'noted') {
            card.style.display = card.dataset.hasNote === 'true' ? 'block' : 'none';
        }
    });
}

// ==================== STUDY CORNER ====================
function loadStudyContent() {
    const container = document.getElementById('studyVerses');
    if (!container) return;
    
    // Sample study content
    const studyVerses = [
        { book: 'John', chapter: 3, verse: 16, text: 'For God so loved the world...', topic: 'God\'s Love' },
        { book: 'Romans', chapter: 8, verse: 28, text: 'And we know that all things work together for good...', topic: 'God\'s Plan' },
        { book: 'Philippians', chapter: 4, verse: 13, text: 'I can do all things through Christ...', topic: 'Strength' }
    ];
    
    container.innerHTML = studyVerses.map(v => `
        <div class="study-verse-card">
            <span class="study-topic">${v.topic}</span>
            <p class="verse-text">"${v.text}"</p>
            <span class="verse-reference">${v.book} ${v.chapter}:${v.verse}</span>
        </div>
    `).join('');
    
    // Admin controls
    if (isAdmin) {
        document.getElementById('publishAdminPost')?.addEventListener('click', publishAdminPost);
        document.getElementById('addAdminBtn')?.addEventListener('click', addAdmin);
    }
}

async function publishAdminPost() {
    const content = document.getElementById('adminPostContent')?.value;
    const type = document.getElementById('adminPostType')?.value;
    
    if (!content) return;
    
    if (firebaseDb) {
        try {
            await firebaseDb.collection('posts').add({
                type: type || 'admin',
                author: userProfile?.username || 'Admin',
                authorPhoto: userProfile?.photoURL || DEFAULT_PROFILE_PIC,
                authorId: currentUser?.uid || 'demo-user',
                content,
                likeCount: 0,
                commentCount: 0,
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch (e) {
            console.warn('Could not save admin post:', e.message);
        }
    }

    document.getElementById('adminPostContent').value = '';
    showToast('Post published! ✝️');
    loadFeed();
}

async function addAdmin() {
    const username = document.getElementById('addAdminUsername')?.value;
    if (!username) return;
    
    // In a real app, update Firebase
    rbAlert(`${username} added as admin!`, { type: 'success' });
    document.getElementById('addAdminUsername').value = '';
}

// ==================== SOCIAL ====================
function initSocial() {
    document.getElementById('searchUsersBtn')?.addEventListener('click', searchUsers);
    document.getElementById('userSearchInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') searchUsers();
    });
}

function loadSocialContent() {
    searchUsers();
}

function loadStudyContent() {
    // Study tab content is built in index.html — preserve it
    // Just ensure admin controls show for admins
    const adminControls = document.getElementById('adminControls');
    if (adminControls && isAdmin) {
        adminControls.classList.remove('hidden');
        document.getElementById('publishAdminPost')?.addEventListener('click', publishAdminPost);
        document.getElementById('addAdminBtn')?.addEventListener('click', addAdmin);
    }
}

async function searchUsers() {
    const query = document.getElementById('userSearchInput')?.value.toLowerCase() || '';
    const container = document.getElementById('userSearchResults');
    
    if (!container) return;
    
    container.innerHTML = '<p style="text-align:center;padding:20px;color:#a0aab4;"><i class="fas fa-spinner fa-spin"></i> Loading users...</p>';

    let users = [];

    // Always include demo/mock users as fallback
    const demoUsers = [
        { username: 'alvinthroughchrist', displayName: 'Alvin Through Christ', bio: 'Founder of Resurrection Bible', isAdmin: true, photoURL: DEFAULT_PROFILE_PIC },
        { username: 'resurrectionthroughchrist', displayName: 'Resurrection Through Christ', bio: 'Official Resurrection Bible account', isAdmin: true, photoURL: DEFAULT_PROFILE_PIC },
        { username: 'faithfulthroughchrist', displayName: 'Walking by Faith', bio: 'Walking by faith', isAdmin: false, photoURL: DEFAULT_PROFILE_PIC },
        { username: 'gracethroughchrist', displayName: 'Saved by Grace', bio: 'Saved by grace', isAdmin: false, photoURL: DEFAULT_PROFILE_PIC }
    ];

    // Query Firestore for real users
    if (firebaseDb) {
        try {
            let snap;
            if (query && query.length >= 2) {
                snap = await firebaseDb.collection('users')
                    .where('username', '>=', query)
                    .where('username', '<=', query + '\uf8ff')
                    .limit(20).get();
            } else {
                snap = await firebaseDb.collection('users')
                    .orderBy('username')
                    .limit(20).get();
            }
            snap.docs.forEach(doc => {
                const d = doc.data();
                if (d.username && d.username !== userProfile?.username) {
                    users.push({
                        username: d.username,
                        displayName: d.displayName || d.username,
                        bio: d.bio || '',
                        isAdmin: d.isAdmin || false,
                        photoURL: d.photoURL || DEFAULT_PROFILE_PIC,
                        streak: d.streak?.count || 0
                    });
                }
            });
        } catch(e) {
            console.warn('User search error:', e.message);
        }
    }

    // Merge demo users if not already present
    demoUsers.forEach(du => {
        if (!users.find(u => u.username === du.username) && du.username !== userProfile?.username) {
            users.push(du);
        }
    });

    // Filter by query
    const filtered = query ? users.filter(u =>
        u.username.includes(query) || (u.displayName || '').toLowerCase().includes(query) || (u.bio || '').toLowerCase().includes(query)
    ) : users;
    
    container.innerHTML = filtered.map(u => `
        <div class="user-card">
            <img src="${u.photoURL || DEFAULT_PROFILE_PIC}" class="user-avatar" data-avatar-user="${u.username}" onerror="this.src='${DEFAULT_PROFILE_PIC}'">
            <div class="user-info">
                <strong>${escapeHtml(u.displayName || u.username)}</strong>
                ${u.isAdmin ? '<span class="admin-badge">Admin</span>' : ''}
                ${u.streak > 0 ? `<span class="mandatory-badge">🔥 ${u.streak} days</span>` : ''}
                <p>${escapeHtml(u.bio || '')}</p>
            </div>
            <button class="view-profile-btn" onclick="openUserProfile('${u.username}')"><i class="fas fa-eye"></i> View</button>
        </div>
    `).join('') || '<p class="empty-state">No users found</p>';

    // Load actual avatars
    container.querySelectorAll('[data-avatar-user]').forEach(img => {
        loadAvatarAsync(img, img.dataset.avatarUser);
    });
}

function loadFollowingList() {
    const container = document.getElementById('followingList');
    if (!container) return;
    
    const following = userProfile?.following || MANDATORY_FOLLOWS;
    
    container.innerHTML = following.map(u => `
        <div class="user-card">
            <img src="${DEFAULT_PROFILE_PIC}" class="user-avatar" data-avatar-user="${u}">
            <div class="user-info">
                <strong>${u}</strong>
                ${MANDATORY_FOLLOWS.includes(u) ? '<span class="mandatory-badge">Official</span>' : ''}
            </div>
            ${!MANDATORY_FOLLOWS.includes(u) ? `<button class="unfollow-btn" onclick="unfollowUser('${u}')">Unfollow</button>` : ''}
        </div>
    `).join('') || '<p class="empty-state">Not following anyone</p>';

    // Load actual avatars
    container.querySelectorAll('[data-avatar-user]').forEach(img => {
        loadAvatarAsync(img, img.dataset.avatarUser);
    });
}

function loadFollowersList() {
    const container = document.getElementById('followersList');
    if (!container) return;
    
    const followers = userProfile?.followers || [];
    
    container.innerHTML = followers.map(u => `
        <div class="user-card">
            <img src="${DEFAULT_PROFILE_PIC}" class="user-avatar" data-avatar-user="${u}">
            <div class="user-info"><strong>${u}</strong></div>
            ${MANDATORY_FOLLOWS.includes(userProfile?.username) ? '' : `<button class="remove-follower-btn" onclick="removeFollower('${u}')">Remove</button>`}
        </div>
    `).join('') || '<p class="empty-state">No followers yet</p>';

    // Load actual avatars
    container.querySelectorAll('[data-avatar-user]').forEach(img => {
        loadAvatarAsync(img, img.dataset.avatarUser);
    });
}

window.openUserProfile = function(username) {
    // Delegate to the full X/Instagram-style profile in feed-enhancements.js
    if (typeof openUserProfileFromUsername === 'function') {
        openUserProfileFromUsername(username);
    } else if (typeof window.openUserProfileFromUsername === 'function') {
        window.openUserProfileFromUsername(username);
    }
};

window.toggleFollow = async function(username) {
    if (MANDATORY_FOLLOWS.includes(username)) {
        rbAlert('This account cannot be unfollowed.', { type: 'warning' });
        return;
    }
    
    const following = userProfile?.following || [];
    const isFollowing = following.includes(username);
    
    if (isFollowing) {
        userProfile.following = following.filter(u => u !== username);
    } else {
        userProfile.following = [...following, username];
    }
    
    saveUserData({ following: userProfile.following });
    
    const followBtn = document.getElementById('followBtn');
    if (followBtn) followBtn.textContent = isFollowing ? 'Follow' : 'Following';
};

window.unfollowUser = function(username) {
    if (MANDATORY_FOLLOWS.includes(username)) {
        rbAlert('This account cannot be unfollowed.', { type: 'warning' });
        return;
    }
    
    toggleFollow(username);
    loadFollowingList();
};

window.removeFollower = function(username) {
    if (!userProfile) return;
    // Prevent removing followers from mandatory (admin) accounts
    if (MANDATORY_FOLLOWS.includes(userProfile?.username)) {
        showToast ? showToast('Official accounts cannot remove followers') : rbAlert('Official accounts cannot remove followers');
        return;
    }
    userProfile.followers = (userProfile.followers || []).filter(u => u !== username);
    saveUserData({ followers: userProfile.followers });
    loadFollowersList();
};

function blockUser(username) {
    if (!userProfile) return;
    
    if (MANDATORY_FOLLOWS.includes(username)) {
        rbAlert('This account cannot be blocked.', { type: 'warning' });
        return;
    }
    
    blockedUsers.push(username);
    saveUserData({ blockedUsers });
    rbAlert(`${username} has been blocked.`, { type: 'success' });
    document.getElementById('profileModal')?.classList.add('hidden');
}

async function reportUser(username) {
    if (MANDATORY_FOLLOWS.includes(username)) {
        rbAlert('This account cannot be reported.', { type: 'warning' });
        return;
    }
    
    const reason = await rbPrompt('Please provide a reason for reporting this user:');
    if (reason && reason.trim()) {
        // In a real app, save report to Firebase
        console.log(`Report submitted for ${username}: ${reason}`);
        rbAlert(`Thank you for your report. Our team will review ${username}'s account.`, { type: 'success' });
        document.getElementById('profileModal')?.classList.add('hidden');
    }
}

// Like post functionality — delegates to universal toggleLike
window.likePost = function(postId) {
    const likeBtn = document.querySelector(`[data-like-btn="${postId}"]`);
    const likeCount = document.querySelector(`[data-like-count="${postId}"]`);
    if (likeBtn && likeCount) {
        toggleLike(postId, likeBtn, likeCount);
    }
}

// ==================== MESSAGES ====================
function initModals() {
    console.log('✓ Initializing modals and modal buttons');
    
    // Profile dropdown & viewProfileLink handlers are in initFeedEnhancements()
    
    // Streak modal — open listener is in initAllButtons(), avoid double-bind
    
    document.getElementById('closeStreak')?.addEventListener('click', () => {
        document.getElementById('streakModal')?.classList.add('hidden');
    });
    
    document.getElementById('continueReadingBtn')?.addEventListener('click', () => {
        window.continueReading?.();
    });
    
    // Journey modal
    document.getElementById('journeyBtn')?.addEventListener('click', () => {
        console.log('Opening journey modal');
        document.getElementById('journeyModal')?.classList.remove('hidden');
    });
    
    document.getElementById('closeJourney')?.addEventListener('click', () => {
        document.getElementById('journeyModal')?.classList.add('hidden');
    });
    
    // Messages modal — handled by initInbox() in feed-enhancements.js
    // (keeping listeners removed to avoid double-binding)
    
    // Profile close button
    document.getElementById('closeProfile')?.addEventListener('click', () => {
        document.getElementById('profileModal')?.classList.add('hidden');
    });
    
    // Messages modal
    document.getElementById('closeMessages')?.addEventListener('click', () => {
        document.getElementById('messagesModal')?.classList.add('hidden');
    });
    
    // Profile action buttons are now created dynamically in showProfileModal()
    
    // Close modals on outside click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });
    });
    
    console.log('✓ All modal button handlers initialized');
}

// ==================== STREAK MODAL - FUTURISTIC ====================
function openStreakModal() {
    const modal = document.getElementById('streakModal');
    if (!modal) return;
    
    // Show modal
    modal.classList.remove('hidden');
    
    // Populate streak data
    populateStreakData();
    
    // Generate calendar heatmap
    generateStreakCalendar();
    
    // Set SVG gradient
    addSVGGradient();
}

function populateStreakData() {
    // Get streak data from global streak object
    const currentStreak = streak.count || 0;
    const bestStreak = Math.max(currentStreak, localStorage.getItem('bestStreak') || 0);
    const weeksStreak = Math.floor(currentStreak / 7);
    const daysThisYear = parseInt(localStorage.getItem('daysThisYear') || currentStreak, 10);
    
    // Update values in the DOM
    const currentStreakValue = document.getElementById('currentStreakValue');
    const bestStreakValue = document.getElementById('bestStreakValue');
    const weekStreakValue = document.getElementById('weekStreak');
    const yearDaysValue = document.getElementById('yearDays');
    
    if (currentStreakValue) currentStreakValue.textContent = currentStreak;
    if (bestStreakValue) bestStreakValue.textContent = bestStreak;
    if (weekStreakValue) weekStreakValue.textContent = weeksStreak;
    if (yearDaysValue) yearDaysValue.textContent = daysThisYear;
    
    // Update progress rings
    updateProgressRings(currentStreak, bestStreak);
    
    // Update motivation message
    updateMotivationMessage(currentStreak);
    
    // Save best streak to localStorage
    if (currentStreak > (localStorage.getItem('bestStreak') || 0)) {
        localStorage.setItem('bestStreak', currentStreak);
    }
}

function updateProgressRings(current, best) {
    const currentRing = document.getElementById('currentStreakRing');
    const bestRing = document.getElementById('bestStreakRing');
    
    if (currentRing) {
        const circumference = 2 * Math.PI * 90; // 90 is the radius
        const offset = circumference - (current / 100) * circumference;
        currentRing.style.strokeDasharray = circumference;
        currentRing.style.strokeDashoffset = offset;
    }
    
    if (bestRing) {
        const circumference = 2 * Math.PI * 90;
        const offset = circumference - (Math.min(best / 100, 1)) * circumference;
        bestRing.style.strokeDasharray = circumference;
        bestRing.style.strokeDashoffset = offset;
    }
}

function updateMotivationMessage(streak) {
    const motivationText = document.getElementById('motivationText');
    if (!motivationText) return;
    
    let message = '';
    if (streak === 0) {
        message = '🌅 Start your first reading today to build your streak!';
    } else if (streak < 7) {
        message = `🔥 ${streak} day${streak > 1 ? 's' : ''} strong! Keep it up to reach your first week!`;
    } else if (streak < 30) {
        message = `⚡ Amazing! ${streak} days of consistency! You\'re developing a powerful habit.`;
    } else if (streak < 100) {
        message = `🌟 Incredible! ${streak} days! You\'re a dedicated spiritual warrior.`;
    } else {
        message = `👑 Legendary! ${streak} days! You are unstoppable in your spiritual journey!`;
    }
    
    motivationText.textContent = message;
}

function generateStreakCalendar() {
    const calendarContainer = document.getElementById('streakCalendar');
    if (!calendarContainer) return;
    
    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay = new Date(currentYear, currentMonth + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();
    const monthName = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    
    // Update calendar title with month name
    const titleEl = calendarContainer.parentElement?.querySelector('.calendar-title');
    if (titleEl) titleEl.textContent = monthName;
    
    let html = '';
    
    // Day-of-week headers
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (const label of dayLabels) {
        html += `<div class="calendar-day-header">${label}</div>`;
    }
    
    // Empty cells for days before the first day of month
    for (let i = 0; i < startingDayOfWeek; i++) {
        html += '<div class="calendar-day calendar-day-empty"></div>';
    }
    
    // Days of the month
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(currentYear, currentMonth, day);
        const dateStr = date.toDateString();
        const isToday = dateStr === new Date().toDateString();
        const isPast = date < new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const isRead = isPast && Math.random() > 0.4; // Simulate read days (placeholder)
        
        let className = 'calendar-day';
        if (isToday) className += ' active';
        else if (isRead) className += ' medium';
        else if (isPast) className += ' low';
        
        html += `<div class="${className}" title="${dateStr}" data-date="${day}"><span class="calendar-day-num">${day}</span></div>`;
    }
    
    calendarContainer.innerHTML = html;
}

function addSVGGradient() {
    // Check if SVG already has gradient
    if (document.getElementById('ringGradient')) return;
    
    // Create SVG namespace
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const svgs = document.querySelectorAll('.streak-modal-futuristic .ring');
    
    svgs.forEach(svg => {
        if (svg.querySelector('defs')) return;
        
        const defs = document.createElementNS(svgNamespace, 'defs');
        const gradient = document.createElementNS(svgNamespace, 'linearGradient');
        gradient.setAttribute('id', 'ringGradient');
        gradient.setAttribute('x1', '0%');
        gradient.setAttribute('y1', '0%');
        gradient.setAttribute('x2', '100%');
        gradient.setAttribute('y2', '100%');
        
        const stop1 = document.createElementNS(svgNamespace, 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', '#ff6b6b');
        
        const stop2 = document.createElementNS(svgNamespace, 'stop');
        stop2.setAttribute('offset', '100%');
        stop2.setAttribute('stop-color', '#ffa500');
        
        gradient.appendChild(stop1);
        gradient.appendChild(stop2);
        defs.appendChild(gradient);
        svg.insertBefore(defs, svg.firstChild);
    });
}

window.continueReading = function() {
    const modal = document.getElementById('streakModal');
    if (modal) modal.classList.add('hidden');
    
    // Switch to reader tab
    const readerTab = document.querySelector('[data-tab="reader"]');
    if (readerTab) readerTab.click();
};

// ==================== MESSAGING (Gmail-style inbox in feed-enhancements.js) ====================
// These are stubs — the real implementations are in feed-enhancements.js
function loadConversations() {
    // Handled by loadInboxConversations() in feed-enhancements.js
}

// ==================== SETTINGS (Enhanced settings in feed-enhancements.js) ====================
function initSettings() {
    console.log('✓ Settings initialization complete (full handlers in feed-enhancements.js)');
}

// Stubs — overridden by feed-enhancements.js
function openSettings() {
    document.getElementById('settingsModal')?.classList.remove('hidden');
}

async function handleProfilePicChange(e) {}

async function saveSettings() {
    document.getElementById('settingsModal')?.classList.add('hidden');
}

window.unblockUser = function(username) {
    blockedUsers = blockedUsers.filter(u => u !== username);
    saveUserData({ blockedUsers });
};

// ==================== STUDY TOOLS ====================
window.launchStudyTool = function(toolId) {
    const toolDescriptions = {
        'verse-by-verse': 'Deep verse-by-verse commentary and analysis',
        'cross-references': 'Explore cross-references and related passages',
        'word-study': 'Study original Hebrew & Greek word meanings',
        'commentary': 'Read trusted Bible commentaries',
        'parallel-compare': 'Compare verses across multiple translations',
        'timeline': 'Explore biblical events on an interactive timeline',
        'maps': 'View Bible lands and journey maps',
        'context-explorer': 'Understand historical and cultural context',
        'journal': 'Write and organize your spiritual journal entries',
        'prayer-diary': 'Track your prayers and answered prayers',
        'sermon-notes': 'Take structured sermon and study notes',
        'gratitude': 'Record things you are grateful for',
        'promises-book': 'Collect and meditate on God\'s promises',
        'letter-to-god': 'Write personal letters to God',
        'character-study': 'Study Bible characters in depth',
        'theme-finder': 'Discover themes across Scripture',
        'prophecy-tracker': 'Track prophecies and their fulfillments',
        'parable-explorer': 'Explore and understand Jesus\' parables',
        'quiz-challenge': 'Test your Bible knowledge with quizzes',
        'hebrew-greek': 'Learn original language basics',
        'archaeology': 'Explore archaeological discoveries related to the Bible',
        'doctrine-map': 'Map key Christian doctrines with supporting verses',
        'small-groups': 'Prepare and lead small group Bible studies',
        'prayer-circle': 'Create and join prayer circles with friends',
        'debate-forum': 'Discuss theological topics respectfully',
        'mentorship': 'Connect with a spiritual mentor or mentee',
        'audio-bible': 'Listen to the Bible read aloud',
        'verse-art': 'Create beautiful verse images to share',
        'podcast-library': 'Discover faith-based podcasts',
        'hymn-explorer': 'Explore hymns connected to Scripture',
        'concordance': 'Search the full concordance',
        'dictionary': 'Look up Bible dictionary definitions',
        'atlas': 'Interactive Bible atlas with locations',
        'who-is-who': 'Encyclopedia of Bible people',
        'reading-plans': 'Browse structured daily reading plans',
        'apologetics': 'Study evidence and defense of the faith',
        'daily-devotional': 'Daily devotional readings',
        'fasting-guide': 'Guidance for biblical fasting',
        'spiritual-gifts': 'Discover your spiritual gifts',
        'fruit-spirit': 'Grow in the fruit of the Spirit',
        'armor-of-god': 'Study the Armor of God (Ephesians 6)',
        'beatitudes': 'Meditate on the Beatitudes',
        'ten-commandments': 'Study the Ten Commandments in depth',
        'lords-prayer': 'Pray through the Lord\'s Prayer',
        'streak-tracker': 'Track your daily Bible reading streak',
        'verse-stats': 'View your reading and study statistics',
        'highlights-summary': 'See all your highlights and annotations',
        'progress-report': 'View your Bible reading progress'
    };

    const desc = toolDescriptions[toolId] || 'Study tool';
    const toolName = toolId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    
    // For tools that map to existing features:
    if (toolId === 'cross-references' || toolId === 'concordance') {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector('[data-tab="search"]')?.classList.add('active');
        document.getElementById('search-tab')?.classList.add('active');
        showToast(`Use Search to find cross-references ✝️`);
        return;
    }
    if (toolId === 'parallel-compare') {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector('[data-tab="read"]')?.classList.add('active');
        document.getElementById('read-tab')?.classList.add('active');
        showToast('Switch versions in the reader to compare 📖');
        return;
    }
    if (toolId === 'highlights-summary') {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector('[data-tab="saved"]')?.classList.add('active');
        document.getElementById('saved-tab')?.classList.add('active');
        document.querySelector('.filter-btn[data-filter="highlighted"]')?.click();
        return;
    }
    if (toolId === 'audio-bible') {
        showToast('🎧 Audio Bible coming soon!');
        return;
    }
    if (toolId === 'streak-tracker' || toolId === 'verse-stats' || toolId === 'progress-report') {
        showToast(`📊 ${toolName} — check your stats on the leaderboard!`);
        return;
    }
    if (toolId === 'reading-plans') {
        document.querySelector('.study-subtab[data-studytab="plans"]')?.click();
        return;
    }

    // Show a tool modal/overlay
    let modal = document.getElementById('studyToolModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'studyToolModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width:500px;background:#0d1117;border:1px solid #21262d;border-radius:16px;padding:24px;">
                <button type="button" class="close-modal" onclick="document.getElementById('studyToolModal').classList.add('hidden')" style="position:absolute;top:12px;right:16px;background:none;border:none;color:#8b949e;font-size:1.4rem;cursor:pointer;">×</button>
                <div id="studyToolModalBody"></div>
            </div>`;
        document.body.appendChild(modal);
    }
    const body = document.getElementById('studyToolModalBody');
    body.innerHTML = `
        <h3 style="color:#e6edf3;margin:0 0 8px;font-size:1.1rem;"><i class="fas fa-book-open" style="color:#1d9bf0;margin-right:8px;"></i>${toolName}</h3>
        <p style="color:#8b949e;font-size:0.88rem;margin:0 0 20px;line-height:1.5;">${desc}</p>
        <div style="background:#161b22;border-radius:12px;padding:20px;text-align:center;">
            <i class="fas fa-tools" style="font-size:2rem;color:#1d9bf0;margin-bottom:12px;display:block;"></i>
            <p style="color:#c9d1d9;font-size:0.9rem;margin:0 0 8px;">This study tool is being prepared</p>
            <p style="color:#484f58;font-size:0.78rem;margin:0;">Full interactive version coming in the next update</p>
        </div>
        <button onclick="document.getElementById('studyToolModal').classList.add('hidden')" style="width:100%;margin-top:16px;padding:12px;border-radius:10px;border:none;background:#1d9bf0;color:#fff;font-weight:700;font-size:0.88rem;cursor:pointer;">Close</button>`;
    modal.classList.remove('hidden');
};

window.searchTopic = function(topic) {
    // Switch to search tab and search for the topic
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelector('[data-tab="search"]')?.classList.add('active');
    document.getElementById('search-tab')?.classList.add('active');
    
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.value = topic;
        searchInput.dispatchEvent(new Event('input'));
        // Trigger search
        const searchBtn = document.getElementById('searchBtn');
        if (searchBtn) searchBtn.click();
    }
    showToast(`Searching for "${topic}" 🔍`);
};

// Study subtab switching
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.study-subtab').forEach(tab => {
        tab.addEventListener('click', function() {
            const targetId = this.dataset.studytab;
            document.querySelectorAll('.study-subtab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.study-subtab-content').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            document.getElementById('studytab-' + targetId)?.classList.add('active');
        });
    });
});

console.log('Resurrection Bible app initialized');
