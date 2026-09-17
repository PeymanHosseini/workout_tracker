import { forwardRef } from 'react';
import { sanitizeNumber, withinRule } from '../lib/calc';
import type { NumberRule } from '../lib/constants';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  rule: NumberRule;
  onValueChange: (value: string) => void;
};

/**
 * A number box that behaves the same in every browser.
 *
 * `type="number"` is inconsistent: some browsers accept "e", "+" and "-", some reject a comma
 * decimal, and some report an in-progress value as "" (which a controlled input then wipes).
 * This is a plain text box whose every keystroke and paste goes through `sanitizeNumber`, so it
 * can only ever hold digits and, where allowed, one decimal point. The phone keyboard still
 * opens as a number pad via `inputMode`.
 */
export const NumberInput = forwardRef<HTMLInputElement, Props>(function NumberInput(
  { value, rule, onValueChange, className = '', ...rest },
  ref,
) {
  const invalid = !withinRule(value, rule);
  return (
    <input
      ref={ref}
      {...rest}
      type="text"
      inputMode={rule.decimals > 0 ? 'decimal' : 'numeric'}
      autoComplete="off"
      spellCheck={false}
      value={value}
      onChange={(e) => onValueChange(sanitizeNumber(e.target.value, rule))}
      aria-invalid={invalid || undefined}
      className={`${className} ${
        invalid ? '!border-rose-400 !ring-rose-400/20 dark:!border-rose-500/70' : ''
      }`}
    />
  );
});
