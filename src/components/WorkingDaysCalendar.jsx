import React, { useId, useState } from 'react';
import './WorkingDaysCalendar.css';

const status = day => ({ H: 'Holiday', WO: 'Weekly off', PO: 'Preparatory off' }[day.code] || 'Working');
const tone = day => ({ H: 'holiday', WO: 'weekly-off', PO: 'preparatory-off' }[day.code] || 'working');
const monthLabel = month => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function WorkingDaysCalendar({ row, month, onMonthChange }) {
  const titleId = useId();
  const [selectedDate, setSelectedDate] = useState('');
  const months = row.months.map(item => item.month);
  const currentMonth = months.includes(month) ? month : months[0];
  if (!currentMonth) return null;
  const index = months.indexOf(currentMonth);
  const first = new Date(`${currentMonth}-01T00:00:00Z`);
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const byDate = new Map(row.days.filter(day => day.date.startsWith(currentMonth)).map(day => [day.date, day]));
  const selected = byDate.get(selectedDate);
  const summary = row.months[index];
  const changeMonth = next => { setSelectedDate(''); onMonthChange(next); };
  const cells = Array.from({ length: Math.ceil((first.getUTCDay() + length) / 7) * 7 }, (_, cell) => {
    const number = cell - first.getUTCDay() + 1;
    if (number < 1 || number > length) return <div className="wd-calendar-blank" key={`blank-${cell}`} aria-hidden="true" />;
    const date = `${currentMonth}-${String(number).padStart(2, '0')}`;
    const day = byDate.get(date);
    return <button type="button" key={date} disabled={!day}
      className={`wd-calendar-day ${day ? `wd-${tone(day)}` : 'wd-outside'} ${selectedDate === date ? 'wd-selected' : ''}`}
      aria-label={`${date}${day ? `, ${day.weekday}, ${status(day)}${day.description ? `, ${day.description}` : ''}${day.notes.length ? ', needs review' : ''}` : ', outside report period'}`}
      aria-pressed={selectedDate === date}
      onClick={() => setSelectedDate(date)}>
      <span className="wd-calendar-day-number">{number}{!!day?.notes.length && <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />}</span>
      <span className="wd-calendar-day-status">{day ? status(day) : 'Outside period'}</span>
      {day?.description && day.description.toLowerCase() !== status(day).toLowerCase() && <span className="wd-calendar-reason">{day.description}</span>}
      {!!day?.events.length && <span className="wd-calendar-source">{[...new Set(day.events.map(event => event.source))].join(' · ')}</span>}
    </button>;
  });
  return <section className="wd-calendar mb-4" aria-labelledby={titleId}>
    <div className="wd-calendar-toolbar">
      <div><h5 id={titleId}>Monthly calendar</h5><small>{row.class_name} / {row.section_name} · Click a date for details</small></div>
      <div className="wd-calendar-navigation">
        <button type="button" className="btn btn-outline-secondary" aria-label="Previous calendar month" disabled={index === 0} onClick={() => changeMonth(months[index - 1])}><i className="bi bi-chevron-left" aria-hidden="true" /></button>
        <select className="form-select" aria-label="Calendar month" value={currentMonth} onChange={event => changeMonth(event.target.value)}>{months.map(item => <option key={item} value={item}>{monthLabel(item)}</option>)}</select>
        <button type="button" className="btn btn-outline-secondary" aria-label="Next calendar month" disabled={index === months.length - 1} onClick={() => changeMonth(months[index + 1])}><i className="bi bi-chevron-right" aria-hidden="true" /></button>
      </div>
    </div>
    <div className="wd-calendar-legend" aria-label="Calendar legend">
      {[['working', 'Working'], ['weekly-off', 'Weekly off'], ['holiday', 'Holiday'], ['preparatory-off', 'Preparatory off']].map(([key, label]) => <span key={key}><i className={`wd-${key}`} aria-hidden="true" />{label}</span>)}
      <span><i className="bi bi-exclamation-triangle-fill text-warning" aria-hidden="true" />Needs review</span>
    </div>
    <p className="small text-muted mb-2">{summary.working_days} working · {summary.non_working_days} non-working · {summary.holiday_days} holidays. Calendar shows every date in this month; dates outside the report period are disabled.</p>
    <div className="wd-calendar-grid" role="group" aria-label={monthLabel(currentMonth)}>
      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(name => <div key={name} className="wd-calendar-weekday" aria-hidden="true">{name}</div>)}
      {cells}
    </div>
    <div className="wd-calendar-detail" aria-live="polite">
      {selected ? <>
        <h6>{selected.date} · {selected.weekday} · {status(selected)}</h6>
        {selected.description && <p className="mb-2">{selected.description}</p>}
        {selected.weekly_off && selected.code !== 'WO' && <p className="small mb-2">Also Sunday weekly off; counted only once as non-working.</p>}
        <p className="small mb-2">Attendance records: {selected.marked_students} / {row.total_students} students</p>
        {selected.events.map((event, i) => <div key={i} className="wd-calendar-event">
          <strong>{event.source}</strong> · {event.reason}
          <div className="small">Original creator: {event.original_creator ? `${event.original_creator.name} (${event.original_creator.current_roles.join(', ') || 'Role unavailable'})` : 'Not recorded / unavailable'}{event.students !== null ? ` · ${event.students} student(s)` : ''}</div>
        </div>)}
        {!selected.events.length && <p className="small mb-2">{selected.weekly_off ? 'Automatic Sunday weekly-off rule.' : 'Default working-day rule.'}</p>}
        {selected.events.length > 0 && <p className="small text-muted mt-2 mb-0">Original creator may differ from the last editor. Roles shown are current roles.</p>}
        {selected.notes.map(note => <div className="alert alert-warning mt-2 mb-0" key={note}>{note}</div>)}
      </> : <span className="text-muted">Select a day to see its reason, source, original creator and review notes.</span>}
    </div>
  </section>;
}
