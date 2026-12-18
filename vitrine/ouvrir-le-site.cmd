@echo off
rem Ouvre la vitrine sur http://localhost:4173 (necessaire pour la connexion Google)
cd /d "%~dp0"
curl -s -o nul http://localhost:4173/compte.js && goto ouvrir
where python >nul 2>nul || (echo Python n'est pas installe sur cet ordinateur. & pause & exit /b 1)
start "Jeune Artiste - laisser ouvert" /min python -m http.server 4173 --bind 127.0.0.1
timeout /t 2 /nobreak >nul
:ouvrir
start "" http://localhost:4173/inscription.html
