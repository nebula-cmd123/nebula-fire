
"use strict";

/* =========================================
   NEBULA MUSIC APP
   AUDIUS API INTEGRATION
   Search, Playback, Queue, Favorites
========================================= */

const NEBULA = {
    api: {
        search: "/api/music/search",
        track: "/api/music/track/"
    },

    tracks: [],
    currentTrack: null,
    queue: [],
    currentIndex: -1,
    favorites: new Set(),
    isPlaying: false
};


/* =========================================
   DOM ELEMENTS
========================================= */

const DOM = {
    searchForm: document.getElementById("searchForm"),
    searchInput: document.getElementById("searchInput"),
    searchButton: document.getElementById("searchButton"),
    musicResults: document.getElementById("musicResults"),
    resultHeading: document.getElementById("resultHeading"),
    resultCount: document.getElementById("resultCount"),

    audio: document.getElementById("nebulaAudio"),
    playerTitle: document.getElementById("playerTitle"),
    playerArtist: document.getElementById("playerArtist")
};


/* =========================================
   UTILITIES
========================================= */

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function formatDuration(seconds) {
    const value = Number(seconds) || 0;
    const minutes = Math.floor(value / 60);
    const remaining = String(value % 60).padStart(2, "0");

    return `${minutes}:${remaining}`;
}

function showMessage(title, message) {
    if (!DOM.musicResults) return;

    DOM.musicResults.innerHTML = `
        <div class="empty-state">
            <h3>${escapeHTML(title)}</h3>
            <p>${escapeHTML(message)}</p>
        </div>
    `;
}

function getTrackAudioURL(track) {
    return track?.audio_url || track?.stream_url || "";
}

function getTrackCover(track) {
    return track?.cover || track?.artwork || "";
}


/* =========================================
   SEARCH
========================================= */

async function searchNebulaMusic(query) {
    query = String(query || "").trim();

    if (!query) {
        showMessage(
            "Empty search",
            "Masukkan judul lagu atau nama artis."
        );
        return;
    }

    if (DOM.searchButton) {
        DOM.searchButton.disabled = true;
        DOM.searchButton.textContent = "Searching...";
    }

    if (DOM.resultHeading) {
        DOM.resultHeading.textContent = `Results for "${query}"`;
    }

    showMessage(
        "Searching music...",
        "NEBULA sedang mencari lagu melalui Audius."
    );

    try {
        const response = await fetch(
            `${NEBULA.api.search}?q=${encodeURIComponent(query)}`
        );

        const data = await response.json();

        if (!response.ok || data.success === false) {
            throw new Error(data.error || "Audius search failed.");
        }

        NEBULA.tracks = Array.isArray(data.results)
            ? data.results
            : [];

        NEBULA.queue = [...NEBULA.tracks];

        if (DOM.resultCount) {
            DOM.resultCount.textContent =
                `${NEBULA.tracks.length} tracks`;
        }

        renderNebulaTracks(NEBULA.tracks);

    } catch (error) {
        console.error("NEBULA SEARCH ERROR:", error);

        showMessage("Search failed", error.message);

    } finally {
        if (DOM.searchButton) {
            DOM.searchButton.disabled = false;
            DOM.searchButton.textContent = "Search";
        }
    }
}


/* =========================================
   RENDER TRACKS
========================================= */

function renderNebulaTracks(tracks) {
    if (!DOM.musicResults) return;

    if (!tracks.length) {
        showMessage(
            "No music found",
            "Coba judul lagu atau nama artis yang berbeda."
        );
        return;
    }

    DOM.musicResults.innerHTML = tracks.map((track, index) => {
        const favorite = NEBULA.favorites.has(String(track.id));
        const cover = getTrackCover(track);

        return `
            <article class="music-card">

                <img
                    class="music-cover"
                    src="${escapeHTML(cover)}"
                    alt="${escapeHTML(track.title)}"
                    loading="lazy"
                    onerror="this.style.opacity='0.3'"
                >

                <h3>${escapeHTML(track.title)}</h3>

                <p class="music-artist">
                    ${escapeHTML(track.artist)}
                </p>

                <p class="music-album">
                    ${escapeHTML(track.album || "Single")}
                    · ${formatDuration(track.duration)}
                </p>

                <div class="music-actions">

                    <button
                        class="play-button"
                        type="button"
                        data-action="play"
                        data-index="${index}"
                    >
                        ▶ Play
                    </button>

                    <button
                        class="favorite-button"
                        type="button"
                        data-action="favorite"
                        data-index="${index}"
                        aria-label="Favorite"
                    >
                        ${favorite ? "♥" : "♡"}
                    </button>

                </div>

                <small class="track-license">
                    Creator: ${escapeHTML(track.artist)}<br>
                    Source: Audius<br>

                    ${
                        track.permalink
                        ? `<a href="${escapeHTML(track.permalink)}"
                             target="_blank"
                             rel="noopener noreferrer">
                             Open on Audius
                           </a>`
                        : ""
                    }
                </small>

            </article>
        `;
    }).join("");
}


/* =========================================
   TRACK CLICK EVENTS
========================================= */

if (DOM.musicResults) {
    DOM.musicResults.addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");

        if (!button) return;

        const index = Number(button.dataset.index);
        const action = button.dataset.action;
        const track = NEBULA.tracks[index];

        if (!track) return;

        if (action === "play") {
            playNebulaTrack(track, index);
        }

        if (action === "favorite") {
            toggleFavorite(track);
            renderNebulaTracks(NEBULA.tracks);
        }
    });
}


