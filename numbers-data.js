// Mathematically verified number-theory categories inspired by "Reintroducing Numbers"
// Computes dynamically for any upper bound (default 100 for the classic 10×10 grid).

function isPrime(n) {
  if (n < 2) return false;
  if (n === 2) return true;
  if (n % 2 === 0) return false;
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false;
  }
  return true;
}

function sumOfDigits(n) {
  let s = 0;
  let x = Math.abs(n);
  while (x > 0) {
    s += x % 10;
    x = Math.floor(x / 10);
  }
  return s;
}

function primeFactors(n) {
  const factors = [];
  let x = n;
  for (let d = 2; d * d <= x; d++) {
    while (x % d === 0) {
      factors.push(d);
      x = Math.floor(x / d);
    }
  }
  if (x > 1) factors.push(x);
  return factors;
}

function sumProperDivisors(n) {
  if (n <= 1) return 0;
  let sum = 1;
  for (let i = 2; i * i <= n; i++) {
    if (n % i === 0) {
      sum += i;
      if (i !== n / i) sum += n / i;
    }
  }
  return sum;
}

function isPerfectPower(n) {
  if (n === 1) return true;
  for (let base = 2; base * base <= n; base++) {
    let val = base * base;
    while (val <= n) {
      if (val === n) return true;
      val *= base;
    }
  }
  return false;
}

function isHappy(n) {
  const seen = new Set();
  let x = n;
  while (x !== 1 && !seen.has(x)) {
    seen.add(x);
    let next = 0;
    while (x > 0) {
      const d = x % 10;
      next += d * d;
      x = Math.floor(x / 10);
    }
    x = next;
  }
  return x === 1;
}

function isBinaryPalindrome(n) {
  const bin = n.toString(2);
  for (let i = 0, j = bin.length - 1; i < j; i++, j--) {
    if (bin[i] !== bin[j]) return false;
  }
  return true;
}

function isAutomorphic(n) {
  const sq = (n * n).toString();
  return sq.endsWith(n.toString());
}

function isSmith(n) {
  if (n < 4 || isPrime(n)) return false;
  const factors = primeFactors(n);
  const factorDigitSum = factors.reduce((acc, f) => acc + sumOfDigits(f), 0);
  return sumOfDigits(n) === factorDigitSum;
}

function generatePellSet(maxN) {
  const set = new Set();
  let a = 0;
  let b = 1;
  while (b <= maxN) {
    set.add(b);
    const next = 2 * b + a;
    a = b;
    b = next;
  }
  return set;
}

function generateFibonacciSet(maxN) {
  const set = new Set();
  let a = 1;
  let b = 1;
  while (a <= maxN) {
    set.add(a);
    const next = a + b;
    a = b;
    b = next;
  }
  return set;
}

function generateTriangularSet(maxN) {
  const set = new Set();
  for (let k = 1; ; k++) {
    const t = (k * (k + 1)) / 2;
    if (t > maxN) break;
    set.add(t);
  }
  return set;
}

function generatePentagonalSet(maxN) {
  const set = new Set();
  for (let k = 1; ; k++) {
    const p = (k * (3 * k - 1)) / 2;
    if (p > maxN) break;
    set.add(p);
  }
  return set;
}

