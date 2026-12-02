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

};



type Aba = "rematriculas" | "novas" | "pendentes" | "confirmadas" | "concluintes";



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



  const cicloSelecionado = useMemo(

    () => ciclos.find((ciclo) => ciclo.id === cicloId) || null,

    [ciclos, cicloId]

  );



  const valorFinal = Math.max(0, numero(mensalidadeIntegral) - numero(desconto));



  const matriculasPorAluno = useMemo(() => {

    const mapa = new Map<number, Matricula>();

    matriculas.forEach((matricula) => mapa.set(Number(matricula.aluno_id), matricula));

    return mapa;

  }, [matriculas]);



  const alunosRematricula = useMemo(

    () => alunosOrigem.filter((aluno) => Boolean(PROXIMA_TURMA[aluno.turma])),

    [alunosOrigem]

  );



  const concluintes = useMemo(

    () => alunosOrigem.filter((aluno) => aluno.turma === "5º Ano"),

    [alunosOrigem]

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

          .select("id,nome,turma,turno,status,valor,vencimento")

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

            .select("id,nome,turma,turno,status,valor,vencimento")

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



      // O cadastro de teste ID 63 permanece intacto, mas não entra na lista de rematrículas.

      // Alunos transferidos também não são candidatos.

      const ativos = listaAlunos.filter((aluno) =>

        Number(aluno.id) !== 63 &&

        String(aluno.status || "").toLowerCase() !== "transferido" &&

        Boolean(PROXIMA_TURMA[aluno.turma] || aluno.turma === "5º Ano")

      );

      setAlunosOrigem(ativos);



      const idsNovos = listaMatriculas

        .filter((matricula) => matricula.tipo_matricula === "nova")

        .map((matricula) => Number(matricula.aluno_id));

      const idsSemAluno = idsNovos.filter((id) => !ativos.some((aluno) => Number(aluno.id) === id));

      if (idsSemAluno.length > 0) {

        const { data: dadosNovos, error: erroNovos } = await supabase

          .from("alunos")

          .select("id,nome,turma,turno,status,valor,vencimento")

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



  function fecharModal() {

    setAlunoSelecionado(null);

    setMatriculaSelecionada(null);

  }



  async function gerarMensalidadesDoAno(matricula: Matricula, diaVencimento: number) {
    const ano = Number(matricula.ano_letivo);
    const valorMensalidade = numero(matricula.mensalidade);

    if (!Number.isInteger(ano) || ano < 2000 || valorMensalidade <= 0) {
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
            const { error: erroAtualizacao } = await supabase
              .from("historico_pagamentos")
              .update({
                descricao: `Mensalidade Escolar - ${nomeMesExibicao}/${ano}`,
                mes_referencia: nomeMesExibicao,
                valor_total: valorMensalidade,
                data_vencimento: dataVencimento,
                status: dataVencimento < hoje ? "atrasado" : "pendente",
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
        descricao: `Mensalidade Escolar - ${nomeMesExibicao}/${ano}`,
        mes_referencia: nomeMesExibicao,
        valor_total: valorMensalidade,
        valor_pago: 0,
        status: dataVencimento < hoje ? "atrasado" : "pendente",
        data_pagamento: null,
        data_vencimento: dataVencimento,
        detalhes_metodos: {},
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

  async function salvarMatricula(situacao: "pendente" | "confirmada") {
    if (!alunoSelecionado || !cicloSelecionado) return;

    const base = numero(mensalidadeIntegral);
    const descontoValor = numero(desconto);
    const taxa = numero(taxaMatricula);
    if (!turmaDestino) return alert("Selecione a turma do próximo ano.");
    if (base <= 0) return alert("Informe a mensalidade integral deste aluno.");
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
      if (situacao === "confirmada") {
        novasMensalidades = await gerarMensalidadesDoAno(matriculaSalva, diaInformado);
      }

      fecharModal();
      await carregarDadosCiclo(cicloSelecionado);

      if (situacao === "confirmada") {
        alert(
          novasMensalidades > 0
            ? `Rematrícula confirmada! ${novasMensalidades} mensalidade(s) que estavam faltando foram cadastradas para ${cicloSelecionado.ano_destino}. As cobranças em aberto foram ajustadas ao valor e vencimento individuais; pagamentos e acordos existentes foram preservados.`
            : `Rematrícula confirmada! As 12 competências de ${cicloSelecionado.ano_destino} já estavam cadastradas. As cobranças em aberto foram conferidas com o valor e vencimento individuais.`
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

    return [];

  }, [abaAtiva, busca, alunosRematricula, itensPendentes, itensConfirmados, concluintes]);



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

                  ] as [Aba, string][]).map(([valor, titulo]) => (

                    <button

                      key={valor}

                      onClick={() => setAbaAtiva(valor)}

                      className={`rounded-xl px-3 py-2.5 text-[11px] font-black uppercase tracking-wide transition ${abaAtiva === valor ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"}`}

                    >

                      {titulo}

                      {valor === "pendentes" && <span className="ml-1 opacity-80">({itensPendentes.length})</span>}

                      {valor === "confirmadas" && <span className="ml-1 opacity-80">({itensConfirmados.length})</span>}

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

                      const concluinte = aluno.turma === "5º Ano";

                      const confirmada = matricula?.situacao === "confirmada";

                      const pendente = matricula?.situacao === "pendente";

                      return (

                        <article key={aluno.id} className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 transition hover:border-blue-100 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between">

                          <div className="min-w-0">

                            <div className="flex flex-wrap items-center gap-2">

                              <h3 className="truncate font-black text-slate-800">{aluno.nome}</h3>

                              {confirmada ? (

                                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[9px] font-black uppercase text-emerald-700">Confirmada</span>

                              ) : pendente ? (

                                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[9px] font-black uppercase text-amber-700">Pendente</span>

                              ) : null}

                            </div>

                            <p className="mt-1 text-xs font-semibold text-slate-500">Turma atual: {aluno.turma} {aluno.turno ? `• ${aluno.turno}` : ""}</p>

                            {concluinte ? (

                              <p className="mt-1 text-xs font-bold text-violet-600">Conclui o ciclo oferecido pela escola</p>

                            ) : (

                              <p className="mt-1 text-xs font-bold text-blue-600">Próxima turma: {matricula?.turma || PROXIMA_TURMA[aluno.turma]}</p>

                            )}

                            {matricula && (

                              <p className="mt-2 text-xs text-slate-500">

                                {moeda(matricula.mensalidade)} por mês{matricula.desconto > 0 ? ` • desconto ${moeda(matricula.desconto)}` : ""}

                              </p>

                            )}

                          </div>



                          {concluinte ? (

                            <span className="shrink-0 rounded-xl bg-violet-50 px-3 py-2 text-[10px] font-black uppercase text-violet-700">Concluinte</span>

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

                    {ORDEM_TURMAS.filter((turma) => turma !== "Maternal" || alunoSelecionado.turma === "Maternal").map((turma) => (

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

                  <p className="mt-1 text-xs text-blue-700">O valor padrão do ciclo é apenas uma referência. Você pode ajustar a mensalidade deste aluno.</p>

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

    </div>

  );

}
