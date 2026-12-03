// Regras fixas da leitura de documentos do SEI (UH6): o que dá para tirar do texto sem IA.
// Número de processo e datas têm formato previsível, então aqui a regra é mais confiável que a IA
// (e não custa nada). Funções puras, sem banco e sem rede: testadas sem Postgres.

import { adicionarDias, dataIsoValida, TAMANHO_MAXIMO_PROCESSO_SEI } from '@stante/shared';
import { normalizar } from '../importacao/analisar';

export interface Registro {
  id: number;
  nome: string;
}

const limpar = (valor: string) => valor.replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------- processo

// Rotulado: "Processo nº 25000.012345/2026-11", "Processo SEI 6012345.000123/2026-07", "NUP: ..."
const PROCESSO_ROTULADO =
  /(?:processo(?:\s+sei)?|nup)\s*(?:n(?:[º°o.]|úmero|umero)*)?\s*[:.]?\s*(\d[\d.\-/]{6,}\d)/i;
// Sem rótulo, só o formato do NUP federal (5 + 6 + ano + dígito verificador), que é inconfundível
const NUP = /\b\d{5}\.\d{6}\/\d{4}-\d{2}\b/;

/** Número do processo SEI no texto, ou null. Prefere o que vem rotulado como "processo". */
export function encontrarProcessoSei(texto: string): string | null {
  const rotulado = PROCESSO_ROTULADO.exec(texto)?.[1];
  const processo = rotulado ?? NUP.exec(texto)?.[0] ?? null;
  return processo && processo.length <= TAMANHO_MAXIMO_PROCESSO_SEI ? processo : null;
}

// ---------------------------------------------------------------- datas

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};
const NOMES_DOS_MESES = Object.keys(MESES).join('|');

