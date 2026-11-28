import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  Lock,
  MinusCircle,
  TrendingUp,
  XCircle,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

const STATUS_STYLES: Record<
  string,
  { label: string; classes: string; icon: 'check' | 'alert' | 'up' | 'clock' | 'x' | 'lock' | 'warn' | 'empty' }
> = {
  ON_TRACK: {
    label: 'On Track',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  DI_BAWAH: {
    label: 'Di Bawah',
    classes: 'bg-red-50 text-red-800 border-red-200',
    icon: 'alert',
  },
  MELEBIHI: {
    label: 'Melebihi',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: 'up',
  },
  KOSONG: {
    label: 'Kosong',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: 'empty',
  },
  SESUAI: {
    label: 'Sesuai',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  MENUNGGU_VERIFIKASI: {
    label: 'Menunggu Verifikasi',
    classes: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: 'clock',
  },
  BELUM_ADA: {
    label: 'Belum Ada',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: 'empty',
  },
  KURANG_DITOLAK: {
    label: 'Kurang / Ditolak',
    classes: 'bg-red-50 text-red-800 border-red-200',
    icon: 'x',
  },
  TERLAMBAT: {
    label: 'Terlambat',
    classes: 'bg-amber-50 text-amber-900 border-amber-300',
    icon: 'warn',
  },
  DISETUJUI: {
    label: 'Disetujui',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  DIAJUKAN: {
    label: 'Diajukan',
    classes: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: 'clock',
  },
  DIKEMBALIKAN: {
    label: 'Dikembalikan',
    classes: 'bg-red-50 text-red-800 border-red-200',
    icon: 'x',
  },
  DRAF: {
    label: 'Draf',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'empty',
  },
  TERKUNCI: {
    label: 'Terkunci',
    classes: 'bg-slate-800 text-white border-slate-800',
    icon: 'lock',
  },
  BELUM_INPUT: {
    label: 'Belum Input',
    classes: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: 'empty',
  },
  BELUM_JATUH_TEMPO: {
    label: 'Belum Jatuh Tempo',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'clock',
  },
  TEPAT_WAKTU: {
    label: 'Tepat Waktu',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  BELUM_DIMULAI: {
    label: 'Belum Dimulai',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'empty',
  },
  BERJALAN: {
    label: 'Berjalan',
    classes: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: 'clock',
  },
  SELESAI: {
    label: 'Selesai',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  GAGAL: {
    label: 'Gagal',
    classes: 'bg-red-50 text-red-800 border-red-200',
    icon: 'x',
  },
  TERBUKA: {
    label: 'Terbuka',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: 'check',
  },
  DITUTUP: {
    label: 'Ditutup',
    classes: 'bg-slate-200 text-slate-800 border-slate-300',
    icon: 'lock',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const cfg = STATUS_STYLES[status] ?? {
    label: status.replaceAll('_', ' '),
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'empty' as const,
  };

  const IconEl =
    cfg.icon === 'check'
      ? CheckCircle2
      : cfg.icon === 'alert'
      ? AlertTriangle
      : cfg.icon === 'up'
      ? TrendingUp
      : cfg.icon === 'clock'
      ? Clock
      : cfg.icon === 'x'
      ? XCircle
      : cfg.icon === 'lock'
      ? Lock
      : cfg.icon === 'warn'
      ? FileWarning
      : MinusCircle;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.classes}`}
    >
      <IconEl className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
