// A deliberately restricted C#-style expression language, NOT a C# compiler.
// Never evaluates arbitrary source, accesses objects or invokes functions.
const OPS = /^(?:\|\||&&|==|!=|<=|>=|[+*/%<>!()\-])/;
const prec = new Map([['||',1],['&&',2],['==',3],['!=',3],['<',4],['>',4],['<=',4],['>=',4],['+',5],['-',5],['*',6],['/',6],['%',6]]);
function lex(s) {
  if (typeof s !== 'string' || s.length > 240) throw Error('Use an expression of at most 240 characters.');
  const out = [];
  while (s.length) {
    const w = s.match(/^\s+/); if (w) { s=s.slice(w[0].length); continue; }
    const m=s.match(/^(?:[A-Za-z_][A-Za-z_0-9]*|\d+(?:\.\d+)?)/) || s.match(OPS);
    if (!m) throw Error('Unsupported syntax. Use variables, numbers, Boolean values and operators only.');
    out.push(m[0]); s=s.slice(m[0].length);
    if (out.length > 100) throw Error('Expression is too long.');
  }
  return out;
}
export function compile(source, allowed) {
  const tokens=lex(source); let i=0;
  function atom() {
    const t=tokens[i++];
    if (t==='(') { const e=parse(1); if(tokens[i++]!==')') throw Error('Missing closing parenthesis.'); return e; }
    if (t==='!' || t==='-') return {op:t==='!'?'not':'neg',a:atom()};
    if (t==='true'||t==='false') return {value:t==='true'};
    if (/^\d/.test(t||'')) return {value:Number(t)};
    if (allowed.includes(t)) return {name:t};
    throw Error(t ? 'Unknown variable or unexpected token: '+t : 'Expected an expression.');
  }
  function parse(min) {
    let left=atom();
    while ((prec.get(tokens[i]) || 0)>=min) {
      const op=tokens[i++]; left={op,a:left,b:parse(prec.get(op)+1)};
    }
    return left;
  }
  const ast=parse(1);
  if(i!==tokens.length) throw Error('Unexpected token: '+tokens[i]);
  return vars=>evaluate(ast,vars);
}
const bool=x=>{if(typeof x!=='boolean')throw Error('Logical operators require Boolean values.');return x};
const num=x=>{if(typeof x!=='number'||!Number.isFinite(x))throw Error('Arithmetic requires finite numbers.');return x};
function evaluate(n,v) {
  if ('value' in n) return n.value;
  if ('name' in n) return v[n.name];
  const a=evaluate(n.a,v);
  if(n.op==='not')return !bool(a);
  if(n.op==='neg')return -num(a);
  if(n.op==='&&')return bool(a)&&bool(evaluate(n.b,v));
  if(n.op==='||')return bool(a)||bool(evaluate(n.b,v));
  const b=evaluate(n.b,v);
  switch(n.op) {
    case '==': case '!=': if(typeof a!==typeof b)throw Error('Compare values of the same type.');return n.op==='=='?a===b:a!==b;
    case '<':return num(a)<num(b);case '>':return num(a)>num(b);
    case '<=':return num(a)<=num(b);case '>=':return num(a)>=num(b);
    case '+':return num(a)+num(b);case '-':return num(a)-num(b);
    case '*':return num(a)*num(b);
    case '/':case '%':if(num(b)===0)throw Error('Cannot divide by zero.');return n.op==='/'?num(a)/b:num(a)%b;
    default:throw Error('Unsupported operator.');
  }
}
