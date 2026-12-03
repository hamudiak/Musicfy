/* ===== Musicfy — App Logic ===== */

// --- State ---
const state = {
  currentView: 'home',
  currentTrack: null,
  currentIndex: -1,
  queue: [],
  searchResults: [],
  searchQuery: '',
  searchOffset: 0,
  hasMoreResults: false,
  isLoadingSearch: false,
  isPlaying: false,
  shuffle: false,
  repeatMode: 'off',
  volume: 0.7,
  audio: new Audio(),
  searchDebounce: null,
  previousView: 'home',
  favorites: [],
  recentPlayed: [],
  currentArtistName: '',
  artistTracks: [],
  artistAllTracks: [],
  artistLibraryFilter: 'all', // 'all', 'tidal', 'soundcloud', 'audius'
  artistVersionsMode: false,  // toggle button for versions & remixes of running song
  artistAbortController: null,
  artistCatalogCache: new Map(),
  artistRetryTimeout: null,
  searchQueryCache: new Map(),
  searchRetryTimeout: null,
  playbackFailures: 0,
  playAllOffline: false,
  contextMenuTrack: null,
  playlists: [],
  myPlaylists: [],
  currentPlaylist: null,
  playlistFilterTab: 'all', // 'all' or 'my'
  playlistSort: 'latest',   // 'latest' or 'modified'
  playlistSearchQuery: '',
  pendingAddToPlaylistTrack: null,
  searchFilters: {
    library: 'all', // 'all', 'tidal', 'soundcloud', 'audius'
    type: 'track',   // 'track', 'author', 'podcast'
    period: 'all',   // 'all', '7d', 'month', 'year'
    length: 'any'    // 'any', 'short', 'long'
  },
  searchAbortController: null
};

// --- DOM Refs ---
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

const dom = {
  // Nav Arrows
  backBtn: $('backBtn'),
  fwdBtn: $('fwdBtn'),
  searchInput: $('searchInput'),
  clearSearch: $('clearSearch'),
  searchContainer: $('searchContainer'),
  homeView: $('homeView'),
  searchView: $('searchView'),
  libraryView: $('libraryView'),
  favoritesView: $('favoritesView'),
  recentView: $('recentView'),
  artistDetailView: $('artistDetailView'),
  trackDetailView: $('trackDetailView'),
  searchPrompt: $('searchPrompt'),
  searchResults: $('searchResults'),
  searchResultsList: $('searchResultsList'),
  searchResultsTitle: $('searchResultsTitle'),
  resultsCountBadge: $('resultsCountBadge'),
  loadMoreContainer: $('loadMoreContainer'),
  loadMoreBtn: $('loadMoreBtn'),
  noMoreResults: $('noMoreResults'),
  quickPicksGrid: $('quickPicksGrid'),
  trendingGrid: $('trendingGrid'),
  topChartsGrid: $('topChartsGrid'),
  chillGrid: $('chillGrid'),
  workoutGrid: $('workoutGrid'),
  podcastsGrid: $('podcastsGrid'),
  podcastsSection: $('podcastsSection'),
  queueList: $('queueList'),
  queueSubtitle: $('queueSubtitle'),
  favoritesList: $('favoritesList'),
  favoritesSubtitle: $('favoritesSubtitle'),
  recentList: $('recentList'),
  recentSubtitle: $('recentSubtitle'),
  greeting: $('greeting'),
  playbackModeIndicator: $('playbackModeIndicator'),
  ambientBgGlow: $('ambientBgGlow'),
  // Artist Page
  artistDetailBackBtn: $('artistDetailBackBtn'),
  artistAvatar: $('artistAvatar'),
  artistAvatarImg: $('artistAvatarImg'),
  artistHeroName: $('artistHeroName'),
  artistHeroSubtitle: $('artistHeroSubtitle'),
  artistLibraryFilters: $('artistLibraryFilters'),
  artistVersionsToggleBtn: $('artistVersionsToggleBtn'),
  artistVersionsBtnText: $('artistVersionsBtnText'),
  artistSectionTitle: $('artistSectionTitle'),
  artistTracksCount: $('artistTracksCount'),
  artistTracksList: $('artistTracksList'),
  // Track Detail
  trackDetailBackBtn: $('trackDetailBackBtn'),
  detailArtwork: $('detailArtwork'),
  detailTitle: $('detailTitle'),
  detailArtist: $('detailArtist'),
  detailAlbum: $('detailAlbum'),
  detailGenre: $('detailGenre'),
  detailDuration: $('detailDuration'),
  detailRelease: $('detailRelease'),
  detailPlayBtn: $('detailPlayBtn'),
  detailDownloadBtn: $('detailDownloadBtn'),
  detailFavBtn: $('detailFavBtn'),
  detailFavText: $('detailFavText'),
  detailShareBtn: $('detailShareBtn'),
  detailTrackId: $('detailTrackId'),
  lyricsStatus: $('lyricsStatus'),
  lyricsContent: $('lyricsContent'),
  vinylRecord: $('vinylRecord'),
  vinylCenterArt: $('vinylCenterArt'),
  toastNotification: $('toastNotification'),
  // Search Dropdown Menu & Hero Centering
  topBar: document.querySelector('.top-bar'),
  mainContent: document.querySelector('.main-content'),
  searchHeroAnchor: $('searchHeroAnchor'),
  searchContainer: $('searchContainer'),
  searchFilterBtn: $('searchFilterBtn'),
  filterActiveDot: $('filterActiveDot'),
  searchFilterPanel: $('searchFilterPanel'),
  filterPanelClose: $('filterPanelClose'),
  filterResetBtn: $('filterResetBtn'),
  filterApplyBtn: $('filterApplyBtn'),
  filterLibraryRow: $('filterLibraryRow'),
  filterTypeRow: $('filterTypeRow'),
  filterPeriodRow: $('filterPeriodRow'),
  filterLengthRow: $('filterLengthRow'),
  searchDropdownMenu: $('searchDropdownMenu'),
  searchResultsSection: $('searchResultsSection'),
  dropdownResultsList: $('dropdownResultsList'),
  dropdownViewAllBtn: $('dropdownViewAllBtn'),
  // Playback Bar
  playbackArt: $('playbackArt'),
  playbackTitle: $('playbackTitle'),
  playbackArtist: $('playbackArtist'),
  barDownloadBtn: $('barDownloadBtn'),
  offlineCurrentBtn: $('offlineCurrentBtn'),
  offlineIconDownload: $('offlineIconDownload'),
  offlineIconCheck: $('offlineIconCheck'),
  playPauseBtn: $('playPauseBtn'),
  prevBtn: $('prevBtn'),
  nextBtn: $('nextBtn'),
  shuffleBtn: $('shuffleBtn'),
  repeatBtn: $('repeatBtn'),
  likeBtn: $('likeBtn'),
  progressBar: $('progressBar'),
  progressFill: $('progressFill'),
  progressHandle: $('progressHandle'),
  currentTime: $('currentTime'),
  totalTime: $('totalTime'),
  volumeBar: $('volumeBar'),
  volumeFill: $('volumeFill'),
  volumeBtn: $('volumeBtn'),
  queueBtn: $('queueBtn'),
  // Favorites Offline Sync
  offlineAllCheckbox: $('offlineAllCheckbox'),
  offlineStatusBadge: $('offlineStatusBadge'),
  offlineArrowAnim: $('offlineArrowAnim'),
  offlineReadyCheck: $('offlineReadyCheck'),
  offlineStatusText: $('offlineStatusText'),
  // Action Context Menu & Share Modal
  actionContextMenu: $('actionContextMenu'),
  contextFavAction: $('contextFavAction'),
  contextFavText: $('contextFavText'),
  contextShareAction: $('contextShareAction'),
  contextDownloadAction: $('contextDownloadAction'),
  shareModalOverlay: $('shareModalOverlay'),
  shareModalClose: $('shareModalClose'),
  shareTrackArt: $('shareTrackArt'),
  shareTrackTitle: $('shareTrackTitle'),
  shareTrackArtist: $('shareTrackArtist'),
  shareTrackBadgeContainer: $('shareTrackBadgeContainer'),
  shareWebUrlInput: $('shareWebUrlInput'),
  shareWebCopyBtn: $('shareWebCopyBtn'),
  shareOriginalGroup: $('shareOriginalGroup'),
  shareOriginalLabel: $('shareOriginalLabel'),
  shareOriginalUrlInput: $('shareOriginalUrlInput'),
  shareOriginalCopyBtn: $('shareOriginalCopyBtn'),
  shareInfoInput: $('shareInfoInput'),
  shareInfoCopyBtn: $('shareInfoCopyBtn')
};

// Modern iconic Musicfy green fallback art for playback bar and empty states
const MUSICFY_EMPTY_ART = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' width='100' height='100'><defs><linearGradient id='mGrad' x1='0%25' y1='0%25' x2='100%25' y2='100%25'><stop offset='0%25' stop-color='%231a1a20'/><stop offset='100%25' stop-color='%230d0d10'/></linearGradient></defs><rect width='100' height='100' rx='12' fill='url(%23mGrad)'/><rect x='1' y='1' width='98' height='98' rx='11' fill='none' stroke='%231ed760' stroke-opacity='0.3' stroke-width='1.5'/><circle cx='50' cy='50' r='28' fill='%231ed760' fill-opacity='0.12'/><path d='M42 33v24.5a6.5 6.5 0 1 1-3.5-5.8V37.5l20-4.5v18.5a6.5 6.5 0 1 1-3.5-5.8V29l-13 4z' fill='%231ed760'/></svg>";

