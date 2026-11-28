import { Pipe, PipeTransform } from '@angular/core';

const formatters = new Map<string, Intl.NumberFormat>();

/** Formats integer minor units: `123456 | money:'USD'` → "$1,234.56". */
@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  transform(minorUnits: number | null | undefined, currency = 'USD', signed = false): string {
    if (minorUnits == null) return '';
    let fmt = formatters.get(currency + signed);
    if (!fmt) {
      fmt = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        signDisplay: signed ? 'exceptZero' : 'auto',
      });
      formatters.set(currency + signed, fmt);
    }
    return fmt.format(minorUnits / 100);
  }
}
