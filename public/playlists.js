// ============================================================
// MUSICFY PLAYLISTS MODULE — Complete Spotify-Grade Playlist System
// Author: Musicfy Engineering
// Version: 1.0.42
// ============================================================

// ─── User Identity & Persistence ─────────────────────────────────────────────
const MUSICFY_USER_ID_KEY = 'musicfy_user_id';
const MUSICFY_LOCAL_PLAYLISTS_KEY = 'musicfy_local_user_playlists';

function getMusicfyUserId() {
  let uid = localStorage.getItem(MUSICFY_USER_ID_KEY);
  if (!uid) {
    uid = 'user_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(MUSICFY_USER_ID_KEY, uid);
  }
  return uid;
}

// Local storage backup for user-created playlists
function getLocalUserPlaylists() {
  try {
    const raw = localStorage.getItem(MUSICFY_LOCAL_PLAYLISTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalUserPlaylists(playlists) {
  try {
    localStorage.setItem(MUSICFY_LOCAL_PLAYLISTS_KEY, JSON.stringify(playlists || []));
  } catch (e) {
    console.warn('[Playlists] LocalStorage save error:', e);
  }
}

function updateLocalPlaylist(pl) {
  if (!pl || !pl.id) return;
  const list = getLocalUserPlaylists();
  const idx = list.findIndex(p => p.id === pl.id);
  const normalized = {
    ...pl,
    title: pl.title || pl.name || 'Untitled Playlist',
    name: pl.title || pl.name || 'Untitled Playlist',
    tracks: Array.isArray(pl.tracks) ? pl.tracks : []
  };
  if (idx >= 0) {
    list[idx] = normalized;
  } else {
    list.unshift(normalized);
  }
  saveLocalUserPlaylists(list);
}

function removeLocalPlaylist(id) {
  const list = getLocalUserPlaylists().filter(p => p.id !== id);
  saveLocalUserPlaylists(list);
}

// Auto-sync local playlists to cloud on launch
async function syncLocalPlaylistsToServer() {
  const localList = getLocalUserPlaylists();
  if (!localList || localList.length === 0) return;
  try {
    const userId = getMusicfyUserId();
    await fetch('/api/playlists/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creatorId: userId, playlists: localList })
    });
  } catch (e) {
    // Silent fail offline
  }
}

// ─── API Helpers ──────────────────────────────────────────────────────────────
const PLAYLISTS_API = '/api/playlists';

async function apiFetchPlaylists(params = {}) {
  const url = new URL(PLAYLISTS_API, window.location.origin);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.set(k, v);
  });
  const res = await fetch(url.toString(), { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch playlists');
  const data = await res.json();
  if (Array.isArray(data)) return data;
  return data.playlists || [];
}

async function apiFetchPlaylist(id) {
  const res = await fetch(`${PLAYLISTS_API}/${encodeURIComponent(id)}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Playlist not found');
  const data = await res.json();
  return data.playlist || data;
}

async function apiCreatePlaylist(payload) {
  const userId = getMusicfyUserId();
  const title = payload.title || payload.name || 'My Playlist';
  const body = {
    title,
    name: title,
    description: payload.description || '',
    isPublic: payload.isPublic !== false,
    creatorId: userId,
    requesterId: userId,
    creatorName: payload.creatorName || 'You',
    tracks: Array.isArray(payload.tracks) ? payload.tracks : []
  };

  const res = await fetch(PLAYLISTS_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create playlist');
  }
  const data = await res.json();
  return data.playlist || data;
}

async function apiAddTrackToPlaylist(playlistId, track) {
  const userId = getMusicfyUserId();
  const localList = getLocalUserPlaylists();
  let localPl = localList.find(p => p.id === playlistId);

  // 1. Optimistic Local Update: ALWAYS update local playlist in localStorage immediately!
  if (localPl) {
    if (!Array.isArray(localPl.tracks)) localPl.tracks = [];
    if (!localPl.tracks.some(t => t.id === track.id)) {
      localPl.tracks.push(track);
      localPl.updatedAt = Date.now();
      updateLocalPlaylist(localPl);
    }
  }

  // 2. Network Sync: pass playlistFallback so serverless lambdas never 404!
  try {
    const res = await fetch(`${PLAYLISTS_API}/${encodeURIComponent(playlistId)}/tracks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        track,
        creatorId: userId,
        requesterId: userId,
        playlistFallback: localPl || null
      })
    });
    if (res.ok) {
      const data = await res.json();
      const updated = data.playlist || data;
      updateLocalPlaylist(updated);
      return updated;
    }
  } catch (err) {
    console.warn('[AddTrack] Network failed, retained in local storage:', err);
  }

  // If local playlist exists, return it cleanly without throwing!
  if (localPl) {
    return localPl;
  }
  throw new Error('Could not add track to playlist');
}