// --- Offline Audio Storage (IndexedDB) ---
const OfflineStore = {
  db: null,
  init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('MusicfyOfflineDB', 1);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
      };
      request.onsuccess = (e) => {
        this.db = e.target.result;
        resolve(this.db);
      };
      request.onerror = (e) => reject(e);
    });
  },
  async saveTrack(track) {
    if (!this.db) await this.init();
    const stream = track.streamUrl || track.previewUrl;
    if (!track || !stream) throw new Error('No valid audio stream');

    const cleanTitle = encodeURIComponent(track.title || 'track');
    const cleanArtist = encodeURIComponent(track.artist || 'artist');
    const fetchUrl = `/api/download?url=${encodeURIComponent(stream)}&title=${cleanTitle}&artist=${cleanArtist}`;

    const resp = await fetch(fetchUrl);
    if (!resp.ok) throw new Error(`Download failed with status ${resp.status}`);
    const blob = await resp.blob();

    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('tracks', 'readwrite');
      const store = tx.objectStore('tracks');
      const item = {
        id: track.id,
        track,
        blob,
        savedAt: Date.now()
      };
      store.put(item);
      tx.oncomplete = () => resolve(item);
      tx.onerror = (e) => reject(e);
    });
  },
  async getTrack(trackId) {
    if (!this.db) await this.init();
    return new Promise((resolve) => {
      const tx = this.db.transaction('tracks', 'readonly');
      const store = tx.objectStore('tracks');
      const req = store.get(trackId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  },
  async isCached(trackId) {
    const item = await this.getTrack(trackId);
    return !!(item && item.blob);
  },
  async getAllIds() {
    if (!this.db) await this.init();
    return new Promise((resolve) => {
      const tx = this.db.transaction('tracks', 'readonly');
      const store = tx.objectStore('tracks');
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  },
  async removeTrack(trackId) {
    if (!this.db) await this.init();
    return new Promise((resolve) => {
      const tx = this.db.transaction('tracks', 'readwrite');
      const store = tx.objectStore('tracks');
      store.delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
};

// --- Storage Helpers ---
function loadStoredData() {
  try {
    const favs = localStorage.getItem('musicfy_favorites');
    if (favs) state.favorites = JSON.parse(favs);
  } catch (e) {
    state.favorites = [];
  }
  try {
    const recents = localStorage.getItem('musicfy_recents');
    if (recents) state.recentPlayed = JSON.parse(recents);
  } catch (e) {
    state.recentPlayed = [];
  }
  try {
    state.playAllOffline = localStorage.getItem('musicfy_play_all_offline') === 'true';
  } catch (e) {
    state.playAllOffline = false;
  }
  try {
    const rep = localStorage.getItem('musicfy_repeat_mode');
    if (rep && ['off', 'all', 'one'].includes(rep)) {
      state.repeatMode = rep;
    }
  } catch (e) {
    state.repeatMode = 'off';
  }
}

function saveFavorites() {
  try {
    localStorage.setItem('musicfy_favorites', JSON.stringify(state.favorites));
  } catch (e) {}
}

function saveRecents() {
  try {
    localStorage.setItem('musicfy_recents', JSON.stringify(state.recentPlayed));
  } catch (e) {}
}

// --- Init ---
function init() {
  loadStoredData();
  OfflineStore.init().catch(e => console.warn('OfflineStore init:', e));
  setGreeting();
  loadHomeFeed();
  setupNavigation();
  setupSearch();
  setupSearchDropdown();
  setupSearchFilters();
  setupOfflinePlayback();
  setupPlayback();
  setupVolume();
  setupKeyboard();
  setupRecordDetail();
  setupArtistPage();
  setupHomeFilters();
  setupContextMenu();
  setupShareModal();
  state.audio.volume = state.volume;

  // Initialize playback bar with modern Musicfy empty green logo
  if (dom.playbackArt) {
    if (!dom.playbackArt.src || dom.playbackArt.src.endsWith('/') || !state.currentTrack) {
      dom.playbackArt.src = MUSICFY_EMPTY_ART;
    }
    dom.playbackArt.onerror = () => {
      dom.playbackArt.onerror = null;
      dom.playbackArt.src = MUSICFY_EMPTY_ART;
    };
  }
  updateFavButtonState();
  updateRepeatButtonUI();
  navHistory.updateButtons();
  checkWelcomeModalOnLaunch();
  setupAndroidDownloadButton();
  if (typeof setupPlaylistsEventListeners === 'function') {
    setupPlaylistsEventListeners();
  }
  if (typeof checkPlaylistDeepLink === 'function') {
    checkPlaylistDeepLink();
  }
}

// --- Navigation Stack & History Manager ---
const navHistory = {
  stack: [{ view: 'home', data: null }],
  pointer: 0,
  isNavigating: false,

  push(view, data = null) {
    if (this.isNavigating) return;
    const current = this.stack[this.pointer];
    if (current && current.view === view && JSON.stringify(current.data) === JSON.stringify(data)) {
      return;
    }
    this.stack = this.stack.slice(0, this.pointer + 1);
    this.stack.push({ view, data });
    this.pointer = this.stack.length - 1;
    this.updateButtons();
  },

  canGoBack() {
    return this.pointer > 0;
  },
  canGoForward() {
    return this.pointer < this.stack.length - 1;
  },
  goBack() {
    if (state.currentView === 'home') return;
    if (this.pointer > 0) {
      this.pointer--;
      this.executeNavigation(this.stack[this.pointer]);
    }
  },

  goForward() {
    if (this.pointer < this.stack.length - 1) {
      this.pointer++;
      this.executeNavigation(this.stack[this.pointer]);
    }
  },

  executeNavigation(entry) {
    if (!entry) return;
    this.isNavigating = true;
    try {
      if (entry.view === 'artistDetail' && entry.data?.artistName) {
        showArtistPage(entry.data.artistName, false, false, entry.data.avatar || '');
      } else if (entry.view === 'trackDetail' && entry.data?.track) {
        showTrackDetail(entry.data.track, false);
      } else {
        switchView(entry.view, false);
      }
    } finally {
      this.isNavigating = false;
      this.updateButtons();
    }
  },

  updateButtons() {
    const isHome = state.currentView === 'home';
    if (dom.backBtn) {
      dom.backBtn.disabled = isHome || this.pointer <= 0;
    }
    if (dom.fwdBtn) {
      dom.fwdBtn.disabled = this.pointer >= this.stack.length - 1;
    }
  }
};

function setupHomeFilters() {
  $$('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $$('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const filter = chip.dataset.filter || 'all';
      applyHomeFilter(filter);
    });
  });
  applyHomeFilter('all');
}

function applyHomeFilter(filter) {
  const musicSections = $$('.music-section');
  const podcastSection = dom.podcastsSection || $('podcastsSection');

  if (filter === 'all') {
    musicSections.forEach(el => el.style.display = '');
    if (podcastSection) podcastSection.style.display = 'block';
  } else if (filter === 'music') {
    musicSections.forEach(el => el.style.display = '');
    if (podcastSection) podcastSection.style.display = 'none';
  } else if (filter === 'podcasts') {
    musicSections.forEach(el => el.style.display = 'none');
    if (podcastSection) podcastSection.style.display = 'block';
  }
}

// --- Modern Fallback Thumbnail Generator ---
function safeTruncateUnicode(str, maxLen) {
  if (!str) return '';
  const chars = Array.from(String(str));
  if (chars.length <= maxLen) return chars.join('');
  return chars.slice(0, Math.max(1, maxLen - 3)).join('') + '...';
}

function getTrackFallbackArtSVG(title = 'Unknown Track', artist = 'Unknown Artist') {
  const safeTitle = (String(title) || 'Track').replace(/[<>&"]/g, '');
  const safeArtist = (String(artist) || 'Artist').replace(/[<>&"]/g, '');

  const displayTitle = safeTruncateUnicode(safeTitle, 26);
  const displayArtist = safeTruncateUnicode(safeArtist, 30);

  let hash = 0;
  for (let i = 0; i < safeTitle.length; i++) {
    hash = safeTitle.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue1 = Math.abs(hash % 360);
  const hue2 = (hue1 + 45) % 360;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="hsl(${hue1}, 55%, 16%)" />
        <stop offset="60%" stop-color="#141416" />
        <stop offset="100%" stop-color="#0a0a0c" />
      </linearGradient>
      <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="hsl(${hue2}, 85%, 60%)" stop-opacity="0.3" />
        <stop offset="100%" stop-color="hsl(${hue1}, 80%, 45%)" stop-opacity="0.05" />
      </linearGradient>
    </defs>
    <rect width="300" height="300" fill="url(#bg)" rx="12" />
    <circle cx="230" cy="70" r="110" fill="url(#glow)" />
    
    <circle cx="150" cy="115" r="64" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.5" />
    <circle cx="150" cy="115" r="48" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1" />
    <circle cx="150" cy="115" r="32" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1" />
    <circle cx="150" cy="115" r="12" fill="hsl(${hue1}, 75%, 55%)" opacity="0.75" />

    <path d="M144 98v22.5a7.5 7.5 0 1 1-3.75-6.5V102h15v18.5a7.5 7.5 0 1 1-3.75-6.5V98h-7.5z" fill="#ffffff" opacity="0.9" />

    <rect x="24" y="24" width="76" height="20" rx="10" fill="rgba(255,255,255,0.08)" />
    <text x="36" y="38" fill="#1ed760" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="10" font-weight="800" letter-spacing="1">MUSICFY</text>

    <text x="24" y="226" fill="#ffffff" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="20" font-weight="700">${displayTitle}</text>
    
    <text x="24" y="256" fill="#a0a0a0" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="500">${displayArtist}</text>
  </svg>`;

  try {
    const wellFormedSvg = typeof svg.toWellFormed === 'function' ? svg.toWellFormed() : svg.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(wellFormedSvg);
  } catch (err) {
    return 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20300%20300%22%20width%3D%22300%22%20height%3D%22300%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22%23121214%22%2F%3E%3C%2Fsvg%3E';
  }
}
window.getTrackFallbackArtSVG = getTrackFallbackArtSVG;

function escJs(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}
window.escJs = escJs;

function getSourceBadgeHTML(source, id) {
  let s = (source || '').toLowerCase().trim();
  if (!s && id) {
    const sid = String(id).toLowerCase();
    if (sid.startsWith('apple_') || sid.startsWith('apple')) s = 'apple';
    else if (sid.startsWith('spotify_') || sid.startsWith('spotify')) s = 'spotify';
    else if (sid.startsWith('dz_') || sid.startsWith('deezer')) s = 'deezer';
    else if (sid.startsWith('sc_') || sid.startsWith('soundcloud')) s = 'soundcloud';
    else if (sid.startsWith('td_') || sid.startsWith('tidal')) s = 'tidal';
    else s = 'audius';
  }
  let label = 'Audius';
  let badgeClass = 'audius';
  if (s === 'apple' || s === 'applemusic' || s.startsWith('apple_')) {
    label = 'Apple Music';
    badgeClass = 'apple';
  } else if (s === 'spotify' || s.startsWith('spotify_')) {
    label = 'Spotify';
    badgeClass = 'spotify';
  } else if (s === 'deezer' || s === 'dz' || s.startsWith('dz_')) {
    label = 'Deezer';
    badgeClass = 'deezer';
  } else if (s === 'soundcloud' || s === 'sc' || s.startsWith('sc_')) {
    label = 'SoundCloud';
    badgeClass = 'soundcloud';
  } else if (s === 'tidal' || s === 'td' || s.startsWith('td_') || s.startsWith('tidal_')) {
    label = 'TIDAL';
    badgeClass = 'tidal';
  }
  return `<span class="source-badge ${badgeClass}">${label}</span>`;
}
window.getSourceBadgeHTML = getSourceBadgeHTML;

// --- Greeting ---
function setGreeting() {
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  dom.greeting.textContent = greet;
}

// --- Navigation ---
function setupNavigation() {
  $$('.nav-btn, .mobile-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      switchView(view);
    });
  });

  // Mobile Top Brand Logo click -> Home
  const mobileBrand = $('mobileTopBrand');
  if (mobileBrand) {
    mobileBrand.addEventListener('click', () => switchView('home'));
  }

  // Mobile Quick Play/Pause button on floating mobile player bar
  const mobilePlay = $('mobileQuickPlayBtn');
  if (mobilePlay) {
    mobilePlay.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlay();
    });
  }

  // Welcome / Smart Instructions Modal triggers
  const infoBtn = $('topbarInfoBtn');
  if (infoBtn) {
    infoBtn.addEventListener('click', openWelcomeModal);
  }
  const welcomeClose = $('welcomeModalClose');
  if (welcomeClose) {
    welcomeClose.addEventListener('click', closeWelcomeModal);
  }
  const welcomeStart = $('welcomeStartBtn');
  if (welcomeStart) {
    welcomeStart.addEventListener('click', closeWelcomeModal);
  }
  const welcomeOverlay = $('welcomeModalOverlay');
  if (welcomeOverlay) {
    welcomeOverlay.addEventListener('click', (e) => {
      if (e.target === welcomeOverlay) closeWelcomeModal();
    });
  }

  // Top Bar Back and Forward Arrows
  if (dom.backBtn) {
    dom.backBtn.addEventListener('click', () => navHistory.goBack());
  }
  if (dom.fwdBtn) {
    dom.fwdBtn.addEventListener('click', () => navHistory.goForward());
  }

  if (dom.queueBtn) {
    dom.queueBtn.addEventListener('click', () => switchView('library'));
  }

  // Clicking on track art or title in the playback bar navigates to the running record page
  $$('.clickable-record-nav').forEach(el => {
    el.addEventListener('click', () => {
      if (state.currentTrack) {
        showTrackDetail(state.currentTrack);
      }
    });
  });

  // Clicking on author/singer name in playback bar navigates directly to the singer/author page
  if (dom.playbackArtist) {
    dom.playbackArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.currentTrack && state.currentTrack.artist) {
        showArtistPage(state.currentTrack.artist);
      }
    });
  }

  // Track Detail Back button
  if (dom.trackDetailBackBtn) {
    dom.trackDetailBackBtn.addEventListener('click', () => {
      navHistory.goBack();
    });
  }

  // Artist Detail Back button
  if (dom.artistDetailBackBtn) {
    dom.artistDetailBackBtn.addEventListener('click', () => {
      navHistory.goBack();
    });
  }

  // Responsive Orientation / Resize handler for search hero position
  window.addEventListener('resize', () => {
    if (state.currentView === 'search' && dom.searchInput) {
      updateSearchHeroPosition(!dom.searchInput.value.trim(), false);
    }
  });

  navHistory.updateButtons();
}

// --- Welcome Modal Controls ---
function openWelcomeModal() {
  const modal = $('welcomeModalOverlay');
  if (modal) {
    modal.style.display = 'flex';
  }
}

function closeWelcomeModal() {
  const modal = $('welcomeModalOverlay');
  if (modal) {
    modal.style.display = 'none';
  }
  try {
    localStorage.setItem('musicfy_welcome_seen', 'true');
  } catch (e) {}
}

function checkWelcomeModalOnLaunch() {
  try {
    const isAndroid = window.isAndroidApp || navigator.userAgent.includes('MusicfyAndroid') || (window.androidNative != null);
    const seen = localStorage.getItem('musicfy_welcome_seen');
    if (!seen || isAndroid) {
      setTimeout(openWelcomeModal, 600);
    }
  } catch (e) {}
}

function switchView(view, pushHistory = true) {
  if (view === 'home' && pushHistory !== false) {
    navHistory.stack = [{ view: 'home', data: null }];
    navHistory.pointer = 0;
  } else if (pushHistory !== false) {
    navHistory.push(view);
  }
  if (view !== 'trackDetail' && view !== 'artistDetail' && view !== 'playlistDetail') {
    state.previousView = view;
  }
  state.currentView = view;
  
  // Update nav buttons (both desktop sidebar and mobile bottom bar)
  $$('.nav-btn, .mobile-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  
  // Update views
  $$('.view').forEach(v => v.classList.remove('active'));
  const targetView = $(`${view}View`);
  if (targetView) targetView.classList.add('active');

  // Trigger view updates
  if (view === 'playlists') {
    if (typeof renderPlaylistsView === 'function') renderPlaylistsView();
  } else if (view === 'favorites') {
    renderFavoritesView();
  } else if (view === 'recent') {
    renderRecentView();
  } else if (view === 'search') {
    const hasQuery = dom.searchInput && dom.searchInput.value.trim().length > 0;
    if (!hasQuery) {
      if (dom.searchPrompt) {
        dom.searchPrompt.classList.remove('fade-out');
        dom.searchPrompt.style.display = 'flex';
      }
      if (dom.searchResults) dom.searchResults.style.display = 'none';
      const scrollEl = document.querySelector('.content-scroll');
      if (scrollEl) scrollEl.scrollTop = 0;
      requestAnimationFrame(() => {
        updateSearchHeroPosition(true, true);
        if (dom.searchInput) dom.searchInput.focus();
      });
    } else {
      updateSearchHeroPosition(false, false);
      setTimeout(() => dom.searchInput && dom.searchInput.focus(), 100);
    }
  }

  if (view !== 'search') {
    // When leaving search view, immediately reset search bar to top bar position
    updateSearchHeroPosition(false, false);
  }

  navHistory.updateButtons();
}

// --- Dynamic Ambient Color Extraction & High-Contrast Optimization ---
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;

  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

function updateThemeColorsFromImage(imgUrl) {
  if (!imgUrl) return;

  const img = new Image();
  img.crossOrigin = 'Anonymous';
  img.src = imgUrl;

  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = 40;
      canvas.height = 40;
      ctx.drawImage(img, 0, 0, 40, 40);

      const data = ctx.getImageData(0, 0, 40, 40).data;
      const colorBuckets = [];

      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];

        if (a < 128) continue;
        const brightness = (r * 299 + g * 587 + b * 114) / 1000;
        if (brightness < 25 || brightness > 235) continue;

        colorBuckets.push({ r, g, b, brightness });
      }

      if (colorBuckets.length > 0) {
        const raw1 = colorBuckets[Math.floor(colorBuckets.length * 0.25)] || colorBuckets[0];
        const raw2 = colorBuckets[Math.floor(colorBuckets.length * 0.6)] || colorBuckets[0];
        const raw3 = colorBuckets[Math.floor(colorBuckets.length * 0.85)] || colorBuckets[0];

        // Convert to HSL and clamp for vibrant, non-muddy, high-contrast UI
        const hsl1 = rgbToHsl(raw1.r, raw1.g, raw1.b);
        const hsl2 = rgbToHsl(raw2.r, raw2.g, raw2.b);
        const hsl3 = rgbToHsl(raw3.r, raw3.g, raw3.b);

        // Clamping ensures it's NEVER dark brown, murky grey, or invisible dark text
        const accentH = hsl1.h;
        const accentS = Math.max(65, Math.min(95, hsl1.s));
        const accentL = Math.max(48, Math.min(62, hsl1.l));

        // Compute contrast text/icon color for elements on top of the accent
        const rgbAccent = hslToRgb(accentH, accentS, accentL);
        const lum = (0.299 * rgbAccent.r + 0.587 * rgbAccent.g + 0.114 * rgbAccent.b) / 255;
        const accentContrast = lum > 0.52 ? '#000000' : '#ffffff';

        const root = document.documentElement;
        root.style.setProperty('--accent', `hsl(${accentH}, ${accentS}%, ${accentL}%)`);
        root.style.setProperty('--accent-hover', `hsl(${accentH}, ${accentS}%, ${Math.min(78, accentL + 8)}%)`);
        root.style.setProperty('--accent-dim', `hsla(${accentH}, ${accentS}%, ${accentL}%, 0.16)`);
        root.style.setProperty('--accent-contrast', accentContrast);

        root.style.setProperty('--theme-color-1', `hsla(${accentH}, ${Math.max(40, accentS - 20)}%, ${accentL}%, 0.35)`);
        root.style.setProperty('--theme-color-2', `hsla(${hsl2.h}, ${Math.max(35, hsl2.s - 20)}%, ${Math.max(40, Math.min(60, hsl2.l))}%, 0.25)`);
        root.style.setProperty('--theme-color-3', `hsla(${hsl3.h}, ${Math.max(30, hsl3.s - 25)}%, ${Math.max(35, Math.min(55, hsl3.l))}%, 0.20)`);
      }
    } catch (e) {
      applyDefaultTheme();
    }
  };

  img.onerror = () => {
    applyDefaultTheme();
  };
}

function applyDefaultTheme() {
  const root = document.documentElement;
  root.style.setProperty('--theme-color-1', 'rgba(30, 215, 96, 0.25)');
  root.style.setProperty('--theme-color-2', 'rgba(20, 100, 220, 0.18)');
  root.style.setProperty('--theme-color-3', 'rgba(160, 32, 240, 0.15)');
  root.style.setProperty('--accent', '#1ed760');
  root.style.setProperty('--accent-hover', '#1fdf64');
  root.style.setProperty('--accent-dim', 'rgba(30, 215, 96, 0.15)');
  root.style.setProperty('--accent-contrast', '#000000');
}

// --- Favorites ---
function isFavorite(trackId) {
  return state.favorites.some(t => t.id === trackId);
}

function toggleFavorite(track) {
  if (!track) return;
  const idx = state.favorites.findIndex(t => t.id === track.id);
  if (idx > -1) {
    removeFromFavorite(track.id);
  } else {
    // Added to favorites: remains online until user clicks offline button or enables "Play All Offline"
    state.favorites.unshift(track);
    saveFavorites();
    updateFavButtonState();
    updateOfflineCurrentButtonState();
    checkFavoritesOfflineStatus();
    if (state.currentView === 'favorites') {
      renderFavoritesView();
    }
    showNotification(`"${track.title}" added to Favorites ❤️ (Online)`);
  }
}

async function removeFromFavorite(trackId) {
  const idx = state.favorites.findIndex(t => t.id === trackId);
  if (idx > -1) {
    const removed = state.favorites.splice(idx, 1)[0];
    saveFavorites();

    // Automatically remove offline audio blob from local storage
    try {
      await OfflineStore.removeTrack(trackId);
    } catch (e) {
      console.warn('Could not remove offline track blob:', e);
    }

    updateFavButtonState();
    updateOfflineCurrentButtonState();
    checkFavoritesOfflineStatus();

    if (state.currentView === 'favorites') {
      renderFavoritesView();
    }
    showNotification(`"${removed.title}" removed from Favorites and offline storage 🗑️`);
  }
}

function updateFavButtonState() {
  if (!state.currentTrack) {
    if (dom.likeBtn) {
      dom.likeBtn.classList.remove('active');
      dom.likeBtn.title = 'Add to favorites';
    }
    return;
  }
  const favored = isFavorite(state.currentTrack.id);
  
  if (dom.likeBtn) {
    dom.likeBtn.classList.toggle('active', favored);
    dom.likeBtn.title = favored ? 'Remove from favorites' : 'Add to favorites';
  }

  if (dom.detailFavBtn) {
    dom.detailFavBtn.classList.toggle('btn-fav-active', favored);
    dom.detailFavText.textContent = favored ? 'Favorited ✓' : 'Favorite';
    dom.detailFavBtn.title = favored ? 'Remove from favorites' : 'Add to favorites';
  }
}

function renderFavoritesView() {
  if (!state.favorites.length) {
    dom.favoritesList.innerHTML = '<div class="empty-state"><p>No favorite tracks yet</p><small>Click the heart icon on any playing song to add it here</small></div>';
    dom.favoritesSubtitle.textContent = 'Songs you have saved to your favorites';
    checkFavoritesOfflineStatus();
    return;
  }
  dom.favoritesSubtitle.textContent = `${state.favorites.length} saved tracks`;
  renderTrackList(dom.favoritesList, state.favorites);
  checkFavoritesOfflineStatus();
}

async function checkFavoritesOfflineStatus() {
  if (!dom.offlineAllCheckbox) return;

  if (!state.favorites.length) {
    if (dom.offlineStatusBadge) dom.offlineStatusBadge.style.display = 'none';
    dom.offlineAllCheckbox.checked = false;
    return;
  }

  try {
    const ids = await OfflineStore.getAllIds();
    const idSet = new Set(ids);
    const allCached = state.favorites.every(t => idSet.has(t.id));

    if (allCached) {
      dom.offlineAllCheckbox.checked = state.playAllOffline;
      if (state.playAllOffline && dom.offlineStatusBadge) {
        dom.offlineStatusBadge.style.display = 'flex';
        dom.offlineArrowAnim.style.display = 'none';
        dom.offlineReadyCheck.style.display = 'inline-flex';
        dom.offlineStatusText.textContent = 'All Ready Offline';
      }
    } else {
      if (!state.playAllOffline) {
        dom.offlineAllCheckbox.checked = false;
        if (dom.offlineStatusBadge) dom.offlineStatusBadge.style.display = 'none';
      }
    }
  } catch (e) {
    dom.offlineAllCheckbox.checked = false;
  }
}

async function handleOfflineAllToggle(checked) {
  state.playAllOffline = !!checked;
  try {
    localStorage.setItem('musicfy_play_all_offline', checked ? 'true' : 'false');
  } catch (e) {}

  if (!checked) {
    if (dom.offlineStatusBadge) dom.offlineStatusBadge.style.display = 'none';
    showNotification('Play All Offline disabled. Songs remain saved offline, but will stream online when connected.');
    return;
  }

  if (!state.favorites.length) {
    showNotification('No favorite songs to download for offline play.');
    dom.offlineAllCheckbox.checked = false;
    state.playAllOffline = false;
    return;
  }

  dom.offlineStatusBadge.style.display = 'flex';
  dom.offlineArrowAnim.style.display = 'inline-flex';
  dom.offlineReadyCheck.style.display = 'none';
  dom.offlineStatusText.textContent = `Downloading 0/${state.favorites.length}...`;

  let successCount = 0;
  for (let i = 0; i < state.favorites.length; i++) {
    const track = state.favorites[i];
    dom.offlineStatusText.textContent = `Downloading ${i + 1}/${state.favorites.length}...`;

    const isAlreadyCached = await OfflineStore.isCached(track.id);
    if (!isAlreadyCached) {
      try {
        await OfflineStore.saveTrack(track);
      } catch (err) {
        console.warn(`Could not cache "${track.title}" offline:`, err);
      }
    }
    successCount++;
  }

  // Once all songs in favorites are ready to be played offline:
  dom.offlineArrowAnim.style.display = 'none';
  dom.offlineReadyCheck.style.display = 'inline-flex';
  dom.offlineStatusText.textContent = 'All Ready Offline';
  showNotification('All favorite songs are ready for offline play (No internet required) ✅');

  // Update current track offline indicator
  if (state.currentTrack) {
    updateOfflineCurrentButtonState();
  }
}

// --- Recently Played ---
function addToRecent(track) {
  if (!track) return;
  state.recentPlayed = state.recentPlayed.filter(t => t.id !== track.id);
  state.recentPlayed.unshift(track);
  if (state.recentPlayed.length > 50) state.recentPlayed.pop();
  saveRecents();
  if (state.currentView === 'recent') {
    renderRecentView();
  }
}

function renderRecentView() {
  if (!state.recentPlayed.length) {
    dom.recentList.innerHTML = '<div class="empty-state"><p>No recent activity yet</p><small>Play music from Home or Search to build your history</small></div>';
    dom.recentSubtitle.textContent = 'Tracks you recently listened to';
    return;
  }
  dom.recentSubtitle.textContent = `${state.recentPlayed.length} recently played tracks`;
  renderTrackList(dom.recentList, state.recentPlayed);
}

// --- Helper: Extract Base Song Title for Version/Remix Matching ---
function extractBaseSongTitle(title) {
  if (!title) return '';
  return title
    .replace(/\s*[\(\[](feat\.|ft\.|with|prod\.).*?[\)\]]/gi, '')
    .replace(/\s*-\s*(feat\.|ft\.|remix|mix|edit|acoustic|live|instrumental|vip|extended|radio|original).*$/gi, '')
    .replace(/\s*[\(\[][^\)\]]*(remix|mix|edit|acoustic|live|instrumental|vip|extended|radio|original|version|remastered)[^\)\]]*[\)\]]/gi, '')
    .trim();
}

// --- Artist Page Management & Multi-Library Filters ---
function setupArtistPage() {
  if (dom.detailArtist) {
    dom.detailArtist.addEventListener('click', () => {
      if (state.currentTrack && state.currentTrack.artist) {
        showArtistPage(state.currentTrack.artist);
      }
    });
  }

  // Multi-library catalog filters (All, TIDAL, SoundCloud, Audius)
  if (dom.artistLibraryFilters) {
    dom.artistLibraryFilters.querySelectorAll('.artist-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const selectedLib = btn.dataset.library || 'all';
        dom.artistLibraryFilters.querySelectorAll('.artist-filter-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        state.artistLibraryFilter = selectedLib;

        // INSTANT IN-MEMORY FILTERING: If we already have tracks loaded in memory, filter in 0ms!
        // No loading spinner, no network race condition, no infinite loading!
        if (state.artistAllTracks && state.artistAllTracks.length > 0 && !state.artistVersionsMode) {
          try {
            const onlyAudius = state.artistAllTracks.every(t => (t.source || '').toLowerCase() === 'audius');
            if (selectedLib !== 'all' || !onlyAudius) {
              const filtered = selectedLib === 'all'
                ? state.artistAllTracks
                : state.artistAllTracks.filter(t => (t.source || '').toLowerCase() === selectedLib.toLowerCase());

            state.artistTracks = filtered;
            if (filtered.length > 0) {
              renderTrackList(dom.artistTracksList, filtered);
              if (dom.artistTracksCount) {
                dom.artistTracksCount.textContent = `${filtered.length} records`;
              }
            } else {
              if (dom.artistTracksCount) {
                dom.artistTracksCount.textContent = `0 records`;
              }
              dom.artistTracksList.innerHTML = `
                <div class="empty-state">
                  <p>No releases found in ${selectedLib.toUpperCase()} for ${esc(state.currentArtistName || 'this artist')}</p>
                  <small>Select "All Libraries" to see all ${state.artistAllTracks.length} catalog releases</small>
                </div>
              `;
            }
            return;
            }
          } catch (filterErr) {
            console.warn('[Artist Filter] In-memory filter error:', filterErr);
          }
        }

        loadArtistCatalog();
      });
    });
  }

  // Toggle button: Pressed once to show versions/remixes of running song, pressed again to deactivate
  if (dom.artistVersionsToggleBtn) {
    dom.artistVersionsToggleBtn.addEventListener('click', () => {
      if (state.artistVersionsMode) {
        // Pressed again -> Deactivate!
        state.artistVersionsMode = false;
        dom.artistVersionsToggleBtn.classList.remove('active');
        if (dom.artistVersionsBtnText) {
          dom.artistVersionsBtnText.textContent = 'Running Song Versions & Remixes';
        }
        if (dom.artistSectionTitle) {
          dom.artistSectionTitle.textContent = 'Popular Releases & Records';
        }
        showNotification('Showing all author releases 🎶');
        loadArtistCatalog();
      } else {
        // Pressed -> Activate!
        if (!state.currentTrack) {
          showNotification('Play a track first to find its alternate versions & remixes! 🎵');
          return;
        }

        const baseTitle = extractBaseSongTitle(state.currentTrack.title);
        const currentTrackArtist = (state.currentTrack.artist || '').toLowerCase();
        const pageArtist = (state.currentArtistName || '').toLowerCase();
        const isAuthorMatch = currentTrackArtist.includes(pageArtist) || pageArtist.includes(currentTrackArtist) || (state.currentTrack.title || '').toLowerCase().includes(pageArtist);

        if (!isAuthorMatch) {
          showNotification(`Now playing "${state.currentTrack.title}" by ${state.currentTrack.artist}. Searching versions with ${state.currentArtistName}...`);
        }

        state.artistVersionsMode = true;
        dom.artistVersionsToggleBtn.classList.add('active');
        if (dom.artistVersionsBtnText) {
          dom.artistVersionsBtnText.textContent = `Versions of "${baseTitle}" (Click to deactivate)`;
        }
        if (dom.artistSectionTitle) {
          dom.artistSectionTitle.textContent = `⚡ Versions, Remixes & Productions of "${baseTitle}"`;
        }
        showNotification(`Finding all versions & remixes of "${baseTitle}" under ${state.currentArtistName} 🔀`);
        loadArtistCatalog();
      }
    });
  }
}

async function showArtistPage(artistName, pushHistory = true, resetFilters = true, initialAvatar = '') {
  if (!artistName) return;
  if (pushHistory !== false) {
    navHistory.push('artistDetail', { artistName, avatar: initialAvatar });
  }

  // Always close floating search dropdown and filter panels when viewing author page
  closeSearchFilterPanel();
  closeSearchDropdown();

  if (state.currentArtistName !== artistName) {
    state.artistAllTracks = [];
    state.artistTracks = [];
  }
  state.currentArtistName = artistName;

  if (resetFilters) {
    state.artistLibraryFilter = 'all';
    state.artistVersionsMode = false;
    if (dom.artistVersionsToggleBtn) {
      dom.artistVersionsToggleBtn.classList.remove('active');
      if (dom.artistVersionsBtnText) dom.artistVersionsBtnText.textContent = 'Running Song Versions & Remixes';
    }
    if (dom.artistSectionTitle) {
      dom.artistSectionTitle.textContent = 'Popular Releases & Records';
    }
    if (dom.artistLibraryFilters) {
      dom.artistLibraryFilters.querySelectorAll('.artist-filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.library === 'all');
      });
    }
  }

  if (dom.artistHeroName) dom.artistHeroName.textContent = artistName;
  if (dom.artistHeroSubtitle) dom.artistHeroSubtitle.textContent = 'Multi-Library Catalog • Apple Music, Spotify, TIDAL, Deezer, SoundCloud & Audius';

  // If author card photo is available, set it immediately!
  if (initialAvatar && dom.artistAvatarImg) {
    dom.artistAvatarImg.src = initialAvatar;
    dom.artistAvatarImg.style.display = 'block';
    if (dom.artistAvatar) dom.artistAvatar.style.display = 'none';
  } else {
    if (dom.artistAvatarImg) dom.artistAvatarImg.style.display = 'none';
    if (dom.artistAvatar) dom.artistAvatar.style.display = 'flex';
  }

  // If we already have tracks in memory for this artist, render immediately in 0ms!
  if (state.artistAllTracks && state.artistAllTracks.length > 0 && !state.artistVersionsMode) {
    try {
      const filtered = state.artistLibraryFilter === 'all'
        ? state.artistAllTracks
        : state.artistAllTracks.filter(t => (t.source || '').toLowerCase() === state.artistLibraryFilter.toLowerCase());
      state.artistTracks = filtered;
      renderTrackList(dom.artistTracksList, filtered);
      if (dom.artistTracksCount) dom.artistTracksCount.textContent = `${filtered.length} records`;
    } catch (err) {
      console.warn('[showArtistPage] Instant render warning:', err);
    }
  } else {
    if (dom.artistTracksCount) dom.artistTracksCount.textContent = 'Loading records...';
    dom.artistTracksList.innerHTML = '<div class="loading-spinner">Loading author releases & records...</div>';
  }

  switchView('artistDetail', false);

  await loadArtistCatalog(initialAvatar);
}

async function loadArtistCatalog(fallbackAvatar = '', attempt = 1) {
  const artistName = state.currentArtistName;
  if (!artistName) return;

  // Clear any existing retry timers
  if (state.artistRetryTimeout) {
    clearTimeout(state.artistRetryTimeout);
    clearInterval(state.artistRetryTimeout);
    state.artistRetryTimeout = null;
  }

  const library = state.artistLibraryFilter || 'all';
  const isVersionsMode = state.artistVersionsMode;
  let trackNameParam = '';

  if (isVersionsMode && state.currentTrack) {
    trackNameParam = extractBaseSongTitle(state.currentTrack.title);
  }

  const cacheKey = `${artistName.toLowerCase()}__${library}__${trackNameParam.toLowerCase()}`;

  // 1. FAST IN-MEMORY FILTER: If artistAllTracks is already populated and not in versions mode
  if (!isVersionsMode && state.artistAllTracks && state.artistAllTracks.length > 0) {
    try {
      const filtered = library === 'all'
        ? state.artistAllTracks
        : state.artistAllTracks.filter(t => (t.source || '').toLowerCase() === library.toLowerCase());
      state.artistTracks = filtered;
      if (filtered.length > 0) {
        renderTrackList(dom.artistTracksList, filtered);
        if (dom.artistTracksCount) dom.artistTracksCount.textContent = `${filtered.length} records`;
      } else {
        if (dom.artistTracksCount) dom.artistTracksCount.textContent = '0 records';
        dom.artistTracksList.innerHTML = `
          <div class="empty-state">
            <p>No releases found in ${library.toUpperCase()} for ${esc(artistName)}</p>
            <small>Select "All Libraries" to see all ${state.artistAllTracks.length} catalog releases</small>
          </div>
        `;
      }
      return;
    } catch (memErr) {
      console.warn('[loadArtistCatalog] Memory filter error:', memErr);
    }
  }

  // 2. FAST CACHE HIT: Instant render without network roundtrip!
  const cachedData = state.artistCatalogCache ? state.artistCatalogCache.get(cacheKey) : null;
  if (cachedData && cachedData.results && cachedData.results.length > 0) {
    try {
      state.artistTracks = cachedData.results;
      if (library === 'all' && !isVersionsMode) {
        state.artistAllTracks = cachedData.results;
      }
      if (cachedData.avatar && dom.artistAvatarImg) {
        dom.artistAvatarImg.src = cachedData.avatar;
        dom.artistAvatarImg.style.display = 'block';
        if (dom.artistAvatar) dom.artistAvatar.style.display = 'none';
      }
      renderTrackList(dom.artistTracksList, cachedData.results);
      if (dom.artistTracksCount) {
        dom.artistTracksCount.textContent = `${cachedData.results.length} records`;
      }
      return;
    } catch (cacheErr) {
      console.warn('[loadArtistCatalog] Cache render error:', cacheErr);
    }
  }

  // 3. Abort prior in-flight request when user clicks between tabs
  if (state.artistAbortController) {
    try {
      state.artistAbortController.abort();
    } catch (e) {}
  }
  state.artistAbortController = new AbortController();

  // Only show loading spinner if nothing is currently rendered to prevent flickering or wiping loaded items
  if (!dom.artistTracksList.children.length || dom.artistTracksList.querySelector('.empty-state') || dom.artistTracksList.querySelector('.loading-spinner')) {
    const attemptNotice = attempt > 1 ? ` (Auto-reconnecting... attempt ${attempt}/3)` : '';
    dom.artistTracksList.innerHTML = isVersionsMode
      ? `<div class="loading-spinner">Searching all versions & remixes of "${esc(trackNameParam || 'current song')}" across ${library.toUpperCase()}...${attemptNotice}</div>`
      : `<div class="loading-spinner">Loading ${library === 'all' ? 'all' : library.toUpperCase()} catalog releases for ${esc(artistName)}...${attemptNotice}</div>`;
  }

  try {
    const params = new URLSearchParams({
      name: artistName,
      library: library,
      limit: 60
    });
    if (trackNameParam) {
      params.append('trackName', trackNameParam);
    }

    const res = await fetch(`/api/artist?${params.toString()}`, {
      signal: state.artistAbortController.signal
    });

    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}`);
    }

    const data = await res.json();
    
    // Discard response if user has navigated away to a different artist
    if (state.currentArtistName.toLowerCase() !== artistName.toLowerCase()) {
      return;
    }

    const tracks = data.results || [];

    if (library === 'all' && !isVersionsMode) {
      state.artistAllTracks = tracks;
    }

    // Filter according to current state.artistLibraryFilter (in case user clicked a filter pill while fetch was in-flight!)
    const currentLib = state.artistLibraryFilter || 'all';
    let displayTracks = tracks;
    if (!isVersionsMode && currentLib !== 'all' && library === 'all') {
      displayTracks = tracks.filter(t => (t.source || '').toLowerCase() === currentLib.toLowerCase());
    }
    state.artistTracks = displayTracks;

    // Pick best avatar: data.avatar > fallbackAvatar > first track with artwork
    let chosenAvatar = data.avatar || fallbackAvatar;
    if (!chosenAvatar && tracks.length > 0) {
      const trackWithArt = tracks.find(t => t.artwork && !t.artwork.includes('placeholder'));
      if (trackWithArt) {
        chosenAvatar = trackWithArt.artwork || trackWithArt.artworkSmall;
      }
    }

    if (chosenAvatar && dom.artistAvatarImg) {
      dom.artistAvatarImg.src = chosenAvatar;
      dom.artistAvatarImg.style.display = 'block';
      if (dom.artistAvatar) dom.artistAvatar.style.display = 'none';
    }

    if (!displayTracks.length) {
      if (dom.artistTracksCount) {
        dom.artistTracksCount.textContent = '0 records';
      }
      // Auto-retry once on empty response in case an upstream API was briefly delayed
      if (attempt < 2 && tracks.length === 0) {
        state.artistRetryTimeout = setTimeout(() => {
          loadArtistCatalog(chosenAvatar || fallbackAvatar, attempt + 1);
        }, 800);
        return;
      }

      dom.artistTracksList.innerHTML = `
        <div class="empty-state">
          <p>No ${isVersionsMode ? 'alternate versions or remixes' : 'records'} found in ${currentLib === 'all' ? 'any catalog' : currentLib.toUpperCase()}</p>
          <small>${isVersionsMode ? 'Try switching library filters to All Libraries or SoundCloud' : 'Try selecting All Libraries to search all catalogs'}</small>
        </div>
      `;
      return;
    }

    // Save into cache for instantaneous future views
    if (state.artistCatalogCache) {
      state.artistCatalogCache.set(cacheKey, { ...data, avatar: chosenAvatar, results: tracks });
    }

    // Render tracks first, then update counter in lockstep
    renderTrackList(dom.artistTracksList, displayTracks);
    if (dom.artistTracksCount) {
      dom.artistTracksCount.textContent = `${displayTracks.length} records`;
    }

    // Failsafe check: if container still shows spinner, force re-render
    if (dom.artistTracksList.querySelector('.loading-spinner') && displayTracks.length > 0) {
      renderTrackList(dom.artistTracksList, displayTracks);
    }
  } catch (e) {
    if (e.name === 'AbortError') {
      // Quietly ignore aborted requests; if tracks already exist, keep them visible!
      if (state.artistTracks && state.artistTracks.length > 0) {
        renderTrackList(dom.artistTracksList, state.artistTracks);
      }
      return;
    }

    console.warn(`[Author Catalog] Attempt ${attempt} failed:`, e);

    // AUTO-RETRY HOT FIX: immediately retries up to 3 times automatically
    if (attempt < 3) {
      state.artistRetryTimeout = setTimeout(() => {
        loadArtistCatalog(fallbackAvatar, attempt + 1);
      }, 700 * attempt);
      return;
    }

    // Display self-healing countdown timer that automatically refreshes until results appear
    let secondsLeft = 3;
    dom.artistTracksList.innerHTML = `
      <div class="empty-state">
        <p>Connecting to ${library === 'all' ? 'music catalogs' : library.toUpperCase()}...</p>
        <small id="autoRefreshCountdownText">Auto-refreshing in ${secondsLeft}s...</small>
        <div style="margin-top:14px;">
          <button id="retryArtistBtn" class="btn-filter-apply" style="padding:7px 20px;font-size:13px;border-radius:20px;cursor:pointer;">Refresh Now</button>
        </div>
      </div>
    `;

    const retryBtn = $('retryArtistBtn');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        if (state.artistRetryTimeout) clearInterval(state.artistRetryTimeout);
        loadArtistCatalog(fallbackAvatar, 1);
      });
    }

    const countdownText = $('autoRefreshCountdownText');
    state.artistRetryTimeout = setInterval(() => {
      secondsLeft--;
      if (countdownText) {
        countdownText.textContent = `Auto-refreshing in ${secondsLeft}s...`;
      }
      if (secondsLeft <= 0) {
        clearInterval(state.artistRetryTimeout);
        state.artistRetryTimeout = null;
        loadArtistCatalog(fallbackAvatar, 1);
      }
    }, 1000);
  }
}

// --- Dynamic Search Bar Position Transition (Hero Mid-Screen <-> Top Bar) ---
function updateSearchHeroPosition(shouldCenter, animate = true) {
  if (!dom.searchContainer) return;

  const inputVal = dom.searchInput ? dom.searchInput.value.trim() : '';

  // If should not center, or not on search view, or input has text -> return smoothly to top bar
  if (!shouldCenter || state.currentView !== 'search' || inputVal.length > 0) {
    dom.searchContainer.classList.remove('is-hero-center');
    dom.searchContainer.style.transition = animate
      ? 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.45s ease, max-width 0.52s cubic-bezier(0.16, 1, 0.3, 1)'
      : 'none';
    dom.searchContainer.style.transform = 'translate3d(0, 0, 0)';
    return;
  }

  // Ensure search prompt is active and visible before calculating layout coordinates
  if (dom.searchPrompt) {
    dom.searchPrompt.style.display = 'flex';
    dom.searchPrompt.classList.remove('fade-out');
  }
  if (dom.searchResults) {
    dom.searchResults.style.display = 'none';
  }

  // If page was scrolled during previous search results, reset scroll position to top
  const scrollContainer = document.querySelector('.content-scroll');
  if (scrollContainer && scrollContainer.scrollTop > 0) {
    scrollContainer.scrollTop = 0;
  }

  const anchor = dom.searchHeroAnchor || $('searchHeroAnchor');
  const main = dom.mainContent || document.querySelector('.main-content');
  const topBar = dom.topBar || document.querySelector('.top-bar');

  if (!main || !topBar) return;

  // Measure base position in topbar
  const topBarRect = topBar.getBoundingClientRect();
  const baseLeft = topBarRect.left + dom.searchContainer.offsetLeft;
  const baseTop = topBarRect.top + dom.searchContainer.offsetTop;

  dom.searchContainer.classList.add('is-hero-center');
  const heroWidth = dom.searchContainer.offsetWidth || 620;

  let targetLeft = 0;
  let targetTop = 0;

  // Guarantee search bar never overlaps prompt text (h1 or p) under any device/screen height!
  const promptP = dom.searchPrompt ? dom.searchPrompt.querySelector('p') : null;
  const promptPRect = promptP ? promptP.getBoundingClientRect() : null;
  const minSafeTop = promptPRect ? (promptPRect.bottom + 18) : 0;

  if (anchor && anchor.offsetHeight > 0) {
    const anchorRect = anchor.getBoundingClientRect();
    targetLeft = anchorRect.left + (anchorRect.width / 2) - (heroWidth / 2);
    // Guarantee targetTop is strictly at or below minSafeTop
    targetTop = Math.max(anchorRect.top, minSafeTop);
  } else if (promptPRect && promptPRect.bottom > 0) {
    // If anchor is not measured yet, place directly below subtitle p
    targetLeft = promptPRect.left + (promptPRect.width / 2) - (heroWidth / 2);
    targetTop = promptPRect.bottom + 22;
  } else {
    // Fallback: optical mid-screen of main-content
    const mainRect = main.getBoundingClientRect();
    targetLeft = mainRect.left + (mainRect.width / 2) - (heroWidth / 2);
    targetTop = mainRect.top + Math.max(180, mainRect.height * 0.32);
  }

  const deltaX = Math.round(targetLeft - baseLeft);
  const deltaY = Math.round(targetTop - baseTop);

  dom.searchContainer.style.transition = animate
    ? 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.45s ease, max-width 0.52s cubic-bezier(0.16, 1, 0.3, 1)'
    : 'none';
  dom.searchContainer.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
}

// --- Search with Unlimited Pagination & Quick Dropdown ---
function setupSearch() {
  dom.searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    dom.clearSearch.style.display = query ? 'block' : 'none';

    clearTimeout(state.searchDebounce);

    if (state.currentView === 'search') {
      if (query) {
        // Something typed: dynamically fade & glide to above again with smooth transaction!
        updateSearchHeroPosition(false, true);
        if (dom.searchPrompt) dom.searchPrompt.classList.add('fade-out');
      } else {
        // Empty query: glide back to mid of screen!
        if (dom.searchPrompt) {
          dom.searchPrompt.style.display = 'flex';
          dom.searchPrompt.classList.remove('fade-out');
        }
        if (dom.searchResults) dom.searchResults.style.display = 'none';
        const scrollEl = document.querySelector('.content-scroll');
        if (scrollEl) scrollEl.scrollTop = 0;
        state.searchQuery = '';
        state.searchResults = [];
        state.searchOffset = 0;
        requestAnimationFrame(() => {
          updateSearchHeroPosition(true, true);
        });
        return;
      }
    } else {
      if (!query) {
        closeSearchDropdown();
        return;
      }
    }

    state.searchDebounce = setTimeout(() => {
      state.searchQuery = query;

      if (state.currentView !== 'search') {
        // Show floating dropdown results when on different views
        performDropdownSearch(query);
      } else {
        // Regular full in-view search when on Search tab
        closeSearchDropdown();
        state.searchOffset = 0;
        state.searchResults = [];
        performSearch(query, 0, false);
      }
    }, 280);
  });

  dom.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const query = dom.searchInput.value.trim();
      if (query) {
        closeSearchDropdown();
        switchView('search');
        dom.searchInput.value = query;
        updateSearchHeroPosition(false, true);
        if (dom.searchPrompt) dom.searchPrompt.classList.add('fade-out');
        state.searchQuery = query;
        state.searchOffset = 0;
        state.searchResults = [];
        performSearch(query, 0, false);
      }
    }
  });

  dom.clearSearch.addEventListener('click', () => {
    dom.searchInput.value = '';
    dom.clearSearch.style.display = 'none';
    closeSearchDropdown();
    if (state.currentView === 'search') {
      if (dom.searchPrompt) {
        dom.searchPrompt.style.display = 'flex';
        dom.searchPrompt.classList.remove('fade-out');
      }
      if (dom.searchResults) dom.searchResults.style.display = 'none';
      const scrollEl = document.querySelector('.content-scroll');
      if (scrollEl) scrollEl.scrollTop = 0;
      state.searchQuery = '';
      state.searchResults = [];
      state.searchOffset = 0;
      requestAnimationFrame(() => {
        updateSearchHeroPosition(true, true);
      });
    }
    dom.searchInput.focus();
  });

  // Genre pills
  $$('.genre-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      const query = pill.dataset.query;
      closeSearchDropdown();
      switchView('search');
      dom.searchInput.value = query;
      dom.clearSearch.style.display = 'block';
      updateSearchHeroPosition(false, true);
      if (dom.searchPrompt) dom.searchPrompt.classList.add('fade-out');
      state.searchQuery = query;
      state.searchOffset = 0;
      state.searchResults = [];
      performSearch(query, 0, false);
    });
  });

  // Load more button
  if (dom.loadMoreBtn) {
    dom.loadMoreBtn.addEventListener('click', () => {
      if (state.searchQuery && !state.isLoadingSearch && state.hasMoreResults) {
        performSearch(state.searchQuery, state.searchOffset, true);
      }
    });
  }

  // Adjust mid-screen position on window resize
  window.addEventListener('resize', () => {
    if (state.currentView === 'search' && dom.searchContainer && dom.searchContainer.classList.contains('is-hero-center')) {
      updateSearchHeroPosition(true, false);
    }
  });
}

