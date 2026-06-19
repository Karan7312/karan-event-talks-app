// Application State
let appState = {
    updates: [],
    selectedUpdate: null,
    filters: {
        search: '',
        type: 'all',
        sort: 'newest'
    }
};

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    refreshIcon: document.getElementById('refresh-icon'),
    lastUpdatedText: document.getElementById('last-updated-text'),
    updatesList: document.getElementById('updates-list'),
    mainLoader: document.getElementById('main-loader'),
    errorBox: document.getElementById('error-box'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    noResultsBox: document.getElementById('no-results-box'),
    
    // Stats
    statTotal: document.getElementById('stat-total'),
    statFeatures: document.getElementById('stat-features'),
    statAnnouncements: document.getElementById('stat-announcements'),
    statIssues: document.getElementById('stat-issues'),
    
    // Filter controls
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    typeFiltersContainer: document.getElementById('type-filters'),
    sortSelect: document.getElementById('sort-select'),
    
    // Drawer Composer
    tweetDrawer: document.getElementById('tweet-drawer'),
    closeDrawerBtn: document.getElementById('close-drawer-btn'),
    drawerBadge: document.getElementById('drawer-badge'),
    drawerDate: document.getElementById('drawer-date'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCounter: document.getElementById('char-counter'),
    charWarning: document.getElementById('char-warning'),
    copyTweetBtn: document.getElementById('copy-tweet-btn'),
    postTweetBtn: document.getElementById('post-tweet-btn'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message'),
    
    // Layout
    mainContent: document.querySelector('.main-content')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    fetchUpdates();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    elements.refreshBtn.addEventListener('click', () => fetchUpdates(true));
    elements.retryBtn.addEventListener('click', () => fetchUpdates(true));
    
    // Search Filter
    elements.searchInput.addEventListener('input', (e) => {
        appState.filters.search = e.target.value;
        elements.clearSearchBtn.style.display = e.target.value ? 'block' : 'none';
        render();
    });
    
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        appState.filters.search = '';
        elements.clearSearchBtn.style.display = 'none';
        render();
    });
    
    // Type Filter Badges
    elements.typeFiltersContainer.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-badge')) {
            // Update active state in UI
            document.querySelectorAll('.filter-badge').forEach(badge => badge.classList.remove('active'));
            e.target.classList.add('active');
            
            // Update state and render
            appState.filters.type = e.target.dataset.type;
            render();
        }
    });
    
    // Sort Select
    elements.sortSelect.addEventListener('change', (e) => {
        appState.filters.sort = e.target.value;
        render();
    });
    
    // Drawer Close
    elements.closeDrawerBtn.addEventListener('click', deselectUpdate);
    
    // Composer Character Counting
    elements.tweetTextarea.addEventListener('input', (e) => {
        updateCharCount(e.target.value);
    });
    
    // Copy Tweet
    elements.copyTweetBtn.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Copied to clipboard!');
        }).catch(err => {
            console.error('Failed to copy text: ', err);
            showToast('Failed to copy to clipboard.');
        });
    });
    
    // Post Tweet
    elements.postTweetBtn.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(tweetUrl, '_blank');
    });
}

