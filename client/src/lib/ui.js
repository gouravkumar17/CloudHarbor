import '../styles/ui.css';

// Confirmation box: resolves true if the user confirms
export function ask(message, yes = 'Delete') {
  return new Promise(resolve => {
    const box = document.createElement('dialog');
    box.className = 'ask';

    const text = document.createElement('p');
    text.textContent = message;

    const form = document.createElement('form');
    form.method = 'dialog';
    for (const [label, value] of [['Cancel', 'no'], [yes, 'yes']]) {
      const button = document.createElement('button');
      button.textContent = label;
      button.value = value;
      form.append(button);
    }

    box.append(text, form);
    box.onclose = () => {
      resolve(box.returnValue === 'yes');
      box.remove();
    };
    document.body.append(box);
    box.showModal();
  });
}

// Small message that disappears after 3 seconds
export function toast(message) {
  const note = document.createElement('div');
  note.className = 'toast';
  note.setAttribute('role', 'status');
  note.textContent = message;
  document.body.append(note);
  setTimeout(() => note.remove(), 3000);
}