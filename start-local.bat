@echo off
setlocal
title ZenTalk start
cd /d "%~dp0"

echo ================= ZenTalk (without Docker) =================
echo Needed: JDK 21, MySQL (3306), Redis (6379), Python 3, ffmpeg, Ollama
echo.

for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env") do if not "%%b"=="" set "%%a=%%b"

rem Photos: D:\uploads\profile as before, or this folder when the laptop has no D: drive
if not exist D:\ set "PHOTO_STORAGE_PATH=%~dp0uploads\profile"

where java >nul 2>nul || (echo [ERROR] Java was not found. Install JDK 21. & pause & exit /b 1)
where python >nul 2>nul || (echo [ERROR] Python was not found. Install Python 3 and tick "Add to PATH". & pause & exit /b 1)
call :port 3306 || (echo [ERROR] MySQL is not running on port 3306. Start it and try again. & pause & exit /b 1)
call :port 6379 || (echo [ERROR] Redis is not running on port 6379. Start it and try again. & pause & exit /b 1)
call :port 11434 || echo [NOTE] Ollama is not running. Everything works except the AI chat. Start it with: ollama run %OLLAMA_MODEL%
where ffmpeg >nul 2>nul || echo [NOTE] ffmpeg was not found. AI voice will not work until it is installed.

echo.
echo Starting auth-service. The first start downloads libraries and can take some minutes...
start "ZenTalk auth 8081" /D "%~dp0ZenTalk-backend\auth-service" cmd /k mvnw.cmd -q spring-boot:run
set /a tries=0
:wait
timeout /t 3 /nobreak >nul
set /a tries+=1
call :port 8081 && goto ready
if %tries% geq 300 (echo [ERROR] auth-service did not start. See its window for the reason. & pause & exit /b 1)
goto wait

:ready
echo auth-service is running. Starting the others...
start "ZenTalk audio 8082" /D "%~dp0ZenTalk-backend\audio-service" cmd /k mvnw.cmd -q spring-boot:run
start "ZenTalk video 8083" /D "%~dp0ZenTalk-backend\video-service" cmd /k mvnw.cmd -q spring-boot:run
start "ZenTalk AI 8084" /D "%~dp0ZenTalk-backend\ZenHas" cmd /k mvnw.cmd -q spring-boot:run
start "ZenTalk voice 8001" /D "%~dp0ZenTalk-frontend\whisper-backend" cmd /k "python -m pip install -q -r requirements.txt && python app.py"
start "ZenTalk pages 5501" /D "%~dp0ZenTalk-frontend" cmd /k python -m http.server 5501

for %%p in (8082 8083 8084) do call :waitport %%p
echo.
echo ZenTalk is ready: http://localhost:5501/auth-frontend/index.html
start "" http://localhost:5501/auth-frontend/index.html
echo To stop it, close the ZenTalk windows.
pause
exit /b 0

:waitport
set /a n=0
:waitloop
call :port %1 && exit /b 0
set /a n+=1
if %n% geq 200 (echo [NOTE] Port %1 did not answer yet. See its window. & exit /b 0)
timeout /t 3 /nobreak >nul
goto waitloop

:port
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient; try{$c.Connect('localhost',%1);exit 0}catch{exit 1}finally{$c.Close()}"
exit /b %errorlevel%
