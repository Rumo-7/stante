import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import type { LeituraDocumentoSei } from '@stante/shared';
import { mensagemDeErro } from '../api/cliente';
import { useLerDocumentoSei, type ConfiguracaoSei } from '../api/sei';
import { tipoDeLeitura } from '../util/sei';
import { formatarTamanho } from '../util/tamanho';

type Modo = 'arquivo' | 'texto';

/**
 * Leitura de um documento do SEI (UH6): a gestora envia o print, o PDF ou o texto do documento,
 * e o formulário da nova demanda é preenchido para ela conferir. Nada é gravado aqui.
 */
export function PreenchimentoSei({
  configuracao,
  onLido,
}: {
  configuracao: ConfiguracaoSei | undefined;
  onLido: (leitura: LeituraDocumentoSei, arquivo: File | null) => void;
}) {
  const ler = useLerDocumentoSei();
  const idArquivo = useId();
  const idTexto = useId();
  const inputArquivo = useRef<HTMLInputElement>(null);

  const [modo, setModo] = useState<Modo>('arquivo');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);

  const leImagens = configuracao?.leImagens ?? false;

  function escolher(novo: File | null) {
    setErro(null);
    if (!novo) return;
    const tipo = tipoDeLeitura(novo);
    if (!tipo) {
      setErro('Envie um print (PNG, JPG ou WEBP) ou o PDF do documento.');
      return;
    }
    if (tipo === 'imagem' && !leImagens) {
      setErro('A leitura de prints precisa da IA, que não está configurada. Envie o PDF ou cole o texto.');
      return;
    }
    setModo('arquivo');
    setArquivo(novo);
  }

  // Print copiado (ex.: Win+Shift+S) e colado com Ctrl+V em qualquer ponto do formulário.
  // Colar dentro de um campo de texto continua colando texto normalmente.
  useEffect(() => {
    function aoColar(evento: ClipboardEvent) {
      const imagem = [...(evento.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!imagem) return;
      evento.preventDefault();
      // O nome do print colado é genérico ("image.png"): um nome claro ajuda quando vira anexo
      escolher(new File([imagem], `print-sei.${imagem.type.split('/')[1] ?? 'png'}`, { type: imagem.type }));
    }
    document.addEventListener('paste', aoColar);
    return () => document.removeEventListener('paste', aoColar);
    // "escolher" só depende de leImagens (o resto são setters estáveis)
  }, [leImagens]);

  function aoSoltar(evento: DragEvent) {
    evento.preventDefault();
    setArrastando(false);
    escolher(evento.dataTransfer.files[0] ?? null);
  }

  async function lerDocumento() {
    setErro(null);
    const documento = modo === 'arquivo' ? (arquivo ? { arquivo } : null) : texto.trim() ? { texto } : null;
    if (!documento) {
      setErro(modo === 'arquivo' ? 'Escolha o arquivo ou cole o print.' : 'Cole o texto do documento.');
      return;
    }
    try {
      const leitura = await ler.mutateAsync(documento);
      onLido(leitura, modo === 'arquivo' ? arquivo : null);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    }
  }

  return (
    <section className="sei-leitura" aria-label="Preencher a partir do SEI">
      <div className="sei-leitura-cabecalho">
        <strong>Preencher a partir do SEI</strong>
        <div className="sei-modos" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'arquivo'}
            className={modo === 'arquivo' ? 'ativo' : ''}
            onClick={() => setModo('arquivo')}
          >
            Print ou PDF
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'texto'}
            className={modo === 'texto' ? 'ativo' : ''}
            onClick={() => setModo('texto')}
          >
            Colar texto
          </button>
        </div>
      </div>

      {modo === 'arquivo' ? (
        <div
          className={`sei-zona ${arrastando ? 'arrastando' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={aoSoltar}
        >
          {arquivo ? (
            <span>
              <strong>{arquivo.name}</strong> ({formatarTamanho(arquivo.size)}){' '}
              <button type="button" className="link-botao" onClick={() => setArquivo(null)}>
                trocar
              </button>
            </span>
          ) : (
            <span>
              {leImagens ? 'Cole o print (Ctrl+V), arraste o arquivo aqui ou ' : 'Arraste o PDF aqui ou '}
              <button type="button" className="link-botao" onClick={() => inputArquivo.current?.click()}>
                escolha o arquivo
              </button>
            </span>
          )}
          <input
            ref={inputArquivo}
            id={idArquivo}
            type="file"
            hidden
            accept={leImagens ? '.pdf,.png,.jpg,.jpeg,.webp' : '.pdf'}
            onChange={(e) => {
              escolher(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>
      ) : (
        <div className="field-group sei-texto">
          <label htmlFor={idTexto} className="visualmente-oculto">
            Texto do documento
          </label>
          <textarea
            id={idTexto}
            rows={5}
            placeholder="No SEI, abra o documento, selecione tudo (Ctrl+A), copie (Ctrl+C) e cole aqui."
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </div>
      )}

      {configuracao && !configuracao.iaDisponivel && (
        <small className="campo-dica">
          A IA não está configurada: PDF e texto são lidos só pelas regras fixas (processo, datas, tipo e assunto
          rotulado).
        </small>
      )}

      {erro && (
        <p className="form-message error" role="alert">
          {erro}
        </p>
      )}

      <button type="button" className="btn-secondary sei-botao" onClick={lerDocumento} disabled={ler.isPending}>
        {ler.isPending ? 'Lendo o documento…' : 'Ler documento'}
      </button>
    </section>
  );
}
