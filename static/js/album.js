
document.addEventListener("DOMContentLoaded", () => {
    const nameInput = document.getElementById("album-name");
    const artistInput = document.getElementById("artist-name");
    const descriptionInput = document.getElementById("album-description");
    const coverInput = document.getElementById("album-cover");
    const createButton = document.getElementById("create-album");

    if (!createButton) return;

    function getAlbums() {
        try {
            return JSON.parse(localStorage.getItem("nebulaAlbums")) || [];
        } catch {
            return [];
        }
    }

    function saveAlbums(albums) {
        localStorage.setItem("nebulaAlbums", JSON.stringify(albums));
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function renderAlbums() {
        const albums = getAlbums();

        ["album-list", "library-albums", "home-albums"].forEach(id => {
            const container = document.getElementById(id);
            if (!container) return;

            if (!albums.length) {
                container.innerHTML = "<p>Belum ada album.</p>";
                return;
            }

            container.innerHTML = albums.map(album => `
                <div class="album-card">
                    ${album.cover
                        ? `<img src="${escapeHTML(album.cover)}" alt="Album cover">`
                        : `<div class="album-placeholder">♫</div>`
                    }
                    <div class="album-info">
                        <h3>${escapeHTML(album.name)}</h3>
                        <p>${escapeHTML(album.artist)}</p>
                        <p>${escapeHTML(album.description)}</p>
                        <button class="album-delete" data-delete="${album.id}">
                            Delete Album
                        </button>
                    </div>
                </div>
            `).join("");
        });
    }

    createButton.addEventListener("click", () => {
        const name = nameInput.value.trim();
        const artist = artistInput.value.trim();

        if (!name || !artist) {
            alert("Isi nama album dan artis terlebih dahulu.");
            return;
        }

        const albums = getAlbums();

        albums.unshift({
            id: Date.now(),
            name,
            artist,
            description: descriptionInput.value.trim(),
            cover: coverInput.value.trim()
        });

        saveAlbums(albums);

        nameInput.value = "";
        artistInput.value = "";
        descriptionInput.value = "";
        coverInput.value = "";

        renderAlbums();
        alert("Album berhasil dibuat!");
    });

    document.addEventListener("click", event => {
        const button = event.target.closest("[data-delete]");
        if (!button) return;

        const id = Number(button.dataset.delete);
        saveAlbums(getAlbums().filter(album => album.id !== id));
        renderAlbums();
    });

    renderAlbums();
});