// Fetch data from Flask API
async function fetchUpdates(forceRefresh = false) {
    showLoader();
    elements.refreshIcon.classList.add('spinning');
    deselectUpdate();
    
    try {
        const url = `/api/updates${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.success) {
            appState.updates = data.updates;
            updateLastUpdated(data.last_updated);
            updateStats();
            render();
            showContent();
        } else {
            throw new Error(data.error || 'Unknown error occurred');
        }
    } catch (error) {
        console.error('Error fetching updates:', error);
        showError(error.message);
    } finally {
        elements.refreshIcon.classList.remove('spinning');
    }
}

// Stats Calculation
function updateStats() {
    const total = appState.updates.length;
    const features = appState.updates.filter(u => u.type === 'Feature').length;
    const announcements = appState.updates.filter(u => u.type === 'Announcement').length;
    const issues = appState.updates.filter(u => u.type === 'Issue').length;
    
    elements.statTotal.textContent = total;
    elements.statFeatures.textContent = features;
    elements.statAnnouncements.textContent = announcements;
    elements.statIssues.textContent = issues;
}

// Render Updates List
function render() {
    const filtered = getFilteredUpdates();
    
    if (filtered.length === 0) {
        elements.updatesList.style.display = 'none';
        elements.noResultsBox.style.display = 'block';
        return;
    }
    
    elements.noResultsBox.style.display = 'none';
    elements.updatesList.style.display = 'flex';
    elements.updatesList.innerHTML = '';
    
    filtered.forEach(update => {
        const card = createCardElement(update);
        elements.updatesList.appendChild(card);
    });
}

// Filter and Sort Updates logic
function getFilteredUpdates() {
    let result = [...appState.updates];
    
    // Type Filter
    if (appState.filters.type !== 'all') {
        result = result.filter(u => u.type === appState.filters.type);
    }
    
    // Search Filter
    if (appState.filters.search) {
        const query = appState.filters.search.toLowerCase();
        result = result.filter(u => 
            u.text.toLowerCase().includes(query) || 
            u.type.toLowerCase().includes(query) ||
            u.date.toLowerCase().includes(query)
        );
    }
    
    // Sorting (API returns newest first by default)
    if (appState.filters.sort === 'oldest') {
        result.sort((a, b) => new Date(a.timestamp || a.date) - new Date(b.timestamp || b.date));
    } else {
        result.sort((a, b) => new Date(b.timestamp || b.date) - new Date(a.timestamp || a.date));
    }
    
    return result;
}

// Create single card DOM element
function createCardElement(update) {
    const card = document.createElement('div');
    card.className = 'update-card';
    if (appState.selectedUpdate && appState.selectedUpdate.id === update.id) {
        card.classList.add('selected');
    }
    
    // Get badge class based on type
    let badgeClass = 'badge-default';
    if (update.type === 'Feature') badgeClass = 'badge-feature';
    else if (update.type === 'Announcement') badgeClass = 'badge-announcement';
    else if (update.type === 'Issue') badgeClass = 'badge-issue';
    
    card.innerHTML = `
        <div class="card-header">
            <div class="card-meta">
                <span class="badge ${badgeClass}">${update.type}</span>
                <span class="card-date">${update.date}</span>
            </div>
        </div>
        <div class="card-body">
            ${update.html}
        </div>
        <div class="card-actions">
            <button class="action-btn select-tweet-btn" data-id="${update.id}">
                <svg class="icon" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Select & Tweet</span>
            </button>
        </div>
    `;
    
    // Make card clickable to select it
    card.addEventListener('click', (e) => {
        // Prevent click if clicking an anchor tag inside card
        if (e.target.tagName === 'A' || e.target.closest('a')) {
            return;
        }
        selectUpdate(update);
    });
    
    // Add specific listener for select-tweet button as well
    card.querySelector('.select-tweet-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        selectUpdate(update);
    });
    
    return card;
}

// Select Update to compose Tweet
function selectUpdate(update) {
    appState.selectedUpdate = update;
    
    // Highlight Card
    document.querySelectorAll('.update-card').forEach(card => card.classList.remove('selected'));
    const cards = document.querySelectorAll('.update-card');
    // Find the rendered card and highlight it
    const listCards = Array.from(elements.updatesList.children);
    const index = getFilteredUpdates().findIndex(u => u.id === update.id);
    if (index !== -1 && listCards[index]) {
        listCards[index].classList.add('selected');
    }
    
    // Populate Drawer
    elements.drawerDate.textContent = update.date;
    elements.drawerBadge.textContent = update.type;
    
    // Adjust drawer badge color
    elements.drawerBadge.className = 'badge';
    if (update.type === 'Feature') elements.drawerBadge.classList.add('badge-feature');
    else if (update.type === 'Announcement') elements.drawerBadge.classList.add('badge-announcement');
    else if (update.type === 'Issue') elements.drawerBadge.classList.add('badge-issue');
    else elements.drawerBadge.classList.add('badge-default');
    
    // Auto-generate tweet content
    const tweetText = generateTweetText(update);
    elements.tweetTextarea.value = tweetText;
    updateCharCount(tweetText);
    
    // Open Drawer UI
    elements.tweetDrawer.classList.add('active');
    elements.mainContent.classList.add('drawer-open');
    
    // Scroll to drawer on mobile
    if (window.innerWidth <= 768) {
        elements.tweetDrawer.scrollIntoView({ behavior: 'smooth' });
    }
}

// Deselect selected update
function deselectUpdate() {
    appState.selectedUpdate = null;
    document.querySelectorAll('.update-card').forEach(card => card.classList.remove('selected'));
    
    // Close Drawer UI
    elements.tweetDrawer.classList.remove('active');
    elements.mainContent.classList.remove('drawer-open');
}

// Character Limit Check
function updateCharCount(text) {
    const len = text.length;
    elements.charCounter.textContent = `${len} / 280`;
    
    if (len > 280) {
        elements.charCounter.style.color = 'var(--accent-red)';
        elements.charWarning.style.display = 'block';
        elements.postTweetBtn.disabled = true;
        elements.postTweetBtn.style.opacity = '0.5';
    } else {
        elements.charCounter.style.color = len > 260 ? 'var(--accent-amber)' : 'var(--text-muted)';
        elements.charWarning.style.display = 'none';
        elements.postTweetBtn.disabled = false;
        elements.postTweetBtn.style.opacity = '1';
    }
}

// Formulate Tweet Content
function generateTweetText(update) {
    const header = `BigQuery Update (${update.date}): [${update.type}]\n\n`;
    const link = `\n\nRead details: https://cloud.google.com/bigquery/docs/release-notes`;
    
    // Max characters allowed for description
    // X counts any URL as 23 characters
    const maxDescLen = 280 - header.length - 25; // 23 URL chars + padding
    
    let description = update.text;
    if (description.length > maxDescLen) {
        description = description.substring(0, maxDescLen - 3) + '...';
    }
    
    return `${header}${description}${link}`;
}

// Last updated formatting
function updateLastUpdated(timestamp) {
    if (!timestamp) return;
    const date = new Date(timestamp * 1000);
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    elements.lastUpdatedText.textContent = `Last updated: Today at ${timeStr}`;
}

// Toast Messages
function showToast(message) {
    elements.toastMessage.textContent = message;
    elements.toast.classList.add('show');
    setTimeout(() => {
        elements.toast.classList.remove('show');
    }, 3000);
}

// View States
function showLoader() {
    elements.mainLoader.style.display = 'flex';
    elements.updatesList.style.display = 'none';
    elements.errorBox.style.display = 'none';
    elements.noResultsBox.style.display = 'none';
}

function showContent() {
    elements.mainLoader.style.display = 'none';
    elements.updatesList.style.display = 'flex';
    elements.errorBox.style.display = 'none';
}

function showError(message) {
    elements.mainLoader.style.display = 'none';
    elements.updatesList.style.display = 'none';
    elements.errorBox.style.display = 'block';
    elements.errorMessage.textContent = message || 'Could not retrieve release notes.';
    elements.noResultsBox.style.display = 'none';
}
