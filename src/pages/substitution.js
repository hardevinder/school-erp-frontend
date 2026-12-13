import React, { useState, useEffect, useMemo } from 'react';
import Swal from 'sweetalert2';

const API_URL = process.env.REACT_APP_API_URL;

// Canonical internal day keys
const CANON_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const prettyDay = (d) => d.charAt(0).toUpperCase() + d.slice(1);

// Accepts "Monday", "MONDAY", "Mon" → "monday"
const normalizeDay = (val) => {
  if (!val) return null;
  const s = String(val).trim().toLowerCase();
  if (CANON_DAYS.includes(s)) return s;
  const map = {
    mon: 'monday',
    tue: 'tuesday',
    wed: 'wednesday',
    thu: 'thursday',
    thur: 'thursday',
    fri: 'friday',
    sat: 'saturday',
  };
  if (map[s]) return map[s];
  const short = s.slice(0, 3);
  if (map[short]) return map[short];
  return null;
};

const toNum = (v) => {
  const n = Number(String(v ?? '').trim());
  return Number.isFinite(n) ? n : null;
};

const parseISODateLocal = (dateStr) => {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((x) => Number.isNaN(x))) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const formatDate = (date) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatNiceDate = (dateStr) => {
  if (!dateStr) return '—';
  return parseISODateLocal(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatShortDate = (dateStr) => {
  if (!dateStr) return '—';
  return parseISODateLocal(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
};

// map: canonicalDay -> YYYY-MM-DD for Mon–Sat week containing pivotDateStr
const weekDatesFor = (pivotDateStr) => {
  const d = parseISODateLocal(pivotDateStr);
  const dow = (d.getDay() + 6) % 7; // Monday=0
  const monday = new Date(d);
  monday.setDate(d.getDate() - dow);
  const map = {};
  CANON_DAYS.forEach((day, i) => {
    const di = new Date(monday);
    di.setDate(monday.getDate() + i);
    map[day] = formatDate(di);
  });
  return map;
};

const canonicalWeekdayFromDate = (dateStr) =>
  normalizeDay(
    parseISODateLocal(dateStr).toLocaleDateString('en-US', { weekday: 'long' })
  );

const safeGetClassName = (rec) =>
  rec?.Class?.class_name ?? rec?.Class?.name ?? rec?.className ?? rec?.class_name ?? '';

const safeGetSubjectName = (rec) =>
  rec?.Subject?.name ?? rec?.subjectName ?? rec?.subject ?? 'No Subject';

const getSubTeacherName = (sub) =>
  sub?.Teacher?.name || sub?.teacherName || sub?.name || sub?.teacher_name || 'Substitute';

const getSubTeacherId = (sub) =>
  toNum(sub?.teacherId ?? sub?.Teacher?.id ?? sub?.id ?? sub?.teacher_id);

const ARRANGEMENT_REASONS = [
  ['ABSENT', 'Absent'],
  ['ON_LEAVE', 'On Leave'],
  ['OFFICIAL_DUTY', 'Official Duty'],
  ['EXAM_DUTY', 'Exam Duty'],
  ['MEETING', 'Meeting'],
  ['TRAINING_WORKSHOP', 'Training / Workshop'],
  ['EVENT_DUTY', 'School Event Duty'],
  ['COMPETITION_TRIP', 'Competition / Trip Duty'],
  ['ADMINISTRATIVE_WORK', 'Administrative Work'],
  ['PERSONAL_PERMISSION', 'Personal Permission'],
  ['OTHER', 'Other'],
];

const arrangementReasonLabel = (value) =>
  ARRANGEMENT_REASONS.find(([key]) => key === value)?.[1] || 'Arrangement';

/* ==== persistence keys ==== */
const LS_TEACHER = 'ttv:selectedTeacherUserId';
const LS_DATE = 'ttv:selectedDate';

const readLS = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v ?? d;
  } catch {
    return d;
  }
};

const writeLS = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

// initial date: prefer stored if not older than 7 days, else today
const getInitialSelectedDate = () => {
  const todayStr = formatDate(new Date());
  const stored = readLS(LS_DATE, null);
  if (!stored) return todayStr;
  const storedTime = parseISODateLocal(stored).getTime();
  const todayTime = parseISODateLocal(todayStr).getTime();
  if (Number.isNaN(storedTime)) return todayStr;
  const diffDays = Math.abs((todayTime - storedTime) / (1000 * 60 * 60 * 24));
  if (diffDays > 7) return todayStr;
  return stored;
};

// A period can contain more than one class. Store each class/section separately.
const cellKeyFor = (day, periodId, classId, sectionId) =>
  `${day}_${Number(periodId)}_${Number(classId)}_${Number(sectionId)}`;

const targetForRecord = (rec, teacherId, date, periodId) => {
  if (!rec) return null;
  const slot = ['', '_2', '_3', '_4', '_5'].find(key => Number(rec[`teacherId${key}`]) === Number(teacherId));
  if (slot === undefined) return null;
  return { date, periodId, classId: rec.classId ?? rec.Class?.id,
    sectionId: rec.sectionId ?? rec.Section?.id,
    subjectId: rec[`subjectId${slot}`], original_teacherId: teacherId, published: true };
};

const targetsFor = (records, teacherId, date, periodId) =>
  (records || []).map(rec => targetForRecord(rec, teacherId, date, periodId)).filter(Boolean);

const POLICY_LABELS = { maxDailyPeriods: 'Maximum periods per day', maxDailySubstitutions: 'Maximum cover periods per day', maxConsecutivePeriods: 'Maximum consecutive periods', minFreePeriods: 'Minimum free periods', fairnessDays: 'Fairness lookback (days)' };

const TeacherTimetableView = () => {
  // Teachers stored as { userId, employeeId?, name }
  const [teachers, setTeachers] = useState([]);
  const [teacherSearch, setTeacherSearch] = useState('');
  const [availableTeacherSearch, setAvailableTeacherSearch] = useState('');
  const [viewMode, setViewMode] = useState('day'); // day | week
  const [selectedTeacher, setSelectedTeacher] = useState(null); // { userId, employeeId?, name }

  const [periods, setPeriods] = useState([]); // [{id, name}]
  const [timetable, setTimetable] = useState([]); // records
  const [holidays, setHolidays] = useState([]); // [{date, description}]
  const [isLoading, setIsLoading] = useState(false);

  const [selectedDay, setSelectedDay] = useState(null); // canonical day
  const [selectedPeriod, setSelectedPeriod] = useState(null); // number
  const [selectedClassKey, setSelectedClassKey] = useState(null);

  // Teacher may be present but temporarily unavailable for selected periods.
  const [arrangementReason, setArrangementReason] = useState('ABSENT');
  const [arrangementNote, setArrangementNote] = useState('');
  const [arrangementScope, setArrangementScope] = useState('FULL_DAY');
  const [affectedPeriodIds, setAffectedPeriodIds] = useState([]);
  const [activeArrangement, setActiveArrangement] = useState(null);
  const [arrangementLoading, setArrangementLoading] = useState(false);
  const [arrangementSaving, setArrangementSaving] = useState(false);

  const [availableTeachersWithWorkload, setAvailableTeachersWithWorkload] = useState([]);
  const [recommendationError, setRecommendationError] = useState('');
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [excludedTeachers, setExcludedTeachers] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [policyVersion, setPolicyVersion] = useState(0);
  const [working, setWorking] = useState(false);
  const [substitutionsLoading, setSubstitutionsLoading] = useState(false);
  const [assignmentLoadError, setAssignmentLoadError] = useState('');
  const [assignmentLoadVersion, setAssignmentLoadVersion] = useState(0);
  const [unresolved, setUnresolved] = useState([]);
  const [history, setHistory] = useState(null);


  // substitutions = current UI state per cell; originalSubs = snapshot from backend for selected date
  const [substitutions, setSubstitutions] = useState({});
  const [originalSubs, setOriginalSubs] = useState({});

  const [selectedDate, setSelectedDate] = useState(getInitialSelectedDate);
  const token = useMemo(() => localStorage.getItem('token') || '', []);

  // Derived
  const todayStr = useMemo(() => formatDate(new Date()), []);
  const weekDates = useMemo(() => weekDatesFor(selectedDate), [selectedDate]);
  const weekdayOfSelectedDate = useMemo(
    () => canonicalWeekdayFromDate(selectedDate),
    [selectedDate]
  );

  const weekLabel = useMemo(() => {
    const start = weekDates?.monday;
    const end = weekDates?.saturday;
    return `${formatShortDate(start)} - ${formatShortDate(end)}`;
  }, [weekDates]);

  // Headers
  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(localStorage.getItem('edubridgeActiveBranchId') ? { 'X-Branch-Id': localStorage.getItem('edubridgeActiveBranchId') } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  /* ===================== Loaders ===================== */

  // Load teachers → normalize to {userId, employeeId, name} and restore persisted selection
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_URL}/teachers`, { headers: authHeaders });
        if (!res.ok) throw new Error(`GET /teachers ${res.status}`);
        const data = await res.json();
        const raw = data?.teachers || data || [];

        const list = raw
          .map((t) => ({
            userId: toNum(t?.user_id ?? t?.User?.id ?? t?.id),
            employeeId: toNum(t?.employee_id ?? t?.Employee?.id ?? null),
            name: t?.name ?? t?.Employee?.name ?? t?.User?.name ?? 'Unnamed',
          }))
          .filter((t) => t.userId != null)
          .sort((a, b) => String(a.name).localeCompare(String(b.name)));

        setTeachers(list);

        // try to restore previous teacher; fall back to first
        const fromLS = toNum(readLS(LS_TEACHER, null));
        const found = fromLS ? list.find((x) => x.userId === fromLS) : null;
        setSelectedTeacher(found || list[0] || null);
      } catch (e) {
        console.error('Error fetching teachers:', e);
        setTeachers([]);
        setSelectedTeacher(null);
      }
    })();
  }, [authHeaders]);

  // Persist teacher & date whenever they change
  useEffect(() => {
    if (selectedTeacher?.userId != null) {
      writeLS(LS_TEACHER, String(selectedTeacher.userId));
    }
  }, [selectedTeacher]);

  useEffect(() => {
    if (selectedDate) {
      writeLS(LS_DATE, selectedDate);
    }
  }, [selectedDate]);

  // Load periods
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_URL}/periods`, { headers: authHeaders });
        if (!res.ok) throw new Error(`GET /periods ${res.status}`);
        const data = await res.json();
        const arr = Array.isArray(data) ? data : data?.periods || [];
        const normalized = arr
          .map((p) => ({
            id: toNum(p?.id ?? p?.periodId),
            name: p?.period_name ?? p?.name ?? `P${p?.id ?? ''}`,
          }))
          .filter((p) => p.id != null)
          .sort((a, b) => a.id - b.id);
        setPeriods(normalized);
      } catch (e) {
        console.error('Error fetching periods:', e);
        setPeriods([]);
      }
    })();
  }, [authHeaders]);

  // Load holidays
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_URL}/holidays`, { headers: authHeaders });
        if (!res.ok) throw new Error(`GET /holidays ${res.status}`);
        const data = await res.json();
        const arr = Array.isArray(data) ? data : data?.holidays || [];
        setHolidays(arr);
      } catch (e) {
        console.error('Error fetching holidays:', e);
        setHolidays([]);
      }
    })();
  }, [authHeaders]);

  // Load selected teacher's timetable using USER ID
  useEffect(() => {
    if (!selectedTeacher?.userId) return;
    (async () => {
      setIsLoading(true);
      try {
        const res = await fetch(
          `${API_URL}/period-class-teacher-subject/timetable-teacher/${selectedTeacher.userId}`,
          { headers: authHeaders }
        );
        if (!res.ok)
          throw new Error(
            `GET /timetable-teacher/${selectedTeacher.userId} ${res.status}`
          );
        const data = await res.json();
        const t = Array.isArray(data)
          ? data
          : Array.isArray(data?.timetable)
          ? data.timetable
          : [];
        setTimetable(t);
      } catch (e) {
        console.error('Error fetching timetable:', e);
        setTimetable([]);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [selectedTeacher, authHeaders]);

  // Reset selection & subs when teacher changes
  useEffect(() => {
    setSubstitutions({});
    setOriginalSubs({});
    setSelectedDay(null);
    setSelectedPeriod(null);
    setSelectedClassKey(null);
    setActiveArrangement(null);
    setArrangementReason('ABSENT');
    setArrangementNote('');
    setArrangementScope('FULL_DAY');
    setAffectedPeriodIds([]);
  }, [selectedTeacher]);

  // Build grid: canonicalDay -> periodId -> records[]
  const grid = useMemo(() => {
    const g = {};
    CANON_DAYS.forEach((d) => (g[d] = {}));
    periods.forEach((p) => CANON_DAYS.forEach((d) => (g[d][p.id] = [])));

    (timetable || []).forEach((rec) => {
      const dayNorm = normalizeDay(rec?.day ?? rec?.Day ?? rec?.weekday);
      const pid = toNum(rec?.periodId ?? rec?.Period?.id ?? rec?.period_id);
      if (!dayNorm || !g[dayNorm] || pid == null || g[dayNorm][pid] === undefined) return;
      g[dayNorm][pid].push(rec);
    });

    return g;
  }, [timetable, periods]);

  // Load the selected teacher's availability/arrangement record for this date.
  useEffect(() => {
    if (!selectedTeacher?.userId || !selectedDate) return;
    let cancelled = false;
    (async () => {
      setArrangementLoading(true);
      try {
        const res = await fetch(
          `${API_URL}/teacher-unavailability?teacherId=${encodeURIComponent(selectedTeacher.userId)}&date=${encodeURIComponent(selectedDate)}&status=ACTIVE`,
          { headers: authHeaders }
        );
        if (!res.ok) throw new Error(`GET /teacher-unavailability ${res.status}`);
        const data = await res.json();
        const item = (data?.items || [])[0] || null;
        if (cancelled) return;
        setActiveArrangement(item);
        if (item) {
          setArrangementReason(item.reasonType || 'ABSENT');
          setArrangementNote(item.reasonNote || '');
          setArrangementScope(item.scope || 'FULL_DAY');
          setAffectedPeriodIds(
            (item.Periods || [])
              .map((row) => toNum(row?.periodId ?? row?.Period?.id))
              .filter((id) => id != null)
          );
        } else {
          setArrangementReason('ABSENT');
          setArrangementNote('');
          setArrangementScope('FULL_DAY');
          setAffectedPeriodIds([]);
        }
      } catch (e) {
        console.error('Error loading teacher arrangement:', e);
        if (!cancelled) setActiveArrangement(null);
      } finally {
        if (!cancelled) setArrangementLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedTeacher?.userId, selectedDate, authHeaders]);

  const isPeriodAffected = (periodId) =>
    arrangementScope === 'FULL_DAY' || affectedPeriodIds.includes(toNum(periodId));

  const toggleAffectedPeriod = (periodId) => {
    const pid = toNum(periodId);
    if (!pid) return;
    setAffectedPeriodIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]
    );
  };

  const saveTeacherArrangement = async ({ silent = false } = {}) => {
    if (!selectedTeacher?.userId || !selectedDate) {
      if (!silent) Swal.fire('Select teacher', 'Please choose the teacher to arrange.', 'warning');
      return null;
    }
    if (arrangementScope === 'SELECTED_PERIODS' && affectedPeriodIds.length === 0) {
      if (!silent) Swal.fire('Select periods', 'Choose at least one affected period.', 'warning');
      return null;
    }

    setArrangementSaving(true);
    try {
      const res = await fetch(`${API_URL}/teacher-unavailability`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          teacherId: selectedTeacher.userId,
          date: selectedDate,
          reasonType: arrangementReason,
          reasonNote: arrangementNote,
          scope: arrangementScope,
          periodIds: arrangementScope === 'SELECTED_PERIODS' ? affectedPeriodIds : [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Failed to save teacher arrangement.');
      setActiveArrangement(data);
      if (!silent) {
        Swal.fire('Arrangement saved', `${selectedTeacher.name} • ${arrangementReasonLabel(arrangementReason)}`, 'success');
      }
      return data;
    } catch (e) {
      console.error('Error saving teacher arrangement:', e);
      if (!silent) Swal.fire('Could not save arrangement', e.message || 'Please try again.', 'error');
      return null;
    } finally {
      setArrangementSaving(false);
    }
  };

  // Holidays map
  const holidayByDate = useMemo(() => {
    const m = {};
    (holidays || []).forEach((h) => {
      if (h?.date) m[h.date] = h;
    });
    return m;
  }, [holidays]);

  // Workloads (skip holidays)
  const { rowWorkloads, columnWorkloads, overallWorkload } = useMemo(() => {
    const rows = {};
    const cols = {};
    let overall = 0;

    periods.forEach((p) => (cols[p.id] = 0));

    CANON_DAYS.forEach((dayKey) => {
      const dateStr = weekDates[dayKey];
      if (holidayByDate[dateStr]) {
        rows[dayKey] = 0;
        return;
      }
      let rowCnt = 0;
      periods.forEach((p) => {
        const cnt = grid[dayKey]?.[p.id]?.length || 0;
        rowCnt += cnt;
        cols[p.id] += cnt;
      });
      rows[dayKey] = rowCnt;
      overall += rowCnt;
    });

    return {
      rowWorkloads: rows,
      columnWorkloads: cols,
      overallWorkload: overall,
    };
  }, [grid, periods, weekDates, holidayByDate]);

  // Load substitutions for selected date
  useEffect(() => {
    if (!selectedDate || !selectedTeacher?.userId) return;
    let cancelled = false;
    setSubstitutionsLoading(true); setAssignmentLoadError(''); setSubstitutions({}); setOriginalSubs({}); setUnresolved([]);
    (async () => {
      try {
        const res = await fetch(
          `${API_URL}/substitutions/by-date?date=${encodeURIComponent(selectedDate)}`,
          {
            headers: authHeaders,
          }
        );
        if (!res.ok) throw new Error(`GET /substitutions/by-date ${res.status}`);
        const data = await res.json();
        const subsMap = {};
        (Array.isArray(data) ? data : data?.items || []).forEach((sub) => {
          const otid = toNum(
            sub?.original_teacherId ??
              sub?.original_teacherID ??
              sub?.originalTeacherId
          );
          if (otid === selectedTeacher.userId) {
            const dayKey = normalizeDay(sub?.day);
            const pid = toNum(sub?.periodId);
            if (dayKey && pid != null) subsMap[cellKeyFor(dayKey, pid, sub.classId, sub.sectionId)] = sub;
          }
        });
        if (cancelled) return;
        setSubstitutions(subsMap);
        setOriginalSubs(subsMap);
      } catch (e) {
        console.error('Error fetching substitutions by date:', e);
        if (cancelled) return;
        setAssignmentLoadError('Could not load existing assignments. Retry before editing.');
        setSubstitutions({});
        setOriginalSubs({});
      } finally { if (!cancelled) setSubstitutionsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedDate, selectedTeacher, authHeaders, assignmentLoadVersion]);

  const pendingDeleteIds = useMemo(() => Object.keys(originalSubs).filter(key => !substitutions[key]).map(key => originalSubs[key].id), [originalSubs, substitutions]);

  const draftAssignments = useMemo(() => Object.entries(substitutions).map(([key, teacher]) => {
    const [day, pid, classId, sectionId] = key.split('_');
    const target = targetsFor(grid[day]?.[Number(pid)], selectedTeacher?.userId, selectedDate, Number(pid))
      .find(t => Number(t.classId) === Number(classId) && Number(t.sectionId) === Number(sectionId));
    return target && day === weekdayOfSelectedDate ? { ...target, teacherId: getSubTeacherId(teacher) } : null;
  }).filter(Boolean), [substitutions, grid, selectedTeacher, selectedDate, weekdayOfSelectedDate]);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_URL}/substitutions/policy`, { headers: authHeaders }).then(async r => {
      if (!r.ok) throw new Error('Could not load substitution rules.');
      const data = await r.json(); if (!cancelled) setPolicy(data);
    }).catch(e => { if (!cancelled) setRecommendationError(e.message); });
    return () => { cancelled = true; };
  }, [authHeaders, policyVersion]);

  useEffect(() => {
    let cancelled = false;
    setAvailableTeachersWithWorkload([]); setExcludedTeachers([]); setRecommendationError('');
    const target = targetsFor(grid[selectedDay]?.[selectedPeriod], selectedTeacher?.userId, selectedDate, selectedPeriod)
      .find(t => cellKeyFor(selectedDay, selectedPeriod, t.classId, t.sectionId) === selectedClassKey);
    if (!target || selectedDay !== weekdayOfSelectedDate || substitutionsLoading || assignmentLoadError) { setRecommendationsLoading(false); return; }
    setRecommendationsLoading(true);
    (async () => {
      try {
        const response = await fetch(`${API_URL}/substitutions/recommendations`, {
          method: 'POST', headers: authHeaders, body: JSON.stringify({ ...target, drafts: draftAssignments, deleteIds: pendingDeleteIds }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Recommendations unavailable. Workload is unknown; please retry.');
        if (!cancelled) { setAvailableTeachersWithWorkload(data.candidates); setExcludedTeachers(data.excluded || []); }
      } catch (e) { if (!cancelled) setRecommendationError(e.message); }
      finally { if (!cancelled) setRecommendationsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedDay, selectedPeriod, selectedClassKey, selectedDate, selectedTeacher, weekdayOfSelectedDate, authHeaders, grid, draftAssignments, policyVersion, substitutionsLoading, assignmentLoadError, pendingDeleteIds]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter((t) =>
      `${t.name} ${t.userId} ${t.employeeId ?? ''}`.toLowerCase().includes(q)
    );
  }, [teachers, teacherSearch]);

  const filteredAvailableTeachers = useMemo(() => {
    const q = availableTeacherSearch.trim().toLowerCase();
    if (!q) return availableTeachersWithWorkload;
    return availableTeachersWithWorkload.filter((t) =>
      `${t.name} ${t.id}`.toLowerCase().includes(q)
    );
  }, [availableTeachersWithWorkload, availableTeacherSearch]);

  const recommendedTeacher = availableTeachersWithWorkload[0] || null;

  const currentCellKey = selectedClassKey;

  const currentCellSubstitution = currentCellKey
    ? substitutions[currentCellKey]
    : null;
  const currentCellPendingRemoval = Boolean(currentCellKey && originalSubs[currentCellKey] && !currentCellSubstitution);

  const selectedCellRecords = useMemo(() => {
    if (!selectedDay || selectedPeriod == null) return [];
    return grid[selectedDay]?.[selectedPeriod] || [];
  }, [grid, selectedDay, selectedPeriod]);

  const selectedPeriodObj = useMemo(
    () => periods.find((p) => p.id === selectedPeriod) || null,
    [periods, selectedPeriod]
  );

  const substitutionCount = useMemo(() => Object.keys(substitutions).length, [substitutions]);

  const pendingDeleteCount = useMemo(
    () => Object.keys(originalSubs).filter((k) => !(k in substitutions)).length,
    [originalSubs, substitutions]
  );

  const hasPendingChanges = useMemo(() => {
    const keys = new Set([...Object.keys(substitutions), ...Object.keys(originalSubs)]);
    for (const key of keys) {
      const newId = getSubTeacherId(substitutions[key]);
      const oldId = getSubTeacherId(originalSubs[key]);
      if (String(newId ?? '') !== String(oldId ?? '')) return true;
    }
    return false;
  }, [substitutions, originalSubs]);

  const nothingToShow =
    !isLoading &&
    periods.length > 0 &&
    CANON_DAYS.every((d) =>
      periods.every((p) => (grid[d]?.[p.id]?.length ?? 0) === 0)
    );

  /* ===================== Handlers ===================== */

  const handleTeacherSubstitution = (teacher) => {
    if (working || substitutionsLoading || assignmentLoadError) return;
    if (!selectedDay || !selectedPeriod) {
      Swal.fire('No cell selected', 'Please click on a scheduled class first.', 'warning');
      return;
    }
    const key = currentCellKey;
    if (!key) { Swal.fire('No class selected', 'Choose the class to cover.', 'warning'); return; }
    const teacherToStore = {
      ...teacher,
      teacherId: teacher.id, // USER id
      teacherName: teacher.name,
    };
    setSubstitutions((prev) => ({ ...prev, [key]: teacherToStore }));
  };

  const useRecommendedTeacher = () => {
    if (!recommendedTeacher) {
      Swal.fire('No recommendation', 'No available teacher was found for this period.', 'info');
      return;
    }
    handleTeacherSubstitution(recommendedTeacher);
  };

  const removeSubstitution = async (cellKey) => {
    if (!cellKey || working || substitutionsLoading || assignmentLoadError || !substitutions[cellKey]) return;
    const isSaved = Boolean(originalSubs[cellKey]?.id);
    if (isSaved) {
      const result = await Swal.fire({
        title: 'Remove this substitution?',
        text: 'This will mark the assignment for cancellation. Save the change to notify the assigned teacher.',
        icon: 'warning', showCancelButton: true,
        confirmButtonText: 'Remove assignment', cancelButtonText: 'Keep assignment',
        confirmButtonColor: '#9e2633',
      });
      if (!result.isConfirmed) return;
    }
    // Only stage deletion here. The backend will cancel a saved assignment on Save.
    setSubstitutions(prev => { const next = { ...prev }; delete next[cellKey]; return next; });
  };

  const saveChanges = async (currentOnly = false) => {
    if (working || substitutionsLoading || assignmentLoadError) return;
    const keys = (currentOnly ? [currentCellKey] : Object.keys(substitutions)).filter(key =>
      String(getSubTeacherId(substitutions[key]) ?? '') !== String(getSubTeacherId(originalSubs[key]) ?? ''));
    // Save Current Cell must also support cancellation of an existing assignment.
    const deleteKeys = (currentOnly ? [currentCellKey] : Object.keys(originalSubs))
      .filter(key => key && originalSubs[key]?.id && !substitutions[key]);
    const assignments = keys.filter(key => substitutions[key]).map(key => {
      const [day, pid, classId, sectionId] = key.split('_');
      const target = targetsFor(grid[day]?.[Number(pid)], selectedTeacher?.userId, selectedDate, Number(pid))
        .find(t => Number(t.classId) === Number(classId) && Number(t.sectionId) === Number(sectionId));
      return target ? { ...target, teacherId: getSubTeacherId(substitutions[key]) } : null;
    }).filter(Boolean);
    if (!assignments.length && !deleteKeys.length) return;
    if (assignments.some(a => !isPeriodAffected(a.periodId))) {
      Swal.fire('Affected periods', 'Include each assigned period in the affected period selection.', 'warning'); return;
    }
    setWorking(true);
    try {
      if (assignments.length && !await saveTeacherArrangement({ silent: true })) throw new Error('Could not save the arrangement. Check affected periods and any cover already assigned to the original teacher.');
      const response = await fetch(`${API_URL}/substitutions/batch`, { method: 'POST', headers: authHeaders,
        body: JSON.stringify({ assignments, deleteIds: deleteKeys.map(key => originalSubs[key].id) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save substitutions.');
      const saved = {};
      (data.items || []).forEach(row => { saved[cellKeyFor(normalizeDay(row.day), row.periodId, row.classId, row.sectionId)] = { ...row, Teacher: { id: row.teacherId, name: teachers.find(t => Number(t.userId) === Number(row.teacherId))?.name || 'Teacher' } }; });
      setSubstitutions(prev => ({ ...prev, ...saved }));
      setOriginalSubs(prev => { const next = { ...prev, ...saved }; deleteKeys.forEach(key => delete next[key]); return next; });
      setPolicyVersion(v => v + 1);
      Swal.fire('Saved', 'All requested substitution changes were saved.', 'success');
    } catch (e) { Swal.fire('Could not save', `${e.message} Your draft is still available for correction.`, 'error'); }
    finally { setWorking(false); }
  };
  const handleSubmitSubstitutions = () => saveChanges(true);
  const handleSubmitAllSubstitutions = () => saveChanges(false);

  const suggestAll = async () => {
    if (!selectedTeacher || substitutionsLoading || assignmentLoadError) return;
    setWorking(true); setUnresolved([]);
    try {
      const periodIds = periods.filter(p => isPeriodAffected(p.id) && grid[weekdayOfSelectedDate]?.[p.id]?.length).map(p => p.id);
      const response = await fetch(`${API_URL}/substitutions/suggest`, { method: 'POST', headers: authHeaders,
        body: JSON.stringify({ date: selectedDate, original_teacherId: selectedTeacher.userId, periodIds, drafts: draftAssignments, deleteIds: pendingDeleteIds }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not suggest cover.');
      const draft = {};
      data.assignments.forEach(row => { draft[cellKeyFor(normalizeDay(row.day), row.periodId, row.classId, row.sectionId)] = row; });
      setSubstitutions(prev => ({ ...prev, ...draft })); setUnresolved(data.unresolved || []);
      Swal.fire('Draft ready', `${data.assignments.length} suggested assignments. ${data.unresolved.length} periods need attention. Review the timetable, then save.`, 'info');
    } catch (e) { Swal.fire('Suggestions unavailable', e.message, 'error'); }
    finally { setWorking(false); }
  };
  const savePolicy = async () => {
    setWorking(true);
    try {
      const response = await fetch(`${API_URL}/substitutions/policy`, { method: 'PUT', headers: authHeaders, body: JSON.stringify(policy) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not save rules.');
      setPolicy(data); setPolicyVersion(v => v + 1); Swal.fire('Rules saved', 'Recommendations now use the updated limits.', 'success');
    } catch (e) { Swal.fire('Could not save rules', e.message, 'error'); }
    finally { setWorking(false); }
  };
  const loadHistory = async () => {
    try {
      const response = await fetch(`${API_URL}/substitutions/history`, { headers: authHeaders });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Could not load history.');
      setHistory(data.items);
    } catch (e) { Swal.fire('History unavailable', e.message, 'error'); }
  };

  // Clicking any weekday cell sets selectedDay/period AND updates date to that week's day
  const handleCellClick = (displayDay, periodId) => {
    const dayKey = normalizeDay(displayDay);
    if (!dayKey) return;

    const pid = toNum(periodId);
    const records = grid[dayKey]?.[pid] || [];

    if (!records.length) {
      Swal.fire(
        'Free period',
        'This period is free. You can assign substitution only where a class is scheduled.',
        'info'
      );
      return;
    }

    // date of that day in the current week
    const newDate = weekDates[dayKey];
    if (working) return;
    if (newDate && newDate !== selectedDate && hasPendingChanges) { Swal.fire('Unsaved changes', 'Save the current date before selecting another date.', 'info'); return; }
    if (newDate && newDate !== selectedDate) {
      setSelectedDate(newDate);
    }

    setSelectedDay(dayKey);
    setSelectedPeriod(pid);
    const first = targetsFor(records, selectedTeacher?.userId, newDate || selectedDate, pid)[0];
    setSelectedClassKey(first ? cellKeyFor(dayKey, pid, first.classId, first.sectionId) : null);
    if (arrangementScope === 'SELECTED_PERIODS') {
      setAffectedPeriodIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]));
    }
  };

  const changeWeek = (offsetDays) => {
    if (working || hasPendingChanges) { Swal.fire('Unsaved changes', 'Save your draft before changing dates.', 'info'); return; }
    const next = parseISODateLocal(selectedDate);
    next.setDate(next.getDate() + offsetDays);
    setSelectedDate(formatDate(next));
    setSelectedDay(null);
    setSelectedPeriod(null);
    setSelectedClassKey(null);
  };

  const goToday = () => {
    if (working || hasPendingChanges) { Swal.fire('Unsaved changes', 'Save your draft before changing dates.', 'info'); return; }
    setSelectedDate(todayStr);
    setSelectedDay(null);
    setSelectedPeriod(null);
    setSelectedClassKey(null);
  };

  /* ===================== UI ===================== */
  return (
    <div className="ttv-page">
      <style>
        {`
          .ttv-page {
            min-height: 100vh;
            padding: 24px;
            background:
              radial-gradient(circle at top left, color-mix(in srgb, var(--edb-primary) 12%, transparent), transparent 32%),
              linear-gradient(180deg, var(--edb-surface) 0%, var(--edb-dashboard-bg) 100%);
          }

          .ttv-shell {
            width: 100%;
            max-width: 1500px;
            margin: 0 auto;
          }

          .ttv-hero {
            background: linear-gradient(135deg, var(--edb-primary-dark) 0%, var(--edb-primary) 52%, #0891b2 100%);
            color: var(--edb-on-primary);
            border-radius: 24px;
            padding: 24px;
            box-shadow: 0 20px 50px color-mix(in srgb, var(--edb-primary-dark) 18%, transparent);
            overflow: hidden;
            position: relative;
          }

          .ttv-hero::after {
            content: '';
            position: absolute;
            width: 260px;
            height: 260px;
            right: -80px;
            top: -120px;
            border-radius: 999px;
            background: color-mix(in srgb, var(--edb-surface) 12%, transparent);
          }

          .ttv-glass-card {
            background: color-mix(in srgb, var(--edb-surface) 98%, transparent);
            border: 1px solid color-mix(in srgb, var(--edb-border) 90%, transparent);
            border-radius: 22px;
            box-shadow: 0 16px 45px color-mix(in srgb, var(--edb-primary-dark) 8%, transparent);
          }

          .ttv-stat-card {
            background: var(--edb-surface);
            border: 1px solid var(--edb-border);
            border-radius: 18px;
            padding: 16px;
            height: 100%;
            box-shadow: 0 10px 30px color-mix(in srgb, var(--edb-primary-dark) 6%, transparent);
          }

          .ttv-stat-label {
            color: var(--edb-muted-text);
            font-size: 0.78rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.04em;
          }

          .ttv-stat-value {
            color: var(--edb-text);
            font-size: 1.45rem;
            font-weight: 800;
            line-height: 1.2;
          }

          .ttv-toolbar {
            background: var(--edb-surface);
            border: 1px solid var(--edb-border);
            border-radius: 20px;
            padding: 16px;
            box-shadow: 0 10px 30px color-mix(in srgb, var(--edb-primary-dark) 5%, transparent);
          }

          .ttv-custom-scrollbar::-webkit-scrollbar { width: 8px; height: 9px; }
          .ttv-custom-scrollbar::-webkit-scrollbar-track { background: var(--edb-dashboard-bg); border-radius: 999px; }
          .ttv-custom-scrollbar::-webkit-scrollbar-thumb { background: var(--edb-border); border-radius: 999px; }
          .ttv-custom-scrollbar::-webkit-scrollbar-thumb:hover { background: var(--edb-muted-text); }

          .ttv-table-wrap {
            max-height: 68vh;
            overflow: auto;
            border-radius: 18px;
            border: 1px solid var(--edb-border);
            background: var(--edb-surface);
          }

          .ttv-table {
            margin-bottom: 0;
            min-width: 980px;
            table-layout: fixed;
          }

          .ttv-table thead th {
            position: sticky;
            top: 0;
            z-index: 4;
            background: var(--edb-surface);
            color: var(--edb-text);
            font-size: 0.78rem;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            border-bottom: 1px solid var(--edb-border) !important;
          }

          .ttv-table .ttv-day-cell,
          .ttv-table .ttv-day-head {
            position: sticky;
            left: 0;
            z-index: 3;
            background: var(--edb-surface);
          }

          .ttv-table .ttv-day-head {
            z-index: 5;
            background: var(--edb-surface);
          }

          .ttv-table td,
          .ttv-table th {
            border-color: var(--edb-border) !important;
          }

          .ttv-cell {
            min-width: 145px;
            height: 92px;
            vertical-align: top;
            text-align: left;
            cursor: pointer;
            font-size: 0.85rem;
            position: relative;
            padding: 10px !important;
            transition: all 0.18s ease;
          }

          .ttv-cell:hover {
            background: var(--edb-surface);
            box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--edb-primary-dark) 12%, transparent);
          }

          .ttv-selected-cell {
            background: var(--edb-surface) !important;
            box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--edb-primary-dark) 100%, transparent) !important;
          }

          .ttv-sub-cell {
            background: var(--edb-primary-soft) !important;
            box-shadow: inset 0 0 0 2px #22c55e !important;
          }

          .ttv-free-cell {
            background: var(--edb-surface);
            cursor: not-allowed;
            color: var(--edb-muted-text);
          }

          .ttv-class-pill {
            background: var(--edb-surface);
            border: 1px solid var(--edb-border);
            border-left: 4px solid var(--edb-primary);
            border-radius: 12px;
            padding: 8px;
            margin-bottom: 7px;
            box-shadow: 0 6px 16px color-mix(in srgb, var(--edb-primary-dark) 8%, transparent);
          }

          .ttv-class-name {
            color: var(--edb-text);
            font-weight: 800;
            font-size: 0.86rem;
          }

          .ttv-subject-name {
            color: var(--edb-text);
            font-size: 0.79rem;
            margin-top: 2px;
          }

          .ttv-badge-soft {
            border-radius: 999px;
            padding: 5px 10px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 0.78rem;
            font-weight: 700;
          }

          .ttv-badge-blue { color: var(--edb-primary-text); background: var(--edb-primary-soft); }
          .ttv-badge-green { color: #047857; background: #d1fae5; }
          .ttv-badge-orange { color: #c2410c; background: var(--edb-primary-soft); }
          .ttv-badge-gray { color: var(--edb-text); background: var(--edb-surface); }
          .ttv-badge-red { color: #b91c1c; background: var(--edb-primary-soft); }

          .ttv-sub-badge {
            position: absolute;
            bottom: 7px;
            right: 7px;
            background: #16a34a;
            color: var(--edb-on-primary);
            padding: 5px 9px;
            font-size: 0.72rem;
            border-radius: 999px;
            display: flex;
            align-items: center;
            gap: 7px;
            cursor: pointer;
            box-shadow: 0 8px 18px rgba(22, 163, 74, 0.25);
            max-width: calc(100% - 14px);
          }

          .ttv-sub-badge span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }

          .ttv-panel {
            background: var(--edb-surface);
            border: 1px solid var(--edb-border);
            border-radius: 20px;
            box-shadow: 0 10px 30px color-mix(in srgb, var(--edb-primary-dark) 6%, transparent);
            overflow: hidden;
          }

          .ttv-panel-head {
            padding: 16px 18px;
            border-bottom: 1px solid var(--edb-border);
            background: var(--edb-surface);
          }

          .ttv-panel-body {
            padding: 16px 18px;
          }

          .ttv-teacher-card {
            width: 100%;
            border: 1px solid var(--edb-border);
            background: var(--edb-surface);
            border-radius: 16px;
            padding: 12px 14px;
            text-align: left;
            display: flex;
            justify-content: space-between;
            gap: 12px;
            align-items: center;
            cursor: pointer;
            transition: all 0.18s ease;
          }

          .ttv-teacher-card:hover {
            transform: translateY(-1px);
            border-color: var(--edb-primary);
            box-shadow: 0 12px 24px color-mix(in srgb, var(--edb-primary-dark) 12%, transparent);
          }

          .ttv-teacher-card.active,
          .ttv-teacher-card:disabled {
            cursor: not-allowed;
            border-color: #22c55e;
            background: var(--edb-primary-soft);
            transform: none;
          }

          .ttv-actions-bar {
            position: sticky;
            bottom: 0;
            z-index: 6;
            background: color-mix(in srgb, var(--edb-surface) 92%, transparent);
            backdrop-filter: blur(10px);
            border: 1px solid var(--edb-border);
            border-radius: 18px;
            box-shadow: 0 -8px 30px color-mix(in srgb, var(--edb-primary-dark) 7.000000000000001%, transparent);
            padding: 14px;
          }

          .ttv-empty-state {
            border: 1px dashed var(--edb-border);
            border-radius: 18px;
            padding: 24px;
            background: var(--edb-surface);
            text-align: center;
            color: var(--edb-muted-text);
          }

          .ttv-step-chip {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            padding: 7px 11px;
            border-radius: 999px;
            background: var(--edb-surface);
            color: var(--edb-muted-text);
            font-size: .78rem;
            font-weight: 700;
            border: 1px solid var(--edb-border);
          }
          .ttv-step-chip strong {
            width: 20px; height: 20px; border-radius: 50%; display: inline-grid; place-items: center;
            background: var(--edb-border); color: var(--edb-on-primary); font-size: .7rem;
          }
          .ttv-step-chip.active { background: var(--edb-surface); color: var(--edb-primary-text); border-color: var(--edb-border); }
          .ttv-step-chip.active strong { background: var(--edb-primary); }

          .ttv-day-summary {
            display: flex; justify-content: space-between; align-items: center; gap: 12px;
            padding: 14px 16px; border: 1px solid var(--edb-border); border-radius: 16px; background: var(--edb-surface);
          }
          .ttv-period-grid {
            display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px;
          }
          .ttv-period-card {
            min-height: 150px; padding: 14px; border-radius: 16px; border: 1px solid var(--edb-border);
            background: var(--edb-surface); text-align: left; transition: .18s ease; cursor: pointer;
          }
          .ttv-period-card:hover:not(.disabled) {
            transform: translateY(-2px); border-color: var(--edb-border); box-shadow: 0 10px 22px color-mix(in srgb, var(--edb-primary-dark) 9%, transparent);
          }
          .ttv-period-card.selected { border: 2px solid var(--edb-primary); background: var(--edb-surface); }
          .ttv-period-card.assigned { box-shadow: inset 0 0 0 1px #86efac; }
          .ttv-period-card.disabled { cursor: default; background: var(--edb-surface); opacity: .72; }
          .ttv-period-label { font-size: .78rem; font-weight: 800; color: var(--edb-text); text-transform: uppercase; letter-spacing: .04em; }
          .ttv-period-empty { margin-top: 26px; text-align: center; color: var(--edb-muted-text); font-size: .85rem; font-weight: 600; }
          .ttv-assigned-teacher { padding: 7px 9px; border-radius: 10px; background: var(--edb-primary-soft); color: #047857; font-size: .78rem; font-weight: 800; }
          .ttv-recommended { padding: 3px 7px; border-radius: 999px; background: var(--edb-primary-soft); color: #92400e; font-size: .66rem; font-weight: 800; flex-shrink: 0; }

          @media (max-width: 991px) {
            .ttv-page { padding: 14px; }
            .ttv-hero { border-radius: 18px; padding: 18px; }
            .ttv-table-wrap { max-height: none; }
          }
        `}
      </style>

      <div className="ttv-shell">
        <div className="ttv-hero mb-4">
          <div className="row align-items-center g-3 position-relative" style={{ zIndex: 1 }}>
            <div className="col-lg-7">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                <span className="ttv-badge-soft" style={{ background: "color-mix(in srgb, var(--edb-surface) 16%, transparent)", color: "var(--edb-text)" }}>
                  Weekly View
                </span>
                {hasPendingChanges && (
                  <span className="ttv-badge-soft" style={{ background: "color-mix(in srgb, var(--edb-accent) 20%, transparent)", color: "var(--edb-accent-text)" }}>
                    Unsaved Changes
                  </span>
                )}
              </div>
              <h2 className="mb-2 fw-bold">Substitution & Period Arrangement</h2>
              <p className="mb-0" style={{ color: "color-mix(in srgb, var(--edb-on-primary) 82%, transparent)", maxWidth: 760 }}>
                Arrange periods for absence, leave, official duties, meetings and temporary unavailability with smart workload-aware recommendations.
              </p>
            </div>

            <div className="col-lg-5">
              <div className="row g-2">
                <div className="col-6">
                  <div className="p-3 rounded-4" style={{ background: "color-mix(in srgb, var(--edb-surface) 14%, transparent)" }}>
                    <div className="small" style={{ color: "color-mix(in srgb, var(--edb-on-primary) 72%, transparent)" }}>Selected Teacher</div>
                    <div className="fw-bold text-truncate">{selectedTeacher?.name || '—'}</div>
                  </div>
                </div>
                <div className="col-6">
                  <div className="p-3 rounded-4" style={{ background: "color-mix(in srgb, var(--edb-surface) 14%, transparent)" }}>
                    <div className="small" style={{ color: "color-mix(in srgb, var(--edb-on-primary) 72%, transparent)" }}>Week</div>
                    <div className="fw-bold">{weekLabel}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3 mb-3">
          <div className="col-sm-6 col-xl-3">
            <div className="ttv-stat-card">
              <div className="ttv-stat-label">Weekly Workload</div>
              <div className="ttv-stat-value mt-1">{overallWorkload}</div>
              <div className="small text-muted">Total scheduled periods</div>
            </div>
          </div>
          <div className="col-sm-6 col-xl-3">
            <div className="ttv-stat-card">
              <div className="ttv-stat-label">Substitutions</div>
              <div className="ttv-stat-value mt-1">{substitutionCount}</div>
              <div className="small text-muted">Assigned for selected date</div>
            </div>
          </div>
          <div className="col-sm-6 col-xl-3">
            <div className="ttv-stat-card">
              <div className="ttv-stat-label">Available Teachers</div>
              <div className="ttv-stat-value mt-1">
                {selectedDay && selectedPeriod != null ? availableTeachersWithWorkload.length : '—'}
              </div>
              <div className="small text-muted">For selected period</div>
            </div>
          </div>
          <div className="col-sm-6 col-xl-3">
            <div className="ttv-stat-card">
              <div className="ttv-stat-label">Selected Date</div>
              <div className="ttv-stat-value mt-1" style={{ fontSize: '1.1rem' }}>{formatNiceDate(selectedDate)}</div>
              <div className="small text-muted">{weekdayOfSelectedDate ? prettyDay(weekdayOfSelectedDate) : '—'}</div>
            </div>
          </div>
        </div>

        <div className="ttv-toolbar mb-3">
          <div className="row g-3 align-items-end">
            <div className="col-lg-3 col-md-6">
              <label htmlFor="teacherSearch" className="form-label fw-semibold">Find Teacher</label>
              <input
                id="teacherSearch"
                type="text"
                className="form-control"
                placeholder="Type teacher name"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
              />
            </div>

            <div className="col-lg-3 col-md-6">
              <label htmlFor="teacherSelect" className="form-label fw-semibold">Teacher to Arrange</label>
              <select
                id="teacherSelect"
                disabled={working || hasPendingChanges}
                className="form-select"
                value={selectedTeacher?.userId ?? ''}
                onChange={(e) => {
                  const uid = toNum(e.target.value);
                  const found = teachers.find((t) => t.userId === uid) || null;
                  setSelectedTeacher(found);
                }}
              >
                {teachers.length === 0 && <option value="">— no teachers —</option>}
                {filteredTeachers.length === 0 && teachers.length > 0 && (
                  <option value={selectedTeacher?.userId ?? ''}>No matching teachers</option>
                )}
                {filteredTeachers.map((t) => (
                  <option key={t.userId} value={t.userId}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-lg-2 col-md-6">
              <label htmlFor="substitutionDate" className="form-label fw-semibold">Date</label>
              <input
                type="date"
                id="substitutionDate"
                disabled={working || hasPendingChanges}
                className="form-control"
                value={selectedDate}
                onChange={(e) => {
                  const v = e.target.value;
                  setSelectedDate(v);
                  setSelectedDay(null);
                  setSelectedPeriod(null);
                  setSelectedClassKey(null);
                }}
              />
            </div>

            <div className="col-lg-4 col-md-6">
              <label className="form-label fw-semibold">Week Navigation</label>
              <div className="d-flex gap-2">
                <button type="button" className="btn btn-outline-primary flex-fill" onClick={() => changeWeek(-7)}>
                  ← Previous
                </button>
                <button type="button" className="btn btn-primary flex-fill" onClick={goToday}>
                  Today
                </button>
                <button type="button" className="btn btn-outline-primary flex-fill" onClick={() => changeWeek(7)}>
                  Next →
                </button>
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
            <div className="d-flex flex-wrap gap-2">
              <span className="ttv-step-chip active"><strong>1</strong> Teacher</span>
              <span className={`ttv-step-chip ${arrangementReason ? 'active' : ''}`}><strong>2</strong> Reason & periods</span>
              <span className={`ttv-step-chip ${currentCellSubstitution ? 'active' : ''}`}><strong>3</strong> Substitute</span>
            </div>
            {pendingDeleteCount > 0 && (
              <span className="ttv-badge-soft ttv-badge-orange">{pendingDeleteCount} removal(s) pending</span>
            )}
          </div>
        </div>

        <div className="ttv-panel mb-3">
          <div className="ttv-panel-head d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div className="fw-bold">Teacher Availability</div>
              <div className="small text-muted">The teacher may be present in school but unavailable for one or more periods.</div>
            </div>
            {arrangementLoading ? (
              <span className="ttv-badge-soft ttv-badge-gray">Loading…</span>
            ) : activeArrangement ? (
              <span className="ttv-badge-soft ttv-badge-green">Saved • {arrangementReasonLabel(activeArrangement.reasonType)}</span>
            ) : (
              <span className="ttv-badge-soft ttv-badge-blue">New arrangement</span>
            )}
          </div>
          <div className="ttv-panel-body">
            <div className="row g-3 align-items-end">
              <div className="col-lg-3 col-md-6">
                <label className="form-label fw-semibold">Reason</label>
                <select className="form-select" value={arrangementReason} onChange={(e) => setArrangementReason(e.target.value)}>
                  {ARRANGEMENT_REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              <div className="col-lg-3 col-md-6">
                <label className="form-label fw-semibold">Availability</label>
                <div className="btn-group w-100" role="group">
                  <button type="button" className={`btn ${arrangementScope === 'FULL_DAY' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setArrangementScope('FULL_DAY')}>Full Day</button>
                  <button type="button" className={`btn ${arrangementScope === 'SELECTED_PERIODS' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setArrangementScope('SELECTED_PERIODS')}>Selected Periods</button>
                </div>
              </div>
              <div className="col-lg-4 col-md-8">
                <label className="form-label fw-semibold">Note <span className="text-muted fw-normal">(optional)</span></label>
                <input className="form-control" maxLength={500} placeholder="e.g. Board meeting / competition duty" value={arrangementNote} onChange={(e) => setArrangementNote(e.target.value)} />
              </div>
              <div className="col-lg-2 col-md-4">
                <button type="button" className="btn btn-dark w-100" disabled={arrangementSaving || arrangementLoading} onClick={() => saveTeacherArrangement()}>
                  {arrangementSaving ? 'Saving…' : 'Save Arrangement'}
                </button>
              </div>
            </div>

            {arrangementScope === 'SELECTED_PERIODS' && (
              <div className="mt-3 p-3 rounded-4 border bg-light">
                <div className="d-flex flex-wrap justify-content-between gap-2 align-items-center mb-2">
                  <div className="small fw-bold text-dark">Affected periods</div>
                  <div className="small text-muted">Click scheduled period cards below to add them.</div>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {affectedPeriodIds.length === 0 ? (
                    <span className="small text-muted">No period selected yet.</span>
                  ) : affectedPeriodIds.map((pid) => {
                    const period = periods.find((p) => p.id === pid);
                    return (
                      <button key={pid} type="button" className="btn btn-sm btn-outline-danger rounded-pill" onClick={() => toggleAffectedPeriod(pid)}>
                        {period?.name || `P${pid}`} ×
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="row g-3 align-items-start">
          <div className="col-xl-9">
            <div className="ttv-glass-card p-3">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h5 className="mb-1 fw-bold">Teacher Schedule</h5>
                  <div className="small text-muted">Select the affected class period. Daily view is recommended for quick marking.</div>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <div className="btn-group btn-group-sm" role="group" aria-label="Schedule view">
                    <button type="button" className={`btn ${viewMode === 'day' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setViewMode('day')}>Day</button>
                    <button type="button" className={`btn ${viewMode === 'week' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setViewMode('week')}>Week</button>
                  </div>
                  <span className="ttv-badge-soft ttv-badge-green">Substitutions: {substitutionCount}</span>
                </div>
              </div>

              {isLoading ? (
                <div className="text-center my-5 py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                  <div className="mt-3 text-muted">Loading timetable...</div>
                </div>
              ) : viewMode === 'day' ? (
                <div className="ttv-day-view">
                  <div className="ttv-day-summary mb-3">
                    <div>
                      <div className="small text-muted fw-semibold text-uppercase">Selected day</div>
                      <div className="fw-bold fs-5">{weekdayOfSelectedDate ? prettyDay(weekdayOfSelectedDate) : '—'} <span className="text-muted fw-normal fs-6">• {formatNiceDate(selectedDate)}</span></div>
                    </div>
                    <span className="ttv-badge-soft ttv-badge-blue">Click a class to assign cover</span>
                  </div>
                  <div className="ttv-period-grid">
                    {periods.map((p) => {
                      const dayKey = weekdayOfSelectedDate;
                      const records = dayKey ? (grid[dayKey]?.[p.id] || []) : [];
                      const covers = dayKey ? targetsFor(records, selectedTeacher?.userId, selectedDate, p.id)
                        .map(t => substitutions[cellKeyFor(dayKey, p.id, t.classId, t.sectionId)]).filter(Boolean) : [];
                      const sub = covers[0];
                      const selected = selectedDay === dayKey && selectedPeriod === p.id;
                      const holiday = dayKey ? holidayByDate[weekDates[dayKey]] : null;
                      const disabled = !dayKey || Boolean(holiday) || !records.length;
                      return (
                        <button
                          type="button"
                          key={p.id}
                          className={`ttv-period-card ${selected ? 'selected' : ''} ${sub ? 'assigned' : ''} ${disabled ? 'disabled' : ''}`}
                          disabled={disabled}
                          onClick={() => dayKey && handleCellClick(prettyDay(dayKey), p.id)}
                        >
                          <div className="d-flex justify-content-between align-items-start gap-2">
                            <span className="ttv-period-label">{p.name}</span>
                            <div className="d-flex flex-wrap gap-1 justify-content-end">
                              {records.length > 0 && isPeriodAffected(p.id) && <span className="ttv-badge-soft ttv-badge-orange">Affected</span>}
                              {sub && <span className="ttv-badge-soft ttv-badge-green">Assigned</span>}
                            </div>
                          </div>
                          {holiday ? (
                            <div className="ttv-period-empty">Holiday</div>
                          ) : records.length ? (
                            <div className="mt-3">
                              {records.map((rec, idx) => (
                                <div key={idx} className="mb-2">
                                  <div className="fw-bold text-dark">{safeGetClassName(rec) || 'Class'}</div>
                                  <div className="small text-muted">{safeGetSubjectName(rec)}</div>
                                </div>
                              ))}
                              {covers.map((cover, idx) => <div key={idx} className="ttv-assigned-teacher mt-2"><i className="bi bi-person-check-fill"></i> {getSubTeacherName(cover)}</div>)}
                            </div>
                          ) : (
                            <div className="ttv-period-empty">Free period</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="ttv-table-wrap ttv-custom-scrollbar">
                  <table className="table table-hover align-middle ttv-table">
                    <thead>
                      <tr>
                        <th className="ttv-day-head" style={{ width: 155 }}>Day</th>
                        {periods.map((p) => (
                          <th key={p.id} style={{ minWidth: 155 }}>
                            {p.name}
                          </th>
                        ))}
                        <th style={{ width: 130 }}>Workload</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CANON_DAYS.map((dayKey) => {
                        const dateStr = weekDates[dayKey];
                        const holiday = holidayByDate[dateStr];
                        const isToday = dateStr === todayStr;
                        return (
                          <tr key={dayKey} className={holiday ? 'table-danger' : ''}>
                            <td className="ttv-day-cell ttv-cell">
                              <div className="fw-bold text-dark">{prettyDay(dayKey)}</div>
                              <div className="small text-muted">{formatShortDate(dateStr)}</div>
                              <div className="d-flex flex-wrap gap-1 mt-2">
                                {holiday && <span className="ttv-badge-soft ttv-badge-red">Holiday</span>}
                                {isToday && <span className="ttv-badge-soft ttv-badge-blue">Today</span>}
                              </div>
                            </td>

                            {holiday ? (
                              <td colSpan={periods.length} className="text-center">
                                <div className="ttv-empty-state my-2">
                                  <div className="fw-bold text-danger">Holiday</div>
                                  <div>{holiday?.description || 'No classes scheduled.'}</div>
                                </div>
                              </td>
                            ) : (
                              periods.map((p) => {
                                const isSelected = dayKey === selectedDay && p.id === selectedPeriod;
                                const records = grid[dayKey]?.[p.id] || [];
                                const covers = targetsFor(records, selectedTeacher?.userId, weekDates[dayKey], p.id)
                                  .map(t => ({ key: cellKeyFor(dayKey, p.id, t.classId, t.sectionId), target: t }))
                                  .filter(({ key }) => Boolean(substitutions[key]));
                                const hasSub = covers.length > 0;

                                return (
                                  <td
                                    key={p.id}
                                    className={`ttv-cell ${!records.length ? 'ttv-free-cell' : ''} ${
                                      isSelected ? 'ttv-selected-cell' : ''
                                    } ${hasSub ? 'ttv-sub-cell' : ''}`}
                                    onClick={() => handleCellClick(prettyDay(dayKey), p.id)}
                                  >
                                    {records.length ? (
                                      records.map((rec, idx) => (
                                        <div key={idx} className="ttv-class-pill">
                                          <div className="ttv-class-name text-truncate">{safeGetClassName(rec) || 'Class'}</div>
                                          <div className="ttv-subject-name text-truncate">{safeGetSubjectName(rec)}</div>
                                        </div>
                                      ))
                                    ) : (
                                      <div className="h-100 d-flex align-items-center justify-content-center small fw-semibold">
                                        Free
                                      </div>
                                    )}

                                    {covers.map(({ key, target }) => (
                                      <div key={key} className="ttv-sub-badge"
                                        onClick={(e) => { e.stopPropagation(); removeSubstitution(key); }}
                                        title="Click to remove this class substitution">
                                        <span>Class {target.classId}: {getSubTeacherName(substitutions[key])}</span>
                                        <strong>×</strong>
                                      </div>
                                    ))}
                                  </td>
                                );
                              })
                            )}

                            <td className="text-center fw-bold">
                              <span className="ttv-badge-soft ttv-badge-gray">{rowWorkloads[dayKey] || 0}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th className="ttv-day-cell" style={{ background: "var(--edb-surface)" }}>Total</th>
                        {periods.map((p) => (
                          <th key={p.id} style={{ background: "var(--edb-surface)" }}>
                            <span className="ttv-badge-soft ttv-badge-gray">{columnWorkloads[p.id] || 0}</span>
                          </th>
                        ))}
                        <th style={{ background: "var(--edb-surface)" }}>
                          <span className="ttv-badge-soft ttv-badge-blue">{overallWorkload}</span>
                        </th>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              {!isLoading && periods.length > 0 && nothingToShow && (
                <div className="alert alert-info mt-3 mb-0">
                  <div className="fw-bold mb-1">No classes found for this teacher this week.</div>
                  <div className="small">
                    Please verify Teacher User ID <strong>{selectedTeacher?.userId ?? '—'}</strong>, timetable records, and backend day names.
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="col-xl-3">
            <div className="ttv-panel mb-3">
              <div className="ttv-panel-head">
                <h6 className="mb-1 fw-bold">Selected Class</h6>
                <div className="small text-muted">Details for the clicked timetable cell</div>
              </div>
              <div className="ttv-panel-body">
                {selectedDay && selectedPeriod != null ? (
                  <>
                    <div className="d-flex flex-wrap gap-2 mb-3">
                      <span className="ttv-badge-soft ttv-badge-blue">{prettyDay(selectedDay)}</span>
                      <span className="ttv-badge-soft ttv-badge-gray">{formatNiceDate(weekDates[selectedDay])}</span>
                      <span className="ttv-badge-soft ttv-badge-orange">{selectedPeriodObj?.name || `Period ${selectedPeriod}`}</span>
                    </div>

                    {selectedCellRecords.length ? (
                      selectedCellRecords.map((rec, idx) => {
                        const target = targetForRecord(rec, selectedTeacher?.userId, selectedDate, selectedPeriod);
                        if (!target) return null;
                        const key = cellKeyFor(selectedDay, selectedPeriod, target.classId, target.sectionId);
                        return (
                        <div key={key} role="button" tabIndex={0}
                          onClick={() => setSelectedClassKey(key)}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedClassKey(key); } }}
                          aria-pressed={currentCellKey === key}
                          className="p-3 rounded-4 mb-2" style={{ cursor: 'pointer', background: "var(--edb-surface)", border: currentCellKey === key ? '2px solid var(--bs-primary)' : '1px solid var(--edb-border)' }}>
                          <div className="small fw-semibold text-primary">{currentCellKey === key ? 'Selected for substitution' : 'Click to select this class'}</div>
                          <div className="small text-muted">Class</div>
                          <div className="fw-bold text-dark">{safeGetClassName(rec) || '—'}</div>
                          <div className="small text-muted mt-2">Subject</div>
                          <div className="fw-semibold text-dark">{safeGetSubjectName(rec)}</div>
                        </div>
                        );
                      })
                    ) : (
                      <div className="ttv-empty-state">No class record found.</div>
                    )}

                    {currentCellSubstitution && (
                      <div className="alert alert-success py-2 px-3 mt-3 mb-0">
                        <div className="small text-muted">Assigned Substitute</div>
                        <div className="fw-bold">{getSubTeacherName(currentCellSubstitution)}</div>
                        <div className="small">{currentCellSubstitution.acknowledgedAt ? `Acknowledged ${new Date(currentCellSubstitution.acknowledgedAt).toLocaleString()}` : currentCellSubstitution.createdAt ? 'Awaiting teacher acknowledgement' : 'Draft — save to notify the teacher'}</div>
                        <button type="button" className="btn btn-sm btn-outline-danger mt-2"
                          disabled={working || substitutionsLoading || Boolean(assignmentLoadError)}
                          onClick={() => removeSubstitution(currentCellKey)}>
                          Remove Assignment
                        </button>
                      </div>
                    )}
                    {currentCellPendingRemoval && (
                      <div className="alert alert-warning py-2 px-3 mt-3 mb-0">
                        <div className="fw-bold">Removal pending</div>
                        <div className="small">Save Current Cell or Save All Changes to cancel this assignment.</div>
                        <button type="button" className="btn btn-sm btn-outline-secondary mt-2"
                          disabled={working} onClick={() => setSubstitutions(prev => ({ ...prev, [currentCellKey]: originalSubs[currentCellKey] }))}>
                          Undo Removal
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="ttv-empty-state">
                    Choose a class period from the schedule to continue.
                  </div>
                )}
              </div>
            </div>

            <div className="ttv-panel">
              <div className="ttv-panel-head">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <h6 className="mb-1 fw-bold">Choose Substitute</h6>
                    <div className="small text-muted">Smart match • subject/class fit • workload</div>
                  </div>
                  {selectedDay && selectedPeriod != null && (
                    <span className="ttv-badge-soft ttv-badge-green" aria-label={recommendationsLoading ? 'Loading available teachers' : `${availableTeachersWithWorkload.length} available teachers`}>
                      {recommendationsLoading ? '…' : availableTeachersWithWorkload.length}
                    </span>
                  )}
                </div>
              </div>

              <div className="ttv-panel-body">
                {recommendationsLoading && (
                  <div role="status" aria-live="polite" aria-busy="true" className="mb-3">
                    <div className="d-flex align-items-center gap-2 rounded border p-3 mb-2" style={{ background: '#fff8f8', borderColor: '#edd4d4' }}>
                      <span className="spinner-border spinner-border-sm text-danger" aria-hidden="true" />
                      <div>
                        <div className="fw-semibold">Finding available teachers…</div>
                        <div className="small text-muted">Checking timetable conflicts, subject match and workload.</div>
                      </div>
                    </div>
                    {[1, 2, 3].map((item) => (
                      <div className="rounded border p-3 mb-2 placeholder-glow" key={`teacher-loading-${item}`} aria-hidden="true">
                        <span className="placeholder col-6 mb-2" style={{ display: 'block' }} />
                        <span className="placeholder col-10" style={{ display: 'block' }} />
                      </div>
                    ))}
                  </div>
                )}
                {!recommendationsLoading && recommendationError && <div className="alert alert-warning" role="alert">{recommendationError} <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => setPolicyVersion(v => v + 1)}>Retry</button></div>}
                {!recommendationsLoading && excludedTeachers.length > 0 && <details className="mb-3"><summary>Why {excludedTeachers.length} teachers are excluded</summary>{excludedTeachers.map(t => <div key={t.id} className="small">{t.name}: {t.reason}</div>)}</details>}
                {!recommendationsLoading && selectedDay && selectedPeriod != null && availableTeachersWithWorkload.length > 0 && (
                  <>
                    <button type="button" className="btn btn-primary w-100 mb-2" onClick={useRecommendedTeacher}>
                      <i className="bi bi-stars me-2"></i>Use Smart Pick: {recommendedTeacher?.name}
                    </button>
                    <input
                      type="search"
                      className="form-control mb-3"
                      placeholder="Search available teacher"
                      value={availableTeacherSearch}
                      onChange={(e) => setAvailableTeacherSearch(e.target.value)}
                    />
                  </>
                )}
                {!recommendationsLoading && <div className="ttv-custom-scrollbar" style={{ maxHeight: 390, overflowY: 'auto' }}>
                {selectedDay && selectedPeriod != null ? (
                  filteredAvailableTeachers.length ? (
                    <div className="d-flex flex-column gap-2">
                      {filteredAvailableTeachers.map((t) => {
                        const isSelectedSame =
                          currentCellSubstitution && getSubTeacherId(currentCellSubstitution) === t.id;

                        return (
                          <button
                            type="button"
                            key={t.id}
                            className={`ttv-teacher-card ${isSelectedSame ? 'active' : ''}`}
                            disabled={isSelectedSame || working || recommendationsLoading}
                            onClick={() => handleTeacherSubstitution(t)}
                            title={`Weekly: ${t.weeklyWorkload ?? 0} | ${prettyDay(selectedDay)}: ${t.dayWorkload ?? 0}`}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div className="d-flex align-items-center gap-2">
                                <div className="fw-bold text-dark text-truncate">{t.name}</div>
                                {recommendedTeacher?.id === t.id && (
                                  <span className="ttv-recommended">Recommended</span>
                                )}
                              </div>
                              <div className="small text-muted">{t.smartReason || 'Available for this period'}</div>
                            </div>
                            <div className="text-end flex-shrink-0">
                              <span className="ttv-badge-soft ttv-badge-orange">Score {t.smartScore ?? '—'}/100</span>
                              <div className="mt-1">
                                <span className="ttv-badge-soft ttv-badge-blue">Week {t.weeklyWorkload ?? 0}</span>
                              </div>
                              <div className="mt-1">
                                <span className="ttv-badge-soft ttv-badge-gray">Today {t.dayWorkload ?? 0}</span>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="ttv-empty-state">
                      No teachers available for {prettyDay(selectedDay)}, {selectedPeriodObj?.name || `period ${selectedPeriod}`}.
                    </div>
                  )
                ) : (
                  <div className="ttv-empty-state">
                    Choose a class period first. Available teachers will appear here.
                  </div>
                )}
                </div>}
              </div>
            </div>
          </div>
        </div>

        <div className="ttv-panel mt-3 p-3">
          {assignmentLoadError && <div className="alert alert-danger" role="alert">{assignmentLoadError} <button type="button" className="btn btn-sm btn-outline-dark" onClick={() => setAssignmentLoadVersion(v => v + 1)}>Retry loading assignments</button></div>}
          <div className="d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-outline-primary" disabled={working || substitutionsLoading || Boolean(assignmentLoadError) || !selectedTeacher} onClick={suggestAll}>{working ? 'Working…' : 'Suggest all affected periods'}</button>
            <button type="button" className="btn btn-outline-secondary" onClick={loadHistory}>Assignment history</button>
          </div>
          <p className="small text-muted mt-2">Suggestions fill unassigned periods for this date. Review the draft before saving. Scores rank suitability; they are not percentages.</p>
          {unresolved.map((row, i) => <div key={i} className="alert alert-warning py-2">Period {row.periodId}: {row.reason}</div>)}
          <details><summary>Workload and fairness rules</summary>
            {policy ? <><div className="row mt-2">{Object.entries(POLICY_LABELS).map(([key, label]) => <label key={key} className="col-md-4 mb-2">{label}<input type="number" className="form-control" min={key === 'minFreePeriods' ? 0 : 1} max={key === 'fairnessDays' ? 90 : 30} value={policy[key]} onChange={e => setPolicy(prev => ({ ...prev, [key]: e.target.value }))} /></label>)}</div><button type="button" className="btn btn-outline-primary" disabled={working} onClick={savePolicy}>Save rules</button></> : <p>Rules have not loaded. Use Retry above.</p>}
          </details>
          {history && <div className="table-responsive mt-3"><div className="d-flex justify-content-between"><strong>Latest 100 changes</strong><button className="btn btn-sm btn-link" onClick={() => setHistory(null)}>Close</button></div><table className="table table-sm"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Assignment</th><th>Notification</th></tr></thead><tbody>{history.map(row => <tr key={row.id}><td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.actorName}</td><td>{row.action}</td><td>{(row.after || row.before)?.date || 'Rules'}{(row.after || row.before)?.periodId ? ` · Period ${(row.after || row.before).periodId}` : ''}{row.before?.teacherId ? ` · Teacher ${row.before.teacherId}` : ''}{row.after?.teacherId ? ` → ${row.after.teacherId}` : ''}</td><td>{Array.isArray(row.delivery) ? row.delivery.map(d => `${d.userId}: ${d.status}`).join(', ') : row.delivery?.status || (['acknowledged', 'policy_changed'].includes(row.action) ? '—' : 'Pending')}</td></tr>)}</tbody></table></div>}
        </div>

        <div className="ttv-actions-bar mt-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <div className="fw-bold text-dark">
                {hasPendingChanges ? 'You have pending substitution changes.' : 'All substitution changes are saved.'}
              </div>
              <div className="small text-muted">
                Current cell: {selectedDay && selectedPeriod != null ? `${prettyDay(selectedDay)} • ${selectedPeriodObj?.name || `Period ${selectedPeriod}`}` : 'Not selected'}
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline-secondary" disabled={working || !hasPendingChanges} onClick={() => { setSubstitutions({ ...originalSubs }); setUnresolved([]); }}>Discard draft</button>
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => {
                  setSelectedDay(null);
                  setSelectedPeriod(null);
                  setSelectedClassKey(null);
                }}
                disabled={!selectedDay && selectedPeriod == null}
              >
                Clear Selection
              </button>
              <button
                className="btn btn-success"
                onClick={handleSubmitSubstitutions}
                disabled={working || substitutionsLoading || Boolean(assignmentLoadError) || !currentCellKey || (!substitutions[currentCellKey] && !currentCellPendingRemoval)}
                title={
                  !currentCellKey
                    ? 'Select a cell first'
                    : currentCellPendingRemoval
                    ? 'Save cancellation of this assignment'
                    : !substitutions[currentCellKey]
                    ? 'Pick a substitute teacher'
                    : 'Save this class substitution'
                }
              >
                {currentCellPendingRemoval ? 'Save Removal' : 'Save Current Cell'}
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSubmitAllSubstitutions}
                disabled={working || substitutionsLoading || Boolean(assignmentLoadError) || !hasPendingChanges}
              >
                Save All Changes
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// EDUBRIDGE_PERIOD_ARRANGEMENT_V1
export default TeacherTimetableView;
