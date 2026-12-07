import { useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import type { AgentConfig } from '../lib/types.ts';
import { DEFAULT_SOLANA_RPC_URL } from '../lib/apiClient.ts';

interface SettingsModalProps {
  open: boolean;
  config: AgentConfig;
  onSave: (next: AgentConfig) => void;
  onClose: () => void;
}

export function SettingsModal({ open, config, onSave, onClose }: SettingsModalProps) {
  const [apiKey, setApiKey] = useState(config.coingeckoApiKey ?? '');
  const [apiTier, setApiTier] = useState<'demo' | 'pro'>(config.coingeckoApiTier ?? 'demo');
  const [rpcUrl, setRpcUrl] = useState(config.solanaRpcUrl ?? '');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      coingeckoApiKey: apiKey.trim(),
      coingeckoApiTier: apiTier,
      solanaRpcUrl: rpcUrl.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-100">Agent API Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              CoinGecko API Key (Optional BYO Key)
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="CG-..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              CoinGecko API Tier
            </label>
            <select
              value={apiTier}
              onChange={(e) => setApiTier(e.target.value === 'pro' ? 'pro' : 'demo')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="demo">Demo API (api.coingecko.com)</option>
              <option value="pro">Pro API (pro-api.coingecko.com)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Solana Mainnet RPC URL (Optional)
            </label>
            <input
              type="url"
              value={rpcUrl}
              onChange={(e) => setRpcUrl(e.target.value)}
              placeholder={DEFAULT_SOLANA_RPC_URL}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-[11px] text-emerald-200/80">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
            <span>
              Settings are saved strictly in your browser&apos;s localStorage and sent directly to CoinGecko / Solana RPC. Never committed or shared.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
