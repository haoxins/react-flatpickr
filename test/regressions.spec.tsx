import {StrictMode, createRef, useState} from 'react';
import {jest, expect, describe, it, afterEach} from '@jest/globals';
import {act, fireEvent, render} from '@testing-library/react';
import type {Instance} from 'flatpickr/dist/types/instance';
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
