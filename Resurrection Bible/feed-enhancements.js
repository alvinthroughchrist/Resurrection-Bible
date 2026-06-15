// ==================== FEED ENHANCEMENTS ====================
// Firestore-backed Likes, Comments, Save, Share

// ==================== FUTURISTIC DIALOG SYSTEM ====================
// Replaces all native alert/confirm/prompt with styled dialogs

function rbAlert(msg, opts = {}) {
    return new Promise(resolve => {
        const overlay = document.getElementById('rbDialog');
        if (!overlay) { alert(msg); resolve(); return; }
        const icon = document.getElementById('rbDialogIcon');
        const title = document.getElementById('rbDialogTitle');
        const body = document.getElementById('rbDialogMsg');
        const inp = document.getElementById('rbDialogInput');
        const ok = document.getElementById('rbDialogOk');
        const cancel = document.getElementById('rbDialogCancel');

        const type = opts.type || 'info'; // info | success | warning | error
        icon.className = 'rb-dialog-icon ' + type;
        const icons = { info: 'fa-circle-info', success: 'fa-circle-check', warning: 'fa-triangle-exclamation', error: 'fa-circle-xmark' };
        icon.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i>`;
        title.textContent = opts.title || (type === 'error' ? 'Error' : type === 'warning' ? 'Warning' : type === 'success' ? 'Success' : 'Notice');
        body.textContent = msg;
        inp.classList.add('hidden');
        cancel.classList.add('hidden');
        ok.textContent = opts.okText || 'OK';
        ok.className = 'rb-btn-ok';
        overlay.classList.remove('hidden');

        function close() { overlay.classList.add('hidden'); ok.removeEventListener('click', close); resolve(); }
        ok.addEventListener('click', close);
    });
}

function rbConfirm(msg, opts = {}) {
    return new Promise(resolve => {
        const overlay = document.getElementById('rbDialog');
        if (!overlay) { resolve(confirm(msg)); return; }
        const icon = document.getElementById('rbDialogIcon');
        const title = document.getElementById('rbDialogTitle');
        const body = document.getElementById('rbDialogMsg');
        const inp = document.getElementById('rbDialogInput');
        const ok = document.getElementById('rbDialogOk');
        const cancel = document.getElementById('rbDialogCancel');

        icon.className = 'rb-dialog-icon confirm';
        icon.innerHTML = '<i class="fas fa-question-circle"></i>';
        title.textContent = opts.title || 'Confirm';
        body.textContent = msg;
        inp.classList.add('hidden');
        cancel.classList.remove('hidden');
        cancel.textContent = opts.cancelText || 'Cancel';
        ok.textContent = opts.okText || 'Yes';
        ok.className = opts.danger ? 'rb-btn-ok rb-btn-danger' : 'rb-btn-ok';
        overlay.classList.remove('hidden');

        function yes() { cleanup(); resolve(true); }
        function no() { cleanup(); resolve(false); }
        function cleanup() { overlay.classList.add('hidden'); ok.removeEventListener('click', yes); cancel.removeEventListener('click', no); }
        ok.addEventListener('click', yes);
        cancel.addEventListener('click', no);
    });
}

function rbPrompt(msg, opts = {}) {
    return new Promise(resolve => {
        const overlay = document.getElementById('rbDialog');
        if (!overlay) { resolve(prompt(msg)); return; }
        const icon = document.getElementById('rbDialogIcon');
        const title = document.getElementById('rbDialogTitle');
        const body = document.getElementById('rbDialogMsg');
        const inp = document.getElementById('rbDialogInput');
        const ok = document.getElementById('rbDialogOk');
        const cancel = document.getElementById('rbDialogCancel');

        icon.className = 'rb-dialog-icon info';
        icon.innerHTML = '<i class="fas fa-pen-to-square"></i>';
        title.textContent = opts.title || 'Input';
        body.textContent = msg;
        inp.classList.remove('hidden');
        inp.value = opts.defaultValue || '';
        inp.placeholder = opts.placeholder || '';
        cancel.classList.remove('hidden');
        cancel.textContent = 'Cancel';
        ok.textContent = opts.okText || 'Submit';
        ok.className = 'rb-btn-ok';
        overlay.classList.remove('hidden');
        setTimeout(() => inp.focus(), 100);

        function yes() { cleanup(); resolve(inp.value); }
        function no() { cleanup(); resolve(null); }
        function cleanup() { overlay.classList.add('hidden'); ok.removeEventListener('click', yes); cancel.removeEventListener('click', no); inp.removeEventListener('keypress', enter); }
        function enter(e) { if (e.key === 'Enter') yes(); }
        ok.addEventListener('click', yes);
        cancel.addEventListener('click', no);
        inp.addEventListener('keypress', enter);
    });
}

// ==================== END DIALOG SYSTEM ====================

let dailyVerseData = null;
let dailyVerseComments = [];
let dailyVerseLikes = [];
let visitingUserProfile = null;

// Cache for post interactions (avoids re-fetching)
const interactionCache = {};

// Mock user database (for profile lookups when Firestore unavailable)
const mockUsers = {
    'alvinthroughchrist': {
        username: 'alvinthroughchrist',
        displayName: 'Alvin Through Christ',
        bio: 'Founder of Resurrection Bible | Sharing God\'s Word',
        followers: ['faithfulthroughchrist', 'gracethroughchrist', 'demouserthroughchrist'],
        following: ['resurrectionthroughchrist', 'faithfulthroughchrist'],
        savedVerses: [],
        isAdmin: true,
        photoURL: DEFAULT_PROFILE_PIC
    },
    'resurrectionthroughchrist': {
        username: 'resurrectionthroughchrist',
        displayName: 'Resurrection Through Christ',
        bio: 'Official Resurrection Bible Account | 100+ Versions | 2.5M+ Verses',
        followers: ['alvinthroughchrist', 'faithfulthroughchrist', 'gracethroughchrist'],
        following: ['alvinthroughchrist'],
        savedVerses: [],
        isAdmin: true,
        photoURL: DEFAULT_PROFILE_PIC
    },
    'faithfulthroughchrist': {
        username: 'faithfulthroughchrist',
        displayName: 'Walking by Faith',
        bio: 'Faith in Jesus Christ | Daily devotions',
        followers: ['alvinthroughchrist', 'gracethroughchrist'],
        following: ['alvinthroughchrist', 'resurrectionthroughchrist'],
        savedVerses: ['John 3:16', 'Romans 8:28'],
        isAdmin: false,
        photoURL: DEFAULT_PROFILE_PIC
    },
    'gracethroughchrist': {
        username: 'gracethroughchrist',
        displayName: 'Saved by Grace',
        bio: 'Singing praises in Christ\'s love',
        followers: ['faithfulthroughchrist'],
        following: ['alvinthroughchrist', 'resurrectionthroughchrist', 'faithfulthroughchrist'],
        savedVerses: ['Ephesians 2:8-9', 'Titus 3:7'],
        isAdmin: false,
        photoURL: DEFAULT_PROFILE_PIC
    }
};

// ==================== FIRESTORE HELPERS ====================

// Generate a stable post ID for the daily verse based on the 6 PM cycle
function getDailyVersePostId() {
    const cycleKey = getDailyVerseCycleKey();
    return `daily-verse-${cycleKey}`;
}

// Returns a date-string key for the current 24-hour cycle that flips at 6 PM local time
function getDailyVerseCycleKey() {
    const now = new Date();
    // If before 6 PM, the cycle belongs to the previous calendar day
    if (now.getHours() < 18) {
        now.setDate(now.getDate() - 1);
    }
    return now.toISOString().split('T')[0]; // e.g. "2026-02-14"
}

// Ensure a post document exists in Firestore (creates if missing)
async function ensurePostDocument(postId, postData) {
    if (!firebaseDb) return;
    try {
        const docRef = firebaseDb.collection('posts').doc(postId);
        const doc = await docRef.get();
        if (!doc.exists) {
            await docRef.set({
                ...postData,
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                likeCount: 0,
                commentCount: 0
            });
        }
    } catch (e) {
        console.warn('Could not ensure post document:', e.message);
    }
}

// ==================== LIKES SYSTEM ====================

// Toggle like on any post (daily verse, admin post, community post)
window.toggleLike = async function(postId, likeBtn, countEl) {
    const userId = currentUser?.uid || 'demo-user';
    const username = userProfile?.username || 'Guest';

    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        rbAlert('Please log in to like posts', { type: 'warning' });
        return;
    }

    // Optimistic UI update
    const isCurrentlyLiked = likeBtn.classList.contains('liked');
    const currentCount = parseInt(countEl?.textContent || '0');

    if (isCurrentlyLiked) {
        likeBtn.classList.remove('liked');
        const icon = likeBtn.querySelector('i');
        if (icon) { icon.className = 'far fa-heart'; }
        if (countEl) countEl.textContent = Math.max(0, currentCount - 1);
    } else {
        likeBtn.classList.add('liked');
        const icon = likeBtn.querySelector('i');
        if (icon) { icon.className = 'fas fa-heart'; }
        if (countEl) countEl.textContent = currentCount + 1;
    }

    // Persist to Firestore
    if (firebaseDb) {
        try {
            const likeRef = firebaseDb.collection('posts').doc(postId).collection('likes').doc(userId);

            if (isCurrentlyLiked) {
                await likeRef.delete();
                await firebaseDb.collection('posts').doc(postId).update({
                    likeCount: firebase.firestore.FieldValue.increment(-1)
                });
            } else {
                await likeRef.set({
                    userId,
                    username,
                    likedAt: firebase.firestore.FieldValue.serverTimestamp()
                });
                await firebaseDb.collection('posts').doc(postId).update({
                    likeCount: firebase.firestore.FieldValue.increment(1)
                });
            }
        } catch (e) {
            console.warn('Like persistence error:', e.message);
            // Firestore unavailable — in-memory only, that's fine
        }
    }

    console.log(`${isCurrentlyLiked ? 'Unliked' : 'Liked'} post: ${postId}`);
};

// Load like state for a post (checks if current user has liked)
async function loadLikeState(postId, likeBtn, countEl) {
    if (!firebaseDb) return;
    const userId = currentUser?.uid;
    if (!userId) return;

    try {
        // Get post doc for total count
        const postDoc = await firebaseDb.collection('posts').doc(postId).get();
        if (postDoc.exists) {
            const data = postDoc.data();
            if (countEl) countEl.textContent = data.likeCount || 0;
        }

        // Check if user liked
        const likeDoc = await firebaseDb.collection('posts').doc(postId).collection('likes').doc(userId).get();
        if (likeDoc.exists) {
            likeBtn.classList.add('liked');
            const icon = likeBtn.querySelector('i');
            if (icon) { icon.className = 'fas fa-heart'; }
        }
    } catch (e) {
        console.warn('Could not load like state:', e.message);
    }
}

// ==================== COMMENTS SYSTEM ====================

// Current post context for comments modal
let currentCommentPostId = null;
let currentCommentPostRef = null;

// Open comments modal for any post
window.openCommentsForPost = async function(postId, verseRefText) {
    currentCommentPostId = postId;
    currentCommentPostRef = verseRefText || '';

    const modal = document.getElementById('commentsModal');
    const list = document.getElementById('commentsList');
    const ref = document.getElementById('commentVerseRef');

    if (!modal) return;

    if (ref) {
        ref.innerHTML = verseRefText ? `<strong>${verseRefText}</strong>` : '';
    }

    // Show loading state
    if (list) {
        list.innerHTML = '<p style="text-align: center; color: #a8a8a8; padding: 20px;"><i class="fas fa-spinner fa-spin"></i> Loading comments...</p>';
    }

    modal.classList.remove('hidden');

    // Load comments from Firestore
    await loadCommentsFromFirestore(postId, list);
};

async function loadCommentsFromFirestore(postId, listEl) {
    let comments = [];

    if (firebaseDb) {
        try {
            const snapshot = await firebaseDb
                .collection('posts').doc(postId)
                .collection('comments')
                .orderBy('createdAt', 'asc')
                .limit(100)
                .get();

            comments = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                timestamp: doc.data().createdAt?.toDate?.()
                    ? formatTimeAgo(doc.data().createdAt.toDate())
                    : 'Just now'
            }));
        } catch (e) {
            console.warn('Could not load comments from Firestore:', e.message);
        }
    }

    // Cache
    interactionCache[postId] = interactionCache[postId] || {};
    interactionCache[postId].comments = comments;

    renderCommentsList(comments, listEl, postId);
}

function renderCommentsList(comments, listEl, postId) {
    if (!listEl) return;

    if (comments.length === 0) {
        listEl.innerHTML = '<p style="text-align: center; color: #a8a8a8; padding: 20px;">No comments yet. Be the first to share your thoughts! ✝️</p>';
        return;
    }

    listEl.innerHTML = comments.map(c => {
        const commentId = c.id || ('c-' + Math.random().toString(36).substr(2, 9));
        const likeCount = c.likeCount || 0;
        const dislikeCount = c.dislikeCount || 0;
        const replyCount = c.replyCount || 0;
        return `
        <div class="comment" data-comment-id="${commentId}" data-post-id="${postId || ''}" style="border-left: 3px solid #1d9bf0; padding: 12px; margin-bottom: 12px; background: #f7f9fa; border-radius: 6px;">
            <div class="comment-author" style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                <span><strong style="color: #1d9bf0; cursor: pointer;" onclick="openUserProfileFromUsername('${c.username || 'Unknown'}')">${c.username || 'Unknown'}</strong>${isAdminUser(c.username) ? '<img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">' : ''}</span>
                <span class="comment-time" style="font-size: 0.8rem; color: #a8a8a8;">${c.timestamp}</span>
            </div>
            <p class="comment-text" style="color: #0f1419; margin: 0 0 8px 0;">${escapeHtml(c.text)}</p>
            <div class="yt-comment-reactions">
                <button type="button" class="yt-comment-react-btn" title="Like" onclick="toggleCommentLike('${commentId}', '${postId || ''}', this)">
                    <i class="far fa-thumbs-up"></i>
                    <span class="react-count">${likeCount > 0 ? likeCount : ''}</span>
                </button>
                <button type="button" class="yt-comment-react-btn" title="Dislike" onclick="toggleCommentDislike('${commentId}', '${postId || ''}', this)">
                    <i class="far fa-thumbs-down"></i>
                    <span class="react-count">${dislikeCount > 0 ? dislikeCount : ''}</span>
                </button>
                <button type="button" class="yt-comment-react-btn" title="Reply" onclick="openReplyInput('${commentId}', '${postId || ''}', '${c.username || 'Unknown'}')">
                    Reply
                </button>
            </div>
            ${replyCount > 0 ? `<button type="button" class="yt-show-replies-btn" onclick="toggleReplies('${commentId}', '${postId || ''}', this)"><i class="fas fa-caret-down"></i> ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}</button>` : ''}
            <div class="yt-reply-thread" id="replies-${commentId}" style="display:none;"></div>
        </div>
    `}).join('');
}

// Post a comment to the current post
window.postCommentToPost = async function() {
    const input = document.getElementById('commentInput');
    const text = input?.value.trim();
    const list = document.getElementById('commentsList');

    if (!text) {
        rbAlert('Please enter a comment', { type: 'warning' });
        return;
    }

    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        rbAlert('Please log in to comment', { type: 'warning' });
        return;
    }

    const userId = currentUser?.uid || 'demo-user';
    const username = userProfile?.username || 'Guest';
    const postId = currentCommentPostId;

    if (!postId) return;

    // Add comment to Firestore
    const commentData = {
        userId,
        username,
        text,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    input.value = '';

    if (firebaseDb) {
        try {
            await firebaseDb.collection('posts').doc(postId).collection('comments').add(commentData);
            await firebaseDb.collection('posts').doc(postId).update({
                commentCount: firebase.firestore.FieldValue.increment(1)
            });
        } catch (e) {
            console.warn('Comment persistence error:', e.message);
        }
    }

    // Update comment count in the page
    updateCommentCountInPage(postId);

    // Reload comments
    await loadCommentsFromFirestore(postId, list);
};

// Update the comment count displayed on the button that triggered the modal
function updateCommentCountInPage(postId) {
    // Daily verse
    if (postId === getDailyVersePostId()) {
        const countEl = document.getElementById('dailyCommentCount');
        if (countEl && firebaseDb) {
            firebaseDb.collection('posts').doc(postId).get().then(doc => {
                if (doc.exists) countEl.textContent = doc.data().commentCount || 0;
            }).catch(() => {});
        }
        return;
    }

    // Admin/community posts — find the count element by data attribute
    const countEl = document.querySelector(`[data-comment-count="${postId}"]`);
    if (countEl && firebaseDb) {
        firebaseDb.collection('posts').doc(postId).get().then(doc => {
            if (doc.exists) countEl.textContent = doc.data().commentCount || 0;
        }).catch(() => {});
    }
}

// ==================== SAVE SYSTEM ====================

// Save daily verse to user's saved verses list
window.saveDailyVerseAction = async function() {
    if (!dailyVerseData) return;

    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        rbAlert('Please log in to save verses', { type: 'warning' });
        return;
    }

    const key = `${dailyVerseData.book}-${dailyVerseData.chapter}-${dailyVerseData.verse}-${dailyVerseData.version || 'KJV'}`;
    const btn = document.getElementById('saveDailyVerse');
    const alreadySaved = savedVerses.some(v =>
        v.book === dailyVerseData.book &&
        v.chapter === dailyVerseData.chapter &&
        v.verse === dailyVerseData.verse
    );

    if (alreadySaved) {
        // Unsave
        savedVerses = savedVerses.filter(v =>
            !(v.book === dailyVerseData.book &&
              v.chapter === dailyVerseData.chapter &&
              v.verse === dailyVerseData.verse)
        );
        if (btn) {
            btn.classList.remove('saved');
            const icon = btn.querySelector('i');
            if (icon) icon.className = 'far fa-bookmark';
        }
        showToast('Verse removed from saved');
    } else {
        // Save
        savedVerses.push({
            book: dailyVerseData.book,
            chapter: dailyVerseData.chapter,
            verse: dailyVerseData.verse,
            version: dailyVerseData.version || 'KJV',
            text: dailyVerseData.text,
            note: '',
            highlightColor: 'none',
            savedAt: new Date().toISOString()
        });
        if (btn) {
            btn.classList.add('saved');
            const icon = btn.querySelector('i');
            if (icon) icon.className = 'fas fa-bookmark';
        }
        showToast('Verse saved! ✝️');
    }

    // Persist to Firestore
    saveUserData({ savedVerses });
};

// Save content from admin/community posts
window.savePostContent = async function(postId, content, reference) {
    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        rbAlert('Please log in to save posts', { type: 'warning' });
        return;
    }

    const btn = document.querySelector(`[data-save-btn="${postId}"]`);
    const alreadySaved = savedVerses.some(v => v.postId === postId);

    if (alreadySaved) {
        savedVerses = savedVerses.filter(v => v.postId !== postId);
        if (btn) {
            btn.classList.remove('saved');
            const icon = btn.querySelector('i');
            if (icon) icon.className = 'far fa-bookmark';
        }
        showToast('Post removed from saved');
    } else {
        savedVerses.push({
            postId,
            text: content,
            reference: reference || 'Community Post',
            book: 'Saved Post',
            chapter: 0,
            verse: 0,
            version: 'Post',
            note: '',
            highlightColor: 'none',
            savedAt: new Date().toISOString()
        });
        if (btn) {
            btn.classList.add('saved');
            const icon = btn.querySelector('i');
            if (icon) icon.className = 'fas fa-bookmark';
        }
        showToast('Post saved! ✝️');
    }

    saveUserData({ savedVerses });
};

// ==================== SHARE SYSTEM ====================

// Universal share function for any content
window.shareContent = async function(text, title) {
    const shareText = `${text} | Shared via Resurrection Bible`;
    const shareUrl = 'https://resurrectionbible.com';
    const shareData = {
        title: title || 'Resurrection Bible',
        text: shareText,
        url: shareUrl
    };

    try {
        if (navigator.share) {
            await navigator.share(shareData);
            return;
        }
    } catch (e) {
        if (e.name === 'AbortError') return;
    }

    // Fallback: copy to clipboard (works on Electron & desktop browsers)
    const copyText = `${shareText}\n${shareUrl}`;
    try {
        await navigator.clipboard.writeText(copyText);
        showToast('Link copied to clipboard! 📋');
    } catch (clipErr) {
        // Final fallback: textarea + execCommand
        try {
            const ta = document.createElement('textarea');
            ta.value = copyText;
            ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            showToast('Link copied to clipboard! 📋');
        } catch (fallbackErr) {
            // Last resort: show a prompt for manual copy
            rbPrompt('Copy this link to share:', { defaultValue: copyText });
        }
    }
};

// ==================== TOAST NOTIFICATION ====================
function showToast(message, duration) {
    duration = duration || 2500;
    let toast = document.getElementById('app-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'app-toast';
        toast.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#1d9bf0;color:#fff;padding:12px 24px;border-radius:24px;font-size:0.95rem;z-index:99999;opacity:0;transition:opacity 0.3s;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.3);';
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = '1';
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => { toast.style.opacity = '0'; }, duration);
}

// ==================== HTML ESCAPE ====================
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ==================== TIME FORMATTING ====================
function formatTimeAgo(date) {
    if (!date) return 'Just now';
    const now = new Date();
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return date.toLocaleDateString();
}

// ==================== INIT FEED ENHANCEMENTS ====================

function initFeedEnhancements() {
    console.log('✓ Feed Enhancements initialized');
    
    // Bind nav buttons
    const profileNavBtn = document.getElementById('profileNavBtn');
    if (profileNavBtn) {
        profileNavBtn.addEventListener('click', (e) => {
            console.log('Profile button clicked');
            e.preventDefault();
            if (typeof openCurrentUserProfile === 'function') {
                openCurrentUserProfile();
            } else {
                console.warn('openCurrentUserProfile is not a function');
            }
        });
    } else {
        console.warn('profileNavBtn not found in DOM');
    }
    
    const settingsNavBtn = document.getElementById('settingsNavBtn');
    if (settingsNavBtn) {
        settingsNavBtn.addEventListener('click', (e) => {
            console.log('Settings button clicked');
            e.preventDefault();
            if (typeof openSettings === 'function') {
                openSettings();
            } else {
                console.warn('openSettings is not a function');
            }
        });
    } else {
        console.warn('settingsNavBtn not found in DOM');
    }
    
    const logoutNavBtn = document.getElementById('logoutNavBtn');
    if (logoutNavBtn) {
        logoutNavBtn.addEventListener('click', (e) => {
            console.log('Logout button clicked');
            e.preventDefault();
            if (typeof window.handleLogout === 'function') {
                window.handleLogout(e);
            } else {
                console.warn('window.handleLogout is not a function');
            }
        });
    } else {
        console.warn('logoutNavBtn not found in DOM');
    }
    
    // Initialize Gmail-style inbox
    initInbox();

    // Modal close buttons
    document.getElementById('closeSettings')?.addEventListener('click', () => {
        document.getElementById('settingsModal')?.classList.add('hidden');
    });
    document.getElementById('closeProfile')?.addEventListener('click', () => {
        document.getElementById('profileModal')?.classList.add('hidden');
    });
    document.getElementById('closeComments')?.addEventListener('click', () => {
        document.getElementById('commentsModal')?.classList.add('hidden');
    });
    
    // Save settings
    document.getElementById('saveSettingsBtn')?.addEventListener('click', saveSettings);
    
    // Edit profile pic
    document.getElementById('changeProfilePicBtn')?.addEventListener('click', () => {
        document.getElementById('profilePicInput')?.click();
    });
    document.getElementById('profilePicInput')?.addEventListener('change', handleProfilePicChange);
    
    // Post comment — uses the new universal comment poster
    document.getElementById('postCommentBtn')?.addEventListener('click', () => postCommentToPost());

    // Enter key to post comment
    document.getElementById('commentInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            postCommentToPost();
        }
    });
    
    // Close modals on outside click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.add('hidden');
        });
    });
    
    // Update global refs now that real functions are available
    window.openCurrentUserProfile = openCurrentUserProfile;
    window.openSettings = openSettings;
    window.saveSettings = saveSettings;
    window.handleProfilePicChange = handleProfilePicChange;
    window.handleLogout = window.handleLogout || (typeof handleLogout === 'function' ? handleLogout : null);

    // Apply saved settings on init
    applyAppSettings();

    console.log('✓ Feed enhancement event listeners initialized');
}

// ==================== DAILY VERSE ====================
function loadDailyVerse() {
    const container = document.getElementById('dailyVerseContent');
    if (!container) return;

    const cycleKey = getDailyVerseCycleKey();
    const cacheRaw = localStorage.getItem('rbDailyVerse');
    let cached = null;
    try { cached = cacheRaw ? JSON.parse(cacheRaw) : null; } catch (_) {}

    // If a valid cached verse exists for this cycle, use it immediately
    if (cached && cached.cycleKey === cycleKey && cached.text) {
        dailyVerseData = cached;
        renderDailyVerse(container, cached);
        initDailyVerseInteractions();
        return;
    }

    // Bible data may not be loaded yet — show a placeholder and retry
    if (!allBibleData || allBibleData.length === 0) {
        container.innerHTML = '<p class="verse-text" style="opacity:0.6;">Loading today\'s verse…</p>';
        // Retry every second until data is available (max 30 s)
        let attempts = 0;
        const retryTimer = setInterval(() => {
            attempts++;
            if (allBibleData && allBibleData.length > 0) {
                clearInterval(retryTimer);
                pickAndCacheDailyVerse(container, cycleKey);
            } else if (attempts >= 30) {
                clearInterval(retryTimer);
                container.innerHTML = '<p class="verse-text">"For God so loved the world, that he gave his only begotten Son…"</p><p class="verse-ref">— John 3:16</p>';
                dailyVerseData = { book: 'John', chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.', version: 'KJV' };
                initDailyVerseInteractions();
            }
        }, 1000);
        return;
    }

    pickAndCacheDailyVerse(container, cycleKey);
}

function pickAndCacheDailyVerse(container, cycleKey) {
    // Deterministic selection based on cycleKey so every user sees the same verse
    const popularBooks = ['Psalms', 'Proverbs', 'John', 'Romans', 'Matthew', 'Isaiah', 'Genesis', 'Philippians', 'Hebrews', 'Revelation', 'Ephesians', 'James', 'Corinthians', 'Luke', 'Mark'];
    const seed = hashCode(cycleKey);
    const bookIndex = Math.abs(seed) % popularBooks.length;
    const bookName = popularBooks[bookIndex];

    const bookVerses = allBibleData.filter(v =>
        v.book === bookName && (v.version === 'KJV' || !v.version)
    );

    let chosen;
    if (bookVerses.length > 0) {
        const verseIndex = Math.abs(seed * 31) % bookVerses.length;
        chosen = bookVerses[verseIndex];
    } else {
        // Fallback — pick any KJV verse
        const kjv = allBibleData.filter(v => v.version === 'KJV' || !v.version);
        chosen = kjv.length > 0 ? kjv[Math.abs(seed) % kjv.length] : null;
    }

    if (chosen) {
        const cached = { ...chosen, cycleKey };
        dailyVerseData = cached;
        localStorage.setItem('rbDailyVerse', JSON.stringify(cached));
        renderDailyVerse(container, chosen);
        initDailyVerseInteractions();
    } else {
        container.innerHTML = '<p class="verse-text">"For God so loved the world, that he gave his only begotten Son…"</p><p class="verse-ref">— John 3:16</p>';
    }
}

function renderDailyVerse(container, verse) {
    container.innerHTML = `
        <p class="verse-text">"${verse.text}"</p>
        <p class="verse-ref">— ${verse.book} ${verse.chapter}:${verse.verse}</p>
    `;
}

// Simple deterministic hash for a string → 32-bit int
function hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0; // Convert to 32-bit int
    }
    return hash;
}

async function initDailyVerseInteractions() {
    const postId = getDailyVersePostId();
    const likeBtn = document.getElementById('likeDailyVerse');
    const likeCount = document.getElementById('dailyVerseLikeCount');
    const commentCount = document.getElementById('dailyCommentCount');
    const saveBtn = document.getElementById('saveDailyVerse');

    // Ensure the post document exists
    if (dailyVerseData) {
        await ensurePostDocument(postId, {
            type: 'daily-verse',
            book: dailyVerseData.book,
            chapter: dailyVerseData.chapter,
            verse: dailyVerseData.verse,
            text: dailyVerseData.text,
            version: dailyVerseData.version || 'KJV'
        });
    }

    // Load like state
    if (likeBtn && likeCount) {
        await loadLikeState(postId, likeBtn, likeCount);
    }

    // Load comment count
    if (commentCount && firebaseDb) {
        try {
            const doc = await firebaseDb.collection('posts').doc(postId).get();
            if (doc.exists) {
                commentCount.textContent = doc.data().commentCount || 0;
            }
        } catch (e) { /* ignore */ }
    }

    // Check if daily verse is in saved list
    if (saveBtn && dailyVerseData) {
        const alreadySaved = savedVerses.some(v =>
            v.book === dailyVerseData.book &&
            v.chapter === dailyVerseData.chapter &&
            v.verse === dailyVerseData.verse
        );
        if (alreadySaved) {
            saveBtn.classList.add('saved');
            const icon = saveBtn.querySelector('i');
            if (icon) icon.className = 'fas fa-bookmark';
        }
    }
}

// Wrappers called from button click handlers in app.js
function openDailyVerseComments() {
    if (!dailyVerseData) return;
    
    const section = document.getElementById('dailyVerseCommentsSection');
    if (!section) return;
    
    // Toggle visibility
    const isHidden = section.classList.contains('hidden');
    if (isHidden) {
        section.classList.remove('hidden');
        // Set user avatar
        const avatar = document.getElementById('ytCommentAvatar');
        if (avatar) {
            avatar.src = userProfile?.profilePic || DEFAULT_PROFILE_PIC;
        }
        // Load existing comments
        const postId = getDailyVersePostId();
        loadInlineComments(postId);
        // Init input handlers
        initYTCommentInput(postId);
    } else {
        section.classList.add('hidden');
    }
}

// YouTube-style inline comment system
function initYTCommentInput(postId) {
    const input = document.getElementById('ytCommentInput');
    const actions = document.getElementById('ytCommentActions');
    const submitBtn = document.getElementById('ytSubmitComment');
    const cancelBtn = document.getElementById('ytCancelComment');
    
    if (!input) return;
    
    // Remove old listeners by cloning
    const newInput = input.cloneNode(true);
    input.parentNode.replaceChild(newInput, input);
    
    const newSubmit = submitBtn?.cloneNode(true);
    if (submitBtn) submitBtn.parentNode.replaceChild(newSubmit, submitBtn);
    
    const newCancel = cancelBtn?.cloneNode(true);
    if (cancelBtn) cancelBtn.parentNode.replaceChild(newCancel, cancelBtn);
    
    // Focus: show action buttons
    newInput.addEventListener('focus', () => {
        actions?.classList.remove('hidden');
    });
    
    // Input: enable/disable submit
    newInput.addEventListener('input', () => {
        if (newSubmit) {
            newSubmit.disabled = !newInput.value.trim();
        }
    });
    
    // Cancel: clear and collapse
    newCancel?.addEventListener('click', () => {
        newInput.value = '';
        actions?.classList.add('hidden');
        if (newSubmit) newSubmit.disabled = true;
        newInput.blur();
    });
    
    // Submit: post comment inline
    newSubmit?.addEventListener('click', async () => {
        const text = newInput.value.trim();
        if (!text) return;
        
        if (!currentUser && userProfile?.email !== 'demo@user.com') {
            showAlert('Please log in to comment');
            return;
        }
        
        const userId = currentUser?.uid || 'demo-user';
        const username = userProfile?.username || 'Guest';
        
        // Optimistic render
        const thread = document.getElementById('ytCommentsThread');
        const commentHtml = renderYTComment({
            username,
            text,
            timestamp: 'Just now',
            profilePic: userProfile?.profilePic || DEFAULT_PROFILE_PIC
        }, postId);
        
        // Remove empty state if present
        const emptyState = thread?.querySelector('.yt-empty-comments');
        if (emptyState) emptyState.remove();
        
        if (thread) {
            thread.insertAdjacentHTML('afterbegin', commentHtml);
        }
        
        // Clear input
        newInput.value = '';
        if (newSubmit) newSubmit.disabled = true;
        actions?.classList.add('hidden');
        newInput.blur();
        
        // Update comment count
        updateYTCommentCount(1);
        
        // Persist to Firestore
        const commentData = {
            userId,
            username,
            text,
            profilePic: userProfile?.profilePic || '',
            createdAt: firebase?.firestore?.FieldValue?.serverTimestamp?.() || new Date()
        };
        
        if (firebaseDb) {
            try {
                await firebaseDb.collection('posts').doc(postId).collection('comments').add(commentData);
                await firebaseDb.collection('posts').doc(postId).update({
                    commentCount: firebase.firestore.FieldValue.increment(1)
                });
            } catch (e) {
                console.warn('Comment persistence error:', e.message);
            }
        }
        
        // Update the badge count on the comment button
        updateCommentCountInPage(postId);
    });
}

async function loadInlineComments(postId) {
    const thread = document.getElementById('ytCommentsThread');
    const countEl = document.getElementById('ytCommentCount');
    if (!thread) return;
    
    thread.innerHTML = '<p style="text-align:center;padding:16px;color:#a0aab4;"><i class="fas fa-spinner fa-spin"></i> Loading...</p>';
    
    let comments = [];
    
    if (firebaseDb) {
        try {
            const snapshot = await firebaseDb
                .collection('posts').doc(postId)
                .collection('comments')
                .orderBy('createdAt', 'desc')
                .limit(50)
                .get();
            
            comments = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data(),
                timestamp: doc.data().createdAt?.toDate?.()
                    ? formatTimeAgo(doc.data().createdAt.toDate())
                    : 'Just now'
            }));
        } catch (e) {
            console.warn('Could not load inline comments:', e.message);
        }
    }
    
    if (comments.length === 0) {
        thread.innerHTML = `
            <div class="yt-empty-comments">
                <i class="far fa-comment-dots"></i>
                No comments yet — be the first to share your thoughts!
            </div>
        `;
    } else {
        thread.innerHTML = comments.map(c => renderYTComment(c, postId)).join('');
    }
    
    if (countEl) {
        countEl.textContent = `${comments.length} Comment${comments.length !== 1 ? 's' : ''}`;
    }
}

function renderYTComment(c, postId) {
    const avatarSrc = c.profilePic || DEFAULT_PROFILE_PIC;
    const username = c.username || 'Unknown';
    const safeText = typeof escapeHtml === 'function' ? escapeHtml(c.text) : c.text;
    const commentId = c.id || ('c-' + Math.random().toString(36).substr(2, 9));
    const likeCount = c.likeCount || 0;
    const dislikeCount = c.dislikeCount || 0;
    const replyCount = c.replyCount || 0;
    
    return `
        <div class="yt-comment-item" data-comment-id="${commentId}" data-post-id="${postId || ''}">
            <img src="${avatarSrc}" alt="" class="yt-comment-avatar">
            <div class="yt-comment-body">
                <div class="yt-comment-meta">
                    <span class="yt-comment-author" onclick="openUserProfileFromUsername('${username}')">@${username}${isAdminUser(username) ? ' <img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">' : ''}</span>
                    <span class="yt-comment-time">${c.timestamp || ''}</span>
                </div>
                <p class="yt-comment-text">${safeText}</p>
                <div class="yt-comment-reactions">
                    <button type="button" class="yt-comment-react-btn" title="Like" onclick="toggleCommentLike('${commentId}', '${postId || ''}', this)">
                        <i class="far fa-thumbs-up"></i>
                        <span class="react-count">${likeCount > 0 ? likeCount : ''}</span>
                    </button>
                    <button type="button" class="yt-comment-react-btn" title="Dislike" onclick="toggleCommentDislike('${commentId}', '${postId || ''}', this)">
                        <i class="far fa-thumbs-down"></i>
                        <span class="react-count">${dislikeCount > 0 ? dislikeCount : ''}</span>
                    </button>
                    <button type="button" class="yt-comment-react-btn" title="Reply" onclick="openReplyInput('${commentId}', '${postId || ''}', '${username}')">
                        Reply
                    </button>
                </div>
                ${replyCount > 0 ? `<button type="button" class="yt-show-replies-btn" onclick="toggleReplies('${commentId}', '${postId || ''}', this)"><i class="fas fa-caret-down"></i> ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}</button>` : ''}
                <div class="yt-reply-thread" id="replies-${commentId}" style="display:none;"></div>
            </div>
        </div>
    `;
}

// ==================== COMMENT LIKE / DISLIKE / REPLY ====================

window.toggleCommentLike = async function(commentId, postId, btn) {
    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        showToast('Please log in to like comments');
        return;
    }
    
    const userId = currentUser?.uid || 'demo-user';
    const isLiked = btn.classList.contains('liked');
    const countEl = btn.querySelector('.react-count');
    const currentCount = parseInt(countEl?.textContent || '0') || 0;
    
    // Remove dislike if active (sibling button)
    const dislikeBtn = btn.nextElementSibling;
    if (dislikeBtn && dislikeBtn.classList.contains('disliked')) {
        dislikeBtn.classList.remove('disliked');
        const icon = dislikeBtn.querySelector('i');
        if (icon) icon.className = 'far fa-thumbs-down';
        const dCount = dislikeBtn.querySelector('.react-count');
        const dVal = parseInt(dCount?.textContent || '0') || 0;
        if (dCount && dVal > 0) dCount.textContent = dVal - 1 || '';
    }
    
    if (isLiked) {
        btn.classList.remove('liked');
        btn.querySelector('i').className = 'far fa-thumbs-up';
        if (countEl) countEl.textContent = Math.max(0, currentCount - 1) || '';
    } else {
        btn.classList.add('liked');
        btn.querySelector('i').className = 'fas fa-thumbs-up';
        if (countEl) countEl.textContent = currentCount + 1;
    }
    
    // Persist to Firestore
    if (firebaseDb && postId) {
        try {
            const commentRef = firebaseDb.collection('posts').doc(postId).collection('comments').doc(commentId);
            if (isLiked) {
                await commentRef.update({
                    likeCount: firebase.firestore.FieldValue.increment(-1),
                    likedBy: firebase.firestore.FieldValue.arrayRemove(userId)
                });
            } else {
                await commentRef.update({
                    likeCount: firebase.firestore.FieldValue.increment(1),
                    likedBy: firebase.firestore.FieldValue.arrayUnion(userId),
                    dislikedBy: firebase.firestore.FieldValue.arrayRemove(userId)
                });
            }
        } catch(e) { console.warn('Comment like error:', e.message); }
    }
};

window.toggleCommentDislike = async function(commentId, postId, btn) {
    if (!currentUser && userProfile?.email !== 'demo@user.com') {
        showToast('Please log in');
        return;
    }
    
    const userId = currentUser?.uid || 'demo-user';
    const isDisliked = btn.classList.contains('disliked');
    const countEl = btn.querySelector('.react-count');
    const currentCount = parseInt(countEl?.textContent || '0') || 0;
    
    // Remove like if active (previous sibling)
    const likeBtn = btn.previousElementSibling;
    if (likeBtn && likeBtn.classList.contains('liked')) {
        likeBtn.classList.remove('liked');
        const icon = likeBtn.querySelector('i');
        if (icon) icon.className = 'far fa-thumbs-up';
        const lCount = likeBtn.querySelector('.react-count');
        const lVal = parseInt(lCount?.textContent || '0') || 0;
        if (lCount && lVal > 0) lCount.textContent = lVal - 1 || '';
    }
    
    if (isDisliked) {
        btn.classList.remove('disliked');
        btn.querySelector('i').className = 'far fa-thumbs-down';
        if (countEl) countEl.textContent = Math.max(0, currentCount - 1) || '';
    } else {
        btn.classList.add('disliked');
        btn.querySelector('i').className = 'fas fa-thumbs-down';
        if (countEl) countEl.textContent = currentCount + 1;
    }
    
    // Persist
    if (firebaseDb && postId) {
        try {
            const commentRef = firebaseDb.collection('posts').doc(postId).collection('comments').doc(commentId);
            if (isDisliked) {
                await commentRef.update({
                    dislikeCount: firebase.firestore.FieldValue.increment(-1),
                    dislikedBy: firebase.firestore.FieldValue.arrayRemove(userId)
                });
            } else {
                await commentRef.update({
                    dislikeCount: firebase.firestore.FieldValue.increment(1),
                    dislikedBy: firebase.firestore.FieldValue.arrayUnion(userId),
                    likedBy: firebase.firestore.FieldValue.arrayRemove(userId)
                });
            }
        } catch(e) { console.warn('Comment dislike error:', e.message); }
    }
};

window.openReplyInput = function(commentId, postId, replyToUsername) {
    // Remove any existing reply input
    document.querySelectorAll('.yt-reply-input-wrap').forEach(el => el.remove());
    
    const commentEl = document.querySelector(`[data-comment-id="${commentId}"]`);
    if (!commentEl) return;
    
    const replyHtml = `
        <div class="yt-reply-input-wrap" id="reply-input-${commentId}">
            <img src="${userProfile?.photoURL || DEFAULT_PROFILE_PIC}" alt="">
            <div class="yt-reply-field">
                <input type="text" placeholder="Reply to @${replyToUsername}..." id="reply-text-${commentId}" autofocus>
                <div class="yt-reply-btns">
                    <button type="button" class="yt-reply-cancel-btn" onclick="document.getElementById('reply-input-${commentId}')?.remove()">Cancel</button>
                    <button type="button" class="yt-reply-submit-btn" onclick="submitReply('${commentId}', '${postId}')">Reply</button>
                </div>
            </div>
        </div>
    `;
    
    commentEl.insertAdjacentHTML('afterend', replyHtml);
    document.getElementById(`reply-text-${commentId}`)?.focus();
};

window.submitReply = async function(parentCommentId, postId) {
    const input = document.getElementById(`reply-text-${parentCommentId}`);
    const text = input?.value.trim();
    if (!text) return;
    
    const userId = currentUser?.uid || 'demo-user';
    const username = userProfile?.username || 'Guest';
    
    // Show reply immediately
    const repliesContainer = document.getElementById(`replies-${parentCommentId}`);
    if (repliesContainer) {
        repliesContainer.style.display = 'block';
        const replyEl = document.createElement('div');
        replyEl.className = 'yt-comment-item';
        replyEl.innerHTML = `
            <img src="${userProfile?.photoURL || DEFAULT_PROFILE_PIC}" alt="" class="yt-comment-avatar" style="width:24px;height:24px;">
            <div class="yt-comment-body">
                <div class="yt-comment-meta">
                    <span class="yt-comment-author" onclick="openUserProfileFromUsername('${username}')">@${username}${isAdminUser(username) ? ' <img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">' : ''}</span>
                    <span class="yt-comment-time">Just now</span>
                </div>
                <p class="yt-comment-text">${escapeHtml(text)}</p>
                <div class="yt-comment-reactions">
                    <button type="button" class="yt-comment-react-btn" title="Like" onclick="toggleCommentLike('', '', this)">
                        <i class="far fa-thumbs-up"></i><span class="react-count"></span>
                    </button>
                    <button type="button" class="yt-comment-react-btn" title="Dislike" onclick="toggleCommentDislike('', '', this)">
                        <i class="far fa-thumbs-down"></i><span class="react-count"></span>
                    </button>
                </div>
            </div>
        `;
        repliesContainer.appendChild(replyEl);
    }
    
    // Remove reply input
    document.getElementById(`reply-input-${parentCommentId}`)?.remove();
    
    // Persist reply to Firestore
    if (firebaseDb && postId) {
        try {
            await firebaseDb.collection('posts').doc(postId)
                .collection('comments').doc(parentCommentId)
                .collection('replies').add({
                    userId,
                    username,
                    text,
                    profilePic: userProfile?.photoURL || '',
                    createdAt: firebase.firestore.FieldValue.serverTimestamp()
                });
            
            // Update reply count
            await firebaseDb.collection('posts').doc(postId)
                .collection('comments').doc(parentCommentId)
                .update({
                    replyCount: firebase.firestore.FieldValue.increment(1)
                });
        } catch(e) { console.warn('Reply error:', e.message); }
    }
    
    showToast('Reply posted!');
};

window.toggleReplies = async function(commentId, postId, btn) {
    const repliesContainer = document.getElementById(`replies-${commentId}`);
    if (!repliesContainer) return;
    
    const isVisible = repliesContainer.style.display !== 'none';
    
    if (isVisible) {
        repliesContainer.style.display = 'none';
        btn.innerHTML = `<i class="fas fa-caret-down"></i> Show replies`;
        return;
    }
    
    repliesContainer.style.display = 'block';
    btn.innerHTML = `<i class="fas fa-caret-up"></i> Hide replies`;
    
    // Load replies from Firestore
    if (firebaseDb && postId) {
        try {
            repliesContainer.innerHTML = '<p style="padding:8px;color:#a0aab4;font-size:0.85rem;"><i class="fas fa-spinner fa-spin"></i> Loading...</p>';
            
            const snap = await firebaseDb.collection('posts').doc(postId)
                .collection('comments').doc(commentId)
                .collection('replies')
                .orderBy('createdAt', 'asc')
                .limit(20)
                .get();
            
            if (snap.empty) {
                repliesContainer.innerHTML = '<p style="padding:8px;color:#a0aab4;font-size:0.85rem;">No replies yet</p>';
                return;
            }
            
            repliesContainer.innerHTML = snap.docs.map(doc => {
                const r = doc.data();
                return `
                    <div class="yt-comment-item">
                        <img src="${r.profilePic || DEFAULT_PROFILE_PIC}" alt="" class="yt-comment-avatar" style="width:24px;height:24px;">
                        <div class="yt-comment-body">
                            <div class="yt-comment-meta">
                                <span class="yt-comment-author" onclick="openUserProfileFromUsername('${r.username || 'Unknown'}')">@${r.username || 'Unknown'}${isAdminUser(r.username) ? ' <img src="Verified-badge.png" class="verified-badge-img" alt="Verified" title="Verified">' : ''}</span>
                                <span class="yt-comment-time">${r.createdAt?.toDate ? formatTimeAgo(r.createdAt.toDate()) : 'Recently'}</span>
                            </div>
                            <p class="yt-comment-text">${escapeHtml(r.text)}</p>
                        </div>
                    </div>
                `;
            }).join('');
        } catch(e) {
            repliesContainer.innerHTML = '<p style="padding:8px;color:#a0aab4;">Could not load replies</p>';
        }
    }
};

function updateYTCommentCount(increment) {
    const countEl = document.getElementById('ytCommentCount');
    if (!countEl) return;
    
    const currentText = countEl.textContent;
    const match = currentText.match(/(\d+)/);
    const currentCount = match ? parseInt(match[1], 10) : 0;
    const newCount = currentCount + increment;
    countEl.textContent = `${newCount} Comment${newCount !== 1 ? 's' : ''}`;
    
    // Also update the button badge
    const badge = document.getElementById('dailyCommentCount');
    if (badge) badge.textContent = newCount;
}

function shareDailyVerseContent() {
    if (!dailyVerseData) {
        // Fallback: grab text from the DOM
        const verseText = document.querySelector('.daily-verse-card .verse-text');
        const verseRef = document.querySelector('.daily-verse-card .verse-ref');
        if (verseText) {
            const text = `${verseText.textContent} ${verseRef ? verseRef.textContent : ''}`;
            shareContent(text.trim(), 'Daily Verse');
        } else {
            showToast('Verse is still loading, please try again');
        }
        return;
    }
    const text = `"${dailyVerseData.text}" — ${dailyVerseData.book} ${dailyVerseData.chapter}:${dailyVerseData.verse} (${dailyVerseData.version || 'KJV'})`;
    shareContent(text, 'Daily Verse');
}

// Like daily verse — delegates to the universal like toggle
window.likeDailyVerse = function() {
    const postId = getDailyVersePostId();
    const likeBtn = document.getElementById('likeDailyVerse');
    const likeCount = document.getElementById('dailyVerseLikeCount');
    if (likeBtn && likeCount) {
        toggleLike(postId, likeBtn, likeCount);
    }
};

// ==================== PROFILE — X/Instagram Style ====================

// Track the profile currently being viewed
let currentProfileData = null;

function openCurrentUserProfile() {
    if (!userProfile) return;
    const profileData = {
        ...userProfile,
        uid: currentUser?.uid || 'demo-user',
        displayName: userProfile.displayName || userProfile.username || 'User',
        username: userProfile.username || 'user',
        photoURL: userProfile.photoURL || DEFAULT_PROFILE_PIC,
        bio: userProfile.bio || '',
        followers: userProfile.followers || [],
        following: userProfile.following || [],
        savedVerses: savedVerses || [],
        createdAt: userProfile.createdAt || null,
        isOwnProfile: true
    };
    showProfileModal(profileData);
}

// Open another user's profile — look up from Firestore or mock
window.openUserProfileFromUsername = function(username) {
    if (!username) return;

    // If it's our own profile, use that
    if (userProfile && username === userProfile.username) {
        openCurrentUserProfile();
        return;
    }

    // Try Firestore
    if (firebaseDb) {
        firebaseDb.collection('users')
            .where('username', '==', username)
            .limit(1)
            .get()
            .then(snapshot => {
                if (!snapshot.empty) {
                    const doc = snapshot.docs[0];
                    showProfileModal({ ...doc.data(), uid: doc.id, isOwnProfile: false });
                } else {
                    const user = mockUsers[username];
                    if (user) showProfileModal({ ...user, isOwnProfile: false });
                    else showToast('User not found');
                }
            })
            .catch(() => {
                const user = mockUsers[username];
                if (user) showProfileModal({ ...user, isOwnProfile: false });
                else showToast('User not found');
            });
    } else {
        const user = mockUsers[username];
        if (user) showProfileModal({ ...user, isOwnProfile: false });
        else showToast('User not found');
    }
};

function showProfileModal(data) {
    const modal = document.getElementById('profileModal');
    if (!modal) return;

    currentProfileData = data;
    const isOwn = data.isOwnProfile;

    // Avatar & identity
    document.getElementById('modalProfilePic').src = data.photoURL || DEFAULT_PROFILE_PIC;
    const displayNameEl = document.getElementById('modalDisplayName');
    displayNameEl.textContent = data.displayName || data.username;
    // Add verified badge for admins
    const existingBadge = displayNameEl.parentElement?.querySelector('.verified-badge-img');
    if (existingBadge) existingBadge.remove();
    // Also remove old-style badges
    const oldBadge = displayNameEl.parentElement?.querySelector('.verified-badge');
    if (oldBadge) oldBadge.remove();
    if (data.isAdmin || isAdminUser(data.username)) {
        const badge = document.createElement('img');
        badge.src = 'Verified-badge.png';
        badge.className = 'verified-badge-img verified-badge-img-lg';
        badge.alt = 'Verified';
        badge.title = 'Verified';
        displayNameEl.insertAdjacentElement('afterend', badge);
    }
    document.getElementById('modalUsername').textContent = '@' + (data.username || 'unknown');
    document.getElementById('modalBio').textContent = data.bio || '';

    // Join date
    const joinEl = document.getElementById('profileJoinDate');
    if (joinEl) {
        let joinText = 'Joined 2025';
        if (data.createdAt) {
            const d = data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt);
            joinText = 'Joined ' + d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        }
        joinEl.innerHTML = `<i class="far fa-calendar-alt"></i> ${joinText}`;
    }

    // Stats
    const followers = data.followers || [];
    const following = data.following || [];
    document.getElementById('modalFollowers').textContent = followers.length;
    document.getElementById('modalFollowing').textContent = following.length;
    document.getElementById('modalSavedCount').textContent = (data.savedVerses || []).length;

    // Post count — load async
    document.getElementById('modalPostCount').textContent = '0';
    loadProfilePostCount(data);

    // Action buttons
    const actionsEl = document.getElementById('profileActions');
    if (actionsEl) {
        if (isOwn) {
            actionsEl.innerHTML = `
                <button class="pf-btn pf-btn-secondary" id="pfEditProfile"><i class="fas fa-pen"></i> Edit Profile</button>
                <button class="pf-btn pf-btn-secondary pf-btn-icon" id="pfShareProfile" title="Share Profile"><i class="fas fa-share-nodes"></i></button>
            `;
            document.getElementById('pfEditProfile')?.addEventListener('click', () => {
                modal.classList.add('hidden');
                openSettings();
            });
            document.getElementById('pfShareProfile')?.addEventListener('click', () => {
                shareContent(`Check out @${data.username} on Resurrection Bible!`, 'Profile');
            });
        } else {
            const isFollowing = (userProfile?.following || []).includes(data.username);
            const isBlocked = (blockedUsers || []).includes(data.username);
            const isMandatory = MANDATORY_FOLLOWS.includes(data.username);

            actionsEl.innerHTML = `
                <button class="pf-btn pf-btn-primary ${isFollowing ? 'following-state' : ''}" id="pfFollowBtn">
                    <i class="fas ${isFollowing ? 'fa-user-check' : 'fa-user-plus'}"></i>
                    <span>${isFollowing ? 'Following' : 'Follow'}</span>
                </button>
                <button class="pf-btn pf-btn-secondary pf-btn-icon" id="pfDmBtn" title="Message"><i class="fas fa-envelope"></i></button>
                <button class="pf-btn pf-btn-secondary pf-btn-icon" id="pfMoreBtn" title="More"><i class="fas fa-ellipsis"></i></button>
            `;

            // Follow
            document.getElementById('pfFollowBtn')?.addEventListener('click', () => {
                if (isMandatory && (userProfile?.following || []).includes(data.username)) {
                    showToast('This account cannot be unfollowed');
                    return;
                }
                toggleFollow(data.username);
                const btn = document.getElementById('pfFollowBtn');
                const nowFollowing = (userProfile?.following || []).includes(data.username);
                if (btn) {
                    btn.classList.toggle('following-state', nowFollowing);
                    btn.innerHTML = `<i class="fas ${nowFollowing ? 'fa-user-check' : 'fa-user-plus'}"></i><span>${nowFollowing ? 'Following' : 'Follow'}</span>`;
                }
                document.getElementById('modalFollowers').textContent = (data.followers?.length || 0);
            });

            // DM
            document.getElementById('pfDmBtn')?.addEventListener('click', () => {
                modal.classList.add('hidden');
                openDM(data.username);
            });

            // More (block/report) — show a small context menu
            document.getElementById('pfMoreBtn')?.addEventListener('click', (e) => {
                e.stopPropagation();
                showProfileMoreMenu(data, e.currentTarget);
            });
        }
    }

    // Tabs
    initProfileTabs(data);

    // Stats click handlers
    const statFollowersEl = document.getElementById('statFollowers');
    if (statFollowersEl) statFollowersEl.onclick = () => showProfileUserList('Followers', data.followers || []);
    const statFollowingEl = document.getElementById('statFollowing');
    if (statFollowingEl) statFollowingEl.onclick = () => showProfileUserList('Following', data.following || []);

    // Posts stat click — switch to posts tab
    const statPostsEl = document.getElementById('statPosts');
    if (statPostsEl) statPostsEl.onclick = () => switchProfileTab('posts', data);

    // Saved stat click — switch to saved tab
    const statSavedEl = document.getElementById('statSaved');
    if (statSavedEl) statSavedEl.onclick = () => switchProfileTab('saved', data);

    modal.classList.remove('hidden');
}

// More menu (Block / Report)
function showProfileMoreMenu(data, anchorEl) {
    // Remove any existing
    document.getElementById('pfMoreMenu')?.remove();

    const menu = document.createElement('div');
    menu.id = 'pfMoreMenu';
    menu.style.cssText = 'position:absolute;right:20px;background:#fff;border:1px solid #cfd9de;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,0.15);z-index:100;overflow:hidden;min-width:180px;';

    const isMandatory = MANDATORY_FOLLOWS.includes(data.username);
    const isBlocked = (blockedUsers || []).includes(data.username);

    menu.innerHTML = `
        <button class="pfm-item" id="pfmBlock" style="display:flex;align-items:center;gap:10px;width:100%;padding:12px 16px;border:none;background:none;cursor:pointer;font-size:0.9rem;color:${isBlocked ? '#536471' : '#f4212e'};transition:background 0.12s;">
            <i class="fas ${isBlocked ? 'fa-user-check' : 'fa-ban'}"></i> ${isBlocked ? 'Unblock' : 'Block'} @${data.username}
        </button>
        <button class="pfm-item" id="pfmReport" style="display:flex;align-items:center;gap:10px;width:100%;padding:12px 16px;border:none;background:none;cursor:pointer;font-size:0.9rem;color:#f4212e;border-top:1px solid #eff3f4;transition:background 0.12s;">
            <i class="fas fa-flag"></i> Report @${data.username}
        </button>
    `;

    anchorEl.parentElement.style.position = 'relative';
    anchorEl.parentElement.appendChild(menu);

    // Block
    document.getElementById('pfmBlock')?.addEventListener('click', () => {
        menu.remove();
        if (isMandatory) { showToast('This account cannot be blocked'); return; }
        if (isBlocked) {
            blockedUsers = blockedUsers.filter(u => u !== data.username);
            saveUserData({ blockedUsers });
            showToast(`Unblocked @${data.username}`);
        } else {
            blockUser(data.username);
        }
    });

    // Report
    document.getElementById('pfmReport')?.addEventListener('click', () => {
        menu.remove();
        reportUser(data.username);
    });

    // Close on outside click
    setTimeout(() => {
        const closer = (ev) => {
            if (!menu.contains(ev.target)) { menu.remove(); document.removeEventListener('click', closer); }
        };
        document.addEventListener('click', closer);
    }, 10);
}

// Profile tabs
function switchProfileTab(tabName, data) {
    document.querySelectorAll('.profile-tab-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.ptab === tabName);
    });
    document.querySelectorAll('.profile-tab-pane').forEach(p => {
        p.classList.toggle('active', p.id === `ptab-${tabName}`);
    });
    loadProfileTabContent(tabName, data);
}

function initProfileTabs(data) {
    const tabBtns = document.querySelectorAll('.profile-tab-btn');
    const tabPanes = document.querySelectorAll('.profile-tab-pane');

    tabBtns.forEach(btn => {
        // Remove old listeners by cloning
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);

        newBtn.addEventListener('click', () => {
            document.querySelectorAll('.profile-tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.profile-tab-pane').forEach(p => p.classList.remove('active'));
            newBtn.classList.add('active');
            const pane = document.getElementById(`ptab-${newBtn.dataset.ptab}`);
            if (pane) pane.classList.add('active');
            loadProfileTabContent(newBtn.dataset.ptab, data);
        });
    });

    // Load initial tab
    document.querySelectorAll('.profile-tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.profile-tab-pane').forEach(p => p.classList.remove('active'));
    const firstBtn = document.querySelector('.profile-tab-btn');
    const firstPane = document.getElementById('ptab-posts');
    if (firstBtn) firstBtn.classList.add('active');
    if (firstPane) firstPane.classList.add('active');
    loadProfileTabContent('posts', data);
}

async function loadProfilePostCount(data) {
    const countEl = document.getElementById('modalPostCount');
    if (!countEl) return;

    if (firebaseDb) {
        try {
            const authorName = data.username;
            const snap = await firebaseDb.collection('posts')
                .where('author', '==', authorName)
                .get();
            countEl.textContent = snap.size;
        } catch (e) {
            countEl.textContent = '0';
        }
    }
}

async function loadProfileTabContent(tab, data) {
    if (tab === 'posts') {
        const pane = document.getElementById('ptab-posts');
        if (!pane) return;
        pane.innerHTML = '<p style="text-align:center;padding:20px;color:#a8a8a8;"><i class="fas fa-spinner fa-spin"></i></p>';

        let posts = [];
        if (firebaseDb) {
            try {
                const snap = await firebaseDb.collection('posts')
                    .where('author', '==', data.username)
                    .orderBy('createdAt', 'desc')
                    .limit(20)
                    .get();
                posts = snap.docs.map(d => ({
                    id: d.id,
                    ...d.data(),
                    ts: d.data().createdAt?.toDate?.() ? formatTimeAgo(d.data().createdAt.toDate()) : ''
                }));
            } catch (e) {
                // Fallback: query without orderBy (index may not exist)
                try {
                    const snap2 = await firebaseDb.collection('posts')
                        .where('author', '==', data.username)
                        .limit(20)
                        .get();
                    posts = snap2.docs.map(d => ({
                        id: d.id,
                        ...d.data(),
                        ts: d.data().createdAt?.toDate?.() ? formatTimeAgo(d.data().createdAt.toDate()) : ''
                    }));
                    // Sort client-side
                    posts.sort((a, b) => {
                        const tA = a.createdAt?.toDate?.() || new Date(0);
                        const tB = b.createdAt?.toDate?.() || new Date(0);
                        return tB - tA;
                    });
                } catch (e2) { /* truly failed */ }
            }
        }

        if (posts.length === 0) {
            pane.innerHTML = `<div class="profile-empty"><i class="far fa-comment-dots"></i>No posts yet</div>`;
        } else {
            pane.innerHTML = posts.map(p => `
                <div class="profile-post-card">
                    ${escapeHtml(p.content || '')}
                    <div class="post-date">${p.ts}</div>
                </div>
            `).join('');
        }
    } else if (tab === 'saved') {
        const pane = document.getElementById('ptab-saved');
        if (!pane) return;

        const verses = data.isOwnProfile ? (savedVerses || []) : (data.savedVerses || []);
        if (verses.length === 0) {
            pane.innerHTML = `<div class="profile-empty"><i class="far fa-bookmark"></i>No saved verses</div>`;
        } else {
            pane.innerHTML = verses.slice(0, 30).map(v => `
                <div class="profile-saved-card">
                    <span class="saved-icon"><i class="fas fa-bookmark"></i></span>
                    <div class="saved-text">
                        <div class="saved-ref">${v.book || v.reference || 'Saved'} ${v.chapter ? v.chapter + ':' + v.verse : ''}</div>
                        <div class="saved-verse">${(v.text || '').substring(0, 120)}${(v.text || '').length > 120 ? '...' : ''}</div>
                    </div>
                </div>
            `).join('');
        }
    } else if (tab === 'liked') {
        const pane = document.getElementById('ptab-liked');
        if (!pane) return;
        pane.innerHTML = '<p style="text-align:center;padding:20px;color:#a8a8a8;"><i class="fas fa-spinner fa-spin"></i></p>';

        let likedPosts = [];
        const userId = data.uid || data.userId;
        if (firebaseDb && userId) {
            try {
                // Get posts this user has liked by querying likes subcollections
                // Since subcollection queries need collectionGroup, use that
                const snap = await firebaseDb.collectionGroup('likes')
                    .where('userId', '==', userId)
                    .limit(20)
                    .get();

                // For each like, get the parent post
                for (const doc of snap.docs) {
                    const postRef = doc.ref.parent.parent;
                    if (postRef) {
                        try {
                            const postDoc = await postRef.get();
                            if (postDoc.exists) {
                                likedPosts.push({
                                    id: postDoc.id,
                                    ...postDoc.data(),
                                    ts: postDoc.data().createdAt?.toDate?.() ? formatTimeAgo(postDoc.data().createdAt.toDate()) : ''
                                });
                            }
                        } catch (e) { /* skip */ }
                    }
                }
            } catch (e) {
                console.warn('Could not load liked posts:', e.message);
            }
        }

        if (likedPosts.length === 0) {
            pane.innerHTML = `<div class="profile-empty"><i class="far fa-heart"></i>No liked posts yet</div>`;
        } else {
            pane.innerHTML = likedPosts.map(p => `
                <div class="profile-post-card">
                    <strong style="color:#536471;font-size:0.82rem;">@${p.author || 'Unknown'}</strong>
                    <div style="margin-top:4px;">${escapeHtml(p.content || '')}</div>
                    <div class="post-date">${p.ts}</div>
                </div>
            `).join('');
        }
    }
}

// Show followers/following as a list with tappable users
function showProfileUserList(title, usernames) {
    const pane = document.getElementById('ptab-posts');
    const tabBtns = document.querySelectorAll('.profile-tab-btn');
    const tabPanes = document.querySelectorAll('.profile-tab-pane');

    // Deselect all tabs
    tabBtns.forEach(b => b.classList.remove('active'));
    tabPanes.forEach(p => p.classList.remove('active'));
    if (pane) pane.classList.add('active');

    if (!pane) return;

    if (!usernames || usernames.length === 0) {
        pane.innerHTML = `<div class="profile-empty"><i class="fas fa-users"></i>No ${title.toLowerCase()} yet</div>`;
        return;
    }

    pane.innerHTML = `
        <div style="padding:8px 14px;font-weight:700;font-size:0.95rem;color:#0f1419;border-bottom:1px solid #eff3f4;">${title}</div>
        <div class="profile-user-list">
            ${usernames.map(u => `
                <div class="profile-user-item" onclick="openUserProfileFromUsername('${u}')">
                    <img src="${DEFAULT_PROFILE_PIC}" alt="" data-avatar-user="${u}">
                    <div>
                        <div class="pui-name">${u}</div>
                        <div class="pui-handle">@${u}</div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;

    // Load actual avatars
    if (typeof loadAvatarAsync === 'function') {
        pane.querySelectorAll('[data-avatar-user]').forEach(img => {
            loadAvatarAsync(img, img.dataset.avatarUser);
        });
    }
}

let _settingsListenersRegistered = false;

function openSettings() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;

    // Populate all fields
    const picPreview = document.getElementById('settingsProfilePic');
    if (picPreview) picPreview.src = userProfile?.photoURL || DEFAULT_PROFILE_PIC;

    const displayNameInput = document.getElementById('displayNameInput');
    if (displayNameInput) displayNameInput.value = userProfile?.displayName || '';

    const bioInput = document.getElementById('bioInput');
    if (bioInput) {
        bioInput.value = userProfile?.bio || '';
        const charCount = document.getElementById('bioCharCount');
        if (charCount) charCount.textContent = `${(userProfile?.bio || '').length}/200`;
    }

    const usernameField = document.getElementById('settingsUsername');
    if (usernameField) usernameField.value = userProfile?.username || '';

    const emailField = document.getElementById('settingsEmail');
    if (emailField) emailField.value = currentUser?.email || userProfile?.email || 'demo@user.com';

    // Load saved settings from localStorage
    const settings = JSON.parse(localStorage.getItem('rbSettings') || '{}');
    const darkMode = document.getElementById('darkModeToggle');
    if (darkMode) darkMode.checked = settings.darkMode || false;
    const fontSize = document.getElementById('fontSizeSelect');
    if (fontSize) fontSize.value = settings.fontSize || 'medium';
    const pushNotif = document.getElementById('pushNotifToggle');
    if (pushNotif) pushNotif.checked = settings.pushNotif !== false;
    const dmNotif = document.getElementById('dmNotifToggle');
    if (dmNotif) dmNotif.checked = settings.dmNotif !== false;
    const dailyReminder = document.getElementById('dailyVerseReminder');
    if (dailyReminder) dailyReminder.checked = settings.dailyReminder !== false;
    const privateAccount = document.getElementById('privateAccountToggle');
    if (privateAccount) privateAccount.checked = settings.privateAccount || false;
    const allowDMs = document.getElementById('allowDMsToggle');
    if (allowDMs) allowDMs.checked = settings.allowDMs !== false;

    // Blocked users
    const blockedList = document.getElementById('blockedUsersList');
    if (blockedList) {
        blockedList.innerHTML = blockedUsers.length > 0 ? blockedUsers.map(u => `
            <div class="blocked-user" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#f7f9fa;border:1px solid #eff3f4;border-radius:8px;margin-bottom:6px;">
                <div style="display:flex;align-items:center;gap:8px;">
                    <img src="${DEFAULT_PROFILE_PIC}" style="width:28px;height:28px;border-radius:50%;">
                    <span style="font-weight:600;font-size:0.9rem;">@${u}</span>
                </div>
                <button style="background:#e0245e;color:#fff;border:none;border-radius:16px;padding:5px 14px;font-size:0.8rem;font-weight:600;cursor:pointer;" onclick="unblockUser('${u}')">Unblock</button>
            </div>
        `).join('') : '<p style="color:#a8a8a8;text-align:center;padding:12px;">No blocked users</p>';
    }

    // Only register inner listeners once to avoid stacking
    if (!_settingsListenersRegistered) {
        _settingsListenersRegistered = true;

        // Bio char count
        bioInput?.addEventListener('input', () => {
            const charCount = document.getElementById('bioCharCount');
            if (charCount) charCount.textContent = `${bioInput.value.length}/200`;
        });

        // Dark mode toggle
        darkMode?.addEventListener('change', () => {
            document.body.classList.toggle('dark-mode', darkMode.checked);
        });

        // Change password
        document.getElementById('changePasswordBtn')?.addEventListener('click', () => {
            if (firebaseAuth && currentUser) {
                const email = currentUser.email;
                if (email) {
                    firebaseAuth.sendPasswordResetEmail(email)
                        .then(() => showToast('Password reset email sent!'))
                        .catch(e => showToast('Error: ' + e.message));
                }
            } else {
                showToast('Not available in demo mode');
            }
        });

        // Deactivate account
        document.getElementById('deactivateAccountBtn')?.addEventListener('click', async () => {
            const yes = await rbConfirm('Are you sure you want to deactivate your account? You can reactivate by logging in again.', { type: 'warning' });
            if (yes) {
                showToast('Account deactivated (demo)');
                document.getElementById('settingsModal')?.classList.add('hidden');
            }
        });

        // Delete account
        document.getElementById('deleteAccountBtn')?.addEventListener('click', async () => {
            const yes = await rbConfirm('WARNING: This will permanently delete your account and all data. This cannot be undone. Are you sure?', { type: 'error' });
            if (yes) {
                const finalYes = await rbConfirm('This is your FINAL confirmation. Delete your account?', { type: 'error' });
                if (finalYes) {
                    showToast('Account deletion initiated (demo)');
                    document.getElementById('settingsModal')?.classList.add('hidden');
                }
            }
        });

        // ===== VERIFICATION FORM LOGIC =====
        // ID upload preview
        const vfIdFile = document.getElementById('vfIdFile');
        if (vfIdFile) {
            vfIdFile.addEventListener('change', function() {
                const preview = document.getElementById('vfIdPreview');
                if (this.files && this.files[0] && preview) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        preview.innerHTML = `<img src="${e.target.result}" alt="ID Preview">`;
                        preview.classList.remove('hidden');
                    };
                    reader.readAsDataURL(this.files[0]);
                    document.getElementById('vfIdUploadArea').style.borderColor = '#238636';
                }
            });
        }

        // Reason char count
        const vfReason = document.getElementById('vfReason');
        if (vfReason) {
            vfReason.addEventListener('input', function() {
                const countEl = document.getElementById('vfReasonCount');
                if (countEl) countEl.textContent = this.value.length;
            });
        }

        // Verification form submit
        const vfForm = document.getElementById('verificationForm');
        if (vfForm) {
            vfForm.addEventListener('submit', async function(e) {
                e.preventDefault();
                const submitBtn = document.getElementById('vfSubmitBtn');
                const fullName = document.getElementById('vfFullName')?.value?.trim();
                const knownAs = document.getElementById('vfKnownAs')?.value?.trim();
                const category = document.querySelector('input[name="vfCategory"]:checked')?.value;
                const link1 = document.getElementById('vfLink1')?.value?.trim();
                const link2 = document.getElementById('vfLink2')?.value?.trim();
                const link3 = document.getElementById('vfLink3')?.value?.trim();
                const reason = document.getElementById('vfReason')?.value?.trim();
                const agreed = document.getElementById('vfAgree')?.checked;
                const idFile = document.getElementById('vfIdFile')?.files?.[0];

                if (!fullName) { showToast('Please enter your full name'); return; }
                if (!agreed) { showToast('Please agree to the terms'); return; }
                if (!link1) { showToast('Please provide at least one link'); return; }

                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';

                try {
                    let idPhotoURL = '';
                    // Upload ID photo to Firebase Storage if available
                    if (idFile && typeof firebase !== 'undefined' && firebase.storage) {
                        try {
                            const storageRef = firebase.storage().ref();
                            const idRef = storageRef.child(`verification-ids/${currentUser?.uid || Date.now()}_${idFile.name}`);
                            await idRef.put(idFile);
                            idPhotoURL = await idRef.getDownloadURL();
                        } catch (uploadErr) {
                            console.warn('ID upload failed, continuing without:', uploadErr.message);
                        }
                    }

                    const requestData = {
                        userId: currentUser?.uid || 'demo-user',
                        username: userProfile?.username || 'unknown',
                        email: currentUser?.email || '',
                        fullName,
                        knownAs,
                        category,
                        links: [link1, link2, link3].filter(Boolean),
                        reason,
                        idPhotoURL,
                        status: 'pending',
                        submittedAt: new Date().toISOString(),
                        reviewedAt: null,
                        reviewedBy: null
                    };

                    // Save to Firestore
                    if (firebaseDb) {
                        await firebaseDb.collection('verificationRequests').doc(currentUser?.uid || 'demo-user').set(requestData);
                    }

                    // Also save locally
                    localStorage.setItem('rbVerificationRequest', JSON.stringify(requestData));

                    showToast('Verification request submitted! ✅');
                    vfForm.classList.add('hidden');
                    const statusEl = document.getElementById('verificationStatus');
                    if (statusEl) statusEl.classList.remove('hidden');
                } catch (err) {
                    console.error('Verification submit error:', err);
                    showToast('Error submitting request. Please try again.');
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit Verification Request';
                }
            });
        }
    }

    // Check existing verification status
    _checkVerificationStatus();

    modal.classList.remove('hidden');
}

// Check if user has a pending/approved verification request
async function _checkVerificationStatus() {
    const form = document.getElementById('verificationForm');
    const statusEl = document.getElementById('verificationStatus');
    const alreadyEl = document.getElementById('verificationAlreadyVerified');

    // If user is already verified
    const username = userProfile?.username || '';
    if (typeof VERIFIED_USERNAMES !== 'undefined' && VERIFIED_USERNAMES.has && VERIFIED_USERNAMES.has(username)) {
        if (form) form.classList.add('hidden');
        if (statusEl) statusEl.classList.add('hidden');
        if (alreadyEl) alreadyEl.classList.remove('hidden');
        return;
    }

    // Check local storage first
    const localReq = localStorage.getItem('rbVerificationRequest');
    if (localReq) {
        try {
            const req = JSON.parse(localReq);
            if (req.status === 'pending') {
                if (form) form.classList.add('hidden');
                if (statusEl) statusEl.classList.remove('hidden');
                if (alreadyEl) alreadyEl.classList.add('hidden');
                return;
            } else if (req.status === 'approved') {
                if (form) form.classList.add('hidden');
                if (statusEl) statusEl.classList.add('hidden');
                if (alreadyEl) alreadyEl.classList.remove('hidden');
                return;
            }
        } catch (e) { /* ignore */ }
    }

    // Check Firestore
    if (firebaseDb && currentUser?.uid) {
        try {
            const doc = await firebaseDb.collection('verificationRequests').doc(currentUser.uid).get();
            if (doc.exists) {
                const data = doc.data();
                localStorage.setItem('rbVerificationRequest', JSON.stringify(data));
                if (data.status === 'pending') {
                    if (form) form.classList.add('hidden');
                    if (statusEl) statusEl.classList.remove('hidden');
                    if (alreadyEl) alreadyEl.classList.add('hidden');
                    return;
                } else if (data.status === 'approved') {
                    if (form) form.classList.add('hidden');
                    if (statusEl) statusEl.classList.add('hidden');
                    if (alreadyEl) alreadyEl.classList.remove('hidden');
                    return;
                } else if (data.status === 'denied') {
                    // Allow re-application
                    if (form) form.classList.remove('hidden');
                    if (statusEl) statusEl.classList.add('hidden');
                    if (alreadyEl) alreadyEl.classList.add('hidden');
                    showToast('Your previous request was denied. You may re-apply.');
                    return;
                }
            }
        } catch (e) { console.warn('Could not check verification status:', e.message); }
    }

    // No request - show form
    if (form) form.classList.remove('hidden');
    if (statusEl) statusEl.classList.add('hidden');
    if (alreadyEl) alreadyEl.classList.add('hidden');
}

function saveSettings() {
    const bio = document.getElementById('bioInput')?.value || '';
    const displayName = document.getElementById('displayNameInput')?.value || '';

    if (userProfile) {
        userProfile.bio = bio;
        if (displayName) userProfile.displayName = displayName;
        const updateData = { bio };
        if (displayName) updateData.displayName = displayName;
        saveUserData(updateData);
        // Update nav
        updateUI();
    }

    // Save app settings to localStorage
    const settings = {
        darkMode: document.getElementById('darkModeToggle')?.checked || false,
        fontSize: document.getElementById('fontSizeSelect')?.value || 'medium',
        pushNotif: document.getElementById('pushNotifToggle')?.checked !== false,
        dmNotif: document.getElementById('dmNotifToggle')?.checked !== false,
        dailyReminder: document.getElementById('dailyVerseReminder')?.checked !== false,
        privateAccount: document.getElementById('privateAccountToggle')?.checked || false,
        allowDMs: document.getElementById('allowDMsToggle')?.checked !== false
    };
    localStorage.setItem('rbSettings', JSON.stringify(settings));

    // Apply settings immediately
    applyAppSettings(settings);

    showToast('Settings saved!');
    document.getElementById('settingsModal')?.classList.add('hidden');
}

function applyAppSettings(settings) {
    if (!settings) settings = JSON.parse(localStorage.getItem('rbSettings') || '{}');

    // Dark mode
    document.body.classList.toggle('dark-mode', settings.darkMode || false);

    // Font size
    const size = settings.fontSize || 'medium';
    document.documentElement.style.fontSize = size === 'small' ? '14px' : size === 'large' ? '18px' : '16px';
}

// Apply saved settings on load
try { applyAppSettings(); } catch(e) {}

async function handleProfilePicChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Compress image before storing
    const reader = new FileReader();
    reader.onload = async (event) => {
        let imgData = event.target?.result;

        // Resize if needed (max 256px for profile pics)
        try {
            const img = new Image();
            img.src = imgData;
            await new Promise(r => img.onload = r);
            const canvas = document.createElement('canvas');
            const maxSize = 256;
            let w = img.width, h = img.height;
            if (w > maxSize || h > maxSize) {
                if (w > h) { h = Math.round(h * maxSize / w); w = maxSize; }
                else { w = Math.round(w * maxSize / h); h = maxSize; }
            }
            canvas.width = w; canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            imgData = canvas.toDataURL('image/jpeg', 0.85);
        } catch(resizeErr) { /* use original */ }

        const preview = document.getElementById('settingsProfilePic');
        if (preview) preview.src = imgData;

        if (userProfile) {
            userProfile.photoURL = imgData;
            saveUserData({ photoURL: imgData });
            const navPic = document.getElementById('navProfilePic');
            if (navPic) navPic.src = imgData;
        }

        showToast('Profile photo updated!');
    };
    reader.readAsDataURL(file);
}

window.unblockUser = function(username) {
    blockedUsers = blockedUsers.filter(u => u !== username);
    saveUserData({ blockedUsers });
    openSettings();
};

// ==================== DISCORD-STYLE DM INBOX ====================

// In-memory conversation store (synced with Firestore when available)
let dmConversations = [];
let currentThreadId = null;
let starredConversations = new Set(JSON.parse(localStorage.getItem('rbStarredDMs') || '[]'));
let currentInboxView = 'inbox';
let draftsStore = JSON.parse(localStorage.getItem('rbDrafts') || '[]');
let scheduledStore = JSON.parse(localStorage.getItem('rbScheduled') || '[]');
let spamStore = JSON.parse(localStorage.getItem('rbSpam') || '[]');

// Initialize the inbox system
function initInbox() {
    console.log('✓ Initializing Discord-style inbox');

    // Open inbox
    document.getElementById('messagesBtn')?.addEventListener('click', () => openInbox());

    // Close
    document.getElementById('closeMessages')?.addEventListener('click', () => {
        document.getElementById('messagesModal')?.classList.add('hidden');
    });

    // Compose buttons
    document.getElementById('composeBtn')?.addEventListener('click', () => showInboxView('compose'));
    document.getElementById('dcStartConvBtn')?.addEventListener('click', () => showInboxView('compose'));
    document.getElementById('composeBackBtn')?.addEventListener('click', () => showInboxView('list'));
    document.getElementById('composeDiscardBtn')?.addEventListener('click', () => {
        document.getElementById('composeTo').value = '';
        document.getElementById('composeBody').value = '';
        document.getElementById('scheduleRow')?.classList.add('hidden');
        showInboxView('list');
    });

    // Back from thread (mobile)
    document.getElementById('inboxBackBtn')?.addEventListener('click', () => {
        document.querySelector('.dc-sidebar')?.classList.remove('thread-open');
        showInboxView('list');
    });

    // Folder nav buttons
    document.querySelectorAll('.dc-folder-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.dc-folder-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentInboxView = btn.dataset.inboxView;
            showInboxView('list');
            renderInboxList();
        });
    });

    // Send message in thread
    document.getElementById('inboxSendBtn')?.addEventListener('click', sendInboxMessage);
    document.getElementById('inboxReplyInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendInboxMessage(); }
    });

    // Auto-resize reply textarea
    document.getElementById('inboxReplyInput')?.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });

    // Compose send
    document.getElementById('composeSendBtn')?.addEventListener('click', sendComposeMessage);

    // Compose user search
    document.getElementById('composeTo')?.addEventListener('input', debounceComposeSearch);

    // Star / spam / delete in thread
    document.getElementById('threadStarBtn')?.addEventListener('click', toggleThreadStar);
    document.getElementById('threadSpamBtn')?.addEventListener('click', () => {
        if (currentThreadId) markAsSpam(currentThreadId);
    });
    document.getElementById('threadDeleteBtn')?.addEventListener('click', deleteThread);

    // Schedule toggle
    document.getElementById('scheduleToggleBtn')?.addEventListener('click', () => {
        const row = document.getElementById('scheduleRow');
        row?.classList.toggle('hidden');
        if (!row?.classList.contains('hidden')) {
            // Default to 1 hour from now
            const dt = new Date(Date.now() + 3600000);
            const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            document.getElementById('scheduleTime').value = local;
        }
    });

    // Save Draft
    document.getElementById('saveDraftBtn')?.addEventListener('click', saveDraft);

    // Inbox search
    document.getElementById('inboxSearchInput')?.addEventListener('input', () => renderInboxList());

    // Close on outside click
    document.getElementById('messagesModal')?.addEventListener('click', (e) => {
        if (e.target.id === 'messagesModal') {
            document.getElementById('messagesModal')?.classList.add('hidden');
        }
    });

    // Process scheduled messages every minute
    setInterval(processScheduledMessages, 60000);
    processScheduledMessages();
}

function openInbox() {
    document.getElementById('messagesModal')?.classList.remove('hidden');
    showInboxView('list');
    loadInboxConversations();
    updateFolderBadges();
}

function showInboxView(view) {
    const sidebar = document.querySelector('.dc-sidebar');
    const emptyState = document.getElementById('dcEmptyState');
    const threadHeader = document.getElementById('dcThreadHeader');
    const threadMsgs = document.getElementById('inboxThreadMessages');
    const replyBar = document.getElementById('dcReplyBar');
    const composeView = document.getElementById('inboxComposeView');

    // Hide everything in main area first
    emptyState?.classList.add('hidden');
    threadHeader?.classList.add('hidden');
    threadMsgs?.classList.add('hidden');
    replyBar?.classList.add('hidden');
    composeView?.classList.add('hidden');

    if (view === 'list') {
        sidebar?.classList.remove('thread-open');
        emptyState?.classList.remove('hidden');
        currentThreadId = null;
    } else if (view === 'thread') {
        sidebar?.classList.add('thread-open');
        threadHeader?.classList.remove('hidden');
        threadMsgs?.classList.remove('hidden');
        replyBar?.classList.remove('hidden');
    } else if (view === 'compose') {
        sidebar?.classList.add('thread-open');
        composeView?.classList.remove('hidden');
        document.getElementById('composeTo').value = '';
        document.getElementById('composeBody').value = '';
        document.getElementById('scheduleRow')?.classList.add('hidden');
        document.getElementById('composeSuggestions')?.classList.add('hidden');
        setTimeout(() => document.getElementById('composeTo')?.focus(), 100);
    }
}

async function loadInboxConversations() {
    const username = userProfile?.username || 'demouserthroughchrist';

    if (firebaseDb) {
        try {
            const snap = await firebaseDb.collection('conversations')
                .where('participants', 'array-contains', username)
                .orderBy('lastMessageAt', 'desc')
                .limit(50)
                .get();

            dmConversations = snap.docs.map(doc => {
                const data = doc.data();
                const otherUser = data.participants?.find(p => p !== username) || 'Unknown';
                return {
                    id: doc.id,
                    ...data,
                    otherUser,
                    lastMessageAt: data.lastMessageAt?.toDate?.() || new Date(),
                    unreadCount: data[`unreadBy_${username}`] || 0
                };
            });

            // Enrich with user data
            for (const conv of dmConversations) {
                if (!conv.otherDisplayName || conv.otherDisplayName === conv.otherUser) {
                    try {
                        const userSnap = await firebaseDb.collection('users')
                            .where('username', '==', conv.otherUser).limit(1).get();
                        if (!userSnap.empty) {
                            const ud = userSnap.docs[0].data();
                            conv.otherDisplayName = ud.displayName || conv.otherUser;
                            conv.otherUserPhoto = ud.photoURL || DEFAULT_PROFILE_PIC;
                        }
                    } catch(e) { /* use defaults */ }
                }
                if (mockUsers[conv.otherUser]) {
                    conv.otherDisplayName = conv.otherDisplayName || mockUsers[conv.otherUser].displayName;
                    conv.otherUserPhoto = conv.otherUserPhoto || mockUsers[conv.otherUser].photoURL;
                }
            }
        } catch(e) {
            console.warn('Could not load conversations:', e.message);
            loadDemoConversations();
        }
    } else {
        loadDemoConversations();
    }

    renderInboxList();
    updateInboxBadge();
}

function loadDemoConversations() {
    const myUsername = userProfile?.username || 'demouserthroughchrist';
    dmConversations = [
        {
            id: 'conv-1', participants: [myUsername, 'alvinthroughchrist'],
            otherUser: 'alvinthroughchrist', otherUserPhoto: DEFAULT_PROFILE_PIC,
            otherDisplayName: 'Alvin Through Christ',
            lastMessage: 'Welcome to Resurrection Bible! God bless you. 🙏',
            lastMessageBy: 'alvinthroughchrist', lastMessageAt: new Date(Date.now() - 3600000), unreadCount: 1
        },
        {
            id: 'conv-2', participants: [myUsername, 'resurrectionthroughchrist'],
            otherUser: 'resurrectionthroughchrist', otherUserPhoto: DEFAULT_PROFILE_PIC,
            otherDisplayName: 'Resurrection Through Christ',
            lastMessage: 'Thank you for joining our community!',
            lastMessageBy: 'resurrectionthroughchrist', lastMessageAt: new Date(Date.now() - 86400000), unreadCount: 0
        },
        {
            id: 'conv-3', participants: [myUsername, 'faithfulthroughchrist'],
            otherUser: 'faithfulthroughchrist', otherUserPhoto: DEFAULT_PROFILE_PIC,
            otherDisplayName: 'Walking by Faith',
            lastMessage: 'Have you read Psalm 91 today? It is powerful!',
            lastMessageBy: 'faithfulthroughchrist', lastMessageAt: new Date(Date.now() - 172800000), unreadCount: 1
        }
    ];
}

function renderInboxList() {
    const container = document.getElementById('inboxConversations');
    if (!container) return;

    const searchQuery = document.getElementById('inboxSearchInput')?.value.toLowerCase() || '';
    const myUsername = userProfile?.username || 'demouserthroughchrist';

    // Handle special folder views
    if (currentInboxView === 'drafts') { renderDraftsList(container); return; }
    if (currentInboxView === 'scheduled') { renderScheduledList(container); return; }
    if (currentInboxView === 'spam') { renderSpamList(container); return; }
    if (currentInboxView === 'outbox') { renderOutboxList(container); return; }

    let filtered = dmConversations.map(conv => {
        const otherUser = conv.otherUser || conv.participants?.find(p => p !== myUsername) || 'Unknown';
        return { ...conv, otherUser };
    });

    if (currentInboxView === 'starred') {
        filtered = filtered.filter(c => starredConversations.has(c.id));
    } else if (currentInboxView === 'sent') {
        filtered = filtered.filter(c => c.lastMessageBy === myUsername);
        // Also include delivered scheduled messages
        if (sentMessagesStore.length > 0) {
            const sentScheduled = sentMessagesStore.map(s => ({
                id: 'sent-sched-' + s.id,
                otherUser: s.to,
                otherDisplayName: s.to,
                otherUserPhoto: DEFAULT_PROFILE_PIC,
                lastMessage: s.body,
                lastMessageBy: myUsername,
                lastMessageAt: new Date(s.sentAt),
                wasScheduled: true,
                scheduledAt: s.scheduledAt
            }));
            filtered = [...filtered, ...sentScheduled];
            filtered.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
        }
    }

    if (searchQuery) {
        filtered = filtered.filter(c =>
            (c.otherUser || '').toLowerCase().includes(searchQuery) ||
            (c.otherDisplayName || '').toLowerCase().includes(searchQuery) ||
            (c.lastMessage || '').toLowerCase().includes(searchQuery)
        );
    }

    if (filtered.length === 0) {
        const emptyTexts = {
            inbox: 'No messages yet', sent: 'No sent messages', starred: 'No starred messages',
        };
        container.innerHTML = `
            <div class="inbox-empty">
                <i class="far fa-comment-dots"></i>
                <p>${emptyTexts[currentInboxView] || 'Nothing here'}</p>
                <span>${currentInboxView === 'inbox' ? 'Start a conversation!' : ''}</span>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map(conv => {
        const isUnread = (conv.unreadCount || 0) > 0 && conv.lastMessageBy !== myUsername;
        const isStarred = starredConversations.has(conv.id);
        const timeStr = conv.lastMessageAt ? formatTimeAgo(conv.lastMessageAt) : '';
        const initial = (conv.otherDisplayName || conv.otherUser || '?')[0].toUpperCase();

        return `
            <div class="dc-conv-row ${isUnread ? 'unread' : ''}" onclick="openInboxThread('${conv.id}')">
                <div class="dc-conv-avatar-wrap">
                    <img src="${conv.otherUserPhoto || DEFAULT_PROFILE_PIC}" class="dc-conv-avatar" onerror="this.style.display='none'">
                    <span class="dc-conv-online"></span>
                </div>
                <div class="dc-conv-info">
                    <div class="dc-conv-meta">
                        <strong>${conv.otherDisplayName || conv.otherUser}</strong>
                        ${conv.wasScheduled ? '<span class="dc-scheduled-badge"><i class="fas fa-clock"></i> Scheduled</span>' : ''}
                        <span class="dc-conv-time">${timeStr}</span>
                    </div>
                    <div class="dc-conv-preview">${escapeHtml(conv.lastMessage || 'No messages')}</div>
                </div>
                ${isUnread ? '<span class="dc-badge dc-unread-dot">●</span>' : ''}
                ${isStarred ? '<i class="fas fa-star" style="color:#f7b32b;font-size:12px;margin-left:4px;"></i>' : ''}
            </div>
        `;
    }).join('');
}

// ===== Drafts =====
function saveDraft() {
    const to = document.getElementById('composeTo')?.value.trim();
    const body = document.getElementById('composeBody')?.value.trim();
    if (!body) { showToast('Nothing to save'); return; }

    const draft = { id: 'draft-' + Date.now(), to, body, savedAt: new Date().toISOString() };
    draftsStore.push(draft);
    localStorage.setItem('rbDrafts', JSON.stringify(draftsStore));
    showToast('Draft saved!');
    updateFolderBadges();
    showInboxView('list');

    // Also save to Firestore
    if (firebaseDb && currentUser) {
        firebaseDb.collection('users').doc(currentUser.uid).collection('drafts').doc(draft.id).set(draft).catch(() => {});
    }
}

function renderDraftsList(container) {
    if (draftsStore.length === 0) {
        container.innerHTML = '<div class="inbox-empty"><i class="fas fa-file-pen"></i><p>No drafts</p></div>';
        return;
    }
    container.innerHTML = draftsStore.map(d => `
        <div class="dc-conv-row" onclick="openDraft('${d.id}')">
            <div class="dc-conv-avatar-wrap"><i class="fas fa-file-pen" style="font-size:24px;color:#5865f2;"></i></div>
            <div class="dc-conv-info">
                <div class="dc-conv-meta"><strong>To: ${d.to || '(no recipient)'}</strong><span class="dc-conv-time">${formatTimeAgo(new Date(d.savedAt))}</span></div>
                <div class="dc-conv-preview">${escapeHtml(d.body.substring(0, 80))}</div>
            </div>
            <button class="dc-action-btn" onclick="event.stopPropagation(); deleteDraft('${d.id}')" title="Delete"><i class="fas fa-trash-can" style="color:#f04747;"></i></button>
        </div>
    `).join('');
}

window.openDraft = function(id) {
    const draft = draftsStore.find(d => d.id === id);
    if (!draft) return;
    showInboxView('compose');
    setTimeout(() => {
        document.getElementById('composeTo').value = draft.to || '';
        document.getElementById('composeBody').value = draft.body || '';
    }, 50);
    // Remove draft after opening
    deleteDraft(id);
};

window.deleteDraft = function(id) {
    draftsStore = draftsStore.filter(d => d.id !== id);
    localStorage.setItem('rbDrafts', JSON.stringify(draftsStore));
    if (firebaseDb && currentUser) {
        firebaseDb.collection('users').doc(currentUser.uid).collection('drafts').doc(id).delete().catch(() => {});
    }
    updateFolderBadges();
    if (currentInboxView === 'drafts') renderInboxList();
};

// ===== Scheduled Messages =====
function scheduleMessage(to, body, sendAt) {
    const msg = { id: 'sched-' + Date.now(), to, body, sendAt: sendAt.toISOString(), createdAt: new Date().toISOString() };
    scheduledStore.push(msg);
    localStorage.setItem('rbScheduled', JSON.stringify(scheduledStore));
    showToast('Message scheduled for ' + sendAt.toLocaleString());
    updateFolderBadges();

    if (firebaseDb && currentUser) {
        firebaseDb.collection('users').doc(currentUser.uid).collection('scheduled').doc(msg.id).set(msg).catch(() => {});
    }
}

function renderScheduledList(container) {
    if (scheduledStore.length === 0) {
        container.innerHTML = '<div class="inbox-empty"><i class="fas fa-clock"></i><p>No scheduled messages</p></div>';
        return;
    }
    container.innerHTML = scheduledStore.map(s => `
        <div class="dc-conv-row">
            <div class="dc-conv-avatar-wrap"><i class="fas fa-clock" style="font-size:24px;color:#faa61a;"></i></div>
            <div class="dc-conv-info">
                <div class="dc-conv-meta"><strong>To: ${s.to || '(unknown)'}</strong><span class="dc-conv-time">${new Date(s.sendAt).toLocaleString()}</span></div>
                <div class="dc-conv-preview">${escapeHtml(s.body.substring(0, 80))}</div>
            </div>
            <button class="dc-action-btn" onclick="event.stopPropagation(); cancelScheduled('${s.id}')" title="Cancel"><i class="fas fa-times-circle" style="color:#f04747;"></i></button>
        </div>
    `).join('');
}

window.cancelScheduled = function(id) {
    scheduledStore = scheduledStore.filter(s => s.id !== id);
    localStorage.setItem('rbScheduled', JSON.stringify(scheduledStore));
    if (firebaseDb && currentUser) {
        firebaseDb.collection('users').doc(currentUser.uid).collection('scheduled').doc(id).delete().catch(() => {});
    }
    updateFolderBadges();
    if (currentInboxView === 'scheduled') renderInboxList();
    showToast('Scheduled message cancelled');
};

// Sent messages store (scheduled messages that have been delivered)
let sentMessagesStore = JSON.parse(localStorage.getItem('rbSentMessages') || '[]');

function processScheduledMessages() {
    const now = Date.now();
    const due = scheduledStore.filter(s => new Date(s.sendAt).getTime() <= now);
    if (due.length === 0) return;

    due.forEach(async s => {
        // Send the message
        const myUsername = userProfile?.username || 'demouserthroughchrist';
        let existingConv = dmConversations.find(c => c.participants?.includes(s.to) && c.participants?.includes(myUsername));

        if (existingConv) {
            // Add to existing conversation
            if (firebaseDb) {
                try {
                    await firebaseDb.collection('conversations').doc(existingConv.id).collection('messages').add({
                        sender: myUsername, text: s.body, sentAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await firebaseDb.collection('conversations').doc(existingConv.id).update({
                        lastMessage: s.body, lastMessageBy: myUsername,
                        lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
                        [`unreadBy_${s.to}`]: firebase.firestore.FieldValue.increment(1)
                    });
                } catch(e) { console.warn('Scheduled send error:', e); }
            }
        } else {
            // Create new conversation
            const convId = 'conv-' + Date.now();
            if (firebaseDb) {
                try {
                    await firebaseDb.collection('conversations').doc(convId).set({
                        participants: [myUsername, s.to],
                        lastMessage: s.body, lastMessageBy: myUsername,
                        lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
                        createdAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                    await firebaseDb.collection('conversations').doc(convId).collection('messages').add({
                        sender: myUsername, text: s.body, sentAt: firebase.firestore.FieldValue.serverTimestamp()
                    });
                } catch(e) { console.warn('Scheduled conv create error:', e); }
            }
        }

        // Move to sent messages store
        sentMessagesStore.push({
            id: s.id,
            to: s.to,
            body: s.body,
            scheduledAt: s.sendAt,
            sentAt: new Date().toISOString(),
            wasScheduled: true
        });
        localStorage.setItem('rbSentMessages', JSON.stringify(sentMessagesStore));
    });

    // Remove sent from scheduled
    scheduledStore = scheduledStore.filter(s => new Date(s.sendAt).getTime() > now);
    localStorage.setItem('rbScheduled', JSON.stringify(scheduledStore));
    updateFolderBadges();
    // Refresh sent view if active
    if (currentInboxView === 'sent') renderInboxList();
}

// ===== Spam =====
function renderSpamList(container) {
    if (spamStore.length === 0) {
        container.innerHTML = '<div class="inbox-empty"><i class="fas fa-shield-halved"></i><p>No spam</p><span>Clean inbox!</span></div>';
        return;
    }
    container.innerHTML = spamStore.map(s => `
        <div class="dc-conv-row">
            <div class="dc-conv-avatar-wrap"><i class="fas fa-shield-halved" style="font-size:24px;color:#f04747;"></i></div>
            <div class="dc-conv-info">
                <div class="dc-conv-meta"><strong>${s.from || 'Unknown'}</strong><span class="dc-conv-time">${formatTimeAgo(new Date(s.date))}</span></div>
                <div class="dc-conv-preview">${escapeHtml((s.text || '').substring(0, 80))}</div>
            </div>
            <button class="dc-action-btn" onclick="event.stopPropagation(); removeSpam('${s.id}')" title="Delete"><i class="fas fa-trash-can" style="color:#f04747;"></i></button>
        </div>
    `).join('');
}

window.markAsSpam = function(convId) {
    const conv = dmConversations.find(c => c.id === convId);
    if (!conv) return;
    // Prevent marking admins/verified users as spam
    const otherUser = conv.otherUser || '';
    if (typeof isAdminUser === 'function' && isAdminUser(otherUser)) {
        showToast('Cannot mark verified users as spam');
        return;
    }
    if (typeof VERIFIED_USERNAMES !== 'undefined' && VERIFIED_USERNAMES.has?.(otherUser)) {
        showToast('Cannot mark verified users as spam');
        return;
    }
    spamStore.push({ id: convId, from: conv.otherUser, text: conv.lastMessage, date: new Date().toISOString() });
    localStorage.setItem('rbSpam', JSON.stringify(spamStore));
    dmConversations = dmConversations.filter(c => c.id !== convId);
    if (firebaseDb) {
        try { firebaseDb.collection('conversations').doc(convId).update({ spam: true }); } catch(e) {}
    }
    updateFolderBadges();
    showInboxView('list');
    renderInboxList();
    showToast('Marked as spam');
};

window.removeSpam = function(id) {
    spamStore = spamStore.filter(s => s.id !== id);
    localStorage.setItem('rbSpam', JSON.stringify(spamStore));
    updateFolderBadges();
    if (currentInboxView === 'spam') renderInboxList();
};

// ===== Outbox =====
function renderOutboxList(container) {
    const myUsername = userProfile?.username || 'demouserthroughchrist';
    const sent = dmConversations.filter(c => c.lastMessageBy === myUsername);
    if (sent.length === 0) {
        container.innerHTML = '<div class="inbox-empty"><i class="fas fa-share-from-square"></i><p>No outgoing messages</p></div>';
        return;
    }
    container.innerHTML = sent.map(conv => `
        <div class="dc-conv-row" onclick="openInboxThread('${conv.id}')">
            <div class="dc-conv-avatar-wrap">
                <img src="${conv.otherUserPhoto || DEFAULT_PROFILE_PIC}" class="dc-conv-avatar">
            </div>
            <div class="dc-conv-info">
                <div class="dc-conv-meta"><strong>${conv.otherDisplayName || conv.otherUser}</strong><span class="dc-conv-time">${formatTimeAgo(conv.lastMessageAt)}</span></div>
                <div class="dc-conv-preview"><i class="fas fa-reply" style="margin-right:4px;opacity:.5;"></i>${escapeHtml(conv.lastMessage || '')}</div>
            </div>
        </div>
    `).join('');
}

// ===== Badges =====
function updateFolderBadges() {
    const set = (id, count) => {
        const el = document.getElementById(id);
        if (el) { el.textContent = count > 0 ? count : ''; el.style.display = count > 0 ? '' : 'none'; }
    };
    set('draftsBadge', draftsStore.length);
    set('scheduledBadge', scheduledStore.length);
    set('spamBadge', spamStore.length);
}

function updateInboxBadge() {
    const badge = document.getElementById('inboxBadge');
    const navBadge = document.getElementById('messageBadge');
    const myUsername = userProfile?.username || 'demouserthroughchrist';
    const unreadCount = dmConversations.reduce((sum, c) =>
        sum + ((c.unreadCount || 0) > 0 && c.lastMessageBy !== myUsername ? 1 : 0), 0
    );

    if (badge) { badge.textContent = unreadCount > 0 ? unreadCount : ''; badge.style.display = unreadCount > 0 ? '' : 'none'; }
    if (navBadge) { navBadge.textContent = unreadCount; navBadge.classList.toggle('hidden', unreadCount === 0); }
}

// ===== Open Thread =====
window.openInboxThread = async function(convId) {
    currentThreadId = convId;
    const conv = dmConversations.find(c => c.id === convId);
    if (!conv) return;

    const myUsername = userProfile?.username || 'demouserthroughchrist';
    const otherUser = conv.otherUser || conv.participants?.find(p => p !== myUsername) || 'Unknown';

    showInboxView('thread');

    // Set header
    const avatar = document.getElementById('inboxThreadAvatar');
    if (avatar) avatar.src = conv.otherUserPhoto || DEFAULT_PROFILE_PIC;
    const nameEl = document.getElementById('inboxThreadName');
    if (nameEl) nameEl.textContent = conv.otherDisplayName || otherUser;
    const handleEl = document.getElementById('inboxThreadHandle');
    if (handleEl) handleEl.textContent = '@' + otherUser;

    // Star state
    const starBtn = document.getElementById('threadStarBtn');
    if (starBtn) {
        const isStarred = starredConversations.has(convId);
        starBtn.innerHTML = `<i class="${isStarred ? 'fas' : 'far'} fa-star" style="color:${isStarred ? '#f7b32b' : ''}"></i>`;
    }

    // Click on user name to see profile
    document.getElementById('inboxThreadUser').onclick = () => {
        document.getElementById('messagesModal')?.classList.add('hidden');
        openUserProfileFromUsername(otherUser);
    };

    // Mark as read locally
    conv.unreadCount = 0;
    updateInboxBadge();

    // Load messages
    const msgContainer = document.getElementById('inboxThreadMessages');
    msgContainer.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100%;color:#72767d;"><i class="fas fa-spinner fa-spin" style="margin-right:8px;"></i> Loading messages...</div>';

    let messages = [];
    if (firebaseDb) {
        try {
            const snap = await firebaseDb.collection('conversations').doc(convId)
                .collection('messages').orderBy('sentAt', 'asc').limit(100).get();
            messages = snap.docs.map(d => ({ id: d.id, ...d.data(), sentAt: d.data().sentAt?.toDate?.() || new Date() }));
        } catch(e) { console.warn('Could not load messages:', e.message); }
    }

    if (messages.length === 0) {
        messages = [{ sender: otherUser, text: conv.lastMessage || 'Hello!', sentAt: conv.lastMessageAt || new Date() }];
    }

    renderThreadMessages(messages, myUsername, otherUser, conv.otherUserPhoto);

    // Mark read in Firestore
    if (firebaseDb) {
        try {
            await firebaseDb.collection('conversations').doc(convId).update({ [`unreadBy_${myUsername}`]: 0 });
            // Also mark individual messages as read
            const unreadSnap = await firebaseDb.collection('conversations').doc(convId)
                .collection('messages').where('sender', '!=', myUsername).get();
            const batch = firebaseDb.batch();
            unreadSnap.docs.forEach(doc => {
                if (!doc.data().readAt) {
                    batch.update(doc.ref, { readAt: firebase.firestore.FieldValue.serverTimestamp(), readBy: myUsername });
                }
            });
            await batch.commit();
        } catch(e) { /* ignore */ }
    }
};

function renderThreadMessages(messages, myUsername, otherUser, otherPhoto) {
    const container = document.getElementById('inboxThreadMessages');
    if (!container) return;

    if (messages.length === 0) {
        container.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100%;color:#72767d;"><p>No messages yet. Say hello! 👋</p></div>';
        return;
    }

    container.innerHTML = messages.map(msg => {
        const isSent = msg.sender === myUsername;
        const senderName = isSent ? (userProfile?.displayName || myUsername) : (otherUser);
        const senderPhoto = isSent ? (userProfile?.photoURL || DEFAULT_PROFILE_PIC) : (otherPhoto || DEFAULT_PROFILE_PIC);
        const time = msg.sentAt instanceof Date ? msg.sentAt : new Date(msg.sentAt);
        const timeStr = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const dateStr = time.toLocaleDateString();
        const readIcon = isSent && msg.readAt ? '<i class="fas fa-check-double" style="color:#5865f2;font-size:11px;margin-left:6px;" title="Read"></i>' :
                         isSent ? '<i class="fas fa-check" style="color:#72767d;font-size:11px;margin-left:6px;" title="Sent"></i>' : '';

        return `
            <div class="dc-msg ${isSent ? 'dc-msg-sent' : ''}">
                <img src="${senderPhoto}" class="dc-msg-avatar" onerror="this.src='${DEFAULT_PROFILE_PIC}'">
                <div class="dc-msg-body">
                    <div class="dc-msg-header">
                        <strong class="dc-msg-name">${escapeHtml(senderName)}</strong>
                        <span class="dc-msg-time">${dateStr} ${timeStr}</span>
                        ${readIcon}
                    </div>
                    <div class="dc-msg-text">${escapeHtml(msg.text)}</div>
                </div>
            </div>
        `;
    }).join('');

    setTimeout(() => container.scrollTop = container.scrollHeight, 50);
}

async function sendInboxMessage() {
    const input = document.getElementById('inboxReplyInput');
    const text = input?.value.trim();
    if (!text || !currentThreadId) return;

    const myUsername = userProfile?.username || 'demouserthroughchrist';
    const conv = dmConversations.find(c => c.id === currentThreadId);
    if (!conv) return;

    input.value = '';
    input.style.height = 'auto';

    // Add message to UI immediately (Discord style)
    const msgContainer = document.getElementById('inboxThreadMessages');
    const msgEl = document.createElement('div');
    msgEl.className = 'dc-msg dc-msg-sent';
    msgEl.innerHTML = `
        <img src="${userProfile?.photoURL || DEFAULT_PROFILE_PIC}" class="dc-msg-avatar">
        <div class="dc-msg-body">
            <div class="dc-msg-header">
                <strong class="dc-msg-name">${escapeHtml(userProfile?.displayName || myUsername)}</strong>
                <span class="dc-msg-time">Just now</span>
                <i class="fas fa-check" style="color:#72767d;font-size:11px;margin-left:6px;" title="Sending..."></i>
            </div>
            <div class="dc-msg-text">${escapeHtml(text)}</div>
        </div>
    `;
    msgContainer?.appendChild(msgEl);
    setTimeout(() => msgContainer.scrollTop = msgContainer.scrollHeight, 50);

    // Update conversation in list
    conv.lastMessage = text;
    conv.lastMessageBy = myUsername;
    conv.lastMessageAt = new Date();

    // Persist to Firestore
    if (firebaseDb) {
        try {
            await firebaseDb.collection('conversations').doc(currentThreadId)
                .collection('messages').add({
                    sender: myUsername, text,
                    sentAt: firebase.firestore.FieldValue.serverTimestamp()
                });

            const otherUser = conv.otherUser || conv.participants?.find(p => p !== myUsername) || '';
            await firebaseDb.collection('conversations').doc(currentThreadId).update({
                lastMessage: text, lastMessageBy: myUsername,
                lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
                [`unreadBy_${otherUser}`]: firebase.firestore.FieldValue.increment(1)
            });
        } catch(e) { console.warn('Send message error:', e.message); }
    }
}

async function sendComposeMessage() {
    const toInput = document.getElementById('composeTo');
    const bodyInput = document.getElementById('composeBody');
    const recipient = toInput?.value.trim();
    const text = bodyInput?.value.trim();

    if (!recipient) { showToast('Please enter a recipient'); return; }
    if (!text) { showToast('Please write a message'); return; }

    // Check if schedule is set
    const scheduleRow = document.getElementById('scheduleRow');
    if (scheduleRow && !scheduleRow.classList.contains('hidden')) {
        const schedAt = document.getElementById('scheduleTime')?.value;
        if (schedAt) {
            const dt = new Date(schedAt);
            if (dt > new Date()) {
                scheduleMessage(recipient, text, dt);
                toInput.value = '';
                bodyInput.value = '';
                scheduleRow.classList.add('hidden');
                showInboxView('list');
                return;
            } else {
                showToast('Scheduled time must be in the future');
                return;
            }
        }
    }

    const myUsername = userProfile?.username || 'demouserthroughchrist';

    // Check if conversation already exists
    let existingConv = dmConversations.find(c =>
        c.participants?.includes(recipient) && c.participants?.includes(myUsername)
    );

    if (existingConv) {
        currentThreadId = existingConv.id;
        await openInboxThread(existingConv.id);
        document.getElementById('inboxReplyInput').value = text;
        await sendInboxMessage();
        return;
    }

    // Create new conversation
    const convId = 'conv-' + Date.now();
    const newConv = {
        id: convId, participants: [myUsername, recipient],
        otherUser: recipient, otherUserPhoto: DEFAULT_PROFILE_PIC,
        otherDisplayName: recipient, lastMessage: text,
        lastMessageBy: myUsername, lastMessageAt: new Date(), unreadCount: 0
    };

    // Try to get recipient info
    if (firebaseDb) {
        try {
            const snap = await firebaseDb.collection('users')
                .where('username', '==', recipient).limit(1).get();
            if (!snap.empty) {
                const userData = snap.docs[0].data();
                newConv.otherDisplayName = userData.displayName || recipient;
                newConv.otherUserPhoto = userData.photoURL || DEFAULT_PROFILE_PIC;
            }
        } catch(e) { /* use defaults */ }
    }
    if (mockUsers[recipient]) {
        newConv.otherDisplayName = mockUsers[recipient].displayName || recipient;
        newConv.otherUserPhoto = mockUsers[recipient].photoURL || DEFAULT_PROFILE_PIC;
    }

    dmConversations.unshift(newConv);

    // Persist to Firestore
    if (firebaseDb) {
        try {
            await firebaseDb.collection('conversations').doc(convId).set({
                participants: [myUsername, recipient],
                lastMessage: text, lastMessageBy: myUsername,
                lastMessageAt: firebase.firestore.FieldValue.serverTimestamp(),
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });
            await firebaseDb.collection('conversations').doc(convId).collection('messages').add({
                sender: myUsername, text,
                sentAt: firebase.firestore.FieldValue.serverTimestamp()
            });
        } catch(e) { console.warn('Create conversation error:', e.message); }
    }

    showToast('Message sent!');
    toInput.value = '';
    bodyInput.value = '';
    openInboxThread(convId);
}

// Compose user search with debounce
let composeSearchTimer = null;
function debounceComposeSearch() {
    clearTimeout(composeSearchTimer);
    composeSearchTimer = setTimeout(searchComposeUsers, 300);
}

async function searchComposeUsers() {
    const query = document.getElementById('composeTo')?.value.trim().toLowerCase();
    const suggestionsEl = document.getElementById('composeSuggestions');
    if (!suggestionsEl) return;

    if (!query || query.length < 2) { suggestionsEl.classList.add('hidden'); return; }

    let users = [];

    Object.values(mockUsers).forEach(u => {
        if (u.username.includes(query) || (u.displayName || '').toLowerCase().includes(query)) users.push(u);
    });

    if (firebaseDb) {
        try {
            const snap = await firebaseDb.collection('users')
                .where('username', '>=', query)
                .where('username', '<=', query + '\uf8ff')
                .limit(5).get();
            snap.docs.forEach(doc => {
                const data = doc.data();
                if (!users.find(u => u.username === data.username)) users.push(data);
            });
        } catch(e) { /* ignore */ }
    }

    if (users.length === 0) { suggestionsEl.classList.add('hidden'); return; }

    suggestionsEl.innerHTML = users.slice(0, 5).map(u => `
        <div class="compose-suggestion-item" onclick="selectComposeRecipient('${u.username}')">
            <img src="${u.photoURL || DEFAULT_PROFILE_PIC}" alt="">
            <span>@${u.username}</span>
        </div>
    `).join('');
    suggestionsEl.classList.remove('hidden');
}

window.selectComposeRecipient = function(username) {
    document.getElementById('composeTo').value = username;
    document.getElementById('composeSuggestions')?.classList.add('hidden');
    document.getElementById('composeBody')?.focus();
};

window.toggleConvStar = function(convId, btn) {
    if (starredConversations.has(convId)) {
        starredConversations.delete(convId);
        if (btn) { btn.classList.remove('starred'); btn.innerHTML = '<i class="far fa-star"></i>'; }
    } else {
        starredConversations.add(convId);
        if (btn) { btn.classList.add('starred'); btn.innerHTML = '<i class="fas fa-star"></i>'; }
    }
    localStorage.setItem('rbStarredDMs', JSON.stringify([...starredConversations]));
};

function toggleThreadStar() {
    if (!currentThreadId) return;
    const btn = document.getElementById('threadStarBtn');
    if (starredConversations.has(currentThreadId)) {
        starredConversations.delete(currentThreadId);
        btn.innerHTML = '<i class="far fa-star"></i>';
    } else {
        starredConversations.add(currentThreadId);
        btn.innerHTML = '<i class="fas fa-star" style="color:#f7b32b"></i>';
    }
    localStorage.setItem('rbStarredDMs', JSON.stringify([...starredConversations]));
}

async function deleteThread() {
    if (!currentThreadId) return;
    const yes = await rbConfirm('Delete this conversation?', { title: 'Delete Conversation', danger: true });
    if (!yes) return;

    dmConversations = dmConversations.filter(c => c.id !== currentThreadId);

    if (firebaseDb) {
        try { firebaseDb.collection('conversations').doc(currentThreadId).delete(); } catch(e) {}
    }

    currentThreadId = null;
    showInboxView('list');
    renderInboxList();
    showToast('Conversation deleted');
}

// Open DM from profile — creates/opens a thread with that user
window.openDM = function(username) {
    document.getElementById('profileModal')?.classList.add('hidden');
    openInbox();

    const myUsername = userProfile?.username || 'demouserthroughchrist';
    const existing = dmConversations.find(c =>
        c.participants?.includes(username) && c.participants?.includes(myUsername)
    );

    if (existing) {
        openInboxThread(existing.id);
    } else {
        showInboxView('compose');
        setTimeout(() => {
            const toInput = document.getElementById('composeTo');
            if (toInput) toInput.value = username;
            document.getElementById('composeBody')?.focus();
        }, 100);
    }
};

// ==================== AUDIO/VIDEO CONFERENCING ====================
let localStream = null;
let remoteStream = null;
let peerConnection = null;
let callTimerInterval = null;
let callStartTime = null;
let currentCallType = null; // 'audio' or 'video'
let isMicMuted = false;
let isCameraOff = false;
let isSpeakerOff = false;
let currentFacingMode = 'user';

const ICE_SERVERS = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' }
    ]
};

// Start a call (triggered from DM thread call buttons)
window.startCall = async function(type) {
    currentCallType = type;
    const callModal = document.getElementById('callModal');
    const videoArea = document.getElementById('callVideoArea');
    if (!callModal) return;

    // Set caller info from current DM thread
    const threadName = document.getElementById('inboxThreadName')?.textContent || 'User';
    const threadAvatar = document.getElementById('inboxThreadAvatar')?.src || DEFAULT_PROFILE_PIC;
    document.getElementById('callUserAvatar').src = threadAvatar;
    document.getElementById('callUserName').textContent = threadName;

    const statusEl = document.getElementById('callStatus');
    statusEl.textContent = 'Connecting...';
    statusEl.className = 'call-status ringing';
    document.getElementById('callTimer').textContent = '00:00';

    // Show/hide video area
    if (type === 'video') {
        videoArea?.classList.remove('hidden');
        document.getElementById('toggleVideoBtn')?.classList.add('active');
    } else {
        videoArea?.classList.add('hidden');
        document.getElementById('toggleVideoBtn')?.classList.remove('active');
    }

    // Reset button states
    isMicMuted = false;
    isCameraOff = false;
    isSpeakerOff = false;
    updateCallButtons();

    callModal.classList.remove('hidden');

    try {
        // Get user media
        const constraints = {
            audio: true,
            video: type === 'video' ? { facingMode: currentFacingMode, width: { ideal: 640 }, height: { ideal: 480 } } : false
        };
        localStream = await navigator.mediaDevices.getUserMedia(constraints);

        // Show local video preview
        if (type === 'video') {
            const localVideo = document.getElementById('localVideo');
            if (localVideo) localVideo.srcObject = localStream;
        }

        // Create peer connection
        peerConnection = new RTCPeerConnection(ICE_SERVERS);

        // Add local tracks to connection
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });

        // Handle remote stream
        remoteStream = new MediaStream();
        peerConnection.ontrack = (event) => {
            event.streams[0].getTracks().forEach(track => {
                remoteStream.addTrack(track);
            });
            const remoteVideo = document.getElementById('remoteVideo');
            if (remoteVideo) remoteVideo.srcObject = remoteStream;
        };

        // ICE candidate handling
        peerConnection.onicecandidate = (event) => {
            if (event.candidate && firebaseDb && currentThreadId) {
                firebaseDb.collection('calls').doc(currentThreadId).collection('candidates')
                    .add({ candidate: event.candidate.toJSON(), from: userProfile?.username || 'demo' })
                    .catch(() => {});
            }
        };

        // Create and send offer via Firestore signaling
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        // Store call data in Firestore for signaling
        if (firebaseDb && currentThreadId) {
            const callDoc = firebaseDb.collection('calls').doc(currentThreadId);
            await callDoc.set({
                type: type,
                caller: userProfile?.username || 'demo',
                callee: threadName,
                offer: { type: offer.type, sdp: offer.sdp },
                status: 'ringing',
                createdAt: firebase.firestore.FieldValue.serverTimestamp()
            });

            // Listen for answer
            callDoc.onSnapshot((snap) => {
                const data = snap.data();
                if (data?.answer && !peerConnection.currentRemoteDescription) {
                    peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer))
                        .catch(e => console.warn('Error setting remote desc:', e));
                }
                if (data?.status === 'connected') {
                    onCallConnected();
                }
                if (data?.status === 'ended') {
                    endCall();
                }
            });

            // Listen for ICE candidates
            callDoc.collection('candidates').onSnapshot((snap) => {
                snap.docChanges().forEach(change => {
                    if (change.type === 'added') {
                        const data = change.doc.data();
                        if (data.from !== (userProfile?.username || 'demo')) {
                            peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate))
                                .catch(e => console.warn('ICE error:', e));
                        }
                    }
                });
            });
        }

        // Simulate connection for demo mode (when no real peer)
        setTimeout(() => {
            if (statusEl.textContent === 'Connecting...') {
                onCallConnected();
            }
        }, 3000);

    } catch (err) {
        console.error('Call error:', err);
        statusEl.textContent = 'Failed to access media';
        statusEl.className = 'call-status ended';
        if (err.name === 'NotAllowedError') {
            showToast('Camera/microphone permission denied');
        } else if (err.name === 'NotFoundError') {
            showToast('No camera or microphone found');
        } else {
            showToast('Could not start call: ' + err.message);
        }
        setTimeout(() => endCall(), 2000);
    }
};