async function apiRemoveTrackFromPlaylist(playlistId, trackId) {
  const userId = getMusicfyUserId();
  const localList = getLocalUserPlaylists();
  const localPl = localList.find(p => p.id === playlistId);

  // Optimistic local removal
  if (localPl && Array.isArray(localPl.tracks)) {
    localPl.tracks = localPl.tracks.filter(t => t.id !== trackId);
    localPl.updatedAt = Date.now();
    updateLocalPlaylist(localPl);
  }

  try {
    const res = await fetch(`${PLAYLISTS_API}/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creatorId: userId, requesterId: userId })
    });
    if (res.ok) {
      const data = await res.json();
      const updated = data.playlist || data;
      updateLocalPlaylist(updated);
      return updated;
    }
  } catch (e) {
    console.warn('[RemoveTrack] Network error, retained in local storage:', e);
  }

  return localPl;
}

async function apiUpdatePlaylistTracks(playlistId, tracks) {
  const userId = getMusicfyUserId();
  const localList = getLocalUserPlaylists();
  const localPl = localList.find(p => p.id === playlistId);

  // Optimistic local update
  if (localPl) {
    localPl.tracks = [...tracks];
    localPl.updatedAt = Date.now();
    updateLocalPlaylist(localPl);
  }

  try {
    const res = await fetch(`${PLAYLISTS_API}/${encodeURIComponent(playlistId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tracks,
        creatorId: userId
      })
    });
    if (res.ok) {
      const data = await res.json();
      const updated = data.playlist || data;
      updateLocalPlaylist(updated);
      return updated;
    }
  } catch (e) {
    console.warn('[UpdatePlaylistTracks] Network error, retained in local storage:', e);
  }

  return localPl;
}

