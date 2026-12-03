import { z } from 'zod';
import { idOpcional } from './ids';
import { dataIsoValida, STATUS_EXIBICAO } from './prazo';

const MSG_OBRIGATORIOS = 'Preencha demandante, assunto e prazo.';

const idObrigatorio = (mensagemInvalido: string) =>
  z.preprocess(
    (valor) => (typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor),
    z
      .number({ required_error: MSG_OBRIGATORIOS, invalid_type_error: mensagemInvalido })
      .int(mensagemInvalido)
      .positive(mensagemInvalido),
  );

const vazioParaUndefined = (valor: unknown) => (valor === '' ? undefined : valor);

const prazo = z
  .string({ required_error: MSG_OBRIGATORIOS, invalid_type_error: 'Informe um prazo válido (AAAA-MM-DD).' })
  .refine(dataIsoValida, 'Informe um prazo válido (AAAA-MM-DD).');

const assunto = z
  .string({ required_error: MSG_OBRIGATORIOS })
  .trim()
  .min(1, MSG_OBRIGATORIOS)
  .max(500, 'O assunto deve ter no máximo 500 caracteres.');

/** Status que podem ser definidos manualmente. "em_analise" só sai via validação do gestor. */
export const STATUS_EDITAVEIS = ['aberta', 'em_andamento', 'concluida'] as const;

const ORDEM_ETAPAS: Record<string, number> = {
  aberta: 0,
  em_andamento: 1,
  concluida: 2,
};

/** Indica se a mudança de status retorna a demanda para uma etapa anterior do fluxo. */
export function ehRetornoDeEtapa(de: string, para: string): boolean {
  const origem = ORDEM_ETAPAS[de];
  const destino = ORDEM_ETAPAS[para];
  if (origem === undefined || destino === undefined) return false;
  return destino < origem;
}

/** Tamanho máximo do número de processo do SEI (folga para os formatos de órgãos diferentes). */
export const TAMANHO_MAXIMO_PROCESSO_SEI = 60;

const textoVazioParaUndefined = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() === '' ? undefined : valor;

const processoSei = z.preprocess(
  textoVazioParaUndefined,
  z
    .string({ invalid_type_error: 'Processo SEI inválido.' })
    .trim()
    .max(TAMANHO_MAXIMO_PROCESSO_SEI, `O processo SEI deve ter no máximo ${TAMANHO_MAXIMO_PROCESSO_SEI} caracteres.`)
    .optional(),
);

const recebidaEm = z.preprocess(
  vazioParaUndefined,
  z
    .string({ invalid_type_error: 'Data de recebimento inválida (use AAAA-MM-DD).' })
    .refine(dataIsoValida, 'Data de recebimento inválida (use AAAA-MM-DD).')
    .optional(),
);

export const criarDemandaSchema = z.object({
  demandanteId: idObrigatorio('Demandante inválido.'),
  assunto,
  fiscalId: idOpcional,
  /** Opcional: sem prazo informado, o servidor aplica o prazo padrão a partir do recebimento (ou da entrada). */
  prazo: z.preprocess(vazioParaUndefined, prazo.optional()),
  /** Número do processo no SEI, quando a demanda chegou por lá. Único entre as demandas. */
  processoSei,
  /** Dia em que o órgão enviou a demanda; pode ser anterior ao cadastro no Stante. */
  recebidaEm,
});

export const atualizarDemandaSchema = z
  .object({
    status: z.enum(STATUS_EDITAVEIS, { errorMap: () => ({ message: 'Status inválido.' }) }).optional(),
    fiscalId: idOpcional,
    prazo: prazo.optional(),
    assunto: assunto.optional(),
    /** Obrigatório (e só o gestor pode) ao reabrir uma demanda concluída; fica registrado no histórico. */
    motivo: z.string().trim().max(500, 'O motivo deve ter no máximo 500 caracteres.').optional(),
    /** Obrigatória ao retornar a demanda para uma etapa anterior; fica registrada no histórico. */
    justificativa: z.string().trim().max(500, 'A justificativa deve ter no máximo 500 caracteres.').optional(),
  })
  .refine(
    // O motivo sozinho não é uma alteração: ele só acompanha uma mudança de status
    (dados) => [dados.status, dados.fiscalId, dados.prazo, dados.assunto].some((valor) => valor !== undefined),
    { message: 'Nada para atualizar.' },
  );

export const validarDemandaSchema = z.object({
  fiscalId: idOpcional,
  prazo: prazo.optional(),
});

const MSG_MOTIVO_CICLO = 'Campo obrigatório: informe o motivo do novo ciclo.';

