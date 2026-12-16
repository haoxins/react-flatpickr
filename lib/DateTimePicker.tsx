import {createElement, forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import flatpickrModule from 'flatpickr';
import {
  HOOKS,
  PROP_HOOKS,
  delegateFunctions,
  diffOptions,
  getHandlers,
  getSelectionText,
  getValidity,
  hasDates,
  hasText,
  isDelegated,
  isEqual,
  isOptionAttribute,
  isSelected,
  toArray,
  withoutHooks
} from './options';
import type {DateTimePickerHandle, DateTimePickerProps, InputProps, OptionsType} from './types';

type Instance = flatpickrModule.Instance;
type Hook = flatpickrModule.Options.Hook;
type DateValue = flatpickrModule.Options.DateOption | flatpickrModule.Options.DateOption[];

// flatpickr is published as a UMD bundle. Depending on how the consumer's bundler treats it, the
// factory is either the module itself or its `default` export.
const flatpickr: typeof flatpickrModule =
  (flatpickrModule as unknown as {default?: typeof flatpickrModule})?.default ?? flatpickrModule;

// flatpickr writes the text of the input, so it is synced before the browser paints. On the server
// there is nothing to sync, and `useLayoutEffect` warns there before React 19.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Props that configure the component rather than the rendered input. */
const COMPONENT_PROPS: readonly string[] = [
  'children',
  'defaultValue',
  'onCreate',
  'onDestroy',
  'options',
  'ref',
  'render',
  'value',
  ...PROP_HOOKS
];

const getInputProps = (props: DateTimePickerProps): InputProps => {
  const inputProps: Record<string, unknown> = {...props};
  COMPONENT_PROPS.forEach((name) => delete inputProps[name]);
  return inputProps;
};

/** The data attributes that flatpickr reads options from. */
const getOptionAttributes = (props: DateTimePickerProps): Record<string, unknown> => {
  const attributes: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props)) {
    if (isOptionAttribute(name)) attributes[name] = value;
  }
  return attributes;
};

const getClassNames = (className: string | undefined): string[] => (className ?? '').split(/\s+/).filter(Boolean);

/**
 * Restores what flatpickr set up on the input and React may have overwritten, and passes the
 * attributes flatpickr copied to the inputs it generated (the alternate input, and the native
 * picker on mobile) on to them again.
 */
const syncInputs = (instance: Instance, previous: DateTimePickerProps, next: DateTimePickerProps) => {
  const {input, altInput, mobileInput} = instance;
  input.classList.add('flatpickr-input');
  if (instance.isOpen) instance._input.classList.add('active');

  // flatpickr hides the input when it generates one to show in its place. React 19 sets `type` back
  // on every render, and the text of a hidden input is its `value` attribute, which React sets back
  // to `defaultValue`.
  if (altInput || mobileInput) {
    if (input.type !== 'hidden') input.type = 'hidden';
    const text = getSelectionText(instance);
    if (input.value !== text) input.value = text;
  }

  // An explicit `altInputClass` replaces the class names of the input rather than adding to them.
  const classNameTargets = [next.options?.altInputClass ? undefined : altInput, mobileInput];
  const removed = getClassNames(previous.className);
  const added = getClassNames(next.className);

  [altInput, mobileInput].forEach((generated) => {
    if (!generated) return;
    generated.placeholder = input.placeholder;
    generated.disabled = input.disabled;
    generated.required = input.required;
    generated.tabIndex = input.tabIndex;

    if (previous.className !== next.className && classNameTargets.includes(generated)) {
      generated.classList.remove(...removed);
      generated.classList.add(...added);
    }
  });
};

