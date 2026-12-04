#!/usr/bin/env bash
set -euo pipefail
ROOT="${1:-.}"
[ -f "$ROOT/src/components/AdmissionDashboard.jsx" ] || { echo "Run from ERP frontend root or supply its path"; exit 1; }
STAMP=$(date +%Y%m%d-%H%M%S)
cp "$ROOT/src/components/AdmissionDashboard.jsx" "$ROOT/src/components/AdmissionDashboard.jsx.bak-$STAMP"
cp "$(dirname "$0")/src/components/AdmissionDashboard.jsx" "$ROOT/src/components/AdmissionDashboard.jsx"
cp "$(dirname "$0")/src/components/AdmissionDashboardGraphics.css" "$ROOT/src/components/AdmissionDashboardGraphics.css"
echo "Applied! Backup: src/components/AdmissionDashboard.jsx.bak-$STAMP"
echo "Run: npm run build"
