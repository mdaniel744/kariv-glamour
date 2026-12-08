import { useEffect, useState } from 'react';

// The server-rendered page shows the published transit window. After hydration
// add dates from the Berlin cutoff and refresh as long as the basket stays open.
export function useCheckoutQuoteTime() {
  const [time, setTime] = useState(null);
  useEffect(() => {
    const update = () => setTime(Date.now());
    update();
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  return time;
}
