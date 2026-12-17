import {StrictMode, createRef, useState} from 'react';
import {jest, expect, describe, it, afterEach} from '@jest/globals';
import {act, fireEvent, render} from '@testing-library/react';
import type {Instance} from 'flatpickr/dist/types/instance';
import flatpickr from 'flatpickr';
import type {Plugin} from 'flatpickr/dist/types/options';
import DateTimePicker from '../lib';
import type {DateTimePickerHandle} from '../lib';

const instanceOf = (ref: {current: DateTimePickerHandle | null | undefined}): Instance => {
  const instance = ref.current?.flatpickr;
  if (!instance) throw new Error('flatpickr instance is not available');
  return instance;
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('hooks', () => {
  it('calls handlers from options first, then from props, and supports arrays', () => {
    const calls: string[] = [];
    const ref = createRef<DateTimePickerHandle>();
    render(
      <DateTimePicker
        ref={ref}
        options={{onChange: [() => calls.push('option 1'), () => calls.push('option 2')]}}
        onChange={[() => calls.push('prop 1'), () => calls.push('prop 2')]}
      />
    );

    act(() => instanceOf(ref).setDate('2020-01-01', true));

    expect(calls).toEqual(['option 1', 'option 2', 'prop 1', 'prop 2']);
  });

  it('passes flatpickr arguments to the handlers', () => {
    const onChange = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    render(<DateTimePicker ref={ref} onChange={onChange} />);

    act(() => instanceOf(ref).setDate('2020-01-01', true));

    expect(onChange).toHaveBeenCalledTimes(1);
    const [dates, dateStr, instance] = onChange.mock.calls[0] as [Date[], string, Instance];
    expect(dates).toHaveLength(1);
    expect(dateStr).toBe('2020-01-01');
    expect(instance).toBe(instanceOf(ref));
  });

  // https://github.com/haoxins/react-flatpickr/issues/263
  it('does not mutate the options object or accumulate handlers across renders', () => {
    const optionHandler = jest.fn();
    const propHandler = jest.fn();
    const options = {onChange: optionHandler};
    const ref = createRef<DateTimePickerHandle>();
    const element = <DateTimePicker ref={ref} options={options} onChange={propHandler} />;
    const {rerender} = render(element);

    rerender(element);
    rerender(<DateTimePicker ref={ref} options={options} onChange={propHandler} />);
    rerender(<DateTimePicker ref={ref} options={options} onChange={propHandler} />);

    expect(options).toEqual({onChange: optionHandler});
    expect(options.onChange).toBe(optionHandler);

    act(() => instanceOf(ref).setDate('2020-01-01', true));

    expect(optionHandler).toHaveBeenCalledTimes(1);
    expect(propHandler).toHaveBeenCalledTimes(1);
  });

  // https://github.com/haoxins/react-flatpickr/issues/258
  it('keeps handlers separate when pickers share an options object', () => {
    const sharedOptions = {enableTime: true};
    const onStartChange = jest.fn();
    const onEndChange = jest.fn();
    const start = createRef<DateTimePickerHandle>();
    const end = createRef<DateTimePickerHandle>();
    render(
      <>
        <DateTimePicker ref={start} options={sharedOptions} onChange={onStartChange} />
        <DateTimePicker ref={end} options={sharedOptions} onChange={onEndChange} />
      </>
    );

    act(() => instanceOf(start).setDate('2020-01-01 10:00', true));

    expect(onStartChange).toHaveBeenCalledTimes(1);
    expect(onEndChange).not.toHaveBeenCalled();
    expect(instanceOf(end).selectedDates).toHaveLength(0);
    expect(sharedOptions).toEqual({enableTime: true});
  });

  it('always calls the latest handler without recreating the instance', () => {
    const first = jest.fn();
    const second = jest.fn();
    const onCreate = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} onChange={first} onCreate={onCreate} />);
    const instance = instanceOf(ref);

    rerender(<DateTimePicker ref={ref} onChange={second} onCreate={onCreate} />);
    act(() => instanceOf(ref).setDate('2020-01-01', true));

    expect(instanceOf(ref)).toBe(instance);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('keeps hooks registered by plugins when handlers change', () => {
    const pluginOnChange = jest.fn();
    const plugin: Plugin = () => ({onChange: pluginOnChange});
    const plugins = [plugin];
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{plugins}} onChange={() => {}} />);

    rerender(<DateTimePicker ref={ref} options={{plugins}} onChange={() => {}} />);
    act(() => instanceOf(ref).setDate('2020-01-01', true));

    expect(pluginOnChange).toHaveBeenCalledTimes(1);
  });

  it('blurs the input on close unless an onClose handler is provided', () => {
    const {container, rerender} = render(<DateTimePicker />);
    const input = container.querySelector('input') as HTMLInputElement;
    const ref = createRef<DateTimePickerHandle>();
    rerender(<DateTimePicker ref={ref} />);

    input.focus();
    act(() => instanceOf(ref).open());
    expect(document.activeElement).toBe(input);
    act(() => instanceOf(ref).close());
    expect(document.activeElement).not.toBe(input);

    const onClose = jest.fn();
    rerender(<DateTimePicker ref={ref} onClose={onClose} />);
    input.focus();
    act(() => instanceOf(ref).open());
    act(() => instanceOf(ref).close());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input);
  });
});

