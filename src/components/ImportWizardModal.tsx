import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { ImportWizardPanel } from "./ImportWizardPanel";

interface ImportWizardModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted?: () => Promise<void> | void;
}

export function ImportWizardModal({
  open,
  onClose,
  onCompleted,
}: ImportWizardModalProps) {
  const { t } = useTranslation();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-label={t("agentHub.wizard.title")}
        className="relative flex max-h-[86vh] w-full max-w-[780px] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-[17px] font-semibold text-primary">
              {t("agentHub.wizard.title")}
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              {t("agentHub.wizard.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted outline-none hover:bg-surface-hover hover:text-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ImportWizardPanel mode="modal" onClose={onClose} onCompleted={onCompleted} />
      </div>
    </div>
  );
}
