type FooterProps = {
  onPredict: () => void;
  disabled: boolean;
  selectedLeagueCount: number;
};

export default function Footer({ onPredict, disabled, selectedLeagueCount }: FooterProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-[var(--fp-bg-elevated)] via-fp-bg-elevated/95 to-transparent p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
      <div className="pointer-events-auto mx-auto max-w-[var(--fp-container)]">
        <button
          type="button"
          onClick={onPredict}
          className="touch-manipulation w-full rounded-[var(--fp-radius)] bg-[var(--fp-accent)] px-6 py-3.5 text-sm font-semibold text-[var(--fp-on-accent)] shadow-atelier transition-all hover:bg-[var(--fp-accent-hover)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
        >
          Predict {selectedLeagueCount ? `(${selectedLeagueCount} ligi)` : ""}
        </button>
      </div>
    </div>
  );
}