// --- Floating Search Dropdown Quick Results Menu ---
function setupSearchDropdown() {
  if (dom.dropdownViewAllBtn) {
    dom.dropdownViewAllBtn.addEventListener('click', () => {
      closeSearchDropdown();
      switchView('search');
      if (state.searchQuery) {
        dom.searchInput.value = state.searchQuery;
        updateSearchHeroPosition(false, true);
        if (dom.searchPrompt) dom.searchPrompt.classList.add('fade-out');
        state.searchOffset = 0;
        state.searchResults = [];
        performSearch(state.searchQuery, 0, false);
      }
    });
  }

  // Close dropdown when clicking outside search container
  document.addEventListener('click', (e) => {
    if (dom.searchContainer && !dom.searchContainer.contains(e.target)) {
      closeSearchDropdown();
    }
  });
}

function openSearchDropdown() {
  if (dom.searchDropdownMenu) dom.searchDropdownMenu.style.display = 'block';
}

function closeSearchDropdown() {
  if (dom.searchDropdownMenu) dom.searchDropdownMenu.style.display = 'none';
}

async function performDropdownSearch(query) {
  if (!query) {
    closeSearchDropdown();
    return;
  }

  if (dom.searchResultsSection) dom.searchResultsSection.style.display = 'block';
  openSearchDropdown();
  dom.dropdownResultsList.innerHTML = '<div class="dropdown-loading">Searching full-length tracks...</div>';

  try {
    const params = new URLSearchParams({
      q: query,
      limit: 6,
      library: state.searchFilters.library || 'all',
      type: state.searchFilters.type || 'track',
      period: state.searchFilters.period || 'all',
      length: state.searchFilters.length || 'any'
    });
    const res = await fetch(`/api/search?${params.toString()}`);
    const data = await res.json();
    const items = data.results || [];

    if (!items.length) {
      dom.dropdownResultsList.innerHTML = `<div class="dropdown-loading">No matching ${data.type === 'author' ? 'authors' : 'tracks'} found</div>`;
      return;
    }

    if (data.type === 'author') {
      dom.dropdownResultsList.innerHTML = items.map((a, i) => `
        <div class="dropdown-item" data-idx="${i}">
          <img class="dropdown-item-art" src="${a.avatar || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop'}" alt="" style="border-radius:50%;object-fit:cover;" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop';">
          <div class="dropdown-item-info">
            <div class="dropdown-item-title-row">
              <span class="dropdown-item-title-text" title="${esc(a.name)}">${esc(a.name)}</span>
              ${getSourceBadgeHTML(a.source)}
            </div>
            <div class="dropdown-item-artist">${esc(a.subtitle || 'Artist / Author')}</div>
          </div>
          <div class="dropdown-play-icon" style="color:var(--accent);display:flex;align-items:center;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
          </div>
        </div>
      `).join('');

      dom.dropdownResultsList.querySelectorAll('.dropdown-item').forEach(item => {
        item.addEventListener('click', () => {
          const idx = parseInt(item.dataset.idx);
          const author = items[idx];
          closeSearchDropdown();
          closeSearchFilterPanel();
          showArtistPage(author.name, true, true, author.avatar || '');
        });
      });
      return;
    }

    dom.dropdownResultsList.innerHTML = items.map((track, i) => {
      const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
      const art = track.artworkSmall || track.artwork || fallbackArt;
      return `
      <div class="dropdown-item" data-idx="${i}">
        <img class="dropdown-item-art" src="${art}" alt="" loading="lazy" onerror="this.onerror=null;this.src=getTrackFallbackArtSVG('${escJs(track.title)}','${escJs(track.artist)}');">
        <div class="dropdown-item-info">
          <div class="dropdown-item-title-row">
            <span class="dropdown-item-title-text" title="${esc(track.title)}">${esc(track.title)}</span>
            ${getSourceBadgeHTML(track.source)}
          </div>
          <div class="dropdown-item-artist">${esc(track.artist)}</div>
        </div>
        <div class="dropdown-item-duration">${formatTime(track.duration)}</div>
        <div class="dropdown-play-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </div>
      </div>
    `;
    }).join('');

    dom.dropdownResultsList.querySelectorAll('.dropdown-item').forEach(item => {
      item.addEventListener('click', () => {
        const idx = parseInt(item.dataset.idx);
        const selectedTrack = items[idx];
        state.queue = [...items];
        playTrack(selectedTrack, idx);
        updateQueueView();
        closeSearchDropdown();
      });
    });
  } catch (err) {
    dom.dropdownResultsList.innerHTML = '<div class="dropdown-loading">Search unavailable</div>';
  }
}

