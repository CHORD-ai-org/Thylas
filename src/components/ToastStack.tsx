import { IconClose } from './icons';
import { dismissToast, pauseToast, resumeToast, useToasts } from '../state/toast';
import s from './toast.module.css';

export function ToastStack() {
  const items = useToasts();
  if (items.length === 0) return null;

  return (
    <div className={s.stack} role="region" aria-label="Notifications" aria-live="polite" data-toast-stack>
      {items.map((item) => (
        <div
          key={item.id}
          className={[s.toast, 'glass'].join(' ')}
          role="status"
          onMouseEnter={() => pauseToast(item.id)}
          onMouseLeave={() => resumeToast(item.id)}
        >
          <span className={[s.dot, s[`tone_${item.tone ?? 'plain'}`]].join(' ')} aria-hidden />
          <div className={s.copy}>
            <span className={s.message}>{item.message}</span>
            {item.detail ? <span className={s.detail}>{item.detail}</span> : null}
          </div>
          {item.action ? (
            <button
              type="button"
              className={s.action}
              onClick={() => {
                item.action?.onClick();
                dismissToast(item.id);
              }}
            >
              {item.action.label}
            </button>
          ) : null}
          <button
            type="button"
            className={s.close}
            aria-label="Dismiss notification"
            onClick={() => dismissToast(item.id)}
          >
            <IconClose size={11} />
          </button>
        </div>
      ))}
    </div>
  );
}
