"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
type Ciclo = {
  id: number;
  ano_origem: number;
  ano_destino: number;
  data_abertura: string | null;
  data_encerramento: string | null;
  mensalidade_padrao: number | null;
  turmas_ofertadas: string[] | null;
  situacao: "planejamento" | "aberto" | "encerrado";
};
type Aluno = {
  id: number;
  nome: string;
  turma: string;
  turno: string | null;
  status?: string | null;
  valor?: number | null;
  vencimento?: string | null;
  data_transferencia?: string | null;
  observacao_transferencia?: string | null;
};
type Matricula = {
  id: number;
  aluno_id: number;
  ano_letivo: number;
  tipo_matricula: "nova" | "rematricula";
  turma: string;
  turno: string | null;
  mensalidade: number;
  mensalidade_integral: number | null;
  vencimento: string | null;
  taxa_matricula: number;
  desconto: number;
  situacao: string;
  data_matricula: string | null;
  data_confirmacao: string | null;
  observacoes: string | null;
  data_saida?: string | null;
  motivo_saida?: string | null;
};
type Aba = "rematriculas" | "novas" | "pendentes" | "confirmadas" | "concluintes" | "semOferta" | "transferidos";
const PROXIMA_TURMA: Record<string, string | null> = {
  Maternal: "Jardim I",
  "Jardim I": "Jardim II",
  "Jardim II": "1º Ano",
  "1º Ano": "2º Ano",
  "2º Ano": "3º Ano",
  "3º Ano": "4º Ano",
  "4º Ano": "5º Ano",
  "5º Ano": null,
};
const ORDEM_TURMAS = ["Maternal", "Jardim I", "Jardim II", "1º Ano", "2º Ano", "3º Ano", "4º Ano", "5º Ano"];
function numero(valor: string | number | null | undefined): number {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  if (!valor) return 0;
  const convertido = Number(String(valor).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(convertido) ? convertido : 0;
}
function moeda(valor: number | null | undefined): string {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function dataHoje(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}
function dataBR(data: string | null | undefined): string {
  if (!data) return "—";
  const partes = data.slice(0, 10).split("-");
  if (partes.length !== 3) return data;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}
const MESES_COMPETENCIA = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
function normalizarTextoFinanceiro(valor: unknown): string {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
function obterEtapaEValorDosLivros(turma: string): { etapa: "Educação Infantil" | "Ensino Fundamental"; valorLivros: number } | null {
  const turmaNormalizada = normalizarTextoFinanceiro(turma);
  const turmasInfantis = ["maternal", "jardim i", "jardim ii"];
  const turmasFundamentais = ["1º ano", "2º ano", "3º ano", "4º ano", "5º ano"];

  if (turmasInfantis.includes(turmaNormalizada)) {
    return { etapa: "Educação Infantil", valorLivros: 570 };
  }
  if (turmasFundamentais.includes(turmaNormalizada)) {
    return { etapa: "Ensino Fundamental", valorLivros: 670 };
  }
  return null;
}
function alunoFoiTransferido(aluno: Aluno, matricula?: Matricula): boolean {
  return (
    normalizarTextoFinanceiro(aluno.status) === "transferido" ||
    normalizarTextoFinanceiro(matricula?.situacao) === "transferida"
  );
}
function extrairCompetenciaCobranca(registro: any): { mes: string | null; ano: string | null } {
  const descricao = normalizarTextoFinanceiro(registro?.descricao);
  const referencia = normalizarTextoFinanceiro(registro?.mes_referencia || registro?.competencia || "");
  const texto = `${referencia} ${descricao}`;
  const mesEncontrado = MESES_COMPETENCIA.find((mes) => texto.includes(normalizarTextoFinanceiro(mes))) || null;
  const anoDireto = String(
    registro?.ano_referencia || registro?.competencia_ano || ""
  ).match(/20\d{2}/)?.[0];
  const dataReferencia = String(
    registro?.data_vencimento || registro?.vencimento || registro?.data_pagamento || ""
  );
  const anoDaData = dataReferencia.match(/20\d{2}/)?.[0];
  const anoDaDescricao = texto.match(/20\d{2}/)?.[0];
  return {
    mes: mesEncontrado ? normalizarTextoFinanceiro(mesEncontrado) : null,
    ano: anoDaDescricao || anoDireto || anoDaData || null,
  };
}
function montarDataVencimento(ano: number, mesIndex: number, dia: number): string {
  const ultimoDia = new Date(ano, mesIndex + 1, 0).getDate();
  const diaAjustado = Math.min(Math.max(dia, 1), ultimoDia);
  return `${ano}-${String(mesIndex + 1).padStart(2, "0")}-${String(diaAjustado).padStart(2, "0")}`;
}
export default function MatriculasAdminPage() {
  const router = useRouter();
  const [verificandoAcesso, setVerificandoAcesso] = useState(true);
  const [autorizado, setAutorizado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [ciclos, setCiclos] = useState<Ciclo[]>([]);
  const [cicloId, setCicloId] = useState<number | null>(null);
  const [mensalidadePadraoRascunho, setMensalidadePadraoRascunho] = useState("");
  const [turmasOfertadasRascunho, setTurmasOfertadasRascunho] = useState<string[]>(ORDEM_TURMAS);
  const [alunosOrigem, setAlunosOrigem] = useState<Aluno[]>([]);
  const [matriculas, setMatriculas] = useState<Matricula[]>([]);
  const [alunosNovas, setAlunosNovas] = useState<Aluno[]>([]);
  const [abaAtiva, setAbaAtiva] = useState<Aba>("rematriculas");
  const [busca, setBusca] = useState("");
  const [alunoSelecionado, setAlunoSelecionado] = useState<Aluno | null>(null);
  const [matriculaSelecionada, setMatriculaSelecionada] = useState<Matricula | null>(null);
  const [turmaDestino, setTurmaDestino] = useState("");
  const [turnoDestino, setTurnoDestino] = useState("");
  const [mensalidadeIntegral, setMensalidadeIntegral] = useState("");
  const [desconto, setDesconto] = useState("0");
  const [taxaMatricula, setTaxaMatricula] = useState("0");
  const [vencimento, setVencimento] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [alunoTransferenciaSelecionado, setAlunoTransferenciaSelecionado] = useState<Aluno | null>(null);
  const [dataSaida, setDataSaida] = useState(dataHoje());
  const [motivoSaida, setMotivoSaida] = useState("");
  const cicloSelecionado = useMemo(
    () => ciclos.find((ciclo) => ciclo.id === cicloId) || null,
    [ciclos, cicloId]
  );
  const valorFinal = Math.max(0, numero(mensalidadeIntegral) - numero(desconto));
  const turmasOfertadasAtivas = cicloSelecionado?.turmas_ofertadas ?? ORDEM_TURMAS;
  const matriculasPorAluno = useMemo(() => {
    const mapa = new Map<number, Matricula>();
    matriculas.forEach((matricula) => mapa.set(Number(matricula.aluno_id), matricula));
    return mapa;
  }, [matriculas]);
  const alunosTransferidos = useMemo(
    () => alunosOrigem.filter((aluno) => alunoFoiTransferido(aluno, matriculasPorAluno.get(Number(aluno.id)))),
    [alunosOrigem, matriculasPorAluno]
  );
  const alunosRematricula = useMemo(
    () => alunosOrigem.filter((aluno) => {
      const matricula = matriculasPorAluno.get(Number(aluno.id));
      const proximaTurma = PROXIMA_TURMA[aluno.turma];
      return (
        !alunoFoiTransferido(aluno, matricula) &&
        Boolean(proximaTurma) &&
        (turmasOfertadasAtivas.includes(proximaTurma as string) || matricula?.situacao === "confirmada")
      );
    }),
    [alunosOrigem, matriculasPorAluno, turmasOfertadasAtivas]
  );
  const concluintes = useMemo(
    () => alunosOrigem.filter((aluno) =>
      aluno.turma === "5º Ano" && !alunoFoiTransferido(aluno, matriculasPorAluno.get(Number(aluno.id)))
    ),
    [alunosOrigem, matriculasPorAluno]
  );
  const alunosSemOferta = useMemo(
    () => alunosOrigem.filter((aluno) => {
      const matricula = matriculasPorAluno.get(Number(aluno.id));
      const proximaTurma = PROXIMA_TURMA[aluno.turma];
      return (
        !alunoFoiTransferido(aluno, matricula) &&
        Boolean(proximaTurma) &&
        !turmasOfertadasAtivas.includes(proximaTurma as string) &&
        matricula?.situacao !== "confirmada"
      );
    }),
    [alunosOrigem, matriculasPorAluno, turmasOfertadasAtivas]
  );
  const itensPendentes = useMemo(
    () => alunosRematricula.filter((aluno) => {
      const matricula = matriculasPorAluno.get(Number(aluno.id));
      return !matricula || matricula.situacao === "pendente";
    }),
    [alunosRematricula, matriculasPorAluno]
  );
  const itensConfirmados = useMemo(
    () => alunosRematricula.filter((aluno) => matriculasPorAluno.get(Number(aluno.id))?.situacao === "confirmada"),
    [alunosRematricula, matriculasPorAluno]
  );
  const novasMatriculas = useMemo(
    () => matriculas.filter((matricula) => matricula.tipo_matricula === "nova"),
    [matriculas]
  );
  const carregarDadosCiclo = useCallback(async (ciclo: Ciclo) => {
    setCarregando(true);
    setErro("");
    setAlunosOrigem([]);
    setMatriculas([]);
    setAlunosNovas([]);
    try {
      const { data: registrosDestino, error: erroRegistros } = await supabase
        .from("matriculas")
        .select("*")
        .eq("ano_letivo", ciclo.ano_destino)
        .order("created_at", { ascending: false });
      if (erroRegistros) throw erroRegistros;
      const listaMatriculas = (registrosDestino || []) as Matricula[];
      setMatriculas(listaMatriculas);
      let listaAlunos: Aluno[] = [];
      // A base de 2026 ainda está na tabela original de alunos.
      // A partir dos próximos ciclos, a turma de origem vem da matrícula confirmada do ano anterior.
      if (Number(ciclo.ano_origem) === 2026) {
        const { data, error } = await supabase
          .from("alunos")
          .select("id,nome,turma,turno,status,valor,vencimento,data_transferencia,observacao_transferencia")
          .order("nome", { ascending: true });
        if (error) throw error;
        listaAlunos = (data || []) as Aluno[];
      } else {
        const { data: registrosAnteriores, error } = await supabase
          .from("matriculas")
          .select("aluno_id,turma,turno")
          .eq("ano_letivo", ciclo.ano_origem)
          .eq("situacao", "confirmada");
        if (error) throw error;
        const anteriores = registrosAnteriores || [];
        const ids = Array.from(new Set(anteriores.map((registro: any) => Number(registro.aluno_id))));
        if (ids.length > 0) {
          const { data: dadosAlunos, error: erroAlunos } = await supabase
            .from("alunos")
            .select("id,nome,turma,turno,status,valor,vencimento,data_transferencia,observacao_transferencia")
            .in("id", ids)
            .order("nome", { ascending: true });
          if (erroAlunos) throw erroAlunos;
          const porId = new Map<number, any>();
          anteriores.forEach((registro: any) => porId.set(Number(registro.aluno_id), registro));
          listaAlunos = ((dadosAlunos || []) as Aluno[]).map((aluno) => {
            const anterior = porId.get(Number(aluno.id));
            return {
              ...aluno,
              turma: anterior?.turma || aluno.turma,
              turno: anterior?.turno ?? aluno.turno,
            };
          });
        }
      }
      // O cadastro de teste ID 63 permanece intacto, mas não entra na gestão de matrículas.
      // Transferidos continuam visíveis na aba própria, sem serem candidatos à rematrícula.
      const idsTransferidosNoCiclo = new Set(
        listaMatriculas
          .filter((matricula) => normalizarTextoFinanceiro(matricula.situacao) === "transferida")
          .map((matricula) => Number(matricula.aluno_id))
      );
      const alunosConhecidos = listaAlunos.filter((aluno) =>
        Number(aluno.id) !== 63 &&
        (
          normalizarTextoFinanceiro(aluno.status) === "transferido" ||
          idsTransferidosNoCiclo.has(Number(aluno.id)) ||
          Boolean(PROXIMA_TURMA[aluno.turma] || aluno.turma === "5º Ano")
        )
      );
      setAlunosOrigem(alunosConhecidos);
      const idsNovos = listaMatriculas
        .filter((matricula) => matricula.tipo_matricula === "nova")
        .map((matricula) => Number(matricula.aluno_id));
      const idsSemAluno = idsNovos.filter((id) => !alunosConhecidos.some((aluno) => Number(aluno.id) === id));
      if (idsSemAluno.length > 0) {
        const { data: dadosNovos, error: erroNovos } = await supabase
          .from("alunos")
          .select("id,nome,turma,turno,status,valor,vencimento,data_transferencia,observacao_transferencia")
          .in("id", idsSemAluno);
        if (erroNovos) throw erroNovos;
        setAlunosNovas((dadosNovos || []) as Aluno[]);
      }
    } catch (error: any) {
      console.error("Erro ao carregar matrículas:", error);
      setErro(error?.message || "Não foi possível carregar os dados deste ciclo.");
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    async function verificarAcessoECarregar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const { data: perfil } = await supabase
        .from("perfis")
        .select("cargo")
        .eq("id", user.id)
        .maybeSingle();
      const email = String(user.email || "").toLowerCase();
      const cargo = perfil?.cargo || null;
      const podeAcessar =
        email === "carlamonaliza9@gmail.com" ||
        email === "diretoria@abcdopark.com" ||
        cargo === "Admin" ||
        cargo === "Direção";
      if (!podeAcessar) {
        router.replace("/dashboard");
        return;
      }
      setAutorizado(true);
      setVerificandoAcesso(false);
      const { data, error } = await supabase
        .from("ciclos_matricula")
        .select("*")
        .order("ano_destino", { ascending: false });
      if (error) {
        setErro(error.message);
        setCarregando(false);
        return;
      }
      const lista = (data || []) as Ciclo[];
      setCiclos(lista);
      if (lista.length > 0) {
        setCicloId(lista[0].id);
        setMensalidadePadraoRascunho(lista[0].mensalidade_padrao == null ? "" : String(lista[0].mensalidade_padrao));
      } else {
        setCarregando(false);
      }
    }
    verificarAcessoECarregar();
  }, [router, carregarDadosCiclo]);
  useEffect(() => {
    if (!cicloSelecionado) return;
    setMensalidadePadraoRascunho(
      cicloSelecionado.mensalidade_padrao == null ? "" : String(cicloSelecionado.mensalidade_padrao)
    );
    setTurmasOfertadasRascunho(cicloSelecionado.turmas_ofertadas ?? ORDEM_TURMAS);
    carregarDadosCiclo(cicloSelecionado);
  }, [cicloId]);
  async function salvarMensalidadePadrao() {
    if (!cicloSelecionado) return;
    const valor = numero(mensalidadePadraoRascunho);
    if (mensalidadePadraoRascunho.trim() === "" || valor < 0) {
      alert("Informe um valor válido para a mensalidade padrão.");
      return;
    }
    setSalvando(true);
    const { error } = await supabase
      .from("ciclos_matricula")
      .update({ mensalidade_padrao: valor, updated_at: new Date().toISOString() })
      .eq("id", cicloSelecionado.id);
    setSalvando(false);
    if (error) {
      alert("Não foi possível salvar o valor padrão: " + error.message);
      return;
    }
    setCiclos((atuais) => atuais.map((ciclo) =>
      ciclo.id === cicloSelecionado.id ? { ...ciclo, mensalidade_padrao: valor } : ciclo
    ));
    alert("Mensalidade padrão do ciclo salva com sucesso.");
  }
  async function salvarTurmasOfertadas() {
    if (!cicloSelecionado) return;
    const turmas = ORDEM_TURMAS.filter((turma) => turmasOfertadasRascunho.includes(turma));
    setSalvando(true);
    const { error } = await supabase
      .from("ciclos_matricula")
      .update({ turmas_ofertadas: turmas, updated_at: new Date().toISOString() })
      .eq("id", cicloSelecionado.id);
    setSalvando(false);
    if (error) {
      alert("Não foi possível salvar as turmas ofertadas: " + error.message);
      return;
    }
    setCiclos((atuais) => atuais.map((ciclo) =>
      ciclo.id === cicloSelecionado.id ? { ...ciclo, turmas_ofertadas: turmas } : ciclo
    ));
    alert("Turmas ofertadas do ciclo salvas com sucesso.");
  }
  async function alterarSituacaoCiclo(situacao: Ciclo["situacao"]) {
    if (!cicloSelecionado) return;
    const confirmacao = situacao === "aberto"
      ? `Abrir o período de rematrículas para ${cicloSelecionado.ano_destino}?`
      : situacao === "encerrado"
        ? `Encerrar o período de rematrículas para ${cicloSelecionado.ano_destino}?`
        : `Voltar o ciclo ${cicloSelecionado.ano_destino} para planejamento?`;
    if (!confirm(confirmacao)) return;
    const { error } = await supabase
      .from("ciclos_matricula")
      .update({ situacao, updated_at: new Date().toISOString() })
      .eq("id", cicloSelecionado.id);
    if (error) {
      alert("Não foi possível atualizar o período: " + error.message);
      return;
    }
    setCiclos((atuais) => atuais.map((ciclo) =>
      ciclo.id === cicloSelecionado.id ? { ...ciclo, situacao } : ciclo
    ));
  }
  async function criarProximoCiclo() {
    const ultimoAno = ciclos.reduce((maior, ciclo) => Math.max(maior, Number(ciclo.ano_destino)), 0);
    if (!ultimoAno) return;
    const novoAno = ultimoAno + 1;
    const origem = ultimoAno;
    if (!confirm(`Criar o ciclo de rematrícula ${origem} → ${novoAno}?`)) return;
    const { data, error } = await supabase
      .from("ciclos_matricula")
      .insert({
        ano_origem: origem,
        ano_destino: novoAno,
        data_abertura: `${origem}-12-01`,
        data_encerramento: `${origem}-12-31`,
        mensalidade_padrao: null,
        turmas_ofertadas: ORDEM_TURMAS,
        situacao: "planejamento",
      })
      .select("*")
      .single();
    if (error) {
      alert("Não foi possível criar o ciclo: " + error.message);
      return;
    }
    const novoCiclo = data as Ciclo;
    setCiclos((atuais) => [novoCiclo, ...atuais].sort((a, b) => b.ano_destino - a.ano_destino));
    setCicloId(novoCiclo.id);
    setAbaAtiva("rematriculas");
  }
  function abrirModal(aluno: Aluno, matricula?: Matricula) {
    setAlunoSelecionado(aluno);
    setMatriculaSelecionada(matricula || null);
    setTurmaDestino(matricula?.turma || PROXIMA_TURMA[aluno.turma] || aluno.turma);
    setTurnoDestino(matricula?.turno || aluno.turno || "");
    const base = matricula?.mensalidade_integral ?? cicloSelecionado?.mensalidade_padrao ?? aluno.valor ?? 0;
    setMensalidadeIntegral(String(base));
    setDesconto(String(matricula?.desconto ?? 0));
    setTaxaMatricula(String(matricula?.taxa_matricula ?? 0));
    setVencimento(matricula?.vencimento || aluno.vencimento || "");
    setObservacoes(matricula?.observacoes || "");
  }
  function abrirModalTransferencia(aluno: Aluno) {
    setAlunoTransferenciaSelecionado(aluno);
    setDataSaida(dataHoje());
    setMotivoSaida("");
  }
  function fecharModalTransferencia() {
    setAlunoTransferenciaSelecionado(null);
    setMotivoSaida("");
  }
  function fecharModal() {
    setAlunoSelecionado(null);
    setMatriculaSelecionada(null);
  }
  async function registrarTransferencia() {
    if (!alunoTransferenciaSelecionado || !cicloSelecionado) return;
    if (!dataSaida) return alert("Informe a data da saída do aluno.");
    const aluno = alunoTransferenciaSelecionado;
    const matriculaAnterior = matriculasPorAluno.get(Number(aluno.id));
    const motivo = motivoSaida.trim();
    const dadosTransferencia = {
      situacao: "transferida",
      data_saida: dataSaida,
      motivo_saida: motivo || null,
      updated_at: new Date().toISOString(),
    };
    setSalvando(true);
    let matriculaCriadaId: number | null = null;
    try {
      if (matriculaAnterior) {
        const { error } = await supabase
          .from("matriculas")
          .update(dadosTransferencia)
          .eq("id", matriculaAnterior.id);
        if (error) throw error;
      } else {
        const mensalidadeBase = numero(aluno.valor);
        const { data, error } = await supabase
          .from("matriculas")
          .insert({
            aluno_id: aluno.id,
            ano_letivo: cicloSelecionado.ano_destino,
            tipo_matricula: "rematricula",
            turma: PROXIMA_TURMA[aluno.turma] || aluno.turma,
            turno: aluno.turno || null,
            mensalidade_integral: mensalidadeBase,
            mensalidade: mensalidadeBase,
            vencimento: aluno.vencimento || null,
            taxa_matricula: 0,
            desconto: 0,
            situacao: "transferida",
            data_matricula: null,
            data_confirmacao: null,
            data_saida: dataSaida,
            motivo_saida: motivo || null,
            observacoes: motivo ? `Transferência: ${motivo}` : "Transferência registrada na gestão de matrículas.",
            updated_at: new Date().toISOString(),
          })
          .select("id")
          .single();
        if (error) throw error;
        matriculaCriadaId = Number(data.id);
      }
      const { error: erroAluno } = await supabase
        .from("alunos")
        .update({
          status: "transferido",
          data_transferencia: dataSaida,
          observacao_transferencia: motivo || null,
        })
        .eq("id", aluno.id);
      if (erroAluno) {
        // Se a atualização do cadastro original falhar, tenta desfazer a matrícula do ciclo.
        if (matriculaAnterior) {
          await supabase.from("matriculas").update({
            situacao: matriculaAnterior.situacao,
            data_saida: matriculaAnterior.data_saida ?? null,
            motivo_saida: matriculaAnterior.motivo_saida ?? null,
          }).eq("id", matriculaAnterior.id);
        } else if (matriculaCriadaId) {
          await supabase.from("matriculas").delete().eq("id", matriculaCriadaId);
        }
        throw erroAluno;
      }
      fecharModalTransferencia();
      await carregarDadosCiclo(cicloSelecionado);
      alert(`${aluno.nome} foi registrado(a) como transferido(a). O histórico financeiro foi preservado.`);
    } catch (error: any) {
      console.error("Erro ao registrar transferência:", error);
      alert("Não foi possível registrar a transferência: " + (error?.message || "Erro inesperado."));
    } finally {
      setSalvando(false);
    }
  }
  async function gerarMensalidadesDoAno(matricula: Matricula, diaVencimento: number) {
    const ano = Number(matricula.ano_letivo);
    const valorMensalidade = numero(matricula.mensalidade);
    const bolsaIntegral = valorMensalidade === 0;
    if (!Number.isInteger(ano) || ano < 2000 || valorMensalidade < 0) {
      throw new Error("A matrícula não possui ano letivo ou mensalidade válida para gerar as cobranças.");
    }
    const { data: historico, error: erroHistorico } = await supabase
      .from("historico_pagamentos")
      .select("*")
      .eq("aluno_id", matricula.aluno_id)
      .eq("tipo", "mensalidade");
    if (erroHistorico) throw erroHistorico;
    const registrosAtivos = (historico || []).filter((registro: any) => {
      const status = normalizarTextoFinanceiro(registro.status);
      return status !== "cancelado" && status !== "estornado";
    });
    const hoje = dataHoje();
    const novasCobrancas: any[] = [];
    for (let indiceMes = 0; indiceMes < MESES_COMPETENCIA.length; indiceMes++) {
      const nomeMes = normalizarTextoFinanceiro(MESES_COMPETENCIA[indiceMes]);
      const nomeMesExibicao = MESES_COMPETENCIA[indiceMes].charAt(0).toUpperCase() + MESES_COMPETENCIA[indiceMes].slice(1);
      const dataVencimento = montarDataVencimento(ano, indiceMes, diaVencimento);
      const existentes = registrosAtivos.filter((registro: any) => {
        const competencia = extrairCompetenciaCobranca(registro);
        return competencia.mes === nomeMes && competencia.ano === String(ano);
      });
      if (existentes.length > 0) {
        // Mantém pagamentos, pagamentos parciais e acordos exatamente como estão.
        // Só atualiza cobranças ainda totalmente em aberto para refletir a condição
        // individual salva na rematrícula (valor e dia de vencimento).
        for (const cobranca of existentes) {
          const status = normalizarTextoFinanceiro(cobranca.status);
          const valorPago = numero(cobranca.valor_pago);
          const podeAtualizar =
            (status === "pendente" || status === "atrasado") &&
            valorPago <= 0;
          if (podeAtualizar) {
            const detalhesAntigos =
              cobranca.detalhes_metodos && typeof cobranca.detalhes_metodos === "object"
                ? cobranca.detalhes_metodos
                : {};
            const { error: erroAtualizacao } = await supabase
              .from("historico_pagamentos")
              .update({
                descricao: bolsaIntegral
                  ? `Mensalidade Escolar - ${nomeMesExibicao}/${ano} (Bolsa integral)`
                  : `Mensalidade Escolar - ${nomeMesExibicao}/${ano}`,
                mes_referencia: nomeMesExibicao,
                valor_total: valorMensalidade,
                valor_pago: bolsaIntegral ? 0 : cobranca.valor_pago,
                data_vencimento: dataVencimento,
                status: bolsaIntegral
                  ? "pago"
                  : dataVencimento < hoje ? "atrasado" : "pendente",
                detalhes_metodos: bolsaIntegral
                  ? {
                      ...detalhesAntigos,
                      forma_geradora: "Bolsa integral - isenção de cobrança",
                      isencao_bolsa_integral: true,
                    }
                  : detalhesAntigos,
              })
              .eq("id", cobranca.id);
            if (erroAtualizacao) throw erroAtualizacao;
          }
        }
        continue;
      }
      novasCobrancas.push({
        aluno_id: matricula.aluno_id,
        tipo: "mensalidade",
        descricao: bolsaIntegral
          ? `Mensalidade Escolar - ${nomeMesExibicao}/${ano} (Bolsa integral)`
          : `Mensalidade Escolar - ${nomeMesExibicao}/${ano}`,
        mes_referencia: nomeMesExibicao,
        valor_total: valorMensalidade,
        valor_pago: 0,
        status: bolsaIntegral ? "pago" : dataVencimento < hoje ? "atrasado" : "pendente",
        data_pagamento: null,
        data_vencimento: dataVencimento,
        detalhes_metodos: bolsaIntegral
          ? {
              forma_geradora: "Bolsa integral - isenção de cobrança",
              isencao_bolsa_integral: true,
            }
          : {},
      });
    }
    if (novasCobrancas.length > 0) {
      const { error: erroInsercao } = await supabase
        .from("historico_pagamentos")
        .insert(novasCobrancas);
      if (erroInsercao) throw erroInsercao;
    }
    return novasCobrancas.length;
  }
  async function gerarTaxaMatricula(matricula: Matricula): Promise<boolean> {
    const valorTaxa = numero(matricula.taxa_matricula);
    const ano = Number(matricula.ano_letivo);
    if (valorTaxa <= 0) return false;
    if (!Number.isInteger(ano) || ano < 2000) {
      throw new Error("Não foi possível identificar o ano letivo da taxa de matrícula.");
    }
    const descricao = `Taxa de matrícula - ${ano}`;
    const { data: historico, error } = await supabase
      .from("historico_pagamentos")
      .select("*")
      .eq("aluno_id", matricula.aluno_id)
      .eq("tipo", "taxa_matricula");
    if (error) throw error;
    const existente = (historico || []).find((registro: any) =>
      normalizarTextoFinanceiro(registro.descricao) === normalizarTextoFinanceiro(descricao)
    );
    if (existente) {
      const status = normalizarTextoFinanceiro(existente.status);
      const podeAtualizar =
        (status === "pendente" || status === "atrasado") &&
        numero(existente.valor_pago) <= 0;
      if (podeAtualizar && numero(existente.valor_total) !== valorTaxa) {
        const { error: erroAtualizacao } = await supabase
          .from("historico_pagamentos")
          .update({ valor_total: valorTaxa })
          .eq("id", existente.id);
        if (erroAtualizacao) throw erroAtualizacao;
      }
      return false;
    }
    const { error: erroInsercao } = await supabase
      .from("historico_pagamentos")
      .insert({
        aluno_id: matricula.aluno_id,
        tipo: "taxa_matricula",
        descricao,
        mes_referencia: "Avulso",
        valor_total: valorTaxa,
        valor_pago: 0,
        status: "pendente",
        data_pagamento: dataHoje(),
        data_vencimento: dataHoje(),
        detalhes_metodos: {},
      });
    if (erroInsercao) throw erroInsercao;
    return true;
  }
  async function gerarCobrancasMateriaisDaRematricula(matricula: Matricula): Promise<{ papelariaCriada: boolean; livrosCriados: boolean }> {
    const ano = Number(matricula.ano_letivo);
    if (!Number.isInteger(ano) || ano < 2000) {
      throw new Error("Não foi possível identificar o ano letivo das cobranças de livros e papelaria.");
    }

    const etapa = obterEtapaEValorDosLivros(matricula.turma);
    if (!etapa) {
      throw new Error(`A turma ${matricula.turma || "não identificada"} não possui uma etapa escolar configurada para a cobrança de livros.`);
    }

    const cobrancas = [
      {
        tipo: "taxa_papelaria",
        descricao: `Taxa de papelaria - ${ano}`,
        valor: 300,
      },
      {
        tipo: "livros",
        descricao: `Livros didáticos - ${ano}`,
        valor: etapa.valorLivros,
      },
    ];

    const { data: historico, error: erroHistorico } = await supabase
      .from("historico_pagamentos")
      .select("*")
      .eq("aluno_id", matricula.aluno_id)
      .in("tipo", ["taxa_papelaria", "livros"]);
    if (erroHistorico) throw erroHistorico;

    const resultado = { papelariaCriada: false, livrosCriados: false };
    const hoje = dataHoje();

    for (const cobranca of cobrancas) {
      const existente = (historico || []).find((registro: any) =>
        normalizarTextoFinanceiro(registro.tipo) === normalizarTextoFinanceiro(cobranca.tipo) &&
        normalizarTextoFinanceiro(registro.descricao) === normalizarTextoFinanceiro(cobranca.descricao)
      );

      if (existente) {
        const statusExistente = normalizarTextoFinanceiro(existente.status);
        const registroAtivo = statusExistente !== "cancelado" && statusExistente !== "estornado";
        if (registroAtivo) {
          const podeAtualizar =
            (statusExistente === "pendente" || statusExistente === "atrasado") &&
            numero(existente.valor_pago) <= 0;

          if (podeAtualizar && numero(existente.valor_total) !== cobranca.valor) {
            const { error: erroAtualizacao } = await supabase
              .from("historico_pagamentos")
              .update({
                valor_total: cobranca.valor,
                data_vencimento: existente.data_vencimento || hoje,
                detalhes_metodos: {
                  ...(existente.detalhes_metodos && typeof existente.detalhes_metodos === "object" ? existente.detalhes_metodos : {}),
                  forma_geradora: "Confirmação de rematrícula",
                  ano_letivo: ano,
                  etapa_escolar: etapa.etapa,
                },
              })
              .eq("id", existente.id);
            if (erroAtualizacao) throw erroAtualizacao;
          }
          continue;
        }
      }

      const { error: erroInsercao } = await supabase
        .from("historico_pagamentos")
        .insert({
          aluno_id: matricula.aluno_id,
          tipo: cobranca.tipo,
          descricao: cobranca.descricao,
          mes_referencia: "Avulso",
          valor_total: cobranca.valor,
          valor_pago: 0,
          status: "pendente",
          data_pagamento: hoje,
          data_vencimento: hoje,
          detalhes_metodos: {
            forma_geradora: "Confirmação de rematrícula",
            ano_letivo: ano,
            etapa_escolar: etapa.etapa,
          },
        });
      if (erroInsercao) throw erroInsercao;

      if (cobranca.tipo === "taxa_papelaria") resultado.papelariaCriada = true;
      if (cobranca.tipo === "livros") resultado.livrosCriados = true;
    }

    return resultado;
  }

  async function salvarMatricula(situacao: "pendente" | "confirmada") {
    if (!alunoSelecionado || !cicloSelecionado) return;
    const base = numero(mensalidadeIntegral);
    const descontoValor = numero(desconto);
    const taxa = numero(taxaMatricula);
    if (!turmaDestino) return alert("Selecione a turma do próximo ano.");
    if (mensalidadeIntegral.trim() === "" || base < 0) {
      return alert("Informe um valor válido para a mensalidade integral. Para bolsa integral, informe R$ 0,00.");
    }
    if (descontoValor < 0 || descontoValor > base) return alert("O desconto deve estar entre R$ 0,00 e o valor da mensalidade integral.");
    if (taxa < 0) return alert("A taxa de matrícula não pode ser negativa.");
    if (situacao === "confirmada" && cicloSelecionado.situacao !== "aberto") {
      return alert("Este ciclo ainda não está aberto. Altere a situação do ciclo para 'Aberto' antes de confirmar matrículas.");
    }
    // Mantém o dia de vencimento individual já informado no cadastro do aluno.
    // Se ainda não houver um dia cadastrado, preserva o padrão atual do financeiro (dia 5).
    const diaInformado = Number.parseInt(String(vencimento || alunoSelecionado.vencimento || "5"), 10);
    if (situacao === "confirmada" && (!Number.isInteger(diaInformado) || diaInformado < 1 || diaInformado > 31)) {
      return alert("Informe um dia de vencimento individual válido, entre 1 e 31.");
    }
    const vencimentoSalvo = situacao === "confirmada"
      ? String(diaInformado)
      : (vencimento || alunoSelecionado.vencimento || null);
    const hoje = dataHoje();
    const dados = {
      aluno_id: alunoSelecionado.id,
      ano_letivo: cicloSelecionado.ano_destino,
      tipo_matricula: "rematricula",
      turma: turmaDestino,
      turno: turnoDestino || null,
      mensalidade_integral: base,
      mensalidade: Math.max(0, base - descontoValor),
      desconto: descontoValor,
      taxa_matricula: taxa,
      vencimento: vencimentoSalvo,
      situacao,
      data_matricula: situacao === "confirmada" ? hoje : null,
      data_confirmacao: situacao === "confirmada" ? hoje : null,
      observacoes: observacoes.trim() || null,
      updated_at: new Date().toISOString(),
    };
    setSalvando(true);
    try {
      let matriculaSalva: Matricula;
      if (matriculaSelecionada) {
        const { data, error } = await supabase
          .from("matriculas")
          .update(dados)
          .eq("id", matriculaSelecionada.id)
          .select("*")
          .single();
        if (error) throw error;
        matriculaSalva = data as Matricula;
      } else {
        const { data, error } = await supabase
          .from("matriculas")
          .insert(dados)
          .select("*")
          .single();
        if (error) throw error;
        matriculaSalva = data as Matricula;
      }
      let novasMensalidades = 0;
      let taxaMatriculaCriada = false;
      let cobrancasMateriais = { papelariaCriada: false, livrosCriados: false };
      if (situacao === "confirmada") {
        novasMensalidades = await gerarMensalidadesDoAno(matriculaSalva, diaInformado);
        taxaMatriculaCriada = await gerarTaxaMatricula(matriculaSalva);
        cobrancasMateriais = await gerarCobrancasMateriaisDaRematricula(matriculaSalva);
      }
      fecharModal();
      await carregarDadosCiclo(cicloSelecionado);
      if (situacao === "confirmada") {
        const mensagemMensalidades = novasMensalidades > 0
          ? `${novasMensalidades} mensalidade(s) que estavam faltando foram cadastradas para ${cicloSelecionado.ano_destino}.`
          : `As 12 competências de ${cicloSelecionado.ano_destino} já estavam cadastradas.`;
        const mensagemTaxa = numero(matriculaSalva.taxa_matricula) > 0
          ? (taxaMatriculaCriada
            ? ` A taxa de matrícula de ${moeda(matriculaSalva.taxa_matricula)} também foi lançada na ficha do aluno.`
            : " A taxa de matrícula já possuía um lançamento na ficha; não foi criada uma cobrança duplicada.")
          : "";
        const mensagemBolsa = numero(matriculaSalva.mensalidade) === 0
          ? " A bolsa integral foi aplicada: as mensalidades foram registradas com valor zero e sem cobrança financeira."
          : "";
        const mensagemPapelaria = cobrancasMateriais.papelariaCriada
          ? " A taxa de papelaria de R$ 300,00 foi lançada."
          : " A taxa de papelaria já possuía lançamento ativo e não foi duplicada.";
        const etapaLivros = obterEtapaEValorDosLivros(matriculaSalva.turma);
        const mensagemLivros = cobrancasMateriais.livrosCriados
          ? ` A cobrança dos livros de ${moeda(etapaLivros?.valorLivros)} foi lançada (${etapaLivros?.etapa}).`
          : " A cobrança dos livros já possuía lançamento ativo e não foi duplicada.";
        alert(
          `Rematrícula confirmada! ${mensagemMensalidades}${mensagemTaxa}${mensagemPapelaria}${mensagemLivros}${mensagemBolsa} Os valores de papelaria e livros ficam como cobranças avulsas integrais e podem ser parcelados depois pelo PDV.`
        );
      } else {
        alert("Pendência salva com sucesso!");
      }
    } catch (error: any) {
      console.error("Erro ao salvar rematrícula ou gerar mensalidades:", error);
      alert(
        `Não foi possível concluir a operação: ${error?.message || "Erro inesperado."}\n\n` +
        "Confira o registro e tente novamente. A rotina pode ser executada novamente sem duplicar competências já cadastradas."
      );
    } finally {
      setSalvando(false);
    }
  }
  const alunosDaAba = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    const filtrar = (lista: Aluno[]) => lista.filter((aluno) =>
      !termo || aluno.nome?.toLocaleLowerCase("pt-BR").includes(termo)
    );
    if (abaAtiva === "rematriculas") return filtrar(alunosRematricula);
    if (abaAtiva === "pendentes") return filtrar(itensPendentes);
    if (abaAtiva === "confirmadas") return filtrar(itensConfirmados);
    if (abaAtiva === "concluintes") return filtrar(concluintes);
    if (abaAtiva === "semOferta") return filtrar(alunosSemOferta);
    if (abaAtiva === "transferidos") return filtrar(alunosTransferidos);
    return [];
  }, [abaAtiva, busca, alunosRematricula, itensPendentes, itensConfirmados, concluintes, alunosSemOferta, alunosTransferidos]);
  if (verificandoAcesso || !autorizado) {
    return (
      <div className="p-10 text-center text-slate-400 font-black uppercase tracking-widest text-xs animate-pulse">
        Validando permissões...
      </div>
    );
  }
  return (
    <div className="min-h-screen w-full bg-slate-50/70 p-4 pb-28 font-sans md:p-8 lg:p-10">
      <div className="mx-auto w-full max-w-[1500px]">
        <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="mb-2 text-xs font-black uppercase tracking-[0.22em] text-blue-600">Gestão escolar • ABC DO PARK</p>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">Matrículas e Rematrículas</h1>
            <p className="mt-1 text-sm text-slate-500">Organize os ciclos letivos e confirme cada aluno individualmente.</p>
          </div>
          <button
            onClick={() => router.push("/admin/alunos")}
            className="rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm font-bold text-blue-700 shadow-sm transition hover:bg-blue-50"
          >
            ← Voltar para Alunos
          </button>
        </div>
        {erro && (
          <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
            {erro}
          </div>
        )}
        {ciclos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-blue-200 bg-white p-10 text-center shadow-sm">
            <div className="text-4xl">📚</div>
            <h2 className="mt-3 text-lg font-black text-slate-800">Nenhum ciclo letivo encontrado</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">Cadastre um ciclo na tabela ciclos_matricula do Supabase para começar a organizar as rematrículas.</p>
          </div>
        ) : (
          <>
            <section className="mb-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
              <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr_1fr] lg:items-end">
                <div>
                  <label className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-500">Ciclo letivo</label>
                  <select
                    value={cicloId ?? ""}
                    onChange={(e) => setCicloId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                  >
                    {ciclos.map((ciclo) => (
                      <option key={ciclo.id} value={ciclo.id}>{ciclo.ano_origem} → {ciclo.ano_destino}</option>
                    ))}
                  </select>
                  {cicloSelecionado && (
                    <p className="mt-2 text-xs text-slate-500">
                      Período previsto: {dataBR(cicloSelecionado.data_abertura)} a {dataBR(cicloSelecionado.data_encerramento)}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-500">Mensalidade padrão de {cicloSelecionado?.ano_destino}</label>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">R$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={mensalidadePadraoRascunho}
                        onChange={(e) => setMensalidadePadraoRascunho(e.target.value)}
                        placeholder="0,00"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <button
                      onClick={salvarMensalidadePadrao}
                      disabled={salvando}
                      className="rounded-xl bg-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
                    >
                      Salvar valor
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Esse valor será a referência inicial; cada aluno poderá ter um valor próprio.</p>
                </div>
                <div>
                  <label className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-500">Situação do período</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-2 text-[11px] font-black uppercase tracking-wide ${cicloSelecionado?.situacao === "aberto" ? "bg-emerald-100 text-emerald-700" : cicloSelecionado?.situacao === "encerrado" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"}`}>
                      {cicloSelecionado?.situacao === "aberto" ? "Aberto" : cicloSelecionado?.situacao === "encerrado" ? "Encerrado" : "Planejamento"}
                    </span>
                    <select
                      value={cicloSelecionado?.situacao || "planejamento"}
                      onChange={(e) => alterarSituacaoCiclo(e.target.value as Ciclo["situacao"])}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-400"
                    >
                      <option value="planejamento">Planejamento</option>
                      <option value="aberto">Aberto</option>
                      <option value="encerrado">Encerrado</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="mt-6 border-t border-slate-100 pt-5">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">Turmas ofertadas em {cicloSelecionado?.ano_destino}</h3>
                    <p className="mt-1 text-xs text-slate-500">Marque as turmas que a escola oferecerá no próximo ano. A configuração vale somente para este ciclo.</p>
                  </div>
                  <button
                    onClick={salvarTurmasOfertadas}
                    disabled={salvando}
                    className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Salvar turmas
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {ORDEM_TURMAS.map((turma) => (
                    <label key={turma} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50">
                      <input
                        type="checkbox"
                        checked={turmasOfertadasRascunho.includes(turma)}
                        onChange={(e) => {
                          const marcada = e.target.checked;
                          setTurmasOfertadasRascunho((atuais) =>
                            marcada ? [...atuais, turma] : atuais.filter((item) => item !== turma)
                          );
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      {turma}
                    </label>
                  ))}
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500">A mensalidade individual confirmada fica registrada no ciclo e não muda quando o valor padrão for alterado.</p>
                <button
                  onClick={criarProximoCiclo}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-black uppercase tracking-wide text-emerald-700 transition hover:bg-emerald-100"
                >
                  + Criar próximo ciclo
                </button>
              </div>
            </section>
            <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-wider text-blue-500">Elegíveis</p>
                <p className="mt-1 text-2xl font-black text-blue-800">{alunosRematricula.length}</p>
              </div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Pendentes</p>
                <p className="mt-1 text-2xl font-black text-amber-800">{itensPendentes.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600">Confirmadas</p>
                <p className="mt-1 text-2xl font-black text-emerald-800">{itensConfirmados.length}</p>
              </div>
              <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-wider text-violet-600">Concluintes</p>
                <p className="mt-1 text-2xl font-black text-violet-800">{concluintes.length}</p>
              </div>
            </section>
            <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
              <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap gap-2">
                  {([
                    ["rematriculas", "Rematrículas"],
                    ["novas", "Novas matrículas"],
                    ["pendentes", "Pendentes"],
                    ["confirmadas", "Confirmadas"],
                    ["concluintes", "Concluintes"],
                    ["semOferta", "Sem turma ofertada"],
                    ["transferidos", "Transferidos"],
                  ] as [Aba, string][]).map(([valor, titulo]) => (
                    <button
                      key={valor}
                      onClick={() => setAbaAtiva(valor)}
                      className={`rounded-xl px-3 py-2.5 text-[11px] font-black uppercase tracking-wide transition ${abaAtiva === valor ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"}`}
                    >
                      {titulo}
                      {valor === "pendentes" && <span className="ml-1 opacity-80">({itensPendentes.length})</span>}
                      {valor === "confirmadas" && <span className="ml-1 opacity-80">({itensConfirmados.length})</span>}
                      {valor === "semOferta" && <span className="ml-1 opacity-80">({alunosSemOferta.length})</span>}
                      {valor === "transferidos" && <span className="ml-1 opacity-80">({alunosTransferidos.length})</span>}
                    </button>
                  ))}
                </div>
                {abaAtiva !== "novas" && (
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar aluno pelo nome..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 lg:max-w-xs"
                  />
                )}
              </div>
              {carregando ? (
                <div className="py-16 text-center text-sm font-bold text-slate-400">Carregando dados do ciclo...</div>
              ) : abaAtiva === "novas" ? (
                novasMatriculas.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 px-5 py-12 text-center">
                    <div className="text-3xl">🆕</div>
                    <h3 className="mt-3 font-black text-slate-700">Nenhuma nova matrícula neste ciclo</h3>
                    <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">Depois que o aluno for cadastrado em Alunos e sua matrícula for registrada como “nova”, ela aparecerá nesta aba.</p>
                    <button onClick={() => router.push("/admin/alunos")} className="mt-4 rounded-xl bg-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-blue-700">Ir para cadastro de alunos</button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {novasMatriculas.map((matricula) => {
                      const aluno = alunosNovas.find((item) => Number(item.id) === Number(matricula.aluno_id)) || alunosOrigem.find((item) => Number(item.id) === Number(matricula.aluno_id));
                      return (
                        <div key={matricula.id} className="flex flex-col gap-3 rounded-2xl border border-slate-100 p-4 md:flex-row md:items-center md:justify-between">
                          <div>
                            <p className="font-black text-slate-800">{aluno?.nome || `Aluno #${matricula.aluno_id}`}</p>
                            <p className="mt-1 text-xs text-slate-500">{matricula.turma} • {matricula.turno || "Turno não informado"} • {moeda(matricula.mensalidade)}</p>
                          </div>
                          <span className={`w-fit rounded-full px-3 py-1.5 text-[10px] font-black uppercase ${matricula.situacao === "confirmada" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{matricula.situacao}</span>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : alunosDaAba.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="text-3xl">📋</div>
                  <p className="mt-3 font-black text-slate-700">Nenhum aluno encontrado nesta aba.</p>
                  <p className="mt-1 text-sm text-slate-400">Quando houver atualizações neste ciclo, elas aparecerão aqui.</p>
                </div>
              ) : (
                <div className="grid gap-3 xl:grid-cols-2">
                  {alunosDaAba
                    .sort((a, b) => {
                      const ordemA = ORDEM_TURMAS.indexOf(a.turma);
                      const ordemB = ORDEM_TURMAS.indexOf(b.turma);
                      return ordemA - ordemB || a.nome.localeCompare(b.nome, "pt-BR");
                    })
                    .map((aluno) => {
                      const matricula = matriculasPorAluno.get(Number(aluno.id));
                      const transferido = alunoFoiTransferido(aluno, matricula);
                      const concluinte = aluno.turma === "5º Ano" && !transferido;
                      const semOferta = !transferido && !concluinte && matricula?.situacao !== "confirmada" && Boolean(PROXIMA_TURMA[aluno.turma]) && !turmasOfertadasAtivas.includes(PROXIMA_TURMA[aluno.turma] as string);
                      const confirmada = !transferido && matricula?.situacao === "confirmada";
                      const pendente = !transferido && matricula?.situacao === "pendente";
                      return (
                        <article key={aluno.id} className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 transition hover:border-blue-100 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate font-black text-slate-800">{aluno.nome}</h3>
                              {transferido ? (
                                <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[9px] font-black uppercase text-rose-700">Transferido</span>
                              ) : confirmada ? (
                                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[9px] font-black uppercase text-emerald-700">Confirmada</span>
                              ) : pendente ? (
                                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[9px] font-black uppercase text-amber-700">Pendente</span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-xs font-semibold text-slate-500">Turma atual: {aluno.turma} {aluno.turno ? `• ${aluno.turno}` : ""}</p>
                            {transferido ? (
                              <p className="mt-1 text-xs font-bold text-rose-600">Saída registrada em {dataBR(matricula?.data_saida || aluno.data_transferencia)}{matricula?.motivo_saida || aluno.observacao_transferencia ? ` • ${matricula?.motivo_saida || aluno.observacao_transferencia}` : ""}</p>
                            ) : concluinte ? (
                              <p className="mt-1 text-xs font-bold text-violet-600">Conclui o ciclo oferecido pela escola</p>
                            ) : semOferta ? (
                              <p className="mt-1 text-xs font-bold text-amber-600">Próxima turma: {PROXIMA_TURMA[aluno.turma]} — não ofertada neste ciclo</p>
                            ) : (
                              <p className="mt-1 text-xs font-bold text-blue-600">Próxima turma: {matricula?.turma || PROXIMA_TURMA[aluno.turma]}</p>
                            )}
                            {matricula && (
                              <p className="mt-2 text-xs text-slate-500">
                                {moeda(matricula.mensalidade)} por mês{matricula.desconto > 0 ? ` • desconto ${moeda(matricula.desconto)}` : ""}
                              </p>
                            )}
                          </div>
                          {transferido ? (
                            <span className="shrink-0 rounded-xl bg-rose-50 px-3 py-2 text-[10px] font-black uppercase text-rose-700">Transferido</span>
                          ) : (
                            <div className="flex flex-col items-stretch gap-2 sm:items-end">
                              {concluinte ? (
                                <span className="shrink-0 rounded-xl bg-violet-50 px-3 py-2 text-center text-[10px] font-black uppercase text-violet-700">Concluinte</span>
                              ) : semOferta ? (
                                <span className="shrink-0 rounded-xl bg-amber-50 px-3 py-2 text-center text-[10px] font-black uppercase text-amber-700">Sem turma ofertada</span>
                              ) : confirmada ? (
                                <button
                                  onClick={() => abrirModal(aluno, matricula)}
                                  className="shrink-0 rounded-xl border border-slate-200 px-4 py-3 text-xs font-black uppercase tracking-wide text-slate-600 transition hover:bg-slate-50"
                                >
                                  Ver / editar valores
                                </button>
                              ) : (
                                <button
                                  onClick={() => abrirModal(aluno, matricula || undefined)}
                                  className="shrink-0 rounded-xl bg-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-blue-700"
                                >
                                  {pendente ? "Completar rematrícula" : "Iniciar rematrícula"}
                                </button>
                              )}
                              <button
                                onClick={() => abrirModalTransferencia(aluno)}
                                className="shrink-0 rounded-xl border border-rose-200 px-4 py-2.5 text-[10px] font-black uppercase tracking-wide text-rose-700 transition hover:bg-rose-50"
                              >
                                Registrar transferência
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {alunoSelecionado && cicloSelecionado && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-sm md:p-6">
          <div className="my-auto max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 rounded-t-3xl border-b border-slate-100 bg-white p-5 md:p-6">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-600">Rematrícula • {cicloSelecionado.ano_destino}</p>
                <h2 className="mt-1 text-xl font-black text-slate-900">{alunoSelecionado.nome}</h2>
                <p className="mt-1 text-xs text-slate-500">{alunoSelecionado.turma} → {turmaDestino || PROXIMA_TURMA[alunoSelecionado.turma]}</p>
              </div>
              <button onClick={fecharModal} className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-black text-slate-500 hover:bg-slate-200" aria-label="Fechar">✕</button>
            </div>
            <div className="space-y-5 p-5 md:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-wider text-slate-500">Turma do próximo ano</label>
                  <select value={turmaDestino} onChange={(e) => setTurmaDestino(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400">
                    {ORDEM_TURMAS.filter((turma) =>
                      (turma !== "Maternal" || alunoSelecionado.turma === "Maternal") &&
                      (turmasOfertadasAtivas.includes(turma) || turma === turmaDestino)
                    ).map((turma) => (
                      <option key={turma} value={turma}>{turma}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-[10px] font-black uppercase tracking-wider text-slate-500">Turno</label>
                  <input value={turnoDestino} onChange={(e) => setTurnoDestino(e.target.value)} placeholder="Ex.: Manhã, Tarde, Integral" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400" />
                </div>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="mb-3">
                  <h3 className="font-black text-blue-900">Condição financeira individual</h3>
                  <p className="mt-1 text-xs text-blue-700">O valor padrão do ciclo é apenas uma referência. Você pode ajustar a mensalidade deste aluno. Para bolsa integral, informe R$ 0,00 ou aplique desconto igual à mensalidade integral.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-600">Mensalidade integral (R$)</label>
                    <input type="number" min="0" step="0.01" value={mensalidadeIntegral} onChange={(e) => setMensalidadeIntegral(e.target.value)} className="w-full rounded-xl border border-blue-100 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-600">Desconto mensal (R$)</label>
                    <input type="number" min="0" step="0.01" value={desconto} onChange={(e) => setDesconto(e.target.value)} className="w-full rounded-xl border border-blue-100 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400" />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-4 py-3">
                  <span className="text-xs font-black uppercase tracking-wide text-slate-500">Mensalidade final</span>
                  <span className="text-xl font-black text-emerald-700">{moeda(valorFinal)}</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-600">Taxa de matrícula (R$)</label>
                    <input type="number" min="0" step="0.01" value={taxaMatricula} onChange={(e) => setTaxaMatricula(e.target.value)} className="w-full rounded-xl border border-blue-100 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-600">Vencimento</label>
                    <input value={vencimento} onChange={(e) => setVencimento(e.target.value)} placeholder="Ex.: 10" className="w-full rounded-xl border border-blue-100 bg-white px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-blue-400" />
                  </div>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-500">Observações</label>
                <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={3} placeholder="Condições combinadas com a família, observações ou acordos..." className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700 outline-none focus:border-blue-400" />
              </div>
              {cicloSelecionado.situacao !== "aberto" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                  O ciclo está em {cicloSelecionado.situacao === "planejamento" ? "planejamento" : "encerrado"}. Você pode salvar como pendência, mas só poderá confirmar a rematrícula quando o período estiver aberto.
                </div>
              )}
            </div>
            <div className="sticky bottom-0 flex flex-col-reverse gap-2 rounded-b-3xl border-t border-slate-100 bg-white p-5 sm:flex-row sm:justify-end md:px-6">
              <button onClick={fecharModal} disabled={salvando} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-black uppercase tracking-wide text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
              <button onClick={() => salvarMatricula("pendente")} disabled={salvando} className="rounded-xl bg-amber-100 px-4 py-3 text-xs font-black uppercase tracking-wide text-amber-800 hover:bg-amber-200 disabled:opacity-50">Salvar pendência</button>
              <button onClick={() => salvarMatricula("confirmada")} disabled={salvando || cicloSelecionado.situacao !== "aberto"} className="rounded-xl bg-emerald-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40">{salvando ? "Salvando..." : "Confirmar rematrícula"}</button>
            </div>
          </div>
        </div>
      )}
      {alunoTransferenciaSelecionado && cicloSelecionado && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-sm md:p-6">
          <div className="my-auto w-full max-w-lg rounded-3xl bg-white shadow-2xl">
            <div className="border-b border-slate-100 p-5 md:p-6">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-rose-600">Saída de aluno • {cicloSelecionado.ano_destino}</p>
              <h2 className="mt-1 text-xl font-black text-slate-900">Registrar transferência</h2>
              <p className="mt-1 text-sm text-slate-500">{alunoTransferenciaSelecionado.nome}</p>
            </div>
            <div className="space-y-4 p-5 md:p-6">
              <div>
                <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-500">Data da saída</label>
                <input type="date" value={dataSaida} onChange={(e) => setDataSaida(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-rose-400" />
              </div>
              <div>
                <label className="mb-1.5 block text-[10px] font-black uppercase tracking-wider text-slate-500">Motivo / observação (opcional)</label>
                <textarea value={motivoSaida} onChange={(e) => setMotivoSaida(e.target.value)} rows={3} placeholder="Ex.: mudança de cidade, transferência para outra escola..." className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-700 outline-none focus:border-rose-400" />
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                O cadastro do aluno será atualizado para “Transferido”. As cobranças e os pagamentos já registrados serão preservados, sem exclusão automática.
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 rounded-b-3xl border-t border-slate-100 bg-white p-5 sm:flex-row sm:justify-end md:px-6">
              <button onClick={fecharModalTransferencia} disabled={salvando} className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-black uppercase tracking-wide text-slate-600 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
              <button onClick={registrarTransferencia} disabled={salvando || !dataSaida} className="rounded-xl bg-rose-600 px-4 py-3 text-xs font-black uppercase tracking-wide text-white shadow-sm hover:bg-rose-700 disabled:opacity-50">{salvando ? "Registrando..." : "Confirmar transferência"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
