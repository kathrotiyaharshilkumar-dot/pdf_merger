@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   MergePDF - Script 1: Download All Dependencies
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Download it from https://nodejs.org/
    goto :fail
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] npm is not installed or not in PATH.
    goto :fail
)

echo [1/4] Installing Node.js / React / Capacitor dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] npm install failed.
    goto :fail
)

echo.
echo [2/4] Building web bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Web build failed.
    goto :fail
)

if exist "%LOCALAPPDATA%\Android\Sdk" (
    if not exist "android\local.properties" (
        set "SDK_PATH=%LOCALAPPDATA%\Android\Sdk"
        set "SDK_ESCAPED=!SDK_PATH:\=\\!"
        echo sdk.dir=!SDK_ESCAPED!> "android\local.properties"
        echo [INFO] Created android\local.properties for Android SDK.
    )
)

echo.
echo [3/4] Syncing Capacitor Android project...
if exist "android\app\src\main\assets\public" (
    rmdir /s /q "android\app\src\main\assets\public"
)
call npx cap sync android
if %errorlevel% neq 0 (
    echo [ERROR] Capacitor sync failed.
    goto :fail
)

echo.
echo [4/4] Downloading Gradle and Android SDK library dependencies...
pushd android
call gradlew.bat :app:dependencies --refresh-dependencies --no-daemon
set "GRADLE_EXIT=%errorlevel%"
popd
if %GRADLE_EXIT% neq 0 (
    echo [ERROR] Gradle dependency download failed. Check Java 21 / Android SDK setup.
    goto :fail
)

echo.
echo [SUCCESS] All web, Capacitor, and Android dependencies are downloaded!
if /i "%~1" neq "--no-pause" pause
exit /b 0

:fail
echo.
echo [FAILED] Dependency setup did not complete.
if /i "%~1" neq "--no-pause" pause
exit /b 1
