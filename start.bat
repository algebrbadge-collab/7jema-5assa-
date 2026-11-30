@echo off
chcp 65001 > nul
title AJJEM - Barbershop Accounting SaaS Platform
color 0b

echo ================================================================
echo             عجم (AJJEM) - النظام المالي والمحاسبي للصالونات
echo ================================================================
echo.
echo [1/3] التحقق من بيئة العمل وتشغيل الخادم الخلفي (Backend API :3001)...
start "Ajjem Backend Server (3001)" cmd /k "cd /d %~dp0backend && node server.js"

echo [2/3] تشغيل الواجهة الأمامية (Frontend App :5173)...
start "Ajjem Frontend Client (5173)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo [3/3] فتح المتصفح على النظام...
timeout /t 3 > nul
start http://localhost:5173

echo.
echo ================================================================
echo   النظام يعمل بنجاح!
echo   الرابط: http://localhost:5173
echo   واجهة API: http://localhost:3001/api
echo   فحص الصحة: http://localhost:3001/health
echo ================================================================
echo اضغط أي زر لإغلاق هذه النافذة (ستظل السيرفرات تعمل بالخلفية)...
pause > nul
