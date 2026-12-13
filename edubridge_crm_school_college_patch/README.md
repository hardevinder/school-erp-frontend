# EduBridge Admission CRM — College + School Dashboard Patch

**Scope:** Frontend CRM dashboard only. **No enquiry form, database, API, or role modifications.**

Based on the uploaded frontend ZIP and the immediately preceding Admission Dashboard V2 layout.

- Uses existing `useInstitution()` context. College mode automatically shows college title, programme-wise view, programme dropdown; school mode shows class-wise view.
- Retains existing `/enquiries` and `/registrations` APIs and dashboard graphics.
- College programme reads `programme_interested`, `programme_name`, `course_interested`, falling back to `class_interested` for legacy records.
- Does not create new college programmes or records and does not implement multi-campus permissions, lead assignment, or email.
- The programme filter applies to the records returned by the existing API (not an independent backend query).
- Current institution selection and tenant isolation come from the existing ERP. This patch is NOT a multi-tenant security implementation.
- Existing enquiry APIs need authentication/authorization audit before opening to public internet.
- The dashboard V2 component will replace the target `AdmissionDashboard.jsx` and the style file; local edits in that component must be reviewed beforehand. Backup made by the script.

## Apply
```bash
cd ~/PathSeekers/pits-frontend
unzip -o ~/Downloads/edubridge_crm_school_college_dashboard_patch.zip
bash edubridge_crm_school_college_patch/apply.sh .
npm run build
```

## Verify
1. Open Admissions Dashboard with a **School** institute selected: school heading and Class-wise charts.
2. Select a **College** institute in your existing institution configuration: college heading and Programme-wise charts.
3. Test filters, refresh, sidebar navigation, and data.
4. No College data? Charts correctly show what existing enquiries returned; registering full college-specific leads requires later CRM backend work.
