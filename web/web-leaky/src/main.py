from fastapi import FastAPI, File, UploadFile, Depends, HTTPException, status, Request
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.templating import Jinja2Templates
from urllib.parse import urlparse, urlunparse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from pydantic import BaseModel
from typing import Annotated
from pathlib import Path
from bot import visit
import secrets
import uuid
import re
import os

upload_dir = Path("./uploads")
upload_dir.mkdir(exist_ok=True)

load_dotenv()

FLAG = "HUH2026{3PI73L0U5_KAP0U_70_3vaLa_au70_70_ChALl3NG3}"

users = {
    "admin": {
        "password": os.getenv("ADMIN_PASSWORD"),
        "myUploads": []
    },
    "mikev": {
        "password": "3xjXKmYZWc",
        "myUploads": []
    },
    "babafaba": {
        "password": "5TlR9H7wxv",
        "myUploads": []
    },
    "apochagi": {
        "password": "mbjY92n63h",
        "myUploads": []
    },
    "vipolus": {
        "password": "kI0F93Lv52",
        "myUploads": []
    },
    "eidetic": {
        "password": "9XUcs3yBMd",
        "myUploads": []
    },
    "souvlakia": {
        "password": "ak8QZwAeIU",
        "myUploads": []
    },
    "osorin": {
        "password": "TyQg9X6rMu",
        "myUploads": []
    },
}

security = HTTPBasic()

def getCurrentUser(credentials: Annotated[HTTPBasicCredentials, Depends(security)]):

    current_username = credentials.username
    current_password = credentials.password
    authenticated = False

    if current_username in users:
        current_password_bytes = current_password.encode("utf8")
        authenticated = secrets.compare_digest(current_password_bytes, users.get(current_username)["password"].encode("utf8"))

    if not authenticated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Basic"},
        )

    return credentials.username

templates = Jinja2Templates(directory="templates")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

def isFilenameSafe(filename):
    return re.fullmatch(r"[A-Za-z0-9]+\.html", filename) is not None

def isASCII(content):
    return not bool(re.search(r'[^\x00-\x7F]', content))

@app.post("/upload")
def create_upload_file(file: UploadFile, username: Annotated[str, Depends(getCurrentUser)]):
    name = file.filename
    
    try:
        content = file.file.read().decode("utf-8")
    except:
        return JSONResponse(content={"message": "Failed to decode file.", "status":"fail"}, status_code=400)
    
    if not isFilenameSafe(name) or not isASCII(content):
        return JSONResponse(content={"message": "Failed to upload file.", "status":"fail"}, status_code=400)

    randomFilename = str(uuid.uuid4()) + ".html"
    with open(f"{upload_dir}/{randomFilename}", "w") as f:
        f.write(content)
    
    users.get(username)["myUploads"].append(randomFilename)

    return JSONResponse(content={"message": "File uploaded successfully.", "status":"success", "filename": randomFilename}, status_code=200)

class Url(BaseModel):
    path: str

@app.post("/report")
def report_page(url: Url):
    try:
        report_url = url.path
        parsed_url = urlparse(report_url)
        report_url = urlunparse((parsed_url.scheme, parsed_url.netloc, parsed_url.path, "", "", ""))
    except:
        return JSONResponse(content={"message": "Failed to parse URL."}, status_code=400)

    if not report_url.endswith(".html"):
        return JSONResponse(content={"message": "Invalid report URL."}, status_code=400)

    if(visit(report_url)):
        return JSONResponse(content={"message": "Page Reported."}, status_code=200)
    else:
        return JSONResponse(content={"message": "Failed to report page."}, status_code=400)

@app.get("/users/me")
def read_current_user(username: Annotated[str, Depends(getCurrentUser)]):
    return {"user": username, "uploads": users.get(username)["myUploads"]}

@app.get("/admin/flag")
def flag(username: Annotated[str, Depends(getCurrentUser)]):
    if username == "admin":
        return {"flag": FLAG}
    else:
        return {"flag": "o απόστολος είμαι από σζολή"}

@app.get("/home", response_class=HTMLResponse)
def render_home(request: Request, username: Annotated[str, Depends(getCurrentUser)]):
    return templates.TemplateResponse(
        request,
        name="home.html",
        context={
            "username": username,
            "uploads": users.get(username, {}).get("myUploads", [])
            }
    )

@app.get("/", response_class=HTMLResponse)
def render_index(request: Request):
    return templates.TemplateResponse(
        request,
        name="index.html",
        context={}
    )

@app.get("/explore", response_class=HTMLResponse)
def render_all_submissions(request: Request, username: Annotated[str, Depends(getCurrentUser)]):
    non_empty_uploads = {
        u: data.get("myUploads", [])
        for u, data in users.items()
        if data.get("myUploads") and len(data.get("myUploads")) > 0
    }

    return templates.TemplateResponse(
        request,
        name="explore.html",
        context={
            "all_uploads": non_empty_uploads,
        },
    )

@app.get("/report", response_class=HTMLResponse)
def render_all_submissions(request: Request, username: Annotated[str, Depends(getCurrentUser)]):
    return templates.TemplateResponse(
        request,
        name="report.html",
        context={}
    )