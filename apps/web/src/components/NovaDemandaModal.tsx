import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import {
  criarDemandaSchema,
  DIAS_PRAZO_PADRAO,
  hojeNoFuso,
  prazoPadrao,
  type LeituraDocumentoSei,
} from '@stante/shared';
import { criarDemandante, useCriarDemanda, useDemandantes } from '../api/demandas';
import { mensagemDeErro } from '../api/cliente';
import { useConfiguracaoSei } from '../api/sei';
import { useUsuarioLogado } from '../auth/rotas';
import { aplicarLeitura, podeAnexar, type CampoNovaDemanda, type CamposNovaDemanda } from '../util/sei';
import { Modal } from './Modal';
import { PreenchimentoSei } from './PreenchimentoSei';
import { SeletorFiscal } from './SeletorFiscal';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
/** Campos de um formulário novo: o prazo já vem calculado a partir de hoje e pode ser ajustado. */
const camposIniciais = (): CamposNovaDemanda => ({
  demandanteId: '',
  outroNome: '',
  assunto: '',
  fiscalId: '',
  prazo: prazoPadrao(hojeNoFuso()),
  processoSei: '',
  recebidaEm: '',
});

/** Formulário de nova demanda, usado no dashboard e na tela de demandas. */
export function NovaDemandaModal({ onFechar }: { onFechar: () => void }) {
  const usuario = useUsuarioLogado();
  const ehGestor = usuario.perfil === 'gestor';
  const clienteQuery = useQueryClient();

  const demandantes = useDemandantes();
  const criarDemanda = useCriarDemanda();

  const configuracaoSei = useConfiguracaoSei(ehGestor);

  const [campos, setCampos] = useState(camposIniciais);
  // Enquanto a pessoa não mexe no prazo, ele acompanha a data de recebimento
  const [prazoEditado, setPrazoEditado] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Leitura do SEI (UH6): o que veio do documento fica destacado até a pessoa mexer no campo
  const [leitura, setLeitura] = useState<LeituraDocumentoSei | null>(null);
  const [preenchidos, setPreenchidos] = useState<CampoNovaDemanda[]>([]);
  const [anexoSei, setAnexoSei] = useState<File | null>(null);

  const conferir = (campo: CampoNovaDemanda) => setPreenchidos((atual) => atual.filter((c) => c !== campo));
  const classeLido = (campo: CampoNovaDemanda) => (preenchidos.includes(campo) ? 'campo-lido' : undefined);

  const alterar = (campo: CampoNovaDemanda) => (e: { target: { value: string } }) => {
    conferir(campo);
    setCampos((atual) => ({ ...atual, [campo]: e.target.value }));
  };

  const alterarPrazo = (e: { target: { value: string } }) => {
    conferir('prazo');
    setPrazoEditado(true);
    setCampos((atual) => ({ ...atual, prazo: e.target.value }));
  };

  const alterarRecebimento = (e: { target: { value: string } }) => {
    conferir('recebidaEm');
    const recebidaEm = e.target.value;
    setCampos((atual) => ({
      ...atual,
      recebidaEm,
      prazo: prazoEditado ? atual.prazo : prazoPadrao(recebidaEm || hojeNoFuso()),
    }));
  };

  function aoLerDocumento(lida: LeituraDocumentoSei, arquivo: File | null) {
    // O que veio da leitura anterior e ninguém mexeu é trocado (ou limpo) pelo documento novo
    const resultado = aplicarLeitura(campos, lida, hojeNoFuso(), preenchidos);
    setCampos(resultado.campos);
    setPreenchidos(resultado.preenchidos);
    // Prazo lido no documento não deve mudar se a data de recebimento for ajustada depois
    setPrazoEditado(resultado.prazoDoDocumento);
    setLeitura(lida);
    setAnexoSei(arquivo && podeAnexar(arquivo) ? arquivo : null);
    setMensagem(null);
  }

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    setMensagem(null);

    const outroOrgao = campos.demandanteId === 'outro';
    if (outroOrgao && !campos.outroNome.trim()) {
      setMensagem('Digite o nome do órgão.');
      return;
    }

    // Valida tudo antes de cadastrar um órgão novo, para não deixar órgão solto se o resto falhar
    const previa = criarDemandaSchema.safeParse({
      demandanteId: outroOrgao ? 1 : campos.demandanteId,
      assunto: campos.assunto,
      fiscalId: campos.fiscalId,
      prazo: campos.prazo,
      processoSei: campos.processoSei,
      recebidaEm: campos.recebidaEm,
    });
    if (!previa.success) {
      setMensagem(previa.error.issues[0]?.message ?? 'Dados inválidos.');
      return;
    }

    const todosOsAnexos = anexoSei ? [anexoSei, ...arquivos] : arquivos;
    const grande = todosOsAnexos.find((arquivo) => arquivo.size > TAMANHO_MAXIMO);
    if (grande) {
      setMensagem(`"${grande.name}" passa de 10 MB.`);
      return;
    }

    setEnviando(true);
    try {
      let demandanteId = campos.demandanteId;
      if (outroOrgao) {
        const novo = await criarDemandante(campos.outroNome.trim());
        demandanteId = String(novo.id);
        await clienteQuery.invalidateQueries({ queryKey: ['demandantes'] });
      }

      const formulario = new FormData();
      formulario.append('demandanteId', demandanteId);
      formulario.append('assunto', campos.assunto.trim());
      if (ehGestor && campos.fiscalId) formulario.append('fiscalId', campos.fiscalId);
      formulario.append('prazo', campos.prazo);
      if (campos.processoSei.trim()) formulario.append('processoSei', campos.processoSei.trim());
      if (campos.recebidaEm) formulario.append('recebidaEm', campos.recebidaEm);
      todosOsAnexos.forEach((arquivo) => formulario.append('anexos', arquivo));

      await criarDemanda.mutateAsync(formulario);
      onFechar();
    } catch (erro) {
      setMensagem(mensagemDeErro(erro));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nova Demanda" onFechar={onFechar}>
      <form onSubmit={aoEnviar} noValidate>
          {ehGestor && <PreenchimentoSei configuracao={configuracaoSei.data} onLido={aoLerDocumento} />}

          {leitura && (
            <div className="sei-resultado" role="status">
              <strong>
                Campos preenchidos a partir do documento{leitura.usouIa ? ', com ajuda da IA' : ''}. Confira antes de
                criar.
              </strong>
              {leitura.avisos.length > 0 && (
                <ul>
                  {leitura.avisos.map((aviso) => (
                    <li key={aviso}>{aviso}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="field-group">
            <label htmlFor="demandante">Demandante</label>
            <select
              id="demandante"
              className={classeLido('demandanteId')}
              value={campos.demandanteId}
              onChange={alterar('demandanteId')}
              required
            >
              <option value="" disabled>
                {demandantes.isPending ? 'Carregando…' : 'Selecione o órgão'}
              </option>
              {demandantes.data?.map((demandante) => (
                <option key={demandante.id} value={demandante.id}>
                  {demandante.nome}
                </option>
              ))}
              <option value="outro">Outro</option>
            </select>
          </div>

          {campos.demandanteId === 'outro' && (
            <div className="field-group">
              <label htmlFor="outro-orgao">Qual órgão?</label>
              <input
                type="text"
                id="outro-orgao"
                className={classeLido('outroNome')}
                placeholder="Digite o nome do órgão"
                value={campos.outroNome}
                onChange={alterar('outroNome')}
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="assunto">Assunto</label>
            <input
              type="text"
              id="assunto"
              className={classeLido('assunto')}
              placeholder="Ex: Laudo de insalubridade — Empresa X"
              value={campos.assunto}
              onChange={alterar('assunto')}
              required
            />
          </div>

          {ehGestor && (
            <div className="field-group">
              <label htmlFor="fiscal">Fiscal responsável</label>
              <SeletorFiscal
                id="fiscal"
                valor={campos.fiscalId}
                aoMudar={(fiscalId) => setCampos((atual) => ({ ...atual, fiscalId }))}
                demandanteId={
                  campos.demandanteId && campos.demandanteId !== 'outro' ? Number(campos.demandanteId) : null
                }
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="processo-sei">Processo SEI (opcional)</label>
            <input
              type="text"
              id="processo-sei"
              className={classeLido('processoSei')}
              placeholder="Ex: 25000.012345/2026-11"
              value={campos.processoSei}
              onChange={alterar('processoSei')}
            />
          </div>

          <div className="field-group">
            <label htmlFor="recebida-em">Data de recebimento (opcional)</label>
            <input
              type="date"
              id="recebida-em"
              className={classeLido('recebidaEm')}
              value={campos.recebidaEm}
              max={hojeNoFuso()}
              onChange={alterarRecebimento}
            />
          </div>

          <div className="field-group">
            <label htmlFor="prazo">Prazo</label>
            <input
              type="date"
              id="prazo"
              className={classeLido('prazo')}
              value={campos.prazo}
              onChange={alterarPrazo}
              required
            />
            <small className="campo-dica">
              {preenchidos.includes('prazo')
                ? 'Prazo indicado no documento.'
                : `Calculado automaticamente: ${DIAS_PRAZO_PADRAO} dias a partir ${campos.recebidaEm ? 'do recebimento' : 'de hoje'}.`}{' '}
              Ajuste se o órgão indicou outra data.
            </small>
          </div>

          <div className="field-group">
            <label htmlFor="anexos">Anexos (PDF, DOC, DOCX, PNG ou JPG)</label>
            <input
              type="file"
              id="anexos"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={(e) => setArquivos(Array.from(e.target.files ?? []))}
            />
            {anexoSei && (
              <small className="campo-dica">
                O documento lido (<strong>{anexoSei.name}</strong>) também será anexado.{' '}
                <button type="button" className="link-botao" onClick={() => setAnexoSei(null)}>
                  Não anexar
                </button>
              </small>
            )}
          </div>

          {!ehGestor && (
            <p className="modal-dica">
              A demanda será registrada como aberta em campo e ficará em análise até um gestor validá-la.
            </p>
          )}

          <p className={`form-message ${mensagem ? 'error' : ''}`} role="alert">
            {mensagem}
          </p>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={enviando}>
              {enviando ? 'Criando…' : 'Criar demanda'}
            </button>
          </div>
      </form>
    </Modal>
  );
}
