import type flatpickr from 'flatpickr';
import type {DateTimePickerProps, DateTimePickerValue, HookProps, OptionsType} from './types';

type Instance = flatpickr.Instance;
type Hook = flatpickr.Options.Hook;
type AnyFunction = (...args: unknown[]) => unknown;

/** Hooks accepted both as props and through `options`. */
export const PROP_HOOKS = [
  'onChange',
  'onOpen',
  'onClose',
  'onMonthChange',
  'onYearChange',
  'onReady',
  'onValueUpdate',
  'onDayCreate'
] as const satisfies readonly (keyof HookProps)[];

/** Hooks accepted through `options` only. */
const OPTION_HOOKS = ['onDaysBuilt', 'onDestroy', 'onKeyDown', 'onParseConfig', 'onPreCalendarPosition'] as const;

export const HOOKS: readonly string[] = [...PROP_HOOKS, ...OPTION_HOOKS];

/**
 * Options flatpickr only reads while it is being created, or cannot reliably update afterwards
 * across the versions this package supports. Changing one needs a new instance.
 */
const CREATE_ONLY_OPTIONS: readonly string[] = [
  'allowInput',
  'altInput',
  'altInputClass',
  'animate',
  'appendTo',
  'disableMobile',
  'enableSeconds',
  'enableTime',
  'hourIncrement',
  'inline',
  'locale',
  'minuteIncrement',
  'mode',
  'monthSelectorType',
  'nextArrow',
  'noCalendar',
  'prevArrow',
  'showMonths',
  'static',
  'time_24hr',
  'weekNumbers',
  'wrap'
];

/**
 * Options that are never synced after creation. Plugins cannot be compared or re-applied, and
 * `defaultDate` and `now` only matter while flatpickr sets itself up.
 */
const UNSYNCED_OPTIONS: readonly string[] = ['plugins', 'defaultDate', 'now'];

/** Options that decide how flatpickr reads the others, so they have to be applied first. */
const PARSING_OPTIONS: readonly string[] = ['dateFormat', 'altFormat'];

/** Options that decide which dates can be selected. */
const RULE_OPTIONS: readonly string[] = ['minDate', 'maxDate', 'enable', 'disable'];

/** Options whose functions decide what the days of the calendar look like. */
const DRAWING_OPTIONS: readonly string[] = ['enable', 'disable', 'getWeek'];

export const toArray = <T>(value: T | T[] | null | undefined): T[] => {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;

interface Comparison {
  /** Dates within the same span of this many milliseconds are equal. */
  dateResolution?: number;
  /** Any two functions are equal. For values whose functions are delegated, see `delegateFunctions`. */
  ignoreFunctions?: boolean;
}

/** Structural equality. Functions, DOM nodes and class instances compare by reference. */
export const isEqual = (a: unknown, b: unknown, comparison: Comparison = {}): boolean => {
  if (Object.is(a, b)) return true;
  if (typeof a === 'function' && typeof b === 'function') return comparison.ignoreFunctions === true;
  if (a instanceof Date && b instanceof Date) {
    const resolution = comparison.dateResolution ?? 1;
    return Object.is(Math.floor(a.getTime() / resolution), Math.floor(b.getTime() / resolution));
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isEqual(item, b[index], comparison));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length && keys.every((key) => key in b && isEqual(a[key], b[key], comparison))
    );
  }
  return false;
};

const childOf = (parent: unknown, key: string | number): unknown =>
  typeof parent === 'object' && parent !== null ? (parent as Record<string | number, unknown>)[key] : undefined;

/**
 * Replaces every function in an option value with a stand-in that calls whichever function is in
 * the same place in the latest options, as returned by `latest`. This way a function that is
 * created anew on every render, like an inline `disable` rule, is always current without having to
 * be handed to flatpickr again.
 */
export const delegateFunctions = (value: unknown, latest: () => unknown): unknown => {
  if (typeof value === 'function') {
    return function (this: unknown, ...args: unknown[]) {
      const current = latest();
      return (typeof current === 'function' ? current : value).apply(this, args);
    } satisfies AnyFunction;
  }
  if (Array.isArray(value)) {
    return value.map((item, index) => delegateFunctions(item, () => childOf(latest(), index)));
  }
  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      result[key] = delegateFunctions(value[key], () => childOf(latest(), key));
    }
    return result;
  }
  return value;
};

/**
 * The handlers the picker itself has for a hook: the ones from `options` first, then the ones passed
 * as props. `undefined` when it has none, not even an empty list, so that handlers set with
 * `flatpickr.setDefaults` apply.
 */