// --- Search Filter Settings Panel (⚙️) ---
function setupSearchFilters() {
  if (dom.searchFilterBtn) {
    dom.searchFilterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSearchFilterPanel();
    });
  }

  if (dom.filterPanelClose) {
    dom.filterPanelClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSearchFilterPanel();
    });
  }

  // Prevent clicks inside panel from closing it
  if (dom.searchFilterPanel) {
    dom.searchFilterPanel.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  // Global click listener to close filter panel if clicked outside
  document.addEventListener('click', (e) => {
    if (dom.searchFilterPanel && dom.searchFilterPanel.style.display !== 'none') {
      if (dom.searchFilterBtn && dom.searchFilterBtn.contains(e.target)) return;
      if (dom.searchFilterPanel.contains(e.target)) return;
      closeSearchFilterPanel();
    }
  });

  // Chip selection handlers
  $$('.filter-pill-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const filterKey = btn.dataset.filter;
      const val = btn.dataset.val;
      if (!filterKey || !val) return;

      const parentRow = btn.closest('.filter-chips-row');
      if (parentRow) {
        parentRow.querySelectorAll('.filter-pill-btn').forEach(b => b.classList.remove('active'));
      }
      btn.classList.add('active');

      state.searchFilters[filterKey] = val;
      updateFilterActiveDot();
    });
  });

  // Reset Button
  if (dom.filterResetBtn) {
    dom.filterResetBtn.addEventListener('click', () => {
      resetSearchFilters();
      showNotification('Filters reset to defaults');
    });
  }

  // Apply Button
  if (dom.filterApplyBtn) {
    dom.filterApplyBtn.addEventListener('click', () => {
      closeSearchFilterPanel();
      const query = (dom.searchInput ? dom.searchInput.value.trim() : '') || state.searchQuery;
      if (query) {
        if (state.currentView !== 'search') {
          switchView('search');
        }
        dom.searchInput.value = query;
        dom.clearSearch.style.display = 'block';
        state.searchQuery = query;
        state.searchOffset = 0;
        state.searchResults = [];
        performSearch(query, 0, false);
      }
    });
  }

  // Direct Search Library Bar (Web/PC view)
  const searchLibBar = document.getElementById('searchLibraryBar');
  if (searchLibBar) {
    searchLibBar.querySelectorAll('button[data-search-lib]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        searchLibBar.querySelectorAll('button[data-search-lib]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const lib = btn.dataset.searchLib || 'all';
        state.searchFilters.library = lib;
        // Sync filter-pill-btn
        $$('#filterLibraryRow .filter-pill-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.val === lib);
        });
        updateFilterActiveDot();
        const query = (dom.searchInput ? dom.searchInput.value.trim() : '') || state.searchQuery;
        if (query) {
          state.searchOffset = 0;
          state.searchResults = [];
          performSearch(query, 0, false);
        }
      });
    });
  }

  updateFilterActiveDot();
}