export const CATEGORIES = [
  {
    id: 'natural',
    nameEn: 'Natural Numbers',
    nameHe: 'מספרים טבעיים',
    color: '#D94426',
    formula: 'n ∈ {1, 2, 3, …}',
    descEn: 'All positive counting integers from 1 onward.',
    descHe: 'כל המספרים השלמים החיוביים החל מ-1.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) s.add(i);
      return s;
    },
  },
  {
    id: 'pell',
    nameEn: 'Pell Numbers',
    nameHe: 'מספרי פל',
    color: '#DC2F24',
    formula: 'Pₙ = 2Pₙ₋₁ + Pₙ₋₂',
    descEn: 'Each term is twice the previous plus the one before it (1, 2, 5, 12, 29, 70…).',
    descHe: 'כל איבר שווה לפעמיים קודמו ועוד האיבר שלפניו (1, 2, 5, 12, 29, 70…).',
    compute: generatePellSet,
  },
  {
    id: 'fibonacci',
    nameEn: 'Fibonacci Numbers',
    nameHe: 'מספרי פיבונאצ׳י',
    color: '#E05526',
    formula: 'Fₙ = Fₙ₋₁ + Fₙ₋₂',
    descEn: 'Each number is the sum of the two preceding ones.',
    descHe: 'כל מספר הוא סכום שני המספרים שלפניו בסדרה.',
    compute: generateFibonacciSet,
  },
  {
    id: 'multiples-3',
    nameEn: 'Multiples of 3',
    nameHe: 'כפולות של 3',
    color: '#D9651B',
    formula: 'n ≡ 0 (mod 3)',
    descEn: 'Integers evenly divisible by 3 — their digit sum is also divisible by 3.',
    descHe: 'מספרים המתחלקים ב-3 ללא שארית — גם סכום ספרותיהם מתחלק ב-3.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 3; i <= maxN; i += 3) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-4',
    nameEn: 'Multiples of 4',
    nameHe: 'כפולות של 4',
    color: '#DA711A',
    formula: 'n ≡ 0 (mod 4)',
    descEn: 'Every fourth integer, tracing a staggered diagonal lattice across the grid.',
    descHe: 'כל מספר רביעי — יוצרים תבנית אלכסונית מדורגת לאורך הגריד.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 4; i <= maxN; i += 4) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-5',
    nameEn: 'Multiples of 5',
    nameHe: 'כפולות של 5',
    color: '#D87D1A',
    formula: 'n ≡ 0 (mod 5)',
    descEn: 'Integers ending in 0 or 5, forming two crisp vertical columns.',
    descHe: 'מספרים המסתיימים ב-0 או 5, היוצרים שתי עמודות אנכיות מושלמות.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 5; i <= maxN; i += 5) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-6',
    nameEn: 'Multiples of 6',
    nameHe: 'כפולות של 6',
    color: '#DA8618',
    formula: 'n ≡ 0 (mod 6)',
    descEn: 'Even multiples of 3, carving steep repeating diagonals through the table.',
    descHe: 'כפולות זוגיות של 3 — חוצות את הגריד באלכסונים חדים ומחזוריים.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 6; i <= maxN; i += 6) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-7',
    nameEn: 'Multiples of 7',
    nameHe: 'כפולות של 7',
    color: '#DC8E17',
    formula: 'n ≡ 0 (mod 7)',
    descEn: 'Stepping by 7 creates a striking knight-like diagonal rhythm in base 10.',
    descHe: 'קפיצות של 7 יוצרות מקצב אלכסוני מרתק במבנה העשרוני.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 7; i <= maxN; i += 7) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-8',
    nameEn: 'Multiples of 8',
    nameHe: 'כפולות של 8',
    color: '#DF9716',
    formula: 'n ≡ 0 (mod 8)',
    descEn: 'Multiples of 2³, marching in clean two-column diagonal cascades.',
    descHe: 'כפולות של 2³ — יורדות במדרגות אלכסוניות נקיות.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 8; i <= maxN; i += 8) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-9',
    nameEn: 'Multiples of 9',
    nameHe: 'כפולות של 9',
    color: '#E09F18',
    formula: 'n ≡ 0 (mod 9)',
    descEn: 'A single dramatic diagonal from 9 to 90 — every member’s digits sum to a multiple of 9.',
    descHe: 'אלכסון מרהיב אחד מ-9 עד 90 — סכום הספרות של כל מספר מתחלק ב-9.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 9; i <= maxN; i += 9) s.add(i);
      return s;
    },
  },
  {
    id: 'multiples-10',
    nameEn: 'Multiples of 10',
    nameHe: 'כפולות של 10',
    color: '#E2A61D',
    formula: 'n ≡ 0 (mod 10)',
    descEn: 'Powers and multiples of our decimal base, lining the rightmost edge.',
    descHe: 'כפולות הבסיס העשרוני, המסודרות לאורך העמודה הימנית.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 10; i <= maxN; i += 10) s.add(i);
      return s;
    },
  },
  {
    id: 'prime',
    nameEn: 'Prime Numbers',
    nameHe: 'מספרים ראשוניים',
    color: '#E2A822',
    formula: 'd(n) = 2',
    descEn: 'Integers greater than 1 with exactly two divisors: 1 and themselves.',
    descHe: 'מספרים הגדולים מ-1 המתחלקים רק ב-1 ובעצמם — אבני הבניין של המספרים.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 2; i <= maxN; i++) if (isPrime(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'composite',
    nameEn: 'Composite Numbers',
    nameHe: 'מספרים פריקים',
    color: '#E5B824',
    formula: 'd(n) > 2',
    descEn: 'Positive integers that can be factored into smaller primes.',
    descHe: 'מספרים שלמים שניתן לפרק למכפלה של שני גורמים קטנים מהם.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 4; i <= maxN; i++) if (!isPrime(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'square',
    nameEn: 'Square Numbers',
    nameHe: 'מספרים ריבועיים',
    color: '#CFC83C',
    formula: 'n = k²',
    descEn: 'Integers that form perfect geometric squares (1, 4, 9, 16, 25…).',
    descHe: 'מספרים שהם ריבוע של מספר שלם (1, 4, 9, 16, 25…).',
    compute: (maxN) => {
      const s = new Set();
      for (let k = 1; k * k <= maxN; k++) s.add(k * k);
      return s;
    },
  },
  {
    id: 'perfect-power',
    nameEn: 'Perfect Power Numbers',
    nameHe: 'חזקות מושלמות',
    color: '#9FB435',
    formula: 'n = aᵇ (b ≥ 2)',
    descEn: 'Numbers expressible as an integer raised to a power of 2 or higher.',
    descHe: 'מספרים שניתן לכתוב כחזקה שלמה (2 ומעלה) של מספר שלם.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) if (isPerfectPower(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'triangular',
    nameEn: 'Triangular Numbers',
    nameHe: 'מספרים משולשיים',
    color: '#88C43E',
    formula: 'Tₖ = k(k + 1) / 2',
    descEn: 'Counts of objects arranged in an equilateral triangle (1, 3, 6, 10, 15…).',
    descHe: 'סכום המספרים מ-1 עד k, היוצרים משולש שווה-צלעות (1, 3, 6, 10, 15…).',
    compute: generateTriangularSet,
  },
  {
    id: 'pentagonal',
    nameEn: 'Pentagonal Numbers',
    nameHe: 'מספרים מחומשיים',
    color: '#4DC44B',
    formula: 'Pₖ = k(3k − 1) / 2',
    descEn: 'Figurate numbers representing nested regular pentagons.',
    descHe: 'מספרים מצולעיים המייצגים נקודות המסודרות בצורת מחומש משוכלל.',
    compute: generatePentagonalSet,
  },
  {
    id: 'perfect',
    nameEn: 'Perfect Numbers',
    nameHe: 'מספרים מושלמים',
    color: '#24C46B',
    formula: 'σ(n) − n = n',
    descEn: 'Equal to the sum of their proper divisors — only 6 and 28 up to 100!',
    descHe: 'שווים לסכום כל מחלקיהם האמיתיים — עד 100 קיימים רק 6 ו-28!',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 2; i <= maxN; i++) if (sumProperDivisors(i) === i) s.add(i);
      return s;
    },
  },
  {
    id: 'abundant',
    nameEn: 'Abundant Numbers',
    nameHe: 'מספרים שופעים',
    color: '#1AB886',
    formula: 'σ(n) − n > n',
    descEn: 'The sum of their proper divisors exceeds the number itself.',
    descHe: 'סכום המחלקים האמיתיים שלהם גדול מהמספר עצמו.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 2; i <= maxN; i++) if (sumProperDivisors(i) > i) s.add(i);
      return s;
    },
  },
  {
    id: 'harshad',
    nameEn: 'Decimal Harshad Numbers',
    nameHe: 'מספרי הרשאד',
    color: '#1ABED6',
    formula: 'n ≡ 0 (mod S₁₀(n))',
    descEn: 'Divisible by the sum of their base-10 digits ("great joy" in Sanskrit).',
    descHe: 'מתחלקים בסכום ספרותיהם העשרוניות ("שמחה גדולה" בסנסקריט).',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) if (i % sumOfDigits(i) === 0) s.add(i);
      return s;
    },
  },
  {
    id: 'smith',
    nameEn: 'Smith Numbers',
    nameHe: 'מספרי סמית׳',
    color: '#2E7BE6',
    formula: 'S(n) = ∑ S(pᵢ)',
    descEn: 'Composite numbers whose digit sum equals the digit sum of their prime factors.',
    descHe: 'מספרים פריקים שסכום ספרותיהם שווה לסכום ספרות הגורמים הראשוניים שלהם.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 4; i <= maxN; i++) if (isSmith(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'binary-palindromic',
    nameEn: 'Binary Palindromic Numbers',
    nameHe: 'פלינדרומים בינאריים',
    color: '#5C7CFA',
    formula: 'bin(n) = rev(bin(n))',
    descEn: 'Numbers whose binary representation reads identically forwards and backwards.',
    descHe: 'מספרים שהייצוג הבינארי שלהם נקרא זהה מימין לשמאל ומשמאל לימין.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) if (isBinaryPalindrome(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'happy',
    nameEn: 'Happy Numbers',
    nameHe: 'מספרים שמחים',
    color: '#A24CE0',
    formula: '∑ dᵢ² → ⋯ → 1',
    descEn: 'Repeatedly summing the squares of their digits eventually reaches 1.',
    descHe: 'סכימה חוזרת של ריבועי הספרות שלהם מגיעה בסופו של דבר ל-1.',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) if (isHappy(i)) s.add(i);
      return s;
    },
  },
  {
    id: 'automorphic',
    nameEn: 'Automorphic Numbers',
    nameHe: 'מספרים אוטומורפיים',
    color: '#E04684',
    formula: 'n² ≡ n (mod 10ᵏ)',
    descEn: 'Numbers whose square ends in the exact same digits (e.g. 25² = 625, 76² = 5776).',
    descHe: 'מספרים שהריבוע שלהם מסתיים באותן ספרות בדיוק (למשל 25²=625, 76²=5776).',
    compute: (maxN) => {
      const s = new Set();
      for (let i = 1; i <= maxN; i++) if (isAutomorphic(i)) s.add(i);
      return s;
    },
  },
];

export function getCategoriesForNumber(n, maxN = 100) {
  return CATEGORIES.filter((cat) => cat.compute(maxN).has(n));
}

export function getFactorizationString(n) {
  if (n === 1) return '1';
  const factors = primeFactors(n);
  const counts = new Map();
  for (const f of factors) counts.set(f, (counts.get(f) || 0) + 1);
  const sup = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const toSup = (num) => String(num).split('').map((c) => sup[c] || c).join('');
  return Array.from(counts.entries())
    .map(([base, exp]) => (exp > 1 ? `${base}${toSup(exp)}` : `${base}`))
    .join(' × ');
}
