import { ViewTransition } from 'react';

/** Every navigation is a coat of paint: the new page sweeps over the old one. Styles in experience.css. */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