// createElement rather than JSX: the JSX runtime cannot be imported from native ES modules in
// React 16 and 17.
export const DateTimePicker = forwardRef<DateTimePickerHandle | undefined, DateTimePickerProps>((props, ref) => {
  const {defaultValue, value, options, children, render} = props;

  const nodeRef = useRef<HTMLElement | null>(null);
  const instanceRef = useRef<Instance | undefined>(undefined);
  // The props of the last committed render. Hooks and function options read from here, so flatpickr
  // always calls the current ones without having to be told that they changed.
  const propsRef = useRef(props);
  // The selection of a destroyed instance, handed to its replacement.
  const selectionRef = useRef<Date[] | undefined>(undefined);
  // Set while a render is being applied to the instance: the text of the input before that, and
  // whether flatpickr reported a value update meanwhile.
  const reconcilingRef = useRef<{text: string; updated: boolean} | null>(null);
  // The delegate this component gave flatpickr for `onValueUpdate`, to report a held update with.
  const reportValueUpdateRef = useRef<Hook | undefined>(undefined);
  // Whether the days of a closed calendar are out of date and need redrawing when it opens.
  const staleDaysRef = useRef(false);
  // Which dates of the controlled value the rules allowed when it was last looked at.
  const validityRef = useRef('');

  useImperativeHandle(
    ref,
    () => ({
      get flatpickr() {
        return instanceRef.current;
      }
    }),
    []
  );

  /** Makes option values safe to hand to flatpickr once, see `delegateFunctions`. */
  const delegate = useCallback((options: Record<string, unknown>) => {
    const result: Record<string, unknown> = {};
    for (const [key, option] of Object.entries(options)) {
      result[key] = isDelegated(key)
        ? delegateFunctions(option, () => (propsRef.current.options as Record<string, unknown> | undefined)?.[key])
        : option;
    }
    return result;
  }, []);

  const destroy = useCallback(() => {
    const instance = instanceRef.current;
    if (!instance) return;

    propsRef.current.onDestroy?.(instance);
    selectionRef.current = [...instance.selectedDates];
    staleDaysRef.current = false;
    instance.destroy();
    instanceRef.current = undefined;
  }, []);

  const create = useCallback(() => {
    const node = nodeRef.current;
    if (!node) return;

    const {options, value, onCreate} = propsRef.current;
    const config = delegate(withoutHooks(options));

    HOOKS.forEach((hook) => {
      config[hook] = function (this: Instance, ...[selectedDates, dateStr, ...args]: Parameters<Hook>) {
        // Applying options always makes flatpickr report a value update, even when the text is
        // what it was, or is about to be put back by the value. Those are held back, and one is
        // reported afterwards if the text did change. Passing each on would also let an
        // `onValueUpdate` that sets state loop.
        if (hook === 'onValueUpdate' && reconcilingRef.current) {
          reconcilingRef.current.updated = true;
          return;
        }

        if (hook === 'onOpen' && staleDaysRef.current) {
          staleDaysRef.current = false;
          this.redraw();
        }

        // Without handlers of its own, the picker falls back to the ones set for all pickers with
        // `flatpickr.setDefaults`, which the delegate would otherwise hide.
        const own = getHandlers(propsRef.current, hook);
        const inherited = (flatpickr.defaultConfig as Record<string, Hook | Hook[] | undefined>)[hook];
        const handlers = own ?? toArray(inherited);
        if (hook === 'onClose' && !own?.length) nodeRef.current?.blur?.();
        if (handlers.length === 0) return;

        // flatpickr changes the time of a selected date by mutating it. Handlers get copies, so a
        // date they keep (in React state, say) is a new value for every change. `selectedDates` is
        // not set yet while the config is being parsed.
        const dates = selectedDates?.map((date) => new Date(date.getTime()));
        handlers.forEach((handler) => handler.call(this, dates, dateStr, ...args));
      };
    });

    // A controlled value, or the selection of the instance this one replaces, goes in as
    // `defaultDate`. That overrides the option of that name, and stops flatpickr from parsing
    // whatever text is in the input, which may have been formatted by the previous instance.
    // The mode as flatpickr will work it out: from the options, a data attribute or the defaults.
    const mode = options?.mode ?? node.dataset.mode ?? flatpickr.defaultConfig.mode;
    const isMultiple = mode === 'multiple' || mode === 'range';
    const previousSelection = isMultiple ? selectionRef.current : selectionRef.current?.slice(0, 1);
    const initialDate = value === undefined ? previousSelection : value;
    if (typeof initialDate === 'string' && initialDate !== '') {
      // Left as it is: a string can hold a range or several dates, which flatpickr splits by mode.
      config.defaultDate = initialDate;
    } else if (initialDate !== undefined) {
      // flatpickr ignores a `defaultDate` that is falsy, which the timestamp 0 is.
      const dates = toArray(hasDates(initialDate) ? initialDate : []);
      config.defaultDate = dates.map((date) => (typeof date === 'number' ? new Date(date) : date));
    }

    reportValueUpdateRef.current = config.onValueUpdate as Hook;
    const instance = flatpickr(node, config as OptionsType);
    instanceRef.current = instance;

    // An empty value wins over text that is already in the input.
    if (value !== undefined && !hasDates(value) && !isSelected(instance, value)) instance.clear(false);

    validityRef.current = getValidity(instance, value);
    onCreate?.(instance);
  }, [delegate]);

  // Runs after every render, like `componentDidUpdate`: it creates the instance on mount and
  // afterwards applies whatever changed in the props to it.
  useIsomorphicLayoutEffect(() => {
    const previous = propsRef.current;
    propsRef.current = props;

    const instance = instanceRef.current;
    if (!instance) {
      create();
      return;
    }

    const diff = diffOptions(previous.options, props.options);
    const node = nodeRef.current;
    const optionsChanged = !diff.recreate && Object.keys(diff.changes).length > 0;
    if (
      diff.recreate ||
      // The node, or with `wrap` the input inside it, is not the one flatpickr is attached to.
      instance.element !== node ||
      !node.contains(instance.input) ||
      // flatpickr reads options from data attributes too, but only when it is created.
      !isEqual(getOptionAttributes(previous), getOptionAttributes(props)) ||
      // The native picker shown on mobile only gets its limits when it is created.
      (optionsChanged && instance.isMobile)
    ) {
      destroy();
      create();
      return;
    }

    syncInputs(instance, previous, props);

    // Whether a new `formatDate` rewrote the text. Comparing texts cannot tell for an input that
    // flatpickr has hidden, which was just rewritten above.
    let reformatted = false;
    const reconciling = {text: instance.input.value, updated: false};
    reconcilingRef.current = reconciling;
    try {
      // Options go first: the value may only be valid with them, e.g. a new `minDate`.
      if (optionsChanged) instance.set(delegate(diff.changes) as OptionsType);

      // A new rule function or day decorator only shows once the days are drawn again. `set` has just
      // done that; otherwise do it now if they are on screen, or else when the calendar opens.
      const dayHandlersChanged = !isEqual(getHandlers(previous, 'onDayCreate'), getHandlers(props, 'onDayCreate'));
      if ((diff.redraw || dayHandlersChanged) && !optionsChanged) {
        if (instance.isOpen || instance.config.inline) instance.redraw();
        else staleDaysRef.current = true;
      }

      // A replaced `formatDate` is picked up the next time flatpickr writes the text. Write it now if
      // the new function formats the selection differently, and only then: with an inline function
      // this runs on every render, and must not overwrite what is being typed.
      const formatBefore = previous.options?.formatDate;
      const formatNow = props.options?.formatDate;
      if (formatBefore && formatNow && formatBefore !== formatNow) {
        // Only with the formats flatpickr itself asks for: a formatter need not know the others.
        const {dateFormat, altFormat} = instance.config;
        const formats = instance.altInput ? [dateFormat, altFormat] : [dateFormat];
        const differs = formats.some(
          (format) => getSelectionText(instance, format, formatBefore) !== getSelectionText(instance, format, formatNow)
        );
        if (differs) {
          instance.updateValue();
          reformatted = true;
        }
      }

      // The value is applied when it changes, not on every render: flatpickr reports a change before
      // the parent has stored it, and in range mode after the first of the two dates. It is applied
      // again when the rules for what can be selected change, as it may have become valid or invalid.
      // A replaced rule function counts as such a change only if it decides differently about the
      // value: an inline one is new on every render.
      const {value} = props;
      const valueChanged = !isEqual(previous.value, value);
      // Text is a different date in another format, so it is read again. A `Date` is not.
      const reparse = diff.parsingChanged && hasText(value);
      const rulesTouched = valueChanged || reparse || diff.rulesChanged || diff.ruleFunctionsChanged;
      const validity = value !== undefined && rulesTouched ? getValidity(instance, value) : validityRef.current;
      const validityChanged = !valueChanged && validity !== validityRef.current;
      validityRef.current = validity;

      if (
        value !== undefined &&
        (diff.rulesChanged || reparse || validityChanged || (valueChanged && !isSelected(instance, value)))
      ) {
        instance.setDate(value as DateValue, false);
      }
    } finally {
      reconcilingRef.current = null;
    }

    if (reconciling.updated && (reformatted || instance.input.value !== reconciling.text)) {
      // Only to the handlers of this component: flatpickr has already called those of plugins.
      reportValueUpdateRef.current?.call(instance, instance.selectedDates, instance.input.value, instance);
    }
  });

  useIsomorphicLayoutEffect(() => destroy, [destroy]);

  const setNode = useCallback((node: HTMLElement | null) => {
    nodeRef.current = node;
  }, []);

  const inputProps = getInputProps(props);

  if (render) return render({...inputProps, defaultValue, value}, setNode);

  if (options?.wrap) return createElement('div', {className: 'flatpickr', ref: setNode}, children);

  // The input is left uncontrolled on purpose: flatpickr owns its text.
  return createElement('input', {...inputProps, defaultValue, ref: setNode});
});

DateTimePicker.displayName = 'DateTimePicker';
