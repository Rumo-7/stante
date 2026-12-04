import { hojeNoFuso, prazoPadrao, type LeituraDocumentoSei } from '@stante/shared';

/** Campos do formulário de nova demanda (todos em texto, como ficam nos inputs). */
export interface CamposNovaDemanda {
  demandanteId: string;
  outroNome: string;
  assunto: string;
  fiscalId: string;
  prazo: string;
  processoSei: string;
  recebidaEm: string;
}

export type CampoNovaDemanda = keyof CamposNovaDemanda;

export interface ResultadoAplicado {
  campos: CamposNovaDemanda;
  /** Campos que vieram do documento, para a tela destacar o que deve ser conferido. */
  preenchidos: CampoNovaDemanda[];
  /** O prazo foi lido no documento (e não calculado): não deve acompanhar a data de recebimento. */
  prazoDoDocumento: boolean;
}

/**
 * Aplica ao formulário o que a leitura do SEI achou. Só troca o que foi encontrado: o que a
 * pessoa escreveu (inclusive o fiscal) fica. A exceção são os campos de uma leitura anterior
 * que ela não mexeu (`daLeituraAnterior`): se o documento novo não os traz, voltam a ficar
 * vazios, para não misturar dois documentos. Sem prazo no documento, vale o padrão contado
 * a partir do recebimento (ou de hoje), como no cadastro manual.
 */
export function aplicarLeitura(
  atual: CamposNovaDemanda,
  leitura: LeituraDocumentoSei,
  hoje: string = hojeNoFuso(),
  daLeituraAnterior: CampoNovaDemanda[] = [],
): ResultadoAplicado {
  const lidos = leitura.campos;
  const campos = { ...atual };
  for (const campo of daLeituraAnterior) campos[campo] = '';
  const preenchidos: CampoNovaDemanda[] = [];

  if (lidos.demandanteId !== null) {
    campos.demandanteId = String(lidos.demandanteId);
    campos.outroNome = '';
    preenchidos.push('demandanteId');
  } else if (lidos.orgaoLido) {
    // Órgão que ainda não está cadastrado: vai como "Outro", com o nome lido
    campos.demandanteId = 'outro';
    campos.outroNome = lidos.orgaoLido;
    preenchidos.push('demandanteId', 'outroNome');
  }

  if (lidos.assunto) {
    campos.assunto = lidos.assunto;
    preenchidos.push('assunto');
  }
  if (lidos.processoSei) {
    campos.processoSei = lidos.processoSei;
    preenchidos.push('processoSei');
  }
  if (lidos.recebidaEm) {
    campos.recebidaEm = lidos.recebidaEm;
    preenchidos.push('recebidaEm');
  }

  campos.prazo = lidos.prazo ?? prazoPadrao(campos.recebidaEm || hoje);
  if (lidos.prazo) preenchidos.push('prazo');

  return { campos, preenchidos, prazoDoDocumento: lidos.prazo !== null };
}

const TIPOS_ANEXAVEIS = ['application/pdf', 'image/png', 'image/jpeg'];
const EXTENSOES_ANEXAVEIS = /\.(pdf|png|jpe?g)$/i;

/** O documento lido pode virar anexo? (A API aceita PDF, PNG e JPG; WEBP, por exemplo, não.) */
export function podeAnexar(arquivo: Pick<File, 'name' | 'type'>): boolean {
  return arquivo.type ? TIPOS_ANEXAVEIS.includes(arquivo.type) : EXTENSOES_ANEXAVEIS.test(arquivo.name);
}

const TIPOS_DE_IMAGEM = ['image/png', 'image/jpeg', 'image/webp'];

/** O arquivo pode ser lido? PDF sempre; imagem só com a leitura de imagens disponível. */
export function tipoDeLeitura(arquivo: Pick<File, 'name' | 'type'>): 'pdf' | 'imagem' | null {
  if (arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name)) return 'pdf';
  if (TIPOS_DE_IMAGEM.includes(arquivo.type) || /\.(png|jpe?g|webp)$/i.test(arquivo.name)) return 'imagem';
  return null;
}
