from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from google import genai
from youtube_transcript_api import YouTubeTranscriptApi
import json
import os
import re
from urllib.parse import parse_qs, urlparse
import PyPDF2
from pymongo import MongoClient
from bson import ObjectId
import jwt
import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps

load_dotenv()

# MongoDB Configuration
MONGO_URI = os.getenv("MONGO_URI")
client_db = MongoClient(MONGO_URI)
db = client_db["AI-db"]
users_col = db["users"]
study_sets_col = db["study_sets"]

# JWT Configuration
JWT_SECRET = os.getenv("JWT_SECRET", "default_secret")

def generate_token(user_id, email):
    payload = {
        "user_id": str(user_id),
        "email": email,
        "exp": datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def decode_token(token):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        if "Authorization" in request.headers:
            auth_header = request.headers["Authorization"]
            if auth_header.startswith("Bearer "):
                token = auth_header.split(" ")[1]
        
        if not token:
            return jsonify({"error": "Authorization token is missing"}), 401
            
        decoded_payload = decode_token(token)
        if not decoded_payload:
            return jsonify({"error": "Invalid or expired authorization token"}), 401
            
        user = users_col.find_one({"_id": ObjectId(decoded_payload["user_id"])})
        if not user:
            return jsonify({"error": "User not found"}), 401
            
        request.user = user
        return f(*args, **kwargs)
    return decorated

def get_optional_user():
    token = None
    if "Authorization" in request.headers:
        auth_header = request.headers["Authorization"]
        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]
            
    if token:
        decoded_payload = decode_token(token)
        if decoded_payload:
            try:
                return users_col.find_one({"_id": ObjectId(decoded_payload["user_id"])})
            except Exception:
                return None
    return None

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)

#  Flask App
app = Flask(__name__)
CORS(app)
UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)



@app.route("/")
def home():
    return {
        "message": " AI Backend Running Successfully"
    }


def extract_youtube_video_id(youtube_url):
    parsed_url = urlparse(youtube_url)
    hostname = (parsed_url.hostname or "").lower()

    if hostname in {"youtu.be", "www.youtu.be"}:
        return parsed_url.path.lstrip("/") or None

    if "youtube.com" in hostname:
        if parsed_url.path == "/watch":
            return parse_qs(parsed_url.query).get("v", [None])[0]

        shorts_match = re.search(r"/shorts/([^/?]+)", parsed_url.path)
        if shorts_match:
            return shorts_match.group(1)

        embed_match = re.search(r"/embed/([^/?]+)", parsed_url.path)
        if embed_match:
            return embed_match.group(1)

    if re.fullmatch(r"[A-Za-z0-9_-]{11}", youtube_url):
        return youtube_url

    return None


def extract_text_from_pdf(file_path):
    extracted_text = ""

    with open(file_path, "rb") as pdf_file:
        reader = PyPDF2.PdfReader(pdf_file)

        for page in reader.pages:
            text = page.extract_text()
            if text:
                extracted_text += text + "\n"

    return extracted_text.strip()


def extract_text_from_youtube(youtube_url):
    video_id = extract_youtube_video_id(youtube_url)

    if not video_id:
        raise ValueError("Invalid YouTube URL")

    try:
        transcript = YouTubeTranscriptApi.get_transcript(video_id)
    except AttributeError:
        transcript = YouTubeTranscriptApi().fetch(video_id)

    transcript_parts = []

    for segment in transcript:
        if hasattr(segment, "text"):
            transcript_parts.append(segment.text)
        else:
            transcript_parts.append(segment["text"])

    return " ".join(transcript_parts)


def build_prompt(study_material):
    return f"""
You are an AI-powered study assistant.

Return valid JSON only, without markdown fences or commentary, using this exact structure:
{{
  "summary": "A concise paragraph summary.",
  "key_points": ["Five concise key points"],
  "concepts": ["Six important concepts"],
  "flashcards": [
    {{"question": "Question text", "answer": "Short answer text"}}
  ],
  "quiz": [
    {{
      "question": "Question text",
      "choices": ["Choice 1", "Choice 2", "Choice 3", "Choice 4"],
      "answer": 0
    }}
  ]
}}

Create 5 flashcards and 5 quiz questions. Keep the content concise and directly grounded in the study material.

Study material:
{study_material}
"""


def parse_ai_json(response_text):
    cleaned_text = response_text.strip()

    if cleaned_text.startswith("```"):
        cleaned_text = re.sub(r"^```(?:json)?\s*", "", cleaned_text)
        cleaned_text = re.sub(r"\s*```$", "", cleaned_text)

    start = cleaned_text.find("{")
    end = cleaned_text.rfind("}")

    if start != -1 and end != -1:
        cleaned_text = cleaned_text[start:end + 1]

    return json.loads(cleaned_text)


from tenacity import retry, stop_after_attempt, wait_exponential

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    reraise=True
)
def generate_content_with_retry(prompt):
    return client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
    )

def generate_study_guide(study_material, source_type, source_name):
    prompt = build_prompt(study_material[:12000])

    response = generate_content_with_retry(prompt)

    guide = parse_ai_json(response.text)

    return {
        "source_type": source_type,
        "source_name": source_name,
        "summary": guide.get("summary", ""),
        "key_points": guide.get("key_points", []),
        "concepts": guide.get("concepts", []),
        "flashcards": guide.get("flashcards", []),
        "quiz": guide.get("quiz", []),
    }



