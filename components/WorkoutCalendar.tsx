import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmtDate, todayISO, workoutsByDay, workoutWeekPages } from '../lib/calc';
import { DAYS_BY_JS_INDEX } from '../lib/constants';
import { LOCALES } from '../lib/i18n';
import { useT } from '../lib/i18n-context';
import type { WeekStartDay, Workout } from '../lib/types';

/** Matches the Nutrition calendar's arrows. */
const iconButton =
  'flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-900/5 hover:text-zinc-900 active:scale-90 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-white/10 dark:hover:text-zinc-100';

/**
 * The week strip on the Workout tab — the same shape as the Nutrition calendar, so both screens
 * answer "what did I do on this day?" the same way. A dot marks a day that was trained; swipe or
 * use the arrows for other weeks.
 */
export function WorkoutCalendar({
  workouts,
  weekStartDay,
  selected,
  onSelect,
  onStart,
}: {
  workouts: Workout[];
  weekStartDay: WeekStartDay;
  selected: string;
  onSelect: (day: string) => void;
  /** The action pill on the current week, where Nutrition has "Archive Week". */
  onStart: () => void;
}) {
  const { t, language } = useT();
  const [today] = useState(() => todayISO());
  const byDay = useMemo(() => workoutsByDay(workouts), [workouts]);
  const pages = useMemo(
    () => workoutWeekPages(workouts, weekStartDay, new Date(`${today}T12:00:00`)),
    [workouts, weekStartDay, today],
  );
  const lastPage = pages.length - 1;
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [page, setPage] = useState(() => Math.max(0, pages.findIndex((week) => week.includes(selected))));
  const [glide, setGlide] = useState(false);

  /*
   * Keep the selected day's week in view. This also runs when the workouts arrive: older weeks
   * are added in front, which would otherwise leave the strip scrolled to some week in the past.
   */
  const pageCount = useRef(0);
  useLayoutEffect(() => {
    if (pageCount.current === pages.length) return;
    pageCount.current = pages.length;
    const target = Math.max(0, pages.findIndex((week) => week.includes(selected)));
    const el = scrollerRef.current;
    if (el) el.scrollLeft = target * el.clientWidth;
    setPage(target);
    const id = window.setTimeout(() => setGlide(true), 60);
    return () => window.clearTimeout(id);
  }, [pages, selected]);

  /*
   * Scroll positions are pixels, and a reflow can leave a scroll-snap container on another page
   * — a rotated phone, a desktop window resize, or a mobile toolbar sliding away. Put the current
   * week back under the viewport whenever the viewport changes.
   */
  const pageRef = useRef(page);
  pageRef.current = page;
  useLayoutEffect(() => {
    const reanchor = () => {
      const el = scrollerRef.current;
      if (el?.clientWidth) el.scrollLeft = pageRef.current * el.clientWidth;
    };
    window.addEventListener('resize', reanchor);
    window.visualViewport?.addEventListener('resize', reanchor);
    return () => {
      window.removeEventListener('resize', reanchor);
      window.visualViewport?.removeEventListener('resize', reanchor);
    };
  }, []);

  const frame = useRef(0);
  function onScroll() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = scrollerRef.current;
      if (!el || !el.clientWidth) return;
      const next = Math.round(el.scrollLeft / el.clientWidth);
      if (next !== page) setPage(Math.max(0, Math.min(lastPage, next)));
    });
  }

  function goTo(target: number) {
    const el = scrollerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(lastPage, target));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setPage(clamped);
  }

  const week = pages[page] ?? [];
  const onCurrentWeek = page === lastPage;
  const heading = week.length
    ? new Date(`${week[0]}T12:00:00`).toLocaleDateString(LOCALES[language], { month: 'long', year: 'numeric' })
    : '';
  const arrow = (direction: -1 | 1) => (
    <button
      type="button"
      onClick={() => goTo(page + direction)}
      disabled={direction === -1 ? page === 0 : page === lastPage}
      aria-label={t(direction === -1 ? 'week.previous' : 'week.next')}
      className={iconButton}
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={direction === -1 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
      </svg>
    </button>
  );

  return (
    /* Same card, header and cells as the Nutrition calendar, so switching tabs doesn't shift it. */
    <div className="surface p-2">
      <div className="flex items-center gap-2 pb-2 pl-2 pr-1 pt-1">
        <h2
          key={heading}
          className="animate-fade-up min-w-0 flex-1 truncate text-base font-semibold tracking-tight first-letter:uppercase"
        >
          {heading}
        </h2>

        {onCurrentWeek ? (
          <button
            type="button"
            onClick={onStart}
            className="shrink-0 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-700 active:scale-[0.97] dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {t('workout.start')}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              goTo(lastPage);
              onSelect(today);
            }}
            className="shrink-0 rounded-full border border-zinc-300 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-900/5 active:scale-[0.97] dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-white/10"
          >
            {t('week.today')}
          </button>
        )}

        <div className="flex shrink-0 items-center">
          {arrow(-1)}
          {arrow(1)}
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="no-scrollbar -my-2 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain py-2"
      >
        {pages.map((days, p) => (
          <div key={days[0]} className="relative grid w-full shrink-0 snap-center grid-cols-7 gap-1">
            {days.includes(selected) && (
              <span
                aria-hidden
                className={`absolute inset-y-0 left-0 rounded-xl bg-gradient-to-b from-blue-500 to-violet-500 shadow-md shadow-blue-500/25 ${
                  glide ? 'transition-transform duration-500 ease-sheet' : ''
                }`}
                style={{
                  width: 'calc((100% - 1.5rem) / 7)',
                  transform: `translateX(calc(${days.indexOf(selected)} * (100% + 0.25rem)))`,
                }}
              />
            )}
            {days.map((day) => {
              const count = byDay.get(day)?.length ?? 0;
              const isSelected = day === selected;
              const isToday = day === today;
              const future = day > today;
              const weekday = DAYS_BY_JS_INDEX[new Date(`${day}T12:00:00`).getDay()];
              return (
                <button
                  key={day}
                  type="button"
                  tabIndex={p === page ? 0 : -1}
                  disabled={future}
                  onClick={() => onSelect(day)}
                  aria-pressed={p === page && isSelected}
                  aria-label={`${fmtDate(day)}${count ? ` · ${t('history.workoutCount', { count })}` : ''}`}
                  className={`relative z-10 flex flex-col items-center gap-1 rounded-xl py-2 transition-colors duration-300 ${
                    isSelected
                      ? 'text-white'
                      : `${future ? 'text-zinc-300 dark:text-zinc-700' : count ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-400 dark:text-zinc-600'} hover:bg-zinc-900/5 dark:hover:bg-white/5`
                  }`}
                >
                  <span className={`text-[11px] font-medium uppercase ${isSelected ? 'text-white/80' : ''}`}>
                    {t(`day.${weekday}`).slice(0, 2)}
                  </span>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                      isToday && !isSelected ? 'ring-2 ring-blue-500/60' : ''
                    }`}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {/* One dot, like the Nutrition calendar; the day panel says how many. */}
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 rounded-full ${count ? (isSelected ? 'bg-white' : 'bg-blue-500') : 'bg-transparent'}`}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
