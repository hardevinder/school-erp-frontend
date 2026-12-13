#!/usr/bin/env bash
set -euo pipefail
ROOT="${1:-.}"
BASE="$(cd "$(dirname "$0")" && pwd)"
TARGET="$ROOT/src/components"
[ -f "$TARGET/AdmissionDashboard.jsx" ] || { echo "ERROR: Run from frontend root (src/components/AdmissionDashboard.jsx required)" >&2; exit 1; }
[ -f "$ROOT/src/institution/InstitutionContext.jsx" ] || { echo "ERROR: InstitutionContext.jsx missing; patch not compatible" >&2; exit 1; }
STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$ROOT/crm-patch-backups/$STAMP"
cp "$TARGET/AdmissionDashboard.jsx" "$ROOT/crm-patch-backups/$STAMP/"
[ ! -f "$TARGET/AdmissionDashboardGraphics.css" ] || cp "$TARGET/AdmissionDashboardGraphics.css" "$ROOT/crm-patch-backups/$STAMP/"
cp "$BASE/src/components/AdmissionDashboard.jsx" "$TARGET/AdmissionDashboard.jsx"
cp "$BASE/src/components/AdmissionDashboardGraphics.css" "$TARGET/AdmissionDashboardGraphics.css"
echo "CRM dashboard patched. Backup: crm-patch-backups/$STAMP"
echo "Please run npm run build and test both institution modes before deployment."