describe('instance lifecycle', () => {
  // https://github.com/haoxins/react-flatpickr/issues/261
  // https://github.com/haoxins/react-flatpickr/issues/259
  it('keeps the instance and the open calendar when re-rendered with inline options', () => {
    const onCreate = jest.fn();
    const onDestroy = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const plugin: Plugin = () => ({});

    function Controlled() {
      const [value, setValue] = useState<Date | undefined>(new Date(2020, 0, 1, 10, 0));
      return (
        <DateTimePicker
          ref={ref}
          value={value}
          onChange={([date]) => setValue(date)}
          onCreate={(instance) => onCreate(instance)}
          onDestroy={(instance) => onDestroy(instance)}
          options={{enableTime: true, dateFormat: 'Y-m-d H:i', plugins: [plugin]}}
        />
      );
    }

    render(<Controlled />);
    const instance = instanceOf(ref);
    act(() => instance.open());

    const day = Array.from(instance.days.querySelectorAll<HTMLElement>('.flatpickr-day')).find(
      (element) => element.textContent === '15' && !element.classList.contains('prevMonthDay')
    ) as HTMLElement;
    fireEvent.click(day);

    expect(instanceOf(ref)).toBe(instance);
    expect(instance.config).toBeDefined();
    expect(instance.isOpen).toBe(true);
    expect(instance.input.value).toBe('2020-01-15 10:00');
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onDestroy).not.toHaveBeenCalled();
  });

  it('applies changed options to the existing instance', () => {
    const onCreate = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} onCreate={onCreate} options={{minDate: '2020-01-01'}} />);
    const instance = instanceOf(ref);

    rerender(<DateTimePicker ref={ref} onCreate={onCreate} options={{minDate: '2021-06-01'}} />);

    expect(instanceOf(ref)).toBe(instance);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(instance.config.minDate?.getFullYear()).toBe(2021);
  });

  it('recreates the instance when an option that cannot be updated in place changes', () => {
    const onCreate = jest.fn();
    const onDestroy = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const props = {ref, onCreate, onDestroy};
    const {rerender} = render(<DateTimePicker {...props} options={{mode: 'single'}} />);
    const instance = instanceOf(ref);
    act(() => instance.setDate('2020-01-01'));

    rerender(<DateTimePicker {...props} options={{mode: 'range'}} />);

    expect(instanceOf(ref)).not.toBe(instance);
    expect(instanceOf(ref).config.mode).toBe('range');
    expect(onCreate).toHaveBeenCalledTimes(2);
    expect(onDestroy).toHaveBeenCalledTimes(1);
    // The selection of an uncontrolled picker survives the new instance.
    expect(instanceOf(ref).input.value).toBe('2020-01-01');
  });

  it('recreates the instance when an option is removed', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{minDate: '2020-01-01'}} />);
    const instance = instanceOf(ref);

    rerender(<DateTimePicker ref={ref} options={{}} />);

    expect(instanceOf(ref)).not.toBe(instance);
    expect(instanceOf(ref).config.minDate).toBeUndefined();
  });

  it('removes the calendar from the document on unmount', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {unmount} = render(<DateTimePicker ref={ref} />);
    expect(document.querySelectorAll('.flatpickr-calendar')).toHaveLength(1);

    unmount();

    expect(document.querySelectorAll('.flatpickr-calendar')).toHaveLength(0);
  });

  // https://github.com/haoxins/react-flatpickr/issues/224
  it('does not warn about invalid dates in StrictMode with a custom formatDate', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const formatter = new Intl.DateTimeFormat('en-US', {dateStyle: 'short'});
    const value = new Date(2024, 9, 21);

    const {container} = render(
      <StrictMode>
        <DateTimePicker
          value={value}
          options={{formatDate: (date) => formatter.format(date)}}
          render={(_, ref) => <input ref={ref} readOnly />}
        />
        <DateTimePicker value={value} options={{formatDate: (date) => formatter.format(date)}} />
      </StrictMode>
    );

    expect(warn).not.toHaveBeenCalled();
    container.querySelectorAll('input').forEach((input) => expect(input.value).toBe('10/21/24'));
    expect(document.querySelectorAll('.flatpickr-calendar')).toHaveLength(2);
  });

  it('keeps the value of an uncontrolled picker in StrictMode', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const formatter = new Intl.DateTimeFormat('en-US', {dateStyle: 'short'});

    const {container} = render(
      <StrictMode>
        <DateTimePicker defaultValue="2016-11-11" options={{formatDate: (date) => formatter.format(date)}} />
      </StrictMode>
    );

    expect(warn).not.toHaveBeenCalled();
    expect(container.querySelector('input')?.value).toBe('11/11/16');
  });
});