function onCallConnected() {
    const statusEl = document.getElementById('callStatus');
    if (statusEl) {
        statusEl.textContent = 'Connected';
        statusEl.className = 'call-status';
    }
    callStartTime = Date.now();
    callTimerInterval = setInterval(updateCallTimer, 1000);
}

function updateCallTimer() {
    if (!callStartTime) return;
    const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    const min = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const sec = String(elapsed % 60).padStart(2, '0');
    const timerEl = document.getElementById('callTimer');
    if (timerEl) timerEl.textContent = `${min}:${sec}`;
}

window.toggleMic = function() {
    if (!localStream) return;
    isMicMuted = !isMicMuted;
    localStream.getAudioTracks().forEach(track => { track.enabled = !isMicMuted; });
    updateCallButtons();
    showToast(isMicMuted ? 'Microphone muted' : 'Microphone unmuted');
};

window.toggleCamera = function() {
    if (!localStream) return;
    const videoTracks = localStream.getVideoTracks();
    if (videoTracks.length === 0) {
        // Upgrade from audio-only to video call
        upgradeToVideo();
        return;
    }
    isCameraOff = !isCameraOff;
    videoTracks.forEach(track => { track.enabled = !isCameraOff; });
    const videoArea = document.getElementById('callVideoArea');
    if (isCameraOff) {
        videoArea?.classList.add('hidden');
    } else {
        videoArea?.classList.remove('hidden');
    }
    updateCallButtons();
    showToast(isCameraOff ? 'Camera off' : 'Camera on');
};

