import uvicorn
import os

if __name__ == "__main__":
    # Ensure working directory is set to backend
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print("Starting GitHub Automation Assistant Backend Server on http://127.0.0.1:8000")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
