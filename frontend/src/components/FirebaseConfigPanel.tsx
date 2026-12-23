import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Save,
  RotateCcw
} from 'lucide-react';
import {
  FirebaseConfigValues,
  clearFirebaseConfig,
  getActiveFirebaseConfig,
  isFirebaseActive,
  saveFirebaseConfig
} from '../lib/firebase';

export const FirebaseConfigPanel: React.FC = () => {
  const active = isFirebaseActive();
  const current = getActiveFirebaseConfig();
  const [rawSnippet, setRawSnippet] = useState('');
  const [config, setConfig] = useState<FirebaseConfigValues>({
    apiKey: current.apiKey.includes('Placeholder') ? '' : current.apiKey,
    authDomain: current.apiKey.includes('Placeholder') ? '' : current.authDomain,
    projectId: current.apiKey.includes('Placeholder') ? '' : current.projectId,
    storageBucket: current.apiKey.includes('Placeholder') ? '' : current.storageBucket,
    messagingSenderId: current.apiKey.includes('Placeholder') ? '' : current.messagingSenderId,
    appId: current.apiKey.includes('Placeholder') ? '' : current.appId
  });
  const [error, setError] = useState<string | null>(null);

  // Permite colar o bloco inteiro `const firebaseConfig = { ... }` direto do Firebase Console
  const handleParseSnippet = () => {
    setError(null);
    const extract = (key: string) => {
      const regex = new RegExp(`${key}\\s*[:=]\\s*["'\`]([^"'\`]+)["'\`]`);
      return rawSnippet.match(regex)?.[1] || '';
    };
    const parsed: FirebaseConfigValues = {
      apiKey: extract('apiKey'),
      authDomain: extract('authDomain'),
      projectId: extract('projectId'),
      storageBucket: extract('storageBucket'),
      messagingSenderId: extract('messagingSenderId'),
      appId: extract('appId')
    };
    if (!parsed.apiKey || !parsed.projectId) {
      setError('Não encontrei apiKey e projectId no trecho colado. Confira se copiou o objeto firebaseConfig completo.');
      return;
    }
    setConfig(parsed);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!config.apiKey.trim() || !config.projectId.trim() || !config.authDomain.trim()) {
      setError('Preencha pelo menos apiKey, authDomain e projectId.');
      return;
    }
    saveFirebaseConfig({
      apiKey: config.apiKey.trim(),
      authDomain: config.authDomain.trim(),
      projectId: config.projectId.trim(),
      storageBucket: config.storageBucket.trim(),
      messagingSenderId: config.messagingSenderId.trim(),
      appId: config.appId.trim()
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
            {active ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-base font-extrabold text-gray-900">
              Conexão Firebase (Auth & Cloud Firestore)
            </h3>
            <p className="text-xs text-gray-500">
              {active
                ? `Conectado ao projeto "${current.projectId}" — dados sincronizados automaticamente na nuvem.`
                : 'Rodando em modo local (localStorage). Cole suas credenciais abaixo para ativar a nuvem.'}
            </p>
          </div>
        </div>

        <span className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto ${
          active ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
        }`}>
          {active ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
          {active ? 'Nuvem Ativa' : 'Modo Offline'}
        </span>
      </div>

      {/* Atalho para colar objeto completo */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-2">
        <label className="block text-xs font-bold text-gray-700 flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-[#2F7D32]" />
          Atalho rápido: cole o bloco firebaseConfig do Firebase Console
        </label>
        <textarea
          rows={3}
          value={rawSnippet}
          onChange={(e) => setRawSnippet(e.target.value)}
          placeholder={'const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };'}
          className="w-full p-2.5 rounded-lg border border-gray-300 font-mono text-[11px] bg-white"
        />
        <button
          type="button"
          onClick={handleParseSnippet}
          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-emerald-300 text-[#173F2B] hover:bg-emerald-50 cursor-pointer"
        >
          Preencher Campos Automaticamente
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {(
            [
              ['apiKey', 'apiKey'],
              ['authDomain', 'authDomain'],
              ['projectId', 'projectId'],
              ['storageBucket', 'storageBucket'],
              ['messagingSenderId', 'messagingSenderId'],
              ['appId', 'appId']
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">{label}</label>
              <input
                type="text"
                value={config[key]}
                onChange={(e) => setConfig((prev) => ({ ...prev, [key]: e.target.value }))}
                className="w-full p-2 rounded-lg border border-gray-300 font-mono text-[11px] bg-white text-gray-900"
              />
            </div>
          ))}
        </div>

        {error && (
          <div className="bg-red-50 text-red-700 border border-red-200 text-xs p-3 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {active ? (
            <button
              type="button"
              onClick={clearFirebaseConfig}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Desconectar / Voltar ao Modo Local</span>
            </button>
          ) : (
            <span className="text-[11px] text-gray-500">
              Dica: também funciona via arquivo <code>frontend/.env.local</code>.
            </span>
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#173F2B] text-white hover:bg-[#2F7D32] flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#8BC34A]" />
            <span>Salvar e Conectar Firebase</span>
          </button>
        </div>
      </form>
    </div>
  );
};
