import { useState } from 'react';
import { FiCopy, FiCheck } from 'react-icons/fi';
import { toast } from '../lib/ui.js';

// A code box with a copy icon in the corner
export function CopyBlock({ text }) {
  const [done, setDone] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast('Copy is blocked. Select the text and copy it.');
    }
  }

  return (
    <div style={{ position: 'relative' }}>
      <pre style={{ paddingRight: 64, minHeight: 56 }}>{text}</pre>
      <button type="button" onClick={copy} title={done ? 'Copied' : 'Copy'}
        aria-label={done ? 'Copied' : 'Copy command'}
        style={{ position: 'absolute', top: 8, right: 8, width: 40, padding: 0 }}>
        {done
          ? <FiCheck size={16} color="var(--green)" aria-hidden="true" />
          : <FiCopy size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}