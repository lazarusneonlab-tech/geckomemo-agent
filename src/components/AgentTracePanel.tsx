import { AlertTriangle, CheckCircle2, Circle, Loader2, Terminal, XCircle } from 'lucide-react';
import type { AgentStepTrace } from '../lib/types.ts';

interface AgentTracePanelProps {
  trace: AgentStepTrace[];
  isRunning: boolean;
}

export function AgentTracePanel({ trace, isRunning }: AgentTracePanelProps) {
  if (trace.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Autonomous Agent Execution Trace
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-xs ${
            isRunning
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border border-slate-700'
          }`}
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin" />
              Running pipeline…
            </>
          ) : (
            '5-Step Verified Pipeline'
          )}
        </span>
      </div>

      <ol className="space-y-2">
        {trace.map((step) => {
          const icon =
            step.status === 'running' ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400 shrink-0" />
            ) : step.status === 'completed' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : step.status === 'warning' ? (
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            ) : step.status === 'error' ? (
              <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-slate-600 shrink-0" />
            );

          return (
            <li
              key={step.id}
              className={`rounded-lg border px-3 py-2.5 transition ${
                step.status === 'running'
                  ? 'border-emerald-500/40 bg-emerald-500/5'
                  : step.status === 'error'
                    ? 'border-rose-500/40 bg-rose-500/5'
                    : 'border-slate-800/80 bg-slate-950/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {icon}
                  <span className="font-mono text-xs text-slate-500">
                    STEP {step.stepNumber}/5
                  </span>
                  <span className="text-sm font-medium text-slate-100">{step.title}</span>
                </div>
                {step.durationMs !== null && (
                  <span className="font-mono text-xs text-slate-400">{step.durationMs}ms</span>
                )}
              </div>
              <p className="mt-1 pl-6 text-xs text-slate-400 leading-relaxed">{step.summary}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
