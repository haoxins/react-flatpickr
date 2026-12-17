import type {ComponentPropsWithoutRef, ReactNode, Ref} from 'react';
import type flatpickr from 'flatpickr';

export type OptionsType = flatpickr.Options.Options;

/** A flatpickr hook, or a list of them. */
export type HookProp = flatpickr.Options.Hook | flatpickr.Options.Hook[];

export type Callback = (instance?: flatpickr.Instance | null) => void;

export interface DateTimePickerHandle {
  /** The underlying flatpickr instance. `undefined` until the component has mounted. */
  flatpickr?: flatpickr.Instance;
}

/** flatpickr hooks that can be passed as props, in addition to `options`. */
export interface HookProps {
  onChange?: HookProp;
  onOpen?: HookProp;
  onClose?: HookProp;
  onMonthChange?: HookProp;
  onYearChange?: HookProp;
  onReady?: HookProp;
  onValueUpdate?: HookProp;
  onDayCreate?: HookProp;
}

/** Props forwarded to the rendered input element. */
export type InputProps = Omit<
  ComponentPropsWithoutRef<'input'>,
  'children' | 'value' | 'defaultValue' | keyof HookProps
>;

export type DateTimePickerValue = flatpickr.Options.DateOption | flatpickr.Options.DateOption[] | null;

export interface DateTimePickerProps extends InputProps, HookProps {
  /** Initial text of the input, parsed by flatpickr. Use `value` to control the selection instead. */
  defaultValue?: string;
  /** The selected date(s). When set, flatpickr is kept in sync with it. */
  value?: DateTimePickerValue;
  /** flatpickr options. See https://flatpickr.js.org/options/ */
  options?: OptionsType;
  /** Called with the flatpickr instance right after it is created. */
  onCreate?: Callback;
  /** Called with the flatpickr instance right before it is destroyed. */
  onDestroy?: Callback;
  /** Gives access to the flatpickr instance, as `ref.current.flatpickr`. */
  ref?: Ref<DateTimePickerHandle | undefined>;
  /** Elements for flatpickr's `wrap` option. Only rendered when `options.wrap` is set. */
  children?: ReactNode;
  /**
   * Render a custom element. `props` holds the props meant for the input, plus `value` and
   * `defaultValue`. Attach `ref` to the node flatpickr should bind to.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- kept loose so the props can be spread onto any element
  render?: (props: any, ref: (node: HTMLElement | null) => void) => ReactNode;
}
