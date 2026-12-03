import { useMutation, useQuery } from '@tanstack/react-query';
import type { LeituraDocumentoSei } from '@stante/shared';
import { api } from './cliente';

export interface ConfiguracaoSei {
  /** A IA ajuda a ler PDFs e textos (sem ela, só as regras fixas). */
  iaDisponivel: boolean;
  /** Prints (imagens) só são lidos com o modelo de visão configurado. */
  leImagens: boolean;
}

/** Só o gestor lê documentos do SEI: para os outros perfis a consulta não é feita. */
export const useConfiguracaoSei = (habilitado: boolean) =>
  useQuery({
    queryKey: ['sei', 'configuracao'],
    queryFn: () => api.get<ConfiguracaoSei>('/demandas/sei/configuracao'),
    enabled: habilitado,
    staleTime: Infinity,
  });

export type DocumentoSei = { arquivo: File } | { texto: string };

/** Lê o print, o PDF ou o texto do documento e devolve os campos sugeridos. Não grava nada. */
export const useLerDocumentoSei = () =>
  useMutation({
    mutationFn: (documento: DocumentoSei) => {
      const formulario = new FormData();
      if ('arquivo' in documento) formulario.append('arquivo', documento.arquivo);
      else formulario.append('texto', documento.texto);
      return api.post<LeituraDocumentoSei>('/demandas/sei/leitura', formulario);
    },
  });
