export const clean = (val: any) => {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === 'number') return val;
  const str = String(val).trim();
  if (str.includes(',')) return parseFloat(str.replace(/\./g, '').replace(',', '.')) || 0;
  return parseFloat(str) || 0;
};

export const mCPF = (v: string) => {
  if (!v) return "";
  return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
};

export const mWhatsApp = (v: string) => {
  if (!v) return "";
  let val = v.replace(/\D/g, "");
  if (val.length === 0) return "";
  if (val.length <= 2) return `(${val}`;
  if (val.length <= 7) return `(${val.substring(0, 2)}) ${val.substring(2)}`;
  return `(${val.substring(0, 2)}) ${val.substring(2, 7)}-${val.substring(7, 11)}`;
};

export const calcularIdade = (data: string) => {
  if (!data) return "--";
  const nasc = new Date(data);
  const hoje = new Date();
  let idade = hoje.getFullYear() - nasc.getFullYear();
  if (hoje.getMonth() < nasc.getMonth() || (hoje.getMonth() === nasc.getMonth() && hoje.getDate() < nasc.getDate())) {
    idade--;
  }
  return `${idade} anos`;
};

export const abrirWhatsApp = (numero: any) => {
  if (!numero) return;
  const apenasNumeros = String(numero).replace(/\D/g, '');
  window.open(`https://wa.me/55${apenasNumeros}`, '_blank');
};

/**
 * Calcula a média anual substituindo, quando aplicável, a menor nota de cada
 * par bimestral pela nota de recuperação correspondente.
 *
 * R1 pode substituir a menor entre B1 e B2, desde que R1 seja maior.
 * R2 pode substituir a menor entre B3 e B4, desde que R2 seja maior.
 * A média final é a soma das quatro notas consideradas dividida por 4.
 *
 * Notas bimestrais não preenchidas continuam contando como zero, mantendo
 * o comportamento anterior. Nos campos de recuperação, zero ou vazio
 * significa que não houve recuperação e, portanto, não substitui a nota.
 */
export const obterMediaFinal = (n: any) => {
  const numeroNota = (valor: any): number | null => {
    if (valor === null || valor === undefined || String(valor).trim() === "") {
      return null;
    }

    const convertido = Number(String(valor).trim().replace(",", "."));
    return Number.isFinite(convertido) ? convertido : null;
  };

  const b1 = numeroNota(n?.bimestre1) ?? 0;
  const b2 = numeroNota(n?.bimestre2) ?? 0;
  const b3 = numeroNota(n?.bimestre3) ?? 0;
  const b4 = numeroNota(n?.bimestre4) ?? 0;

  const recuperacao1 = numeroNota(n?.recuperacao1);
  const recuperacao2 = numeroNota(n?.recuperacao2);

  // Mantém a maior nota original e só troca a menor quando a recuperação
  // tiver sido realizada (nota maior que zero) e superar essa menor nota.
  const menorB1B2 = Math.min(b1, b2);
  const maiorB1B2 = Math.max(b1, b2);
  const notaR1Considerada =
    recuperacao1 !== null && recuperacao1 > 0 && recuperacao1 > menorB1B2
      ? recuperacao1
      : menorB1B2;

  const menorB3B4 = Math.min(b3, b4);
  const maiorB3B4 = Math.max(b3, b4);
  const notaR2Considerada =
    recuperacao2 !== null && recuperacao2 > 0 && recuperacao2 > menorB3B4
      ? recuperacao2
      : menorB3B4;

  const somaNotasConsideradas =
    maiorB1B2 + notaR1Considerada + maiorB3B4 + notaR2Considerada;

  return (somaNotasConsideradas / 4).toFixed(1);
};

export const extrairFormaPagamento = (detalhes: any) => {
  if (!detalhes) return null;
  const metodos = Object.keys(detalhes).filter(key => parseFloat(detalhes[key]) > 0 && key !== 'historico_parciais' && key !== 'forma_geradora' && key !== 'ids_origem' && key !== 'e_subtracao' && key !== 'credito_utilizado_nesta_parcela');
  return metodos.length > 0 ? metodos.join(" + ").toUpperCase() : null;
};

export const SENHA_MESTRA = "1234";
export const mesesAno = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
