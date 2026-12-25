
from flask import Flask, render_template, request, jsonify
from pathlib import Path
from urllib.parse import urlparse
import os
import uuid
import requests

# ==========================================
# NEBULA APPLICATION
# ==========================================

app = Flask(__name__)

app.secret_key = os.getenv(
    "NEBULA_SECRET_KEY",
    "nebula-local-development-key"
)

BASE_DIR = Path(__file__).resolve().parent
MUSIC_DIR = BASE_DIR / "static" / "music"
IMAGE_DIR = BASE_DIR / "static" / "images"

MUSIC_DIR.mkdir(parents=True, exist_ok=True)
IMAGE_DIR.mkdir(parents=True, exist_ok=True)


# ==========================================
# API CONFIGURATION
# ==========================================

AUDIUS_API_URL = "https://api.audius.co/v1"

ELEVENLABS_API_URL = (
    "https://api.elevenlabs.io/v1/music"
)

AUDIUS_API_KEY = os.getenv("AUDIUS_API_KEY")

DEFAULT_COVER = "/static/images/default-cover.png"


# ==========================================
# AUDIUS API
# ==========================================

def audius_request(endpoint, params=None):

    headers = {}

    if AUDIUS_API_KEY:
        headers["x-api-key"] = AUDIUS_API_KEY

    response = requests.get(
        f"{AUDIUS_API_URL}/{endpoint.lstrip('/')}",
        params=params or {},
        headers=headers,
        timeout=30
    )

    response.raise_for_status()

    data = response.json()

    if "data" not in data:
        raise RuntimeError(
            "Respons Audius tidak memiliki data."
        )

    return data["data"]


# ==========================================
# AUDIO ARTWORK
# ==========================================

def get_track_cover(track):

    artwork = track.get("artwork") or {}

    if isinstance(artwork, dict):

        cover = (
            artwork.get("1000x1000")
            or artwork.get("480x480")
            or artwork.get("150x150")
            or artwork.get("100x100")
        )

    elif isinstance(artwork, str):

        cover = artwork

    else:

        cover = None

    if not cover:
        return DEFAULT_COVER

    if not isinstance(cover, str):
        return DEFAULT_COVER

    parsed = urlparse(cover)

    if parsed.scheme != "https":
        return DEFAULT_COVER

    return cover


# ==========================================
# FORMAT AUDIUS TRACK
# ==========================================

def format_audius_track(track):

    artist = track.get("user") or {}

    track_id = str(
        track.get("id", "")
    )

    audio_url = (
        f"{AUDIUS_API_URL}/tracks/{track_id}/stream"
    )

    if AUDIUS_API_KEY:
        audio_url += f"?api_key={AUDIUS_API_KEY}"

    return {
        "id": track_id,

        "title": (
            track.get("title")
            or "Unknown Title"
        ),

        "artist": (
            artist.get("name")
            or "Unknown Artist"
        ),

        "album": "Audius Track",

        "duration": track.get(
            "duration", 0
        ),

        "cover": get_track_cover(track),

        "audio_url": audio_url,

        "source": "Audius",

        "license": track.get("license"),

        "track_url": track.get("permalink")
    }


# ==========================================
# MAIN PAGES
# ==========================================

@app.route("/")
def home():

    return render_template("index.html")


@app.route("/studio")
def studio():

    return render_template("studio.html")


@app.route("/album")
def album():

    return render_template("album.html")


# ==========================================
# HEALTH CHECK
# ==========================================

@app.route("/api/health")
def health():

    return jsonify({
        "success": True,
        "app": "NEBULA",
        "version": "1.0",
        "status": "running",
        "music_provider": "Audius"
    })


# ==========================================
# AUDIUS MUSIC SEARCH
# ==========================================

@app.route("/api/music/search")
def music_search():

    query = request.args.get(
        "q", ""
    ).strip()[:150]

    if not query:

        return jsonify({
            "success": False,
            "message": (
                "Masukkan judul lagu atau nama artis."
            )
        }), 400

    try:

        tracks = audius_request(
            "tracks/search",
            {
                "query": query,
                "limit": 20,
                "offset": 0,
                "sort_method": "relevant"
            }
        )

        results = []

        for track in tracks:

            if not track.get("id"):
                continue

            results.append(
                format_audius_track(track)
            )

        return jsonify({
            "success": True,
            "provider": "Audius",
            "query": query,
            "total": len(results),
            "results": results
        })

    except requests.RequestException:

        app.logger.exception(
            "Audius connection error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Tidak dapat menghubungi Audius."
            )
        }), 502

    except (RuntimeError, ValueError):

        app.logger.exception(
            "Audius response error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Respons Audius tidak valid."
            )
        }), 502


# ==========================================
# AUDIUS TRACK DETAILS
# ==========================================

@app.route("/api/music/track/<track_id>")
def music_track(track_id):

    if not track_id.isalnum():

        return jsonify({
            "success": False,
            "message": "ID lagu tidak valid."
        }), 400

    try:

        tracks = audius_request(
            f"tracks/{track_id}"
        )

        if not tracks:

            return jsonify({
                "success": False,
                "message": "Lagu tidak ditemukan."
            }), 404

        track = (
            tracks[0]
            if isinstance(tracks, list)
            else tracks
        )

        return jsonify({
            "success": True,
            "track": format_audius_track(track)
        })

    except requests.RequestException:

        app.logger.exception(
            "Audius track detail error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Gagal mengambil informasi lagu."
            )
        }), 502

    except (RuntimeError, ValueError):

        app.logger.exception(
            "Audius track response error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Informasi lagu tidak valid."
            )
        }), 502


# ==========================================
# SPOTIFY EMBED
# ==========================================