async function upgradeToVideo() {
    try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: currentFacingMode } });
        const videoTrack = videoStream.getVideoTracks()[0];
        localStream.addTrack(videoTrack);

        if (peerConnection) {
            peerConnection.addTrack(videoTrack, localStream);
        }

        const localVideo = document.getElementById('localVideo');
        if (localVideo) localVideo.srcObject = localStream;

        isCameraOff = false;
        currentCallType = 'video';
        document.getElementById('callVideoArea')?.classList.remove('hidden');
        updateCallButtons();
        showToast('Camera enabled');
    } catch (e) {
        showToast('Could not enable camera');
    }
}

window.toggleSpeaker = function() {
    isSpeakerOff = !isSpeakerOff;
    const remoteVideo = document.getElementById('remoteVideo');
    if (remoteVideo) remoteVideo.muted = isSpeakerOff;
    updateCallButtons();
    showToast(isSpeakerOff ? 'Speaker off' : 'Speaker on');
};

window.switchCamera = async function() {
    if (!localStream) return;
    currentFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
    const videoTracks = localStream.getVideoTracks();
    videoTracks.forEach(track => track.stop());

    try {
        const newStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: currentFacingMode }
        });
        const newTrack = newStream.getVideoTracks()[0];

        // Replace track in peer connection
        if (peerConnection) {
            const sender = peerConnection.getSenders().find(s => s.track?.kind === 'video');
            if (sender) await sender.replaceTrack(newTrack);
        }

        // Replace in local stream
        localStream.removeTrack(videoTracks[0]);
        localStream.addTrack(newTrack);

        const localVideo = document.getElementById('localVideo');
        if (localVideo) localVideo.srcObject = localStream;
        showToast('Camera switched');
    } catch (e) {
        showToast('Could not switch camera');
    }
};

window.endCall = function() {
    // Stop all media tracks
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    if (remoteStream) {
        remoteStream.getTracks().forEach(track => track.stop());
        remoteStream = null;
    }

    // Close peer connection
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }

    // Update Firestore call status
    if (firebaseDb && currentThreadId) {
        firebaseDb.collection('calls').doc(currentThreadId).update({ status: 'ended' }).catch(() => {});
    }

    // Stop timer
    if (callTimerInterval) {
        clearInterval(callTimerInterval);
        callTimerInterval = null;
    }
    callStartTime = null;

    // Update UI
    const statusEl = document.getElementById('callStatus');
    if (statusEl) {
        statusEl.textContent = 'Call ended';
        statusEl.className = 'call-status ended';
    }

    // Clear video elements
    const localVideo = document.getElementById('localVideo');
    const remoteVideo = document.getElementById('remoteVideo');
    if (localVideo) localVideo.srcObject = null;
    if (remoteVideo) remoteVideo.srcObject = null;

    // Close modal after brief delay
    setTimeout(() => {
        document.getElementById('callModal')?.classList.add('hidden');
    }, 1000);
};

function updateCallButtons() {
    const micBtn = document.getElementById('toggleMicBtn');
    const videoBtn = document.getElementById('toggleVideoBtn');
    const speakerBtn = document.getElementById('toggleSpeakerBtn');

    if (micBtn) {
        micBtn.innerHTML = isMicMuted ? '<i class="fas fa-microphone-slash"></i>' : '<i class="fas fa-microphone"></i>';
        micBtn.classList.toggle('muted', isMicMuted);
    }
    if (videoBtn) {
        videoBtn.innerHTML = isCameraOff ? '<i class="fas fa-video-slash"></i>' : '<i class="fas fa-video"></i>';
        videoBtn.classList.toggle('muted', isCameraOff);
        videoBtn.classList.toggle('active', !isCameraOff && currentCallType === 'video');
    }
    if (speakerBtn) {
        speakerBtn.innerHTML = isSpeakerOff ? '<i class="fas fa-volume-xmark"></i>' : '<i class="fas fa-volume-high"></i>';
        speakerBtn.classList.toggle('muted', isSpeakerOff);
    }
}

console.log('✓ Feed enhancements script loaded');
