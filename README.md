[![NPM version][npm-img]][npm-url]
[![License][license-img]][license-url]

# react-flatpickr

[flatpickr](https://flatpickr.js.org) for React.

## Table of contents

- [Installation](#installation)
- [Usage](#usage)
- [Props](#props)
- [Event handlers](#event-handlers)
- [Custom input](#custom-input)
- [flatpickr instance](#flatpickr-instance)
- [How props are applied](#how-props-are-applied)
- [Themes](#themes)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## Installation

```bash
npm install react-flatpickr
```

React 16.8 or later is required.

## Usage

```jsx
import { useState } from "react";
import Flatpickr from "react-flatpickr";

// The styles come from the flatpickr package.
import "flatpickr/dist/themes/material_green.css";

export default function App() {
  const [date, setDate] = useState(new Date());

  return (
    <Flatpickr
      value={date}
      options={{ enableTime: true }}
      onChange={([selected]) => setDate(selected)}
    />
  );
}
```

## Props

Any other prop, such as `className`, `placeholder` or `disabled`, is passed to the `input`.

### value

> `string | Date | number | array | null` | optional

The selected date, or dates in `range` and `multiple` mode. The picker shows the new value whenever this prop changes, without calling `onChange`.

### defaultValue

> `string` | optional

The initial text of the input, for when you do not control the selection with `value`.

### options

> `object` | optional

The [flatpickr options](https://flatpickr.js.org/options). [Hooks](https://flatpickr.js.org/events/#hooks) can be passed here too.

```jsx
<Flatpickr options={{ minDate: "2017-01-01" }} />
```

### children

> `node` | optional

The elements for flatpickr's [wrap option](https://flatpickr.js.org/examples/#flatpickr--external-elements). They are rendered inside a `div.flatpickr` when `options.wrap` is set.

```jsx
<Flatpickr options={{ wrap: true }}>
  <input type="text" data-input />
  <button type="button" data-toggle>Toggle</button>
  <button type="button" data-clear>Clear</button>
</Flatpickr>
```

## Event handlers

These props take a function, or an array of functions, with the signature `(selectedDates, dateStr, instance)`. See flatpickr's [events](https://flatpickr.js.org/events/).

- `onChange`
- `onOpen`
- `onClose`
- `onMonthChange`
- `onYearChange`
- `onReady`
- `onValueUpdate`
- `onDayCreate`

A handler passed as a prop runs after the handlers for the same hook in `options`.

`selectedDates` holds copies of the dates, so they are safe to keep in state.

Two more callbacks receive the flatpickr instance:

- `onCreate`, right after the instance is created
- `onDestroy`, right before it is destroyed

## Custom input

Use the `render` prop to render your own element. It receives the props meant for the input and a ref for the element flatpickr should attach to.

```jsx
<Flatpickr
  defaultValue="2024-01-01"
  render={({ defaultValue, value, ...props }, ref) => (
    <CustomInput {...props} defaultValue={defaultValue} inputRef={ref} />
  )}
/>
```

## flatpickr instance

A ref on the component exposes the [flatpickr instance](https://flatpickr.js.org/instance-methods-properties-elements/) as `flatpickr`.

```jsx
import { useRef } from "react";
import Flatpickr from "react-flatpickr";

export default function App() {
  const fp = useRef(null);

  return (
    <div>
      <Flatpickr ref={fp} />
      <button type="button" onClick={() => fp.current?.flatpickr?.clear()}>
        Clear
      </button>
    </div>
  );
}
```

## How props are applied

The component creates one flatpickr instance and keeps it for as long as it is mounted. There is no need to memoize `options` or the event handlers.

- Event handlers and functions inside `options`, such as `formatDate` or a `disable` rule, are looked up when flatpickr calls them, so the latest ones always run. When a `disable`, `enable` or `onDayCreate` function is replaced, the days are redrawn and a controlled `value` is applied again if the new rule decides differently about it, and when a new `formatDate` formats the selection differently, the input text is rewritten.
- Changed options are applied to the instance with [`set`](https://flatpickr.js.org/instance-methods-properties-elements/). Options are compared by value, and dates to the minute, so inline objects, arrays and `new Date()` do not count as changes.
- Options that flatpickr only reads when it is created, such as `mode`, `enableTime`, `inline`, `static`, `altInput`, `allowInput`, `locale` and `wrap`, replace the instance when they change. So does removing an option, or changing a `data-*` attribute that flatpickr reads as an option. A replaced instance keeps its selection, closes its calendar and calls `onDestroy` and `onCreate` again.
- `plugins`, `defaultDate` and `now` are only read when the instance is created.
- A picker without a handler of its own for a hook uses the one set with `flatpickr.setDefaults`.

## Themes

Import themes from the `flatpickr` dependency, for example `flatpickr/dist/themes/airbnb.css`.

`flatpickr` is installed as an alias of [flatpickr-ce](https://github.com/colinli007/flatpickr-ce), a maintained drop-in replacement, so `flatpickr/...` imports resolve to it.

## Troubleshooting

#### The date picker has no styling

Import a stylesheet, such as `flatpickr/dist/flatpickr.css` or one of the themes. If the import cannot be resolved, your package manager may have installed `flatpickr` under `node_modules/react-flatpickr/node_modules`. Reinstalling your dependencies usually hoists it; otherwise import from `react-flatpickr/node_modules/flatpickr`.

#### The date picker closes after a value is selected

Versions up to 4.0.11 re-created the picker when `options` or a handler changed between renders. Upgrade, or memoize them with `useMemo` and `useCallback`.

#### The calendar stays in place when its container scrolls

flatpickr appends the calendar to `document.body`. Inside a modal or another scrolling container, set `static: true`, or point `appendTo` at an element inside it.

## Development

```bash
npm install
npm test          # jest
npm run test:e2e  # Playwright, in Chromium, Firefox and WebKit (first run: npx playwright install)
npm run test:e2e -- --project '*-firefox'  # one browser
npm run lint      # eslint
npm run build     # type-check, then bundle to build/
npm run examples  # example page on http://localhost:3000
```

TypeScript is pinned to 5.9: with TypeScript 6 the bundled type declarations come out empty.

## License

MIT

[npm-img]: https://img.shields.io/npm/v/react-flatpickr.svg?style=flat-square
[npm-url]: https://npmjs.org/package/react-flatpickr
[license-img]: https://img.shields.io/badge/license-MIT-green.svg?style=flat-square
[license-url]: http://opensource.org/licenses/MIT
