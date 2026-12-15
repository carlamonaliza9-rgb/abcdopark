"use client";

import React from "react";
import {
  Users,
  BookOpen,
  CalendarDays,
  MoreVertical,
  FileText,
  FileDown,
  UserCog,
  Loader2,
  GraduationCap,
  Sparkles,
} from "lucide-react";

interface TurmaCardProps {
  turma: any;
  ehAdmin: boolean;
  onAbrirTurma: (turma: any) => void;
  onEditarProfessor: (e: React.MouseEvent, nomeTurma: string) => void;
  onGerenciarMaterias: (e: React.MouseEvent, nomeTurma: string) => void;
  onAbrirUploadHorario: (e: React.MouseEvent, turma: any) => void;
  onAbrirAgenda: (e: React.MouseEvent, turma: any) => void;
  onAbrirAvancosDificuldades: (e: React.MouseEvent, turma: any) => void;
  onGerarBoletins?: (e: React.MouseEvent, turma: any) => void;
  gerandoPDF?: boolean;
  bloqueadoPDF?: boolean;
}

type TemaTurma = {
  accent: string;
  deep: string;
  soft: string;
  pale: string;
  label: string;
};

const TEMAS_TURMAS: Record<string, TemaTurma> = {
  "Maternal": {
    accent: "#38BDF8", deep: "#075985", soft: "#E0F2FE", pale: "#F0F9FF", label: "Pequenos exploradores",
  },
  "Jardim I": {
    accent: "#FBBF24", deep: "#92400E", soft: "#FEF3C7", pale: "#FFFBEB", label: "Descobertas e cores",
  },
  "Jardim II": {
    accent: "#F472B6", deep: "#9D174D", soft: "#FCE7F3", pale: "#FDF2F8", label: "Aprender brincando",
  },
  "1º Ano": {
    accent: "#A78BFA", deep: "#5B21B6", soft: "#EDE9FE", pale: "#F5F3FF", label: "Novos aprendizados",
  },
  "2º Ano": {
    accent: "#FB923C", deep: "#9A3412", soft: "#FFEDD5", pale: "#FFF7ED", label: "Curiosos por natureza",
  },
  "3º Ano": {
    accent: "#818CF8", deep: "#3730A3", soft: "#E0E7FF", pale: "#EEF2FF", label: "Ideias em movimento",
  },
  "4º Ano": {
    accent: "#2DD4BF", deep: "#115E59", soft: "#CCFBF1", pale: "#F0FDFA", label: "Grandes descobertas",
  },
  "5º Ano": {
    accent: "#A3E635", deep: "#3F6212", soft: "#ECFCCB", pale: "#F7FEE7", label: "Rumo a novos desafios",
  },
};