@app.route("/summarize", methods=["POST"])
def summarize_study_material():
    source_type = None
    source_name = None
    study_material = None

    if "file" in request.files:
        file = request.files["file"]

        if file.filename == "":
            return jsonify({"error": "No selected file"}), 400

        file_path = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(file_path)

        try:
            study_material = extract_text_from_pdf(file_path)
        except Exception as error:
            return jsonify({"error": f"PDF extraction failed: {str(error)}"}), 500

        source_type = "pdf"
        source_name = file.filename

    else:
        youtube_url = request.form.get("youtube_url")

        if not youtube_url and request.is_json:
            payload = request.get_json(silent=True) or {}
            youtube_url = payload.get("youtube_url")

        if not youtube_url:
            return jsonify({"error": "Provide either a PDF file or a YouTube URL"}), 400

        try:
            study_material = extract_text_from_youtube(youtube_url)
        except Exception as error:
            return jsonify({"error": f"YouTube transcript failed: {str(error)}"}), 500

        source_type = "youtube"
        source_name = youtube_url

    if not study_material:
        return jsonify({"error": "No study material could be extracted"}), 400

    try:
        study_guide = generate_study_guide(study_material, source_type, source_name)
        user = get_optional_user()
        if user:
            study_guide["user_id"] = str(user["_id"])
            study_guide["created_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
            result = study_sets_col.insert_one(study_guide)
            study_guide["id"] = str(result.inserted_id)
            if "_id" in study_guide:
                del study_guide["_id"]
        return jsonify(study_guide)
    except json.JSONDecodeError:
        return jsonify({"error": "Gemini returned invalid JSON"}), 500
    except Exception as error:
        return jsonify({"error": f"Gemini API error: {str(error)}"}), 500


# Auth Endpoints
@app.route("/api/auth/signup", methods=["POST"])
def signup():
    data = request.get_json() or {}
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    university = data.get("university", "")
    major = data.get("major", "")

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required"}), 400

    email = email.strip().lower()

    if users_col.find_one({"email": email}):
        return jsonify({"error": "User with this email already exists"}), 400

    password_hash = generate_password_hash(password)

    user_doc = {
        "name": name,
        "email": email,
        "password_hash": password_hash,
        "university": university,
        "major": major,
        "created_at": datetime.datetime.now(datetime.timezone.utc)
    }
    
    result = users_col.insert_one(user_doc)
    user_id = result.inserted_id
    
    token = generate_token(user_id, email)

    return jsonify({
        "token": token,
        "user": {
            "id": str(user_id),
            "name": name,
            "email": email,
            "university": university,
            "major": major
        }
    }), 201


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json() or {}
    email = data.get("email")
    password = data.get("password")

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    email = email.strip().lower()
    user = users_col.find_one({"email": email})

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Invalid email or password"}), 401

    token = generate_token(user["_id"], user["email"])

    return jsonify({
        "token": token,
        "user": {
            "id": str(user["_id"]),
            "name": user["name"],
            "email": user["email"],
            "university": user.get("university", ""),
            "major": user.get("major", "")
        }
    })


@app.route("/api/auth/me", methods=["GET"])
@login_required
def get_me():
    user = request.user
    return jsonify({
        "user": {
            "id": str(user["_id"]),
            "name": user["name"],
            "email": user["email"],
            "university": user.get("university", ""),
            "major": user.get("major", "")
        }
    })


@app.route("/api/auth/profile", methods=["PUT"])
@login_required
def update_profile():
    user = request.user
    data = request.get_json() or {}
    
    name = data.get("name")
    university = data.get("university", "")
    major = data.get("major", "")

    if not name:
        return jsonify({"error": "Name is required"}), 400

    users_col.update_one(
        {"_id": user["_id"]},
        {"$set": {
            "name": name,
            "university": university,
            "major": major
        }}
    )

    return jsonify({
        "user": {
            "id": str(user["_id"]),
            "name": name,
            "email": user["email"],
            "university": university,
            "major": major
        }
    })


# Study Sets Endpoints
@app.route("/api/study-sets", methods=["GET"])
@login_required
def get_study_sets():
    user = request.user
    sets = list(study_sets_col.find({"user_id": str(user["_id"])}).sort("created_at", -1))
    
    for s in sets:
        s["id"] = str(s["_id"])
        del s["_id"]
        
    return jsonify(sets)


@app.route("/api/study-sets/<id>", methods=["GET"])
@login_required
def get_study_set(id):
    user = request.user
    try:
        s = study_sets_col.find_one({"_id": ObjectId(id), "user_id": str(user["_id"])})
    except Exception:
        return jsonify({"error": "Invalid study set ID"}), 400
        
    if not s:
        return jsonify({"error": "Study set not found"}), 404
        
    s["id"] = str(s["_id"])
    del s["_id"]
    return jsonify(s)


@app.route("/api/study-sets/<id>", methods=["DELETE"])
@login_required
def delete_study_set(id):
    user = request.user
    try:
        result = study_sets_col.delete_one({"_id": ObjectId(id), "user_id": str(user["_id"])})
    except Exception:
        return jsonify({"error": "Invalid study set ID"}), 400
        
    if result.deleted_count == 0:
        return jsonify({"error": "Study set not found"}), 404
        
    return jsonify({"success": True})


@app.route("/api/study-sets/<id>/score", methods=["POST"])
@login_required
def save_study_set_score(id):
    user = request.user
    data = request.get_json() or {}
    score = data.get("score")
    
    if score is None:
        return jsonify({"error": "Score is required"}), 400
        
    try:
        result = study_sets_col.update_one(
            {"_id": ObjectId(id), "user_id": str(user["_id"])},
            {"$set": {"score": score}}
        )
    except Exception:
        return jsonify({"error": "Invalid study set ID"}), 400
        
    if result.matched_count == 0:
        return jsonify({"error": "Study set not found"}), 404
        
    return jsonify({"success": True})


# Run Flask Server
if __name__ == "__main__":
    app.run(debug=True)