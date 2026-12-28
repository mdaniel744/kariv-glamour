import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Pause, Play, Search } from 'lucide-react';
import LocalizedLink from '@/components/LocalizedLink';
import MediaImage from '@/components/shared/MediaImage';
import { useLanguage } from '@/lib/languageContext';
import styles from './Showcase.module.css';

const slides = [
  {
    brand: 'Audemars Piguet', model: 'Royal Oak', to: '/audemars-piguet/royal-oak',
    description: 'Acht Schrauben fassen die Lünette. Am integrierten Armband wechseln sich satinierte Flächen und polierte Kanten ab.',
    image: '/brand-assets/audemars-piguet/page/ap-story.webp',
    alt: 'Royal Oak mit blauem Zifferblatt und achteckiger Lünette', tone: '#101619', position: '50% 47%',
  },
  {
    brand: 'Rolex', model: 'Submariner', to: '/rolex/submariner',
    description: 'Schwarz oder Grün? Bei der Submariner verändert schon der Farbton der Lünette die Wirkung der ganzen Uhr.',
    image: '/brand-assets/rolex/rolex-submariner-guide.jpg',
    alt: 'Rolex Submariner mit schwarzen und grünen Lünetten', tone: '#0a221b', position: '51% 50%',
  },
  {
    brand: 'Jaeger-LeCoultre', model: 'Reverso', to: '/jaeger-lecoultre/reverso',
    description: 'Ein kurzer Schub, eine halbe Drehung. Das rechteckige Gehäuse der Reverso lässt sich direkt am Handgelenk wenden.',
    image: '/brand-assets/jaeger-lecoultre/page/jaeger-lecoultre-reverso-duoface.jpg',
    alt: 'Reverso Duoface mit hellem Zifferblatt am blauen Lederband', tone: '#18171b', position: '53% 52%',
  },
];
const interval = 7500;

export default function HeroSection() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [search, setSearch] = useState('');
  const hero = useRef(null);
  const touch = useRef(null);
  const router = useRouter();
  const { localePath } = useLanguage();
  const active = slides[current];
  const playing = visible && !paused && !hovered;

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const checkMotion = () => setPaused(motion.matches);
    checkMotion();
    motion.addEventListener?.('change', checkMotion);
    let onScreen = true;
    const update = () => setVisible(onScreen && !document.hidden);
    const observer = typeof IntersectionObserver === 'undefined' ? null :
      new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); }, { threshold: 0.12 });
    observer?.observe(hero.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      motion.removeEventListener?.('change', checkMotion);
      document.removeEventListener('visibilitychange', update);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setCurrent(i => (i + 1) % slides.length), interval);
    return () => window.clearTimeout(timer);
  }, [playing, current]);

  function choose(index) {
    setPaused(true);
    setCurrent((index + slides.length) % slides.length);
  }

  function endSwipe(event) {
    const start = touch.current;
    touch.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(end.clientY - start.clientY)) {
      choose(current + (dx < 0 ? 1 : -1));
    }
  }

  function submitSearch(event) {
    event.preventDefault();
    const query = search.trim();
    router.push(localePath(query ? '/shop?search=' + encodeURIComponent(query) : '/shop'));
  }

  return <>
    <section ref={hero} data-site-hero="home" aria-label="Uhren im Fokus" aria-roledescription="Karussell"
      className={styles.stage} style={{ backgroundColor: active.tone, '--cycle': interval + 'ms' }}
      onFocusCapture={event => { if (event.target.matches(':focus-visible')) setPaused(true); }}
      onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0] : null; }}
      onTouchEnd={endSwipe} onTouchCancel={() => { touch.current = null; }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          choose(current + (event.key === 'ArrowRight' ? 1 : -1));
        }
      }}>
      {slides.map((item, i) => (
        <div className={styles.photo} key={item.model} data-active={i === current}
          style={{ '--tone': item.tone }} aria-hidden={i !== current}>
          <MediaImage src={item.image} alt={item.alt} fill sizes="(max-width: 760px) 100vw, 66vw"
            quality={84} priority={i === 0} fetchPriority={i === 0 ? 'high' : 'low'}
            style={{ objectFit: 'cover', objectPosition: item.position }} />
        </div>
      ))}
      <div className={styles.frame}>
        <div className={styles.content} aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
          <div key={active.model} className={styles.copy}>
            <h1><span className={styles.kicker}>{active.brand}</span>{active.model}</h1>
            <p>{active.description}</p>
          </div>
          <div className={styles.actions} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
            <LocalizedLink className={styles.primary} to={active.to} aria-label={active.model + ' entdecken'}>
              Modell entdecken <ArrowRight size={18} aria-hidden="true" />
            </LocalizedLink>
            <LocalizedLink className={styles.secondary} to="/shop">Alle Uhren</LocalizedLink>
          </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.progress}>
            <span aria-hidden="true">0{current + 1}</span>
            {slides.map((item, i) => (
              <button key={item.model} type="button" aria-label={item.brand + ' ' + item.model + ' anzeigen'}
                aria-current={i === current ? 'true' : undefined} onClick={() => choose(i)}>
                <span>{i === current && <i className={playing ? styles.playing : ''} />}</span>
              </button>
            ))}
            <span aria-hidden="true">0{slides.length}</span>
            <button type="button" className={styles.pause} onClick={() => { setHovered(false); setPaused(p => !p); }}
              aria-label={paused ? 'Diashow starten' : 'Diashow pausieren'}>
              {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
            </button>
          </div>
          <div className={styles.arrows}>
            <button type="button" onClick={() => choose(current - 1)} aria-label="Vorheriges Modell"><ArrowLeft size={19} /></button>
            <button type="button" onClick={() => choose(current + 1)} aria-label="Nächstes Modell"><ArrowRight size={19} /></button>
          </div>
        </div>
      </div>
    </section>
    <div className={styles.browse}>
      <div className={styles.browseInner}>
        <form onSubmit={submitSearch} role="search">
          <Search size={19} aria-hidden="true" />
          <label className="sr-only" htmlFor="home-watch-search">Uhren suchen</label>
          <input type="search" id="home-watch-search" placeholder="Marke, Modell oder Referenz" value={search} onChange={event => setSearch(event.target.value)} />
          <button type="submit" aria-label="Uhren suchen"><ArrowRight size={20} /></button>
        </form>
        <nav aria-label="Direkt zur Auswahl">
          <LocalizedLink to="/shop?movementType=Automatic">Automatik</LocalizedLink>
          <LocalizedLink to="/shop?isVintage=true">Vintage</LocalizedLink>
          <LocalizedLink to="/shop?priceMax=10000">Bis 10.000 €</LocalizedLink>
          <LocalizedLink to="/brands">Alle Marken</LocalizedLink>
        </nav>
      </div>
    </div>
  </>;
}
