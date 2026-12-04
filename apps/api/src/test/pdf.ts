/**
 * PDF mínimo e válido, montado na hora, para os testes de leitura de documentos.
 * Sem `linhas`, a página fica sem texto, como uma digitalização. Só caracteres ASCII.
 */
export function pdfComTexto(linhas: string[] = []): Buffer {
  const escapar = (texto: string) => texto.replace(/[\\()]/g, (c) => `\\${c}`);
  const conteudo = linhas.length
    ? ['BT', '/F1 11 Tf', '14 TL', '50 790 Td', ...linhas.map((linha) => `(${escapar(linha)}) Tj T*`), 'ET'].join('\n')
    : '';

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((objeto, indice) => {
    posicoes.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
  });
  const inicioXref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += posicoes.map((posicao) => `${String(posicao).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
