import { useState } from 'react';

const media = matchMedia('(prefers-color-scheme: dark)');
const saved = () => localStorage.getItem('theme') || 'system';

function apply(choice) {
  document.documentElement.dataset.theme = choice === 'system' ? (media.matches ? 'dark' : 'light') : choice;
}

// Follow the computer's theme live while "System" is selected
media.addEventListener('change', () => { if (saved() === 'system') apply('system'); });

const options = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

export function Appearance() {
  const [theme, setTheme] = useState(saved);

  function choose(value) {
    if (value === 'system') localStorage.removeItem('theme');
    else localStorage.setItem('theme', value);
    apply(value);
    setTheme(value);
  }

  return <>
    <h2>Appearance</h2>
    <p>Choose how CloudHarbor looks on this device.</p>
    <div className="themes">
      {options.map(([value, name]) =>
        <label key={value} className={theme === value ? 'on' : ''}>
          <input type="radio" name="theme" checked={theme === value} onChange={() => choose(value)} />
          {name}
        </label>)}
    </div>
  </>;
}

// Used by the old sidebar until main.jsx is replaced
export function ThemeToggle() {
  return null;
}