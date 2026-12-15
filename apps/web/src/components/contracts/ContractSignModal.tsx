import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import {
  CONTRACT_SIGNATURE_MODES,
  CONTRACT_SIGNATURE_MODE_LABELS,
  type ContractSignatureMode,
} from '@zinc/shared';
import { Eraser, PenTool, ShieldCheck, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, useToast } from '../ui';

export interface ContractSignModalProps {
  contractId: string;
  contractCode: string;
  contractTitle: string;
  defaultSignerName: string;
  defaultSignerDocument: string;
  defaultSignerEmail: string;
  onClose: () => void;
  onSigned: () => Promise<void>;
}

export function ContractSignModal({
  contractId,
  contractCode,
  contractTitle,
  defaultSignerName,
  defaultSignerDocument,
  defaultSignerEmail,
  onClose,
  onSigned,
}: ContractSignModalProps) {
  const { showToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);

  const [signerName, setSignerName] = useState(defaultSignerName);
  const [signerDocument, setSignerDocument] = useState(defaultSignerDocument);
  const [signerEmail, setSignerEmail] = useState(defaultSignerEmail);
  const [signatureMode, setSignatureMode] = useState<ContractSignatureMode>(
    'assinatura_eletronica_interna',
  );
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0B1E38';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getCoords = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setDrawing(false);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const signatureDataUrl =
        hasStroke && canvasRef.current ? canvasRef.current.toDataURL('image/png') : '';

      await apiFetch(`/api/v1/contracts/${contractId}/sign`, {
        method: 'POST',
        body: JSON.stringify({
          signerName,
          signerDocument,
          signerEmail,
          signatureMode,
          signatureDataUrl,
          notes,
        }),
      });
      showToast({
        title: `Contrato ${contractCode} assinado e selado com hash SHA-256.`,
        tone: 'success',
      });
      await onSigned();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar assinatura.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-xl rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <PenTool className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                Assinar Contrato {contractCode}
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">{contractTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <FormField label="Modalidade da assinatura" htmlFor="sign-mode">
            <select
              id="sign-mode"
              value={signatureMode}
              onChange={(e) => setSignatureMode(e.target.value as ContractSignatureMode)}
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {CONTRACT_SIGNATURE_MODES.map((m) => (
                <option key={m} value={m}>
                  {CONTRACT_SIGNATURE_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Nome completo do signatário" required htmlFor="sign-name">
              <input
                id="sign-name"
                type="text"
                required
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="CPF / CNPJ do signatário" htmlFor="sign-doc">
              <input
                id="sign-doc"
                type="text"
                value={signerDocument}
                onChange={(e) => setSignerDocument(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <FormField label="E-mail do signatário (para registro)" htmlFor="sign-email">
            <input
              id="sign-email"
              type="email"
              value={signerEmail}
              onChange={(e) => setSignerEmail(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Assinatura manuscrita na tela (opcional)
              </span>
              <button
                type="button"
                onClick={clearSignature}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0099E5] hover:underline"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limpar quadro</span>
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={520}
              height={140}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full cursor-crosshair touch-none rounded-xl border border-dashed border-[#CBD5E1] bg-white"
            />
          </div>

          <FormField label="Observações da assinatura" htmlFor="sign-notes">
            <input
              id="sign-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Assinado presencialmente no salão / conferido RG"
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F7FA] p-2.5 text-[11px] text-[#64748B] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
            <span>
              Ao confirmar, o sistema gera um hash SHA-256 vinculado ao texto da minuta, valores e data/hora exata.
            </span>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[36px] rounded-lg bg-[#10B981] px-4 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Confirmar Assinatura'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