async function apiDeletePlaylist(playlistId) {
  const userId = getMusicfyUserId();
  removeLocalPlaylist(playlistId);

  try {
    const res = await fetch(`${PLAYLISTS_API}/${encodeURIComponent(playlistId)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creatorId: userId, requesterId: userId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Permission denied');
    }
    return res.json();
  } catch (e) {
    // If deleted locally, treat as success
    return { success: true };
  }
}

// ─── My Playlists Cache ───────────────────────────────────────────────────────
let _myPlaylistsCache = null;
let _myPlaylistsCacheTime = 0;
const MY_PLAYLISTS_TTL = 15000; // 15s

async function fetchMyPlaylists(forceRefresh = false) {
  const userId = getMusicfyUserId();
  const now = Date.now();
  if (!forceRefresh && _myPlaylistsCache && (now - _myPlaylistsCacheTime) < MY_PLAYLISTS_TTL) {
    return _myPlaylistsCache;
  }

  let serverPlaylists = [];
  try {
    serverPlaylists = await apiFetchPlaylists({ creatorId: userId, mine: 'true', limit: 100 });
  } catch (e) {
    console.warn('[Playlists] Could not fetch my playlists from server:', e);
  }

  // Merge with local storage
  const localList = getLocalUserPlaylists();
  const map = new Map();
  for (const pl of localList) {
    if (pl && pl.id) map.set(pl.id, pl);
  }
  for (const pl of serverPlaylists) {
    if (pl && pl.id) map.set(pl.id, pl);
  }

  const merged = Array.from(map.values()).map(p => ({
    ...p,
    title: p.title || p.name || 'Untitled Playlist',
    name: p.title || p.name || 'Untitled Playlist',
    tracks: Array.isArray(p.tracks) ? p.tracks : []
  }));

  saveLocalUserPlaylists(merged);
  _myPlaylistsCache = merged;
  _myPlaylistsCacheTime = Date.now();
  return _myPlaylistsCache;
}

function invalidateMyPlaylistsCache() {
  _myPlaylistsCache = null;
  _myPlaylistsCacheTime = 0;
}

// ─── Utility Helpers ──────────────────────────────────────────────────────────
function getPlaylistCoverArt(playlist) {
  if (!playlist) return 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
  if (playlist.artworkUrl && !playlist.artworkUrl.includes('unsplash')) return playlist.artworkUrl;
  if (playlist.artwork && !playlist.artwork.includes('unsplash')) return playlist.artwork;
  if (playlist.tracks && playlist.tracks.length > 0) {
    const firstWithArt = playlist.tracks.find(t => t.artwork || t.artworkUrl || t.artworkSmall);
    if (firstWithArt) return firstWithArt.artwork || firstWithArt.artworkUrl || firstWithArt.artworkSmall;
  }
  return playlist.artworkUrl || playlist.artwork || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
}

function formatPlaylistDate(val) {
  if (!val) return '';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch { return ''; }
}

function formatPlaylistDuration(tracks) {
  if (!tracks || !tracks.length) return '';
  const totalMs = tracks.reduce((acc, t) => acc + (t.duration || t.durationMs || 0), 0);
  if (!totalMs) return '';
  const totalSec = Math.floor(totalMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs} hr ${mins} min`;
  return `${mins} min`;
}

function formatDurationMs(ms) {
  if (!ms) return '';
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ─── PLAYLISTS GRID VIEW ───────────────────────────────────────────────────────
async function renderPlaylistsView() {
  const grid = document.getElementById('playlistsGrid');
  if (!grid) return;

  grid.innerHTML = '<div class="loading-spinner" style="margin:40px auto;text-align:center;color:var(--text-secondary)">Loading playlists...</div>';

  try {
    const userId = getMusicfyUserId();
    const tab = state.playlistFilterTab || 'all';
    const sortBy = state.playlistSort || 'latest';
    const query = (state.playlistSearchQuery || '').toLowerCase().trim();

    let playlists = [];
    if (tab === 'my') {
      playlists = await fetchMyPlaylists(true);
    } else {
      const data = await apiFetchPlaylists({ limit: 100 });
      playlists = Array.isArray(data) ? data : [];
    }

    // Filter by search query
    if (query) {
      playlists = playlists.filter(p =>
        (p.title || p.name || '').toLowerCase().includes(query) ||
        (p.description || '').toLowerCase().includes(query) ||
        (p.creatorName || '').toLowerCase().includes(query)
      );
    }

    // Sort
    if (sortBy === 'modified') {
      playlists.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    } else {
      playlists.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    if (playlists.length === 0) {
      const isMyTab = tab === 'my';
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;padding:60px 20px;text-align:center;">
          <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" stroke-width="1.5" style="margin-bottom:16px;opacity:.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
          <p style="color:var(--text-secondary);margin-bottom:12px;font-size:16px;">${isMyTab ? "You haven't created any playlists yet" : 'No playlists found'}</p>
          ${isMyTab ? '<button class="create-playlist-btn" id="btnEmptyCreatePl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span>Create Your First Playlist</span></button>' : ''}
        </div>`;
      const btnEmpty = document.getElementById('btnEmptyCreatePl');
      if (btnEmpty) btnEmpty.addEventListener('click', () => openCreatePlaylistModal(null));
      return;
    }

    grid.innerHTML = playlists.map(pl => renderPlaylistCard(pl, userId)).join('');

    // Attach click listeners
    grid.querySelectorAll('.playlist-card').forEach(card => {
      const pid = card.dataset.playlistId;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.playlist-card-play-btn')) return;
        if (pid) openPlaylistDetail(pid);
      });

      const playBtn = card.querySelector('.playlist-card-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          try {
            const target = await apiFetchPlaylist(pid);
            if (target && target.tracks && target.tracks.length > 0) {
              playPlaylistFromIndex(target.tracks, 0);
              showNotification(`▶ Playing "${target.title || target.name}"`);
            } else {
              showNotification('Playlist is empty');
            }
          } catch (err) {
            showNotification('Could not play playlist');
          }
        });
      }
    });

  } catch (err) {
    console.error('[Playlists] render error:', err);
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;padding:40px;text-align:center;color:var(--text-secondary)">Failed to load playlists. Please try again.</div>';
  }
}

function renderPlaylistCard(pl, myUserId) {
  const cover = escHtml(getPlaylistCoverArt(pl));
  const title = escHtml(pl.title || pl.name || 'Untitled Playlist');
  const creator = escHtml(pl.creatorName || 'Musicfy User');
  const count = (pl.tracks || []).length;
  const isPublic = pl.isPublic !== false;
  const isOwner = pl.creatorId === myUserId;

  const badgeHtml = isPublic
    ? '<span class="playlist-badge public">🌍 Public</span>'
    : '<span class="playlist-badge private">🔒 Private</span>';
  const ownerTag = isOwner ? '<span class="playlist-badge mine" style="left:auto;right:8px;background:rgba(30,215,96,0.9);color:#000;">Mine</span>' : '';
  const dateStr = escHtml(formatPlaylistDate(pl.createdAt));

  return `
    <div class="playlist-card" data-playlist-id="${escHtml(pl.id)}" tabindex="0" role="button" aria-label="Open ${title}">
      <div class="playlist-card-artwork-box">
        <img class="playlist-card-artwork" src="${cover}" alt="${title}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80'">
        ${badgeHtml}${ownerTag}
        <button class="playlist-card-play-btn" aria-label="Play ${title}" title="Play ${title}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <p class="playlist-card-title">${title}</p>
      <p class="playlist-card-sub">by ${creator}</p>
      <p class="playlist-card-meta">${count} track${count !== 1 ? 's' : ''}${dateStr ? ' &bull; ' + dateStr : ''}</p>
    </div>`;
}

// ─── PLAYLIST DETAIL VIEW ──────────────────────────────────────────────────────
let _currentDetailPlaylist = null;

async function openPlaylistDetail(playlistId) {
  if (!playlistId) return;
  switchView('playlistDetail');
  renderPlaylistDetailLoading();

  // Instant local rendering if available
  const local = getLocalUserPlaylists().find(p => p.id === playlistId);
  if (local) {
    _currentDetailPlaylist = local;
    bindPlaylistDetail(local);
  }

  try {
    const pl = await apiFetchPlaylist(playlistId);
    _currentDetailPlaylist = pl;
    updateLocalPlaylist(pl);
    bindPlaylistDetail(pl);
  } catch (err) {
    console.warn('[PlaylistDetail] Network fetch error, using local:', err);
    if (!local) {
      const container = document.getElementById('playlistTracksList');
      if (container) container.innerHTML = '<div class="empty-state"><p>Playlist not found</p></div>';
    }
  }
}

function renderPlaylistDetailLoading() {
  const title = document.getElementById('playlistHeroTitle');
  const subtitle = document.getElementById('playlistHeroSubtitle');
  const img = document.getElementById('playlistHeroImg');
  const list = document.getElementById('playlistTracksList');
  if (title) title.textContent = 'Loading...';
  if (subtitle) subtitle.textContent = '';
  if (img) img.src = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
  if (list) list.innerHTML = '<div class="loading-spinner" style="margin:40px auto;text-align:center;color:var(--text-secondary)">Loading tracks...</div>';
}

function bindPlaylistDetail(pl) {
  const userId = getMusicfyUserId();
  const isOwner = pl.creatorId === userId;
  const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
  const count = tracks.length;
  const cover = getPlaylistCoverArt(pl);
  const durationText = formatPlaylistDuration(tracks);

  // Hero image
  const img = document.getElementById('playlistHeroImg');
  if (img) {
    img.src = cover;
    img.onerror = () => { img.onerror = null; img.src = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80'; };
  }

  // Badge
  const badge = document.getElementById('playlistHeroBadge');
  if (badge) badge.textContent = (pl.isPublic !== false) ? 'PUBLIC PLAYLIST' : 'PRIVATE PLAYLIST';

  // Title
  const titleEl = document.getElementById('playlistHeroTitle');
  if (titleEl) titleEl.textContent = pl.title || pl.name || 'Untitled Playlist';

  // Description
  const descEl = document.getElementById('playlistHeroDesc');
  if (descEl) {
    if (pl.description) {
      descEl.textContent = pl.description;
      descEl.style.display = 'block';
    } else {
      descEl.textContent = '';
      descEl.style.display = 'none';
    }
  }

  // Subtitle
  const subtitleEl = document.getElementById('playlistHeroSubtitle');
  if (subtitleEl) {
    const creatorName = isOwner ? 'You' : (pl.creatorName || 'Musicfy User');
    subtitleEl.textContent = `Created by ${creatorName} • ${count} track${count !== 1 ? 's' : ''}${durationText ? ' • ' + durationText : ''}`;
  }

  // Tracks count
  const countEl = document.getElementById('playlistTracksCount');
  if (countEl) countEl.textContent = `${count} song${count !== 1 ? 's' : ''}`;

  // Delete button (owner only)
  const delBtn = document.getElementById('btnDeletePlaylist');
  if (delBtn) delBtn.style.display = isOwner ? 'inline-flex' : 'none';

  // Render track list
  const list = document.getElementById('playlistTracksList');
  if (list) {
    if (tracks.length === 0) {
      list.innerHTML = `<div class="empty-state" style="padding:40px;text-align:center;"><p style="color:var(--text-secondary);font-size:15px;margin-bottom:8px;">No tracks in this playlist yet</p><small style="color:#666;">Add songs from the 3-dots menu on any song</small></div>`;
    } else {
      list.innerHTML = tracks.map((track, idx) => renderPlaylistTrackRow(track, idx, pl.id, isOwner, tracks.length)).join('');

      list.querySelectorAll('.playlist-track-row').forEach((row, idx) => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('.track-action-icon-btn')) return;
          playPlaylistFromIndex(tracks, idx);
        });
      });

      // Heart / favorite toggle on row
      list.querySelectorAll('.fav-track-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const trackIdx = parseInt(btn.dataset.trackIdx, 10);
          const t = tracks[trackIdx];
          if (!t) return;
          if (typeof toggleFavorite === 'function') {
            toggleFavorite(t);
            const isFav = typeof isFavorite === 'function' ? isFavorite(t.id) : false;
            btn.classList.toggle('active', isFav);
            const svg = btn.querySelector('svg');
            if (svg) {
              svg.setAttribute('fill', isFav ? '#1ed760' : 'none');
              svg.setAttribute('stroke', isFav ? '#1ed760' : 'currentColor');
            }
            showNotification(isFav ? `❤️ Added "${t.title}" to Favorites` : `Removed "${t.title}" from Favorites`);
            updateLikePlaylistButtonState(pl);
          }
        });
      });

      // Owner Actions: Reorder and Remove
      if (isOwner) {
        // Move track up
        list.querySelectorAll('.move-up-btn').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const fromIdx = parseInt(btn.dataset.trackIdx, 10);
            if (fromIdx <= 0 || fromIdx >= tracks.length) return;
            const toIdx = fromIdx - 1;
            const [moved] = tracks.splice(fromIdx, 1);
            tracks.splice(toIdx, 0, moved);
            pl.tracks = tracks;
            bindPlaylistDetail(pl);
            await apiUpdatePlaylistTracks(pl.id, tracks);
            showNotification('Track moved up');
          });
        });

        // Move track down
        list.querySelectorAll('.move-down-btn').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const fromIdx = parseInt(btn.dataset.trackIdx, 10);
            if (fromIdx < 0 || fromIdx >= tracks.length - 1) return;
            const toIdx = fromIdx + 1;
            const [moved] = tracks.splice(fromIdx, 1);
            tracks.splice(toIdx, 0, moved);
            pl.tracks = tracks;
            bindPlaylistDetail(pl);
            await apiUpdatePlaylistTracks(pl.id, tracks);
            showNotification('Track moved down');
          });
        });

        // Drag & Drop Reordering
        let draggedIdx = null;
        list.querySelectorAll('.playlist-track-row[draggable="true"]').forEach(row => {
          row.addEventListener('dragstart', (e) => {
            draggedIdx = parseInt(row.dataset.idx, 10);
            row.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(draggedIdx));
          });

          row.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            row.classList.add('drag-over');
          });

          row.addEventListener('dragleave', () => {
            row.classList.remove('drag-over');
          });

          row.addEventListener('drop', async (e) => {
            e.preventDefault();
            row.classList.remove('drag-over');
            const targetIdx = parseInt(row.dataset.idx, 10);
            if (draggedIdx !== null && draggedIdx !== targetIdx && draggedIdx >= 0 && targetIdx >= 0) {
              const [moved] = tracks.splice(draggedIdx, 1);
              tracks.splice(targetIdx, 0, moved);
              pl.tracks = tracks;
              bindPlaylistDetail(pl);
              await apiUpdatePlaylistTracks(pl.id, tracks);
              showNotification('Playlist order updated');
            }
          });

          row.addEventListener('dragend', () => {
            row.classList.remove('dragging');
            list.querySelectorAll('.playlist-track-row').forEach(r => r.classList.remove('drag-over'));
            draggedIdx = null;
          });
        });

        // Remove track
        list.querySelectorAll('.remove-track-btn').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const trackId = btn.dataset.trackId;
            if (!trackId) return;
            btn.disabled = true;
            try {
              const updated = await apiRemoveTrackFromPlaylist(pl.id, trackId);
              showNotification('Track removed from playlist');
              updateLocalPlaylist(updated);
              invalidateMyPlaylistsCache();
              await openPlaylistDetail(pl.id);
            } catch (err) {
              showNotification('Failed to remove track');
              btn.disabled = false;
            }
          });
        });
      }

      // 3-dots more options menu
      list.querySelectorAll('.more-options-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const trackIdx = parseInt(btn.dataset.trackIdx, 10);
          const t = tracks[trackIdx];
          if (t && typeof openContextMenu === 'function') {
            openContextMenu(t, e.clientX, e.clientY);
          }
        });
      });
    }
  }
  updateLikePlaylistButtonState(pl);
}

function updateLikePlaylistButtonState(pl) {
  const likeBtn = document.getElementById('btnLikePlaylist');
  if (!likeBtn) return;
  const tracks = Array.isArray(pl?.tracks) ? pl.tracks : [];
  const allLiked = tracks.length > 0 && typeof isFavorite === 'function' && tracks.every(t => isFavorite(t.id));
  likeBtn.classList.toggle('active', allLiked);
  const svg = likeBtn.querySelector('svg');
  if (svg) {
    svg.setAttribute('fill', allLiked ? '#00e5ff' : 'none');
    svg.setAttribute('stroke', allLiked ? '#00e5ff' : 'currentColor');
  }
  likeBtn.title = allLiked ? 'Unlike Playlist Tracks' : 'Like Playlist (Save All to Favorites & Offline)';
}

function renderPlaylistTrackRow(track, idx, playlistId, isOwner, totalCount = 1) {
  const safeTitle = String(track.title || 'Unknown Track');
  const safeArtist = String(track.artist || 'Unknown Artist');
  const safeAlbum = String(track.album || (track.source === 'audius' ? 'Audius Release' : 'Single'));
  const safeSource = String(track.source || 'musicfy');
  const duration = typeof track.duration === 'number' ? track.duration : (typeof track.durationMs === 'number' ? track.durationMs : 0);
  const isPlaying = state.currentTrack && state.currentTrack.id === track.id;
  const isFav = typeof isFavorite === 'function' ? isFavorite(track.id) : false;

  let art = track.artworkSmall || track.artwork || track.artworkUrl;
  if (!art || typeof art !== 'string') {
    art = typeof getTrackFallbackArtSVG === 'function' ? getTrackFallbackArtSVG(safeTitle, safeArtist) : '';
  }

  const moveUpBtn = isOwner && idx > 0
    ? `<button class="track-action-icon-btn move-up-btn" data-track-idx="${idx}" title="Move up in playlist" aria-label="Move up">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"></polyline></svg>
       </button>`
    : '';

  const moveDownBtn = isOwner && idx < totalCount - 1
    ? `<button class="track-action-icon-btn move-down-btn" data-track-idx="${idx}" title="Move down in playlist" aria-label="Move down">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
       </button>`
    : '';

  const removeBtn = isOwner
    ? `<button class="track-action-icon-btn remove-track-btn" data-track-id="${escHtml(track.id)}" title="Remove from playlist" aria-label="Remove from playlist">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
       </button>`
    : '';

  const favBtn = `<button class="track-action-icon-btn fav-track-btn ${isFav ? 'active' : ''}" data-track-idx="${idx}" title="${isFav ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="Favorite">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="${isFav ? '#1ed760' : 'none'}" stroke="${isFav ? '#1ed760' : 'currentColor'}" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
    </button>`;

  const menuBtn = `<button class="track-action-icon-btn more-options-btn" data-track-idx="${idx}" title="More options" aria-label="More options">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="2.2"></circle><circle cx="19" cy="12" r="2.2"></circle><circle cx="5" cy="12" r="2.2"></circle></svg>
    </button>`;

  const durStr = duration ? (typeof formatTime === 'function' ? formatTime(duration) : formatDurationMs(duration)) : '--:--';

  return `
    <div class="track-row playlist-track-row${isPlaying ? ' playing' : ''}" data-idx="${idx}" data-track-id="${escHtml(track.id)}" draggable="${isOwner ? 'true' : 'false'}" style="--i:${idx}">
      <div class="track-num">${isPlaying ? '🔊' : idx + 1}</div>
      <img class="track-row-art" src="${escHtml(art)}" alt="${escHtml(safeTitle)}" loading="lazy" data-title="${escHtml(safeTitle)}" data-artist="${escHtml(safeArtist)}">
      <div class="track-row-info">
        <div class="track-row-title-row">
          <span class="track-row-title-text" title="${escHtml(safeTitle)}">${escHtml(safeTitle)}</span>
          ${typeof getSourceBadgeHTML === 'function' ? getSourceBadgeHTML(safeSource) : ''}
        </div>
        <div class="track-row-artist" title="${escHtml(safeArtist)}">${escHtml(safeArtist)}</div>
      </div>
      <div class="track-row-album" title="${escHtml(safeAlbum)}">${escHtml(safeAlbum)}</div>
      <div class="track-row-duration">${durStr}</div>
      <div class="track-row-actions">
        ${moveUpBtn}
        ${moveDownBtn}
        ${favBtn}
        ${removeBtn}
        ${menuBtn}
      </div>
    </div>`;
}

function playPlaylistFromIndex(tracks, startIdx) {
  if (!tracks || tracks.length === 0) return;
  const track = tracks[startIdx];
  if (!track) return;
  state.queue = [...tracks];
  state.currentIndex = startIdx;
  if (typeof playTrack === 'function') {
    playTrack(track, startIdx);
  }
}

// ─── CREATE PLAYLIST MODAL (Spotify Pattern) ──────────────────────────────────
let _pendingAddTrackAfterCreate = null;

function openCreatePlaylistModal(pendingTrack) {
  _pendingAddTrackAfterCreate = pendingTrack || null;

  const modal = document.getElementById('createPlaylistModal');
  if (!modal) return;

  // Reset form
  const titleInput = document.getElementById('newPlaylistTitle');
  const descInput = document.getElementById('newPlaylistDesc');
  const publicCb = document.getElementById('newPlaylistPublicCheckbox');
  const subtitleHint = document.getElementById('publicToggleDesc');

  if (titleInput) {
    titleInput.value = '';
    titleInput.placeholder = pendingTrack ? `Playlist for "${pendingTrack.title.slice(0, 25)}..."` : 'e.g. My Favorite Beats';
  }
  if (descInput) descInput.value = '';
  if (publicCb) publicCb.checked = true;

  if (subtitleHint && pendingTrack) {
    subtitleHint.textContent = `"${pendingTrack.title}" will be added to this new playlist automatically.`;
  } else if (subtitleHint) {
    subtitleHint.textContent = 'Anyone can discover and listen to this playlist from the Playlists tab';
  }

  // Close add-to-playlist picker if open
  closeAddToPlaylistModal();

  modal.style.display = 'flex';
  setTimeout(() => { if (titleInput) titleInput.focus(); }, 80);
}

function closeCreatePlaylistModal() {
  const modal = document.getElementById('createPlaylistModal');
  if (modal) modal.style.display = 'none';
  _pendingAddTrackAfterCreate = null;
}

async function handleConfirmCreatePlaylist() {
  const titleInput = document.getElementById('newPlaylistTitle');
  const descInput = document.getElementById('newPlaylistDesc');
  const publicCb = document.getElementById('newPlaylistPublicCheckbox');
  const confirmBtn = document.getElementById('confirmCreatePlaylistBtn');

  const title = (titleInput ? titleInput.value.trim() : '');
  if (!title) {
    if (titleInput) {
      titleInput.focus();
      titleInput.classList.add('input-error');
      setTimeout(() => titleInput.classList.remove('input-error'), 1500);
    }
    showNotification('Please enter a playlist name');
    return;
  }

  const userId = getMusicfyUserId();
  const initialTracks = _pendingAddTrackAfterCreate ? [_pendingAddTrackAfterCreate] : [];

  const payload = {
    title,
    name: title,
    description: descInput ? descInput.value.trim() : '',
    isPublic: publicCb ? publicCb.checked : true,
    creatorId: userId,
    creatorName: 'You',
    tracks: initialTracks
  };

  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Creating...';
  }

  try {
    const createdPl = await apiCreatePlaylist(payload);
    updateLocalPlaylist(createdPl);
    invalidateMyPlaylistsCache();

    const pendingTrack = _pendingAddTrackAfterCreate;
    closeCreatePlaylistModal();

    if (pendingTrack) {
      showNotification(`✅ Created "${title}" & added "${pendingTrack.title}"! 🎵`);
    } else {
      showNotification(`✅ Playlist "${title}" created!`);
    }

    // Refresh view
    if (state.currentView === 'playlists') {
      renderPlaylistsView();
    }

    // Open detail of newly created playlist
    if (createdPl && createdPl.id) {
      openPlaylistDetail(createdPl.id);
    }

  } catch (err) {
    console.error('[CreatePlaylist] Error:', err);
    showNotification('Failed to create playlist: ' + (err.message || 'Unknown error'));
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Create Playlist';
    }
  }
}

// ─── ADD TO PLAYLIST PICKER MODAL (Spotify Pattern) ───────────────────────────
function closeAddToPlaylistModal() {
  const modal = document.getElementById('addToPlaylistModal');
  if (modal) modal.style.display = 'none';
  state.pendingAddToPlaylistTrack = null;
}

async function openAddToPlaylistDialog(track) {
  if (!track) return;
  state.pendingAddToPlaylistTrack = track;

  // Fetch user's playlists
  let myPlaylists = [];
  try {
    myPlaylists = await fetchMyPlaylists(true);
  } catch (e) {
    myPlaylists = getLocalUserPlaylists();
  }

  // Spotify Behavior: If 0 playlists, prompt immediately to create one!
  if (!myPlaylists || myPlaylists.length === 0) {
    openCreatePlaylistModal(track);
    return;
  }

  const modal = document.getElementById('addToPlaylistModal');
  const listEl = document.getElementById('playlistPickerList');
  if (!modal || !listEl) return;

  // Render picker list
  listEl.innerHTML = myPlaylists.map(pl => {
    const cover = escHtml(getPlaylistCoverArt(pl));
    const title = escHtml(pl.title || pl.name || 'Untitled Playlist');
    const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
    const count = tracks.length;
    const alreadyIn = tracks.some(t => t.id === track.id);

    const statusHtml = alreadyIn
      ? `<span style="font-size:12px;color:#1ed760;display:flex;align-items:center;gap:4px;font-weight:600;"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> Added</span>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="flex-shrink:0;opacity:.6"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;

    return `
      <div class="playlist-picker-item ${alreadyIn ? 'already-added' : ''}" data-playlist-id="${escHtml(pl.id)}" data-already-in="${alreadyIn}" tabindex="0" role="button" aria-label="Add to ${title}">
        <img class="playlist-picker-art" src="${cover}" alt="${title}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=60&auto=format&fit=crop'">
        <div class="playlist-picker-info">
          <span class="playlist-picker-title">${title}</span>
          <span class="playlist-picker-count">${count} track${count !== 1 ? 's' : ''}</span>
        </div>
        ${statusHtml}
      </div>`;
  }).join('');

  // Attach click handlers
  listEl.querySelectorAll('.playlist-picker-item').forEach(row => {
    row.addEventListener('click', async () => {
      const pid = row.dataset.playlistId;
      const alreadyIn = row.dataset.alreadyIn === 'true';
      const plTitle = row.querySelector('.playlist-picker-title')?.textContent || 'Playlist';

      if (alreadyIn) {
        showNotification(`Already in "${plTitle}"`);
        closeAddToPlaylistModal();
        return;
      }

      const t = state.pendingAddToPlaylistTrack;
      if (!pid || !t) return;

      row.style.opacity = '0.5';
      try {
        const updated = await apiAddTrackToPlaylist(pid, t);
        updateLocalPlaylist(updated);
        invalidateMyPlaylistsCache();
        closeAddToPlaylistModal();
        showNotification(`🎵 Added "${t.title}" to "${plTitle}"`);

        // If currently viewing this playlist detail, refresh it immediately!
        if (_currentDetailPlaylist && _currentDetailPlaylist.id === pid) {
          openPlaylistDetail(pid);
        }
      } catch (err) {
        console.error('[AddToPlaylist] Error:', err);
        showNotification('Failed to add track: ' + (err.message || 'Error'));
        row.style.opacity = '';
      }
    });
  });

  modal.style.display = 'flex';
}

// ─── SHARE PLAYLIST ────────────────────────────────────────────────────────────
function sharePlaylist(playlist) {
  if (!playlist) return;
  const url = `${window.location.origin}/playlist/${encodeURIComponent(playlist.id)}`;
  const title = playlist.title || playlist.name || 'Musicfy Playlist';

  if (navigator.share) {
    navigator.share({
      title,
      text: `Listen to "${title}" on Musicfy!`,
      url
    }).catch(() => {});
  } else {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        showNotification('📋 Playlist link copied to clipboard!');
      }).catch(() => {
        prompt('Copy this playlist link:', url);
      });
    } else {
      prompt('Copy this playlist link:', url);
    }
  }
}

// ─── DEEP LINK HANDLER ─────────────────────────────────────────────────────────
function checkPlaylistDeepLink() {
  const path = window.location.pathname;
  const search = new URLSearchParams(window.location.search);

  // /playlist/<id> or /playlists/<id>
  const playlistMatch = path.match(/^\/playlist(?:s)?\/(.+)$/);
  if (playlistMatch) {
    const pid = decodeURIComponent(playlistMatch[1]);
    setTimeout(() => openPlaylistDetail(pid), 150);
    return;
  }

  // ?playlist=<id>
  const qPid = search.get('playlist');
  if (qPid) {
    setTimeout(() => openPlaylistDetail(qPid), 150);
  }
}

// ─── SETUP EVENT LISTENERS ────────────────────────────────────────────────────
function setupPlaylistsEventListeners() {
  if (window._playlistsListenersAttached) return;
  window._playlistsListenersAttached = true;

  // Sync local playlists to server in background
  syncLocalPlaylistsToServer();

  // Create Playlist button (Playlists tab top header)
  const btnCreate = document.getElementById('btnCreatePlaylist');
  if (btnCreate) {
    btnCreate.addEventListener('click', () => openCreatePlaylistModal(null));
  }

  // Close modals
  const closeCreate = document.getElementById('closeCreatePlaylistModal');
  if (closeCreate) closeCreate.addEventListener('click', closeCreatePlaylistModal);

  const cancelCreate = document.getElementById('cancelCreatePlaylistBtn');
  if (cancelCreate) cancelCreate.addEventListener('click', closeCreatePlaylistModal);

  const confirmCreate = document.getElementById('confirmCreatePlaylistBtn');
  if (confirmCreate) confirmCreate.addEventListener('click', handleConfirmCreatePlaylist);

  // Enter key inside playlist title input submits
  const titleInput = document.getElementById('newPlaylistTitle');
  if (titleInput) {
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirmCreatePlaylist();
      }
    });
  }

  const createModal = document.getElementById('createPlaylistModal');
  if (createModal) {
    createModal.addEventListener('click', (e) => {
      if (e.target === createModal) closeCreatePlaylistModal();
    });
  }

  const closeAddModal = document.getElementById('closeAddToPlaylistModal');
  if (closeAddModal) closeAddModal.addEventListener('click', closeAddToPlaylistModal);

  const addModal = document.getElementById('addToPlaylistModal');
  if (addModal) {
    addModal.addEventListener('click', (e) => {
      if (e.target === addModal) closeAddToPlaylistModal();
    });
  }

  // "+ New Playlist" button inside the picker dialog
  const btnNewFromPicker = document.getElementById('btnAddNewPlaylistFromPicker');
  if (btnNewFromPicker) {
    btnNewFromPicker.addEventListener('click', () => {
      const track = state.pendingAddToPlaylistTrack;
      openCreatePlaylistModal(track);
    });
  }

  // Tabs: All Public / My Playlists
  document.querySelectorAll('.playlist-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.playlist-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.playlistFilterTab = btn.dataset.plTab || 'all';
      renderPlaylistsView();
    });
  });

  // Sort dropdown
  const sortSelect = document.getElementById('playlistSortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      state.playlistSort = sortSelect.value;
      renderPlaylistsView();
    });
  }

  // Search input
  const searchInput = document.getElementById('playlistSearchInput');
  let searchDebounce = null;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(searchDebounce);
      state.playlistSearchQuery = searchInput.value;
      searchDebounce = setTimeout(renderPlaylistsView, 250);
    });
  }

  // Playlist Detail — Back button
  const backBtn = document.getElementById('playlistDetailBackBtn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      _currentDetailPlaylist = null;
      switchView('playlists');
    });
  }

  // Playlist Detail — Play All button
  const playAllBtn = document.getElementById('btnPlayAllPlaylist');
  if (playAllBtn) {
    playAllBtn.addEventListener('click', () => {
      if (_currentDetailPlaylist && _currentDetailPlaylist.tracks && _currentDetailPlaylist.tracks.length > 0) {
        playPlaylistFromIndex(_currentDetailPlaylist.tracks, 0);
        showNotification('▶ Playing playlist: ' + (_currentDetailPlaylist.title || _currentDetailPlaylist.name || 'Playlist'));
      } else {
        showNotification('No tracks in this playlist');
      }
    });
  }

  // Playlist Detail — Download / Save Offline button
  const downloadBtn = document.getElementById('btnDownloadPlaylist');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      const pl = _currentDetailPlaylist;
      if (!pl || !pl.tracks || pl.tracks.length === 0) {
        showNotification('No tracks to save offline');
        return;
      }
      let added = 0;
      pl.tracks.forEach(track => {
        if (typeof addToFavorites === 'function' && !isFavorite(track.id)) {
          addToFavorites(track);
          added++;
        } else if (typeof toggleFavorite === 'function' && !isFavorite(track.id)) {
          toggleFavorite(track);
          added++;
        }
      });
      downloadBtn.classList.add('active');
      updateLikePlaylistButtonState(pl);
      showNotification(added > 0 ? `💾 Saved ${added} tracks for offline playback` : 'All tracks already saved offline');
    });
  }

  // Playlist Detail — Like Playlist button (Likes all tracks, syncs Favorites, & saves offline)
  const likePlaylistBtn = document.getElementById('btnLikePlaylist');
  if (likePlaylistBtn) {
    likePlaylistBtn.addEventListener('click', async () => {
      const pl = _currentDetailPlaylist;
      if (!pl || !pl.tracks || pl.tracks.length === 0) {
        showNotification('No tracks in this playlist');
        return;
      }
      const tracks = pl.tracks;
      const allLiked = typeof isFavorite === 'function' && tracks.every(t => isFavorite(t.id));
      if (allLiked) {
        for (const t of tracks) {
          if (typeof removeFromFavorite === 'function') {
            await removeFromFavorite(t.id);
          } else if (typeof toggleFavorite === 'function' && isFavorite(t.id)) {
            toggleFavorite(t);
          }
        }
        bindPlaylistDetail(pl);
        showNotification(`Removed ${tracks.length} playlist tracks from Favorites`);
      } else {
        for (const t of tracks) {
          if (typeof isFavorite === 'function' && !isFavorite(t.id)) {
            if (typeof toggleFavorite === 'function') toggleFavorite(t);
          }
        }
        bindPlaylistDetail(pl);
        showNotification(`❤️ Liked all ${tracks.length} tracks & saving for offline play...`);
        if (typeof OfflineStore !== 'undefined' && typeof OfflineStore.saveTrack === 'function') {
          let saved = 0;
          for (const t of tracks) {
            try {
              await OfflineStore.saveTrack(t);
              saved++;
            } catch (_) {}
          }
          if (typeof checkFavoritesOfflineStatus === 'function') checkFavoritesOfflineStatus();
          if (saved > 0) {
            showNotification(`💾 Saved ${saved} liked tracks for offline playback`);
          }
        }
      }
    });
  }

  // Playlist Detail — Share button
  const shareBtn = document.getElementById('btnSharePlaylist');
  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      if (_currentDetailPlaylist) sharePlaylist(_currentDetailPlaylist);
    });
  }

  // Playlist Detail — Delete button (Owner only)
  const deleteBtn = document.getElementById('btnDeletePlaylist');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const pl = _currentDetailPlaylist;
      if (!pl) return;
      const userId = getMusicfyUserId();
      if (pl.creatorId !== userId) {
        showNotification('⛔ You can only delete your own playlists');
        return;
      }
      if (!confirm(`Are you sure you want to delete "${pl.title || pl.name}"?`)) return;
      deleteBtn.disabled = true;
      try {
        await apiDeletePlaylist(pl.id);
        removeLocalPlaylist(pl.id);
        invalidateMyPlaylistsCache();
        showNotification('🗑️ Playlist deleted');
        _currentDetailPlaylist = null;
        switchView('playlists');
      } catch (err) {
        showNotification('Failed to delete playlist: ' + (err.message || 'Error'));
        deleteBtn.disabled = false;
      }
    });
  }

  // Escape key closes modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const createModal = document.getElementById('createPlaylistModal');
      const addModal = document.getElementById('addToPlaylistModal');
      if (createModal && createModal.style.display !== 'none') closeCreatePlaylistModal();
      else if (addModal && addModal.style.display !== 'none') closeAddToPlaylistModal();
    }
  });
}

// ─── Global Exports ───────────────────────────────────────────────────────────
window.openAddToPlaylistDialog = openAddToPlaylistDialog;
window.openCreatePlaylistModal = openCreatePlaylistModal;
window.openPlaylistDetail = openPlaylistDetail;
window.renderPlaylistsView = renderPlaylistsView;
window.checkPlaylistDeepLink = checkPlaylistDeepLink;
window.setupPlaylistsEventListeners = setupPlaylistsEventListeners;
window.getMusicfyUserId = getMusicfyUserId;
window.fetchMyPlaylists = fetchMyPlaylists;

// ─── Auto Initialization ──────────────────────────────────────────────────────
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    setupPlaylistsEventListeners();
    checkPlaylistDeepLink();
  });
} else {
  setupPlaylistsEventListeners();
  checkPlaylistDeepLink();
}
