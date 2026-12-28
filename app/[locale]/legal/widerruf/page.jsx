import WithdrawalForm from '@/components/legal/WithdrawalForm';
import { COMPANY_DETAILS } from '@/lib/companyDetails';
import { localizedMetadata } from '@/lib/seo';

export const metadata = localizedMetadata({
  locale: 'de', path: 'legal/widerruf', title: 'Vertrag widerrufen',
  description: 'Erklären Sie Ihren Widerruf online bei 24Kariv. Auch für Gastbestellungen, ohne Anmeldung.',
});

export default function WithdrawalPage() {
  return (
    <article className="mx-auto max-w-2xl px-5 py-12 md:py-20">
      <h1 className="font-display text-4xl font-semibold">Vertrag widerrufen</h1>
      <p className="my-5 leading-relaxed">Sie können Ihren Kauf ganz oder teilweise widerrufen, auch als Gast. Eine Anmeldung oder Begründung ist nicht erforderlich. Kariv nimmt Ihre Erklärung entgegen und leitet sie an den verkaufenden Händler weiter.</p>
      <WithdrawalForm />
      <aside className="mt-8 space-y-3 border-t border-border pt-5 text-sm leading-relaxed">
        <p>Sie können den Widerruf auch direkt dem Händler oder per E-Mail an <a className="underline" href={'mailto:' + COMPANY_DETAILS.email}>{COMPANY_DETAILS.email}</a> erklären. Senden Sie die Uhr erst an die bestätigte Rücksendeadresse des Händlers.</p>
        <p><a className="underline" href="/legal/returns-refund-policy">Fristen, Rückversand und Erstattung</a></p>
        <p>Bei einem Mangel können Sie unabhängig vom Widerruf eine <a className="underline" href="/customer-service">Reklamation melden</a>.</p>
      </aside>
    </article>
  );
}
