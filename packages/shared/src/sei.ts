// Leitura de um documento do SEI (UH6): o que a API sugere para preencher a nova demanda.
// Nada é gravado na leitura: a gestora confere os campos no formulário antes de criar a demanda.

/** Limite do texto colado na leitura (um ofício longo tem poucas dezenas de milhares de caracteres). */
export const TAMANHO_MAXIMO_TEXTO_SEI = 50_000;

/** De onde veio o conteúdo lido. */
export type FonteLeituraSei = 'texto' | 'pdf' | 'imagem';

export interface LeituraDocumentoSei {
  fonte: FonteLeituraSei;
  /** Se a IA participou da leitura. Sem ela, só as regras fixas (processo, datas, tipo e assunto rotulado). */
  usouIa: boolean;
  campos: {
    /** Órgão já cadastrado que enviou o documento, ou null se não foi reconhecido. */
    demandanteId: number | null;
    /** Nome do órgão como lido no documento: serve para cadastrar um órgão novo quando o id é null. */
    orgaoLido: string | null;
    processoSei: string | null;
    /** Data do documento ("AAAA-MM-DD"), usada como data de recebimento. */
    recebidaEm: string | null;
    /** Prazo indicado no documento ("AAAA-MM-DD"). Null: o formulário aplica o prazo padrão. */
    prazo: string | null;
    tipoDocumento: string | null;
    numeroDocumento: string | null;
    /** Assunto pronto para o formulário, com a referência do documento antes ("[Ofício 12/2026] ..."). */
    assunto: string | null;
  };
  /** O que a gestora deve conferir com atenção (ex.: órgão não cadastrado, processo já usado). */
  avisos: string[];
}
