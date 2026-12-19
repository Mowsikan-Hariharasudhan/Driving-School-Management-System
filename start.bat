@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo   FirstGear Driving School Management System
echo ============================================
echo.

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not installed or not in PATH.
    pause
    exit /b 1
)

if not exist "server\.env" (
    echo [WARNING] server\.env not found!
    echo Please create server\.env with DATABASE_URL, JWT_SECRET, PORT, and CLIENT_ORIGIN before starting.
    echo.
    pause
    exit /b 1
)

if not exist "server\node_modules\express" (
    echo Installing server dependencies...
    call npm --prefix server install
    if errorlevel 1 (
        echo [ERROR] Failed to install server dependencies.
        pause
        exit /b 1
    )
)

if not exist "client\node_modules\vite" (
    echo Installing client dependencies...
    call npm --prefix client install
    if errorlevel 1 (
        echo [ERROR] Failed to install client dependencies.
        pause
        exit /b 1
    )
)

if not exist "server\node_modules\.prisma\client\query_engine-windows.dll.node" (
    echo Generating Prisma client...
    call npm --prefix server run db:generate
    if errorlevel 1 (
        echo [ERROR] Failed to generate Prisma client.
        pause
        exit /b 1
    )
)

echo Starting backend server (http://localhost:5000)...
start "FirstGear Server" cmd /k npm --prefix server run dev

echo Starting frontend client (http://localhost:5173)...
start "FirstGear Client" cmd /k npm --prefix client run dev

echo.
echo Both services are starting in separate windows.
echo Frontend: http://localhost:5173
echo Backend:  http://localhost:5000
echo.
