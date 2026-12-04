export function canOpenForestGateBattleLab({ developerMode, view, locationId }) {
  return developerMode === true && view === 'CAMPAIGN' && locationId === 'forest-gate';
}

export function openForestGateBattleLab(context, trigger) {
  if (!canOpenForestGateBattleLab(context) || document.querySelector('dialog[data-forest-gate-battle-lab]')) return false;
  const dialog = document.createElement('dialog');
  dialog.dataset.forestGateBattleLab = '';
  dialog.setAttribute('aria-label', 'Forest Gate Battle Lab');
  Object.assign(dialog.style, {
    inset: '0', margin: '0', padding: '0', border: '0', width: '100vw', height: '100%',
    maxWidth: 'none', maxHeight: 'none', background: '#111913', overflow: 'hidden',
  });

  const frame = document.createElement('iframe');
  frame.title = 'Cinder Vale versus Forest Scout animation sandbox';
  // No same-origin access, top navigation, downloads, forms, or access to the campaign save.
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('allow', 'autoplay');
  frame.src = new URL('./lab/forest-gate.html', import.meta.url).href;
  Object.assign(frame.style, { display: 'block', width: '100%', height: '100%', border: '0' });

  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '‹ Forest Gate';
  back.setAttribute('aria-label', 'Exit Battle Lab and return to Forest Gate');
  Object.assign(back.style, {
    position: 'absolute', left: 'max(10px, env(safe-area-inset-left))', top: 'max(8px, env(safe-area-inset-top))',
    zIndex: '1', border: '1px solid #9a845c', borderRadius: '8px', color: '#ffedcd', background: '#17211bf2',
    minHeight: '44px', padding: '0 12px', font: '600 13px system-ui',
  });
  back.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });

  dialog.append(frame, back);
  document.body.append(dialog);
  try {
    dialog.showModal();
    back.focus({ preventScroll: true });
  } catch (error) {
    dialog.remove();
    throw error;
  }
  return true;
}