function toggleSearchFilterPanel() {
  if (!dom.searchFilterPanel) return;
  const isHidden = dom.searchFilterPanel.style.display === 'none' || !dom.searchFilterPanel.style.display;
  if (isHidden) {
    closeSearchDropdown();
    dom.searchFilterPanel.style.display = 'block';
  } else {
    dom.searchFilterPanel.style.display = 'none';
  }
}

function closeSearchFilterPanel() {
  if (dom.searchFilterPanel) dom.searchFilterPanel.style.display = 'none';
}

function updateFilterActiveDot() {
  const f = state.searchFilters;
  const isCustom = (f.library !== 'all') || (f.type !== 'track') || (f.period !== 'all') || (f.length !== 'any');
  if (dom.filterActiveDot) {
    dom.filterActiveDot.style.display = isCustom ? 'block' : 'none';
  }
  if (dom.searchFilterBtn) {
    dom.searchFilterBtn.classList.toggle('active-filters', isCustom);
  }
}

function resetSearchFilters() {
  state.searchFilters = {
    library: 'all',
    type: 'track',
    period: 'all',
    length: 'any'
  };

  $$('.filter-pill-btn').forEach(btn => {
    const filter = btn.dataset.filter;
    const val = btn.dataset.val;
    const isDefault = (filter === 'library' && val === 'all') ||
                      (filter === 'type' && val === 'track') ||
                      (filter === 'period' && val === 'all') ||
                      (filter === 'length' && val === 'any');
    btn.classList.toggle('active', isDefault);
  });

  updateFilterActiveDot();

  if (state.currentView === 'search' && (state.searchQuery || (dom.searchInput && dom.searchInput.value.trim()))) {
    const query = state.searchQuery || dom.searchInput.value.trim();
    state.searchOffset = 0;
    state.searchResults = [];
    performSearch(query, 0, false);
  }
}

// --- Render Author / Artist Grid ---
function renderAuthorGrid(container, authors) {
  if (!authors || !authors.length) {
    container.innerHTML = '<div class="empty-state"><p>No authors or artists found</p><small>Try adjusting your search filters or query</small></div>';
    return;
  }

  container.innerHTML = `
    <div class="artist-results-grid">
      ${authors.map((a, i) => `
        <div class="artist-search-card" data-idx="${i}" data-name="${esc(a.name)}">
          <div class="artist-search-avatar-wrap">
            <img class="artist-search-avatar" src="${a.avatar || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop'}" alt="${esc(a.name)}" loading="lazy" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=320&auto=format&fit=crop';">
          </div>
          <div class="artist-search-name" title="${esc(a.name)}">${esc(a.name)}</div>
          <div class="artist-search-subtitle">${esc(a.subtitle || 'Artist')}</div>
          ${getSourceBadgeHTML(a.source)}
        </div>
      `).join('')}
    </div>
  `;

  container.querySelectorAll('.artist-search-card').forEach(card => {
    card.addEventListener('click', () => {
      const idx = parseInt(card.dataset.idx);
      const author = authors[idx];
      const name = card.dataset.name || (author ? author.name : '');
      const avatar = author ? (author.avatar || '') : '';
      if (name) {
        showArtistPage(name, true, true, avatar);
      }
    });
  });
}

// --- Perform In-View Search with AbortController & Multi-API Filters ---
async function performSearch(query, offset = 0, isAppend = false, attempt = 1) {
  // Clear any active search retry timers
  if (!isAppend && attempt === 1 && state.searchRetryTimeout) {
    clearTimeout(state.searchRetryTimeout);
    clearInterval(state.searchRetryTimeout);
    state.searchRetryTimeout = null;
  }

  // If starting a fresh search, cancel any previous in-flight search to prevent race conditions
  if (!isAppend && attempt === 1 && state.searchAbortController) {
    try {
      state.searchAbortController.abort();
    } catch (e) {}
  }

  if (!isAppend && attempt === 1) {
    state.searchAbortController = new AbortController();
  }

  state.isLoadingSearch = true;

  dom.searchPrompt.style.display = 'none';
  dom.searchResults.style.display = 'block';

  const filterType = state.searchFilters.type || 'track';
  const filterLib = state.searchFilters.library || 'all';
  const filterPeriod = state.searchFilters.period || 'all';
  const filterLength = state.searchFilters.length || 'any';
  const typeLabel = filterType === 'author' ? 'Authors & Artists' : (filterType === 'podcast' ? 'Podcasts' : 'Results');
  dom.searchResultsTitle.textContent = `${typeLabel} for "${query}"`;

  const cacheKey = `${query.toLowerCase()}__${offset}__${filterLib}__${filterType}__${filterPeriod}__${filterLength}`;

  // 1. FAST IN-MEMORY CACHE HIT: Instant 0ms render!
  if (!isAppend && attempt === 1 && state.searchQueryCache && state.searchQueryCache.has(cacheKey)) {
    const cached = state.searchQueryCache.get(cacheKey);
    const onlyAudius = cached.results && cached.results.length > 0 && cached.results.every(t => (t.source || '').toLowerCase() === 'audius');
    if (!onlyAudius || filterLib === 'audius') {
      state.searchResults = cached.results || [];
    state.searchOffset = offset + (cached.results ? cached.results.length : 0);
    state.hasMoreResults = cached.hasMoreResults || false;
    state.isLoadingSearch = false;

    if (cached.type === 'author') {
      renderAuthorGrid(dom.searchResultsList, state.searchResults);
      if (dom.resultsCountBadge) dom.resultsCountBadge.textContent = `${state.searchResults.length} authors / artists`;
    } else {
      renderTrackList(dom.searchResultsList, state.searchResults);
      if (dom.resultsCountBadge) dom.resultsCountBadge.textContent = `${state.searchResults.length} tracks`;
    }

    if (dom.loadMoreContainer && dom.noMoreResults) {
      if (state.hasMoreResults) {
        dom.loadMoreContainer.style.display = 'flex';
        dom.loadMoreBtn.textContent = 'Load More Results';
        dom.loadMoreBtn.disabled = false;
        dom.noMoreResults.style.display = 'none';
      } else {
        dom.loadMoreContainer.style.display = 'none';
        dom.noMoreResults.style.display = state.searchResults.length > 0 ? 'block' : 'none';
      }
    }
    return;
    }
  }

  if (!isAppend) {
    const attemptNotice = attempt > 1 ? ` (Auto-reconnecting... attempt ${attempt}/3)` : '';
    dom.searchResultsList.innerHTML = `<div class="loading-spinner">Searching catalog...${attemptNotice}</div>`;
    if (dom.loadMoreContainer) dom.loadMoreContainer.style.display = 'none';
    if (dom.noMoreResults) dom.noMoreResults.style.display = 'none';
  } else {
    dom.loadMoreBtn.textContent = 'Loading more...';
    dom.loadMoreBtn.disabled = true;
  }

  const limit = 40;
  try {
    const params = new URLSearchParams({
      q: query,
      limit: limit,
      offset: offset,
      library: filterLib,
      type: filterType,
      period: filterPeriod,
      length: filterLength
    });

    let data = null;
    let isAborted = false;
    try {
      const res = await fetch(`/api/search?${params.toString()}`, {
        signal: state.searchAbortController ? state.searchAbortController.signal : undefined
      });
      if (res.ok) data = await res.json();
    } catch (e) {
      if (e.name === 'AbortError') {
        isAborted = true;
        return;
      }
    }
    if (isAborted) return;

    // Fallback: ONLY search Audius public catalog directly if user specifically requested audius or server is truly offline AND this is the final attempt
    let usedFallback = false;
    if (!data && attempt >= 2 && (filterLib === 'all' || filterLib === 'audius') && filterType === 'track') {
      try {
        const audiusRes = await fetch(`${AUDIUS_PUBLIC_API}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=Musicfy`);
        if (audiusRes.ok) {
          const json = await audiusRes.json();
          const items = (json.data || []).map(formatDirectAudiusTrack).filter(Boolean);
          data = { results: items, total: items.length, hasMore: false, type: 'track' };
          usedFallback = true;
        }
      } catch (e) {}
    }

    if (!data) {
      throw new Error('Search failed: server and fallback unreachable');
    }
    const newItems = data.results || [];
    const isAuthor = data.type === 'author';

    if (isAppend) {
      state.searchResults = state.searchResults.concat(newItems);
    } else {
      state.searchResults = newItems;
    }

    state.searchOffset = offset + newItems.length;
    // Authors are returned merged in a single batch; tracks support pagination
    state.hasMoreResults = !isAuthor && newItems.length >= limit;

    // Save into cache for instantaneous future views (never cache fallback data)
    if (!isAppend && !usedFallback && state.searchQueryCache) {
      state.searchQueryCache.set(cacheKey, {
        results: newItems,
        type: data.type,
        hasMoreResults: state.hasMoreResults
      });
    }

    if (!state.searchResults || state.searchResults.length === 0) {
      dom.searchResultsList.innerHTML = `
        <div class="empty-state">
          <p>No ${isAuthor ? 'authors or artists' : 'records'} found for "${esc(query)}"</p>
          <small>Try checking your spelling or adjusting your search filters ⚙️</small>
        </div>
      `;
      if (dom.resultsCountBadge) dom.resultsCountBadge.textContent = '0 results';
      if (dom.loadMoreContainer) dom.loadMoreContainer.style.display = 'none';
      if (dom.noMoreResults) dom.noMoreResults.style.display = 'none';
      return;
    }

    if (isAuthor) {
      renderAuthorGrid(dom.searchResultsList, state.searchResults);
      if (dom.resultsCountBadge) {
        dom.resultsCountBadge.textContent = `${state.searchResults.length} authors / artists`;
      }
    } else {
      renderTrackList(dom.searchResultsList, state.searchResults);
      if (dom.resultsCountBadge) {
        dom.resultsCountBadge.textContent = `${state.searchResults.length} tracks`;
      }
    }

    if (dom.loadMoreContainer && dom.noMoreResults) {
      if (state.hasMoreResults) {
        dom.loadMoreContainer.style.display = 'flex';
        dom.loadMoreBtn.textContent = 'Load More Results';
        dom.loadMoreBtn.disabled = false;
        dom.noMoreResults.style.display = 'none';
      } else {
        dom.loadMoreContainer.style.display = 'none';
        if (state.searchResults.length > 0) {
          dom.noMoreResults.style.display = 'block';
        } else {
          dom.noMoreResults.style.display = 'none';
        }
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      // Aborted intentionally due to newer search query, ignore quietly
      return;
    }
    console.warn(`[Search] Attempt ${attempt} failed:`, err);

    // AUTO-RETRY HOT FIX: immediately retries up to 3 times automatically
    if (attempt < 3) {
      if (state.searchRetryTimeout) clearTimeout(state.searchRetryTimeout);
      state.searchRetryTimeout = setTimeout(() => {
        performSearch(query, offset, isAppend, attempt + 1);
      }, 600 * attempt);
      return;
    }

    if (!isAppend) {
      let secondsLeft = 3;
      dom.searchResultsList.innerHTML = `
        <div class="empty-state">
          <p>Connecting to catalog for "${esc(query)}"...</p>
          <small id="searchAutoRefreshCountdown">Auto-refreshing in ${secondsLeft}s...</small>
          <div style="margin-top:14px;">
            <button id="retrySearchBtn" class="btn-filter-apply" style="padding:7px 20px;font-size:13px;border-radius:20px;cursor:pointer;">Retry Now</button>
          </div>
        </div>
      `;

      const retryBtn = $('retrySearchBtn');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => {
          if (state.searchRetryTimeout) clearInterval(state.searchRetryTimeout);
          performSearch(query, offset, isAppend, 1);
        });
      }

      const countdownText = $('searchAutoRefreshCountdown');
      state.searchRetryTimeout = setInterval(() => {
        secondsLeft--;
        if (countdownText) {
          countdownText.textContent = `Auto-refreshing in ${secondsLeft}s...`;
        }
        if (secondsLeft <= 0) {
          clearInterval(state.searchRetryTimeout);
          state.searchRetryTimeout = null;
          performSearch(query, offset, isAppend, 1);
        }
      }, 1000);
    }
  } finally {
    state.isLoadingSearch = false;
  }
}

// --- Direct Audius Decentralized Catalog Fallback ---
const AUDIUS_PUBLIC_API = 'https://api.audius.co';

function formatDirectAudiusTrack(track) {
  if (!track) return null;
  const durationMs = (track.duration || 0) * 1000;
  const artwork = track.artwork
    ? (track.artwork['1000x1000'] || track.artwork['480x480'] || track.artwork['150x150'] || '')
    : '';
  const artworkSmall = track.artwork
    ? (track.artwork['150x150'] || track.artwork['480x480'] || artwork)
    : '';

  return {
    id: `audius_${track.id}`,
    rawId: track.id,
    title: track.title || 'Untitled Track',
    artist: track.user ? (track.user.name || track.user.handle) : 'Unknown Artist',
    artistHandle: track.user ? track.user.handle : '',
    album: track.album_name || (track.user ? `${track.user.name}'s Release` : 'Single'),
    artwork: artwork || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop',
    artworkSmall: artworkSmall || artwork || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=150&auto=format&fit=crop',
    streamUrl: `${AUDIUS_PUBLIC_API}/v1/tracks/${track.id}/stream?app_name=Musicfy`,
    previewUrl: `${AUDIUS_PUBLIC_API}/v1/tracks/${track.id}/stream?app_name=Musicfy`,
    duration: durationMs || 180000,
    genre: track.genre || 'Electronic',
    releaseDate: track.created_at || new Date().toISOString(),
    isFullLength: true,
    library: 'audius'
  };
}

