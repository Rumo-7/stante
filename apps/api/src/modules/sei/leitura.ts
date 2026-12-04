// Leitura de um documento do SEI (UH6): junta as regras fixas (extracao.ts) com a IA.
//
// Quem decide cada campo:
// - processo SEI e datas: a regra fixa; a IA só completa o que a regra não achou;
// - órgão, tipo, número e assunto: a IA, que entende quem é o remetente e resume o pedido;
//   sem IA, a regra fixa ainda tenta (órgão cadastrado citado no texto, "Assunto:", "Ofício nº").
// Nada é gravado: o resultado preenche o formulário, e a gestora confere antes de criar a demanda.

import type { FonteLeituraSei, LeituraDocumentoSei } from '@stante/shared';
import { dataIsoValida } from '@stante/shared';
import { ErroHttp } from '../../http/erros';
import { comReferencia, criarBusca } from '../importacao/analisar';
import type { GeradorDeTexto, MensagemIA } from '../relatorios/gerador';
import {
  encontrarAssuntoRotulado,
  encontrarDataDoDocumento,
  encontrarOrgaoNoTexto,
  encontrarPrazo,
  encontrarProcessoSei,
  encontrarTipoENumero,
  grafiaDoTipo,
  prazoEmDias,
  TAMANHO_MAXIMO_RESUMO,
  type PrazoLido,
  type Registro,
} from './extracao';

/** Quanto do texto vai para a IA: o que importa está no começo do documento. */
const TEXTO_MAXIMO_PARA_IA = 12_000;
const TAMANHO_MAXIMO_ASSUNTO = 500;

export type EntradaLeitura =
  | { fonte: 'texto' | 'pdf'; texto: string }
  /** Print, ou a primeira página de um PDF digitalizado, como data URL. */
  | { fonte: FonteLeituraSei; imagem: string };

export interface ContextoLeitura {
  /** Hoje no fuso do negócio ("AAAA-MM-DD"). */
  hoje: string;
  demandantes: Registro[];
  unidade: string;
  gerador: GeradorDeTexto | null;
  geradorVisao: GeradorDeTexto | null;
}

/** O que a IA devolve, já conferido: campo ausente ou de tipo errado vira null. */
export interface RespostaIA {
  orgao: string | null;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  assunto: string | null;
  processoSei: string | null;
  dataDocumento: string | null;
  prazoData: string | null;
  prazoDias: number | null;
  prazoDiasUteis: boolean;
  transcricao: string | null;
}

// ---------------------------------------------------------------- IA

export function montarMensagens(entrada: EntradaLeitura, demandantes: Registro[], unidade: string): MensagemIA[] {
  const ehImagem = 'imagem' in entrada;
  const instrucoes = [
    `Você lê documentos oficiais (ofícios, memorandos, requisições) recebidos pela ${unidade} pelo sistema SEI`,
    'e extrai os dados para cadastrar uma demanda. Responda APENAS com um objeto JSON, sem texto antes ou depois,',
    'com estas chaves:',
    `- "orgao": nome do órgão que ENVIOU o documento (o remetente, nunca a ${unidade}, que é a destinatária).`,
    '  Se for um dos órgãos cadastrados listados, use exatamente o nome da lista.',
    '- "tipoDocumento": tipo do documento (ex.: Ofício, Memorando, Requisição, Notificação).',
    '- "numeroDocumento": número do documento como aparece (ex.: 123/2026).',
    '- "assunto": resumo objetivo, em uma frase de até 200 caracteres, do que o órgão pede.',
    '  Não inclua nomes de pessoas, CPF nem informações de saúde de trabalhadores.',
    '- "processoSei": número do processo SEI, se aparecer.',
    '- "dataDocumento": data do documento, no formato AAAA-MM-DD.',
    '- "prazoData": data limite para a resposta (AAAA-MM-DD), se o documento indicar uma data.',
    '- "prazoDias": quantidade de dias para responder (número), se o documento indicar o prazo em dias.',
    '- "prazoDiasUteis": true se esse prazo for em dias úteis; senão, false.',
    ...(ehImagem ? ['- "transcricao": o texto do documento como aparece na imagem (até 4000 caracteres).'] : []),
    'Use null para o que não estiver no documento. Não invente dados.',
  ].join('\n');

  const orgaos = demandantes.length
    ? `Órgãos cadastrados: ${demandantes.map((d) => d.nome).join('; ')}`
    : 'Nenhum órgão cadastrado ainda.';

  if (ehImagem) {
    return [
      { role: 'system', content: instrucoes },
      {
        role: 'user',
        content: [
          { type: 'text', text: `${orgaos}\n\nO documento está na imagem a seguir.` },
          { type: 'image_url', image_url: { url: entrada.imagem } },
        ],
      },
    ];
  }
  const texto = entrada.texto.slice(0, TEXTO_MAXIMO_PARA_IA);
  return [
    { role: 'system', content: instrucoes },
    { role: 'user', content: `${orgaos}\n\nDocumento:\n<<<\n${texto}\n>>>` },
  ];
}