describe('options', () => {
  it('does not touch the instance when re-rendered with equal inline options', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (blocked: number) => (
      <DateTimePicker
        ref={ref}
        options={{
          disable: [(date) => date.getDay() === blocked, '2020-01-01'],
          formatDate: (date) => `${blocked}:${date.getFullYear()}`,
          locale: {firstDayOfWeek: 1},
          minDate: new Date(2019, 0, 1, 0, 0, 0, Math.random() * 999)
        }}
      />
    );
    const {rerender} = render(element(0));
    const instance = instanceOf(ref);
    const set = jest.spyOn(instance, 'set');
    act(() => instance.changeMonth(3));
    const month = instance.currentMonth;

    rerender(element(0));
    rerender(element(6));

    expect(set).not.toHaveBeenCalled();
    expect(instance.currentMonth).toBe(month);
    // Functions are looked up when flatpickr calls them, so the latest one runs.
    const [isDisabled] = instance.config.disable as [(date: Date) => boolean];
    expect(isDisabled(new Date(2020, 0, 4))).toBe(true); // a Saturday
    expect(isDisabled(new Date(2020, 0, 5))).toBe(false); // a Sunday
    expect(instance.formatDate(new Date(2020, 0, 1), 'Y-m-d')).toBe('6:2020');
  });

  it('applies a changed date option', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{minDate: new Date(2020, 0, 1, 10, 0)}} />);

    rerender(<DateTimePicker ref={ref} options={{minDate: new Date(2020, 0, 1, 10, 5)}} />);

    expect(instanceOf(ref).config.minDate?.getMinutes()).toBe(5);
  });

  it('only reports a value update for an option change that changes the text', () => {
    const onValueUpdate = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const props = {ref, onValueUpdate, value: new Date(2020, 0, 10)};
    const {container, rerender} = render(<DateTimePicker {...props} options={{maxDate: '2020-12-31'}} />);
    onValueUpdate.mockClear();

    rerender(<DateTimePicker {...props} options={{maxDate: '2021-12-31'}} />);
    expect(onValueUpdate).not.toHaveBeenCalled();

    rerender(<DateTimePicker {...props} options={{maxDate: '2021-12-31', dateFormat: 'd/m/Y'}} />);
    expect(container.querySelector('input')?.value).toBe('10/01/2020');
    expect(onValueUpdate).toHaveBeenCalledTimes(1);
  });

  it('applies the value again when an option change makes it valid', () => {
    const {container, rerender} = render(<DateTimePicker value="2020-01-10" options={{minDate: '2020-02-01'}} />);
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('');

    rerender(<DateTimePicker value="2020-01-10" options={{minDate: '2020-01-01'}} />);

    expect(input.value).toBe('2020-01-10');
  });

  it('keeps a single date when the mode changes from range to single', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{mode: 'range'}} />);
    act(() => instanceOf(ref).setDate(['2020-01-01', '2020-01-05']));

    rerender(<DateTimePicker ref={ref} options={{mode: 'single'}} />);

    expect(instanceOf(ref).selectedDates).toHaveLength(1);
    expect(instanceOf(ref).input.value).toBe('2020-01-01');
  });
});

describe('value', () => {
  it('accepts a Date', () => {
    const {container} = render(<DateTimePicker value={new Date(2020, 4, 17)} />);
    expect(container.querySelector('input')?.value).toBe('2020-05-17');
  });

  it('accepts an array of dates in range mode', () => {
    const {container} = render(
      <DateTimePicker value={[new Date(2020, 4, 17), new Date(2020, 4, 20)]} options={{mode: 'range'}} />
    );
    expect(container.querySelector('input')?.value).toBe('2020-05-17 to 2020-05-20');
  });

  it('follows the value prop', () => {
    const {container, rerender} = render(<DateTimePicker value="2020-01-01" />);
    const input = container.querySelector('input') as HTMLInputElement;

    rerender(<DateTimePicker value="2021-02-03" />);
    expect(input.value).toBe('2021-02-03');

    rerender(<DateTimePicker value={null} />);
    expect(input.value).toBe('');
  });

  it('reports a value that cannot be parsed only once', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    render(<DateTimePicker value="not a date" />);

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not fire onChange when the value prop changes', () => {
    const onChange = jest.fn();
    const {rerender} = render(<DateTimePicker value="2020-01-01" onChange={onChange} />);

    rerender(<DateTimePicker value="2021-02-03" onChange={onChange} />);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not reset the calendar view on unrelated re-renders', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} value={new Date(2020, 0, 1)} className="a" />);
    const instance = instanceOf(ref);
    act(() => instance.changeMonth(3));
    expect(instance.currentMonth).toBe(3);

    rerender(<DateTimePicker ref={ref} value={new Date(2020, 0, 1)} className="b" />);

    expect(instanceOf(ref).currentMonth).toBe(3);
  });

  it('reports a changed time as a new Date, so that it can be used as state', () => {
    jest.useFakeTimers();
    const ref = createRef<DateTimePickerHandle>();

    function Controlled() {
      const [value, setValue] = useState(new Date(2020, 0, 1, 10, 25));
      return (
        <>
          <DateTimePicker ref={ref} value={value} onChange={([date]) => setValue(date)} options={{enableTime: true}} />
          <output>{value.getMinutes()}</output>
        </>
      );
    }

    try {
      const {container} = render(<Controlled />);
      const instance = instanceOf(ref);
      const minutes = instance.minuteElement as HTMLInputElement;

      // flatpickr applies an edited time by mutating the selected Date and reports it after a delay.
      for (const minute of ['45', '50']) {
        minutes.value = minute;
        fireEvent.blur(minutes);
        act(() => {
          jest.runOnlyPendingTimers();
        });

        expect(instance.input.value).toBe(`2020-01-01 10:${minute}`);
        expect(container.querySelector('output')?.textContent).toBe(minute);
      }
    } finally {
      jest.useRealTimers();
    }
  });

  // https://github.com/haoxins/react-flatpickr/issues/264
  it('only reports manual input once flatpickr has committed it', () => {
    const onChange = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const {container} = render(
      <DateTimePicker
        ref={ref}
        value="2026-09-14 12:00"
        onChange={onChange}
        options={{allowInput: true, enableTime: true, dateFormat: 'Y-m-d H:i'}}
      />
    );
    const input = container.querySelector('input') as HTMLInputElement;
    const instance = instanceOf(ref);

    input.focus();
    fireEvent.change(input, {target: {value: '2026-09-14 12:3'}});

    // A draft is not a change: nothing is reported and the draft is left alone.
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe('2026-09-14 12:3');

    fireEvent.keyDown(input, {key: 'Enter', keyCode: 13});

    expect(onChange).toHaveBeenCalledTimes(1);
    const [dates, dateStr] = onChange.mock.calls[0] as [Date[], string, Instance];
    expect(dateStr).toBe('2026-09-14 12:03');
    expect(instance.formatDate(dates[0], 'Y-m-d H:i')).toBe(dateStr);
    expect(instance.input.value).toBe(dateStr);
  });
});