async function fetchDirectAudiusHome() {
  try {
    const res = await fetch(`${AUDIUS_PUBLIC_API}/v1/tracks/trending?app_name=Musicfy`);
    if (!res.ok) return null;
    const json = await res.json();
    const tracks = (json.data || []).map(formatDirectAudiusTrack).filter(Boolean);
    if (!tracks.length) return null;
    return {
      quickPicks: tracks.slice(0, 8),
      trendingHits: tracks.slice(0, 10),
      topCharts: tracks.slice(10, 20),
      chillVibes: tracks.slice(5, 15),
      workoutBeats: tracks.slice(12, 22),
      podcasts: []
    };
  } catch (e) {
    return null;
  }
}

// --- Home Feed Loader ---
async function loadHomeFeed() {
  try {
    let data = null;
    try {
      const res = await fetch('/api/home-feed');
      if (res.ok) data = await res.json();
    } catch (e) {}

    // If server is offline (e.g. mobile app without local PC), fetch Audius public API directly
    if (!data) {
      data = await fetchDirectAudiusHome();
    }

    if (data) {
      // 1. Render Quick Picks (Top compact row)
      renderQuickPicks(dom.quickPicksGrid, data.quickPicks || []);

      // 2. Render Categorized Sections
      renderTrackGrid(dom.trendingGrid, data.trendingHits || []);
      renderTrackGrid(dom.topChartsGrid, data.topCharts || []);
      renderTrackGrid(dom.chillGrid, data.chillVibes || []);
      renderTrackGrid(dom.workoutGrid, data.workoutBeats || []);

      // 3. Render Podcasts & Talk Shows Section
      if (dom.podcastsGrid) {
        if (data.podcasts && data.podcasts.length > 0) {
          renderTrackGrid(dom.podcastsGrid, data.podcasts);
        } else {
          dom.podcastsGrid.innerHTML = '<div class="empty-state"><p>No podcasts available right now</p></div>';
        }
      }
    }
  } catch (err) {
    console.error('Home feed error:', err);
    loadFeaturedFallback();
  }
}

function renderQuickPicks(container, tracks) {
  if (!container) return;
  if (!tracks.length) {
    container.innerHTML = '<div class="empty-state"><p>No shortcuts available</p></div>';
    return;
  }

  container.innerHTML = tracks.map((track, i) => {
    const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
    const art = track.artworkSmall || track.artwork || fallbackArt;
    return `
    <div class="quick-pick-card" data-idx="${i}">
      <img class="quick-pick-art" src="${art}" alt="${esc(track.title)}" loading="lazy" onerror="this.onerror=null;this.src=getTrackFallbackArtSVG('${escJs(track.title)}','${escJs(track.artist)}');">
      <div class="quick-pick-title" title="${esc(track.title)}">${esc(track.title)}</div>
      <button class="quick-play-btn" title="Play">
        <svg width="18" height="18" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
      </button>
    </div>
  `;
  }).join('');

  container.querySelectorAll('.quick-pick-card').forEach(card => {
    card.addEventListener('click', () => {
      const idx = parseInt(card.dataset.idx);
      state.queue = [...tracks];
      playTrack(tracks[idx], idx);
      updateQueueView();
    });
  });
}

async function loadFeaturedFallback() {
  try {
    let results = [];
    try {
      const res = await fetch('/api/featured');
      if (res.ok) {
        const data = await res.json();
        results = data.results || [];
      }
    } catch (e) {}

    if (!results.length) {
      const audiusRes = await fetch(`${AUDIUS_PUBLIC_API}/v1/tracks/trending?app_name=Musicfy`);
      if (audiusRes.ok) {
        const json = await audiusRes.json();
        results = (json.data || []).map(formatDirectAudiusTrack).filter(Boolean);
      }
    }

    if (results.length) {
      renderTrackGrid(dom.trendingGrid, results);
    }
  } catch (e) {}
}

// --- Render: Track Grid (cards) ---
function renderTrackGrid(container, tracks) {
  if (!tracks.length) {
    container.innerHTML = '<div class="empty-state"><p>No tracks found</p></div>';
    return;
  }

  container.innerHTML = tracks.map((track, i) => {
    const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
    const art = track.artwork || track.artworkSmall || fallbackArt;
    return `
    <div class="track-card" data-idx="${i}" data-src="featured" style="--i:${i}">
      <img class="card-artwork" src="${art}" alt="${esc(track.title)}" loading="lazy" onerror="this.onerror=null;this.src=getTrackFallbackArtSVG('${escJs(track.title)}','${escJs(track.artist)}');">
      <button class="card-play-btn" title="Play">
        <svg width="20" height="20" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
      </button>
      <div class="card-title" title="${esc(track.title)}">${esc(track.title)}</div>
      <div class="card-artist" title="${esc(track.artist)}">${esc(track.artist)}</div>
      <div style="margin-top:6px; display:flex;">${getSourceBadgeHTML(track.source)}</div>
    </div>
  `;
  }).join('');

  container.querySelectorAll('.track-card').forEach(card => {
    card.addEventListener('click', () => {
      const idx = parseInt(card.dataset.idx);
      state.queue = [...tracks];
      playTrack(tracks[idx], idx);
      updateQueueView();
    });
  });
}

// --- Render: Track List (rows) ---
function renderTrackList(container, tracks) {
  try {
    const target = container || dom.artistTracksList || document.getElementById('artistTracksList');
    if (!target) return;

    if (!tracks || !Array.isArray(tracks) || !tracks.length) {
      target.innerHTML = '<div class="empty-state"><p>No tracks found matching your query</p></div>';
      return;
    }

    const rowsHtml = tracks.map((track, i) => {
      try {
        if (!track) return '';
        const safeTitle = String(track.title || 'Unknown Track');
        const safeArtist = String(track.artist || 'Unknown Artist');
        const safeAlbum = String(track.album || (track.source === 'audius' ? 'Audius Release' : 'Single'));
        const safeSource = String(track.source || 'audius');
        const duration = typeof track.duration === 'number' ? track.duration : 0;
        const isPlaying = state.currentTrack && state.currentTrack.id === track.id;

        let art = track.artworkSmall || track.artwork;
        if (!art || typeof art !== 'string') {
          art = getTrackFallbackArtSVG(safeTitle, safeArtist);
        }

        return `
        <div class="track-row${isPlaying ? ' playing' : ''}" data-idx="${i}" style="--i:${i}">
          <div class="track-num">${isPlaying ? '🔊' : i + 1}</div>
          <img class="track-row-art" src="${esc(art)}" alt="" loading="lazy" data-title="${esc(safeTitle)}" data-artist="${esc(safeArtist)}">
          <div class="track-row-info">
            <div class="track-row-title-row">
              <span class="track-row-title-text" title="${esc(safeTitle)}">${esc(safeTitle)}</span>
              ${getSourceBadgeHTML(safeSource)}
            </div>
            <div class="track-row-artist">${esc(safeArtist)}</div>
          </div>
          <div class="track-row-album">${esc(safeAlbum)}</div>
          <div class="track-row-duration">${formatTime(duration)}</div>
          <div class="track-row-actions">
            <button class="track-row-menu-btn" data-idx="${i}" title="More options">•••</button>
          </div>
        </div>
      `;
      } catch (trackErr) {
        console.warn(`[renderTrackList] Skipping item ${i}:`, trackErr);
        return '';
      }
    }).join('');

    target.innerHTML = rowsHtml;

    // Attach safe fallback art handler via DOM event listener (avoids all inline quote escaping issues)
    target.querySelectorAll('.track-row-art').forEach(img => {
      img.addEventListener('error', function() {
        this.onerror = null;
        const t = this.dataset.title || 'Unknown Track';
        const a = this.dataset.artist || 'Unknown Artist';
        try {
          this.src = getTrackFallbackArtSVG(t, a);
        } catch (e) {}
      }, { once: true });
    });

    target.querySelectorAll('.track-row').forEach(row => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-row-menu-btn')) return;
        const idx = parseInt(row.dataset.idx, 10);
        if (isNaN(idx) || !tracks[idx]) return;
        state.queue = [...tracks];
        playTrack(tracks[idx], idx);
        updateQueueView();
        highlightPlaying(target);
      });
    });

    target.querySelectorAll('.track-row-menu-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.idx, 10);
        if (isNaN(idx) || !tracks[idx]) return;
        const track = tracks[idx];
        const rect = btn.getBoundingClientRect();
        openContextMenu(track, rect.left - 150, rect.bottom + 6);
      });
    });
  } catch (err) {
    console.error('[renderTrackList] Failed to render tracks:', err);
    try {
      const target = container || dom.artistTracksList || document.getElementById('artistTracksList');
      if (target && tracks && tracks.length) {
        // Resilient fallback: render full detailed rows with active click playback
        target.innerHTML = tracks.map((t, idx) => {
          const safeTitle = String(t?.title || 'Unknown Track');
          const safeArtist = String(t?.artist || 'Unknown Artist');
          const safeAlbum = String(t?.album || (t?.source === 'audius' ? 'Audius Release' : 'Single'));
          const safeSource = String(t?.source || 'audius');
          const art = (t?.artworkSmall || t?.artwork) || '';
          return `
            <div class="track-row" data-idx="${idx}" style="--i:${idx}">
              <div class="track-num">${idx + 1}</div>
              <img class="track-row-art" src="${esc(art)}" alt="" loading="lazy">
              <div class="track-row-info">
                <div class="track-row-title-row">
                  <span class="track-row-title-text" title="${esc(safeTitle)}">${esc(safeTitle)}</span>
                  ${getSourceBadgeHTML(safeSource)}
                </div>
                <div class="track-row-artist">${esc(safeArtist)}</div>
              </div>
              <div class="track-row-album">${esc(safeAlbum)}</div>
              <div class="track-row-duration">${formatTime(t?.duration || 0)}</div>
              <div class="track-row-actions">
                <button class="track-row-menu-btn" data-idx="${idx}" title="More options">•••</button>
              </div>
            </div>
          `;
        }).join('');

        // Ensure click listener is ALWAYS attached in fallback!
        target.querySelectorAll('.track-row').forEach(row => {
          row.addEventListener('click', (e) => {
            if (e.target.closest('.track-row-menu-btn')) return;
            const idx = parseInt(row.dataset.idx, 10);
            if (isNaN(idx) || !tracks[idx]) return;
            state.queue = [...tracks];
            playTrack(tracks[idx], idx);
            updateQueueView();
            highlightPlaying(target);
          });
        });

        target.querySelectorAll('.track-row-menu-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.dataset.idx, 10);
            if (isNaN(idx) || !tracks[idx]) return;
            const track = tracks[idx];
            const rect = btn.getBoundingClientRect();
            openContextMenu(track, rect.left - 150, rect.bottom + 6);
          });
        });
      }
    } catch (e2) {
      console.error('[renderTrackList] Fallback error:', e2);
    }
  }
}

function highlightPlaying(container) {
  if (!container) return;
  container.querySelectorAll('.track-row').forEach(row => {
    const idx = parseInt(row.dataset.idx);
    const list = state.queue;
    const isPlaying = state.currentTrack && list[idx] && list[idx].id === state.currentTrack.id;
    row.classList.toggle('playing', isPlaying);
    row.querySelector('.track-num').textContent = isPlaying ? '🔊' : idx + 1;
    const titleEl = row.querySelector('.track-row-title');
    if (titleEl) titleEl.style.color = isPlaying ? 'var(--accent)' : '';
  });
}

// --- Queue View ---
function updateQueueView() {
  if (!state.queue.length) {
    dom.queueList.innerHTML = '<div class="empty-state"><p>Your queue is empty</p><small>Search and play some music to get started</small></div>';
    dom.queueSubtitle.textContent = 'Tracks you\'ve played or added';
    return;
  }
  dom.queueSubtitle.textContent = `${state.queue.length} tracks`;
  renderTrackList(dom.queueList, state.queue);
}

// --- 3-Mode Loop / Repeat Engine (Mode 1: Idle/Off, Mode 2: Loop All/Feed, Mode 3: Loop Current Record) ---
const REPEAT_ICONS = {
  off: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>`,
  all: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/></svg>`,
  one: `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/><circle cx="12" cy="12" r="4.5" fill="var(--bg-main, #121212)"/><text x="12" y="14.5" font-size="7.5" font-weight="900" text-anchor="middle" fill="currentColor" font-family="system-ui, -apple-system, sans-serif">1</text></svg>`
};

function updateRepeatButtonUI() {
  if (!dom.repeatBtn) return;
  const mode = state.repeatMode || 'off';
  if (mode === 'off') {
    dom.repeatBtn.classList.remove('active');
    dom.repeatBtn.title = 'Repeat: Off (Mode 1: Idle / No Loop)';
    dom.repeatBtn.innerHTML = REPEAT_ICONS.off;
  } else if (mode === 'all') {
    dom.repeatBtn.classList.add('active');
    dom.repeatBtn.title = 'Repeat: Loop All (Mode 2: Loop current feed / queue)';
    dom.repeatBtn.innerHTML = REPEAT_ICONS.all;
  } else if (mode === 'one') {
    dom.repeatBtn.classList.add('active');
    dom.repeatBtn.title = 'Repeat: Loop Current Record (Mode 3: Loop single song)';
    dom.repeatBtn.innerHTML = REPEAT_ICONS.one;
  }
}

function cycleRepeatMode() {
  if (state.repeatMode === 'off') {
    state.repeatMode = 'all';
    showNotification('Repeat Mode: Loop All (Feed / Queue) 🔁');
  } else if (state.repeatMode === 'all') {
    state.repeatMode = 'one';
    showNotification('Repeat Mode: Loop Current Record 🔂');
  } else {
    state.repeatMode = 'off';
    showNotification('Repeat Mode: Off (No Loop) ➡️');
  }
  updateRepeatButtonUI();
  try {
    localStorage.setItem('musicfy_repeat_mode', state.repeatMode);
  } catch (e) {}
}

// --- Playback Engine ---
function setupPlayback() {
  const audio = state.audio;

  // Play/Pause
  dom.playPauseBtn.addEventListener('click', togglePlayPause);

  // Next / Prev
  dom.nextBtn.addEventListener('click', () => playNext(true));
  dom.prevBtn.addEventListener('click', playPrev);

  // Shuffle
  dom.shuffleBtn.addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    dom.shuffleBtn.classList.toggle('active', state.shuffle);
  });

  // Repeat (3-Modes: off -> all -> one -> off)
  dom.repeatBtn.addEventListener('click', cycleRepeatMode);

  // Like / Add to favorites
  dom.likeBtn.addEventListener('click', () => {
    if (state.currentTrack) {
      toggleFavorite(state.currentTrack);
    }
  });

  // Audio events
  audio.addEventListener('play', () => {
    state.isPlaying = true;
    updatePlayPauseIcon();
  });

  audio.addEventListener('playing', () => {
    state.playbackFailures = 0;
  });

  audio.addEventListener('pause', () => {
    state.isPlaying = false;
    updatePlayPauseIcon();
  });

  audio.addEventListener('error', (e) => {
    console.warn('Audio playback error encountered:', e);

    // CRITICAL OFFLINE SAFEGUARD: Stop immediately after first attempt if network is offline!
    if (!navigator.onLine) {
      state.isPlaying = false;
      audio.pause();
      audio.src = '';
      updatePlayPauseIcon();
      showNotification('⚠️ Network is offline. Playback stopped immediately.', 4500);
      if (dom.playbackModeIndicator) {
        dom.playbackModeIndicator.textContent = 'Playback Stopped (Offline)';
      }
      return;
    }

    // When online: prevent infinite cascade if consecutive tracks fail
    const track = state.currentTrack;
    if (track && track.previewUrl && audio.src && !audio.src.endsWith(track.previewUrl) && !audio.src.includes(encodeURIComponent(track.previewUrl))) {
      console.log('Stream load error, attempting fallback preview URL:', track.previewUrl);
      audio.src = track.previewUrl;
      audio.play().catch(err => console.log('Preview fallback play error:', err));
      return;
    }

    state.playbackFailures = (state.playbackFailures || 0) + 1;
    if (state.playbackFailures >= 2) {
      state.isPlaying = false;
      audio.pause();
      audio.src = '';
      updatePlayPauseIcon();
      showNotification('Playback stopped: Multiple tracks could not be loaded. Please check your internet connection.', 4500);
      state.playbackFailures = 0;
      return;
    }

    const trackTitle = state.currentTrack?.title || 'Track';
    showNotification(`"${trackTitle}" stream could not be loaded. Trying next...`);
    setTimeout(() => {
      if (state.queue && state.queue.length > 1 && navigator.onLine) {
        playNext();
      } else {
        state.isPlaying = false;
        updatePlayPauseIcon();
      }
    }, 1500);
  });

  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    const pct = (audio.currentTime / audio.duration) * 100;
    if (dom.progressFill) dom.progressFill.style.width = pct + '%';
    const mobileFill = $('mobileProgressFill');
    if (mobileFill) mobileFill.style.width = pct + '%';
    dom.currentTime.textContent = formatTimeSec(audio.currentTime);
  });

  audio.addEventListener('loadedmetadata', () => {
    dom.totalTime.textContent = formatTimeSec(audio.duration);
  });

  audio.addEventListener('ended', () => {
    if (state.repeatMode === 'one') {
      audio.currentTime = 0;
      audio.play();
    } else if (state.repeatMode === 'all') {
      playNext(true);
    } else {
      // Mode 1: No loop / idle
      if (state.currentIndex < state.queue.length - 1) {
        playNext(false);
      } else {
        state.isPlaying = false;
        updatePlayPauseIcon();
        audio.currentTime = 0;
      }
    }
  });

  // Progress bar click
  dom.progressBar.addEventListener('click', (e) => {
    if (!audio.duration) return;
    const rect = dom.progressBar.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    audio.currentTime = pct * audio.duration;
  });

  // Progress bar drag
  let dragging = false;
  dom.progressBar.addEventListener('mousedown', (e) => {
    dragging = true;
    seekToPoint(e);
  });
  document.addEventListener('mousemove', (e) => {
    if (dragging) seekToPoint(e);
  });
  document.addEventListener('mouseup', () => { dragging = false; });

  function seekToPoint(e) {
    if (!audio.duration) return;
    const rect = dom.progressBar.getBoundingClientRect();
    let pct = (e.clientX - rect.left) / rect.width;
    pct = Math.max(0, Math.min(1, pct));
    audio.currentTime = pct * audio.duration;
    dom.progressFill.style.width = (pct * 100) + '%';
  }

  // Playback bar download button
  if (dom.barDownloadBtn) {
    dom.barDownloadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.currentTrack) downloadTrack(state.currentTrack);
    });
  }
}