const textoOuNull = (valor: unknown, maximo = 500): string | null =>
  typeof valor === 'string' && valor.trim() !== '' && valor.trim().toLowerCase() !== 'null'
    ? valor.replace(/\s+/g, ' ').trim().slice(0, maximo)
    : null;

const dataOuNull = (valor: unknown): string | null => {
  const texto = textoOuNull(valor, 10);
  return texto && dataIsoValida(texto) ? texto : null;
};

/** Lê o JSON da resposta da IA, aceitando cercas de código e texto em volta. */
export function interpretarResposta(texto: string): RespostaIA {
  const inicio = texto.indexOf('{');
  const fim = texto.lastIndexOf('}');
  let bruto: unknown = null;
  if (inicio >= 0 && fim > inicio) {
    try {
      bruto = JSON.parse(texto.slice(inicio, fim + 1));
    } catch {
      bruto = null;
    }
  }
  if (!bruto || typeof bruto !== 'object') {
    throw new ErroHttp(502, 'A IA devolveu uma resposta que não deu para ler. Tente de novo.');
  }
  const r = bruto as Record<string, unknown>;
  const dias = typeof r.prazoDias === 'string' ? Number(r.prazoDias) : r.prazoDias;
  return {
    orgao: textoOuNull(r.orgao, 200),
    tipoDocumento: textoOuNull(r.tipoDocumento, 60),
    numeroDocumento: textoOuNull(r.numeroDocumento, 60),
    assunto: textoOuNull(r.assunto, TAMANHO_MAXIMO_RESUMO),
    processoSei: textoOuNull(r.processoSei, 60),
    dataDocumento: dataOuNull(r.dataDocumento),
    prazoData: dataOuNull(r.prazoData),
    prazoDias: typeof dias === 'number' && Number.isInteger(dias) && dias > 0 && dias <= 365 ? dias : null,
    prazoDiasUteis: r.prazoDiasUteis === true || r.prazoDiasUteis === 'true',
    // A transcrição não passa pelo limite curto: é nela que as regras fixas procuram processo e datas
    transcricao: typeof r.transcricao === 'string' ? r.transcricao.slice(0, 20_000) : null,
  };
}

// ---------------------------------------------------------------- junção

