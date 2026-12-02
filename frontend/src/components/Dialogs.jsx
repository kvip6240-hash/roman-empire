import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useApp } from '../context/AppContext.jsx';

function ModalFrame({ onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

/**
 * spec: { title, fields: [{ name, label, type, options, required, min, max, step, help, placeholder, full }],
 *         values, submitLabel, onSave: async (values) => void, onChange?: (name, values, touched) => patch, success,
 *         touched?: [field names already "owned" by the user] }
 * Field extras: hidden(values) / disabled(values). `touched` is the set of fields the user has typed in
 * (any keystroke touches it, emptying included; field.reset links un-touch it), so onChange can recalculate only fields the user has not edited.
 */
function FormModal({ spec, onClose }) {
  const { notify, refresh } = useApp();
  const [values, setValues] = useState(() => {
    const v = {};
    spec.fields.forEach((f) => { const x = spec.values?.[f.name]; v[f.name] = x == null ? (f.default ?? '') : x; });
    return v;
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const firstRef = useRef(null);
  const touchedRef = useRef(new Set(spec.touched || []));
  useEffect(() => { firstRef.current?.focus(); }, []);

  const set = (name, val) => {
    touchedRef.current.add(name);
    setValues((old) => {
      let next = { ...old, [name]: val };
      if (spec.onChange) next = { ...next, ...(spec.onChange(name, next, touchedRef.current) || {}) };
      return next;
    });
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  // "reset" link on a field: un-touch it and let onChange recalculate it (4th arg 'reset')
  const reset = (name) => {
    touchedRef.current.delete(name);
    setValues((old) => ({ ...old, ...(spec.onChange ? spec.onChange(name, old, touchedRef.current, 'reset') || {} : {}) }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    spec.fields.forEach((f) => {
      if (f.hidden?.(values)) return;
      const v = values[f.name];
      const empty = v === '' || v == null;
      if (f.required && empty) errs[f.name] = 'Required';
      else if (f.type === 'number' && !empty) {
        const n = Number(v);
        if (Number.isNaN(n)) errs[f.name] = 'Must be a number';
        else if (f.min != null && n < f.min) errs[f.name] = `Must be at least ${f.min}`;
        else if (f.max != null && n > f.max) errs[f.name] = `Must be at most ${f.max}`;
      }
    });
    if (Object.keys(errs).length) { setErrors(errs); notify('Please fix the highlighted fields'); return; }
    const out = {};
    spec.fields.forEach((f) => {
      const v = values[f.name];
      out[f.name] = f.type === 'number' ? (v === '' ? '' : Number(v)) : typeof v === 'string' ? v.trim() : v;
    });
    setSaving(true);
    try {
      await spec.onSave(out);
      onClose();
      refresh();
      if (spec.success) notify(spec.success);
    } catch (err) {
      setErrors(err.fields || {});
      notify(err.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: 'contents' }}>
        <div className="modal-head"><h3>{spec.title}</h3><button type="button" className="icon-btn" onClick={onClose}><Icon name="x" /></button></div>
        <div className="modal-body">
          <div className="form-grid">
            {spec.fields.map((f, i) => {
              if (f.hidden?.(values)) return null;
              const common = {
                disabled: f.disabled ? !!f.disabled(values) : undefined,
                name: f.name, value: values[f.name] ?? '', ref: i === 0 ? firstRef : undefined,
                onChange: (e) => set(f.name, e.target.value),
              };
              let input;
              if (f.type === 'select') {
                input = <select {...common}>{f.options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;
              } else if (f.type === 'textarea') {
                input = <textarea {...common} placeholder={f.placeholder} />;
              } else {
                input = <input {...common} type={f.type || 'text'} min={f.min} max={f.max} step={f.step} placeholder={f.placeholder} />;
              }
              return (
                <label key={f.name} className={`field${f.full || f.type === 'textarea' ? ' full' : ''}${errors[f.name] ? ' err' : ''}`}>
                  <span>{f.label}{f.required && <em> *</em>}</span>
                  {input}
                  {errors[f.name] ? <small className="neg">{errors[f.name]}</small> : (f.help || f.reset) && <small>{f.help}{f.reset && <>{f.help ? ' ' : ''}<button type="button" className="link-btn" onClick={() => reset(f.name)}>{f.reset}</button></>}</small>}
                </label>
              );
            })}
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : spec.submitLabel || 'Save'}</button>
        </div>
      </form>
    </ModalFrame>
  );
}

/** spec: { title, message (node), yesLabel, onYes: async () => void, success } */
function ConfirmDialog({ spec, onClose }) {
  const { notify, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const yes = async () => {
    setBusy(true);
    try {
      await spec.onYes();
      onClose();
      refresh();
      if (spec.success) notify(spec.success);
    } catch (err) {
      notify(err.message || 'Something went wrong');
      setBusy(false);
    }
  };
  return (
    <ModalFrame onClose={onClose}>
      <div className="modal-head"><h3>{spec.title}</h3><button type="button" className="icon-btn" onClick={onClose}><Icon name="x" /></button></div>
      <div className="modal-body"><div style={{ lineHeight: 1.6 }}>{spec.message}</div></div>
      <div className="modal-foot">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={yes} disabled={busy} autoFocus>{busy ? 'Please wait…' : spec.yesLabel || 'Delete'}</button>
      </div>
    </ModalFrame>
  );
}

export function DialogHost() {
  const { dialog, closeDialog, toastMsg } = useApp();
  return (
    <>
      {dialog?.kind === 'form' && <FormModal key={dialog.id} spec={dialog.spec} onClose={closeDialog} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog spec={dialog.spec} onClose={closeDialog} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </>
  );
}