/* =========================================
   PLAY TRACK
========================================= */

async function playNebulaTrack(track, index = -1) {
    if (!track) {
        console.error("NEBULA: Track tidak ditemukan.");
        return;
    }

    if (!DOM.audio) {
        console.error("NEBULA: Audio element tidak ditemukan.");
        return;
    }

    const audioURL = getTrackAudioURL(track);

    if (!audioURL) {
        console.error("NEBULA: Audio URL kosong.", track);

        if (DOM.playerArtist) {
            DOM.playerArtist.textContent = "Audio unavailable";
        }

        return;
    }

    NEBULA.currentTrack = track;
    NEBULA.currentIndex = index;

    if (DOM.playerTitle) {
        DOM.playerTitle.textContent =
            track.title || "Unknown Track";
    }

    if (DOM.playerArtist) {
        DOM.playerArtist.textContent = "Loading audio...";
    }

    try {
        const resolvedURL = new URL(
            audioURL,
            window.location.origin
        ).href;

        console.log("NEBULA TRACK:", track);
        console.log("NEBULA AUDIO URL:", resolvedURL);

        DOM.audio.pause();
        DOM.audio.removeAttribute("src");
        DOM.audio.load();

        DOM.audio.src = resolvedURL;
        DOM.audio.load();

        await DOM.audio.play();

        NEBULA.isPlaying = true;

        if (DOM.playerArtist) {
            DOM.playerArtist.textContent =
                track.artist || "Unknown Artist";
        }

        console.log("NEBULA: Playback started.");

    } catch (error) {
        NEBULA.isPlaying = false;

        console.error("NEBULA PLAYBACK ERROR:", error);

        if (DOM.playerArtist) {
            DOM.playerArtist.textContent = "Playback failed";
        }

        if (error.name === "NotAllowedError") {
            console.warn(
                "Browser memblokir autoplay. Tekan tombol Play lagi."
            );
        }
    }
}


/* =========================================
   PAUSE / RESUME
========================================= */

function pauseNebulaMusic() {
    if (DOM.audio) {
        DOM.audio.pause();
        NEBULA.isPlaying = false;
    }
}

async function resumeNebulaMusic() {
    if (!DOM.audio || !DOM.audio.src) return;

    try {
        await DOM.audio.play();
        NEBULA.isPlaying = true;
    } catch (error) {
        console.error("NEBULA RESUME ERROR:", error);
    }
}


/* =========================================
   NEXT TRACK
========================================= */

function nextNebulaTrack() {
    if (!NEBULA.queue.length) return;

    let nextIndex = NEBULA.currentIndex + 1;

    if (nextIndex >= NEBULA.queue.length || nextIndex < 0) {
        nextIndex = 0;
    }

    playNebulaTrack(NEBULA.queue[nextIndex], nextIndex);
}


/* =========================================
   PREVIOUS TRACK
========================================= */

function previousNebulaTrack() {
    if (!NEBULA.queue.length) return;

    let previousIndex = NEBULA.currentIndex - 1;

    if (previousIndex < 0) {
        previousIndex = NEBULA.queue.length - 1;
    }

    playNebulaTrack(
        NEBULA.queue[previousIndex],
        previousIndex
    );
}


/* =========================================
   FAVORITES
========================================= */

function toggleFavorite(track) {
    const id = String(track.id);

    if (NEBULA.favorites.has(id)) {
        NEBULA.favorites.delete(id);
    } else {
        NEBULA.favorites.add(id);
    }
}

function getNebulaFavorites() {
    return NEBULA.tracks.filter(track =>
        NEBULA.favorites.has(String(track.id))
    );
}


/* =========================================
   AUDIO EVENTS
========================================= */

if (DOM.audio) {

    DOM.audio.addEventListener("play", () => {
        NEBULA.isPlaying = true;
        console.log("NEBULA: Playing");
    });

    DOM.audio.addEventListener("pause", () => {
        NEBULA.isPlaying = false;
        console.log("NEBULA: Paused");
    });

    DOM.audio.addEventListener("ended", () => {
        nextNebulaTrack();
    });

    DOM.audio.addEventListener("canplay", () => {
        console.log("NEBULA: Audio ready.");
    });

    DOM.audio.addEventListener("error", () => {
        const error = DOM.audio.error;

        console.error("NEBULA AUDIO ERROR:", {
            code: error?.code,
            message: error?.message,
            source: DOM.audio.currentSrc
        });

        NEBULA.isPlaying = false;

        if (DOM.playerArtist) {
            DOM.playerArtist.textContent = "Audio unavailable";
        }
    });
}


/* =========================================
   SEARCH FORM
========================================= */

if (DOM.searchForm && DOM.searchInput) {
    DOM.searchForm.addEventListener("submit", event => {
        event.preventDefault();

        searchNebulaMusic(DOM.searchInput.value);
    });
}


/* =========================================
   GLOBAL FUNCTIONS
========================================= */

window.NEBULA = NEBULA;

window.searchNebulaMusic = searchNebulaMusic;
window.renderNebulaTracks = renderNebulaTracks;
window.playNebulaTrack = playNebulaTrack;

window.pauseNebulaMusic = pauseNebulaMusic;
window.resumeNebulaMusic = resumeNebulaMusic;

window.nextNebulaTrack = nextNebulaTrack;
window.previousNebulaTrack = previousNebulaTrack;

window.getNebulaFavorites = getNebulaFavorites;


/* =========================================
   INITIALIZATION
========================================= */

console.log("NEBULA JavaScript initialized.");
console.log("Music provider: Audius");