/** Junta regras fixas e IA no resultado final. Pura: recebe o texto e a resposta da IA prontos. */
export function combinar(
  fonte: FonteLeituraSei,
  texto: string,
  ia: RespostaIA | null,
  contexto: Pick<ContextoLeitura, 'hoje' | 'demandantes'>,
  avisosIniciais: string[] = [],
): LeituraDocumentoSei {
  const avisos = [...avisosIniciais];

  // Processo SEI: regra fixa no texto; senão, a IA (passando pela mesma regra quando possível)
  const processoSei =
    encontrarProcessoSei(texto) ??
    (ia?.processoSei ? (encontrarProcessoSei(`processo ${ia.processoSei}`) ?? ia.processoSei) : null);
  if (!processoSei) avisos.push('Número do processo SEI não encontrado no documento.');

  // Data do documento = data de recebimento (não pode estar no futuro)
  let recebidaEm = encontrarDataDoDocumento(texto) ?? ia?.dataDocumento ?? null;
  if (recebidaEm && recebidaEm > contexto.hoje) {
    avisos.push('A data lida no documento está no futuro e foi descartada: informe a data de recebimento.');
    recebidaEm = null;
  } else if (!recebidaEm) {
    avisos.push('Data do documento não encontrada: informe a data de recebimento.');
  }

  // Prazo: regra fixa; senão, a IA. Os dias contam da data do documento (ou de hoje)
  const base = recebidaEm ?? contexto.hoje;
  let prazoLido: PrazoLido | null = encontrarPrazo(texto, base);
  if (!prazoLido && ia?.prazoData && ia.prazoData >= base) prazoLido = { prazo: ia.prazoData };
  if (!prazoLido && ia?.prazoDias) prazoLido = prazoEmDias(base, ia.prazoDias, ia.prazoDiasUteis);
  if (prazoLido?.aviso) avisos.push(prazoLido.aviso);

  // Órgão: o nome dado pela IA, procurado entre os cadastrados; senão, um cadastrado citado no texto
  let demandanteId: number | null = null;
  let orgaoLido: string | null = ia?.orgao ?? null;
  if (orgaoLido) {
    const achado = criarBusca(contexto.demandantes)(orgaoLido);
    if ('registro' in achado) {
      demandanteId = achado.registro.id;
      orgaoLido = achado.registro.nome;
    }
  }
  if (demandanteId === null) {
    const citado = encontrarOrgaoNoTexto(texto, contexto.demandantes);
    // Sem nome da IA, ou com um nome que não está cadastrado, um órgão cadastrado citado no texto é o melhor palpite
    if (citado && !orgaoLido) {
      demandanteId = citado.id;
      orgaoLido = citado.nome;
    }
  }
  if (demandanteId === null) {
    avisos.push(
      orgaoLido
        ? `O órgão "${orgaoLido}" não está cadastrado: confira o nome, que será cadastrado como novo ao criar a demanda.`
        : 'Não foi possível identificar o órgão que enviou o documento: selecione-o.',
    );
  } else if (!ia?.orgao) {
    avisos.push('Órgão identificado por ser citado no documento: confira se é ele o remetente.');
  }

  // Tipo, número e assunto
  const tipoENumero = encontrarTipoENumero(texto);
  const tipoDocumento = ia?.tipoDocumento ? grafiaDoTipo(ia.tipoDocumento) : (tipoENumero?.tipo ?? null);
  const numeroDocumento = ia?.numeroDocumento ?? tipoENumero?.numero ?? null;
  const resumo = ia?.assunto ?? encontrarAssuntoRotulado(texto);
  if (!resumo) avisos.push('Assunto não identificado: escreva o assunto da demanda.');
  const referenciaOuResumo = comReferencia(tipoDocumento, numeroDocumento, resumo ?? '');
  const assunto = referenciaOuResumo ? referenciaOuResumo.slice(0, TAMANHO_MAXIMO_ASSUNTO) : null;

  return {
    fonte,
    usouIa: ia !== null,
    campos: {
      demandanteId,
      orgaoLido,
      processoSei,
      recebidaEm,
      prazo: prazoLido?.prazo ?? null,
      tipoDocumento,
      numeroDocumento,
      assunto,
    },
    avisos,
  };
}

// ---------------------------------------------------------------- leitura

/** Lê o documento: texto com IA (se houver) e regras fixas; imagem só com o modelo de visão. */
export async function lerDocumentoSei(
  entrada: EntradaLeitura,
  contexto: ContextoLeitura,
): Promise<LeituraDocumentoSei> {
  const mensagens = montarMensagens(entrada, contexto.demandantes, contexto.unidade);

  if ('imagem' in entrada) {
    if (!contexto.geradorVisao) {
      throw new ErroHttp(
        503,
        'A leitura de imagens precisa da IA, que não está configurada neste ambiente. Envie o PDF ou cole o texto do documento.',
      );
    }
    const ia = interpretarResposta((await contexto.geradorVisao.gerar(mensagens)).texto);
    return combinar(entrada.fonte, ia.transcricao ?? '', ia, contexto);
  }

  if (!contexto.gerador) {
    return combinar(entrada.fonte, entrada.texto, null, contexto, [
      'A IA não está configurada: os campos foram lidos só pelas regras fixas. Confira com atenção.',
    ]);
  }
  try {
    const ia = interpretarResposta((await contexto.gerador.gerar(mensagens)).texto);
    return combinar(entrada.fonte, entrada.texto, ia, contexto);
  } catch (erro) {
    // Com texto em mãos, uma falha da IA não impede a leitura: as regras fixas seguem valendo
    if (!(erro instanceof ErroHttp)) throw erro;
    return combinar(entrada.fonte, entrada.texto, null, contexto, [
      `A IA não ajudou nesta leitura (${erro.message}) Os campos foram lidos só pelas regras fixas.`,
    ]);
  }
}
