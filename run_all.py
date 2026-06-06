import subprocess
import os
import sys
import time
import signal

def main():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    
    # 1. Locate python in virtual environment
    venv_python = os.path.join(root_dir, "backend", "venv", "Scripts", "python.exe")
    if not os.path.exists(venv_python):
        # Fallback if venv name is different or missing
        venv_python = sys.executable

    backend_script = os.path.join(root_dir, "backend", "run.py")
    frontend_dir = os.path.join(root_dir, "frontend")

    print("=========================================================")
    print("🚀 STARTING GITHUB AUTOMATION ASSISTANT")
    print("=========================================================")
    
    processes = []
    
    try:
        # Start Backend Server
        print("🤖 Launching FastAPI backend...")
        backend_proc = subprocess.Popen(
            [venv_python, backend_script],
            cwd=os.path.join(root_dir, "backend")
        )
        processes.append(backend_proc)
        
        # Give backend a moment to bind port 8000
        time.sleep(2)
        
        # Start Frontend Dev Server
        print("💻 Launching Vite React frontend...")
        # On Windows, we use shell=True for npm commands to resolve the batch file correctly
        frontend_proc = subprocess.Popen(
            ["npm", "run", "dev"],
            cwd=frontend_dir,
            shell=True
        )
        processes.append(frontend_proc)
        
        print("\n✨ App is loading!")
        print("   👉 Backend API: http://127.0.0.1:8000")
        print("   👉 Frontend UI: http://localhost:5173")
        print("\nPress Ctrl+C to terminate both servers...\n")
        
        # Monitor processes
        while True:
            for p in processes:
                if p.poll() is not None:
                    print(f"\n⚠️ Process {p.pid} terminated unexpectedly.")
                    raise KeyboardInterrupt
            time.sleep(1)
            
    except KeyboardInterrupt:
        print("\nStopping all servers cleanly...")
        for p in processes:
            try:
                # Send terminate signal
                if sys.platform == 'win32':
                    subprocess.run(['taskkill', '/F', '/T', '/PID', str(p.pid)], capture_output=True)
                else:
                    p.terminate()
            except Exception:
                pass
        print("👋 All servers stopped. Goodbye!")

if __name__ == "__main__":
    main()
