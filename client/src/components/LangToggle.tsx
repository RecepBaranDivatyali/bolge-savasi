import { playClick } from '../sound';
import { useStore } from '../store';

export function LangToggle() {
  const lang = useStore((s) => s.lang);
  const setLang = useStore((s) => s.setLang);

  return (
    <button
      type="button"
      className="btn btn--ghost btn--sm lang-toggle"
      onClick={() => {
        playClick();
        setLang(lang === 'en' ? 'tr' : 'en');
      }}
      title={lang === 'en' ? 'Türkçeye geç' : 'Switch to English'}
      aria-label={lang === 'en' ? 'Switch language to Turkish' : 'Dili İngilizceye çevir'}
    >
      🌐 {lang === 'en' ? 'EN' : 'TR'}
    </button>
  );
}
