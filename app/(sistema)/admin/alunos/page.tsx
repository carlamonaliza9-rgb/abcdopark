"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { AlunosHeader } from "@/app/(sistema)/dashboard/alunos/_components/AlunosHeader";
import { AlunoCard } from "@/app/(sistema)/dashboard/alunos/_components/AlunoCard";
import { FichaAlunoModal } from "@/app/(sistema)/dashboard/alunos/_components/FichaAlunoModal";
import { FormAlunoModal } from "@/app/(sistema)/dashboard/alunos/_components/FormAlunoModal";
import { ModalPagamento } from "@/app/(sistema)/dashboard/financeiro/_components/ModalPagamento";

export default function AlunosAdminPage() {
  const router = useRouter();
  const [modalAberto, setModalAberto] = useState(false);
  const [modoEdicao, setModoEdicao] = useState(false);
  const [alunos, setAlunos] = useState<any[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [verificandoAcesso, setVerificandoAcesso] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [cargo, setCargo] = useState<string | null>(null); 
  const [busca, setBusca] = useState("");
  const [modalListaAlunos, setModalListaAlunos] = useState(false);
  const [alunoPendenteMatricula, setAlunoPendenteMatricula] = useState<any | null>(null);
  const [modalConfirmacaoMatricula, setModalConfirmacaoMatricula] = useState(false);
  const [confirmandoMatricula, setConfirmandoMatricula] = useState(false);
  const [anoLetivoMatricula, setAnoLetivoMatricula] = useState("2027");
  const [turmaMatricula, setTurmaMatricula] = useState("");
  const [turnoMatricula, setTurnoMatricula] = useState("");
  const [mensalidadeIntegralMatricula, setMensalidadeIntegralMatricula] = useState("");
  const [descontoMatricula, setDescontoMatricula] = useState("0");
  const [taxaMatriculaNova, setTaxaMatriculaNova] = useState("");
  const [diaVencimentoMatricula, setDiaVencimentoMatricula] = useState("10");
  const [cobrarPapelariaNova, setCobrarPapelariaNova] = useState(true);
  const [cobrarLivrosNovo, setCobrarLivrosNovo] = useState(true);
  const [observacoesMatriculaNova, setObservacoesMatriculaNova] = useState("");
  
  // --- CONTROLE DE ABAS DE STATUS ---
  const [abaAtiva, setAbaAtiva] = useState<'ativos' | 'transferidos'>('ativos');
  
  // ESTADO DO CAIXA DO PDV
  const [caixaAtual, setCaixaAtual] = useState<any>(null);

  // --- ESTADOS DOS CAMPOS ---
  const [idEdicao, setIdEdicao] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [cpfAluno, setCpfAluno] = useState("");
  const [turma, setTurma] = useState("");
  const [turno, setTurno] = useState("");
  const [sexo, setSexo] = useState("");

  const [cep, setCep] = useState("");
  const [endereco, setEndereco] = useState("");
  const [numero, setNumero] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  
  const [responsavel, setResponsavel] = useState("");
  const [parentesco1, setParentesco1] = useState("Mãe");
  const [cpfResponsavel, setCpfResponsavel] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [emailResponsavel, setEmailResponsavel] = useState("");
  const [profissaoResponsavel, setProfissaoResponsavel] = useState(""); 
  
  const [responsavel2, setResponsavel2] = useState("");
  const [parentesco2, setParentesco2] = useState("Pai");
  const [cpfResponsavel2, setCpfResponsavel2] = useState("");
  const [whatsapp2, setWhatsapp2] = useState("");
  const [emailResponsavel2, setEmailResponsavel2] = useState("");
  const [profissaoResponsavel2, setProfissaoResponsavel2] = useState(""); 

  const [responsavel3, setResponsavel3] = useState("");
  const [parentesco3, setParentesco3] = useState("");
  const [whatsapp3, setWhatsapp3] = useState("");
  const [emailResponsavel3, setEmailResponsavel3] = useState("");

  const [valor, setValor] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [temAlergia, setTemAlergia] = useState(false);
  const [alergiaDescricao, setAlergiaDescricao] = useState("");
  const [eAutista, setEAutista] = useState(false);
  const [observacoes, setObservacoes] = useState(""); 
  const [arquivoFoto, setArquivoFoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [historico, setHistorico] = useState<any[]>([]);
  const [verHistorico, setVerHistorico] = useState(false);
  const [verBoletim, setVerBoletim] = useState(false);
  const [notes, setNotas] = useState<any[]>([]);
  const [anoBoletimAtivo, setAnoBoletimAtivo] = useState("2026"); 

  const [modalPgtoAberto, setModalPgtoAberto] = useState(false);
  const [idPagamentoEdicao, setIdPagamentoEdicao] = useState<string | null>(null);
  const [dataPagamento, setDataPagamento] = useState("");
  const [tipoPagamento, setTipoPagamento] = useState("mensalidade");
  const [descricaoOutro, setDescricaoOutro] = useState("");
  const [mesReferencia, setMesReferencia] = useState("");
  
  const [pagamentosMetodos, setPagamentosMetodos] = useState<any>({ 
    pix: "", dinheiro: "", credito: "", debito: "", boleto: "", credito_aluno: "", multa: "", desconto: "", juros_cartao: "", parcelas: "1" 
  });

  const SENHA_MESTRA = "1234";
  const mesesAno = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  
  const ehVisitante = cargo === "Visitante"; 

  useEffect(() => { 
    async function verificarAcesso() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");

      setUserEmail(user.email || null);
      
      const { data: perfil } = await supabase.from('perfis').select('cargo').eq('id', user.id).single();
      const cargoAtual = perfil?.cargo || null;
      setCargo(cargoAtual);
      
      const temAcesso = cargoAtual === 'Admin' || cargoAtual === 'Visitante';
      if (!temAcesso) return router.push("/dashboard");

      await buscarAlunos();
      
      // BUSCA O CAIXA ABERTO NO PDV
      const { data: sessoesAtivas } = await supabase.from('sessoes_caixa').select('*').eq('status', 'aberto').order('data_abertura', { ascending: false }).limit(1);
      setCaixaAtual(sessoesAtivas && sessoesAtivas.length > 0 ? sessoesAtivas[0] : null);

      setVerificandoAcesso(false);
    }
    verificarAcesso();
  }, [router]);

  const mWhatsApp = (v: string) => {
    if (!v) return "";
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/^(\d{2})(\d)/g, "($1) $2");
      v = v.replace(/(\d{5})(\d)/, "$1-$2");
    }
    return v;
  };

  const mCPF = (v: string) => {
    if (!v) return "";
    v = v.replace(/\D/g, "");
    v = v.replace(/(\d{3})(\d)/, "$1.$2");
    v = v.replace(/(\d{3})(\d)/, "$1.$2");
    v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    return v;
  };

  const calcularIdade = (dataNasc: string) => {
    if (!dataNasc) return "--";
    const hoje = new Date();
    const nacimiento = new Date(dataNasc);
    let idade = hoje.getFullYear() - nacimiento.getFullYear();
    const m = hoje.getMonth() - nacimiento.getMonth();
    if (m < 0 || (m === 0 && hoje.getDate() < nacimiento.getDate())) idade--;
    return `${idade} ${idade === 1 ? 'ano' : 'anos'}`;
  };

  const obterCorTurma = (turmaNome: string) => {
    const cores: any = { 
      "Maternal": "#B9E2F5", "Jardim I": "#C2F0D5", "Jardim II": "#F7C8E0",
      "1º Ano": "#D7C0F0", "2º Ano": "#F9D9B4", "3º Ano": "#C5C5FC",
      "4º Ano": "#B4EAEA", "5º Ano": "#F9E89D"
    };
    return cores[turmaNome] || "#ffffff";
  };

  async function buscarAlunos() {
    const { data } = await supabase.from('alunos').select('*').order('nome', { ascending: true });
    if (data) setAlunos(data);
  }

  // Lista de alunos da Base Ativa: exclui transferidos, seguindo o filtro já usado nesta página.
  const ordemTurmasLista = ["Maternal", "Jardim I", "Jardim II", "1º Ano", "2º Ano", "3º Ano", "4º Ano", "5º Ano"];

  function obterAlunosParaLista() {
    return alunos
      .filter((aluno) => aluno.status !== "transferido" && String(aluno.nome || "").trim() !== "")
      .map((aluno) => ({ nome: String(aluno.nome).trim(), turma: String(aluno.turma || "").trim() }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
  }

  function organizarListaPorTurma() {
    const lista = obterAlunosParaLista();
    const turmas = ordemTurmasLista.filter((nomeTurma) => lista.some((aluno) => aluno.turma === nomeTurma));
    const outras = [...new Set(lista.map((aluno) => aluno.turma).filter((t) => t && !ordemTurmasLista.includes(t)))]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));

    return [...turmas, ...outras].map((nomeTurma) => ({
      turma: nomeTurma,
      alunos: lista.filter((aluno) => aluno.turma === nomeTurma)
    }));
  }

  function gerarPDFListaAlunos(tipo: "geral" | "turma") {
    const doc = new jsPDF();
    const lista = obterAlunosParaLista();
    let y = 20;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("ABC DO PARK", 18, y);
    y += 10;

    const estiloTabela = {
      theme: "grid" as const,
      styles: {
        font: "helvetica",
        fontSize: 10,
        cellPadding: 3,
        lineColor: [190, 200, 210] as [number, number, number],
        lineWidth: 0.2,
        textColor: [35, 45, 55] as [number, number, number]
      },
      columnStyles: {
        0: { cellWidth: "auto" as const, minCellHeight: 9 }
      },
      margin: { left: 18, right: 18 }
    };

    if (tipo === "geral") {
      autoTable(doc, {
        ...estiloTabela,
        startY: y,
        body: lista.map((aluno) => [aluno.nome])
      });
    } else {
      organizarListaPorTurma().forEach((grupo) => {
        const finalY = (doc as any).lastAutoTable?.finalY;
        if (finalY) y = finalY + 9;
        if (y > 265) {
          doc.addPage();
          y = 20;
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.text(grupo.turma, 18, y);
        y += 3;

        autoTable(doc, {
          ...estiloTabela,
          startY: y,
          body: grupo.alunos.map((aluno) => [aluno.nome]),
          margin: { left: 18, right: 18 }
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      });
    }

    if (lista.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.text("Nenhum aluno matriculado encontrado.", 18, y);
    }

    doc.save(tipo === "geral" ? "Lista_Geral_de_Alunos.pdf" : "Lista_de_Alunos_por_Turma.pdf");
    setModalListaAlunos(false);
  }

  function baixarWordListaAlunos(tipo: "geral" | "turma") {
    const escapar = (valor: string) => valor.replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const lista = obterAlunosParaLista();

    const tabela = (nomes: string[]) => `
      <table>
        <tbody>
          ${nomes.map((nome) => `<tr><td>${escapar(nome)}</td></tr>`).join("")}
        </tbody>
      </table>`;

    const conteudo = tipo === "geral"
      ? tabela(lista.map((aluno) => aluno.nome))
      : organizarListaPorTurma().map((grupo) =>
          `<h2>${escapar(grupo.turma)}</h2>${tabela(grupo.alunos.map((aluno) => aluno.nome))}`
        ).join("");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @page { margin: 2cm; }
      body { font-family: Arial, sans-serif; font-size: 11pt; color: #111; }
      h1 { font-size: 16pt; text-align: center; margin-bottom: 18pt; }
      h2 { font-size: 12pt; margin-top: 16pt; margin-bottom: 6pt; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      td { border: 1px solid #aeb8c2; padding: 6pt 8pt; height: 18pt; vertical-align: middle; }
      tr { page-break-inside: avoid; }
      </style></head><body><h1>ABC DO PARK</h1>
      ${conteudo || "<p>Nenhum aluno matriculado encontrado.</p>"}
      </body></html>`;

    const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = tipo === "geral" ? "Lista_Geral_de_Alunos.doc" : "Lista_de_Alunos_por_Turma.doc";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setModalListaAlunos(false);
  }

  // LÓGICA DE PESQUISA E FILTRO POR ABAS
  const removerAcentos = (texto: string) => {
    return texto ? texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
  };

  const alunosFiltrados = alunos.filter(aluno => {
    const nomeLimpo = removerAcentos(aluno.nome?.toLowerCase());
    const buscaLimpa = removerAcentos(busca.toLowerCase());
    const atendeBusca = nomeLimpo.includes(buscaLimpa);
    
    const isTransferido = aluno.status === 'transferido';
    const atendeAba = abaAtiva === 'ativos' ? !isTransferido : isTransferido;

    return atendeBusca && atendeAba;
  });

  const aplicarOrdenacaoManual = (lista: any[]) => {
    const ordemManual = ['Português', 'Matemática', 'Ciências', 'História', 'Geografia', 'Artes', 'Inglês', 'Música', 'Xadrez', 'Ed.Física'];
    return [...lista].sort((a, b) => {
      const indexA = ordemManual.indexOf(a.disciplina);
      const indexB = ordemManual.indexOf(b.disciplina);
      return (indexA === -1 ? 99 : indexA) - (indexB === -1 ? 99 : indexB);
    });
  };

  async function buscarBoletim(alunoId: string, ano: string = "2026") {
    setAnoBoletimAtivo(ano);

    const { data: disciplinasPadrao } = await supabase
      .from('turma_disciplinas')
      .select('disciplina')
      .eq('nome_turma', turma)
      .eq('ano', ano);

    const { data: notasAtuais } = await supabase
      .from('boletins')
      .select('*')
      .eq('aluno_id', alunoId)
      .eq('ano', ano);

    let listaParaExibir = notasAtuais || [];

    if (disciplinasPadrao && disciplinasPadrao.length > 0) {
      const nomesExistentes = listaParaExibir.map(n => n.disciplina);
      const faltantes = disciplinasPadrao.filter(d => !nomesExistentes.includes(d.disciplina));

      if (faltantes.length > 0) {
        const novasLinhas = faltantes.map(f => ({
          aluno_id: alunoId,
          disciplina: f.disciplina,
          ano: ano
        }));

        await supabase.from('boletins').insert(novasLinhas);

        const { data: notasSincronizadas } = await supabase
          .from('boletins')
          .select('*')
          .eq('aluno_id', alunoId)
          .eq('ano', ano);
        
        if (notasSincronizadas) listaParaExibir = notasSincronizadas;
      }
    }

    setNotas(aplicarOrdenacaoManual(listaParaExibir));
    setVerBoletim(true); 
    setVerHistorico(false);
  }

  async function adicionarDisciplina() {
    const disc = prompt("Nome da Disciplina:");
    if (!disc || !idEdicao) return;
    const { data } = await supabase
      .from('boletins')
      .insert([{ aluno_id: idEdicao, disciplina: disc, ano: anoBoletimAtivo }])
      .select();
    if (data) {
      setNotas(aplicarOrdenacaoManual([...notes, data[0]]));
    }
  }

  async function salvarNota(id: string, campo: string, valorNota: string) {
    const v = valorNota === "" ? 0 : parseFloat(valorNota.replace(',', '.'));
    const notaAtual = notes.find(n => n.id === id);
    if (!notaAtual) return;
    const nCalculo = { ...notaAtual, [campo]: v };
    let n1 = parseFloat(nCalculo.bimestre1 || 0);
    let n2 = parseFloat(nCalculo.bimestre2 || 0);
    let r1 = parseFloat(nCalculo.recuperacao1 || 0);
    let n3 = parseFloat(nCalculo.bimestre3 || 0);
    let n4 = parseFloat(nCalculo.bimestre4 || 0);
    let r2 = parseFloat(nCalculo.recuperacao2 || 0);

    if (r1 > Math.min(n1, n2)) {
      if (n1 <= n2) n1 = r1; else n2 = r1;
    }
    if (r2 > Math.min(n3, n4)) {
      if (n3 <= n4) n3 = r2; else n4 = r2;
    }
    const novaMedia = parseFloat(((n1 + n2 + n3 + n4) / 4).toFixed(1));
    const { error } = await supabase.from('boletins').update({ [campo]: v, media: novaMedia }).eq('id', id);
    if (error) return console.error("Erro ao salvar:", error.message);
    setNotas(notes.map(n => n.id === id ? { ...n, [campo]: v, media: novaMedia } : n));
  }

  async function excluirDisciplina(id: string) {
    if (confirm("Remover esta disciplina?")) {
      await supabase.from('boletins').delete().eq('id', id);
      setNotas(notes.filter(n => n.id !== id));
    }
  }

  async function buscarHistoricoPagamento(alunoId: string, ano: string = "2026") {
    const { data, error } = await supabase
      .from('historico_pagamentos')
      .select('*')
      .eq('aluno_id', alunoId)
      .order('data_pagamento', { ascending: false });

    if (error) {
      console.error("Erro ao buscar histórico:", error.message);
      return;
    }

    if (data) {
      const historicoFiltrado = data.filter((h: any) => {
        const ref = h.mes_referencia ? h.mes_referencia.toLowerCase() : "";
        const desc = h.descricao ? h.descricao.toLowerCase() : "";
        const dataPgto = h.data_pagamento || "";

        if (ref.includes(ano)) return true;
        if (desc.includes(ano)) return true;
        if (!h.mes_referencia && dataPgto.startsWith(ano)) return true;

        return false;
      });
      setHistorico(historicoFiltrado);
    } else {
      setHistorico([]);
    }

    setVerHistorico(true); 
    setVerBoletim(false);
  }

  function gerarPDFHistorico() {
    const extrairForma = (detalhes: any) => {
      if (!detalhes) return "-";
      const metodos = Object.keys(detalhes).filter(key => parseFloat(detalhes[key]) > 0);
      return metodos.length > 0 ? metodos.join(" + ").toUpperCase() : "-";
    };

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("EXTRATO FINANCEIRO - ESCOLA ABC DO PARK", 105, 20, { align: "center" });
    doc.setFontSize(10);
    doc.text(`Aluno: ${nome.toUpperCase()}`, 15, 35);
    autoTable(doc, {
      startY: 45,
      head: [['DATA', 'DESCRIÇÃO', 'FORMA', 'VALOR']],
      body: historico.map(h => [
        new Date(h.data_pagamento).toLocaleDateString('pt-BR', {timeZone: 'UTC'}),
        h.descricao.toUpperCase(),
        extrairForma(h.detalhes_metodos),
        `R$ ${h.valor_total?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
      ]),
      headStyles: { fillColor: [37, 99, 235] }
    });
    doc.save(`Extrato_${nome.replace(/\s+/g, '_')}.pdf`);
  }

  function gerarPDFBoletim() {
    const doc = new jsPDF();
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    
    const logoUrl = "https://mnmakhazghgncqummksu.supabase.co/storage/v1/object/public/assets/logo.png";
    const carimboEscolaUrl = "https://mnmakhazghgncqummksu.supabase.co/storage/v1/object/public/assets/Carimbo%20Escola.png";
    const carimboSuellenUrl = "https://mnmakhazghgncqummksu.supabase.co/storage/v1/object/public/assets/Carimbo%20Suellen.png";

    try {
      doc.saveGraphicsState();
      const gState = new (doc as any).GState({ opacity: 0.05 });
      doc.setGState(gState);
      doc.addImage(logoUrl, "PNG", 30, 80, 150, 150, undefined, 'FAST'); 
      doc.restoreGraphicsState();
    } catch (e) {}

    try { 
      doc.addImage(logoUrl, "PNG", 20, 10, 35, 35); 
    } catch (e) {}

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("ESCOLA ABC DO PARK", 60, 20);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("CNPJ 05.067.797-68", 60, 26);
    doc.text("CONJ PARKLANDIA - QUADRA A CASA 02", 60, 31);
    doc.text("TELEFONE (91) 3268-3484 / (91) 98622-7715", 60, 36);
    doc.text("INEP - 15159213", 60, 41);
    doc.line(20, 50, 190, 50);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(`BOLETIM ESCOLAR OFICIAL - ${anoBoletimAtivo}`, 105, 65, { align: "center" });

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("DADOS DO ALUNO(A):", 20, 75);
    doc.setFont("helvetica", "normal");
    doc.text(`Nome: ${nome.toUpperCase()}`, 20, 82);
    doc.text(`Turma: ${turma}`, 20, 87);
    doc.text(`Responsável: ${responsavel.toUpperCase() || "NÃO INFORMADO"}`, 20, 92);
    doc.text(`Nascimento: ${dataNascimento ? new Date(dataNascimento).toLocaleDateString('pt-BR', {timeZone: 'UTC'}) : "--"} (${calcularIdade(dataNascimento)})`, 20, 97);

    autoTable(doc, {
      startY: 105,
      head: [['DISCIPLINA', '1ºB', '2ºB', 'R1', '3ºB', '4ºB', 'R2', 'MÉD']],
      body: notes.map(n => [
        n.disciplina.toUpperCase(),
        n.bimestre1 ?? '-', n.bimestre2 ?? '-', n.recuperacao1 ?? '-',
        n.bimestre3 ?? '-', n.bimestre4 ?? '-', n.recuperacao2 ?? '-',
        n.media || '0.0'
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 8, halign: 'center' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 50 } },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index > 0) {
          const valorNota = parseFloat(data.cell.raw as string);
          if (!isNaN(valorNota) && valorNota < 7) {
            data.cell.styles.textColor = [220, 38, 38]; 
          }
        }
      }
    });

    const finalY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Belém, ${hoje}.`, 20, finalY);

    try {
      doc.addImage(carimboEscolaUrl, "PNG", 120, finalY - 15, 75, 75);
    } catch (e) {}

    doc.setFont("helvetica", "bold");
    doc.text("Atenciosamente,", 20, finalY + 25);
    
    try {
      doc.addImage(carimboSuellenUrl, "PNG", 75, finalY + 25, 55, 25);
    } catch (e) {}

    doc.text("__________________________________________", 105, finalY + 55, { align: "center" });
    doc.text("Suellen C. S. Figueiredo", 105, finalY + 61, { align: "center" });
    doc.setFontSize(10);
    doc.text("DIRETORA / REG. 6235", 105, finalY + 67, { align: "center" });

    doc.save(`Boletim_${nome.replace(/\s+/g, '_')}_2026.pdf`);
  }

  const processarRecorteImagem = (arquivo: File): Promise<Blob> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = URL.createObjectURL(arquivo);
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        
        const TAMANHO_ALVO = 300;
        canvas.width = TAMANHO_ALVO;
        canvas.height = TAMANHO_ALVO;

        if (ctx) {
          const menorDimensao = Math.min(img.width, img.height);
          const sWidth = menorDimensao;
          const sHeight = menorDimensao;
          const sx = (img.width - sWidth) / 2;
          const sy = (img.height - sHeight) / 2;

          ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, TAMANHO_ALVO, TAMANHO_ALVO);
        }
        
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else resolve(arquivo);
        }, "image/jpeg", 0.9);
      };
    });
  };

  const mesesCobrancaNova = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const numeroFinanceiro = (v: string | number | null | undefined) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    if (!v) return 0;
    const n = Number(String(v).replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  const moedaNovaMatricula = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dataISOHoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  };
  const dataVencimentoNova = (ano: number, mesIndex: number, dia: number) => {
    const ultimo = new Date(ano, mesIndex + 1, 0).getDate();
    return `${ano}-${String(mesIndex+1).padStart(2,"0")}-${String(Math.min(Math.max(dia,1),ultimo)).padStart(2,"0")}`;
  };
  const etapaLivrosNova = (nomeTurma: string) => {
    const t = String(nomeTurma || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    if (["maternal", "jardim i", "jardim ii"].includes(t)) return { etapa: "Educação Infantil", valor: 570 };
    if (["1o ano", "1º ano", "2o ano", "2º ano", "3o ano", "3º ano", "4o ano", "4º ano", "5o ano", "5º ano"].includes(t)) return { etapa: "Ensino Fundamental", valor: 670 };
    return null;
  };

  async function confirmarNovaMatricula() {
    if (cargo !== "Admin") return alert("Somente o administrador pode confirmar a matrícula.");
    const aluno = alunoPendenteMatricula;
    const ano = Number(anoLetivoMatricula);
    const base = numeroFinanceiro(mensalidadeIntegralMatricula);
    const desconto = numeroFinanceiro(descontoMatricula);
    const taxa = numeroFinanceiro(taxaMatriculaNova);
    const dia = Number(diaVencimentoMatricula);
    const hoje = dataISOHoje();
    if (!aluno?.id) return alert("Não foi possível identificar o aluno.");
    if (!Number.isInteger(ano) || ano < 2020 || ano > 2100) return alert("Informe um ano letivo válido.");
    if (!turmaMatricula) return alert("Selecione a turma do aluno.");
    if (mensalidadeIntegralMatricula.trim() === "" || base < 0) return alert("Informe a mensalidade integral.");
    if (desconto < 0 || desconto > base) return alert("O desconto fixo deve estar entre R$ 0,00 e o valor da mensalidade.");
    if (taxa < 0) return alert("A taxa de matrícula não pode ser negativa.");
    if (!Number.isInteger(dia) || dia < 1 || dia > 31) return alert("Informe um dia de vencimento entre 1 e 31.");
    if (cobrarLivrosNovo && !etapaLivrosNova(turmaMatricula)) return alert("Não foi possível identificar o valor dos livros para esta turma.");

    setConfirmandoMatricula(true);
    try {
      const mensalidadeLiquida = Math.max(0, Number((base - desconto).toFixed(2)));
      const taxaFinal = taxa;
      const { data: matriculaExistente, error: erroBuscaMatricula } = await supabase
        .from("matriculas").select("id,situacao,tipo_matricula").eq("aluno_id", aluno.id).eq("ano_letivo", ano).order("id", { ascending: false }).limit(1);
      if (erroBuscaMatricula) throw erroBuscaMatricula;
      const matriculaAtual = matriculaExistente?.[0] || null;
      if (matriculaAtual && matriculaAtual.tipo_matricula !== "nova") {
        throw new Error("Já existe outro tipo de matrícula para este aluno neste ano letivo. Confira a ficha antes de prosseguir.");
      }
      const dadosMatricula = {
        aluno_id: Number(aluno.id), ano_letivo: ano, tipo_matricula: "nova", turma: turmaMatricula,
        turno: turnoMatricula || null, mensalidade_integral: base, mensalidade: mensalidadeLiquida,
        desconto, vencimento: String(dia), taxa_matricula: taxaFinal, situacao: "confirmada",
        data_matricula: hoje, data_confirmacao: hoje,
        observacoes: observacoesMatriculaNova.trim() || `Nova matrícula confirmada para ${ano}.`,
        updated_at: new Date().toISOString(),
      };
      let matriculaId: number;
      if (matriculaAtual?.id) {
        const { data, error } = await supabase.from("matriculas").update(dadosMatricula).eq("id", matriculaAtual.id).select("id").single();
        if (error) throw error;
        matriculaId = data.id;
      } else {
        const { data, error } = await supabase.from("matriculas").insert(dadosMatricula).select("id").single();
        if (error) throw error;
        matriculaId = data.id;
      }

      const { data: historico, error: erroHistorico } = await supabase.from("historico_pagamentos").select("id,tipo,descricao,mes_referencia,data_vencimento,status,valor_pago").eq("aluno_id", aluno.id);
      if (erroHistorico) throw erroHistorico;
      const ativos = (historico || []).filter((r: any) => !["cancelado", "estornado"].includes(String(r.status || "").toLowerCase()));
      const novasCobrancas: any[] = [];
      for (let i = 0; i < 12; i++) {
        const mes = mesesCobrancaNova[i];
        const descricao = `Mensalidade Escolar - ${mes}/${ano}`;
        const existe = ativos.some((r: any) => {
          if (String(r.tipo || "").toLowerCase() !== "mensalidade") return false;
          const venc = String(r.data_vencimento || "").slice(0, 10);
          const mesmaData = venc.startsWith(`${ano}-${String(i + 1).padStart(2, "0")}-`);
          const mesmaCompetencia = String(r.mes_referencia || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() === mes.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          return String(r.descricao || "").toLowerCase().includes(`${mes.toLowerCase()}/${ano}`) || (mesmaCompetencia && mesmaData);
        });
        if (existe) continue;
        novasCobrancas.push({ aluno_id: Number(aluno.id), tipo: "mensalidade", descricao: mensalidadeLiquida === 0 ? `${descricao} (Bolsa integral)` : descricao,
          mes_referencia: mes, valor_total: mensalidadeLiquida, valor_pago: 0, status: "pendente", data_pagamento: null,
          data_vencimento: dataVencimentoNova(ano, i, dia), detalhes_metodos: { origem: "nova_matricula", ano_letivo: ano, matricula_id: matriculaId, desconto_fixo: desconto } });
      }
      const extras = [
        ...(taxaFinal > 0 ? [{ tipo: "taxa_matricula", descricao: `Taxa de matrícula - ${ano}`, valor: taxaFinal, vencimento: hoje }] : []),
        ...(cobrarPapelariaNova ? [{ tipo: "taxa_papelaria", descricao: `Taxa de papelaria - ${ano}`, valor: 300, vencimento: hoje }] : []),
        ...(cobrarLivrosNovo ? [{ tipo: "livros", descricao: `Livros didáticos - ${ano}`, valor: etapaLivrosNova(turmaMatricula)!.valor, vencimento: dataVencimentoNova(ano, 0, dia) }] : []),
      ];
      for (const item of extras) {
        const existe = ativos.some((r: any) => String(r.tipo).toLowerCase() === item.tipo && String(r.descricao || "").toLowerCase() === item.descricao.toLowerCase());
        if (existe) continue;
        novasCobrancas.push({ aluno_id: Number(aluno.id), tipo: item.tipo, descricao: item.descricao, mes_referencia: "Avulso",
          valor_total: item.valor, valor_pago: 0, status: "pendente", data_pagamento: null, data_vencimento: item.vencimento,
          detalhes_metodos: { origem: "nova_matricula", ano_letivo: ano, matricula_id: matriculaId } });
      }
      if (novasCobrancas.length) {
        const { error } = await supabase.from("historico_pagamentos").insert(novasCobrancas);
        if (error) throw error;
      }
      const { error: erroAluno } = await supabase.from("alunos").update({ turma: turmaMatricula, turno: turnoMatricula || null, valor: mensalidadeLiquida, vencimento: String(dia), status: "ativo" }).eq("id", aluno.id);
      if (erroAluno) throw erroAluno;
      setModalConfirmacaoMatricula(false);
      setAlunoPendenteMatricula(null);
      await buscarAlunos();
      alert(`Matrícula de ${aluno.nome} confirmada para ${ano}. ${novasCobrancas.length} cobrança(s) nova(s) criada(s). As cobranças foram registradas como pendentes; nenhuma baixa ou recebimento foi realizado.`);
    } catch (error: any) {
      console.error("Erro ao confirmar nova matrícula:", error);
      alert(`Não foi possível concluir a matrícula: ${error?.message || "Erro inesperado"}. Se a matrícula já foi gravada, retome a confirmação: o sistema verifica cobranças existentes para evitar duplicidade.`);
    } finally {
      setConfirmandoMatricula(false);
    }
  }

  async function salvarAluno(e: React.FormEvent) {
    if (ehVisitante) return;
    e.preventDefault();
    setCarregando(true);
    try {
      let urlFinal = previewUrl;
      
      if (arquivoFoto) {
        const imagemRecortadaBlob = await processarRecorteImagem(arquivoFoto);
        const nomeArquivo = `${Date.now()}_aluno_foto.jpg`;
        
        const { data, error: uploadError } = await supabase.storage
          .from('fotos-alunos')
          .upload(nomeArquivo, imagemRecortadaBlob, { contentType: 'image/jpeg' });
          
        if (uploadError) throw uploadError;
        if (data) urlFinal = supabase.storage.from('fotos-alunos').getPublicUrl(nomeArquivo).data.publicUrl;
      }
      
      const dadosParaEnviar = { 
        nome, cpf_aluno: cpfAluno, turma, turno, sexo: sexo || null,
        cep, endereco, numero, bairro, cidade, estado,
        responsavel, parentesco_1: parentesco1, whatsapp, cpf_responsavel: cpfResponsavel,
        email_responsavel: emailResponsavel,
        profissao_responsavel: profissaoResponsavel,
        responsavel_2_nome: responsavel2, parentesco_2: parentesco2, responsavel_2_contato: whatsapp2, cpf_responsavel_2: cpfResponsavel2,
        email_responsavel_2: emailResponsavel2,
        profissao_responsavel_2: profissaoResponsavel2,
        responsavel_3_nome: responsavel3, parentesco_3: parentesco3, responsavel_3_contato: whatsapp3,
        email_responsavel_3: emailResponsavel3,
        valor: valor ? parseFloat(valor.toString()) : null, vencimento, data_nascimento: dataNascimento,
        tem_alergia: temAlergia, alergia_descricao: temAlergia ? alergiaDescricao : "", e_autista: eAutista, 
        observacoes, foto_url: urlFinal
      };

      if (idEdicao) {
        // Edição de aluno existente: mantém o fluxo atual, sem iniciar nova matrícula.
        const { error: errorUpdate } = await supabase.from('alunos').update(dadosParaEnviar).eq('id', idEdicao);
        if (errorUpdate) throw errorUpdate;
        setModalAberto(false);
        setModoEdicao(false);
      } else {
        // Novo aluno: salva somente o cadastro e recupera o ID para a próxima etapa.
        // Nenhuma cobrança é criada neste momento.
        const { data: alunoCriado, error: errorInsert } = await supabase
          .from('alunos')
          .insert([{ ...dadosParaEnviar, status: 'pendente' }])
          .select('id, nome, turma, valor, vencimento')
          .single();
        if (errorInsert) throw errorInsert;
        if (!alunoCriado?.id) throw new Error('O cadastro foi salvo, mas não foi possível recuperar o ID do aluno.');

        setAlunoPendenteMatricula(alunoCriado);
        setAnoLetivoMatricula(String(new Date().getMonth() >= 10 ? new Date().getFullYear() + 1 : new Date().getFullYear()));
        setTurmaMatricula(alunoCriado.turma || "");
        setTurnoMatricula(turno || "");
        setMensalidadeIntegralMatricula(alunoCriado.valor == null ? "" : String(alunoCriado.valor));
        setDescontoMatricula("0");
        setTaxaMatriculaNova(alunoCriado.valor == null ? "" : String(alunoCriado.valor));
        setDiaVencimentoMatricula(String(alunoCriado.vencimento || "10"));
        setModalAberto(false);
        setModoEdicao(false);
        setModalConfirmacaoMatricula(true);
      }

      await buscarAlunos();
    } catch (error: any) { 
      alert("Erro ao salvar: " + (error.message || "Ocorreu um erro inesperado.")); 
    } finally { 
      setCarregando(false); 
    }
  }

  async function handleExcluirPagamento(idPgto: string) {
    const { data: pgto } = await supabase.from('historico_pagamentos').select('*').eq('id', idPgto).single();
    if (pgto?.tipo === 'mensalidade') {
      await supabase.from('alunos').update({ status: 'pendente' }).eq('id', idEdicao);
    }
    await supabase.from('historico_pagamentos').delete().eq('id', idPgto);
    buscarHistoricoPagamento(idEdicao!, "2026");
  }

  function handleEditarPagamento(pgto: any) {
    setIdPagamentoEdicao(pgto.id);
    setDataPagamento(pgto.data_pagamento);
    setTipoPagamento(pgto.tipo);
    setDescricaoOutro(pgto.descricao);
    
    setPagamentosMetodos(pgto.detalhes_metodos || { pix: "", dinheiro: "", credito: "", debito: "", boleto: "", credito_aluno: "", multa: "", desconto: "", juros_cartao: "", parcelas: "1" });
    setModalPgtoAberto(true);
  }

  async function handleSalvarPgtoEditado() {
    const limpa = (v: any) => parseFloat(String(v).replace(',', '.')) || 0;
    
    const somaRecebida = 
      limpa(pagamentosMetodos.pix) + 
      limpa(pagamentosMetodos.dinheiro) + 
      limpa(pagamentosMetodos.credito) + 
      limpa(pagamentosMetodos.debito) + 
      limpa(pagamentosMetodos.boleto) +
      limpa(pagamentosMetodos.credito_aluno);

    const { data: pgtoOriginal } = await supabase.from('historico_pagamentos').select('valor_total').eq('id', idPagamentoEdicao).single();
    const valorOriginalDaDivida = pgtoOriginal ? limpa(pgtoOriginal.valor_total) : somaRecebida;

    const totalDesconto = limpa(pagamentosMetodos.desconto);
    const devedorRestante = valorOriginalDaDivida - somaRecebida - totalDesconto;

    const novoStatus = devedorRestante <= 0.01 ? 'pago' : 'parcial';

    if (!caixaAtual) {
      return alert("ATENÇÃO: Não há nenhum Caixa Aberto! Vá ao módulo 'Frente de Caixa (PDV)' e abra o turno antes de realizar ou modificar pagamentos.");
    }

    const dados = { 
      tipo: tipoPagamento, 
      descricao: descricaoOutro, 
      valor_pago: somaRecebida, 
      status: novoStatus,
      data_pagamento: dataPagamento, 
      detalhes_metodos: pagamentosMetodos,
      caixa_id: caixaAtual.id 
    };
    
    await supabase.from('historico_pagamentos').update(dados).eq('id', idPagamentoEdicao);
    setModalPgtoAberto(false);
    buscarHistoricoPagamento(idEdicao!, "2026");
  }

  function limparEContinuar() {
    setIdEdicao(null); setNome(""); setCpfAluno(""); setTurma(""); setTurno(""); setSexo("");
    setCep(""); setEndereco(""); setNumero(""); setBairro(""); setCidade(""); setEstado("");
    setResponsavel(""); setParentesco1("Mãe"); setCpfResponsavel(""); setWhatsapp(""); 
    setEmailResponsavel(""); setProfissaoResponsavel("");
    setResponsavel2(""); setParentesco2("Pai"); setCpfResponsavel2(""); setWhatsapp2(""); 
    setEmailResponsavel2(""); setProfissaoResponsavel2("");
    setResponsavel3(""); setParentesco3(""); setWhatsapp3("");
    setEmailResponsavel3("");
    setValor(""); setVencimento(""); setDataNascimento(""); setTemAlergia(false); setAlergiaDescricao("");
    setEAutista(false); setObservacoes(""); 
    setArquivoFoto(null); 
    setPreviewUrl(null);   
    setModoEdicao(true); setModalAberto(true);
  }

  function abrirFicha(aluno: any) {
    if (!ehVisitante) {
      router.push(`/admin/alunos/${aluno.id}`);
      return;
    }

    setIdEdicao(aluno.id); setNome(aluno.nome); setCpfAluno(aluno.cpf_aluno || ""); setTurma(aluno.turma); setTurno(aluno.turno || ""); setSexo(aluno.sexo || "");
    setCep(aluno.cep || ""); setEndereco(aluno.endereco || ""); setNumero(aluno.numero || ""); 
    setBairro(aluno.bairro || ""); setCidade(aluno.cidade || ""); setEstado(aluno.estado || "");
    setResponsavel(aluno.responsavel); setParentesco1(aluno.parentesco_1 || "Mãe"); 
    setCpfResponsavel(aluno.cpf_responsavel || ""); setWhatsapp(aluno.whatsapp);
    setEmailResponsavel(aluno.email_responsavel || "");
    setProfissaoResponsavel(aluno.profissao_responsavel || "");
    setResponsavel2(aluno.responsavel_2_nome || ""); setParentesco2(aluno.parentesco_2 || "Pai");
    setCpfResponsavel2(aluno.cpf_responsavel_2 || ""); setWhatsapp2(aluno.responsavel_2_contato || ""); 
    setEmailResponsavel2(aluno.email_responsavel_2 || "");
    setProfissaoResponsavel2(aluno.profissao_responsavel2 || "");
    setResponsavel3(aluno.responsavel_3_nome || ""); setParentesco3(aluno.parentesco_3 || ""); 
    setWhatsapp3(aluno.responsavel_3_contato || "");
    setEmailResponsavel3(aluno.email_responsavel_3 || "");
    setValor(aluno.valor?.toString() || ""); setVencimento(aluno.vencimento || ""); setDataNascimento(aluno.data_nascimento || "");
    setTemAlergia(aluno.tem_alergia || false); setAlergiaDescricao(aluno.alergia_descricao || "");
    setEAutista(aluno.e_autista || false); setObservacoes(aluno.observacoes || ""); setPreviewUrl(aluno.foto_url);
    setArquivoFoto(null); 
    setAnoBoletimAtivo("2026"); 
    setModoEdicao(false); setVerHistorico(false); setVerBoletim(false); setModalAberto(true);
  }

  if (verificandoAcesso) return <div className="p-10 text-center text-slate-400 font-black uppercase tracking-widest text-xs animate-pulse">Validando permissões...</div>;

  return (
    <div className="w-full min-h-screen bg-slate-50/50 md:bg-[#f4f7f9] p-4 md:p-8 lg:p-10 font-sans pb-32 animate-in fade-in duration-500 overflow-x-hidden">
      <div className="w-full max-w-[1600px] mx-auto">
        <AlunosHeader busca={busca} setBusca={setBusca} ehVisitante={ehVisitante} onNovoAluno={limparEContinuar} />

        <div className="mb-6 flex flex-col md:flex-row justify-between items-center px-1 md:px-0 mt-4 md:mt-0 gap-4">
          
          {/* SELETOR DE ABAS: ATIVOS VS TRANSFERIDOS */}
          <div className="flex w-full md:w-auto bg-slate-200/50 p-1.5 rounded-2xl border border-slate-200 shadow-inner">
            <button 
              onClick={() => setAbaAtiva('ativos')} 
              className={`flex-1 md:flex-none px-6 py-2.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all ${abaAtiva === 'ativos' ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
            >
              🟢 Base Ativa
            </button>
            <button 
              onClick={() => setAbaAtiva('transferidos')} 
              className={`flex-1 md:flex-none px-6 py-2.5 text-[11px] font-black uppercase tracking-wider rounded-xl transition-all ${abaAtiva === 'transferidos' ? "bg-white text-rose-600 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
            >
              🔴 Transferidos
            </button>
          </div>

          {abaAtiva === 'ativos' && (
            <button
              type="button"
              onClick={() => setModalListaAlunos(true)}
              className="w-full md:w-auto px-5 py-3 bg-emerald-50 text-emerald-700 rounded-xl md:rounded-2xl font-black uppercase tracking-widest text-[10px] md:text-[11px] flex items-center justify-center gap-2 border-b-4 border-emerald-200 hover:bg-emerald-100 transition-all active:scale-95 shadow-sm"
            >
              📄 <span>Listas de Alunos</span>
            </button>
          )}

          {!ehVisitante && abaAtiva === 'ativos' && (
            <button 
              onClick={() => router.push('/admin/frequencia')}
              className="w-full md:w-auto px-6 py-4 md:py-3 bg-blue-50 text-blue-600 rounded-xl md:rounded-2xl font-black uppercase tracking-widest text-[11px] md:text-xs flex items-center justify-center gap-2 border-b-4 border-blue-200 hover:bg-blue-100 transition-all active:scale-95 shadow-sm"
            >
              📊 <span className="hidden sm:inline">Relatório de Frequência Geral</span><span className="sm:hidden">Frequência Geral</span>
            </button>
          )}
        </div>

        {modalListaAlunos && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-black text-slate-800">Gerar lista de alunos</h2>
                  <p className="mt-1 text-sm text-slate-500">Escolha a organização e o formato do arquivo.</p>
                </div>
                <button type="button" onClick={() => setModalListaAlunos(false)} className="rounded-xl px-3 py-2 text-slate-400 hover:bg-slate-100" aria-label="Fechar">✕</button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                  <h3 className="font-black text-blue-900">Lista geral</h3>
                  <p className="mb-4 mt-1 text-xs text-blue-700">Todos os nomes em ordem alfabética.</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => gerarPDFListaAlunos("geral")} className="flex-1 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-black text-white hover:bg-blue-700">PDF</button>
                    <button type="button" onClick={() => baixarWordListaAlunos("geral")} className="flex-1 rounded-xl border border-blue-200 bg-white px-3 py-2.5 text-xs font-black text-blue-700 hover:bg-blue-100">Word</button>
                  </div>
                </section>
                <section className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                  <h3 className="font-black text-emerald-900">Lista por turma</h3>
                  <p className="mb-4 mt-1 text-xs text-emerald-700">Turmas na sequência escolar e nomes em ordem alfabética.</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => gerarPDFListaAlunos("turma")} className="flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-black text-white hover:bg-emerald-700">PDF</button>
                    <button type="button" onClick={() => baixarWordListaAlunos("turma")} className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2.5 text-xs font-black text-emerald-700 hover:bg-emerald-100">Word</button>
                  </div>
                </section>
              </div>
              <p className="mt-4 text-[11px] text-slate-400">A lista considera a Base Ativa e não inclui alunos transferidos.</p>
            </div>
          </div>
        )}

        {!ehVisitante && alunos.some((aluno) => aluno.status === 'pendente') && (
          <section className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-amber-950">Matrículas pendentes</h2>
                <p className="mt-1 text-xs text-amber-800">Cadastros já salvos que ainda aguardam confirmação da matrícula.</p>
              </div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-900">
                {alunos.filter((aluno) => aluno.status === 'pendente').length} pendente(s)
              </span>
            </div>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {alunos.filter((aluno) => aluno.status === 'pendente').map((aluno) => (
                <div key={aluno.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-800">{aluno.nome}</p>
                    <p className="text-xs text-slate-500">{aluno.turma || 'Turma não informada'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAlunoPendenteMatricula({ id: aluno.id, nome: aluno.nome, turma: aluno.turma, valor: aluno.valor, vencimento: aluno.vencimento });
                      setAnoLetivoMatricula(String(new Date().getMonth() >= 10 ? new Date().getFullYear() + 1 : new Date().getFullYear()));
                      setTurmaMatricula(aluno.turma || "");
                      setTurnoMatricula(aluno.turno || "");
                      setMensalidadeIntegralMatricula(aluno.valor == null ? "" : String(aluno.valor));
                      setDescontoMatricula("0");
                      setTaxaMatriculaNova(aluno.valor == null ? "" : String(aluno.valor));
                      setDiaVencimentoMatricula(String(aluno.vencimento || "10"));
                      setModalConfirmacaoMatricula(true);
                    }}
                    className="shrink-0 rounded-lg bg-amber-600 px-3 py-2 text-[11px] font-black text-white transition hover:bg-amber-700"
                  >
                    Retomar matrícula
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {alunosFiltrados.length === 0 ? (
          <div className="text-center py-20 text-slate-400 font-bold uppercase tracking-widest text-sm">
            Nenhum aluno encontrado nesta categoria.
          </div>
        ) : (
          <div className="flex flex-col md:grid md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 md:gap-6 pt-2 md:pt-0">
            {alunosFiltrados.map((aluno) => (
              <AlunoCard key={aluno.id} aluno={aluno} obterCorTurma={obterCorTurma} mWhatsApp={mWhatsApp} onAbrirFicha={abrirFicha} rotaPaginaCompleta={!ehVisitante} />
            ))}
          </div>
        )}

        {modalConfirmacaoMatricula && alunoPendenteMatricula && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 backdrop-blur-sm">
            <section role="dialog" aria-modal="true" aria-labelledby="titulo-confirmacao-matricula" className="my-4 w-full max-w-3xl rounded-3xl bg-white p-5 shadow-2xl md:p-7">
              <div className="mb-5 flex items-start justify-between gap-4">
                <div><span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700">Cadastro salvo</span>
                  <h2 id="titulo-confirmacao-matricula" className="mt-2 text-xl font-black text-slate-900">Confirmar matrícula</h2>
                  <p className="mt-1 text-sm text-slate-500">Configure o ano letivo e os valores antes de gerar qualquer cobrança.</p></div>
                <button type="button" disabled={confirmandoMatricula} onClick={() => setModalConfirmacaoMatricula(false)} className="rounded-xl px-3 py-2 text-slate-400 hover:bg-slate-100" aria-label="Fechar">✕</button>
              </div>
              <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="font-black text-slate-800">{alunoPendenteMatricula.nome}</p><p className="mt-1 text-xs text-slate-500">Cadastro ID {alunoPendenteMatricula.id}</p></div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-xs font-bold text-slate-600">Ano letivo<input type="number" min="2020" max="2100" value={anoLetivoMatricula} onChange={e=>setAnoLetivoMatricula(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
                <label className="text-xs font-bold text-slate-600">Turma<select value={turmaMatricula} onChange={e=>setTurmaMatricula(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"><option value="">Selecione</option>{["Maternal","Jardim I","Jardim II","1º Ano","2º Ano","3º Ano","4º Ano","5º Ano"].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
                <label className="text-xs font-bold text-slate-600">Turno<select value={turnoMatricula} onChange={e=>setTurnoMatricula(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"><option value="">Selecione</option><option value="Matutino">Matutino</option><option value="Vespertino">Vespertino</option><option value="Integral">Integral</option></select></label>
                <label className="text-xs font-bold text-slate-600">Mensalidade integral (R$)<input type="number" min="0" step="0.01" value={mensalidadeIntegralMatricula} onChange={e=>{setMensalidadeIntegralMatricula(e.target.value); if(!taxaMatriculaNova) setTaxaMatriculaNova(e.target.value);}} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
                <label className="text-xs font-bold text-slate-600">Desconto fixo mensal (R$)<input type="number" min="0" step="0.01" value={descontoMatricula} onChange={e=>setDescontoMatricula(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
                <label className="text-xs font-bold text-slate-600">Taxa de matrícula (R$)<input type="number" min="0" step="0.01" value={taxaMatriculaNova} onChange={e=>setTaxaMatriculaNova(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
                <label className="text-xs font-bold text-slate-600">Dia de vencimento<input type="number" min="1" max="31" value={diaVencimentoMatricula} onChange={e=>setDiaVencimentoMatricula(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
                <div className="rounded-xl bg-blue-50 p-3 text-xs text-blue-900"><span className="font-bold">Mensalidade líquida</span><p className="mt-1 text-lg font-black">{moedaNovaMatricula(Math.max(0, numeroFinanceiro(mensalidadeIntegralMatricula)-numeroFinanceiro(descontoMatricula)))}</p></div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" checked={cobrarPapelariaNova} onChange={e=>setCobrarPapelariaNova(e.target.checked)} className="mt-1"/><span><strong>Papelaria — R$ 300,00</strong><small className="mt-1 block text-xs text-slate-500">Vencimento na data da confirmação.</small></span></label>
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" checked={cobrarLivrosNovo} onChange={e=>setCobrarLivrosNovo(e.target.checked)} className="mt-1"/><span><strong>Livros — {turmaMatricula && etapaLivrosNova(turmaMatricula) ? moedaNovaMatricula(etapaLivrosNova(turmaMatricula)!.valor) : "selecione a turma"}</strong><small className="mt-1 block text-xs text-slate-500">Vencimento em janeiro do ano letivo, no dia escolhido.</small></span></label>
              </div>
              <label className="mt-4 block text-xs font-bold text-slate-600">Observações (opcional)<textarea value={observacoesMatriculaNova} onChange={e=>setObservacoesMatriculaNova(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" /></label>
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Ao confirmar, serão criadas até 12 mensalidades (janeiro a dezembro) e as cobranças selecionadas. Todas serão registradas como <strong>pendentes</strong>. Nenhum pagamento será baixado automaticamente. Fechar esta janela mantém o aluno pendente e permite retomar depois.</div>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={confirmandoMatricula} onClick={()=>setModalConfirmacaoMatricula(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-black text-slate-600">Continuar depois</button><button type="button" disabled={confirmandoMatricula || cargo !== "Admin"} onClick={confirmarNovaMatricula} className="rounded-xl bg-blue-600 px-5 py-3 text-xs font-black text-white disabled:opacity-50">{confirmandoMatricula ? "Confirmando..." : "Confirmar matrícula e gerar cobranças"}</button></div>
            </section>
          </div>
        )}

        {modalAberto && !modoEdicao && (
          <FichaAlunoModal 
            aluno={{
              id: idEdicao, nome, cpf_aluno: cpfAluno, turma, turno, sexo,
              cep, endereco, numero, bairro, cidade, estado,
              responsavel, parentesco1, whatsapp, cpf_responsavel: cpfResponsavel, 
              email_responsavel: emailResponsavel, profissao_responsavel: profissaoResponsavel,
              responsavel2, parentesco2, whatsapp2, cpf_responsavel2: cpfResponsavel2, 
              email_responsavel_2: emailResponsavel2, profissao_responsavel2: profissaoResponsavel2,
              responsavel3, parentesco3, whatsapp3, 
              email_responsavel_3: emailResponsavel3,
              valor, vencimento, data_nascimento: dataNascimento, 
              tem_alergia: temAlergia, alergia_descricao: alergiaDescricao, 
              e_artista: eAutista, foto_url: previewUrl, observacoes,
              saldo_credito: alunos.find(a => a.id === idEdicao)?.saldo_credito || 0
            }}
            verBoletim={verBoletim} verHistorico={verHistorico} notas={notes} historico={historico} ehVisitante={ehVisitante} userEmail={userEmail} mCPF={mCPF} mWhatsApp={mWhatsApp}
            onFechar={() => setModalAberto(false)} onEditar={() => setModoEdicao(true)}
            onVerBoletim={buscarBoletim} onVerHistorico={buscarHistoricoPagamento} onVoltarParaFicha={() => { setVerBoletim(false); setVerHistorico(false); }}
            onSalvarNota={salvarNota} onAdicionarDisciplina={adicionarDisciplina} onExcluirDisciplina={excluirDisciplina}
            onEditarPagamento={handleEditarPagamento} onExcluirPagamento={handleExcluirPagamento}
            onExcluir={async () => { if(confirm("Excluir definitivamente?")) { await supabase.from('alunos').delete().eq('id', idEdicao); setModalAberto(false); buscarAlunos(); } }}
            onGerarPDFBoletim={gerarPDFBoletim} onGerarPDFHistorico={gerarPDFHistorico}
            calcularIdade={calcularIdade}
          />
        )}

        {modalAberto && modoEdicao && (
          <FormAlunoModal 
            idEdicao={idEdicao} previewUrl={previewUrl} carregando={carregando} mCPF={mCPF} mWhatsApp={mWhatsApp}
            form={{nome, cpfAluno, dataNascimento, turma, turno, sexo, cep, endereco, numero, bairro, cidade, estado, valor, vencimento, responsavel, parentesco1, whatsapp, cpfResponsavel, emailResponsavel, profissaoResponsavel, responsavel2, parentesco2, whatsapp2, cpfResponsavel2, emailResponsavel2, profissaoResponsavel2, responsavel3, parentesco3, whatsapp3, emailResponsavel3, eAutista, temAlergia, alergiaDescricao, observacoes}}
            setForm={(d: any) => { 
              if (d.nome !== undefined) setNome(d.nome);
              if (d.cpfAluno !== undefined) setCpfAluno(d.cpfAluno);
              if (d.dataNascimento !== undefined) setDataNascimento(d.dataNascimento);
              if (d.turma !== undefined) setTurma(d.turma);
              if (d.turno !== undefined) setTurno(d.turno);
              if (d.sexo !== undefined) setSexo(d.sexo);
              if (d.cep !== undefined) setCep(d.cep);
              if (d.endereco !== undefined) setEndereco(d.endereco);
              if (d.numero !== undefined) setNumero(d.numero);
              if (d.bairro !== undefined) setBairro(d.bairro);
              if (d.cidade !== undefined) setCidade(d.cidade);
              if (d.estado !== undefined) setEstado(d.estado);
              if (d.valor !== undefined) setValor(d.valor);
              if (d.vencimento !== undefined) setVencimento(d.vencimento);
              if (d.responsavel !== undefined) setResponsavel(d.responsavel);
              if (d.parentesco1 !== undefined) setParentesco1(d.parentesco1);
              if (d.whatsapp !== undefined) setWhatsapp(d.whatsapp);
              if (d.cpfResponsavel !== undefined) setCpfResponsavel(d.cpfResponsavel);
              if (d.emailResponsavel !== undefined) setEmailResponsavel(d.emailResponsavel);
              if (d.profissaoResponsavel !== undefined) setProfissaoResponsavel(d.profissaoResponsavel);
              if (d.responsavel2 !== undefined) setResponsavel2(d.responsavel2);
              if (d.parentesco2 !== undefined) setParentesco2(d.parentesco2);
              if (d.whatsapp2 !== undefined) setWhatsapp2(d.whatsapp2);
              if (d.cpfResponsavel2 !== undefined) setCpfResponsavel2(d.cpfResponsavel2);
              if (d.emailResponsavel2 !== undefined) setEmailResponsavel2(d.emailResponsavel2);
              if (d.profissaoResponsavel2 !== undefined) setProfissaoResponsavel2(d.profissaoResponsavel2);
              if (d.responsavel3 !== undefined) setResponsavel3(d.responsavel3);
              if (d.parentesco3 !== undefined) setParentesco3(d.parentesco3);
              if (d.whatsapp3 !== undefined) setWhatsapp3(d.whatsapp3);
              if (d.emailResponsavel3 !== undefined) setEmailResponsavel3(d.emailResponsavel3);
              if (d.eAutista !== undefined) setEAutista(d.eAutista);
              if (d.temAlergia !== undefined) setTemAlergia(d.temAlergia);
              if (d.alergiaDescricao !== undefined) setAlergiaDescricao(d.alergiaDescricao);
              if (d.observacoes !== undefined) setObservacoes(d.observacoes);
              if (d.foto_url !== undefined) setPreviewUrl(d.foto_url);
            }}
            onTrocarFoto={(e) => { 
              if (!e.target.files) {
                setArquivoFoto(null);
                setPreviewUrl(null);
                return;
              }
              const file = e.target.files?.[0]; 
              if (file) { 
                setArquivoFoto(file); 
                setPreviewUrl(URL.createObjectURL(file)); 
              } 
            }}
            onSalvar={salvarAluno} onCancelar={() => idEdicao ? setModoEdicao(false) : setModalAberto(false)}
          />
        )}

        {/* MODAL PARA EDITAR PAGAMENTO DO HISTÓRICO */}
        <ModalPagamento 
          aberto={modalPgtoAberto} 
          onFechar={() => setModalPgtoAberto(false)}
          aluno={{ nome }} 
          dataPagamento={dataPagamento} 
          setDataPagamento={setDataPagamento}
          tipoPagamento={tipoPagamento} 
          setTipoPagamento={setTipoPagamento}
          mesReferencia={mesReferencia} 
          setMesReferencia={setMesReferencia} 
          mesesAno={mesesAno}
          descricaoOutro={descricaoOutro} 
          setDescricaoOutro={setDescricaoOutro}
          pagamentosMetodos={pagamentosMetodos} 
          setPagamentosMetodos={setPagamentosMetodos}
          onConfirmar={handleSalvarPgtoEditado} 
          editando={true}
          historicoGeral={historico} 
        />
      </div>
    </div>
  );
}