describe('rendering', () => {
  it('does not pass component-only props to the input', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const {container} = render(
      <DateTimePicker
        className="custom"
        placeholder="Pick a date"
        value="2020-01-01"
        options={{enableTime: true}}
        onChange={() => {}}
        onCreate={() => {}}
        onDestroy={() => {}}
      />
    );
    const input = container.querySelector('input') as HTMLInputElement;

    expect(error).not.toHaveBeenCalled();
    expect(input.classList.contains('custom')).toBe(true);
    expect(input.placeholder).toBe('Pick a date');
    expect(input.hasAttribute('options')).toBe(false);
  });

  it('keeps the class names flatpickr adds when className changes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {container, rerender} = render(<DateTimePicker ref={ref} className="a" />);
    const input = container.querySelector('input') as HTMLInputElement;
    act(() => instanceOf(ref).open());

    rerender(<DateTimePicker ref={ref} className="b" />);

    expect(Array.from(input.classList).sort()).toEqual(['active', 'b', 'flatpickr-input']);
  });

  it('passes input props on to the alternate input', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{altInput: true}} placeholder="a" />);
    const altInput = instanceOf(ref).altInput as HTMLInputElement;

    rerender(<DateTimePicker ref={ref} options={{altInput: true}} placeholder="b" disabled required />);

    expect(instanceOf(ref).altInput).toBe(altInput);
    expect(altInput.placeholder).toBe('b');
    expect(altInput.disabled).toBe(true);
    expect(altInput.required).toBe(true);
  });

  it('lets the render prop spread its props onto an input', () => {
    const {container} = render(
      <DateTimePicker
        placeholder="Pick"
        render={({value, ...props}, ref) => <input {...props} data-v={value} ref={ref} />}
      />
    );

    expect(container.querySelector('input')?.placeholder).toBe('Pick');
  });

  it('supports the wrap option', () => {
    const onChange = jest.fn();
    const ref = createRef<DateTimePickerHandle>();
    const {container} = render(
      <DateTimePicker ref={ref} value="2020-01-01" options={{wrap: true}} onChange={onChange}>
        <input type="text" data-input />
        <button type="button" data-clear>
          Clear
        </button>
      </DateTimePicker>
    );
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('2020-01-01');
    expect(instanceOf(ref).element).toBe(container.querySelector('.flatpickr'));

    fireEvent.click(container.querySelector('button') as HTMLButtonElement);

    expect(input.value).toBe('');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  // https://github.com/haoxins/react-flatpickr/issues/256
  it('exposes the flatpickr instance through the ref', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {unmount} = render(<DateTimePicker ref={ref} />);

    expect(typeof instanceOf(ref).setDate).toBe('function');

    unmount();
    expect(ref.current).toBeNull();
  });
});