export function TurmaCard({
  turma,
  ehAdmin,
  onAbrirTurma,
  onEditarProfessor,
  onGerenciarMaterias,
  onAbrirUploadHorario,
  onAbrirAgenda,
  onAbrirAvancosDificuldades,
  onGerarBoletins,
  gerandoPDF = false,
  bloqueadoPDF = false,
}: TurmaCardProps) {
  const primeiroUltimo = (nomeCompleto: string) => {
    if (!nomeCompleto) return "";
    const partes = nomeCompleto.trim().split(/\s+/);
    if (partes.length <= 1) return partes[0];
    return `${partes[0]} ${partes[partes.length - 1]}`;
  };

  const tema = TEMAS_TURMAS[turma?.nome] || {
    accent: "#60A5FA",
    deep: "#1D4ED8",
    soft: "#DBEAFE",
    pale: "#EFF6FF",
    label: "Nossa turma",
  };

  // Mantém a personalização de cor salva na página de turmas.
  // Quando a cor ainda está no branco padrão, usa a paleta infantil de cada turma.
  const corConfigurada = String(turma?.cor || "").trim().toLowerCase();
  const corPersonalizada = corConfigurada && !["#ffffff", "#fff", "white"].includes(corConfigurada);
  const accent = corPersonalizada ? turma.cor : tema.accent;
  const corTexto = turma?.texto || tema.deep;
  const regentes: string[] = Array.isArray(turma?.regentes) ? turma.regentes : [];
  const especialistas: string[] = Array.isArray(turma?.especialistas) ? turma.especialistas : [];
  const totalAlunos = Number(turma?.totalAlunos) || 0;
  const fundoBalao = `color-mix(in srgb, ${accent} 13%, white)`;
  const fundoBalaoForte = `color-mix(in srgb, ${accent} 20%, white)`;
  const bordaBalao = `color-mix(in srgb, ${accent} 32%, white)`;

  const acoes = [
    {
      label: "Pedagógico",
      title: "Avanços e dificuldades",
      icon: <FileText size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onAbrirAvancosDificuldades(e, turma),
      color: "text-slate-800",
    },
    {
      label: "Equipe",
      title: "Vincular equipe",
      icon: <UserCog size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onEditarProfessor(e, turma.nome),
      color: "text-slate-800",
    },
    {
      label: "Matérias",
      title: "Gerenciar matérias",
      icon: <BookOpen size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onGerenciarMaterias(e, turma.nome),
      color: "text-slate-800",
    },
    {
      label: "Horários",
      title: "Quadro de horários",
      icon: <CalendarDays size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onAbrirUploadHorario(e, turma),
      color: "text-slate-800",
    },
    {
      label: "Agenda",
      title: "Agenda da turma",
      icon: <MoreVertical size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onAbrirAgenda(e, turma),
      color: "text-slate-800",
    },
  ];

  if (ehAdmin && onGerarBoletins) {
    acoes.push({
      label: gerandoPDF ? "Gerando" : "Boletins",
      title: "Gerar boletins de todos os alunos da turma",
      icon: gerandoPDF
        ? <Loader2 size={15} strokeWidth={2.5} className="animate-spin" />
        : <FileDown size={15} strokeWidth={2.3} />,
      onClick: (e: React.MouseEvent) => onGerarBoletins(e, turma),
      color: gerandoPDF
        ? "bg-indigo-100 text-indigo-700 border-indigo-200"
        : "bg-indigo-50 text-indigo-700 border-indigo-100 hover:bg-indigo-100",
    });
  }

  return (
    <article
      className="group relative flex h-full min-h-[370px] flex-col overflow-hidden rounded-[1.4rem] border bg-white shadow-[0_10px_28px_rgba(15,23,42,0.09)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(15,23,42,0.12)]"
      style={{ borderColor: bordaBalao, backgroundColor: "#ffffff" }}
    >
      {/* Cabeçalho colorido com formas lúdicas */}
      <button
        type="button"
        onClick={() => onAbrirTurma(turma)}
        aria-label={`Abrir detalhes da turma ${turma.nome}`}
        className="relative block w-full overflow-hidden px-4 pb-4 pt-3 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
        style={{ background: `linear-gradient(135deg, ${fundoBalao} 0%, ${fundoBalaoForte} 58%, color-mix(in srgb, ${accent} 30%, white) 100%)` }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-7 -top-10 h-24 w-24 rounded-full opacity-50"
          style={{ backgroundColor: accent }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[-1.8rem] right-20 h-16 w-16 rotate-12 rounded-[1.7rem] opacity-25"
          style={{ backgroundColor: accent }}
        />
        <span aria-hidden="true" className="pointer-events-none absolute right-8 top-7 text-base opacity-35">✦</span>
        <span aria-hidden="true" className="pointer-events-none absolute bottom-5 right-9 text-xs opacity-40">●</span>

        <div className="relative z-10 flex min-h-[76px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[1rem] border-2 border-white bg-white/90 text-[2rem] shadow-[0_4px_10px_rgba(15,23,42,0.09)] transition-transform duration-300 group-hover:rotate-[-3deg] group-hover:scale-105"
            >
              {turma?.icone || "🏫"}
            </div>
            <div className="min-w-0">
              <h3 className="text-[1.8rem] font-black leading-tight tracking-tight break-words" style={{ color: corTexto }}>
                {turma?.nome || "Turma"}
              </h3>
            </div>
          </div>

          <div className="relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/90 bg-white/85 px-3 py-2 shadow-sm">
            <GraduationCap size={15} style={{ color: corTexto }} />
            <span className="text-sm font-black leading-none text-slate-700 tabular-nums">{totalAlunos}</span>
            <span className="text-[9px] font-bold uppercase tracking-wide text-slate-500">alunos</span>
          </div>
        </div>

      </button>

      {/* Informações pedagógicas */}
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <section className="rounded-[1.1rem] border p-3" style={{ borderColor: bordaBalao, backgroundColor: fundoBalao }}>
          <div className="mb-1.5 flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white shadow-sm" style={{ color: corTexto }}><Users size={14} /></span>
            <span className="text-[8px] font-black uppercase tracking-[0.1em]" style={{ color: corTexto }}>Professor regente</span>
          </div>
          {regentes.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {regentes.map((nome, index) => (
                <span key={`reg-${index}`} className="max-w-full truncate rounded-full border px-2.5 py-1 text-[10px] font-extrabold text-slate-700 shadow-[0_1px_3px_rgba(15,23,42,0.04)]" style={{ borderColor: bordaBalao, backgroundColor: fundoBalaoForte }}>
                  {primeiroUltimo(nome)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs font-semibold text-slate-400">Professor ainda não definido</p>
          )}
        </section>

        <section className="min-w-0 rounded-[1.05rem] border p-3" style={{ borderColor: bordaBalao, backgroundColor: fundoBalao }}>
          <div className="mb-1 flex items-center gap-1.5" style={{ color: corTexto }}>
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white shadow-sm"><UserCog size={12} /></span>
            <span className="text-[8px] font-black uppercase tracking-[0.1em]">Auxiliar</span>
          </div>
          <p className={`truncate text-[10px] font-extrabold ${turma?.auxiliar ? "text-slate-700" : "text-slate-400"}`} title={turma?.auxiliar || "Sem auxiliar"}>
            {turma?.auxiliar ? primeiroUltimo(turma.auxiliar) : "Sem auxiliar"}
          </p>
        </section>

        {especialistas.length > 0 && (
          <section className="rounded-[1.05rem] border p-3" style={{ borderColor: bordaBalao, backgroundColor: fundoBalao }}>
            <div className="mb-1.5 flex items-center gap-1.5" style={{ color: corTexto }}>
              <Sparkles size={12} />
              <span className="text-[9px] font-black uppercase tracking-[0.14em]">Equipe especialista</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {especialistas.slice(0, 3).map((especialista, index) => {
                const match = especialista.match(/(.*) \((.*)\)/);
                const nomeProf = match ? primeiroUltimo(match[1]) : primeiroUltimo(especialista);
                const materia = match ? match[2] : "";
                return (
                  <span key={`esp-${index}`} title={especialista} className="max-w-full truncate rounded-full border px-2.5 py-1 text-[9px] font-bold text-slate-700" style={{ borderColor: bordaBalao, backgroundColor: fundoBalaoForte }}>
                    {materia ? `${materia}: ` : ""}{nomeProf}
                  </span>
                );
              })}
              {especialistas.length > 3 && (
                <span className="rounded-full px-2.5 py-1 text-[9px] font-black" style={{ backgroundColor: fundoBalaoForte, color: corTexto }}>+{especialistas.length - 3}</span>
              )}
            </div>
          </section>
        )}

        {/* Ações do cartão: seis atalhos em blocos coloridos */}
        <div className="mt-auto border-t border-dashed border-slate-200 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">Ações da turma</span>
            <span className="text-[9px] font-bold text-slate-400">Toque para abrir</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {acoes.map((acao, index) => {
              const isBoletim = acao.label === "Boletins" || acao.label === "Gerando";
              const disabled = isBoletim && (gerandoPDF || bloqueadoPDF);
              return (
                <button
                  key={index}
                  type="button"
                  disabled={disabled}
                  onClick={(event) => {
                    event.stopPropagation();
                    acao.onClick(event);
                  }}
                  title={acao.title}
                  aria-label={acao.title}
                  className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 rounded-[0.85rem] border px-1.5 py-2 text-slate-800 shadow-[0_2px_5px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${acao.color}`}
                  style={{ backgroundColor: disabled ? fundoBalaoForte : fundoBalao, borderColor: bordaBalao, color: corTexto }}
                >
                  {acao.icon}
                  <span className="w-full whitespace-normal text-center text-[9px] font-black uppercase leading-tight tracking-[0.04em]">
                    {acao.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}