function paraIso(dia: string | number, mes: string | number, ano: string | number): string | null {
  const anoTexto = String(ano).length === 2 ? `20${ano}` : String(ano);
  const iso = `${anoTexto}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  return dataIsoValida(iso) ? iso : null;
}

// Rodapé que o SEI põe em todo documento: "Documento assinado eletronicamente por Fulano, Cargo, em 03/12/2026, às 10:21"
const ASSINATURA_SEI = /assinado\s+eletronicamente\s+por[\s\S]{0,300}?,\s*em\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
// Cabeçalho ou fecho do ofício: "Recife, 3 de dezembro de 2026" (procurado no texto normalizado)
const DATA_POR_EXTENSO = new RegExp(`\\b(\\d{1,2}) de (${NOMES_DOS_MESES}) de (\\d{4})\\b`);

/** Data do documento: a da assinatura eletrônica do SEI ou, sem ela, a primeira data por extenso. */
export function encontrarDataDoDocumento(texto: string): string | null {
  const assinatura = ASSINATURA_SEI.exec(texto);
  if (assinatura) {
    const [, dia, mes, ano] = assinatura as unknown as [string, string, string, string];
    const iso = paraIso(dia, mes, ano);
    if (iso) return iso;
  }
  const extenso = DATA_POR_EXTENSO.exec(normalizar(texto));
  if (extenso) {
    const [, dia, mes, ano] = extenso as unknown as [string, string, string, string];
    return paraIso(dia, MESES[mes]!, ano);
  }
  return null;
}

// ---------------------------------------------------------------- prazo

export interface PrazoLido {
  prazo: string;
  aviso?: string;
}

/** Soma dias úteis (segunda a sexta). Feriados ficam de fora: quem usa é avisado para conferir. */
export function adicionarDiasUteis(dataIso: string, dias: number): string {
  let data = dataIso;
  let restantes = dias;
  while (restantes > 0) {
    data = adicionarDias(data, 1);
    const diaDaSemana = new Date(`${data}T00:00:00Z`).getUTCDay();
    if (diaDaSemana !== 0 && diaDaSemana !== 6) restantes -= 1;
  }
  return data;
}

/** Prazo a partir de uma quantidade de dias, corridos ou úteis, contados de `base`. */
export function prazoEmDias(base: string, dias: number, uteis: boolean): PrazoLido {
  if (!uteis) return { prazo: adicionarDias(base, dias) };
  return {
    prazo: adicionarDiasUteis(base, dias),
    aviso: `Prazo de ${dias} dias úteis contado sem considerar feriados: confira a data.`,
  };
}

// No texto normalizado: "no prazo de 15 (quinze) dias úteis" -> "no prazo de 15 quinze dias uteis"
const PRAZO_EM_DIAS = /\bprazo(?: [a-z]+){0,2}? de (\d{1,3})(?: [a-z]+){0,3}? dias( uteis)?\b/;
// "até 15/12/2026", "até o dia 15/12/2026" ou "até 15 de dezembro de 2026"
const PRAZO_DATA = /\bate (?:o dia |a data de )?(\d{1,2}) (\d{1,2}) (\d{4})\b/;
const PRAZO_DATA_EXTENSO = new RegExp(`\\bate (?:o dia |a data de )?(\\d{1,2}) de (${NOMES_DOS_MESES}) de (\\d{4})\\b`);

/**
 * Prazo indicado no documento, ou null. Uma data limite explícita vale mais que "N dias".
 * Os dias contam a partir de `base` (a data do documento ou, sem ela, hoje).
 */
export function encontrarPrazo(texto: string, base: string): PrazoLido | null {
  const normalizado = normalizar(texto);

  const data = PRAZO_DATA.exec(normalizado);
  const extenso = PRAZO_DATA_EXTENSO.exec(normalizado);
  const explicito = data
    ? paraIso(data[1]!, data[2]!, data[3]!)
    : extenso
      ? paraIso(extenso[1]!, MESES[extenso[2]!]!, extenso[3]!)
      : null;
  if (explicito && explicito >= base) return { prazo: explicito };

  const emDias = PRAZO_EM_DIAS.exec(normalizado);
  if (emDias) {
    const dias = Number(emDias[1]);
    if (dias > 0 && dias <= 365) return prazoEmDias(base, dias, Boolean(emDias[2]));
  }
  return null;
}

// ---------------------------------------------------------------- tipo e número do documento

// Nome como deve aparecer, pela forma normalizada
const TIPOS_DE_DOCUMENTO: Record<string, string> = {
  'oficio circular': 'Ofício Circular',
  oficio: 'Ofício',
  'memorando circular': 'Memorando Circular',
  memorando: 'Memorando',
  requisicao: 'Requisição',
  'notificacao recomendatoria': 'Notificação Recomendatória',
  notificacao: 'Notificação',
  recomendacao: 'Recomendação',
  despacho: 'Despacho',
  solicitacao: 'Solicitação',
  requerimento: 'Requerimento',
  intimacao: 'Intimação',
  mandado: 'Mandado',
};

const TIPO_E_NUMERO =
  /\b(of[ií]cio(?:\s+circular)?|memorando(?:\s+circular)?|requisi[çc][ãa]o|notifica[çc][ãa]o(?:\s+recomendat[óo]ria)?|recomenda[çc][ãa]o|despacho|solicita[çc][ãa]o|requerimento|intima[çc][ãa]o|mandado)\s+(?:n(?:[º°o.]|úmero|umero)*\s*)?(\d[\w.\-/]*)/i;

/** "OFÍCIO Nº 123/2026-MPT" -> { tipo: "Ofício", numero: "123/2026-MPT" }. O primeiro do texto é o do cabeçalho. */
export function encontrarTipoENumero(texto: string): { tipo: string; numero: string } | null {
  const achado = TIPO_E_NUMERO.exec(texto);
  if (!achado) return null;
  const tipo = TIPOS_DE_DOCUMENTO[normalizar(achado[1]!)];
  const numero = achado[2]!.replace(/[.\-/]+$/, '');
  return tipo ? { tipo, numero } : null;
}

/** Nome do tipo com a grafia padrão, se for um tipo conhecido ("OFICIO" -> "Ofício"); senão, o texto limpo. */
export function grafiaDoTipo(tipo: string): string {
  return TIPOS_DE_DOCUMENTO[normalizar(tipo)] ?? limpar(tipo);
}

// ---------------------------------------------------------------- assunto

const ASSUNTO_ROTULADO = /^[ \t]*assunto[ \t]*:[ \t]*(.+)$/im;
export const TAMANHO_MAXIMO_RESUMO = 300;

/** A linha "Assunto: ..." que ofícios costumam trazer, ou null. */
export function encontrarAssuntoRotulado(texto: string): string | null {
  const assunto = ASSUNTO_ROTULADO.exec(texto)?.[1];
  return assunto ? limpar(assunto).slice(0, TAMANHO_MAXIMO_RESUMO) || null : null;
}

// ---------------------------------------------------------------- órgão

/** Formas de procurar um órgão: nome completo, nome sem a sigla e a sigla entre parênteses. */
function chavesDoOrgao(nome: string): string[] {
  const chaves = [normalizar(nome), normalizar(nome.replace(/\([^)]*\)/g, ''))];
  for (const [, sigla] of nome.matchAll(/\(([^)]+)\)/g)) chaves.push(normalizar(sigla ?? ''));
  // Siglas de 1 ou 2 letras dariam falso positivo em qualquer texto
  return [...new Set(chaves)].filter((chave) => chave.length >= 3);
}

/**
 * Órgão cadastrado citado no texto. O remetente costuma estar no cabeçalho, então vale o
 * que aparece primeiro; empate na mesma posição fica com a forma mais longa (mais específica).
 */
export function encontrarOrgaoNoTexto(texto: string, orgaos: Registro[]): Registro | null {
  const normalizado = ` ${normalizar(texto)} `;
  let melhor: { orgao: Registro; posicao: number; tamanho: number } | null = null;

  for (const orgao of orgaos) {
    for (const chave of chavesDoOrgao(orgao.nome)) {
      const posicao = normalizado.indexOf(` ${chave} `);
      if (posicao < 0) continue;
      if (!melhor || posicao < melhor.posicao || (posicao === melhor.posicao && chave.length > melhor.tamanho)) {
        melhor = { orgao, posicao, tamanho: chave.length };
      }
    }
  }
  return melhor?.orgao ?? null;
}
