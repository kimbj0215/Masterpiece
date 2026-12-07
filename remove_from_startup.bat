@echo off
cd /d "%~dp0"
del /f /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\MyStoryWidget.lnk" > nul 2>&1
del /f /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\MyStoryWidget.vbs" > nul 2>&1
echo [SUCCESS] Removed from Windows Startup!
