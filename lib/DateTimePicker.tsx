import {createElement, forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef} from 'react';
import flatpickrModule from 'flatpickr';
import {
  HOOKS,
  PROP_HOOKS,
  delegateFunctions,
  diffOptions,
  getHandlers,
  hasDates,
  isDelegated,
  isEqual,
  isSelected,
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

/**
 * Restores what flatpickr set up on the input and React may have overwritten or does not know of:
 * its class names, and the attributes it copied to the alternate input.
 */
const syncInput = (instance: Instance) => {
  const {input, altInput} = instance;
  input.classList.add('flatpickr-input');
  if (instance.isOpen) instance._input.classList.add('active');

  if (altInput) {
    altInput.placeholder = input.placeholder;
    altInput.disabled = input.disabled;
    altInput.required = input.required;
  }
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
  // The text of the input while options are being applied, to tell whether that changed it.
  const textBeforeSetRef = useRef<string | null>(null);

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
        // what it was. Passing that on would let an `onValueUpdate` that sets state loop.
        if (hook === 'onValueUpdate' && dateStr === textBeforeSetRef.current) return;

        const handlers = getHandlers(propsRef.current, hook);
        if (hook === 'onClose' && handlers.length === 0) nodeRef.current?.blur?.();
        if (handlers.length === 0) return;

        // flatpickr changes the time of a selected date by mutating it. Handlers get copies, so a
        // date they keep (in React state, say) is a new value for every change. `selectedDates` is
        // not set yet while the config is being parsed.
        const dates = selectedDates?.map((date) => new Date(date.getTime()));
        handlers.forEach((handler) => handler.call(this, dates, dateStr, ...args));
      };
    });

    // Passing the date as `defaultDate` stops flatpickr from parsing whatever text is in the input,
    // which may have been formatted by a previous instance.
    const isMultiple = options?.mode === 'multiple' || options?.mode === 'range';
    const previousSelection = isMultiple ? selectionRef.current : selectionRef.current?.slice(0, 1);
    const initialDate = value === undefined ? previousSelection : value;
    if (hasDates(initialDate)) config.defaultDate = initialDate;

    const instance = flatpickr(node, config as OptionsType);
    instanceRef.current = instance;

    // An empty value wins over text that is already in the input.
    if (value !== undefined && !hasDates(value) && !isSelected(instance, value)) instance.clear(false);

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
    if (diff.recreate || instance.element !== nodeRef.current) {
      destroy();
      create();
      return;
    }

    syncInput(instance);

    // Options go first: the value may only be valid with them, e.g. a new `minDate`.
    const optionsChanged = Object.keys(diff.changes).length > 0;
    if (optionsChanged) {
      textBeforeSetRef.current = instance.input.value;
      try {
        instance.set(delegate(diff.changes) as OptionsType);
      } finally {
        textBeforeSetRef.current = null;
      }
    }

    // The value is only applied when it changes, not on every render: flatpickr reports a change
    // before the parent has stored it, and in range mode after the first of the two dates.
    const {value} = props;
    const valueChanged = !isEqual(previous.value, value);
    if (value !== undefined && (valueChanged || optionsChanged) && !isSelected(instance, value)) {
      instance.setDate(value as DateValue, false);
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
