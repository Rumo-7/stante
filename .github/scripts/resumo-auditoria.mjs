// Transforma a saída de "npm audit --json" numa tabela Markdown para o resumo do job.
// Uso: npm audit --json --omit=dev | node .github/scripts/resumo-auditoria.mjs >> "$GITHUB_STEP_SUMMARY"
import { readFileSync } from 'node:fs';

const ORDEM = ['critical', 'high', 'moderate', 'low', 'info'];
const ROTULOS = { critical: '🔴 crítica', high: '🟠 alta', moderate: '🟡 moderada', low: '🔵 baixa', info: 'info' };

// Títulos de avisos podem ter <Link> ou |, que quebrariam a tabela Markdown
const escapar = (texto) => texto.replace(/[<>|]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '|': '\\|' })[c]);

const entrada = readFileSync(0, 'utf8');
let relatorio;
try {
  relatorio = JSON.parse(entrada);
} catch {
  console.log('## Auditoria de dependências\n\nNão foi possível ler a saída do npm audit.');
  process.exit(0);
}

const vulnerabilidades = Object.values(relatorio.vulnerabilities ?? {});
const linhas = ['## Auditoria de dependências (produção)', ''];

if (vulnerabilidades.length === 0) {
  linhas.push('✅ Nenhuma vulnerabilidade conhecida.');
  console.log(linhas.join('\n'));
  process.exit(0);
}

const totais = relatorio.metadata?.vulnerabilities ?? {};
linhas.push(
  ORDEM.filter((nivel) => totais[nivel])
    .map((nivel) => `${ROTULOS[nivel]}: **${totais[nivel]}**`)
    .join(' · '),
  '',
  '| Pacote | Severidade | Direta? | Problema | Correção |',
  '|---|---|---|---|---|',
);

vulnerabilidades.sort((a, b) => ORDEM.indexOf(a.severity) - ORDEM.indexOf(b.severity));
for (const v of vulnerabilidades) {
  // "via" mistura avisos (objetos) e nomes de pacotes vulneráveis por baixo (strings)
  const avisos = v.via.filter((item) => typeof item === 'object');
  const problema = avisos.length
    ? avisos.map((aviso) => `[${escapar(aviso.title)}](${aviso.url})`).join('<br>')
    : `via ${v.via.join(', ')}`;

  let correcao = 'sem correção';
  // true = o npm resolve dentro da faixa do package.json, mas às vezes rebaixando versões: confira o lock
  if (v.fixAvailable === true) correcao = '`npm audit fix` (confira o lock)';
  else if (v.fixAvailable) {
    const { name, version, isSemVerMajor } = v.fixAvailable;
    correcao = `${name}@${version}${isSemVerMajor ? ' (major)' : ''}`;
  }

  linhas.push(`| ${v.name} | ${ROTULOS[v.severity]} | ${v.isDirect ? 'sim' : 'não'} | ${problema} | ${correcao} |`);
}

console.log(linhas.join('\n'));
