from fastapi import FastAPI
from pathlib import Path
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
# from app.routes.excelProcess import excel
# from app.routes.excelProcess.excelProcessor import router as excel_router
from app.routes.workflow.workflow import router as workflow_router
from app.routes.profile.profile import router as profile_router
from app.routes.standard.upload_router import router as upload_router
from app.routes.presentationCreation.llmBarGraphGenerator import router as llmBarGraphGenerator_router
from app.routes.excelProcess.excelProcessor import router as excel_router  # ✅ New import

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[],  # Frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include our route modules with prefixes
app.include_router(workflow_router, prefix="/workflow", tags=["Workflow"])
app.include_router(profile_router, prefix="/profile", tags=["Profile"])
app.include_router(upload_router, prefix="/standard", tags=["Standard"])
app.include_router(llmBarGraphGenerator_router, prefix="/llm-graph-generator", tags=["PresentationGenerator"])

app.mount("/static", StaticFiles(directory="backend/static"), name="static")

@app.get("/check")
async def read_root():
    return {"message": "Excel processing API!"}
@app.get("/{full_path:path}")
async def serve_react_app(full_path: str):
    frontend_index = Path("backend/static/dist/index.html")
    if frontend_index.exists():
        return FileResponse(frontend_index)
    return {"detail": "Frontend not built"}

# To run the app, use: uvicorn app.main:app --reload