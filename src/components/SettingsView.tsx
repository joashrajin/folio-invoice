import { useRef } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import type { FeatureSettings } from '../types/invoice';
import {
  ALL_FEATURES_SETTINGS,
  DEFAULT_FEATURE_SETTINGS,
  FEATURE_TOGGLE_DEFINITIONS,
  countEnabledFeatures,
} from '../utils/featureSettings';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: FeatureSettings;
  onChangeSettings: (next: FeatureSettings) => void;
  onExportCsv: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

function isSimpleDefault(settings: FeatureSettings): boolean {
  return (Object.keys(DEFAULT_FEATURE_SETTINGS) as (keyof FeatureSettings)[]).every(
    (key) => settings[key] === DEFAULT_FEATURE_SETTINGS[key]
  );
}

export function SettingsView({
  settings,
  onChangeSettings,
  onExportCsv,
  onExportBackup,
  onImportBackup,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const enabledCount = countEnabledFeatures(settings);
  const totalCount = FEATURE_TOGGLE_DEFINITIONS.length;
  const isDefaultPreset = isSimpleDefault(settings);

  const workspaceToggles = FEATURE_TOGGLE_DEFINITIONS.filter((d) => d.group === 'workspace');
  const editorToggles = FEATURE_TOGGLE_DEFINITIONS.filter((d) => d.group === 'editor');

  const toggleFeature = (key: keyof FeatureSettings) => {
    onChangeSettings({
      ...settings,
      [key]: !settings[key],
    });
  };

  return (
    <div className="max-w-[820px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-6">
      {/* Header & Quick Presets */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-zinc-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
            Settings
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Keep Folio calm and simple, or turn on extra tools whenever you need them.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChangeSettings({ ...DEFAULT_FEATURE_SETTINGS })}
            disabled={isDefaultPreset}
            className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
              isDefaultPreset
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-400'
            }`}
          >
            Simple (Default)
          </button>
          <button
            type="button"
            onClick={() => onChangeSettings({ ...ALL_FEATURES_SETTINGS })}
            disabled={enabledCount === totalCount}
            className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
              enabledCount === totalCount
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-400'
            }`}
          >
            All features
          </button>
        </div>
      </div>

      <p className="text-xs font-mono text-zinc-500 tabular-nums">
        {enabledCount} of {totalCount} optional features enabled
      </p>

      {/* Group 1: Workspace Tabs */}
      <section
        aria-labelledby="settings-workspace-heading"
        className="bg-white border border-zinc-200 rounded-lg overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200">
          <h2
            id="settings-workspace-heading"
            className="font-display text-base font-semibold text-zinc-950"
          >
            Workspace tabs
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Choose which extra tabs appear in the top navigation bar.
          </p>
        </div>

        <div className="divide-y divide-zinc-200">
          {workspaceToggles.map((def) => {
            const enabled = settings[def.key];
            const labelId = `toggle-label-${def.key}`;
            return (
              <div
                key={def.key}
                className="px-4 sm:px-6 py-4 flex items-start sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p id={labelId} className="text-sm font-medium text-zinc-950">
                    {def.label}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
                    {def.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-labelledby={labelId}
                  onClick={() => toggleFeature(def.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 sm:mt-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                    enabled ? 'bg-[#1D4ED8]' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Group 2: Invoice Editor Fields */}
      <section
        aria-labelledby="settings-editor-heading"
        className="bg-white border border-zinc-200 rounded-lg overflow-hidden"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200">
          <h2
            id="settings-editor-heading"
            className="font-display text-base font-semibold text-zinc-950"
          >
            Invoice editor fields
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Turn on optional controls inside the invoice builder without losing any saved data.
          </p>
        </div>

        <div className="divide-y divide-zinc-200">
          {editorToggles.map((def) => {
            const enabled = settings[def.key];
            const labelId = `toggle-label-${def.key}`;
            return (
              <div
                key={def.key}
                className="px-4 sm:px-6 py-4 flex items-start sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p id={labelId} className="text-sm font-medium text-zinc-950">
                    {def.label}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
                    {def.description}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-labelledby={labelId}
                  onClick={() => toggleFeature(def.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 sm:mt-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                    enabled ? 'bg-[#1D4ED8]' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Group 3: Installable Offline App (PWA) */}
      <PWAInstallButton variant="card" />

      {/* Group 4: Data, CSV Export & Backup */}
      <section
        aria-labelledby="settings-backup-heading"
        className="bg-white border border-zinc-200 rounded-lg p-4 sm:p-6 space-y-4"
      >
        <div>
          <h2
            id="settings-backup-heading"
            className="font-display text-base font-semibold text-zinc-950"
          >
            Data, accountant CSV &amp; backup
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
            Your invoices, clients, logo, and settings stay privately on this device. Export a monthly backup or accountant-ready CSV for SARS 5-year record keeping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV (accountant)</span>
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON backup</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-800 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import backup</span>
          </button>
        </div>
      </section>
    </div>
  );
}
