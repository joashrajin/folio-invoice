import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface PaymentQrCodeProps {
  value: string;
  label: string;
  size?: number;
}

export function PaymentQrCode({ value, label, size = 76 }: PaymentQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl(null);
      return;
    }
    QRCode.toDataURL(value, {
      margin: 1,
      width: size * 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#18181B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded border border-zinc-200 bg-zinc-50 shrink-0"
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`Scan to pay via ${label}`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      className="rounded border border-zinc-200 bg-white p-0.5 shrink-0"
    />
  );
}