// Scenarios raised in review of https://github.com/haoxins/react-flatpickr/pull/267
describe('review', () => {
  const withMobileUserAgent = (run: () => void) => {
    const userAgent = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent');
    Object.defineProperty(window.navigator, 'userAgent', {value: 'iPhone', configurable: true});
    try {
      run();
    } finally {
      if (userAgent) Object.defineProperty(window.navigator, 'userAgent', userAgent);
      else delete (window.navigator as {userAgent?: string}).userAgent;
    }
  };

  it('runs hooks set with flatpickr.setDefaults unless the picker has its own', () => {
    const inherited = jest.fn();
    const own = jest.fn();
    const defaults = flatpickr.defaultConfig;
    flatpickr.setDefaults({onChange: inherited});

    try {
      const first = createRef<DateTimePickerHandle>();
      const second = createRef<DateTimePickerHandle>();
      const third = createRef<DateTimePickerHandle>();
      render(
        <>
          <DateTimePicker ref={first} />
          <DateTimePicker ref={second} onChange={own} />
          <DateTimePicker ref={third} options={{onChange: []}} />
        </>
      );

      act(() => instanceOf(first).setDate('2020-01-01', true));
      expect(inherited).toHaveBeenCalledTimes(1);

      act(() => instanceOf(second).setDate('2020-01-01', true));
      act(() => instanceOf(third).setDate('2020-01-01', true));
      expect(inherited).toHaveBeenCalledTimes(1);
      expect(own).toHaveBeenCalledTimes(1);
    } finally {
      flatpickr.defaultConfig = defaults;
    }
  });

  it('keeps a cleared picker empty when it is recreated, despite defaultDate', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{defaultDate: '2020-01-01'}} />);
    expect(instanceOf(ref).input.value).toBe('2020-01-01');
    act(() => instanceOf(ref).clear());

    rerender(<DateTimePicker ref={ref} options={{defaultDate: '2020-01-01', weekNumbers: true}} />);

    expect(instanceOf(ref).input.value).toBe('');
    expect(instanceOf(ref).selectedDates).toHaveLength(0);
  });

  it('accepts the timestamp 0 as a value', () => {
    const ref = createRef<DateTimePickerHandle>();
    render(<DateTimePicker ref={ref} value={0} />);

    expect(instanceOf(ref).selectedDates.map((date) => date.getTime())).toEqual([0]);
  });

  it('applies changed data attributes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} data-min-date="2020-01-01" />);
    expect(instanceOf(ref).config.minDate?.getFullYear()).toBe(2020);

    rerender(<DateTimePicker ref={ref} data-min-date="2021-01-01" />);

    expect(instanceOf(ref).config.minDate?.getFullYear()).toBe(2021);
  });

  it('applies showMonths to a picker without a calendar', () => {
    const ref = createRef<DateTimePickerHandle>();
    const options = {noCalendar: true, enableTime: true};
    const {rerender} = render(<DateTimePicker ref={ref} options={{...options, showMonths: 1}} />);

    rerender(<DateTimePicker ref={ref} options={{...options, showMonths: 2}} />);

    expect(instanceOf(ref).config.showMonths).toBe(2);
  });

  it('follows a replaced input inside a wrapper', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (key: string) => (
      <DateTimePicker ref={ref} value="2020-01-01" options={{wrap: true}}>
        <input key={key} data-input />
      </DateTimePicker>
    );
    const {container, rerender} = render(element('a'));

    rerender(element('b'));

    const input = container.querySelector('input') as HTMLInputElement;
    expect(instanceOf(ref).input).toBe(input);
    expect(input.value).toBe('2020-01-01');
  });

  it('parses a changed date limit with the date format that changed with it', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{minDate: '2020-02-01', dateFormat: 'Y-m-d'}} />);

    rerender(<DateTimePicker ref={ref} options={{minDate: '01/03/2020', dateFormat: 'd/m/Y'}} />);

    expect(instanceOf(ref).config.minDate?.getMonth()).toBe(2);
    expect(instanceOf(ref).config.minDate?.getDate()).toBe(1);
  });

  it('drops a controlled value that a changed rule disables', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} value="2020-01-10" options={{disable: ['2020-01-01']}} />);
    expect(instanceOf(ref).input.value).toBe('2020-01-10');

    rerender(<DateTimePicker ref={ref} value="2020-01-10" options={{disable: ['2020-01-10']}} />);

    expect(instanceOf(ref).input.value).toBe('');
    expect(instanceOf(ref).selectedDates).toHaveLength(0);
  });

  it('keeps a range that is being picked when an unrelated option changes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const value = [new Date(2020, 0, 1), new Date(2020, 0, 5)];
    const {rerender} = render(<DateTimePicker ref={ref} value={value} options={{mode: 'range', position: 'auto'}} />);
    const instance = instanceOf(ref);
    act(() => instance.open());
    const day = Array.from(instance.days.querySelectorAll<HTMLElement>('.flatpickr-day')).find(
      (element) => element.textContent === '20' && !element.classList.contains('prevMonthDay')
    ) as HTMLElement;
    fireEvent.click(day);
    expect(instance.selectedDates).toHaveLength(1);

    rerender(<DateTimePicker ref={ref} value={value} options={{mode: 'range', position: 'above'}} />);

    expect(instanceOf(ref)).toBe(instance);
    expect(instance.selectedDates).toHaveLength(1);
    expect(instance.selectedDates[0].getDate()).toBe(20);
  });

  it('recreates the instance when the locale changes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{enableTime: true, locale: {time_24hr: false}}} />);
    const instance = instanceOf(ref);
    expect(instance.amPM).toBeDefined();

    rerender(<DateTimePicker ref={ref} options={{enableTime: true, locale: {time_24hr: true}}} />);

    expect(instanceOf(ref)).not.toBe(instance);
    expect(instanceOf(ref).amPM).toBeUndefined();
  });

  it('treats an option set to undefined as removed', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{disable: ['2020-01-01'], minDate: undefined}} />);
    expect(instanceOf(ref).config.disable).toHaveLength(1);

    rerender(<DateTimePicker ref={ref} options={{disable: undefined, minDate: undefined}} />);

    expect(instanceOf(ref).config.disable).toHaveLength(0);
  });

  it('redraws the days when a rule function changes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (blocked: number) => (
      <DateTimePicker ref={ref} value="2020-01-01" options={{disable: [(date) => date.getDate() === blocked]}} />
    );
    const disabledDays = () =>
      Array.from(instanceOf(ref).days.querySelectorAll('.flatpickr-disabled:not(.prevMonthDay):not(.nextMonthDay)'))
        .map((day) => day.textContent)
        .join();
    const {rerender} = render(element(10));
    expect(disabledDays()).toBe('10');

    // While closed the days are left alone until the calendar opens.
    rerender(element(11));
    act(() => instanceOf(ref).open());
    expect(disabledDays()).toBe('11');

    // While open they are redrawn right away.
    rerender(element(12));
    expect(disabledDays()).toBe('12');
  });

  it('applies a string value to a custom input that already shows it', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (value: string) => (
      <DateTimePicker
        ref={ref}
        value={value}
        render={({value}, inputRef) => <input ref={inputRef} value={value} readOnly />}
      />
    );
    const {rerender} = render(element('2020-01-01'));

    rerender(element('2021-02-03'));

    expect(instanceOf(ref).selectedDates[0].getFullYear()).toBe(2021);
  });

  it('keeps the alternate input in step with className and tabIndex', () => {
    const ref = createRef<DateTimePickerHandle>();
    const {rerender} = render(<DateTimePicker ref={ref} options={{altInput: true}} className="a keep" tabIndex={1} />);
    const altInput = instanceOf(ref).altInput as HTMLInputElement;
    const owned = Array.from(altInput.classList).filter((name) => name !== 'a' && name !== 'keep');

    rerender(<DateTimePicker ref={ref} options={{altInput: true}} className="b keep" tabIndex={2} />);

    expect(altInput.tabIndex).toBe(2);
    expect(Array.from(altInput.classList).sort()).toEqual([...owned, 'b', 'keep'].sort());
  });

  it('keeps the native picker on mobile in step with the props', () => {
    withMobileUserAgent(() => {
      const ref = createRef<DateTimePickerHandle>();
      const {rerender} = render(<DateTimePicker ref={ref} placeholder="a" options={{minDate: '2020-01-01'}} />);
      const mobileInput = instanceOf(ref).mobileInput as HTMLInputElement;
      expect(mobileInput).toBeDefined();

      rerender(<DateTimePicker ref={ref} placeholder="b" disabled options={{minDate: '2020-01-01'}} />);
      expect(instanceOf(ref).mobileInput).toBe(mobileInput);
      expect(mobileInput.placeholder).toBe('b');
      expect(mobileInput.disabled).toBe(true);

      rerender(<DateTimePicker ref={ref} placeholder="b" disabled options={{minDate: '2021-01-01'}} />);
      expect(instanceOf(ref).mobileInput?.min).toBe('2021-01-01');
    });
  });

  it('rewrites the input text when a replaced formatDate formats the selection differently', () => {
    const ref = createRef<DateTimePickerHandle>();
    const onValueUpdate = jest.fn();
    const element = (prefix: string) => (
      <DateTimePicker
        ref={ref}
        defaultValue="2020-01-02"
        onValueUpdate={onValueUpdate}
        options={{altInput: true, formatDate: (date, format) => `${prefix}|${format}|${date.getFullYear()}`}}
      />
    );
    const {rerender} = render(element('a'));
    const instance = instanceOf(ref);
    expect(instance.input.value).toBe('a|Y-m-d|2020');
    onValueUpdate.mockClear();

    // The same output from a new function leaves the text, e.g. a draft being typed, alone.
    const altInput = instance.altInput as HTMLInputElement;
    altInput.value = 'draft';
    rerender(element('a'));
    expect(altInput.value).toBe('draft');
    expect(onValueUpdate).not.toHaveBeenCalled();

    rerender(element('b'));
    expect(instance.input.value).toBe('b|Y-m-d|2020');
    expect(altInput.value).toBe('b|F j, Y|2020');
    expect(instance.selectedDates).toHaveLength(1);
    expect(onValueUpdate).toHaveBeenCalledTimes(1);
  });

  it('keeps an input that flatpickr has hidden as it is when re-rendered', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = <DateTimePicker ref={ref} name="date" defaultValue="2020-01-02" options={{altInput: true}} />;
    const {rerender} = render(element);
    const instance = instanceOf(ref);
    expect(instance.input.type).toBe('hidden');

    act(() => instance.setDate('2021-03-04', true));
    rerender(element);
    rerender(<DateTimePicker ref={ref} name="date" defaultValue="2020-01-02" options={{altInput: true}} />);

    expect(instance.input.type).toBe('hidden');
    expect(instance.input.value).toBe('2021-03-04');
    expect(instance.altInput?.value).toBe('March 4, 2021');
  });

  it('does not re-create the picker for data attributes that are not flatpickr options', () => {
    const ref = createRef<DateTimePickerHandle>();
    const onDestroy = jest.fn();
    const {rerender} = render(<DateTimePicker ref={ref} onDestroy={onDestroy} data-testid="a" data-status="idle" />);
    const instance = instanceOf(ref);
    act(() => instance.open());

    rerender(<DateTimePicker ref={ref} onDestroy={onDestroy} data-testid="b" data-status="busy" />);

    expect(onDestroy).not.toHaveBeenCalled();
    expect(instanceOf(ref)).toBe(instance);
    expect(instance.isOpen).toBe(true);
    expect(instance.input.getAttribute('data-testid')).toBe('b');
  });

  it('keeps a whole range when the mode comes from a data attribute or from the defaults', () => {
    const range = ['2020-01-01', '2020-01-05'];
    const selectedAfterRecreating = (props: {'data-mode'?: string}) => {
      const ref = createRef<DateTimePickerHandle>();
      const {rerender, unmount} = render(<DateTimePicker ref={ref} {...props} options={{weekNumbers: false}} />);
      const instance = instanceOf(ref);
      act(() => instance.setDate(range, true));

      rerender(<DateTimePicker ref={ref} {...props} options={{weekNumbers: true}} />);
      expect(instanceOf(ref)).not.toBe(instance);
      const selected = instanceOf(ref).selectedDates.map((date) => instanceOf(ref).formatDate(date, 'Y-m-d'));
      unmount();
      return selected;
    };

    expect(selectedAfterRecreating({'data-mode': 'range'})).toEqual(range);

    const defaults = flatpickr.defaultConfig;
    flatpickr.setDefaults({mode: 'range'});
    try {
      expect(selectedAfterRecreating({})).toEqual(range);
    } finally {
      flatpickr.defaultConfig = defaults;
    }
  });

  it('reads a string value holding a range or several dates when the picker is created', () => {
    const range = createRef<DateTimePickerHandle>();
    const multiple = createRef<DateTimePickerHandle>();
    render(
      <>
        <DateTimePicker ref={range} value="2020-01-01 to 2020-01-05" options={{mode: 'range'}} />
        <DateTimePicker ref={multiple} value="2020-01-01, 2020-01-03, 2020-01-07" options={{mode: 'multiple'}} />
      </>
    );

    expect(instanceOf(range).selectedDates.map((date) => date.getDate())).toEqual([1, 5]);
    expect(instanceOf(range).input.value).toBe('2020-01-01 to 2020-01-05');
    expect(instanceOf(multiple).selectedDates.map((date) => date.getDate())).toEqual([1, 3, 7]);
  });

  it('applies the value again when a replaced rule function changes whether it can be selected', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (blocked: number) => (
      <DateTimePicker ref={ref} value="2020-01-05" options={{disable: [(date) => date.getDate() === blocked]}} />
    );
    const {rerender} = render(element(5));
    const instance = instanceOf(ref);
    expect(instance.selectedDates).toHaveLength(0);

    rerender(element(6));
    expect(instance.selectedDates.map((date) => date.getDate())).toEqual([5]);
    expect(instance.input.value).toBe('2020-01-05');

    rerender(element(5));
    expect(instance.selectedDates).toHaveLength(0);
    expect(instance.input.value).toBe('');
    expect(instanceOf(ref)).toBe(instance);
  });

  it('keeps a half-picked range when a rule function is replaced without changing the value', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (blocked: number) => (
      <DateTimePicker
        ref={ref}
        value={['2020-01-01', '2020-01-05']}
        options={{mode: 'range', disable: [(date) => date.getDate() === blocked]}}
      />
    );
    const {rerender} = render(element(20));
    const instance = instanceOf(ref);
    expect(instance.selectedDates).toHaveLength(2);

    // The first click of a new range, which the parent does not store.
    act(() => instance.open());
    const day = Array.from(instance.days.querySelectorAll<HTMLElement>('.flatpickr-day')).find(
      (element) => element.textContent === '10' && !element.classList.contains('prevMonthDay')
    ) as HTMLElement;
    fireEvent.click(day);
    rerender(element(20));
    rerender(element(21));

    expect(instance.selectedDates.map((date) => date.getDate())).toEqual([10]);
  });

  it('does not call a replaced formatDate with altFormat when there is no alternate input', () => {
    const ref = createRef<DateTimePickerHandle>();
    const formats: string[] = [];
    const element = (prefix: string) => (
      <DateTimePicker
        ref={ref}
        defaultValue="2020-01-02"
        options={{
          formatDate: (date, format) => {
            formats.push(format);
            return `${prefix}${date.getFullYear()}`;
          }
        }}
      />
    );
    const {rerender} = render(element('a'));
    formats.length = 0;

    // The same output for `dateFormat`, so the comparison goes on to any other format.
    rerender(element('a'));
    expect(formats).not.toContain(instanceOf(ref).config.altFormat);

    rerender(element('b'));
    expect(instanceOf(ref).input.value).toBe('b2020');
    expect(formats).not.toContain(instanceOf(ref).config.altFormat);
  });

  it('reads a string value again when dateFormat changes', () => {
    const ref = createRef<DateTimePickerHandle>();
    const element = (dateFormat: string, value: string | string[] | Date) => (
      <DateTimePicker ref={ref} value={value} options={{dateFormat}} />
    );
    const selected = () => instanceOf(ref).selectedDates.map((date) => `${date.getMonth() + 1}-${date.getDate()}`);
    const {rerender} = render(element('d/m/Y', '01/02/2020'));
    const instance = instanceOf(ref);
    expect(selected()).toEqual(['2-1']);

    rerender(element('m/d/Y', '01/02/2020'));
    expect(instanceOf(ref)).toBe(instance);
    expect(selected()).toEqual(['1-2']);
    expect(instance.input.value).toBe('01/02/2020');

    rerender(element('d/m/Y', ['01/02/2020']));
    rerender(element('m/d/Y', ['01/02/2020']));
    expect(selected()).toEqual(['1-2']);

    // A date is the same date in any format, so the selection is left as it is.
    const date = new Date(2020, 5, 7);
    rerender(element('m/d/Y', date));
    const setDate = jest.spyOn(instance, 'setDate');
    rerender(element('d/m/Y', date));
    expect(setDate).not.toHaveBeenCalled();
    expect(instance.input.value).toBe('07/06/2020');
  });

  it('reports a value update once, with the final text, when options and value are reconciled', () => {
    const ref = createRef<DateTimePickerHandle>();
    const onValueUpdate = jest.fn();
    const element = (dateFormat: string, value: string | Date) => (
      <DateTimePicker ref={ref} value={value} onValueUpdate={onValueUpdate} options={{dateFormat}} />
    );
    const {rerender} = render(element('d/m/Y', '01/02/2020'));
    onValueUpdate.mockClear();

    // The text reads the same in the new format, so nothing changed for a handler to hear about.
    rerender(element('m/d/Y', '01/02/2020'));
    expect(instanceOf(ref).input.value).toBe('01/02/2020');
    expect(onValueUpdate).not.toHaveBeenCalled();

    // A date keeps its day, so its text does change: reported once, as it ends up.
    const date = new Date(2020, 5, 7);
    rerender(element('m/d/Y', date));
    onValueUpdate.mockClear();
    rerender(element('d/m/Y', date));
    expect(onValueUpdate).toHaveBeenCalledTimes(1);
    expect(onValueUpdate.mock.calls[0][1]).toBe('07/06/2020');
  });

  it('does not call the hooks of a plugin again when it reports a held value update', () => {
    const ref = createRef<DateTimePickerHandle>();
    const fromPlugin = jest.fn();
    const fromProp = jest.fn();
    const plugin: Plugin = (instance) => {
      instance.config.onValueUpdate.push(fromPlugin);
      return {};
    };
    const plugins = [plugin];
    const element = (dateFormat: string) => (
      <DateTimePicker ref={ref} value={new Date(2020, 5, 7)} onValueUpdate={fromProp} options={{dateFormat, plugins}} />
    );
    const {rerender} = render(element('m/d/Y'));
    fromPlugin.mockClear();
    fromProp.mockClear();

    rerender(element('d/m/Y'));

    expect(instanceOf(ref).input.value).toBe('07/06/2020');
    expect(fromProp).toHaveBeenCalledTimes(1);
    expect(fromPlugin).toHaveBeenCalledTimes(1);
  });

  it('does not show a plugin a text that the value puts back straight away', () => {
    const ref = createRef<DateTimePickerHandle>();
    const seen: string[] = [];
    const plugin: Plugin = (instance) => {
      instance.config.onValueUpdate.push((_, text) => seen.push(text));
      return {};
    };
    const plugins = [plugin];
    const element = (dateFormat: string, value: string | Date) => (
      <DateTimePicker ref={ref} value={value} options={{dateFormat, plugins}} />
    );
    const {rerender} = render(element('d/m/Y', '01/02/2020'));
    seen.length = 0;

    rerender(element('m/d/Y', '01/02/2020'));
    expect(instanceOf(ref).input.value).toBe('01/02/2020');
    expect(seen).toEqual([]);

    const date = new Date(2020, 5, 7);
    rerender(element('m/d/Y', date));
    seen.length = 0;
    rerender(element('d/m/Y', date));
    expect(seen).toEqual(['07/06/2020']);
  });
});
