export function redactEvaluationText(value: string): string {
  return value
    .replace(/\b(Recipient|Sender) Details\s*:?\s*\r?\n[^\r\n]*/gi, '$1 Details\n[redacted]')
    .replace(/^([A-Z][A-Z0-9 ]{1,24}\/)[^\r\n]*/gim, '$1[redacted]')
    .replace(/\b(?:recipient|sender|beneficiary|from|to)\s*:\s*[^\r\n]*/gi, (line) => {
      const label = line.slice(0, line.indexOf(':') + 1);
      return `${label} [redacted]`;
    })
    .replace(
      /\b(?:account|acct)(?:\s+(?:number|no\.?))?\s*[:#]\s*(?:\d[\s-]*){8,}\d/gi,
      '[account redacted]',
    )
    .replace(/\b\d(?:[ -]?\d){9,}\b/g, '[number redacted]');
}

export function redactEvaluationValue(
  fieldName: string,
  value: unknown,
  quote: string | null = null,
): unknown {
  if (
    fieldName === 'reference' &&
    typeof value === 'string' &&
    /^\d{10,}$/.test(value) &&
    quote !== null &&
    /^transaction\s*(?:no\.?|number|id|reference)\s*[:#-]?\s*\d{10,}$/i.test(quote) &&
    quote.endsWith(value)
  ) {
    return value;
  }
  if (fieldName === 'reference' && typeof value === 'string' && /^\d{10,}$/.test(value)) {
    return '[number redacted]';
  }
  return value;
}

export function redactEvaluationQuote(
  fieldName: string,
  quote: string | null,
  value: unknown,
): string | null {
  if (
    fieldName === 'reference' &&
    typeof quote === 'string' &&
    typeof value === 'string' &&
    /^transaction\s*(?:no\.?|number|id|reference)\s*[:#-]?\s*\d{10,}$/i.test(quote) &&
    quote.endsWith(value)
  ) {
    return quote;
  }
  return quote === null ? null : redactEvaluationText(quote);
}
