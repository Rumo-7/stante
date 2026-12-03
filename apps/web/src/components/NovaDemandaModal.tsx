import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { criarDemandaSchema, DIAS_PRAZO_PADRAO, hojeNoFuso, prazoPadrao } from '@stante/shared';
import { criarDemandante, useCriarDemanda, useDemandantes } from '../api/demandas';
import { mensagemDeErro } from '../api/cliente';
import { useUsuarioLogado } from '../auth/rotas';
import { Modal } from './Modal';
import { SeletorFiscal } from './SeletorFiscal';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
/** Campos de um formulário novo: o prazo já vem calculado a partir de hoje e pode ser ajustado. */
const camposIniciais = () => ({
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

  const [campos, setCampos] = useState(camposIniciais);
  // Enquanto a pessoa não mexe no prazo, ele acompanha a data de recebimento
  const [prazoEditado, setPrazoEditado] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const alterar = (campo: keyof ReturnType<typeof camposIniciais>) => (e: { target: { value: string } }) =>
    setCampos((atual) => ({ ...atual, [campo]: e.target.value }));

  const alterarPrazo = (e: { target: { value: string } }) => {
    setPrazoEditado(true);
    setCampos((atual) => ({ ...atual, prazo: e.target.value }));
  };

  const alterarRecebimento = (e: { target: { value: string } }) => {
    const recebidaEm = e.target.value;
    setCampos((atual) => ({
      ...atual,
      recebidaEm,
      prazo: prazoEditado ? atual.prazo : prazoPadrao(recebidaEm || hojeNoFuso()),
    }));
  };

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

    const grande = arquivos.find((arquivo) => arquivo.size > TAMANHO_MAXIMO);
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
      arquivos.forEach((arquivo) => formulario.append('anexos', arquivo));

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
          <div className="field-group">
            <label htmlFor="demandante">Demandante</label>
            <select id="demandante" value={campos.demandanteId} onChange={alterar('demandanteId')} required>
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
              value={campos.recebidaEm}
              max={hojeNoFuso()}
              onChange={alterarRecebimento}
            />
          </div>

          <div className="field-group">
            <label htmlFor="prazo">Prazo</label>
            <input type="date" id="prazo" value={campos.prazo} onChange={alterarPrazo} required />
            <small className="campo-dica">
              Calculado automaticamente: {DIAS_PRAZO_PADRAO} dias a partir {campos.recebidaEm ? 'do recebimento' : 'de hoje'}.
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