// --- Offline Playback & Sync Controls ---
function setupOfflinePlayback() {
  if (dom.offlineCurrentBtn) {
    dom.offlineCurrentBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.currentTrack) {
        showNotification('No track currently selected.');
        return;
      }

      const track = state.currentTrack;
      const isCached = await OfflineStore.isCached(track.id);

      if (isCached) {
        showNotification(`"${track.title}" is already saved for offline playback ✅`);
        return;
      }

      // Add to favorites if not already favorited
      if (!isFavorite(track.id)) {
        state.favorites.unshift(track);
        saveFavorites();
        updateFavButtonState();
        if (state.currentView === 'favorites') renderFavoritesView();
      }

      dom.offlineCurrentBtn.classList.add('saving');
      showNotification(`Saving "${track.title}" for offline playback...`);

      try {
        await OfflineStore.saveTrack(track);
        dom.offlineCurrentBtn.classList.remove('saving');
        await updateOfflineCurrentButtonState();
        checkFavoritesOfflineStatus();
        showNotification(`"${track.title}" saved for offline play & added to Favorites ✅`);
      } catch (err) {
        dom.offlineCurrentBtn.classList.remove('saving');
        showNotification(`Could not save "${track.title}" offline: ${err.message}`);
      }
    });
  }

  if (dom.offlineAllCheckbox) {
    dom.offlineAllCheckbox.checked = !!state.playAllOffline;
    dom.offlineAllCheckbox.addEventListener('change', (e) => {
      handleOfflineAllToggle(e.target.checked);
    });
  }
}

async function updateOfflineCurrentButtonState() {
  if (!dom.offlineCurrentBtn) return;

  if (!state.currentTrack) {
    if (dom.offlineIconDownload) dom.offlineIconDownload.style.display = 'inline-block';
    if (dom.offlineIconCheck) dom.offlineIconCheck.style.display = 'none';
    dom.offlineCurrentBtn.classList.remove('active');
    return;
  }

  try {
    const isCached = await OfflineStore.isCached(state.currentTrack.id);
    if (isCached) {
      if (dom.offlineIconDownload) dom.offlineIconDownload.style.display = 'none';
      if (dom.offlineIconCheck) dom.offlineIconCheck.style.display = 'inline-block';
      dom.offlineCurrentBtn.classList.add('active');
      dom.offlineCurrentBtn.title = 'Saved for Offline Playback (No internet needed) ✅';
    } else {
      if (dom.offlineIconDownload) dom.offlineIconDownload.style.display = 'inline-block';
      if (dom.offlineIconCheck) dom.offlineIconCheck.style.display = 'none';
      dom.offlineCurrentBtn.classList.remove('active');
      dom.offlineCurrentBtn.title = 'Make available offline & Add to Favorites';
    }
  } catch (e) {}
}

async function playTrack(track, idx) {
  if (!track) return;

  // 1. Check if track is cached in local offline storage (IndexedDB)
  let audioUrl = track.streamUrl || track.previewUrl;
  let isOfflineCached = false;
  let cachedBlobUrl = null;

  try {
    const cached = await OfflineStore.getTrack(track.id);
    if (cached && cached.blob) {
      cachedBlobUrl = URL.createObjectURL(cached.blob);
      isOfflineCached = true;
    }
  } catch (e) {
    console.warn('OfflineStore check error:', e);
  }

  // 2. CRITICAL OFFLINE SAFEGUARD & PLAY ALL OFFLINE RULES:
  if (!navigator.onLine) {
    // Offline: MUST use offline cached copy
    if (isOfflineCached && cachedBlobUrl) {
      audioUrl = cachedBlobUrl;
    } else {
      // Offline and not cached: halt immediately after first attempt!
      state.isPlaying = false;
      state.audio.pause();
      state.audio.src = '';
      updatePlayPauseIcon();
      showNotification(`⚠️ Cannot play "${track.title}" offline. It has not been saved for offline playback. Playback stopped immediately.`, 4500);
      if (dom.playbackModeIndicator) {
        dom.playbackModeIndicator.textContent = 'Playback Stopped — Track Not Saved Offline';
      }
      return; // STOP EXECUTION!
    }
  } else {
    // Online:
    // If "Play All Offline" is enabled and track is cached: play cached copy
    // If "Play All Offline" is disabled: play online stream even if saved offline!
    if (state.playAllOffline && isOfflineCached && cachedBlobUrl) {
      audioUrl = cachedBlobUrl;
    } else {
      audioUrl = track.streamUrl || track.previewUrl || cachedBlobUrl;
    }
  }

  if (!audioUrl) {
    state.isPlaying = false;
    state.audio.pause();
    updatePlayPauseIcon();
    showNotification(`No audio stream available for "${track.title}". Playback stopped.`);
    return;
  }

  state.currentTrack = track;
  state.currentIndex = idx;
  state.playbackFailures = 0;

  // Add to recently played list
  addToRecent(track);

  // Update dynamic ambient background based on this track's artwork
  updateThemeColorsFromImage(track.artwork || track.artworkSmall);

  // Update UI in Playback bar with fallback art safeguard
  const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
  const effectiveArt = track.artwork || track.artworkSmall || fallbackArt;
  dom.playbackArt.src = effectiveArt;
  dom.playbackArt.onerror = () => {
    dom.playbackArt.onerror = null;
    dom.playbackArt.src = fallbackArt || MUSICFY_EMPTY_ART;
  };
  dom.playbackTitle.textContent = track.title;
  dom.playbackArtist.textContent = track.artist;
  document.title = `${track.title} — ${track.artist} | Musicfy`;

  if (dom.barDownloadBtn) {
    dom.barDownloadBtn.style.display = 'flex';
  }

  // Update favorite button status
  updateFavButtonState();

  // Reset progress
  dom.progressFill.style.width = '0%';
  dom.currentTime.textContent = '0:00';
  dom.totalTime.textContent = formatTime(track.duration);

  // Play stream via HTML5 Audio directly (from local blob or remote stream) with full HLS support
  let streamToPlay = audioUrl;
  let isHlsStream = false;

  if (navigator.onLine && !isOfflineCached && audioUrl.startsWith('/api/')) {
    try {
      const sep = audioUrl.includes('?') ? '&' : '?';
      const jsonRes = await fetch(`${audioUrl}${sep}format=json`, { signal: AbortSignal.timeout(12000) });
      if (jsonRes.ok) {
        const sData = await jsonRes.json();
        if (sData.streamUrl) {
          streamToPlay = sData.streamUrl;
          isHlsStream = !!sData.isHls || (!sData.proxied && !streamToPlay.startsWith('/api/stream-proxy') && (streamToPlay.includes('.m3u8') || streamToPlay.includes('/hls')));
          if (sData.duration && sData.duration > 30) {
            track.duration = sData.duration * 1000;
            dom.totalTime.textContent = formatTime(track.duration);
          }
        }
      }
    } catch (e) {
      console.warn('Fast stream format resolution fallback:', e);
    }
  } else {
    isHlsStream = !streamToPlay.startsWith('/api/stream-proxy') && (streamToPlay.includes('.m3u8') || streamToPlay.includes('/hls'));
  }

  if (isHlsStream && window.Hls && Hls.isSupported()) {
    if (state.hls) {
      state.hls.destroy();
      state.hls = null;
    }
    state.hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true
    });
    state.hls.loadSource(streamToPlay);
    state.hls.attachMedia(state.audio);
    state.hls.on(Hls.Events.MANIFEST_PARSED, () => {
      state.audio.play().catch(e => console.log('HLS play error:', e));
    });
    state.hls.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) {
        console.warn('Fatal HLS error, fallback to direct audio src:', data.type);
        if (state.hls) {
          state.hls.destroy();
          state.hls = null;
        }
        state.audio.src = audioUrl;
        state.audio.play().catch(err => console.log('Direct fallback error:', err));
      }
    });
  } else if (isHlsStream && state.audio.canPlayType('application/vnd.apple.mpegurl')) {
    if (state.hls) {
      state.hls.destroy();
      state.hls = null;
    }
    state.audio.src = streamToPlay;
    state.audio.play().catch(e => console.log('Native HLS play error:', e));
  } else {
    if (state.hls) {
      state.hls.destroy();
      state.hls = null;
    }
    state.audio.src = streamToPlay;
    state.audio.play().catch(e => {
      console.log('Autoplay deferred or blocked:', e);
      if (!navigator.onLine && !isOfflineCached) {
        state.isPlaying = false;
        updatePlayPauseIcon();
      }
    });
  }
  state.isPlaying = true;
  updatePlayPauseIcon();

  // Update offline button checkmark state on playback bar
  updateOfflineCurrentButtonState();

  if (isOfflineCached && (state.playAllOffline || !navigator.onLine)) {
    showNotification(`💾 Playing "${track.title}" from Offline Storage (No internet needed)`);
  }

  if (dom.playbackModeIndicator) {
    if (isOfflineCached && (state.playAllOffline || !navigator.onLine)) {
      dom.playbackModeIndicator.textContent = 'Offline Local Audio Active 💾';
    } else if (track.source === 'tidal') {
      dom.playbackModeIndicator.textContent = 'TIDAL Master Quality Active ⚡';
    } else if (track.source === 'soundcloud') {
      dom.playbackModeIndicator.textContent = 'SoundCloud Full Stream';
    } else {
      dom.playbackModeIndicator.textContent = 'Audius Full Stream';
    }
  }

  // If track is from SoundCloud, fetch real thumbnail & duration to enrich UI (only if online)
  if (navigator.onLine && track.source === 'soundcloud' && track.rawUrl) {
    fetch(`/api/sc-info?url=${encodeURIComponent(track.rawUrl)}`)
      .then(r => r.json())
      .then(info => {
        if (info.artwork && info.artwork !== track.artwork) {
          track.artwork = info.artwork;
          track.artworkSmall = info.artwork;
          dom.playbackArt.src = info.artwork;
          dom.playbackArt.onerror = () => {
            dom.playbackArt.onerror = null;
            dom.playbackArt.src = fallbackArt || MUSICFY_EMPTY_ART;
          };
          if (state.currentView === 'trackDetail') {
            dom.detailArtwork.src = info.artwork;
          }
          updateThemeColorsFromImage(info.artwork);
        }
        if (info.duration && info.duration !== track.duration) {
          track.duration = info.duration;
          dom.totalTime.textContent = formatTime(info.duration);
          if (dom.detailDuration) {
            dom.detailDuration.textContent = `⏱️ Duration: ${formatTime(info.duration)}`;
          }
        }
      })
      .catch(() => {});
  }

  // If currently looking at Track Detail, refresh view
  if (state.currentView === 'trackDetail') {
    populateTrackDetail(track);
  }

  // Update playing state in lists
  highlightPlaying(dom.searchResultsList);
  highlightPlaying(dom.queueList);
  highlightPlaying(dom.favoritesList);
  highlightPlaying(dom.recentList);
  highlightPlaying(dom.artistTracksList);
}

function togglePlayPause() {
  if (!state.currentTrack) return;
  if (state.isPlaying) {
    state.audio.pause();
    state.isPlaying = false;
  } else {
    state.audio.play();
    state.isPlaying = true;
  }
  updatePlayPauseIcon();
}

function updatePlayPauseIcon() {
  if (dom.playPauseBtn) {
    const playIcon = dom.playPauseBtn.querySelector('.play-icon');
    const pauseIcon = dom.playPauseBtn.querySelector('.pause-icon');
    if (playIcon) playIcon.style.display = state.isPlaying ? 'none' : 'block';
    if (pauseIcon) pauseIcon.style.display = state.isPlaying ? 'block' : 'none';
  }

  // Mobile quick play/pause button on floating bottom bar
  const mobilePlayBtn = $('mobileQuickPlayBtn');
  if (mobilePlayBtn) {
    const playIcon = mobilePlayBtn.querySelector('.mobile-play-icon');
    const pauseIcon = mobilePlayBtn.querySelector('.mobile-pause-icon');
    if (playIcon) playIcon.style.display = state.isPlaying ? 'none' : 'block';
    if (pauseIcon) pauseIcon.style.display = state.isPlaying ? 'block' : 'none';
  }

  // Dynamic Detail Play/Pause Button with pulse style & effect
  if (dom.detailPlayBtn) {
    if (state.isPlaying) {
      dom.detailPlayBtn.classList.add('is-playing');
      dom.detailPlayBtn.setAttribute('title', 'Pause playback');
      dom.detailPlayBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
        </svg>
        <span>Pause</span>
      `;
    } else {
      dom.detailPlayBtn.classList.remove('is-playing');
      dom.detailPlayBtn.setAttribute('title', 'Play track');
      dom.detailPlayBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z"/>
        </svg>
        <span>Play</span>
      `;
    }
  }

  const vinyl = dom.vinylRecord || $('vinylRecord') || document.querySelector('.vinyl-record');
  if (vinyl) {
    vinyl.classList.toggle('spinning', state.isPlaying);
  }
}

function playNext(force = true) {
  if (!state.queue.length) return;
  // If not manually triggered and repeat mode is off, stop at the end of queue
  if (!force && state.repeatMode === 'off' && state.currentIndex >= state.queue.length - 1) {
    state.isPlaying = false;
    updatePlayPauseIcon();
    return;
  }
  let nextIdx;
  if (state.shuffle) {
    nextIdx = Math.floor(Math.random() * state.queue.length);
  } else {
    nextIdx = ((state.currentIndex || 0) + 1) % state.queue.length;
  }
  playTrack(state.queue[nextIdx], nextIdx);
}

function playPrev() {
  if (!state.queue.length) return;
  let prevIdx = ((state.currentIndex || 0) - 1 + state.queue.length) % state.queue.length;
  playTrack(state.queue[prevIdx], prevIdx);
}

// --- Volume ---
function setupVolume() {
  dom.volumeFill.style.width = (state.volume * 100) + '%';

  dom.volumeBar.addEventListener('click', (e) => {
    const rect = dom.volumeBar.getBoundingClientRect();
    let pct = (e.clientX - rect.left) / rect.width;
    pct = Math.max(0, Math.min(1, pct));
    setVolume(pct);
  });

  dom.volumeBtn.addEventListener('click', () => {
    if (state.volume > 0) {
      state.prevVolume = state.volume;
      setVolume(0);
    } else {
      setVolume(state.prevVolume || 0.7);
    }
  });
}

function setVolume(pct) {
  state.volume = pct;
  state.audio.volume = pct;
  if (state.ytPlayer && typeof state.ytPlayer.setVolume === 'function') {
    state.ytPlayer.setVolume(pct * 100);
  }
  dom.volumeFill.style.width = (pct * 100) + '%';
}

