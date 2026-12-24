import { Footer } from '@/widgets/footer';
import { Nav } from '@/widgets/nav';
import { Press } from '@/widgets/press';
import { Rest } from '@/widgets/rest';
import { Show } from '@/widgets/show';
import { Speed } from '@/widgets/speed';
import { Verbs } from '@/widgets/verbs';

/** The landing: a reply drawn as it streams, the ways to use it, a reply the reader works, how
 *  fast it is, and the rest as links into the docs. */
export function LandingPage() {
  return (
    <>
      <Nav />
      <main id="main">
        <Show />
        <Verbs />
        <Press />
        <Speed />
        <Rest />
      </main>
      <Footer />
    </>
  );
}
