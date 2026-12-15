// Short-answer checking, shared by the build (Node) and the browser.
//
// canon(text) turns an answer into one canonical string, so that "3/4",
// "\dfrac34", "0.75" and "$\frac{3}{4}$." all become "3/4", and "8√6",
// "8\sqrt6" and "8 sqrt(6)" all become "8sqrt(6)". The build hashes the
// canonical form of each \kunci, and the page hashes the canonical form of
// what the student typed, so the key itself is never published.
//
// fromKunci(latex) decides whether a \kunci is a single short answer that
// can be checked this way. Proofs, lists, "Tidak mungkin." and answers with
// several parts return null, and those problems get no answer box.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OSNAnswers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Reads one TeX argument: {...} or a single token.
  function arg(s, i) {
    while (s[i] === ' ') i++;
    if (s[i] === '{') {
      let depth = 0;
      for (let j = i; j < s.length; j++) {
        if (s[j] === '{') depth++;
        else if (s[j] === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
      }
      return null;
    }
    if (s[i] === '\\') {
      const m = /^\\[a-zA-Z]+/.exec(s.slice(i));
      return m ? [m[0], i + m[0].length] : null;
    }
    return i < s.length ? [s[i], i + 1] : null;
  }

  // \frac{a}{b} -> (a)/(b), \sqrt{x} -> sqrt(x), \sqrt[3]{x} -> root3(x)
  function expandMacros(s) {
    let out = '', i = 0;
    while (i < s.length) {
      const m = /^\\(dfrac|tfrac|frac|sqrt)/.exec(s.slice(i));
      if (!m) { out += s[i++]; continue; }
      i += m[0].length;
      if (m[1] === 'sqrt') {
        let idx = '';
        if (s[i] === '[') { const j = s.indexOf(']', i); idx = s.slice(i + 1, j); i = j + 1; }
        const a = arg(s, i); if (!a) return null;
        out += (idx ? 'root' + expandMacros(idx) : 'sqrt') + '(' + expandMacros(a[0]) + ')'; i = a[1];
      } else {
        const a = arg(s, i); if (!a) return null;
        const b = arg(s, a[1]); if (!b) return null;
        out += '(' + expandMacros(a[0]) + ')/(' + expandMacros(b[0]) + ')'; i = b[1];
      }
    }
    return out;
  }

  function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { const t = a % b; a = b; b = t; } return a; }

  // "12", "-3.5", "(6)/(8)", "1,5" (Indonesian decimal comma) -> reduced "p/q" or null
  function rational(s) {
    let m = /^\(?(-?\d+)\)?\/\(?(-?\d+)\)?$/.exec(s);
    let p, q;
    if (m) { p = BigInt(m[1]); q = BigInt(m[2]); }
    else if ((m = /^(-?)(\d*)[.,](\d+)$/.exec(s)) || (m = /^(-?)(\d+)()$/.exec(s))) {
      q = 10n ** BigInt(m[3].length);
      p = BigInt((m[2] || '0') + m[3]) * (m[1] ? -1n : 1n);
    } else return null;
    if (q === 0n) return null;
    if (q < 0n) { p = -p; q = -q; }
    const g = gcd(p, q) || 1n;
    p /= g; q /= g;
    return q === 1n ? String(p) : p + '/' + q;
  }

  function canon(text) {
    let s = String(text == null ? '' : text);
    s = s.replace(/\$/g, '').replace(/\\left|\\right|\\displaystyle|\\[,;:!]|\\quad|~/g, ' ');
    s = s.replace(/\\(text|mathrm|textrm|operatorname)\s*\{([^{}]*)\}/g, '$2');
    s = s.replace(/\^\s*\{?\\circ\}?|°|\bderajat\b|\bdeg\b/gi, '');
    s = s.replace(/\\cdot|\\times|×|·/g, '*').replace(/\\pi|π/g, 'pi').replace(/\\infty|∞/g, 'inf');
    s = s.replace(/−|–/g, '-').replace(/\\pm|±/g, '+-');
    s = s.replace(/√\s*(\d+|[a-z]|\([^()]*\))/gi, (_, x) => '\\sqrt{' + x.replace(/^\((.*)\)$/, '$1') + '}');
    s = expandMacros(s);
    if (s == null) return null;
    s = s.replace(/\s+/g, '').toLowerCase();
    s = s.replace(/[.;]+$/, '');
    // "x=5", "n=16", "BX=2": keep only the value
    s = s.replace(/^[a-z][a-z0-9_]{0,3}=/, '');
    s = s.replace(/\{/g, '(').replace(/\}/g, ')');
    // a lone set of brackets around the whole answer
    while (/^\((.*)\)$/.test(s) && balanced(s.slice(1, -1))) s = s.slice(1, -1);
    // (3)/(4) -> 3/4 when both sides are plain numbers
    s = s.replace(/\((-?\d+)\)/g, '$1');
    s = s.replace(/\^\((\d+)\)/g, '^$1');
    s = s.replace(/(\d|\))\*(?=[a-z(])/g, '$1');
    const r = rational(s);
    if (r != null) return r;
    const v = evaluate(s);
    return v != null ? v : s;
  }

  // Evaluates +, -, *, /, ^, sqrt, rootN, pi and brackets (with implicit
  // multiplication, as in 2sqrt3 or 3(1+pi)). Exact with fractions of BigInts
  // when it can be; otherwise a float to 10 significant digits, so that any
  // exact form of the same number gives the same result. Null if unreadable.
  function evaluate(s) {
    const toks = s.match(/\d+(?:\.\d+)?|sqrt|root\d+|pi|[-+*/^()]/g);
    if (!toks || toks.join('') !== s) return null;
    let i = 0;
    const peek = () => toks[i];
    const R = (p, q) => ({ p, q: q === undefined ? 1n : q });
    const norm = (x) => { if (x.q < 0n) { x.p = -x.p; x.q = -x.q; } const g = gcd(x.p, x.q) || 1n; return R(x.p / g, x.q / g); };
    const num = (x) => (x.f !== undefined ? x.f : Number(x.p) / Number(x.q));
    const F = (f) => ({ f });
    function bin(op, a, b) {
      if (a.f === undefined && b.f === undefined) {
        if (op === '+') return norm(R(a.p * b.q + b.p * a.q, a.q * b.q));
        if (op === '-') return norm(R(a.p * b.q - b.p * a.q, a.q * b.q));
        if (op === '*') return norm(R(a.p * b.p, a.q * b.q));
        if (op === '/') { if (b.p === 0n) throw 0; return norm(R(a.p * b.q, a.q * b.p)); }
        if (op === '^' && b.q === 1n && b.p >= 0n && b.p <= 5000n) return R(a.p ** b.p, a.q ** b.p);
      }
      const x = num(a), y = num(b);
      return F(op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : Math.pow(x, y));
    }
    function unaryFn(name, x) {
      const n = name === 'sqrt' ? 2 : Number(name.slice(4));
      if (x.f === undefined && x.p >= 0n) {
        const rp = iroot(x.p, n), rq = iroot(x.q, n);
        if (rp != null && rq != null) return R(rp, rq);
      }
      const v = num(x);
      return F(n % 2 && v < 0 ? -Math.pow(-v, 1 / n) : Math.pow(v, 1 / n));
    }
    function atom() {
      const t = toks[i++];
      if (t === undefined) throw 0;
      if (t === '(') { const v = sum(); if (toks[i++] !== ')') throw 0; return v; }
      if (t === 'pi') return F(Math.PI);
      if (t === 'sqrt' || t.startsWith('root')) return unaryFn(t, power());
      if (/^\d/.test(t)) { const r = rational(t); const m = r.split('/'); return R(BigInt(m[0]), BigInt(m[1] || 1)); }
      throw 0;
    }
    function power() {
      let b = atom();
      if (peek() === '^') { i++; b = bin('^', b, unary()); }
      return b;
    }
    function unary() {
      if (peek() === '-') { i++; return bin('*', R(-1n), unary()); }
      if (peek() === '+') { i++; return unary(); }
      return power();
    }
    function product() {
      let v = unary();
      for (;;) {
        const t = peek();
        if (t === '*' || t === '/') { i++; v = bin(t, v, unary()); }
        else if (t !== undefined && /^(\d|\(|sqrt|root|pi)/.test(t)) v = bin('*', v, power());
        else return v;
      }
    }
    function sum() {
      let v = product();
      while (peek() === '+' || peek() === '-') { const t = toks[i++]; v = bin(t, v, product()); }
      return v;
    }
    try {
      const v = sum();
      if (i !== toks.length) return null;
      if (v.f === undefined) return v.q === 1n ? String(v.p) : v.p + '/' + v.q;
      if (!isFinite(v.f)) return null;
      return '~' + Number(v.f.toPrecision(10)).toString();
    } catch (e) { return null; }
  }

  // exact integer n-th root, or null
  function iroot(x, n) {
    if (x < 0n) return null;
    if (x < 2n) return x;
    let r = BigInt(Math.round(Math.pow(Number(x), 1 / n)));
    for (const c of [r - 1n, r, r + 1n]) if (c >= 0n && c ** BigInt(n) === x) return c;
    return null;
  }

  function balanced(s) {
    let d = 0;
    for (const c of s) { if (c === '(') d++; else if (c === ')' && --d < 0) return false; }
    return d === 0;
  }

  // A \kunci that is one short value, or null.
  function fromKunci(latex) {
    const raw = String(latex || '').trim();
    if (!raw || raw.length > 80) return null;
    // words outside math mean a sentence ("Tidak mungkin.", "Pemain pertama")
    const outside = raw.replace(/\$[^$]*\$/g, '').replace(/[\s.]/g, '');
    if (outside) return null;
    const math = raw.replace(/\$/g, '');
    if (/,|\\ldots|\\dots|\\text|\\quad|\\text|\\le|\\ge|<|>|\\in|\\cup|\\neq?|\\mid|\\pmod|\\bmod|\\binom|\\begin|\\sum|\\prod|\\lfloor|\\lceil|\\pm|atau|dan/.test(math)) return null;
    if ((math.match(/=/g) || []).length > 1) return null;
    const c = canon(raw);
    // only answers that evaluate to a number
    if (!c || !/^(-?\d+(\/\d+)?|~.+)$/.test(c)) return null;
    return c;
  }

  return { canon, fromKunci };
});