/**
 * Novo ciclo (reincidência) de uma demanda concluída. Só o motivo é obrigatório:
 * assunto e fiscal são herdados da demanda original, e o prazo segue o padrão.
 */
export const novoCicloSchema = z.object({
  motivo: z
    .string({ required_error: MSG_MOTIVO_CICLO, invalid_type_error: MSG_MOTIVO_CICLO })
    .trim()
    .min(3, MSG_MOTIVO_CICLO)
    .max(500, 'O motivo deve ter no máximo 500 caracteres.'),
  assunto: assunto.optional(),
  fiscalId: idOpcional,
  prazo: z.preprocess(vazioParaUndefined, prazo.optional()),
});

const dataOpcional = z.preprocess(
  vazioParaUndefined,
  z.string().refine(dataIsoValida, 'Data inválida (use AAAA-MM-DD).').optional(),
);

const idDeFiltro = (mensagem: string) =>
  z.preprocess(
    vazioParaUndefined,
    z.coerce.number({ invalid_type_error: mensagem }).int(mensagem).positive(mensagem).optional(),
  );

const listarBase = z.object({
  // Período do PRAZO da demanda
  de: dataOpcional,
  ate: dataOpcional,
  // Período de CADASTRO (quando a demanda entrou no sistema)
  criadasDe: dataOpcional,
  criadasAte: dataOpcional,
  status: z.preprocess(
    vazioParaUndefined,
    z.enum(STATUS_EXIBICAO, { errorMap: () => ({ message: 'Status inválido.' }) }).optional(),
  ),
  busca: z.preprocess(vazioParaUndefined, z.string().trim().max(100).optional()),
  fiscalId: idDeFiltro('Fiscal inválido.'),
  demandanteId: idDeFiltro('Órgão inválido.'),
  // "recentes" ordena pelas últimas cadastradas (padrão: pelo prazo, mais próximo primeiro)
  ordenar: z.preprocess(
    vazioParaUndefined,
    z.enum(['prazo', 'recentes'], { errorMap: () => ({ message: 'Ordenação inválida.' }) }).optional(),
  ),
  // "true" = só demandas formais em andamento (abertas ou em andamento): fora as concluídas e as em análise
  ativas: z.preprocess(
    vazioParaUndefined,
    z.enum(['true'], { errorMap: () => ({ message: 'Valor inválido para "ativas".' }) }).optional(),
  ),
  // Página (a partir de 1). Sem "limite", cada página tem 20 itens.
  pagina: z.preprocess(
    vazioParaUndefined,
    z.coerce
      .number({ invalid_type_error: 'Página inválida.' })
      .int('Página inválida.')
      .min(1, 'Página inválida.')
      .max(100_000, 'Página inválida.')
      .optional(),
  ),
  limite: z.preprocess(
    vazioParaUndefined,
    z.coerce
      .number({ invalid_type_error: 'Limite inválido.' })
      .int('Limite inválido.')
      .min(1, 'Limite inválido.')
      .max(500, 'O limite máximo é 500.')
      .optional(),
  ),
});

const MSG_PERIODO = 'A data inicial não pode ser depois da final.';

export const listarDemandasQuerySchema = listarBase
  .refine((q) => !q.de || !q.ate || q.de <= q.ate, { message: MSG_PERIODO, path: ['ate'] })
  .refine((q) => !q.criadasDe || !q.criadasAte || q.criadasDe <= q.criadasAte, {
    message: MSG_PERIODO,
    path: ['criadasAte'],
  });

/**
 * Filtros do dashboard. O período é o de CADASTRO ("recebidas entre"): vale para os indicadores
 * e as listas, mas não para a tendência mensal, que é sempre a série dos últimos meses.
 */
export const dashboardQuerySchema = z
  .object({
    de: dataOpcional,
    ate: dataOpcional,
    fiscalId: listarBase.shape.fiscalId,
    demandanteId: listarBase.shape.demandanteId,
  })
  .refine((q) => !q.de || !q.ate || q.de <= q.ate, { message: MSG_PERIODO, path: ['ate'] });

/** Período de cadastro usado nas estatísticas por órgão. */
export const periodoQuerySchema = z
  .object({ de: dataOpcional, ate: dataOpcional })
  .refine((q) => !q.de || !q.ate || q.de <= q.ate, { message: MSG_PERIODO, path: ['ate'] });

export type CriarDemandaInput = z.infer<typeof criarDemandaSchema>;
export type AtualizarDemandaInput = z.infer<typeof atualizarDemandaSchema>;
export type ValidarDemandaInput = z.infer<typeof validarDemandaSchema>;
export type NovoCicloInput = z.infer<typeof novoCicloSchema>;
export type ListarDemandasQuery = z.infer<typeof listarDemandasQuerySchema>;
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
