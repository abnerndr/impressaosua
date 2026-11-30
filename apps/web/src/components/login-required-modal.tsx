"use client";

import { AuthLoginButtons } from "@/components/auth-login-buttons";

type LoginRequiredModalProps = {
  open: boolean;
  title?: string;
  message?: string;
  onClose?: () => void;
  onAuthenticated?: () => void;
};

export function LoginRequiredModal({
  open,
  title = "Entre para continuar criando",
  message = "Visitantes podem criar até 2 artes. Na terceira, faça login com Google ou Apple para seguir.",
  onClose,
  onAuthenticated,
}: LoginRequiredModalProps) {
  if (!open) return null;

  return (
    <div className="studio-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title">
      <div className="studio-modal__backdrop" onClick={onClose} aria-hidden />
      <div className="studio-modal__panel">
        <p className="home-section__eyebrow">Cota anônima</p>
        <h2 id="login-modal-title" className="studio-modal__title">
          {title}
        </h2>
        <p className="studio-modal__text">{message}</p>
        <AuthLoginButtons
          stayOnPage
          onAuthenticated={() => {
            onAuthenticated?.();
          }}
        />
        {onClose ? (
          <button type="button" className="btn-ghost studio-modal__dismiss" onClick={onClose}>
            Fechar
          </button>
        ) : null}
      </div>
    </div>
  );
}
