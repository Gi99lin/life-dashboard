import { useState, type FormEvent } from 'react';
import { login } from '../lib/api';
import { AlertIcon } from './Icons';

interface LoginScreenProps {
  initialError?: string;
  onSuccess: () => void;
}

export function LoginScreen({ initialError = '', onSuccess }: LoginScreenProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = password.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError('');
    const result = await login(trimmed);
    setSubmitting(false);

    if (result.ok) {
      onSuccess();
    } else {
      setError(result.error || 'Неверный пароль');
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <span className="brand-dot" aria-hidden="true" />
          <span>Life</span>
        </div>
        <p className="login-sub">Введите пароль для входа</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="login-password" className="sr-only">
            Пароль
          </label>
          <input
            id="login-password"
            className="login-input"
            type="password"
            autoComplete="current-password"
            placeholder="Пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          {error && (
            <div className="login-error" role="alert">
              <AlertIcon size={14} />
              <span>{error}</span>
            </div>
          )}
          <button className="login-submit" type="submit" disabled={submitting}>
            {submitting ? 'Проверка...' : 'Войти'}
          </button>
        </form>
      </div>
    </div>
  );
}
