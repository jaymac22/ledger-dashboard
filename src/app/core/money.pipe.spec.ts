import { MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  const pipe = new MoneyPipe();

  it('formats minor units as currency', () => {
    expect(pipe.transform(123456, 'USD')).toBe('$1,234.56');
    expect(pipe.transform(5, 'EUR')).toBe('€0.05');
  });

  it('optionally shows an explicit sign', () => {
    expect(pipe.transform(2500, 'USD', true)).toBe('+$25.00');
    expect(pipe.transform(-2500, 'USD', true)).toBe('-$25.00');
  });

  it('renders nothing for missing values', () => {
    expect(pipe.transform(null)).toBe('');
  });
});