export const getHandlers = (props: DateTimePickerProps, hook: string): Hook[] | undefined => {
  const fromOptions = childOf(props.options, hook) as Hook | Hook[] | undefined;
  const fromProps = (PROP_HOOKS as readonly string[]).includes(hook) ? props[hook as keyof HookProps] : undefined;
  if (fromOptions === undefined && fromProps === undefined) return undefined;
  return [...toArray(fromOptions), ...toArray(fromProps)];
};

/**
 * The options to hand to flatpickr: without hooks, which are delegated, and without options set to
 * `undefined`, which flatpickr would take as a value rather than fall back to its default.
 */
export const withoutHooks = (options: OptionsType = {}): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && !HOOKS.includes(key)) result[key] = value;
  }
  return result;
};

/** Whether functions inside this option are delegated. Plugins have to reach flatpickr as they are. */
export const isDelegated = (option: string): boolean => option !== 'plugins';

type OptionsDiff =
  | {recreate: true}
  | {
      recreate: false;
      /** The options to update on the instance, in the order to apply them. */
      changes: Record<string, unknown>;
      /** Whether the changes affect which dates can be selected. */
      rulesChanged: boolean;
      /** Whether a function that decides what the days look like was replaced by another. */
      redraw: boolean;
    };

/**
 * Compares the options of two renders. Returns what to update on the live instance, or `recreate`
 * when the difference cannot be applied in place.
 */
export const diffOptions = (previous: OptionsType = {}, next: OptionsType = {}): OptionsDiff => {
  const before = withoutHooks(previous);
  const after = withoutHooks(next);
  // Dates are compared at the precision of flatpickr's time picker, so that an inline `new Date()`
  // is not a change. Functions are delegated, so a new one in the same place is not one either.
  const byReference: Comparison = {dateResolution: next.enableSeconds ? 1_000 : 60_000};
  const comparison: Comparison = {...byReference, ignoreFunctions: true};

  for (const key of Object.keys(before)) {
    if (!(key in after) && !UNSYNCED_OPTIONS.includes(key)) return {recreate: true};
  }

  const changed = Object.keys(after).filter(
    (key) => !UNSYNCED_OPTIONS.includes(key) && !isEqual(before[key], after[key], comparison)
  );
  if (changed.some((key) => CREATE_ONLY_OPTIONS.includes(key))) return {recreate: true};

  const changes: Record<string, unknown> = {};
  const parsingFirst = [...changed].sort(
    (a, b) => Number(PARSING_OPTIONS.includes(b)) - Number(PARSING_OPTIONS.includes(a))
  );
  for (const key of parsingFirst) changes[key] = after[key];

  return {
    recreate: false,
    changes,
    rulesChanged: changed.some((key) => RULE_OPTIONS.includes(key)),
    redraw: DRAWING_OPTIONS.some((key) => !changed.includes(key) && !isEqual(before[key], after[key], byReference))
  };
};

/** Whether `value` holds at least one date. */
export const hasDates = (value: DateTimePickerValue | undefined): value is NonNullable<DateTimePickerValue> =>
  value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);

/**
 * The text flatpickr shows for its current selection: in the input by default, or with another
 * `format` (e.g. `altFormat`) or another `formatDate` function.
 */
export const getSelectionText = (
  instance: Instance,
  format: string = instance.config.dateFormat,
  formatDate?: OptionsType['formatDate']
): string => {
  const {mode, enableTime, conjunction} = instance.config;
  const texts = instance.selectedDates.map((date) =>
    formatDate ? formatDate(date, format, instance.l10n) : instance.formatDate(date, format)
  );
  return texts
    .filter((text, index) => mode !== 'range' || enableTime || texts.indexOf(text) === index)
    .join(mode === 'range' ? instance.l10n.rangeSeparator : conjunction);
};

/**
 * Whether flatpickr already has `value` selected, so that setting it again can be skipped. This
 * looks at the selection rather than at the text of the input, which may be a draft the user is
 * typing or may have been written by React.
 */
export const isSelected = (instance: Instance, value: DateTimePickerValue): boolean => {
  if (!hasDates(value)) return instance.selectedDates.length === 0 && instance.input.value === '';
  if (typeof value === 'string') return value === getSelectionText(instance);

  const dates = toArray(value);
  return (
    dates.length === instance.selectedDates.length &&
    dates.every((date, index) => {
      const selected = instance.selectedDates[index];
      if (typeof date === 'string') return date === instance.formatDate(selected, instance.config.dateFormat);
      return new Date(date).getTime() === selected.getTime();
    })
  );
};
