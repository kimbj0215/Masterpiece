@echo off
cd /d "%~dp0"
cscript //nologo create_shortcut.vbs
if errorlevel 1 (
    echo [ERROR] Failed to register startup shortcut.
    pause
) else (
    echo [SUCCESS] Registered to Windows Startup!
)
