const STEPS = ["Producto", "Datos", "Resumen", "Resultado"] as const;

export type CheckoutStepName = (typeof STEPS)[number];

/** Progress bar of the checkout: done steps, the current one and the rest. */
export function CheckoutSteps({
  current,
  tone = "light",
}: {
  current: CheckoutStepName;
  tone?: "light" | "dark";
}) {
  const index = STEPS.indexOf(current);
  return (
    <ol className={`steps steps--${tone}`} aria-label="Progreso del pago">
      {STEPS.map((name, i) => {
        const state = i < index ? "done" : i === index ? "current" : "todo";
        return (
          <li
            key={name}
            className={`steps__item steps__item--${state}`}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className="steps__dot" aria-hidden="true">
              {state === "done" ? "✓" : i + 1}
            </span>
            <span className="steps__label">
              {name}
              {state === "done" && (
                <span className="visually-hidden"> (listo)</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