// --- Full Music / Record Detail View & Lyrics ---
function setupRecordDetail() {
  if (dom.detailPlayBtn) {
    dom.detailPlayBtn.addEventListener('click', () => {
      togglePlayPause();
    });
  }

  if (dom.detailDownloadBtn) {
    dom.detailDownloadBtn.addEventListener('click', () => {
      if (state.currentTrack) downloadTrack(state.currentTrack);
    });
  }

  if (dom.detailFavBtn) {
    dom.detailFavBtn.addEventListener('click', () => {
      if (state.currentTrack) toggleFavorite(state.currentTrack);
    });
  }

  if (dom.detailShareBtn) {
    dom.detailShareBtn.addEventListener('click', () => {
      if (state.currentTrack) openShareModal(state.currentTrack);
    });
  }
}

function showTrackDetail(track, pushHistory = true) {
  if (!track) return;
  if (pushHistory !== false) {
    navHistory.push('trackDetail', { track });
  }
  populateTrackDetail(track);
  switchView('trackDetail', false);
}

function populateTrackDetail(track) {
  const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
  const effectiveArt = track.artwork || track.artworkSmall || fallbackArt;

  dom.detailArtwork.src = effectiveArt;
  dom.detailArtwork.onerror = () => {
    dom.detailArtwork.onerror = null;
    dom.detailArtwork.src = fallbackArt;
  };

  dom.detailTitle.textContent = track.title;
  dom.detailArtist.textContent = track.artist;
  dom.detailAlbum.textContent = `💿 Album: ${track.album || 'Single'}`;
  dom.detailGenre.textContent = `🏷️ Genre: ${track.genre || 'Music'}`;
  dom.detailDuration.textContent = `⏱️ Duration: ${formatTime(track.duration)}`;
  
  const releaseYear = track.releaseDate ? new Date(track.releaseDate).getFullYear() : 'Unknown';
  dom.detailRelease.textContent = `📅 Released: ${releaseYear}`;
  dom.detailTrackId.textContent = `#${track.id}`;

  updateFavButtonState();

  const vinylCenterArt = dom.vinylCenterArt || $('vinylCenterArt');
  if (vinylCenterArt) {
    vinylCenterArt.src = track.artworkSmall || track.artwork || fallbackArt;
    vinylCenterArt.onerror = () => {
      vinylCenterArt.onerror = null;
      vinylCenterArt.src = fallbackArt;
    };
  }

  const vinyl = dom.vinylRecord || $('vinylRecord') || document.querySelector('.vinyl-record');
  if (vinyl) {
    vinyl.classList.toggle('spinning', state.isPlaying);
  }

  // Update dynamic Play/Pause button on track detail view
  updatePlayPauseIcon();

  // Fetch and display lyrics
  fetchLyrics(track);
}

async function fetchLyrics(track) {
  dom.lyricsStatus.textContent = 'Searching for lyrics...';
  dom.lyricsContent.innerHTML = '<p class="lyrics-placeholder">Loading lyrics from library...</p>';

  try {
    const url = `/api/lyrics?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(track.artist)}&duration=${track.duration || ''}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.lyrics) {
      dom.lyricsStatus.textContent = 'Verified lyrics found';
      dom.lyricsContent.textContent = data.lyrics;
    } else {
      dom.lyricsStatus.textContent = 'Unavailable';
      dom.lyricsContent.innerHTML = `<p class="lyrics-placeholder">No synchronized lyrics found for "${esc(track.title)}" by ${esc(track.artist)}.</p>`;
    }
  } catch (err) {
    dom.lyricsStatus.textContent = 'Error';
    dom.lyricsContent.innerHTML = '<p class="lyrics-placeholder">Unable to load lyrics at this moment.</p>';
  }
}

// --- Toast Notification ---
function showNotification(msg, duration = 3000) {
  const el = dom.toastNotification || $('toastNotification');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, duration);
}

// --- Download Music Functionality ---
function downloadTrack(track) {
  const stream = track.streamUrl || track.previewUrl;
  if (!track || !stream) {
    showNotification('No audio stream available for download.');
    return;
  }

  // Native Android DownloadManager Bridge
  if (window.MusicfyAndroid && typeof window.MusicfyAndroid.downloadTrack === 'function') {
    const filename = `${track.artist || 'Artist'} - ${track.title || 'Track'}.mp3`;
    window.MusicfyAndroid.downloadTrack(stream, filename, track.artist || 'Artist', track.title || 'Track');
    showNotification(`Downloading "${track.title}" to device...`);
    return;
  }

  showNotification(`Preparing download for "${track.title}"...`);

  const cleanTitle = encodeURIComponent(track.title || 'track');
  const cleanArtist = encodeURIComponent(track.artist || 'artist');
  const downloadUrl = `/api/download?url=${encodeURIComponent(stream)}&title=${cleanTitle}&artist=${cleanArtist}`;

  // Direct trigger download using proxy endpoint (handles Audius & SoundCloud streams)
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = downloadUrl;
  a.setAttribute('download', `${track.artist} - ${track.title}.mp3`);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// --- Keyboard Shortcuts ---
function setupKeyboard() {
  document.addEventListener('keydown', (e) => {
    if (e.target === dom.searchInput) {
      if (e.key === 'Escape') {
        dom.searchInput.blur();
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case ' ':
        e.preventDefault();
        togglePlayPause();
        break;
      case 'n':
        playNext();
        break;
      case 'p':
        playPrev();
        break;
      case '/':
        e.preventDefault();
        switchView('search');
        dom.searchInput.focus();
        break;
    }
  });
}

// --- Helpers ---
function formatTime(ms) {
  if (!ms) return '—';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function formatTimeSec(sec) {
  if (!sec || isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function esc(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// --- Track Action Context Menu (3-Dots) ---
function setupContextMenu() {
    const contextAddToPlaylist = $('contextAddToPlaylist');
  if (contextAddToPlaylist) {
    contextAddToPlaylist.addEventListener('click', (e) => {
      e.stopPropagation();
      const track = state.contextMenuTrack;
      closeContextMenu();
      if (track) {
        if (typeof openAddToPlaylistDialog === 'function') {
          openAddToPlaylistDialog(track);
        } else if (window.openAddToPlaylistDialog) {
          window.openAddToPlaylistDialog(track);
        }
      }
    });
  }

  if (dom.contextFavAction) {
    dom.contextFavAction.addEventListener('click', (e) => {
      e.stopPropagation();
      const track = state.contextMenuTrack;
      closeContextMenu();
      if (!track) return;
      if (isFavorite(track.id)) {
        removeFromFavorite(track.id);
      } else {
        toggleFavorite(track);
      }
    });
  }

  if (dom.contextShareAction) {
    dom.contextShareAction.addEventListener('click', (e) => {
      e.stopPropagation();
      const track = state.contextMenuTrack;
      closeContextMenu();
      if (track) openShareModal(track);
    });
  }

  if (dom.contextDownloadAction) {
    dom.contextDownloadAction.addEventListener('click', (e) => {
      e.stopPropagation();
      const track = state.contextMenuTrack;
      closeContextMenu();
      if (track) downloadTrack(track);
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#actionContextMenu') && !e.target.closest('.track-row-menu-btn')) {
      closeContextMenu();
    }
  });

  window.addEventListener('resize', closeContextMenu);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeContextMenu();
  });
}

function openContextMenu(track, x, y) {
  if (!dom.actionContextMenu || !track) return;
  state.contextMenuTrack = track;

  const favored = isFavorite(track.id);
  if (dom.contextFavText) {
    dom.contextFavText.textContent = favored ? 'Remove from Favorites' : 'Add to Favorites';
  }

  dom.actionContextMenu.style.display = 'flex';
  const menuWidth = 200;
  const menuHeight = 130;
  const posX = Math.max(10, Math.min(x, window.innerWidth - menuWidth - 16));
  const posY = Math.max(10, Math.min(y, window.innerHeight - menuHeight - 16));
  dom.actionContextMenu.style.left = `${posX}px`;
  dom.actionContextMenu.style.top = `${posY}px`;
}

function closeContextMenu() {
  if (dom.actionContextMenu) {
    dom.actionContextMenu.style.display = 'none';
  }
  state.contextMenuTrack = null;
}

// --- Share Music Modal Dialog ---
function setupShareModal() {
  if (dom.shareModalClose) {
    dom.shareModalClose.addEventListener('click', closeShareModal);
  }

  if (dom.shareModalOverlay) {
    dom.shareModalOverlay.addEventListener('click', (e) => {
      if (e.target === dom.shareModalOverlay) closeShareModal();
    });
  }

  if (dom.shareWebCopyBtn) {
    dom.shareWebCopyBtn.addEventListener('click', () => {
      copyToClipboard(dom.shareWebUrlInput, dom.shareWebCopyBtn);
    });
  }

  if (dom.shareOriginalCopyBtn) {
    dom.shareOriginalCopyBtn.addEventListener('click', () => {
      copyToClipboard(dom.shareOriginalUrlInput, dom.shareOriginalCopyBtn);
    });
  }

  if (dom.shareInfoCopyBtn) {
    dom.shareInfoCopyBtn.addEventListener('click', () => {
      copyToClipboard(dom.shareInfoInput, dom.shareInfoCopyBtn);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dom.shareModalOverlay && dom.shareModalOverlay.style.display === 'flex') {
      closeShareModal();
    }
  });
}

function openShareModal(track) {
  if (!dom.shareModalOverlay || !track) return;

  const fallbackArt = getTrackFallbackArtSVG(track.title, track.artist);
  const art = track.artworkSmall || track.artwork || fallbackArt;
  if (dom.shareTrackArt) {
    dom.shareTrackArt.src = art;
    dom.shareTrackArt.onerror = () => {
      dom.shareTrackArt.onerror = null;
      dom.shareTrackArt.src = fallbackArt;
    };
  }
  if (dom.shareTrackTitle) dom.shareTrackTitle.textContent = track.title;
  if (dom.shareTrackArtist) dom.shareTrackArtist.textContent = track.artist;
  if (dom.shareTrackBadgeContainer) dom.shareTrackBadgeContainer.innerHTML = getSourceBadgeHTML(track.source);

  // 1. Web Link
  const webUrl = `${window.location.origin}/?track=${encodeURIComponent(track.id)}&title=${encodeURIComponent(track.title)}`;
  if (dom.shareWebUrlInput) dom.shareWebUrlInput.value = webUrl;

  // 2. Original Platform Music Link
  let origUrl = '';
  const src = (track.source || '').toLowerCase();
  if (src === 'apple') {
    const appleId = track.appleId || String(track.id).replace('apple_', '');
    origUrl = track.permalinkUrl || track.originalUrl || `https://music.apple.com/us/song/${encodeURIComponent(appleId)}`;
  } else if (src === 'spotify') {
    const spotifyId = track.spotifyId || track.rawId || String(track.id).replace('spotify_', '');
    origUrl = track.permalinkUrl || track.originalUrl || `https://open.spotify.com/track/${encodeURIComponent(spotifyId)}`;
  } else if (src === 'tidal') {
    const tidalId = track.tidalId || track.id.replace('tidal-', '');
    origUrl = track.permalinkUrl || track.originalUrl || `https://listen.tidal.com/track/${encodeURIComponent(tidalId)}`;
  } else if (src === 'soundcloud') {
    origUrl = track.permalinkUrl || track.originalUrl || `https://soundcloud.com/search?q=${encodeURIComponent(track.title + ' ' + track.artist)}`;
  } else if (src === 'audius') {
    origUrl = track.permalinkUrl || track.originalUrl || `https://audius.co/search/${encodeURIComponent(track.title)}`;
  } else {
    origUrl = track.originalUrl || track.streamUrl || '';
  }

  if (origUrl && dom.shareOriginalGroup) {
    dom.shareOriginalGroup.style.display = 'block';
    if (dom.shareOriginalLabel) {
      dom.shareOriginalLabel.textContent = `Original ${track.source ? track.source.toUpperCase() : 'Platform'} Music Link`;
    }
    if (dom.shareOriginalUrlInput) dom.shareOriginalUrlInput.value = origUrl;
  } else if (dom.shareOriginalGroup) {
    dom.shareOriginalGroup.style.display = 'none';
  }

  // 3. Track Info
  const trackInfo = `🎵 "${track.title}" by ${track.artist} (${track.album || 'Single'}) [${(track.source || 'Musicfy').toUpperCase()}]`;
  if (dom.shareInfoInput) dom.shareInfoInput.value = trackInfo;

  dom.shareModalOverlay.style.display = 'flex';
}

function closeShareModal() {
  if (dom.shareModalOverlay) {
    dom.shareModalOverlay.style.display = 'none';
  }
}

async function copyToClipboard(inputEl, btnEl) {
  if (!inputEl) return;
  const val = inputEl.value;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(val);
    } else {
      inputEl.select();
      document.execCommand('copy');
    }
    const origText = btnEl.textContent;
    btnEl.textContent = 'Copied! ✓';
    btnEl.classList.add('copied');
    showNotification('Copied to clipboard! 📋');
    setTimeout(() => {
      btnEl.textContent = origText;
      btnEl.classList.remove('copied');
    }, 2000);
  } catch (err) {
    inputEl.select();
    showNotification('Selected text to copy');
  }
}

// --- Android Native OS Integration (Hardware Back Button & IME Keyboard) ---
window.handleAndroidHardwareBack = function() {
  // 1. Close record player modal (spinning vinyl & lyrics) if active
  const recordModal = $('recordModal');
  if (recordModal && recordModal.classList.contains('active')) {
    closeRecordModal();
    return true;
  }

  // 2. Close Welcome / Instructions modal if open
  const welcomeModal = $('welcomeModalOverlay');
  if (welcomeModal && welcomeModal.style.display !== 'none') {
    closeWelcomeModal();
    return true;
  }

  // 3. Close Share modal if open
  if (dom.shareModalOverlay && dom.shareModalOverlay.style.display !== 'none') {
    closeShareModal();
    return true;
  }

  // 4. Close search filters panel if open
  const filterPanel = $('searchFilterPanel');
  if (filterPanel && filterPanel.style.display !== 'none') {
    filterPanel.style.display = 'none';
    return true;
  }

  // 5. Close search dropdown if open
  if (dom.searchDropdownMenu && dom.searchDropdownMenu.style.display !== 'none') {
    closeSearchDropdown();
    return true;
  }

  // 6. Close artist filter panel if open
  const artistFilterPanel = $('artistFilterPanel');
  if (artistFilterPanel && artistFilterPanel.style.display !== 'none') {
    artistFilterPanel.style.display = 'none';
    return true;
  }

  // 7. If navigated inside track detail or artist detail or sub-view, go back in history
  if (navHistory && typeof navHistory.canGoBack === 'function' && navHistory.canGoBack()) {
    navHistory.goBack();
    return true;
  }

  // 8. If on any view other than root 'home', go to 'home'
  if (state.currentView !== 'home') {
    switchView('home');
    return true;
  }

  // 9. Root screen with no open modals -> return false to let Android exit the app
  return false;
};

// Virtual Keyboard (IME) listener
function setupAndroidKeyboardHandling() {
  document.addEventListener('focusin', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      document.body.classList.add('keyboard-open');
    }
  });
  document.addEventListener('focusout', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      document.body.classList.remove('keyboard-open');
    }
  });

  if (window.visualViewport) {
    const initialHeight = window.visualViewport.height;
    window.visualViewport.addEventListener('resize', () => {
      const isShrunk = window.visualViewport.height < initialHeight - 150;
      document.body.classList.toggle('keyboard-open', isShrunk);
    });
  }
}
setupAndroidKeyboardHandling();

// --- Boot ---
init();


// --- Android APK Download Sync & Tooltip Dynamic Update ---
function setupAndroidDownloadButton() {
  const downloadBtn = $('topbarAndroidBtn');
  if (!downloadBtn) return;

  // Use relative path by default so it works seamlessly on any domain/mirror
  downloadBtn.href = '/Musicfy.apk';
  downloadBtn.setAttribute('download', 'Musicfy.apk');

  // Fetch version info to dynamically update tooltip with latest version
  fetch(`/api/app-version?_=${Date.now()}`)
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (data && data.versionName) {
        const titleText = `Download Musicfy Android v${data.versionName} (Latest APK)`;
        downloadBtn.title = titleText;
        downloadBtn.setAttribute('aria-label', titleText);
        if (data.apkUrl && typeof data.apkUrl === 'string') {
          downloadBtn.href = data.apkUrl;
        }
      }
    })
    .catch(err => {
      console.warn('[Version Sync] Failed to fetch latest app version:', err);
    });
}
