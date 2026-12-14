@echo off
title The Survivors — Launcher
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo  [ERROR] Node.js was not found on PATH.
  echo  Please install Node.js from https://nodejs.org/ and try again.
  echo.
  pause
  exit /b 1
)

node "%~dp0launch.cjs"
if %errorlevel% neq 0 (
  echo.
  pause
)
