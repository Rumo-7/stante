import { ErroHttp } from '../http/erros';
import type { GeradorDeTexto, MensagemIA, RespostaIA } from '../modules/relatorios/gerador';

/** Gerador de IA para testes: devolve um texto pronto (ou falha) e guarda as mensagens recebidas. */
export class GeradorFalso implements GeradorDeTexto {
  readonly modelo = 'modelo-de-teste';
  readonly chamadas: MensagemIA[][] = [];

  constructor(private readonly resposta: string | ErroHttp) {}

  async gerar(mensagens: MensagemIA[]): Promise<RespostaIA> {
    this.chamadas.push(mensagens);
    if (this.resposta instanceof ErroHttp) throw this.resposta;
    return { texto: this.resposta, modelo: this.modelo, tokensEntrada: 10, tokensSaida: 10 };
  }
}
