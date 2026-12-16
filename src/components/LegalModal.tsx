import React from 'react';
import { X } from 'lucide-react';

export type LegalDocKey = 'privacidad' | 'terminos' | 'cookies' | null;

export const LegalModal: React.FC<{ docKey: LegalDocKey; onClose: () => void }> = ({ docKey, onClose }) => {
  if (!docKey) return null;

  const content: Record<Exclude<LegalDocKey, null>, { title: string; updated: string; sections: Array<{ heading: string; body: string }> }> = {
    privacidad: {
      title: 'Política de Privacidad',
      updated: 'Última actualización: diciembre de 2026',
      sections: [
        { heading: '1. Información recopilada', body: 'CineStream no exige cuenta ni solicita datos personales sensibles. El navegador puede almacenar filtros locales en tu dispositivo.' },
        { heading: '2. Servicios externos', body: 'Consultamos APIs de terceros para catálogo, calificaciones y disponibilidad regional en México, así como redes publicitarias y afiliados.' },
      ],
    },
    terminos: {
      title: 'Términos y Condiciones',
      updated: 'Última actualización: diciembre de 2026',
      sections: [
        { heading: '1. Uso informativo', body: 'CineStream es un agregador informativo. Las fechas, calificaciones y disponibilidad en plataformas en México son orientativas.' },
        { heading: '2. Enlaces externos', body: 'Los enlaces hacia plataformas o sitios externos son operados por sus respectivos titulares.' },
      ],
    },
    cookies: {
      title: 'Política de Cookies',
      updated: 'Última actualización: diciembre de 2026',
      sections: [
        { heading: '1. Uso de cookies', body: 'Empleamos almacenamiento local para preferencias de interfaz y cookies técnicas/publicitarias cuando estén habilitadas.' },
      ],
    },
  };

  const current = content[docKey];
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl rounded-3xl bg-zinc-900 border border-white/15 p-6 space-y-5 max-h-[85vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="text-xl font-bold text-white">{current.title}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">{current.updated}</p>
          </div>
          <button onClick={onClose} className="h-9 w-9 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-4">
          {current.sections.map((sec) => (
            <div key={sec.heading} className="space-y-1">
              <h3 className="text-sm font-semibold text-white">{sec.heading}</h3>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
