// The page the Playwright tests drive. Dates are fixed so that the tests do not depend on today.
import {StrictMode, useState} from 'react';
import {createRoot} from 'react-dom/client';
import flatpickr from 'flatpickr';
import 'flatpickr/dist/flatpickr.css';

import Flatpickr from '../../lib';

declare global {
  interface Window {
    events: string[];
  }
}

window.events = [];

const now = new Date(2020, 0, 1);
const format = (date: Date | null | undefined) => (date ? flatpickr.formatDate(date, 'Y-m-d H:i') : 'none');

const App = () => {
  const [mounted, setMounted] = useState(true);
  // Rendering again gives every picker new inline options and handlers.
  const [renders, setRenders] = useState(0);
  const [meeting, setMeeting] = useState<Date | null>(new Date(2020, 0, 15, 10, 0));
  const [range, setRange] = useState<Date[]>([]);

  return (
    <main>
      <button id="rerender" onClick={() => setRenders(renders + 1)}>
        Render again
      </button>
      <button id="mount" onClick={() => setMounted(!mounted)}>
        Mount or unmount
      </button>
      <button id="clear-meeting" onClick={() => setMeeting(null)}>
        Clear meeting
      </button>
      <output id="renders">{renders}</output>
      <output id="meeting">{format(meeting)}</output>
      <output id="range">{range.map((date) => flatpickr.formatDate(date, 'Y-m-d')).join(' / ')}</output>

      {mounted && (
        <>
          <Flatpickr
            data-testid="controlled"
            data-renders={renders}
            value={meeting}
            onChange={([date]) => setMeeting(date ?? null)}
            options={{now, enableTime: true, dateFormat: 'Y-m-d h:i K'}}
          />
          <Flatpickr data-testid="alt" name="birthday" defaultValue="2020-02-02" options={{now, altInput: true}} />
          <Flatpickr
            data-testid="range"
            value={range}
            onChange={setRange}
            options={{now, mode: 'range', disable: [(date) => date.getDay() === 0]}}
          />
          <Flatpickr
            data-testid="events"
            onOpen={() => window.events.push('open prop')}
            onChange={[() => window.events.push('change prop 1'), () => window.events.push('change prop 2')]}
            options={{
              now,
              onChange: () => window.events.push('change option'),
              onClose: () => window.events.push('close option')
            }}
          />
          <Flatpickr options={{now, wrap: true, defaultDate: '2020-03-03'}}>
            <input data-testid="wrap" data-input />
            <button data-toggle>Toggle</button>
            <button data-clear>Clear</button>
          </Flatpickr>
        </>
      )}
    </main>
  );
};

createRoot(document.querySelector('#container')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
