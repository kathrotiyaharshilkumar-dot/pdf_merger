@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ==================================================
echo   MergePDF - Script 2: Build ^& Install on Phone
echo ==================================================
echo.

set "ADB_EXE="
for /f "delims=" %%i in ('where adb 2^>nul') do (
    if not defined ADB_EXE set "ADB_EXE=%%i"
)
if not defined ADB_EXE (
    if exist "%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe" (
        set "ADB_EXE=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
    )
)
if not defined ADB_EXE (
    echo [ERROR] adb.exe not found in PATH or %LOCALAPPDATA%\Android\Sdk\platform-tools
    goto :fail
)

echo [1/5] Checking connected Android phone via ADB...
"%ADB_EXE%" start-server >nul 2>nul
set "DEVICE_FOUND="
set "DEVICE_UNAUTH="
for /f "skip=1 tokens=1,2" %%a in ('"%ADB_EXE%" devices') do (
    if "%%b"=="device" set "DEVICE_FOUND=%%a"
    if "%%b"=="unauthorized" set "DEVICE_UNAUTH=%%a"
)

if defined DEVICE_UNAUTH (
    echo [ERROR] Phone %DEVICE_UNAUTH% is unauthorized.
    echo Unlock your phone and tap "Allow USB debugging".
    goto :fail
)
if not defined DEVICE_FOUND (
    echo [ERROR] No Android phone detected.
    echo Connect your phone via USB and enable Developer Options ^> USB debugging.
    goto :fail
)
echo [INFO] Detected phone: %DEVICE_FOUND%

echo.
echo [2/5] Building latest web bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] npm run build failed.
    goto :fail
)

echo.
echo [3/5] Copying web assets to Android project...
if exist "android\app\src\main\assets\public" (
    rmdir /s /q "android\app\src\main\assets\public"
)
call npx cap copy android
if %errorlevel% neq 0 (
    echo [ERROR] npx cap copy android failed.
    goto :fail
)

echo.
echo [4/5] Building debug APK...
pushd android
call gradlew.bat assembleDebug --no-daemon
set "GRADLE_EXIT=%errorlevel%"
popd
if %GRADLE_EXIT% neq 0 (
    echo [ERROR] Gradle APK build failed.
    goto :fail
)

set "APK_PATH=android\app\build\outputs\apk\debug\app-debug.apk"
if not exist "%APK_PATH%" (
    echo [ERROR] APK not found at %APK_PATH%
    goto :fail
)

echo.
echo [5/5] Installing and launching MergePDF on phone %DEVICE_FOUND%...
"%ADB_EXE%" -s "%DEVICE_FOUND%" install -r "%APK_PATH%"
if %errorlevel% neq 0 (
    echo [ERROR] adb install failed.
    goto :fail
)

"%ADB_EXE%" -s "%DEVICE_FOUND%" shell am start -n com.harshil.pdfmerger/.MainActivity
if %errorlevel% neq 0 (
    echo [WARNING] Installed successfully, but could not auto-launch app. Open MergePDF on your phone.
) else (
    echo [SUCCESS] MergePDF installed and launched on your phone!
)

if /i "%~1" neq "--no-pause" pause
exit /b 0

:fail
echo.
echo [FAILED] Could not install MergePDF on phone.
if /i "%~1" neq "--no-pause" pause
exit /b 1