@app.route(
    "/api/spotify/embed",
    methods=["POST"]
)
def spotify_embed():

    data = request.get_json(silent=True) or {}

    spotify_url = str(
        data.get("url", "")
    ).strip()

    try:

        parsed = urlparse(spotify_url)

        if (
            parsed.scheme != "https"
            or parsed.netloc not in {
                "open.spotify.com",
                "www.open.spotify.com"
            }
        ):
            raise ValueError()

        parts = parsed.path.strip("/").split("/")

        if len(parts) < 2:
            raise ValueError()

        content_type = parts[0]
        content_id = parts[1]

        if content_type not in {
            "track",
            "album",
            "playlist",
            "episode"
        }:
            raise ValueError()

        if not content_id.isalnum():
            raise ValueError()

        return jsonify({
            "success": True,
            "embed_url": (
                "https://open.spotify.com/embed/"
                f"{content_type}/{content_id}"
            )
        })

    except (ValueError, IndexError):

        return jsonify({
            "success": False,
            "message": "URL Spotify tidak valid."
        }), 400


# ==========================================
# ELEVENLABS AI MUSIC STATUS
# ==========================================

@app.route("/api/ai/status")
def ai_status():

    configured = bool(
        os.getenv("ELEVENLABS_API_KEY")
    )

    return jsonify({
        "success": True,
        "configured": configured,
        "provider": "ElevenLabs",
        "message": (
            "AI Music siap digunakan."
            if configured
            else "ELEVENLABS_API_KEY belum dipasang."
        )
    })


# ==========================================
# ELEVENLABS AI MUSIC GENERATION
# ==========================================

@app.route(
    "/api/ai/generate",
    methods=["POST"]
)
def ai_generate():

    api_key = os.getenv(
        "ELEVENLABS_API_KEY"
    )

    if not api_key:

        return jsonify({
            "success": False,
            "message": (
                "ElevenLabs API Key belum dipasang."
            )
        }), 503

    data = request.get_json(silent=True) or {}

    title = str(
        data.get("title", "Untitled")
    ).strip()[:100]

    description = str(
        data.get("prompt", "")
    ).strip()[:2000]

    genre = str(
        data.get("genre", "Pop")
    ).strip()[:50]

    mood = str(
        data.get("mood", "Dreamy")
    ).strip()[:50]

    voice = str(
        data.get("voice", "Instrumental")
    ).strip()[:50]

    lyrics = str(
        data.get("lyrics", "")
    ).strip()[:3000]

    if not description:

        return jsonify({
            "success": False,
            "message": "Deskripsi musik wajib diisi."
        }), 400

    duration_options = {
        "Short": 30000,
        "Medium": 60000,
        "Long": 120000
    }

    duration = duration_options.get(
        data.get("duration", "Short"),
        30000
    )

    prompt = (
        f"Genre: {genre}. "
        f"Mood: {mood}. "
        f"Vocal style: {voice}. "
        f"Description: {description}."
    )

    if lyrics:
        prompt += f" Lyrics: {lyrics}"

    payload = {
        "prompt": prompt[:4000],
        "music_length_ms": duration,
        "model_id": "music_v2_5",
        "force_instrumental": (
            voice.lower() == "instrumental"
        )
    }

    filename = (
        f"nebula_{uuid.uuid4().hex}.mp3"
    )

    output_path = MUSIC_DIR / filename

    try:

        with requests.post(
            ELEVENLABS_API_URL,
            params={
                "output_format": "mp3_48000_192"
            },
            headers={
                "xi-api-key": api_key,
                "Content-Type": "application/json"
            },
            json=payload,
            stream=True,
            timeout=(20, 600)
        ) as response:

            if response.status_code != 200:

                app.logger.error(
                    "ElevenLabs error: %s",
                    response.status_code
                )

                return jsonify({
                    "success": False,
                    "message": (
                        "AI music generation gagal."
                    ),
                    "provider_status": (
                        response.status_code
                    )
                }), 502

            with open(output_path, "wb") as music_file:

                for chunk in response.iter_content(
                    chunk_size=8192
                ):

                    if chunk:
                        music_file.write(chunk)

        if (
            not output_path.exists()
            or output_path.stat().st_size == 0
        ):

            output_path.unlink(missing_ok=True)

            return jsonify({
                "success": False,
                "message": (
                    "File audio yang dihasilkan kosong."
                )
            }), 502

        return jsonify({
            "success": True,
            "title": title or "Untitled",
            "artist": "NEBULA AI",
            "audio_url": (
                f"/static/music/{filename}"
            ),
            "filename": filename
        })

    except requests.Timeout:

        output_path.unlink(missing_ok=True)

        return jsonify({
            "success": False,
            "message": (
                "Proses AI terlalu lama. Coba lagi."
            )
        }), 504

    except requests.RequestException:

        output_path.unlink(missing_ok=True)

        app.logger.exception(
            "ElevenLabs connection error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Tidak dapat menghubungi ElevenLabs."
            )
        }), 502

    except OSError:

        output_path.unlink(missing_ok=True)

        app.logger.exception(
            "File saving error"
        )

        return jsonify({
            "success": False,
            "message": (
                "Gagal menyimpan file musik."
            )
        }), 500


# ==========================================
# ERROR HANDLERS
# ==========================================

@app.errorhandler(404)
def not_found(error):

    return jsonify({
        "success": False,
        "message": (
            "Halaman atau endpoint tidak ditemukan."
        )
    }), 404


@app.errorhandler(500)
def server_error(error):

    app.logger.exception(
        "NEBULA server error"
    )

    return jsonify({
        "success": False,
        "message": (
            "Terjadi kesalahan pada server NEBULA."
        )
    }), 500


# ==========================================
# START SERVER
# ==========================================

if __name__ == "__main__":

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )
