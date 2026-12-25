
document.addEventListener("DOMContentLoaded", function () {
    "use strict";

    // ==========================================
    // NEBULA — ALBUM CREATOR
    // ==========================================

    const albumName = document.getElementById("albumName");
    const albumArtist = document.getElementById("albumArtist");
    const albumDescription = document.getElementById("albumDescription");
    const albumCover = document.getElementById("albumCover");

    const coverPreview = document.getElementById("coverPreview");
    const createAlbumBtn = document.getElementById("createAlbumBtn");
    const albumStatus = document.getElementById("albumStatus");
    const albumCollection = document.getElementById("albumCollection");

    const STORAGE_KEY = "nebulaAlbums";

    // ==========================================
    // CHECK HTML ELEMENTS
    // ==========================================

    const requiredElements = [
        albumName,
        albumArtist,
        albumDescription,
        albumCover,
        coverPreview,
        createAlbumBtn,
        albumStatus,
        albumCollection
    ];

    if (requiredElements.some(element => !element)) {
        console.error(
            "NEBULA: Elemen Album Creator tidak ditemukan. Periksa studio.html."
        );
        return;
    }

    // ==========================================
    // SECURITY
    // ==========================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function validImageURL(value) {
        if (!value) return "";

        try {
            const url = new URL(value);

            if (
                url.protocol !== "https:" &&
                url.protocol !== "http:"
            ) {
                return "";
            }

            return url.href;
        } catch {
            return "";
        }
    }

    // ==========================================
    // STORAGE
    // ==========================================

    function getAlbums() {
        try {
            const data = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "[]"
            );

            return Array.isArray(data) ? data : [];
        } catch (error) {
            console.error("NEBULA storage error:", error);
            return [];
        }
    }

    function saveAlbums(albums) {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(albums)
            );

            return true;
        } catch (error) {
            console.error("Gagal menyimpan album:", error);

            showStatus(
                "Penyimpanan gagal. Periksa ruang browser.",
                true
            );

            return false;
        }
    }

    // ==========================================
    // STATUS
    // ==========================================

    function showStatus(message, isError = false) {
        albumStatus.textContent = message;

        albumStatus.style.color = isError
            ? "#ff6b6b"
            : "#a78bfa";
    }

    // ==========================================
    // COVER PREVIEW
    // ==========================================

    function showCoverPreview(value) {
        coverPreview.replaceChildren();

        const url = validImageURL(value);

        if (!value) return;

        if (!url) {
            showStatus("URL cover tidak valid.", true);
            return;
        }

        const image = document.createElement("img");

        image.src = url;
        image.alt = "Album Cover Preview";

        image.style.width = "160px";
        image.style.height = "160px";
        image.style.objectFit = "cover";
        image.style.borderRadius = "12px";

        image.onerror = function () {
            coverPreview.replaceChildren();

            showStatus(
                "Gambar cover tidak dapat dimuat.",
                true
            );
        };

        coverPreview.appendChild(image);
    }

    albumCover.addEventListener("input", function () {
        showCoverPreview(albumCover.value.trim());
    });

    // ==========================================
    // EMPTY STATE
    // ==========================================

    function showEmptyState() {
        albumCollection.innerHTML = `
            <div class="empty-album">
                <div style="font-size:42px;">♫</div>
                <h3>Belum Ada Album</h3>
                <p>
                    Album pertamamu akan muncul di sini.
                    Mulai buat karya musikmu!
                </p>
            </div>
        `;
    }

    // ==========================================
    // RENDER ALBUMS
    // ==========================================

    function renderAlbums() {
        const albums = getAlbums();

        if (albums.length === 0) {
            showEmptyState();
            return;
        }

        albumCollection.innerHTML = albums.map(album => {
            const safeName = escapeHTML(album.name);
            const safeArtist = escapeHTML(album.artist);
            const safeDescription = escapeHTML(
                album.description || "No description"
            );

            const safeId = escapeHTML(album.id);
            const coverURL = validImageURL(album.cover);

            let coverHTML = `
                <div class="album-placeholder">
                    ♫
                </div>
            `;

            if (coverURL) {
                coverHTML = `
                    <img
                        src="${escapeHTML(coverURL)}"
                        alt="Cover ${safeName}"
                        class="album-cover"
                        loading="lazy"
                    >
                `;
            }

            return `
                <article class="music-card album-item">

                    ${coverHTML}

                    <div class="album-info">
                        <h3>${safeName}</h3>

                        <p class="album-artist">
                            ${safeArtist}
                        </p>

                        <p class="album-description">
                            ${safeDescription}
                        </p>
                    </div>

                    <button
                        type="button"
                        class="delete-album-btn"
                        data-delete-id="${safeId}"
                    >
                        Delete Album
                    </button>

                </article>
            `;
        }).join("");
    }

    // ==========================================
    // CREATE ALBUM
    // ==========================================

    createAlbumBtn.addEventListener("click", function () {
        const name = albumName.value.trim();
        const artist = albumArtist.value.trim();
        const description = albumDescription.value.trim();
        const cover = albumCover.value.trim();

        if (!name || !artist) {
            showStatus(
                "Nama album dan artis wajib diisi!",
                true
            );

            return;
        }

        if (cover && !validImageURL(cover)) {
            showStatus(
                "URL cover harus menggunakan HTTP atau HTTPS.",
                true
            );

            return;
        }

        const albums = getAlbums();

        const newAlbum = {
            id: crypto.randomUUID
                ? crypto.randomUUID()
                : Date.now().toString(),

            name: name,
            artist: artist,
            description: description,
            cover: cover,
            createdAt: new Date().toISOString()
        };

        albums.unshift(newAlbum);

        if (!saveAlbums(albums)) return;

        albumName.value = "";
        albumArtist.value = "";
        albumDescription.value = "";
        albumCover.value = "";

        coverPreview.replaceChildren();

        showStatus("Album berhasil dibuat!");

        renderAlbums();

        console.log(
            "NEBULA: Album berhasil dibuat.",
            newAlbum
        );
    });

    // ==========================================
    // DELETE ALBUM
    // ==========================================

    albumCollection.addEventListener("click", function (event) {
        const button = event.target.closest(
            "[data-delete-id]"
        );

        if (!button) return;

        const id = button.dataset.deleteId;

        const confirmed = window.confirm(
            "Apakah kamu yakin ingin menghapus album ini?"
        );

        if (!confirmed) return;

        const albums = getAlbums();

        const updatedAlbums = albums.filter(album => {
            return String(album.id) !== String(id);
        });

        if (!saveAlbums(updatedAlbums)) return;

        showStatus("Album berhasil dihapus.");

        renderAlbums();
    });

    // ==========================================
    // INITIALIZE
    // ==========================================

    renderAlbums();

    console.log(
        "NEBULA Album Creator berhasil dijalankan!"
    );
});
