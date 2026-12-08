import '@/index.css';

export const metadata = {
  title: 'Ihre Gastbestellung | 24Kariv',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

// A separate root prevents third-party scripts from observing private order links.
export default function GuestOrderLayout({ children }) {
  return <html lang="de"><body>{children}</body></html>;
}
