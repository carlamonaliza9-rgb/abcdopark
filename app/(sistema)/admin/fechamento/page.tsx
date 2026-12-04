"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const ANO_LETIVO = "2026";
const CHAVE_BACKUP_PROMOCAO = "abc_do_park_fechamento_backup_2026";
const EMAILS_ADMIN = ["carlamonaliza9@gmail.com", "diretoria@abcdopark.com"];

// Dicionário de abreviações das disciplinas
const mapaAbreviacoes: Record<string, string> = {
  "ARTES": "Art",
  "CIÊNCIAS": "Cie",
  "ED.FÍSICA": "EdF",
  "GEOGRAFIA": "Geo",
  "HISTÓRIA": "His",
  "INGLÊS": "Ing",
  "MATEMÁTICA": "Mat",
  "MÚSICA": "Mús",
  "PORTUGUÊS": "Por",
  "XADREZ": "Xad",
};

function normalizarNomeMateria(nome: string) {
  return String(nome || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function abreviarMateria(nome: string) {
  const nomeUpper = nome.toUpperCase().trim();
  if (mapaAbreviacoes[nomeUpper]) return mapaAbreviacoes[nomeUpper];
  return nome.substring(0, 3).charAt(0).toUpperCase() + nome.substring(1, 3).toLowerCase();
}

function numeroNota(valor: any): number | null {
  if (valor === null || valor === undefined || String(valor).trim() === "") return null;
  const convertido = Number(String(valor).trim().replace(",", "."));
  return Number.isFinite(convertido) ? convertido : null;
}

/**
 * Mesma regra usada no boletim:
 * R1 pode substituir a menor nota entre B1 e B2; R2 pode substituir a menor
 * entre B3 e B4, desde que a recuperação seja maior. A média é dividida por 4.
 * Bimestres vazios contam como zero; recuperação vazia/zero não substitui.
 */
function obterMediaFinal(n: any): number {
  const b1 = numeroNota(n?.bimestre1) ?? 0;
  const b2 = numeroNota(n?.bimestre2) ?? 0;
  const b3 = numeroNota(n?.bimestre3) ?? 0;
  const b4 = numeroNota(n?.bimestre4) ?? 0;
  const r1 = numeroNota(n?.recuperacao1);
  const r2 = numeroNota(n?.recuperacao2);

  const menorB1B2 = Math.min(b1, b2);
  const maiorB1B2 = Math.max(b1, b2);
  const notaR1 = r1 !== null && r1 > 0 && r1 > menorB1B2 ? r1 : menorB1B2;

  const menorB3B4 = Math.min(b3, b4);
  const maiorB3B4 = Math.max(b3, b4);
  const notaR2 = r2 !== null && r2 > 0 && r2 > menorB3B4 ? r2 : menorB3B4;

  return Number(((maiorB1B2 + notaR1 + maiorB3B4 + notaR2) / 4).toFixed(1));
}

function alunoTransferido(aluno: any) {
  return String(aluno?.status || "").trim().toLowerCase() === "transferido" ||
    String(aluno?.situacao_academica || "").trim().toLowerCase() === "transferido";
}

type BackupPromocao = {
  id: number | string;
  turma: string;
  situacao_academica: string;
};

export default function FechamentoLetivo() {
  const [alunos, setAlunos] = useState<any[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [ultimoBackup, setUltimoBackup] = useState<BackupPromocao[] | null>(null);
  const [ehAdmin, setEhAdmin] = useState(false);

  const turmasOrdem = [
    "Maternal", "Jardim I", "Jardim II",
    "1º Ano", "2º Ano", "3º Ano", "4º Ano", "5º Ano",
  ];

  async function verificarAdmin() {
    try {
      const { data: { user }, error: erroAuth } = await supabase.auth.getUser();
      if (erroAuth || !user) return false;

      const { data: perfil, error: erroPerfil } = await supabase
        .from("perfis")
        .select("cargo")
        .eq("id", user.id)
        .maybeSingle();

      if (erroPerfil) console.warn("Não foi possível consultar o perfil do usuário:", erroPerfil);
      const email = String(user.email || "").toLowerCase();
      return perfil?.cargo === "Admin" || EMAILS_ADMIN.includes(email);
    } catch (error) {
      console.error("Erro ao verificar permissão administrativa:", error);
      return false;
    }
  }

  async function carregarDados() {
    setCarregando(true);
    try {
      const adminAtual = await verificarAdmin();
      setEhAdmin(adminAtual);

      const [resultadoAlunos, resultadoNotas, resultadoDisciplinas] = await Promise.all([
        supabase.from("alunos").select("*").order("nome"),
        supabase.from("boletins").select("*").eq("ano", ANO_LETIVO),
        supabase.from("turma_disciplinas").select("nome_turma, disciplina").eq("ano", ANO_LETIVO),
      ]);

      if (resultadoAlunos.error) throw new Error(`Erro ao buscar alunos: ${resultadoAlunos.error.message}`);
      if (resultadoNotas.error) throw new Error(`Erro ao buscar boletins de ${ANO_LETIVO}: ${resultadoNotas.error.message}`);
      if (resultadoDisciplinas.error) throw new Error(`Erro ao buscar as disciplinas das turmas: ${resultadoDisciplinas.error.message}`);

      const listaAlunos = resultadoAlunos.data || [];
      const todasNotas = resultadoNotas.data || [];
      const disciplinasConfiguradas = resultadoDisciplinas.data || [];

      // Alunos que já foram promovidos neste fechamento ficam protegidos contra
      // o recálculo das notas de 2026 na turma nova. O backup também persiste
      // quando a página é atualizada.
      const idsComPromocaoPendente = new Set<string>();
      try {
        const backupPromocao = localStorage.getItem(CHAVE_BACKUP_PROMOCAO);
        if (backupPromocao) {
          const registrosBackup = JSON.parse(backupPromocao);
          if (Array.isArray(registrosBackup)) {
            registrosBackup.forEach((registro: any) => idsComPromocaoPendente.add(String(registro.id)));
          }
        }
      } catch (error) {
        console.warn("Não foi possível ler o backup de promoção:", error);
      }

      const disciplinasPorTurma: Record<string, string[]> = {};
      disciplinasConfiguradas.forEach((item: any) => {
        const turma = String(item.nome_turma || "").trim();
        const disciplina = String(item.disciplina || "").trim();
        if (!turma || !disciplina) return;
        if (!disciplinasPorTurma[turma]) disciplinasPorTurma[turma] = [];
        if (!disciplinasPorTurma[turma].some(nome => normalizarNomeMateria(nome) === normalizarNomeMateria(disciplina))) {
          disciplinasPorTurma[turma].push(disciplina);
        }
      });

      const promessasDeAtualizacao: Array<Promise<any>> = [];

      const alunosProcessados = listaAlunos.map((aluno: any) => {
        const notasDoAluno = todasNotas.filter((nota: any) => String(nota.aluno_id) === String(aluno.id));
        const materiasEsperadas = disciplinasPorTurma[String(aluno.turma || "").trim()] || [];
        const nomesDasMaterias = Array.from(new Set([
          ...materiasEsperadas,
          ...notasDoAluno.map((nota: any) => String(nota.disciplina || "").trim()).filter(Boolean),
        ])).sort((a, b) => a.localeCompare(b, "pt-BR"));

        const mediasMaterias = nomesDasMaterias.map(nomeMateria => {
          const disciplina = notasDoAluno.find((nota: any) =>
            normalizarNomeMateria(nota.disciplina) === normalizarNomeMateria(nomeMateria)
          );
          if (!disciplina) {
            return {
              nome: nomeMateria,
              media: null,
              notasLancadas: 0,
              temRegistro: false,
              completa: false,
            };
          }

          const notasLancadas = ["bimestre1", "bimestre2", "bimestre3", "bimestre4"]
            .filter(campo => numeroNota(disciplina[campo]) !== null).length;

          return {
            id: disciplina.id,
            nome: nomeMateria,
            media: obterMediaFinal(disciplina),
            notasLancadas,
            temRegistro: true,
            completa: notasLancadas === 4,
          };
        });

        // Não considera o ano fechado se a turma não tiver disciplinas cadastradas,
        // se faltar um boletim previsto ou se houver qualquer boletim incompleto.
        const fechamentoCompleto = materiasEsperadas.length > 0 &&
          materiasEsperadas.every(nomeEsperado => {
            const materia = mediasMaterias.find((m: any) =>
              normalizarNomeMateria(m.nome) === normalizarNomeMateria(nomeEsperado)
            );
            return Boolean(materia?.temRegistro && materia.notasLancadas === 4);
          }) && mediasMaterias.filter((m: any) => m.temRegistro).every((m: any) => m.notasLancadas === 4);

        const passouEmTodas = fechamentoCompleto &&
          mediasMaterias.filter((m: any) => m.temRegistro).every((m: any) => m.media !== null && m.media >= 7);

        let situacaoCalculada = aluno.situacao_academica || "Em curso";
        const jaPromovidoNesteFechamento = idsComPromocaoPendente.has(String(aluno.id));
        if (alunoTransferido(aluno)) {
          situacaoCalculada = "Transferido";
        } else if (!jaPromovidoNesteFechamento && (!aluno.situacao_academica || aluno.situacao_academica === "Em curso")) {
          if (fechamentoCompleto) {
            situacaoCalculada = passouEmTodas ? "Aprovado" : "Reprovado";
            if (adminAtual) {
              promessasDeAtualizacao.push(
                Promise.resolve(
                  supabase.from("alunos")
                    .update({ situacao_academica: situacaoCalculada })
                    .eq("id", aluno.id)
                    .then((resultado: any) => ({ alunoId: aluno.id, ...resultado }))
                )
              );
            }
          } else {
            situacaoCalculada = "Em curso";
          }
        }

        return {
          ...aluno,
          mediasMaterias,
          fechamentoCompleto,
          disciplinasEsperadas: materiasEsperadas.length,
          situacao_academica: situacaoCalculada,
        };
      });

      setAlunos(alunosProcessados);

      if (promessasDeAtualizacao.length > 0) {
        const resultados = await Promise.all(promessasDeAtualizacao);
        const falhas = resultados.filter((resultado: any) => resultado.error);
        if (falhas.length > 0) {
          console.error("Falha ao salvar situações acadêmicas automáticas:", falhas);
          alert(`As médias foram calculadas, mas ${falhas.length} situação(ões) não puderam ser salvas. Verifique as permissões do banco de dados.`);
        }
      }
    } catch (err: any) {
      console.error("Erro no fechamento letivo:", err);
      alert(err?.message || "Não foi possível carregar os dados do fechamento letivo.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    try {
      const backupSalvo = localStorage.getItem(CHAVE_BACKUP_PROMOCAO);
      if (backupSalvo) {
        const backup = JSON.parse(backupSalvo);
        if (Array.isArray(backup) && backup.length > 0) setUltimoBackup(backup);
        else localStorage.removeItem(CHAVE_BACKUP_PROMOCAO);
      }
    } catch (error) {
      console.warn("Backup local de promoção inválido; removendo:", error);
      localStorage.removeItem(CHAVE_BACKUP_PROMOCAO);
    }
    carregarDados();
    // A carga inicial deve ocorrer apenas uma vez ao abrir a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function atualizarAluno(id: any, campo: string, valor: any) {
    if (!ehAdmin) {
      alert("Somente um usuário administrador pode alterar a situação acadêmica.");
      return;
    }

    const aluno = alunos.find(a => String(a.id) === String(id));
    if (!aluno) return;

    if ((valor === "Aprovado" || valor === "Reprovado") && !aluno.fechamentoCompleto) {
      alert("Não é possível definir aprovação ou reprovação: ainda faltam notas ou disciplinas do ano letivo 2026.");
      return;
    }

    if (alunoTransferido(aluno) && valor !== "Transferido") {
      alert("Este aluno está marcado como transferido. Regularize a situação de transferência antes de alterar o fechamento.");
      return;
    }

    const valorAnterior = aluno[campo];
    setAlunos(prev => prev.map(a => a.id === id ? { ...a, [campo]: valor } : a));

    const { error } = await supabase.from("alunos").update({ [campo]: valor }).eq("id", id);
    if (error) {
      console.error("Erro na atualização do aluno:", error);
      alert("Erro ao salvar no banco: " + error.message);
      setAlunos(prev => prev.map(a => a.id === id ? { ...a, [campo]: valorAnterior } : a));
    }
  }

  async function promoverAprovados() {
    if (!(await verificarAdmin())) {
      alert("Apenas um administrador pode promover os alunos.");
      return;
    }

    const aprovados = alunos.filter(aluno =>
      aluno.situacao_academica === "Aprovado" &&
      aluno.fechamentoCompleto &&
      !alunoTransferido(aluno) &&
      turmasOrdem.indexOf(aluno.turma) >= 0 &&
      turmasOrdem.indexOf(aluno.turma) < turmasOrdem.length - 1
    );

    const concluintes = alunos.filter(aluno =>
      aluno.situacao_academica === "Aprovado" &&
      aluno.fechamentoCompleto &&
      !alunoTransferido(aluno) &&
      aluno.turma === "5º Ano"
    );

    if (aprovados.length === 0) {
      alert(concluintes.length > 0
        ? "Não há alunos para promover. Os aprovados do 5º Ano concluem esta etapa e não são enviados para um 6º Ano."
        : "Não há alunos aprovados com o fechamento completo para promover.");
      return;
    }

    const confirmar = confirm(
      `Serão promovidos ${aprovados.length} aluno(s) para a turma seguinte. ` +
      `${concluintes.length} aprovado(s) do 5º Ano permanecerão no 5º Ano, pois não existe 6º Ano. ` +
      `Os boletins de 2026 serão mantidos e o status operacional do aluno não será alterado. Continuar?`
    );
    if (!confirmar) return;

    setCarregando(true);
    const backup: BackupPromocao[] = aprovados.map(aluno => ({
      id: aluno.id,
      turma: aluno.turma,
      situacao_academica: aluno.situacao_academica,
    }));

    try {
      const resultados = await Promise.all(aprovados.map(async aluno => {
        const indexAtual = turmasOrdem.indexOf(aluno.turma);
        const proximaTurma = turmasOrdem[indexAtual + 1];
        try {
          const resultado = await supabase.from("alunos").update({
            turma: proximaTurma,
            situacao_academica: "Em curso",
          }).eq("id", aluno.id);
          return { aluno, error: resultado.error };
        } catch (error: any) {
          return { aluno, error };
        }
      }));

      const atualizados = resultados.filter((resultado: any) => !resultado.error).map((resultado: any) => resultado.aluno);
      const falhas = resultados.filter((resultado: any) => resultado.error);

      if (falhas.length > 0) {
        console.error("Falhas na promoção:", falhas);
        // Tenta reverter qualquer aluno que tenha sido atualizado antes da falha.
        const resultadosReversao = await Promise.all(atualizados.map(async aluno => {
          try {
            const resultado = await supabase.from("alunos").update({
              turma: aluno.turma,
              situacao_academica: aluno.situacao_academica,
            }).eq("id", aluno.id);
            return { aluno, error: resultado.error };
          } catch (error: any) {
            return { aluno, error };
          }
        }));

        const reversoesFalhas = resultadosReversao.filter((resultado: any) => resultado.error);
        if (reversoesFalhas.length > 0) {
          const backupPendente = reversoesFalhas.map((resultado: any) => ({
            id: resultado.aluno.id,
            turma: resultado.aluno.turma,
            situacao_academica: resultado.aluno.situacao_academica,
          }));
          localStorage.setItem(CHAVE_BACKUP_PROMOCAO, JSON.stringify(backupPendente));
          setUltimoBackup(backupPendente);
          alert(`A promoção teve falhas e ${reversoesFalhas.length} aluno(s) não puderam ser revertidos automaticamente. Use DESFAZER para tentar restaurar os dados.`);
        } else {
          alert("A promoção não foi concluída. As alterações parciais foram revertidas; nenhum aluno ficou promovido.");
        }
        await carregarDados();
        return;
      }

      localStorage.setItem(CHAVE_BACKUP_PROMOCAO, JSON.stringify(backup));
      setUltimoBackup(backup);
      alert(`Promoção concluída! ${aprovados.length} aluno(s) promovido(s). O backup para desfazer ficou salvo neste navegador.`);
      await carregarDados();
    } catch (error) {
      console.error("Erro durante a promoção:", error);
      alert("Houve um erro durante a promoção. Consulte o console e confira os dados antes de tentar novamente.");
      await carregarDados();
    }
  }

  async function desfazerPromocao() {
    if (!(await verificarAdmin())) {
      alert("Apenas um administrador pode desfazer a promoção.");
      return;
    }
    if (!ultimoBackup || ultimoBackup.length === 0) return;

    if (!confirm(`Deseja restaurar a turma e a situação acadêmica anteriores de ${ultimoBackup.length} aluno(s)?`)) return;

    setCarregando(true);
    try {
      const resultados = await Promise.all(ultimoBackup.map(async alunoOriginal => {
        try {
          const resultado = await supabase.from("alunos").update({
            turma: alunoOriginal.turma,
            situacao_academica: alunoOriginal.situacao_academica,
          }).eq("id", alunoOriginal.id);
          return { alunoOriginal, error: resultado.error };
        } catch (error: any) {
          return { alunoOriginal, error };
        }
      }));

      const falhas = resultados.filter((resultado: any) => resultado.error);
      if (falhas.length > 0) {
        const backupRestante = falhas.map((resultado: any) => resultado.alunoOriginal);
        localStorage.setItem(CHAVE_BACKUP_PROMOCAO, JSON.stringify(backupRestante));
        setUltimoBackup(backupRestante);
        console.error("Falhas ao desfazer promoção:", falhas);
        alert(`Não foi possível restaurar ${falhas.length} aluno(s). O backup desses registros foi mantido para uma nova tentativa.`);
        await carregarDados();
        return;
      }

      localStorage.removeItem(CHAVE_BACKUP_PROMOCAO);
      setUltimoBackup(null);
      alert("Promoção revertida com sucesso!");
      await carregarDados();
    } catch (error) {
      console.error("Erro ao desfazer promoção:", error);
      alert("Houve um erro ao reverter a promoção. O backup foi mantido.");
      await carregarDados();
    }
  }

  if (carregando) {
    return <div style={{ padding: "40px", textAlign: "center", fontWeight: "bold" }}>Carregando dados de fechamento...</div>;
  }

  const alunosPendentes = alunos.filter(aluno => !aluno.fechamentoCompleto && !alunoTransferido(aluno)).length;
  const alunosAprovados = alunos.filter(aluno => aluno.situacao_academica === "Aprovado" && aluno.fechamentoCompleto && !alunoTransferido(aluno)).length;

  return (
    <div style={{ width: "100%", padding: "20px", fontFamily: "sans-serif", backgroundColor: "#f3f4f6", minHeight: "100vh" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "15px" }}>
        <div>
          <h1 style={{ fontSize: "26px", fontWeight: "800", color: "#1f2937" }}>🎓 Fechamento Letivo</h1>
          <p style={{ color: "#6b7280", marginTop: "5px" }}>
            Ano letivo {ANO_LETIVO} · Médias anuais com recuperação e conferência das disciplinas cadastradas.
          </p>
          <p style={{ color: "#6b7280", fontSize: "12px", marginTop: "5px" }}>
            {alunosAprovados} aprovado(s) com fechamento completo · {alunosPendentes} aluno(s) com notas ou disciplinas pendentes.
          </p>
          {!ehAdmin && (
            <p style={{ color: "#b45309", fontSize: "12px", marginTop: "6px", fontWeight: "bold" }}>
              Acesso somente para consulta: entre com uma conta administradora para alterar ou promover alunos.
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {ultimoBackup && (
            <button
              onClick={desfazerPromocao}
              disabled={!ehAdmin}
              style={{ backgroundColor: "#6b7280", color: "white", padding: "12px 25px", borderRadius: "12px", fontWeight: "bold", border: "none", cursor: ehAdmin ? "pointer" : "not-allowed", opacity: ehAdmin ? 1 : 0.6 }}
            >
              ↩️ DESFAZER
            </button>
          )}
          <button
            onClick={promoverAprovados}
            disabled={!ehAdmin}
            style={{ backgroundColor: "#10b981", color: "white", padding: "12px 25px", borderRadius: "12px", fontWeight: "bold", border: "none", cursor: ehAdmin ? "pointer" : "not-allowed", opacity: ehAdmin ? 1 : 0.6, boxShadow: "0 4px 6px rgba(16, 185, 129, 0.2)" }}
          >
            🚀 PROMOVER APROVADOS
          </button>
        </div>
      </header>

      {turmasOrdem.map(turmaNome => {
        const alunosDaTurma = alunos.filter(aluno => aluno.turma === turmaNome);
        if (alunosDaTurma.length === 0) return null;

        const materiasSet = new Set<string>();
        alunosDaTurma.forEach(aluno => {
          (aluno.mediasMaterias || []).forEach((materia: any) => materiasSet.add(materia.nome));
        });
        const materiasDaTurma = Array.from(materiasSet).sort((a, b) => a.localeCompare(b, "pt-BR"));

        return (
          <div key={turmaNome} style={{ backgroundColor: "white", padding: "20px", borderRadius: "20px", marginBottom: "25px", boxShadow: "0 2px 4px rgba(0,0,0,0.05)" }}>
            <h2 style={{ fontSize: "18px", fontWeight: "bold", borderBottom: "2px solid #f3f4f6", paddingBottom: "10px", marginBottom: "15px", color: "#2563eb" }}>
              {turmaNome}{turmaNome === "5º Ano" ? " · etapa final" : ""}
            </h2>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", minWidth: "800px" }}>
                <thead>
                  <tr style={{ fontSize: "12px", color: "#6b7280", borderBottom: "1px solid #f3f4f6" }}>
                    <th style={{ padding: "12px", width: "25%" }}>NOME DO ALUNO</th>
                    {materiasDaTurma.map(nomeMateria => (
                      <th key={nomeMateria} style={{ padding: "12px", textAlign: "center" }} title={nomeMateria}>
                        {abreviarMateria(nomeMateria)}
                      </th>
                    ))}
                    <th style={{ padding: "12px", width: "20%", textAlign: "center" }}>SITUAÇÃO</th>
                  </tr>
                </thead>
                <tbody>
                  {alunosDaTurma.map(aluno => (
                    <tr key={aluno.id} style={{ borderBottom: "1px solid #f9fafb", transition: "background-color 0.2s" }}>
                      <td style={{ padding: "12px", fontWeight: "600", color: "#374151" }}>{aluno.nome}</td>
                      {materiasDaTurma.map(nomeMateria => {
                        const materia = aluno.mediasMaterias?.find((item: any) =>
                          normalizarNomeMateria(item.nome) === normalizarNomeMateria(nomeMateria)
                        );
                        const corNota = materia?.media === null || materia?.media === undefined
                          ? { fundo: "#f9fafb", borda: "#e5e7eb", texto: "#9ca3af" }
                          : !materia.completa
                            ? { fundo: "#fffbeb", borda: "#fde68a", texto: "#92400e" }
                            : materia.media >= 7
                              ? { fundo: "#f0fdf4", borda: "#bbf7d0", texto: "#15803d" }
                              : { fundo: "#fef2f2", borda: "#fecaca", texto: "#b91c1c" };

                        return (
                          <td key={nomeMateria} style={{ padding: "12px", textAlign: "center" }}>
                            {materia && materia.media !== null ? (
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "4px 10px",
                                  borderRadius: "999px",
                                  backgroundColor: corNota.fundo,
                                  border: `1px solid ${corNota.borda}`,
                                  color: corNota.texto,
                                  fontWeight: "800",
                                  fontSize: "12px",
                                  minWidth: "40px",
                                }}
                                title={`${materia.notasLancadas} de 4 bimestres lançados${materia.completa ? "" : " — disciplina incompleta"}`}
                              >
                                {materia.media.toFixed(1)}
                              </span>
                            ) : (
                              <span style={{ color: "#d1d5db", fontWeight: "bold" }}>-</span>
                            )}
                          </td>
                        );
                      })}
                      <td style={{ padding: "12px" }}>
                        <select
                          value={aluno.situacao_academica || "Em curso"}
                          onChange={(e) => atualizarAluno(aluno.id, "situacao_academica", e.target.value)}
                          disabled={!ehAdmin}
                          title={aluno.fechamentoCompleto ? "Fechamento completo" : "Aprovação/reprovação bloqueada até completar todas as disciplinas e os quatro bimestres"}
                          style={{
                            padding: "8px 12px",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            width: "100%",
                            fontWeight: "bold",
                            fontSize: "13px",
                            backgroundColor: aluno.situacao_academica === "Aprovado" ? "#dcfce7" : aluno.situacao_academica === "Reprovado" ? "#fee2e2" : aluno.situacao_academica === "Transferido" ? "#f3f4f6" : "white",
                            color: aluno.situacao_academica === "Aprovado" ? "#166534" : aluno.situacao_academica === "Reprovado" ? "#991b1b" : "#374151",
                            cursor: ehAdmin ? "pointer" : "not-allowed",
                            outline: "none",
                          }}
                        >
                          <option value="Em curso">🟡 Em curso</option>
                          <option value="Aprovado" disabled={!aluno.fechamentoCompleto}>🟢 Aprovado</option>
                          <option value="Reprovado" disabled={!aluno.fechamentoCompleto}>🔴 Reprovado</option>
                          <option value="Transferido">⚪ Transferido</option>
                        </select>
                        {!aluno.fechamentoCompleto && !alunoTransferido(aluno) && (
                          <div style={{ color: "#b45309", fontSize: "10px", marginTop: "5px" }}>
                            Fechamento incompleto
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
